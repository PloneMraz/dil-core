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
  openBlock(archive: string, index: number, sealed: Buffer): Buffer;
}

function seal(key: KeyObject, aad: string, text: string, squeeze = true): Buffer {
  const plain = Buffer.from(text, "utf8");
  // A line of the log is not deflated (LINES_DEFLATED): its segment is archived,
  // compressed whole, once it closes. What `[data]` holds is, as it is never archived.
  const deflated = squeeze ? deflateRawSync(plain) : plain;
  const smaller = deflated.length < plain.length;
  const nonce = randomBytes(NONCE_BYTES);
  const flags = Buffer.from([smaller ? DEFLATED : 0]);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  // The flag is authenticated with the place: neither can be changed unseen.
  cipher.setAAD(Buffer.concat([flags, Buffer.from(aad, "utf8")]));
  const body = Buffer.concat([cipher.update(smaller ? deflated : plain), cipher.final()]);
  return Buffer.concat([flags, nonce, body, cipher.getAuthTag()]);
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

/** A cipher over a store, from its data key. */
export function createStoreCipher(dataKey: Uint8Array): StoreCipher {
  if (dataKey.length !== KEY_BYTES) throw new StoreClosedError(`a data key is ${KEY_BYTES} bytes`);
  const root = Buffer.from(dataKey);
  // A derived key is asked for again and again — a segment line after line, a
  // datum each time it is touched — and deriving costs more than sealing does:
  // the last ones derived are kept at hand, a bounded number of them.
  const kept = new Map<string, KeyObject>();
  const derive = (info: string): KeyObject => {
    let key = kept.get(info);
    if (key === undefined) {
      // Kept as a key object: made ready once, not at every record it seals.
      key = createSecretKey(Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), info, KEY_BYTES)));
      if (kept.size >= KEYS_AT_HAND) kept.delete(kept.keys().next().value as string);
      kept.set(info, key);
    }
    return key;
  };
  const segmentKey = (segment: string): KeyObject => derive(`dil/event-log/${segment}`);
  return {
    sealLine: (segment, seq, text) => seal(segmentKey(segment), String(seq), text, LINES_DEFLATED).toString("base64"),
    openLine: (segment, seq, sealed) =>
      open(segmentKey(segment), String(seq), Buffer.from(sealed, "base64"), `record #${seq} of ${segment}`),
    sealValue: (id, text) => SEALED_MARK + seal(derive(`dil/data/${id}`), id, text).toString("base64"),
    openValue: (id, sealed) => open(derive(`dil/data/${id}`), id, Buffer.from(sealed.slice(SEALED_MARK.length), "base64"), `datum ${id}`),
    sealObject: (name, text) => SEALED_MARK + seal(derive(`dil/commits/${name}`), name, text).toString("base64"),
    openObject: (name, sealed) =>
      open(derive(`dil/commits/${name}`), name, Buffer.from(sealed.slice(SEALED_MARK.length), "base64"), `object ${name}`),
    secret: (purpose) => Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), `dil/secret/${purpose}`, KEY_BYTES)),
    sealBlock(archive, index, bytes) {
      const nonce = randomBytes(NONCE_BYTES);
      const c = createCipheriv("aes-256-gcm", derive(`dil/archive/${archive}`), nonce);
      c.setAAD(Buffer.from(`${archive}#${index}`, "utf8"));
      return Buffer.concat([nonce, c.update(bytes), c.final(), c.getAuthTag()]);
    },
    openBlock(archive, index, sealed) {
      if (sealed.length < NONCE_BYTES + TAG_BYTES) throw new StoreClosedError(`block ${index} of ${archive} is cut short`);
      const d = createDecipheriv("aes-256-gcm", derive(`dil/archive/${archive}`), sealed.subarray(0, NONCE_BYTES));
      d.setAAD(Buffer.from(`${archive}#${index}`, "utf8"));
      d.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES));
      try {
        return Buffer.concat([d.update(sealed.subarray(NONCE_BYTES, sealed.length - TAG_BYTES)), d.final()]);
      } catch {
        throw new StoreClosedError(`block ${index} of ${archive} does not open under this key, or was altered`);
      }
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
