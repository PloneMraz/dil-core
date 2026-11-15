/**
 * The store's lock (protocol v0.4.0 §9, "The store is closed").
 *
 * "It is encrypted where it rests, and the key that decrypts it is the agent's
 * and does not leave the host: the host loads it once, when the daemon starts,
 * and the agent reads the store directly." This file is the encryption: what
 * the store writes to disk passes through it on the way down and on the way
 * up, and nothing above it knows. A copy of the store's files, without the
 * host's key, is a copy of nothing.
 *
 * Two keys, as Cryptomator keeps them (its published vault format is what this
 * follows in outline — the keys in two tiers, a key of its own for each file,
 * authenticated encryption; the code is this file's own):
 *
 *   - the HOST KEY, which the host holds and hands over once at start. It
 *     encrypts nothing of the store's content: it wraps the data key (AES Key
 *     Wrap, RFC 3394), kept beside the store in `DIL-KEY.json`. So who holds
 *     the host key can change without the store being encrypted again.
 *   - the DATA KEY, made once when the store is first claimed, never written
 *     unwrapped. From it a key is derived (HKDF-SHA256) for each segment of
 *     the log, each datum of `[data]` and each object of the commit store, so
 *     that no one key seals more than a bounded number of messages under
 *     random nonces.
 *
 * The data key has EPOCHS (Plone, 2026-11-13). When the guardian is refused, its
 * copy of the key is withdrawn — but what it held it knows, so a new data key is
 * made, and what is written from then on is sealed under it (`advance`). Each
 * sealed thing names the epoch it was sealed in, bound in with its place; a
 * reader holding the keys of some epochs opens what was sealed in them, and
 * nothing after. The agent's own secrets (its identity key) come from a secret
 * of their own, kept wrapped under the host's key and never copied out: whoever
 * holds a copy of the data key reads the store, and cannot sign as the agent.
 *
 * Each record is sealed on its own (AES-256-GCM, a fresh 96-bit nonce, its place
 * bound in as associated data): the log stays a file of lines, each opening
 * with its place in the chain, so a read may still begin at any place in it
 * (event-sink.ts). A record is deflated before it is sealed when that makes it
 * smaller. STORE_ENCRYPTION in decisions.ts declares all of this.
 */

import { createCipheriv, createDecipheriv, createSecretKey, hkdfSync, randomBytes, type KeyObject } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { LINES_DEFLATED } from "./decisions.js";

/** The store was found encrypted and no key was given, or the key given is not its key. */
export class StoreClosedError extends Error {
  constructor(detail: string) {
    super(`the store is closed: ${detail}`);
    this.name = "StoreClosedError";
    Object.setPrototypeOf(this, StoreClosedError.prototype);
  }
}

export const KEY_BYTES = 32;
/** How many derived keys are kept at hand: a bound on memory, not on what is sealed. */
const KEYS_AT_HAND = 8192;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const DEFLATED = 1;
/** The epochs a store's data key may have: the epoch is kept in the seven high bits of the flags. */
export const MAX_EPOCHS = 128;
/** What marks a sealed value where a plain one could stand (a datum's JSON, an object's JSON). */
export const SEALED_MARK = "~";

/** What the store's files pass through on the way to disk and back. */
export interface StoreCipher {
  /** Seal one line of a log segment: `text` at place `seq` of segment `segment`. */
  sealLine(segment: string, seq: number, text: string): string;
  openLine(segment: string, seq: number, sealed: string): string;
  /** Seal what `[data]` holds under one id. */
  sealValue(id: string, text: string): string;
  openValue(id: string, sealed: string): string;
  /** Seal an object of the commit store, under its name. */
  sealObject(name: string, text: string): string;
  openObject(name: string, sealed: string): string;
  /**
   * A secret of this store, for one purpose: thirty-two bytes derived from the
   * data key, the same each time for the same purpose, and written nowhere. The
   * agent's identity key is made from one (runtime/backup.ts).
   */
  secret(purpose: string): Buffer;
  /** Seal a block of an archived segment (raw bytes, already compressed), bound to its archive and its place in it. */
  sealBlock(archive: string, index: number, bytes: Buffer): Buffer;
  /** `epochByte`: the block begins with the epoch it was sealed in (archives of format 2); format 1 had none. */
  openBlock(archive: string, index: number, sealed: Buffer, epochByte?: boolean): Buffer;
  /** The epoch what is sealed now is sealed in: 0 until the data key first changes. */
  epoch(): number;
  /** A new epoch: what is sealed from now on is sealed under `dataKey`. What was sealed before still opens. */
  advance(dataKey: Uint8Array): void;
}

function seal(key: KeyObject, epoch: number, aad: string, text: string, squeeze = true): Buffer {
  const plain = Buffer.from(text, "utf8");
  // A line of the log is not deflated (LINES_DEFLATED): its segment is archived,
  // compressed whole, once it closes. What `[data]` holds is, as it is never archived.
  const deflated = squeeze ? deflateRawSync(plain) : plain;
  const smaller = deflated.length < plain.length;
  const nonce = randomBytes(NONCE_BYTES);
  const flags = Buffer.from([(smaller ? DEFLATED : 0) | (epoch << 1)]);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  // The flag is authenticated with the place: neither can be changed unseen.
  cipher.setAAD(Buffer.concat([flags, Buffer.from(aad, "utf8")]));
  const body = Buffer.concat([cipher.update(smaller ? deflated : plain), cipher.final()]);
  return Buffer.concat([flags, nonce, body, cipher.getAuthTag()]);
}

/** The epoch a sealed thing names: the seven high bits of its first byte. */
function epochOf(sealed: Buffer): number {
  return sealed.length > 0 ? sealed[0]! >> 1 : 0;
}

function open(key: KeyObject, aad: string, sealed: Buffer, what: string): string {
  if (sealed.length < 1 + NONCE_BYTES + TAG_BYTES) throw new StoreClosedError(`${what} is cut short`);
  const flags = sealed.subarray(0, 1);
  const nonce = sealed.subarray(1, 1 + NONCE_BYTES);
  const body = sealed.subarray(1 + NONCE_BYTES, sealed.length - TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.concat([flags, Buffer.from(aad, "utf8")]));
  decipher.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES));
  let plain: Buffer;
  try {
    plain = Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new StoreClosedError(`${what} does not open under this key, or was altered`);
  }
  return ((flags[0]! & DEFLATED) !== 0 ? inflateRawSync(plain) : plain).toString("utf8");
}

/**
 * What was sealed under the key of an epoch this reader does not hold: a
 * guardian newly in the position holds the keys from its taking up on, and what
 * was sealed before stays closed to it until its term has passed (v0.4.0 §9).
 */
export class EpochNotHeldError extends StoreClosedError {
  constructor(readonly epoch: number) {
    super(`it was sealed under the key of epoch ${epoch}, which this reader does not hold`);
    this.name = "EpochNotHeldError";
    Object.setPrototypeOf(this, EpochNotHeldError.prototype);
  }
}

/**
 * A cipher over a store, from its data key — or the keys of its epochs, oldest
 * first; the last is the one sealed under now. `secret`: the root of the agent's
 * own secrets; absent, they come from the first key given (stores made before
 * 2026-11-13, and readers, who have no use for them). `from`: the epoch the
 * first key given is of, where the reader holds none of the epochs before it.
 */
export function createStoreCipher(dataKey: Uint8Array | readonly Uint8Array[], opts: { readonly secret?: Uint8Array; readonly from?: number } = {}): StoreCipher {
  const given: Buffer[] = (dataKey instanceof Uint8Array ? [dataKey] : [...dataKey]).map((k) => {
    if (k.length !== KEY_BYTES) throw new StoreClosedError(`a data key is ${KEY_BYTES} bytes`);
    return Buffer.from(k);
  });
  if (given.length === 0) throw new StoreClosedError("a cipher needs a data key");
  const first = opts.from ?? 0;
  if (!Number.isInteger(first) || first < 0) throw new StoreClosedError("the epoch a reader's keys begin at is a whole number, zero or more");
  const roots: (Buffer | undefined)[] = [...Array.from({ length: first }, () => undefined), ...given];
  if (roots.length > MAX_EPOCHS) throw new StoreClosedError(`a store's data key has at most ${MAX_EPOCHS} epochs`);
  const secretRoot = Buffer.from(opts.secret ?? given[0]!);
  // A derived key is asked for again and again — a segment line after line, a
  // datum each time it is touched — and deriving costs more than sealing does:
  // the last ones derived are kept at hand, a bounded number of them.
  const kept = new Map<string, KeyObject>();
  const derive = (epoch: number, info: string): KeyObject => {
    const root = roots[epoch];
    if (root === undefined) throw new EpochNotHeldError(epoch);
    const at = `${epoch}|${info}`;
    let key = kept.get(at);
    if (key === undefined) {
      // Kept as a key object: made ready once, not at every record it seals.
      key = createSecretKey(Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), info, KEY_BYTES)));
      if (kept.size >= KEYS_AT_HAND) kept.delete(kept.keys().next().value as string);
      kept.set(at, key);
    }
    return key;
  };
  const now = (): number => roots.length - 1;
  const sealed = (info: string, aad: string, text: string, squeeze = true): Buffer => seal(derive(now(), info), now(), aad, text, squeeze);
  const opened = (info: string, aad: string, bytes: Buffer, what: string): string => open(derive(epochOf(bytes), info), aad, bytes, what);
  return {
    sealLine: (segment, seq, text) => sealed(`dil/event-log/${segment}`, String(seq), text, LINES_DEFLATED).toString("base64"),
    openLine: (segment, seq, s) => opened(`dil/event-log/${segment}`, String(seq), Buffer.from(s, "base64"), `record #${seq} of ${segment}`),
    sealValue: (id, text) => SEALED_MARK + sealed(`dil/data/${id}`, id, text).toString("base64"),
    openValue: (id, s) => opened(`dil/data/${id}`, id, Buffer.from(s.slice(SEALED_MARK.length), "base64"), `datum ${id}`),
    sealObject: (name, text) => SEALED_MARK + sealed(`dil/commits/${name}`, name, text).toString("base64"),
    openObject: (name, s) => opened(`dil/commits/${name}`, name, Buffer.from(s.slice(SEALED_MARK.length), "base64"), `object ${name}`),
    secret: (purpose) => Buffer.from(hkdfSync("sha256", secretRoot, Buffer.alloc(0), `dil/secret/${purpose}`, KEY_BYTES)),
    sealBlock(archive, index, bytes) {
      const epoch = Buffer.from([now()]);
      const nonce = randomBytes(NONCE_BYTES);
      const c = createCipheriv("aes-256-gcm", derive(now(), `dil/archive/${archive}`), nonce);
      c.setAAD(Buffer.concat([epoch, Buffer.from(`${archive}#${index}`, "utf8")]));
      return Buffer.concat([epoch, nonce, c.update(bytes), c.final(), c.getAuthTag()]);
    },
    openBlock(archive, index, sealedBlock, epochByte = true) {
      const head = epochByte ? 1 : 0;
      if (sealedBlock.length < head + NONCE_BYTES + TAG_BYTES) throw new StoreClosedError(`block ${index} of ${archive} is cut short`);
      const epoch = epochByte ? sealedBlock.subarray(0, 1) : Buffer.alloc(0);
      const d = createDecipheriv("aes-256-gcm", derive(epochByte ? epoch[0]! : 0, `dil/archive/${archive}`), sealedBlock.subarray(head, head + NONCE_BYTES));
      d.setAAD(Buffer.concat([epoch, Buffer.from(`${archive}#${index}`, "utf8")]));
      d.setAuthTag(sealedBlock.subarray(sealedBlock.length - TAG_BYTES));
      try {
        return Buffer.concat([d.update(sealedBlock.subarray(head + NONCE_BYTES, sealedBlock.length - TAG_BYTES)), d.final()]);
      } catch {
        throw new StoreClosedError(`block ${index} of ${archive} does not open under this key, or was altered`);
      }
    },
    epoch: now,
    advance(next) {
      if (next.length !== KEY_BYTES) throw new StoreClosedError(`a data key is ${KEY_BYTES} bytes`);
      if (roots.length >= MAX_EPOCHS) throw new StoreClosedError(`a store's data key has at most ${MAX_EPOCHS} epochs`);
      roots.push(Buffer.from(next));
    },
  };
}

/** Whether a value read from disk is sealed (and not the plain JSON a store without a key holds). */
export function isSealed(text: string): boolean {
  return text.startsWith(SEALED_MARK);
}

const KEY_WRAP = "id-aes256-wrap";
/** The initial value RFC 3394 fixes; a wrong key fails against it. */
const WRAP_IV = Buffer.from("A6A6A6A6A6A6A6A6", "hex");

/** The data key wrapped under the host key (AES Key Wrap, RFC 3394), as it is kept on disk. */
export function wrapDataKey(hostKey: Uint8Array, dataKey: Uint8Array): string {
  const c = createCipheriv(KEY_WRAP, Buffer.from(hostKey), WRAP_IV);
  return Buffer.concat([c.update(Buffer.from(dataKey)), c.final()]).toString("base64");
}

/** The data key, from what is kept on disk and the host key; throws when the key is not this store's. */
export function unwrapDataKey(hostKey: Uint8Array, wrapped: string): Buffer {
  try {
    const d = createDecipheriv(KEY_WRAP, Buffer.from(hostKey), WRAP_IV);
    return Buffer.concat([d.update(Buffer.from(wrapped, "base64")), d.final()]);
  } catch {
    throw new StoreClosedError("the key given is not this store's key");
  }
}

/** A new data key. */
export function newDataKey(): Buffer {
  return randomBytes(KEY_BYTES);
}
