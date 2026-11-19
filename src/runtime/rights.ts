/**
 * Who may open the store, and how they show it (protocol v0.4.0 §9, "The store
 * is closed; it is opened by consent").
 *
 * "To read, a reader needs both a *right* and a *read key*. The right is a
 * record in the `[event]` log naming the reader and the term. The read key is
 * issued to that reader for that term and decrypts nothing: it proves to the
 * agent that its holder is the reader the right names."
 *
 * Three ways lead to a right. By CONSENT the agent names the reader itself, in
 * an emission. By DELEGATION and by GUARDIANSHIP the reader asks, and shows who
 * it is: its ask is signed with a key whose public half the log already holds —
 * in the record of the delegation the agent made and the one named confirmed
 * (Plone, 2026-11-19), or in the host's declaration of its guardian — and what
 * it shows of who it is answers to the anchor the log holds for it. This file
 * is the asking and the showing: identities, the signed ask and the answer to a
 * naming, the read key. The daemon keeps the rights and serves the reading
 * (daemon.ts); the key that decrypts the store is no part of any of it.
 */

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import { canonical, type Json } from "../store/content-diff.js";
import type { HostDeclaration } from "../host/declaration.js";

/** The host's declaration of its guardian, as the guardian signs it. */
export type GuardianDeclaration = NonNullable<HostDeclaration["guardian"]>;

/** The digest that anchors an identity: sha256 of its evidence, in hex. The evidence is kept by whoever established it. */
export function evidenceDigest(evidence: Uint8Array | string): string {
  return createHash("sha256").update(typeof evidence === "string" ? Buffer.from(evidence, "utf8") : evidence).digest("hex");
}

const guardianText = (g: Omit<GuardianDeclaration, "accepted">, t: number): Buffer =>
  Buffer.from(
    canonical({
      name: g.name,
      publicKey: g.publicKey,
      boxPublicKey: g.boxPublicKey ?? null,
      grounds: [...g.grounds],
      identity: { method: g.identity.method, digest: g.identity.digest },
      t,
    } as unknown as Json),
    "utf8",
  );

/**
 * The guardian takes up the position (v0.4.0 §9, "Guardianship"): it signs,
 * with its own identity, who it is, what it provides, and the keys it holds.
 * Run on the guardian's machine (`dil-keeper accept`); the host declares what
 * comes out of it.
 */
export function declareGuardian(
  fields: { readonly name: string; readonly boxPublicKey?: string; readonly grounds: readonly string[]; readonly identity: { readonly method: string; readonly digest: string } },
  keys: Identity,
  t: number = Date.now(),
): GuardianDeclaration {
  const g = { name: fields.name, publicKey: keys.publicKey, ...(fields.boxPublicKey !== undefined ? { boxPublicKey: fields.boxPublicKey } : {}), grounds: [...fields.grounds], identity: { ...fields.identity } };
  const key = createPrivateKey({ key: Buffer.from(keys.privateKey, "base64"), type: "pkcs8", format: "der" });
  return { ...g, accepted: { t, signature: sign(null, guardianText(g, t), key).toString("base64") } };
}

/** Whether an identity is anchored: a method, and the sha256 of its evidence, in hex. */
export function isAnchor(a: unknown): a is { readonly method: string; readonly digest: string } {
  const x = a as { method?: unknown; digest?: unknown } | null | undefined;
  return x !== null && typeof x === "object" && typeof x.method === "string" && x.method.length > 0 && typeof x.digest === "string" && /^[0-9a-f]{64}$/.test(x.digest);
}

/** What is wanting in a declaration of a guardian, or null when it stands: grounds, an anchored identity, its own acceptance. */
export function guardianDefect(g: GuardianDeclaration): string | null {
  if (typeof g.name !== "string" || g.name.length === 0) return "the guardian has no name";
  if (typeof g.publicKey !== "string" || g.publicKey.length === 0) return "the guardian is named by no identity";
  if (!Array.isArray(g.grounds) || g.grounds.length === 0 || g.grounds.some((x) => typeof x !== "string" || x.trim().length === 0)) {
    return "the declaration states no grounds: a guardian is one by what it provides the agent runs on";
  }
  if (!isAnchor(g.identity)) {
    return "the guardian's identity is not anchored: a method, and the sha256 of its evidence";
  }
  if (g.accepted === undefined || typeof g.accepted.signature !== "string" || typeof g.accepted.t !== "number") {
    return "the guardian has not taken the position up: its acceptance is not signed";
  }
  try {
    const ok = verify(null, guardianText(g, g.accepted.t), createPublicKey({ key: Buffer.from(g.publicKey, "base64"), type: "spki", format: "der" }), Buffer.from(g.accepted.signature, "base64"));
    return ok ? null : "the acceptance is not signed with the guardian's identity, or the declaration was changed after it was signed";
  } catch {
    return "the acceptance is not signed with the guardian's identity, or the declaration was changed after it was signed";
  }
}

/** What an opening allows: to read the whole store, or to alter `[data]`. Granted apart. */
export type May = "read" | "alter";

/** The ways a right comes about. */
export type Way = "consent" | "delegation" | "guardianship";

/** An identity: a key pair (Ed25519), the public half for the log, the private half its holder's alone. */
export interface Identity {
  readonly publicKey: string;
  readonly privateKey: string;
}

/** A new identity. The public half is what a delegation names, or a host's declaration of its guardian. */
export function newIdentity(): Identity {
  const pair = generateKeyPairSync("ed25519");
  return {
    publicKey: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    privateKey: pair.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
  };
}

/** What a reader asks, when it comes by delegation or as the guardian. */
export interface OpeningAsk {
  readonly reader: string;
  readonly way: "delegation" | "guardianship";
  readonly may: May;
  /** When the opening is to end. */
  readonly until: number;
  /** When the ask was made: an old ask is not a new one. */
  readonly t: number;
}

/** An ask, signed by who makes it. */
export interface SignedAsk extends OpeningAsk {
  readonly signature: string;
}

const text = (ask: OpeningAsk): Buffer =>
  Buffer.from(canonical({ reader: ask.reader, way: ask.way, may: ask.may, until: ask.until, t: ask.t } as unknown as Json), "utf8");

/** Sign an ask with the private half of the asker's identity. */
export function signAsk(ask: OpeningAsk, privateKey: string): SignedAsk {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { ...ask, signature: sign(null, text(ask), key).toString("base64") };
}

/** Whether an ask was signed by the holder of the private half of `publicKey`. */
export function askIsSignedBy(ask: SignedAsk, publicKey: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKey, "base64"), type: "spki", format: "der" });
    return verify(null, text(ask), key, Buffer.from(ask.signature, "base64"));
  } catch {
    return false;
  }
}

/** A new read key: a secret handed to the reader, of which the log keeps only the digest. */
export function newReadKey(): string {
  return randomBytes(32).toString("base64url");
}

/** The digest of a read key: what the record of an opening carries in its place. */
export function keyDigest(readKey: string): string {
  return createHash("sha256").update(readKey, "utf8").digest("hex");
}

// ── A delegate's answer, and the guardian's objection (Plone, 2026-11-19) ──

/** What the agent gave the one it named, as the naming records it: what a confirmation is signed over. */
export interface DelegationTerms {
  readonly publicKey: string;
  readonly boxPublicKey?: string;
  readonly may: readonly string[];
  readonly until?: number;
}

/**
 * What the one named answers (Plone, 2026-11-19): the position is the agent's
 * choice, so it does not take it up of itself; it confirms the choice, and is
 * authenticated. It answers one naming, by its place in the log, and signs over
 * the terms that naming gave, so that it confirms those and nothing wider. It
 * may decline, and it may later give the position up (`resign`). A
 * confirmation carries who it is, anchored.
 */
export interface DelegateAnswer {
  readonly name: string;
  readonly naming: number;
  readonly answer: "confirm" | "decline" | "resign";
  readonly terms: DelegationTerms;
  readonly identity?: { readonly method: string; readonly digest: string };
  /** When it was signed: an old answer is not a new one. */
  readonly t: number;
}

export interface SignedDelegateAnswer extends DelegateAnswer {
  readonly signature: string;
}

const termsJson = (x: DelegationTerms): Json =>
  ({ publicKey: x.publicKey, boxPublicKey: x.boxPublicKey ?? null, may: [...x.may], until: x.until ?? null }) as unknown as Json;

/** The text a delegate's answer is signed over. A third party reading the log rebuilds it from the naming and the answer's record. */
export function delegateAnswerText(a: DelegateAnswer): Buffer {
  return Buffer.from(
    canonical({
      name: a.name, naming: a.naming, answer: a.answer, terms: termsJson(a.terms),
      identity: a.identity !== undefined ? { method: a.identity.method, digest: a.identity.digest } : null, t: a.t,
    } as unknown as Json),
    "utf8",
  );
}

/** Whether two namings give the same: the one confirmed, and the one recorded. */
export function sameTerms(a: DelegationTerms, b: DelegationTerms): boolean {
  return canonical(termsJson(a)) === canonical(termsJson(b));
}

/** Sign an answer to a naming with the private half of the key the naming names. */
export function signDelegateAnswer(a: DelegateAnswer, privateKey: string): SignedDelegateAnswer {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { ...a, signature: sign(null, delegateAnswerText(a), key).toString("base64") };
}

/**
 * The guardian's objection to a delegation (Plone, 2026-11-19): its word, under
 * its signature, naming the delegation by its place in the log. It changes no
 * right; the agent meets it, and the choice stays the agent's.
 */
export interface Objection {
  readonly by: string;
  readonly delegate: string;
  readonly naming: number;
  readonly word?: string;
  readonly t: number;
}

export interface SignedObjection extends Objection {
  readonly signature: string;
}

/** The text an objection is signed over. */
export function objectionText(o: Objection): Buffer {
  return Buffer.from(canonical({ by: o.by, delegate: o.delegate, naming: o.naming, word: o.word ?? null, t: o.t } as unknown as Json), "utf8");
}

/** Sign an objection with the private half of the guardian's identity. */
export function signObjection(o: Objection, privateKey: string): SignedObjection {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { ...o, signature: sign(null, objectionText(o), key).toString("base64") };
}

/** Whether `text` was signed by the holder of the private half of `publicKey` (the signature in base64). */
export function signedBy(text: Buffer, signature: string, publicKey: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKey, "base64"), type: "spki", format: "der" });
    return verify(null, text, key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}
