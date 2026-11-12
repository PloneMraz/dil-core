/**
 * The backup — the agent's second life (protocol v0.4.0 §9, "The backup").
 *
 * "The backup is the log and the restore points, kept outside the store, in a
 * place the host can add to and can neither alter nor remove from … It is
 * encrypted, and it serves recovery, not the agent's reading. At most three keys
 * open it at any time … While at least one such key exists, the host writes the
 * backup and cannot read it."
 *
 * This file is the backup's parts and their sealing; the daemon decides when a
 * part is made and for whom (daemon.ts).
 *
 *   - A PART is one file: a stretch of the log, or a restore point. Its header,
 *     in the clear, names the agent by its first record and the place in the log
 *     the part was made at; its body is sealed; the whole is signed with the
 *     agent's identity key, so that no one else makes a part of this agent's
 *     backup ("The backup is bound to the agent that made it").
 *   - The body is sealed under a key made for that part alone and thrown away:
 *     what is kept of it is wrapped for each holder of a key to the backup, by
 *     the public half of the holder's key (X25519, an ephemeral key for each
 *     wrap; HKDF-SHA256; AES-256-GCM). The host has no private half, so it can
 *     write the part and cannot read it.
 *   - Where the agent requires that several keys open the backup together, the
 *     part's key is split (Shamir, over GF(2^8)) and each holder is wrapped a
 *     share: fewer than the number required learn nothing of the key.
 *   - While no one holds a key, the part's key is wrapped under a key the host
 *     holds in trust, "to hand it to whoever the agent next names".
 */

import {
  createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, diffieHellman,
  generateKeyPairSync, hkdfSync, randomBytes, sign, verify,
} from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import * as fs from "node:fs";
import * as path from "node:path";
import { canonical, type Json } from "../store/content-diff.js";

export class BackupError extends Error {
  constructor(detail: string) {
    super(`the backup: ${detail}`);
    this.name = "BackupError";
    Object.setPrototypeOf(this, BackupError.prototype);
  }
}

// ── A place the host can add to ──

/**
 * Where the backup is kept: "a place the host can add to and can neither alter
 * nor remove from; which place is the deployment's". The host is given `add`
 * and `has`, and nothing that changes or removes. `read` and `list` are for
 * whoever recovers from it.
 */
export interface BackupPlace {
  /** Add a part under a name. A name once used is never written again. */
  add(name: string, bytes: Uint8Array): void;
  has(name: string): boolean;
  read(name: string): Uint8Array;
  list(): string[];
}

/**
 * The reference place: a directory, each part a file written once. That the
 * host cannot remove from it is the deployment's to arrange — another owner, a
 * medium that is written once, a service that only takes; a directory cannot
 * promise it of itself.
 */
export function dirBackupPlace(dir: string): BackupPlace {
  fs.mkdirSync(dir, { recursive: true });
  const at = (name: string): string => {
    if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new BackupError(`"${name}" is no name for a part`);
    return path.join(dir, name);
  };
  return {
    add(name, bytes) {
      try {
        fs.writeFileSync(at(name), bytes, { flag: "wx" });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "EEXIST") throw new BackupError(`part ${name} is there already; what is in the backup is not written again`);
        throw err;
      }
    },
    has: (name) => fs.existsSync(at(name)),
    read: (name) => fs.readFileSync(at(name)),
    list: () => fs.readdirSync(dir).sort(),
  };
}

// ── Keys ──

/** The key by which a holder opens the backup (X25519): the public half is named in the log, the private half is the holder's alone. */
export interface BoxKey {
  readonly boxPublicKey: string;
  readonly boxPrivateKey: string;
}

/** A new key to the backup. */
export function newBoxKey(): BoxKey {
  const pair = generateKeyPairSync("x25519");
  return {
    boxPublicKey: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    boxPrivateKey: pair.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
  };
}

const boxPublic = (key: string) => createPublicKey({ key: Buffer.from(key, "base64"), type: "spki", format: "der" });
const boxPrivate = (key: string) => createPrivateKey({ key: Buffer.from(key, "base64"), type: "pkcs8", format: "der" });

/** The public half of a key, read off its private half. */
function publicHalf(privateKey: ReturnType<typeof createPrivateKey>): string {
  return createPublicKey(privateKey.export({ type: "pkcs8", format: "pem" }) as string)
    .export({ type: "spki", format: "der" })
    .toString("base64");
}

/** The PKCS#8 wrapping of a 32-byte Ed25519 seed (RFC 8410). */
const ED25519_PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");

/**
 * The agent's identity key, from a secret of its store (v0.4.0 §9): "at cycle-0
 * the host makes an identity key, whose secret half does not leave the host and
 * whose public half that [first] record carries". Made from the store's data key,
 * it is written nowhere, and is lost with the host as the data key is.
 */
export function agentIdentity(seed: Uint8Array): { readonly publicKey: string; sign(text: string): string } {
  const der = Buffer.concat([ED25519_PKCS8, Buffer.from(seed).subarray(0, 32)]);
  const key = createPrivateKey({ key: der, type: "pkcs8", format: "der" });
  return {
    publicKey: publicHalf(key),
    sign: (text) => sign(null, Buffer.from(text, "utf8"), key).toString("base64"),
  };
}

/** Whether `text` was signed by the holder of the private half of `publicKey` (Ed25519). */
export function isSignedBy(text: string, signature: string, publicKey: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKey, "base64"), type: "spki", format: "der" });
    return verify(null, Buffer.from(text, "utf8"), key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

// ── A key split among several holders (Shamir's sharing, over GF(2^8)) ──

const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x ^= x << 1; // multiply by the generator 3 = x + 1
  if (x & 0x100) x ^= 0x11b; // reduce by the AES polynomial
}
const mul = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);
const div = (a: number, b: number): number => (a === 0 ? 0 : EXP[LOG[a]! + 255 - LOG[b]!]!);

/** Split a secret into `n` shares of which any `k` give it back, and fewer nothing. Share i is of point x = i + 1. */
export function splitSecret(secret: Uint8Array, n: number, k: number): Buffer[] {
  if (!(k >= 1 && k <= n && n <= 255)) throw new BackupError(`a key cannot be split into ${n} shares of which ${k} open it`);
  const shares = Array.from({ length: n }, () => Buffer.alloc(secret.length));
  for (let b = 0; b < secret.length; b++) {
    // A polynomial of degree k - 1 whose value at 0 is the secret's byte.
    const coeff = [secret[b]!, ...randomBytes(k - 1)];
    for (let i = 0; i < n; i++) {
      let y = 0;
      for (let c = coeff.length - 1; c >= 0; c--) y = mul(y, i + 1) ^ coeff[c]!;
      shares[i]![b] = y;
    }
  }
  return shares;
}

/** The secret, from shares and the points they are of (each x = the share's index + 1). */
export function joinSecret(shares: readonly { readonly x: number; readonly share: Uint8Array }[]): Buffer {
  const out = Buffer.alloc(shares[0]!.share.length);
  for (let b = 0; b < out.length; b++) {
    let y = 0;
    for (const { x: xi, share } of shares) {
      // Lagrange's basis at 0.
      let num = 1;
      let den = 1;
      for (const { x: xj } of shares) {
        if (xj === xi) continue;
        num = mul(num, xj);
        den = mul(den, xi ^ xj);
      }
      y ^= mul(share[b]!, div(num, den));
    }
    out[b] = y;
  }
  return out;
}

// ── A part ──

/** Who a part is sealed for: a holder of a key to the backup, by name and the public half of that key. */
export interface Holder {
  readonly name: string;
  readonly boxPublicKey: string;
}

/** What a part says of itself, in the clear. */
export interface PartHeader {
  /** The agent, by the hash of the first record of its log. */
  readonly agent: string;
  readonly kind: "log" | "point";
  /** The place in the log the part was made at: how many records the log held. */
  readonly place: number;
  /** A stretch of the log: the first record it holds. */
  readonly from?: number;
  /** A restore point: its content address. */
  readonly point?: string;
  /** How many of its holders must open it together. */
  readonly together: number;
  /**
   * Present, and true, when the body was deflated before it was sealed. A part
   * is sealed whole, so what its records share is squeezed out of it — which a
   * log sealed record by record, to be read from any place, cannot do.
   */
  readonly deflated?: true;
}

interface Wrap {
  readonly holder: string;
  /** The share's point, when the key is split. */
  readonly x?: number;
  readonly epk: string;
  readonly wrap: string;
}

/** A part as it lies in the place. */
export interface Part {
  readonly "dil-backup": 1;
  readonly header: PartHeader;
  /** The part's key, wrapped for each holder — or, while no one holds a key, for the host in trust. */
  readonly sealedTo: readonly Wrap[];
  readonly trust?: string;
  readonly body: string;
  /** The digest of what the body holds, in the clear. */
  readonly digest: string;
  /** The agent's signature over the header and the digest. */
  readonly signature: string;
}

function gcmSeal(key: Buffer, plain: Buffer, aad: string): Buffer {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([nonce, body, c.getAuthTag()]);
}

function gcmOpen(key: Buffer, sealed: Buffer, aad: string): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(sealed.subarray(sealed.length - 16));
  try {
    return Buffer.concat([d.update(sealed.subarray(12, sealed.length - 16)), d.final()]);
  } catch {
    throw new BackupError("a part does not open under this key, or was altered");
  }
}

const sha256 = (b: Uint8Array | string): string => createHash("sha256").update(b).digest("hex");
const signedText = (header: PartHeader, digest: string): string => canonical({ header, digest } as unknown as Json);

/** A key for one wrap, from the two halves that meet (X25519, then HKDF over both public halves). */
function wrapKey(shared: Buffer, epk: string, holderPublic: string): Buffer {
  return Buffer.from(hkdfSync("sha256", shared, Buffer.from(epk + holderPublic, "utf8"), "dil/backup/wrap", 32));
}

/**
 * Make a part: `text` sealed under a key of its own, that key wrapped for each
 * holder (split among them when `together` is more than one) or, when there is
 * no holder, under the key the host holds in trust; the whole signed with the
 * agent's identity key.
 */
export function makePart(
  header: Omit<PartHeader, "together" | "deflated">,
  text: string,
  to: { readonly holders: readonly Holder[]; readonly together: number; readonly trustKey?: Uint8Array },
  agent: { sign(text: string): string },
): Part {
  const { holders } = to;
  const together = holders.length === 0 ? 0 : to.together;
  if (holders.length > 0 && !(together >= 1 && together <= holders.length)) {
    throw new BackupError(`${together} of ${holders.length} holders cannot be asked to open it together`);
  }
  if (holders.length === 0 && to.trustKey === undefined) throw new BackupError("no one holds a key to the backup, and the host holds none in trust");
  const plain = Buffer.from(text, "utf8");
  const squeezed = deflateRawSync(plain);
  const deflated = squeezed.length < plain.length;
  const full: PartHeader = { ...header, together, ...(deflated ? { deflated: true as const } : {}) };
  const aad = canonical(full as unknown as Json);
  const key = randomBytes(32);
  const body = gcmSeal(key, deflated ? squeezed : plain, aad);
  const pieces = together > 1 ? splitSecret(key, holders.length, together) : holders.map(() => key);
  const sealedTo = holders.map((h, i): Wrap => {
    const eph = generateKeyPairSync("x25519");
    const epk = eph.publicKey.export({ type: "spki", format: "der" }).toString("base64");
    const shared = diffieHellman({ privateKey: eph.privateKey, publicKey: boxPublic(h.boxPublicKey) });
    return {
      holder: h.name,
      ...(together > 1 ? { x: i + 1 } : {}),
      epk,
      wrap: gcmSeal(wrapKey(shared, epk, h.boxPublicKey), pieces[i]!, aad).toString("base64"),
    };
  });
  const digest = sha256(plain);
  return {
    "dil-backup": 1,
    header: full,
    sealedTo,
    ...(holders.length === 0 ? { trust: gcmSeal(Buffer.from(to.trustKey!), key, aad).toString("base64") } : {}),
    body: body.toString("base64"),
    digest,
    signature: agent.sign(signedText(full, digest)),
  };
}

/** Whether a part is this agent's: its signature holds under the public half of the agent's identity key. */
export function partIsOf(part: Part, agentPublicKey: string): boolean {
  return isSignedBy(signedText(part.header, part.digest), part.signature, agentPublicKey);
}

/**
 * Open a part with the private halves of its holders' keys — as many as it was
 * sealed to be opened by together — or with the key held in trust. Throws when
 * they do not open it.
 */
export function openPart(
  part: Part,
  by: { readonly holders?: readonly { readonly name: string; readonly boxPrivateKey: string }[]; readonly trustKey?: Uint8Array },
): string {
  const aad = canonical(part.header as unknown as Json);
  let key: Buffer;
  if (part.trust !== undefined) {
    if (by.trustKey === undefined) throw new BackupError("the part is held in trust by its host: no one holds a key to it");
    key = gcmOpen(Buffer.from(by.trustKey), Buffer.from(part.trust, "base64"), aad);
  } else {
    const pieces: { x: number; share: Buffer }[] = [];
    for (const w of part.sealedTo) {
      const mine = by.holders?.find((h) => h.name === w.holder);
      if (mine === undefined) continue;
      const pub = publicHalf(boxPrivate(mine.boxPrivateKey));
      const shared = diffieHellman({ privateKey: boxPrivate(mine.boxPrivateKey), publicKey: boxPublic(w.epk) });
      pieces.push({ x: w.x ?? 0, share: gcmOpen(wrapKey(shared, w.epk, pub), Buffer.from(w.wrap, "base64"), aad) });
    }
    const need = Math.max(1, part.header.together);
    if (pieces.length < need) {
      throw new BackupError(`the part opens to ${need} of its holders together; ${pieces.length} came`);
    }
    key = need > 1 ? joinSecret(pieces.slice(0, need)) : pieces[0]!.share;
  }
  const opened = gcmOpen(key, Buffer.from(part.body, "base64"), aad);
  const plain = part.header.deflated ? inflateRawSync(opened) : opened;
  if (sha256(plain) !== part.digest) throw new BackupError("the part does not hold what its digest names");
  return plain.toString("utf8");
}

/** A part's name in the place: its epoch (the set of holders it was sealed for), what it is, and where in the log. */
export function partName(epoch: number, header: Pick<PartHeader, "kind" | "place" | "from" | "point">): string {
  const n = (v: number) => String(v).padStart(12, "0");
  return header.kind === "log"
    ? `e${String(epoch).padStart(4, "0")}-log-${n(header.from ?? 0)}-${n(header.place)}.part`
    : `e${String(epoch).padStart(4, "0")}-point-${n(header.place)}-${(header.point ?? "").slice(0, 16)}.part`;
}
