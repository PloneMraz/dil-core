/**
 * Shipping the backup (protocol v0.4.0 §9, "The backup"): at each commit, what
 * the log has gained since the last shipment, and the restore point, go to the
 * place as parts sealed for those who hold a key (backup.ts).
 *
 * "It is the agent's second life, and it MUST be written whether or not anyone
 * holds a key to it." While holders exist the host writes parts it cannot read.
 * While none does, it writes them under a key it holds in trust, and says so to
 * the agent. A set of holders is an EPOCH: when the set changes — a holder
 * named, a right withdrawn, the number that must open together changed — the
 * whole log is shipped again for the new set, since the host cannot open the
 * parts it made for the old one; and the key held in trust, if there was one,
 * is kept no longer.
 *
 * With the log go the models it names (v0.4.1 §9, "the backup MUST hold every
 * model the log names"): once for each set of holders, in pieces.
 *
 * A guardian in its term (proposed by Plone's personal AI, approved by Plone, 2026-11-15) is not among the holders of the
 * backup: the past is not yet its to open. Beside the backup a second stream is
 * written for it, with the other holders, from the record of its taking up on
 * (`from`, `stream: "t"`): the restore points made since are the ones it may
 * order a recovery to. That stream is never held in trust; with no holder it is
 * not written.
 */

import { randomBytes } from "node:crypto";
import { canonical, type Json } from "../store/content-diff.js";
import type { ChainedEventLine } from "../store/hash-chain.js";
import { digestOfBytes, type HeldModel } from "../store/held-model.js";
import { BackupError, makePart, partName, type Holder } from "./backup.js";
import { BACKUP_MODEL_PIECE, BACKUP_PART_RECORDS } from "./decisions.js";

/** What the daemon keeps, beside the store and sealed, of where the backup stands. */
export interface BackupState {
  /** Which set of holders the parts are being sealed for. */
  epoch: number;
  /** How many records of the log this epoch's parts hold. */
  shipped: number;
  /** The last restore point made: the next one's parent. */
  head: string | null;
  /** The set of holders this epoch is for, as one text. */
  holdersKey: string;
  /** The models this epoch's parts hold, by digest. */
  models?: string[];
  /** The key held in trust while no one holds a key (base64); absent otherwise. */
  trust?: string;
  /** Whether the agent has been told, this time, that no one holds a key. */
  vacancySaid: boolean;
}

export const newBackupState = (): BackupState => ({ epoch: 0, shipped: 0, head: null, holdersKey: "", vacancySaid: false });

export interface ShipDeps {
  /** The place: the host is given what adds, and nothing that alters or removes. */
  readonly place: { add(name: string, bytes: Uint8Array): void; has(name: string): boolean };
  /** The agent, by the hash of the first record of its log. */
  readonly agent: () => string;
  readonly identity: { sign(text: string): string };
  readonly lines: (from: number) => Iterable<ChainedEventLine>;
  readonly holders: () => { readonly holders: readonly Holder[]; readonly together: number };
  readonly state: BackupState;
  /** The models the log names and the mind runs with (v0.4.1 §9). */
  readonly models?: () => readonly HeldModel[];
  /** Tell the agent that no one holds a key to its backup. */
  readonly onVacancy: () => void;
  /** The place in the log this stream begins at; 0, the whole log, when absent. */
  readonly from?: () => number;
  /** "t": the stream written for a guardian in its term. */
  readonly stream?: "e" | "t";
}

/** A restore point as it is shipped: its address, its two texts, and its place in the log. */
export interface ShippedPoint {
  readonly hash: string;
  readonly marker: string;
  readonly state: string;
  readonly place: number;
}

/** Ship what the log has gained, and a restore point if one was just made. */
export function ship(deps: ShipDeps, point?: ShippedPoint): void {
  const { state } = deps;
  const { holders, together } = deps.holders();
  const base = deps.from?.() ?? 0;
  const stream = deps.stream ?? "e";
  // The term's stream is for those who hold a key: none, and it is not written.
  if (stream === "t" && holders.length === 0) return;
  const key = canonical({ holders: holders.map((h) => [h.name, h.boxPublicKey]), together, ...(base > 0 ? { from: base } : {}) } as unknown as Json);
  if (key !== state.holdersKey) {
    // Another set of holders: another epoch, and the whole log again for it.
    if (state.holdersKey !== "") state.epoch += 1;
    state.holdersKey = key;
    state.shipped = base;
    state.models = [];
    if (holders.length > 0) {
      // "The host hands over what it held and keeps none of it."
      delete state.trust;
      state.vacancySaid = false;
    }
  }
  if (holders.length === 0) {
    state.trust ??= randomBytes(32).toString("base64");
    if (!state.vacancySaid) {
      state.vacancySaid = true;
      deps.onVacancy();
    }
  }
  const to = {
    holders,
    together: Math.max(1, Math.min(together, holders.length)),
    ...(holders.length === 0 ? { trustKey: Buffer.from(state.trust!, "base64") } : {}),
  };
  const add = (header: Parameters<typeof partName>[1] & { agent: string }, text: string | Uint8Array): void => {
    const name = partName(state.epoch, header, stream);
    // A part that reached the place before the daemon could note it is there already.
    if (deps.place.has(name)) return;
    deps.place.add(name, Buffer.from(JSON.stringify(makePart(header, text, to, deps.identity)), "utf8"));
  };
  const agent = deps.agent();
  let from = state.shipped;
  let batch: string[] = [];
  const flush = (): void => {
    if (batch.length === 0) return;
    const place = from + batch.length;
    add({ agent, kind: "log", place, from }, batch.join("\n"));
    from = place;
    batch = [];
  };
  for (const line of deps.lines(from)) {
    batch.push(JSON.stringify(line));
    if (batch.length >= BACKUP_PART_RECORDS) flush();
  }
  flush();
  state.shipped = from;
  const place = from;
  for (const m of deps.models?.() ?? []) {
    if (state.models?.includes(m.digest)) continue;
    m.files.forEach((f, index) => {
      // What the backup holds under a digest is what the digest is of.
      if (digestOfBytes(f.content) !== f.digest) throw new BackupError(`the model's file ${f.name} was altered in memory since it was loaded`);
      const pieces = Math.max(1, Math.ceil(f.content.length / BACKUP_MODEL_PIECE));
      for (let piece = 0; piece < pieces; piece++) {
        const at = piece * BACKUP_MODEL_PIECE;
        add({ agent, kind: "model", place, model: { digest: m.digest, file: f.name, index, piece, pieces } }, f.content.subarray(at, at + BACKUP_MODEL_PIECE));
      }
    });
    state.models = [...(state.models ?? []), m.digest];
  }
  if (point !== undefined) {
    add({ agent, kind: "point", place: point.place, point: point.hash }, JSON.stringify({ marker: point.marker, state: point.state }));
    if (stream === "e") state.head = point.hash;
  }
}
