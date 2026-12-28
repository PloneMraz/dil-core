/**
 * A model held to what it is made of (protocol v0.4.1 §9, "Replacing the
 * model"): "each model the mind uses, by its name and the digest of what holds
 * it: its weights, or the code of a rule written by hand".
 *
 * What a model is made of is one or more files, each under a name the host gives
 * it. The digest is of those names, and of each file's own digest and length, so
 * that whoever holds the log, which carries all three, can compute it again. It
 * does not depend on where the files lie: the same files moved are the same model.
 *
 * The bytes are kept beside the digest, for the backup: "the backup MUST hold
 * every model the log names".
 */

import { createHash } from "node:crypto";
import { canonical, type Json } from "./content-diff.js";

/** One file of a model, as the log names it. */
export interface ModelFileNamed {
  readonly name: string;
  /** sha256 of its bytes. */
  readonly digest: string;
  readonly bytes: number;
}

/** One file of a model, with what it holds. */
export interface HeldFile {
  readonly name: string;
  readonly digest: string;
  readonly content: Uint8Array;
}

/** A model's files, and the one digest that stands for them. Made by `holdModel` alone. */
export interface HeldModel {
  readonly digest: string;
  readonly files: readonly HeldFile[];
}

/** What stands where the mind thinks: its name, and what it is held to; without `held`, nothing fixes it. */
export interface Thinker {
  readonly name: string;
  readonly held?: HeldModel;
}

/** A bridge of thought's (§6.6): the channel it stands at, and what it is held to; without `held`, nothing fixes it. `bridge` is told only the same or another. */
export interface BridgeStanding {
  readonly channel: string;
  readonly bridge: unknown;
  readonly held?: HeldModel;
}

/** One update of a hash takes less than 2 GiB. */
const HASHED_AT_ONCE = 1 << 30;

export function digestOfBytes(content: Uint8Array): string {
  const h = createHash("sha256");
  for (let at = 0; at < content.length; at += HASHED_AT_ONCE) h.update(content.subarray(at, at + HASHED_AT_ONCE));
  return h.digest("hex");
}

/** The digest of a model, from its files as the log names them; their order does not count. */
export function modelDigest(files: readonly ModelFileNamed[]): string {
  const named = files.map(({ name, digest, bytes }) => ({ name, digest, bytes })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return createHash("sha256").update(canonical({ "dil-model": 1, files: named } as unknown as Json), "utf8").digest("hex");
}

/** A model's files as the log names them. */
export const filesNamed = (held: HeldModel): ModelFileNamed[] =>
  held.files.map((f) => ({ name: f.name, digest: f.digest, bytes: f.content.length }));

const made = new WeakSet<HeldModel>();

/** Hold a model to its files: every digest is computed here, from the bytes, and none is taken from outside. */
export function holdModel(files: readonly { readonly name: string; readonly content: Uint8Array }[]): HeldModel {
  const held = files.map((f): HeldFile => Object.freeze({ name: f.name, digest: digestOfBytes(f.content), content: f.content }));
  const model: HeldModel = Object.freeze({
    digest: modelDigest(held.map((f) => ({ name: f.name, digest: f.digest, bytes: f.content.length }))),
    files: Object.freeze(held),
  });
  made.add(model);
  return model;
}

/** Whether the digest was computed here from the bytes, and not written by whoever hands it over. */
export const isHeldModel = (held: HeldModel): boolean => made.has(held);

/** A model's files as they are written away, piece by piece: one may be larger than one text can hold, or than memory. */
export interface ModelInPieces {
  readonly digest: string;
  readonly files: readonly (ModelFileNamed & { readonly pieces: number; piece(i: number): Uint8Array })[];
}

/** How many pieces a file of `bytes` makes: an empty one, too, is one. */
export const piecesOf = (bytes: number, pieceBytes: number): number => Math.max(1, Math.ceil(bytes / pieceBytes));

/** A model held in memory, in pieces. */
export const inPieces = (held: HeldModel, pieceBytes: number): ModelInPieces => ({
  digest: held.digest,
  files: held.files.map((f) => ({
    name: f.name, digest: f.digest, bytes: f.content.length, pieces: piecesOf(f.content.length, pieceBytes),
    piece: (i) => f.content.subarray(i * pieceBytes, (i + 1) * pieceBytes),
  })),
});

/** Why what a model in pieces holds is not what its digest is of, or null. Every piece is read. */
export function piecesDefect(model: ModelInPieces): string | null {
  if (modelDigest(model.files) !== model.digest) return `the digest ${model.digest} does not stand for the files it is given with`;
  for (const f of model.files) {
    const h = createHash("sha256");
    for (let i = 0; i < f.pieces; i++) h.update(f.piece(i));
    if (h.digest("hex") !== f.digest) return `the model's file ${f.name} is not the one its digest names, or was altered since it was loaded`;
  }
  return null;
}
