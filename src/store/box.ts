/**
 * Sealing a secret to the holder of a key (X25519, HKDF-SHA256, AES-256-GCM).
 *
 * The holder publishes the public half of a key and keeps the private half; a
 * secret sealed to the public half opens only with the private one. A fresh
 * key is made for each sealing and its public half (`epk`) goes with the seal,
 * so that whoever seals — a host — holds nothing that opens what it sealed.
 * The backup's parts are sealed so to those who hold a key to the backup
 * (runtime/backup.ts); the store's data key is sealed so to its guardian, the
 * one copy of it held outside the host (substrate.ts).
 */

import {
  createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes,
} from "node:crypto";

/** The key by which a holder opens what is sealed to it: the public half to give, the private half to keep. */
export interface BoxKey {
  readonly boxPublicKey: string;
  readonly boxPrivateKey: string;
}

/** A secret sealed to one holder: the fresh public half it was sealed with, and the seal. */
export interface Sealed {
  readonly epk: string;
  readonly wrap: string;
}

export class BoxError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "BoxError";
    Object.setPrototypeOf(this, BoxError.prototype);
  }
}

/** A new key. */
export function newBoxKey(): BoxKey {
  const pair = generateKeyPairSync("x25519");
  return {
    boxPublicKey: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    boxPrivateKey: pair.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
  };
}

const publicKey = (key: string) => createPublicKey({ key: Buffer.from(key, "base64"), type: "spki", format: "der" });
const privateKey = (key: string) => createPrivateKey({ key: Buffer.from(key, "base64"), type: "pkcs8", format: "der" });

/** The public half of a key, read off its private half. */
export function publicHalfOf(boxPrivateKey: string): string {
  return createPublicKey(privateKey(boxPrivateKey).export({ type: "pkcs8", format: "pem" }) as string)
    .export({ type: "spki", format: "der" })
    .toString("base64");
}

/** A key for one seal, from the two halves that meet, and both public halves. */
function wrapKey(shared: Buffer, epk: string, holderPublic: string): Buffer {
  return Buffer.from(hkdfSync("sha256", shared, Buffer.from(epk + holderPublic, "utf8"), "dil/backup/wrap", 32));
}

/** AES-256-GCM: nonce, body, tag. */
export function gcmSeal(key: Buffer, plain: Buffer, aad: string): Buffer {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([nonce, body, c.getAuthTag()]);
}

export function gcmOpen(key: Buffer, sealed: Buffer, aad: string, what: string): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(sealed.subarray(sealed.length - 16));
  try {
    return Buffer.concat([d.update(sealed.subarray(12, sealed.length - 16)), d.final()]);
  } catch {
    throw new BoxError(`${what} does not open under this key, or was altered`);
  }
}

/** Seal `secret` to the holder of `holderPublic`, bound to `aad`. */
export function sealTo(holderPublic: string, secret: Buffer, aad: string): Sealed {
  const eph = generateKeyPairSync("x25519");
  const epk = eph.publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const shared = diffieHellman({ privateKey: eph.privateKey, publicKey: publicKey(holderPublic) });
  return { epk, wrap: gcmSeal(wrapKey(shared, epk, holderPublic), secret, aad).toString("base64") };
}

/** Open what was sealed to the holder of `holderPrivate`. Throws when it is not theirs, or was altered. */
export function openFrom(holderPrivate: string, sealed: Sealed, aad: string, what = "the seal"): Buffer {
  const shared = diffieHellman({ privateKey: privateKey(holderPrivate), publicKey: publicKey(sealed.epk) });
  return gcmOpen(wrapKey(shared, sealed.epk, publicHalfOf(holderPrivate)), Buffer.from(sealed.wrap, "base64"), aad, what);
}
