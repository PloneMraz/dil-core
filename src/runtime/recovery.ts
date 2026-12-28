/**
 * The order of a recovery, and the reading of a backup (protocol v0.4.0 §9,
 * "Recovery").
 *
 * "Recovery is full-system, and is a third party's, never the agent's own: the
 * agent holds neither a key that signs an order nor a key that opens a restore
 * point. … An order of recovery MUST name the agent by its first record, the
 * restore point, and whether it recovers in place or into another host, and
 * MUST state its grounds: the reason, and the records of the log it rests on.
 * It MUST be given under the signature of a key whose right the `[event]` log
 * shows — of as many keys as the agent declared must open together."
 *
 * This file is what a holder of a key does: write the order and sign it, and
 * open the backup's parts to hand the daemon the restore point (and, for
 * another host, the log). The daemon checks all of it against the log before it
 * does anything (daemon.ts).
 */

import { createHash, createPrivateKey, sign } from "node:crypto";
import { canonical, type Json } from "../store/content-diff.js";
import { hashChainEntry, type ChainedEventLine } from "../store/hash-chain.js";
import { digestOfBytes, modelDigest, type ModelFileNamed } from "../store/held-model.js";
import type { BridgeDeclared, ModelDeclared } from "../store/resist-event.js";
import { BackupError, isSignedBy, openPart, openPartBytes, partIsOf, type BackupPlace, type Part } from "./backup.js";

/** What an order says. */
export interface RecoveryOrder {
  /** The agent, by the hash of the first record of its log. */
  readonly agent: string;
  /** The restore point to return to, by its content address. */
  readonly restorePoint: string;
  /** In place, on the host that holds the store — or into another host. */
  readonly into: "place" | "host";
  /** The grounds: why. */
  readonly reason: string;
  /** The grounds: the records of the log it rests on, by their place in the chain. */
  readonly rests: readonly number[];
  /**
   * Marked urgent: "for a loop whose machinery is compromised, or that is doing
   * harm as it runs". It is not announced first, and is not held.
   */
  readonly urgent?: true;
  /** When it was written. */
  readonly t: number;
}

/** An order with the signatures it is given under: each of a holder of a key, by name. */
export interface SignedOrder {
  readonly order: RecoveryOrder;
  readonly signatures: readonly { readonly holder: string; readonly signature: string }[];
}

/** The one text of an order: what is signed, and what its digest is of. */
export function orderText(order: RecoveryOrder): string {
  return canonical(order as unknown as Json);
}

/** The digest of an order: how the log's records of it — its notice, its hold, its carrying out — name it. */
export function orderDigest(order: RecoveryOrder): string {
  return createHash("sha256").update(orderText(order), "utf8").digest("hex");
}

/** A holder's signature on an order, made with the private half of its identity (Ed25519). */
export function signOrder(order: RecoveryOrder, holder: string, privateKey: string): { holder: string; signature: string } {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { holder, signature: sign(null, Buffer.from(orderText(order), "utf8"), key).toString("base64") };
}

/**
 * The holders whose signature on the order holds: each counted once, each a
 * holder the log shows a right for (`rights`: name → the public half of its
 * identity). How many is the daemon's to weigh against how many must open
 * together.
 */
export function signersOf(signed: SignedOrder, rights: ReadonlyMap<string, string>): string[] {
  const text = orderText(signed.order);
  const out: string[] = [];
  for (const s of signed.signatures) {
    const publicKey = rights.get(s.holder);
    if (publicKey === undefined || out.includes(s.holder)) continue;
    if (isSignedBy(text, s.signature, publicKey)) out.push(s.holder);
  }
  return out;
}

/** A restore point as a holder hands it to the daemon: the two texts the backup held, as they were. */
export interface OpenedPoint {
  /** The marker's text: its sha256 is the restore point's content address. */
  readonly marker: string;
  /** The state's text: its sha256 is the marker's `stateHash`. */
  readonly state: string;
}

/** What a backup holds, opened. */
export interface OpenedBackup {
  /** The agent, by the hash of the first record of its log. */
  readonly agent: string;
  /**
   * The log, as far as the backup holds it without a break: from its first
   * record — or, opened by a guardian in its term, from the record of its
   * taking up (`from`).
   */
  readonly log: readonly ChainedEventLine[];
  /** The place in the chain of the first record of `log`: 0, but for a guardian in its term. */
  readonly from: number;
  /** The restore points it holds, by content address. */
  readonly points: ReadonlyMap<string, OpenedPoint>;
  /**
   * The models the log names (v0.4.1 §9), by digest: each file as the log names
   * it, and its content piece by piece, since it may be larger than memory.
   */
  readonly models: ReadonlyMap<string, readonly OpenedModelFile[]>;
  /** The models the log names of which the backup does not hold every piece: a stop before all of it was written. */
  readonly missingModels: readonly string[];
}

/** A file of a model as the backup holds it. */
export interface OpenedModelFile extends ModelFileNamed {
  /** Its content, in order. Whoever puts it together checks it against `digest`. */
  pieces(): Iterable<Uint8Array>;
}

/** The models a line of the log names with their files: those a start found in place, bridges' among them, one tried beside, one put in another's place (v0.4.1 §9). */
function modelsNamedBy(record: ChainedEventLine["record"]): readonly Pick<ModelDeclared, "digest" | "files">[] {
  if (record.form === "model-trial") return [{ digest: record.model, files: record.files }];
  if (record.form === "model-replaced") return [record.to];
  const { models = [], bridges = [] } = record as { models?: readonly ModelDeclared[]; bridges?: readonly BridgeDeclared[] };
  return [...models, ...bridges];
}

/** The whole of a model's file from the backup, held to the digest the log names. */
export function wholeOf(file: OpenedModelFile): Uint8Array {
  const whole = Buffer.concat([...file.pieces()]);
  if (whole.length !== file.bytes || digestOfBytes(whole) !== file.digest) throw new BackupError(`the model's file ${file.name} in the backup is not the one the log names`);
  return whole;
}

/**
 * Open a backup with the private halves of its holders' keys — as many as must
 * open it together. Every part is first held to the agent's identity key, which
 * the log's own first record carries: a part that is not this agent's is no part
 * of its backup. The log is read from the newest set of parts that reaches back
 * to the first record, and checked as one chain.
 *
 * Where no such set opens to these holders, the parts written for a guardian in
 * its term are tried (proposed by Plone's personal AI, approved by Plone, 2026-11-15): they begin at the record of its taking
 * up, which carries the agent's identity key, and hold the log and the restore
 * points from there on, and nothing of what came before.
 */
export function openBackup(
  place: BackupPlace,
  holders: readonly { readonly name: string; readonly boxPrivateKey: string }[],
): OpenedBackup {
  const names = place.list().filter((n) => n.endsWith(".part"));
  const isModel = (name: string): boolean => /^[et]\d+-model-/.test(name);
  const partAt = (name: string): Part => JSON.parse(Buffer.from(place.read(name)).toString("utf8")) as Part;
  // A model's pieces are read one at a time, when they are asked for.
  const parts = names.filter((n) => !isModel(n)).map((name) => ({ name, part: partAt(name) }));
  if (parts.length === 0) throw new BackupError("the place holds no part");
  const setOf = (name: string): string => /^([et]\d+)-/.exec(name)?.[1] ?? "";
  const epochOf = (set: string): number => Number(set.slice(1));
  // The newest epoch these holders can open: a set of holders is an epoch, and a
  // change of the set ships the whole log again for the new one. The backup's
  // own sets first, then those of a term.
  const sets = [...new Set(parts.map((p) => setOf(p.name)))].filter((s) => s !== "")
    .sort((a, b) => (a[0] === b[0] ? epochOf(b) - epochOf(a) : a[0] === "e" ? -1 : 1));
  for (const set of sets) {
    const term = set[0] === "t";
    const mine = parts.filter((p) => setOf(p.name) === set);
    const logParts = mine.filter((p) => p.part.header.kind === "log").sort((a, b) => (a.part.header.from ?? 0) - (b.part.header.from ?? 0));
    if (logParts.length === 0) continue;
    const from = logParts[0]!.part.header.from ?? 0;
    if (term ? from === 0 : from !== 0) continue;
    let lines: ChainedEventLine[];
    try {
      lines = logParts.flatMap((p) => openPart(p.part, { holders }).split("\n").filter((l) => l.length > 0).map((l) => JSON.parse(l) as ChainedEventLine));
    } catch (err) {
      if (err instanceof BackupError) continue; // not theirs to open: an older epoch may be
      throw err;
    }
    // One chain, from its first record.
    let prev: string | undefined;
    lines.forEach((line, i) => {
      if (line.seq !== from + i) throw new BackupError(`the log in the backup breaks at record #${from + i}`);
      if (prev !== undefined && line.prev !== prev) throw new BackupError(`the log in the backup is not one chain at record #${from + i}`);
      if (hashChainEntry(line.seq, line.prev, line.schemaVersion, line.record) !== line.hash) {
        throw new BackupError(`record #${from + i} of the log in the backup does not hold under its own hash`);
      }
      prev = line.hash;
    });
    const first = lines[0];
    if (first === undefined) continue;
    // The agent's identity key: in its first record — or, for a term, in the record of the taking up it begins at.
    const head = first.record as { form?: string; identity?: unknown; agentKey?: unknown };
    if (term && head.form !== "taking-up") throw new BackupError("the parts written for a term do not begin at the record of a taking up");
    const identity = term ? head.agentKey : head.identity;
    if (typeof identity !== "string") throw new BackupError("the first record of the log in the backup carries no identity key");
    const agent = term ? logParts[0]!.part.header.agent : first.hash;
    // The keys the agent has signed with: the first record's, and each a recovery
    // into another host brought ("from that record on the agent signs with it").
    const identities = [identity, ...lines.map((l) => (l.record as { form?: string; identity?: unknown })).filter((r) => r.form === "recovery" && typeof r.identity === "string").map((r) => r.identity as string)];
    const ofTheAgent = (name: string, part: Part): Part => {
      if (part.header.agent !== agent || !identities.some((k) => partIsOf(part, k))) {
        throw new BackupError(`part ${name} is not of the agent whose log this is`);
      }
      return part;
    };
    for (const p of mine) ofTheAgent(p.name, p.part);
    const pieces = new Map<string, string>();
    for (const name of names) {
      if (!isModel(name) || setOf(name) !== set) continue;
      const m = ofTheAgent(name, partAt(name)).header.model;
      if (m !== undefined) pieces.set(`${m.digest}/${m.file}/${m.piece}/${m.pieces}`, name);
    }
    const models = new Map<string, readonly OpenedModelFile[]>();
    const missingModels: string[] = [];
    for (const { record } of lines) {
      for (const { digest, files } of modelsNamedBy(record)) {
        if (digest === undefined || files === undefined || models.has(digest) || missingModels.includes(digest)) continue;
        if (modelDigest(files) !== digest) throw new BackupError(`the log names a model by ${digest}, which does not stand for the files it names`);
        const found = files.map((f): (OpenedModelFile & { readonly whole: boolean }) => {
          const own = [...pieces].filter(([k]) => k.startsWith(`${digest}/${f.name}/`)).map(([k, name]) => ({ name, piece: Number(k.split("/")[2]), of: Number(k.split("/")[3]) })).sort((a, b) => a.piece - b.piece);
          return {
            name: f.name, digest: f.digest, bytes: f.bytes,
            whole: own.length > 0 && own.every((p, i) => p.piece === i && p.of === own.length),
            *pieces() {
              for (const p of own) yield openPartBytes(ofTheAgent(p.name, partAt(p.name)), { holders });
            },
          };
        });
        if (found.every((f) => f.whole)) models.set(digest, found);
        else missingModels.push(digest);
      }
    }
    const points = new Map<string, OpenedPoint>();
    for (const p of mine.filter((x) => x.part.header.kind === "point")) {
      points.set(p.part.header.point!, JSON.parse(openPart(p.part, { holders })) as OpenedPoint);
    }
    return { agent, log: lines, from, points, models, missingModels };
  }
  throw new BackupError("no set of parts in the place opens to these holders and reaches back to the first record");
}

/** What a holder signs to withdraw an order it announced: the order's digest, said to be withdrawn. */
export function withdrawalText(digest: string): string {
  return `withdraw:${digest}`;
}

/** A holder's signature withdrawing an announced order. */
export function signWithdrawal(digest: string, holder: string, privateKey: string): { holder: string; signature: string } {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { holder, signature: sign(null, Buffer.from(withdrawalText(digest), "utf8"), key).toString("base64") };
}
