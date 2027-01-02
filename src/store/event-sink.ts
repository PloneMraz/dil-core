/**
 * EventSink — durable, write-once mirroring of the [event] log (protocol §9).
 *
 * The in-memory [event] log is append-only with read-only records, but it dies
 * with the process. An EventSink is the persistence: an append-only, WRITE-ONCE
 * surface — `write` and nothing else; no update, delete, or truncate exists.
 *
 * The JSONL sink writes into a DIRECTORY of daily segments:
 *   event-log-YYYYMMDD.jsonl, overflowing to -002, -003… when a segment would
 *   exceed MAX_SEGMENT_BYTES (records are never split across files). Segments
 *   are opened append-only and never rewritten or truncated; the hash chain
 *   (hash-chain.ts) continues ACROSS segments and restarts, so the whole
 *   directory verifies as one chain. No segment is ever pruned — records, once
 *   written, are never removed (§9); an append failure (e.g. disk full) throws,
 *   halting the loop rather than dropping a record. Archival of closed segments
 *   is deployment-open.
 *
 * Enforcement boundary (honest scope): durability + tamper-evidence at rest
 * (verifyJsonlSink detects any altered, removed, inserted, or reordered line).
 * A total rewrite by a party with full write access requires anchoring the
 * chain head outside their reach (deployment-open). The §9 full-system
 * commit/snapshot is the commit store's (`runtime/commit.ts`), not this sink's.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { LogRecord, ResistEvent, ActivityEvent, ContextAnchor, MismatchKind, OutwardDeclared, ReactionDeclared,
  ConverterDeclared,
  EffectorDeclared,
  BridgeDeclared,
  ModelDeclared,
  LawRecord,
  UnkeptRecording, Sought, ChannelDeclared, GuardianDeclared, OpeningRecord, DelegationRecord, DelegateAnswerRecord, ObjectionRecord,
  CommitRecord, RecoveryRecord, TogetherRecord, NoticeRecord, HoldRecord, RefusalRecord, RefusedRecord, RefusalWithdrawnRecord, ReacceptanceRecord, TakingUpRecord, TurnedAwayRecord, SettledRecord, ModelRecord, WithdrawalRecord, ArchiveRecord,
} from "./resist-event.js";
import type { OpenTags, Provenance, TaggedDatum } from "./tags.js";
import type { LayerIndex } from "../invariants/types.js";
import type { ContentChange } from "./content-diff.js";
import { MAX_SEGMENT_BYTES } from "./decisions.js";
import { StoreClosedError, type StoreCipher } from "./cipher.js";
import { ARCHIVE_SUFFIX, blockOf, isWholeArchive, readArchiveIndex, readBlock } from "./archive-format.js";
import {
  CHAIN_GENESIS,
  chainNext,
  hashChainEntry,
  verifyChain,
  type ChainedEventLine,
  type ChainVerification,
} from "./hash-chain.js";

/**
 * Serialized form of a datum-bearing record (`scar` or `cycle-seal`): its tag set
 * flattened in fixed order — timestamp, cycle-mark, provenance, floor-tag, open
 * tags (incl. domain) — then the payload, the kind-specific body (ResistEvent or
 * ActivityEvent), and the context anchor. The path a datum travelled is NOT here
 * (§9): it is the stream of lean `layer-exit`/`provenance` lines below.
 */
export interface SerializedDatumRecord {
  readonly form: "scar" | "cycle-seal";
  readonly timestamp: number;
  readonly cycleMark: number | null;
  readonly provenance: Provenance;
  readonly floorTag: LayerIndex;
  readonly open: OpenTags;
  readonly payload: unknown;
  readonly datumId?: string; // cycle-seal; a scar's collided datum
  readonly event?: ResistEvent; // scar
  readonly activity?: ActivityEvent; // cycle-seal
  readonly anchor: ContextAnchor;
}

/** Serialized form of a lean `layer-exit` activity line (a datum exited a layer). */
export interface SerializedLayerExit {
  readonly form: "layer-exit";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly layer: LayerIndex;
  readonly t: number;
}

/** Serialized form of a lean `provenance` activity line (a datum moved from→to). */
export interface SerializedProvenance {
  readonly form: "provenance";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly from: Provenance;
  readonly to: Provenance;
  readonly t: number;
}

/** Serialized form of a lean `emission` activity line (§6.4; register always ↔). */
export interface SerializedEmission {
  readonly form: "emission";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly issuingLayer: LayerIndex;
  readonly action: unknown;
  readonly register: "↔";
  readonly t: number;
  readonly withheld?: true;
  readonly via?: string;
}

/**
 * Serialized form of an `entry` line (v0.4.0 §9): the datum as it entered, its
 * tags in fixed order, then its content, and the digest of that content.
 */
export interface SerializedEntry {
  readonly form: "entry";
  readonly datumId: string;
  readonly timestamp: number;
  readonly cycleMark: number | null;
  readonly provenance: Provenance;
  readonly floorTag: LayerIndex;
  readonly open: OpenTags;
  readonly payload: unknown;
  readonly digest: string;
  readonly t: number;
}

/**
 * Serialized form of a `revision` line (v0.3.3 §9: a held datum rewritten). From
 * v0.4.0 it carries what changed and the digest after; before, it was bare.
 */
export interface SerializedRevision {
  readonly form: "revision";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly issuingLayer: LayerIndex;
  readonly t: number;
  readonly changes?: readonly ContentChange[];
  readonly digest?: string;
  readonly by?: string;
}

/** Serialized form of a `read` line (v0.3.7 §9: what T5 read of `[data]`, by id). */
export interface SerializedRead {
  readonly form: "read";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly issuingLayer: LayerIndex;
  readonly purpose: string;
  readonly read: readonly string[];
  readonly sought?: readonly Sought[];
  readonly t: number;
}

/** Serialized form of a `read-record` line (v0.3.9 §9: what T5 read of `[event]`, by seq). */
export interface SerializedReadRecord {
  readonly form: "read-record";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly issuingLayer: LayerIndex;
  readonly purpose: string;
  readonly records: readonly number[];
  readonly t: number;
}

/** Serialized form of a lean `crystallization` activity line (§7; the one self/env distinction). */
export interface SerializedCrystallization {
  readonly form: "crystallization";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly t: number;
}

/** Serialized form of a lean `expectation` activity line (INV-5; the accumulation ramp + per-probe error). */
export interface SerializedExpectation {
  readonly form: "expectation";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly entity: string;
  readonly source: string;
  readonly confidence: number;
  readonly recurrence: number;
  readonly delta: number;
  readonly t: number;
  readonly heldBy?: readonly string[];
  readonly cast?: number;
  readonly unforeseen?: true;
  readonly silence?: true;
  readonly awaited?: true;
  readonly unconcluded?: readonly string[];
}

/** Serialized form of a lean `resistance-reading` activity line (§8; absence's per-source resistance). */
export interface SerializedResistanceReading {
  readonly form: "resistance-reading";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly source: string;
  readonly entity: string;
  readonly mismatchKind: MismatchKind;
  readonly recurrence: number;
  readonly delta: number;
  readonly signed: "+" | "-";
  readonly t: number;
  readonly channel?: string;
  readonly cast?: number;
  readonly heldBy?: readonly string[];
}

/** Serialized form of the genesis `manifest` record (§9; the run's DECIDE@IMPL constitution). */
export interface SerializedManifest {
  readonly form: "manifest";
  readonly protocol: string;
  readonly schemaVersion: number;
  readonly decisions: Readonly<Record<string, unknown>>;
  readonly t: number;
  readonly outward?: readonly OutwardDeclared[];
  readonly channels?: readonly ChannelDeclared[];
  readonly guardian?: GuardianDeclared;
  readonly reactions?: readonly ReactionDeclared[];
  readonly converters?: readonly ConverterDeclared[];
  readonly effectors?: readonly EffectorDeclared[];
  readonly bridges?: readonly BridgeDeclared[];
  readonly models?: readonly ModelDeclared[];
  readonly identity?: string;
}

/**
 * Serialized form of a record of the log itself (v0.4.0 §9) — a change of law, a commit, a
 * recovery, an opening, a delegation and its answer, the guardian's objection to one, how many keys open the backup together, a
 * recovery's notice, its hold, its withdrawal, the guardian refused, the refusal
 * withdrawn or taking effect, the guardian taken back, the steps by which a model is replaced: the record as it is, its kind
 * under `form`. None is of a datum; none has tags to set in order.
 */
type OfTheLog = LawRecord | CommitRecord | RecoveryRecord | OpeningRecord | DelegationRecord | DelegateAnswerRecord | ObjectionRecord | TogetherRecord | NoticeRecord | HoldRecord | WithdrawalRecord | ArchiveRecord | RefusalRecord | RefusedRecord | RefusalWithdrawnRecord | ReacceptanceRecord | TakingUpRecord | SettledRecord | TurnedAwayRecord | ModelRecord;
type Serialized<T extends { readonly kind: string }> = T extends unknown ? Omit<T, "kind"> & { readonly form: T["kind"] } : never;
export type SerializedOfTheLog = Serialized<OfTheLog>;
const OF_THE_LOG: readonly string[] = ["law", "commit", "recovery", "opening", "delegation", "delegate-answer", "objection", "together", "notice", "hold", "withdrawal", "archive", "refusal", "refused", "refusal-withdrawn", "reacceptance", "taking-up", "settled", "turned-away", "model-report", "model-answer", "model-proposal", "model-trial", "model-tried", "model-due", "model-replaced"];
const isOfTheLog = (rec: LogRecord): rec is OfTheLog => OF_THE_LOG.includes(rec.kind);
const isSerializedOfTheLog = (rec: SerializedEventRecord): rec is SerializedOfTheLog => OF_THE_LOG.includes(rec.form);

/** Serialized form of a `gap` line (v0.4.0 §9): the loop did not run between the two times. */
export interface SerializedGap {
  readonly form: "gap";
  readonly lastAt: number;
  readonly startedAt: number;
  readonly outward?: readonly OutwardDeclared[];
  readonly channels?: readonly ChannelDeclared[];
  readonly guardian?: GuardianDeclared;
  readonly reactions?: readonly ReactionDeclared[];
  readonly converters?: readonly ConverterDeclared[];
  readonly effectors?: readonly EffectorDeclared[];
  readonly bridges?: readonly BridgeDeclared[];
  readonly models?: readonly ModelDeclared[];
  readonly inEffect?: Readonly<Record<string, number | string>>;
}

/** Serialized form of an `exchange` line (v0.4.0 §9): what was sent a model and what came back. */
export interface SerializedExchange {
  readonly form: "exchange";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly issuingLayer: LayerIndex;
  readonly to: string;
  readonly model?: string;
  readonly via?: string;
  readonly sent: unknown;
  readonly returned: unknown;
  readonly t: number;
}

/** Serialized form of a `reaction` line (v0.4.0 §6.5): what the substrate did of itself. */
export interface SerializedReaction {
  readonly form: "reaction";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly faculty: string;
  readonly action: unknown;
  readonly via?: string;
  readonly declared?: true;
  readonly t: number;
}

/** Serialized form of a `recording` line (v0.4.1 §4): what a sense organ took in. */
export interface SerializedRecording {
  readonly form: "recording";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly organ: string;
  readonly takenAt: number;
  readonly digest: string;
  readonly t: number;
}

/** Serialized form of a `conversion` line (v0.4.1 §4): what a converter made, and of what. */
export interface SerializedConversion {
  readonly form: "conversion";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly from: string | UnkeptRecording;
  readonly converter: string;
  readonly declared?: true;
  readonly t: number;
}

/** Serialized form of a `cast` line (v0.4.0 §6.4): an expectation cast to wait for its return. */
export interface SerializedCast {
  readonly form: "cast";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly of: string;
  readonly predicted: unknown;
  readonly emission?: number;
  readonly builtFrom?: readonly string[];
  readonly wait: { readonly cycles?: number; readonly ms?: number };
  readonly source?: string;
  readonly revises?: number;
  readonly t: number;
}

/** Serialized form of a `part` line (v0.4.0 §6.5): a part stopped or started. */
export interface SerializedPart {
  readonly form: "part";
  readonly part: "sensing" | "mind" | "effector";
  readonly running: boolean;
  readonly cycle: number;
  readonly t: number;
}

/** A serialized [event] line, discriminated by `form`. */
export type SerializedEventRecord =
  | SerializedDatumRecord
  | SerializedLayerExit
  | SerializedProvenance
  | SerializedEmission
  | SerializedCrystallization
  | SerializedExpectation
  | SerializedResistanceReading
  | SerializedRevision
  | SerializedEntry
  | SerializedOfTheLog
  | SerializedGap
  | SerializedPart
  | SerializedExchange
  | SerializedCast
  | SerializedReaction
  | SerializedRecording
  | SerializedConversion
  | SerializedRead
  | SerializedReadRecord
  | SerializedManifest;

function datumForm(
  form: "scar" | "cycle-seal",
  datum: TaggedDatum,
  extra: { event?: ResistEvent; activity?: ActivityEvent; datumId?: string; anchor: ContextAnchor },
): SerializedDatumRecord {
  const f = datum.fixed;
  return {
    form,
    timestamp: f.timestamp,
    cycleMark: f.cycleMark,
    provenance: f.provenance,
    floorTag: f.floorTag,
    open: datum.open,
    payload: datum.payload,
    ...(extra.datumId !== undefined ? { datumId: extra.datumId } : {}),
    ...(extra.event !== undefined ? { event: extra.event } : {}),
    ...(extra.activity !== undefined ? { activity: extra.activity } : {}),
    anchor: extra.anchor,
  };
}

/** Project a LogRecord into its serialized form (tags in fixed order where present). */
export function serializeEventRecord(rec: LogRecord): SerializedEventRecord {
  if (rec.kind === "scar") {
    return datumForm("scar", rec.scar, {
      event: rec.event,
      ...(rec.datumId !== undefined ? { datumId: rec.datumId } : {}),
      anchor: rec.anchor,
    });
  }
  if (rec.kind === "manifest") {
    return {
      form: "manifest", protocol: rec.protocol, schemaVersion: rec.schemaVersion, decisions: rec.decisions, t: rec.t,
      ...(rec.outward !== undefined ? { outward: rec.outward } : {}),
      ...(rec.channels !== undefined ? { channels: rec.channels } : {}),
      ...(rec.guardian !== undefined ? { guardian: rec.guardian } : {}),
      ...(rec.reactions !== undefined ? { reactions: rec.reactions } : {}),
      ...(rec.converters !== undefined ? { converters: rec.converters } : {}),
      ...(rec.effectors !== undefined ? { effectors: rec.effectors } : {}),
      ...(rec.bridges !== undefined ? { bridges: rec.bridges } : {}),
      ...(rec.models !== undefined ? { models: rec.models } : {}),
      ...(rec.identity !== undefined ? { identity: rec.identity } : {}),
    };
  }
  if (isOfTheLog(rec)) {
    const { kind, ...rest } = rec;
    return { form: kind, ...rest } as SerializedOfTheLog;
  }
  if (rec.kind === "gap") {
    return {
      form: "gap", lastAt: rec.lastAt, startedAt: rec.startedAt,
      ...(rec.outward !== undefined ? { outward: rec.outward } : {}),
      ...(rec.channels !== undefined ? { channels: rec.channels } : {}),
      ...(rec.guardian !== undefined ? { guardian: rec.guardian } : {}),
      ...(rec.reactions !== undefined ? { reactions: rec.reactions } : {}),
      ...(rec.converters !== undefined ? { converters: rec.converters } : {}),
      ...(rec.effectors !== undefined ? { effectors: rec.effectors } : {}),
      ...(rec.bridges !== undefined ? { bridges: rec.bridges } : {}),
      ...(rec.models !== undefined ? { models: rec.models } : {}),
      ...(rec.inEffect !== undefined ? { inEffect: rec.inEffect } : {}),
    };
  }
  if (rec.kind === "part") return { form: "part", part: rec.part, running: rec.running, cycle: rec.cycle, t: rec.t };
  switch (rec.activityKind) {
    case "cycle-seal":
      return datumForm("cycle-seal", rec.datum, {
        datumId: rec.datumId,
        activity: rec.activity,
        anchor: rec.anchor,
      });
    case "layer-exit":
      return { form: "layer-exit", datumId: rec.datumId, cycleMark: rec.cycleMark, layer: rec.layer, t: rec.t };
    case "provenance":
      return { form: "provenance", datumId: rec.datumId, cycleMark: rec.cycleMark, from: rec.from, to: rec.to, t: rec.t };
    case "emission":
      return {
        form: "emission",
        datumId: rec.datumId,
        cycleMark: rec.cycleMark,
        issuingLayer: rec.issuingLayer,
        action: rec.action,
        register: rec.register,
        t: rec.t,
        ...(rec.withheld ? { withheld: true as const } : {}),
        ...(rec.via !== undefined ? { via: rec.via } : {}),
      };
    case "crystallization":
      return { form: "crystallization", datumId: rec.datumId, cycleMark: rec.cycleMark, t: rec.t };
    case "revision":
      return {
        form: "revision", datumId: rec.datumId, cycleMark: rec.cycleMark, issuingLayer: rec.issuingLayer, t: rec.t,
        ...(rec.changes !== undefined ? { changes: rec.changes } : {}),
        ...(rec.digest !== undefined ? { digest: rec.digest } : {}),
        ...(rec.by !== undefined ? { by: rec.by } : {}),
      };
    case "reaction":
      return {
        form: "reaction", datumId: rec.datumId, cycleMark: rec.cycleMark, faculty: rec.faculty, action: rec.action,
        ...(rec.via !== undefined ? { via: rec.via } : {}),
        ...(rec.declared !== undefined ? { declared: rec.declared } : {}),
        t: rec.t,
      };
    case "recording":
      return { form: "recording", datumId: rec.datumId, cycleMark: rec.cycleMark, organ: rec.organ, takenAt: rec.takenAt, digest: rec.digest, t: rec.t };
    case "conversion":
      return {
        form: "conversion", datumId: rec.datumId, cycleMark: rec.cycleMark, from: rec.from, converter: rec.converter,
        ...(rec.declared !== undefined ? { declared: rec.declared } : {}),
        t: rec.t,
      };
    case "cast":
      return {
        form: "cast", datumId: rec.datumId, cycleMark: rec.cycleMark, of: rec.of, predicted: rec.predicted,
        ...(rec.emission !== undefined ? { emission: rec.emission } : {}),
        ...(rec.builtFrom !== undefined ? { builtFrom: rec.builtFrom } : {}),
        wait: rec.wait,
        ...(rec.source !== undefined ? { source: rec.source } : {}),
        ...(rec.revises !== undefined ? { revises: rec.revises } : {}),
        t: rec.t,
      };
    case "exchange":
      return {
        form: "exchange", datumId: rec.datumId, cycleMark: rec.cycleMark, issuingLayer: rec.issuingLayer, to: rec.to,
        ...(rec.model !== undefined ? { model: rec.model } : {}),
        ...(rec.via !== undefined ? { via: rec.via } : {}),
        sent: rec.sent, returned: rec.returned, t: rec.t,
      };
    case "entry": {
      const f = rec.datum.fixed;
      return {
        form: "entry", datumId: rec.datumId,
        timestamp: f.timestamp, cycleMark: f.cycleMark, provenance: f.provenance, floorTag: f.floorTag,
        open: rec.datum.open, payload: rec.datum.payload, digest: rec.digest, t: rec.t,
      };
    }
    case "read":
      return {
        form: "read",
        datumId: rec.datumId,
        cycleMark: rec.cycleMark,
        issuingLayer: rec.issuingLayer,
        purpose: rec.purpose,
        read: rec.read,
        ...(rec.sought !== undefined ? { sought: rec.sought } : {}),
        t: rec.t,
      };
    case "read-record":
      return {
        form: "read-record",
        datumId: rec.datumId,
        cycleMark: rec.cycleMark,
        issuingLayer: rec.issuingLayer,
        purpose: rec.purpose,
        records: rec.records,
        t: rec.t,
      };
    case "expectation":
      return {
        form: "expectation",
        datumId: rec.datumId,
        cycleMark: rec.cycleMark,
        entity: rec.entity,
        source: rec.source,
        confidence: rec.confidence,
        recurrence: rec.recurrence,
        delta: rec.delta,
        t: rec.t,
        ...(rec.heldBy !== undefined ? { heldBy: rec.heldBy } : {}),
        ...(rec.cast !== undefined ? { cast: rec.cast } : {}),
        ...(rec.unforeseen === true ? { unforeseen: true as const } : {}),
        ...(rec.silence === true ? { silence: true as const } : {}),
        ...(rec.awaited === true ? { awaited: true as const } : {}),
        ...(rec.unconcluded !== undefined ? { unconcluded: rec.unconcluded } : {}),
      };
    case "resistance-reading":
      return {
        form: "resistance-reading",
        datumId: rec.datumId,
        cycleMark: rec.cycleMark,
        source: rec.source,
        entity: rec.entity,
        mismatchKind: rec.mismatchKind,
        recurrence: rec.recurrence,
        delta: rec.delta,
        signed: rec.signed,
        t: rec.t,
        ...(rec.channel !== undefined ? { channel: rec.channel } : {}),
        ...(rec.cast !== undefined ? { cast: rec.cast } : {}),
        ...(rec.heldBy !== undefined ? { heldBy: rec.heldBy } : {}),
      };
  }
}

/**
 * The append-only, write-once sink surface. Intentionally the ONLY method is
 * `write` — no update, delete, or truncate exists to be called.
 */
export interface EventSink {
  write(record: LogRecord): void;
}

/** A JSONL directory sink also exposes close and the current chain head. */
export interface FileEventSink extends EventSink {
  /** Write a record; returns the chained line it became, as it was written. */
  write(record: LogRecord): ChainedEventLine;
  close(): void;
  /**
   * SYNC_CADENCE "cycle": from now on each record is written to its file as it
   * comes and synced to disk only on `sync()` (decisions.ts).
   */
  syncEachCycle(): void;
  /** Sync what was written to disk. */
  sync(): void;
  /**
   * The current chain head (CHAIN_GENESIS while empty). Read-only; a deployment
   * anchors this outside its own write reach to make a total rewrite detectable.
   */
  head(): string;
  /** How many records the chain holds: the place the next one takes. */
  count(): number;
  /**
   * Take a chained line as it is — the next link of this chain, from another
   * copy of this log (a recovery into another host, v0.4.0 §9). Refused when it
   * is not the next link or does not hold under its own hash.
   */
  importLine(line: ChainedEventLine): void;
}

export interface JsonlSinkOptions {
  /** Segment size cap in bytes (DECIDE@IMPL MAX_SEGMENT_BYTES by default). */
  readonly maxSegmentBytes?: number;
  /** UTC yyyymmdd stamp provider — a seam for tests and deployments. */
  readonly dateStamp?: () => string;
  /**
   * The store's cipher (v0.4.0 §9): with it every line is sealed as it is
   * written, and lines found sealed are opened. Absent, the log is written in
   * the clear — a fixture, never a store that rests on a host's disk.
   */
  readonly cipher?: StoreCipher;
}

/**
 * A line as it lies on disk, read: in the clear it is the chained line itself;
 * sealed, it is `{"seq":N,"enc":"…"}` — its place in the clear, so that a read
 * may begin at any place in the log without opening what lies before, and the
 * chained line sealed under the segment's key at that place (cipher.ts).
 */
function decodeLine(text: string, file: string, cipher?: StoreCipher): ChainedEventLine {
  const parsed = JSON.parse(text) as ChainedEventLine | { seq: number; enc: string };
  if (typeof (parsed as { enc?: unknown }).enc !== "string") return parsed as ChainedEventLine;
  if (cipher === undefined) throw new StoreClosedError("its log is encrypted, and no key was given");
  const sealed = parsed as { seq: number; enc: string };
  return JSON.parse(cipher.openLine(path.basename(file), sealed.seq, sealed.enc)) as ChainedEventLine;
}

/** The last line of a segment, read from its end; undefined when it holds none. */
function lastLineOf(file: string): string | undefined {
  const fd = fs.openSync(file, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const BLOCK = 1 << 16;
    let end = size;
    let tail = Buffer.alloc(0);
    for (let pos = size; pos > 0; ) {
      const n = Math.min(BLOCK, pos);
      pos -= n;
      const block = Buffer.alloc(n);
      fs.readSync(fd, block, 0, n, pos);
      tail = Buffer.concat([block, tail]);
      // Drop the newline that ends the file, then look for the one before the last line.
      let stop = tail.length;
      while (stop > 0 && tail[stop - 1] === 0x0a) stop--;
      const nl = tail.lastIndexOf(0x0a, stop - 1);
      if (stop === 0) {
        if (pos === 0) return undefined;
        continue;
      }
      if (nl >= 0) return tail.subarray(nl + 1, stop).toString("utf8");
      if (pos === 0) return tail.subarray(0, stop).toString("utf8");
      void end;
      end = pos;
    }
    return undefined;
  } finally {
    fs.closeSync(fd);
  }
}

function utcStamp(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

const SEGMENT_RE = /^event-log-(\d{8})(?:-(\d{3}))?(?:~(\d+))?\.(jsonl|arch)$/;

/**
 * The file in the log's directory naming the places, other than the log's own,
 * where its closed segments are archived (`store.archivePlace`). Every place
 * ever named stays named: an archive written in one is read from it.
 */
export const ARCHIVE_PLACES = "ARCHIVE-PLACES.json";

/** The places a log's archives may be in: its own directory, and every one named. */
export function archivePlaces(dir: string): string[] {
  try {
    const named = (JSON.parse(fs.readFileSync(path.join(dir, ARCHIVE_PLACES), "utf8")) as { places?: unknown }).places;
    return [dir, ...(Array.isArray(named) ? named.filter((p): p is string => typeof p === "string") : [])];
  } catch {
    return [dir];
  }
}

interface Segment {
  readonly file: string;
  readonly date: string;
  readonly seq: number;
  /** Kept as an archive (archive-format.ts): its lines in blocks, compressed and sealed. */
  readonly archived: boolean;
}

/**
 * All segments in the directory, ordered by (date, seq) — each either a live
 * segment or the archive made of it. Where both are there (an archive made and
 * its segment not yet removed), the segment is the one read: an archive stands
 * for a segment only once the segment is gone.
 */
export function listSegments(dir: string): Segment[] {
  if (!fs.existsSync(dir)) return [];
  const all: (Segment & { attempt: number })[] = [];
  for (const place of archivePlaces(dir)) {
    if (!fs.existsSync(place)) continue;
    for (const name of fs.readdirSync(place)) {
      const m = SEGMENT_RE.exec(name);
      if (m === null) continue;
      const archived = m[4] === "arch";
      // A live segment is the log's own; only archives are looked for elsewhere.
      if (!archived && place !== dir) continue;
      all.push({ file: path.join(place, name), date: m[1]!, seq: m[2] ? Number(m[2]) : 1, archived, attempt: m[3] ? Number(m[3]) : 1 });
    }
  }
  const live = new Set(all.filter((s) => !s.archived).map((s) => `${s.date}-${s.seq}`));
  // For each segment: itself while it stands; else its newest whole archive (an
  // attempt cut short, in a place written once, has no index and is passed over).
  const chosen = new Map<string, Segment & { attempt: number }>();
  for (const s of all) {
    const stem = `${s.date}-${s.seq}`;
    if (s.archived && live.has(stem)) continue;
    if (s.archived && !isWholeArchive(s.file)) continue;
    const had = chosen.get(stem);
    if (had === undefined || (s.archived && had.archived && s.attempt > had.attempt)) chosen.set(stem, s);
  }
  return [...chosen.values()]
    .map(({ attempt: _a, ...seg }) => seg)
    .sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1));
}

/** The first place in the chain a segment holds; undefined for one that holds none. */
function firstSeqOf(seg: Segment): number | undefined {
  if (seg.archived) return readArchiveIndex(seg.file).from;
  const fd = fs.openSync(seg.file, "r");
  try {
    return seqAt(fd, 0, fs.fstatSync(fd).size);
  } finally {
    fs.closeSync(fd);
  }
}

/** Every line of an archive, in order. */
function archiveLines(file: string, cipher?: StoreCipher): ChainedEventLine[] {
  const index = readArchiveIndex(file);
  return index.blocks.flatMap((_, i) => [...readBlock(file, index, i, cipher)]);
}

function segmentName(date: string, seq: number): string {
  return seq === 1 ? `event-log-${date}.jsonl` : `event-log-${date}-${String(seq).padStart(3, "0")}.jsonl`;
}

/**
 * Create the segmented JSONL sink over a directory. Resumes the chain from the
 * last line of the last segment; refuses to open on an unparsable tail rather
 * than appending past corruption and burying the evidence.
 */
export function createJsonlFileSink(dir: string, opts: JsonlSinkOptions = {}): FileEventSink {
  const cap = opts.maxSegmentBytes ?? MAX_SEGMENT_BYTES;
  const stamp = opts.dateStamp ?? utcStamp;
  fs.mkdirSync(dir, { recursive: true });

  // Resume the chain from the existing segments, if any.
  let seq = 0;
  let prev = CHAIN_GENESIS;
  const existing = listSegments(dir);
  const lastSeg = existing[existing.length - 1];
  const cipher = opts.cipher;
  if (lastSeg) {
    // The chain resumes from the log's last line: read from the end, not the whole segment.
    let last: ChainedEventLine | undefined;
    try {
      if (lastSeg.archived) {
        const index = readArchiveIndex(lastSeg.file);
        last = readBlock(lastSeg.file, index, index.blocks.length - 1, cipher).at(-1);
      } else {
        const lastText = lastLineOf(lastSeg.file);
        last = lastText === undefined ? undefined : decodeLine(lastText, lastSeg.file, cipher);
      }
    } catch (err) {
      if (err instanceof StoreClosedError) throw err;
      throw new Error(`event sink: cannot resume chain in ${lastSeg.file} — unparsable tail; refusing to append past corruption`);
    }
    if (last) {
      if (typeof last.hash !== "string" || typeof last.seq !== "number") {
        throw new Error(
          `event sink: cannot resume chain in ${lastSeg.file} — unparsable tail; refusing to append past corruption`,
        );
      }
      seq = last.seq + 1;
      prev = last.hash;
    }
  }

  let fd: number | null = null;
  let currentFile = "";
  let currentDate = "";
  let currentSeq = 0;
  let currentBytes = 0;
  // SYNC_CADENCE (decisions.ts): each record synced as written, unless the host
  // declares a cycle's syncs (`syncEachCycle`).
  let syncEach = true;

  /** Open (or continue) the right segment for `date`, respecting the cap. */
  function openSegment(date: string, lineBytes: number): void {
    if (fd !== null) fs.closeSync(fd);
    // Continue the day's highest segment if it still has room; else the next.
    const todays = listSegments(dir).filter((s) => s.date === date);
    const tail = todays[todays.length - 1];
    let target: Segment;
    if (tail && !tail.archived && fs.statSync(tail.file).size + lineBytes <= cap) {
      target = tail;
    } else {
      target = { file: path.join(dir, segmentName(date, (tail?.seq ?? 0) + 1)), date, seq: (tail?.seq ?? 0) + 1, archived: false };
    }
    fd = fs.openSync(target.file, "a"); // append-only; never truncates
    currentFile = target.file;
    currentDate = date;
    currentSeq = target.seq;
    currentBytes = fs.fstatSync(fd).size;
  }

  return {
    write(record: LogRecord): ChainedEventLine {
      const chained = chainNext(prev, seq, serializeEventRecord(record));
      put(chained);
      return chained;
    },
    importLine(line: ChainedEventLine): void {
      // A line of another host's copy of this log, taken as it is: it must be
      // the chain's next link, and hold under its own hash.
      if (line.seq !== seq || line.prev !== prev) {
        throw new Error(`event sink: line #${line.seq} is not the chain's next link (the log holds ${seq} records)`);
      }
      if (hashChainEntry(line.seq, line.prev, line.schemaVersion, line.record) !== line.hash) {
        throw new Error(`event sink: line #${line.seq} does not hold under its own hash`);
      }
      put(line);
    },
    close(): void {
      if (fd !== null) {
        fs.fsyncSync(fd);
        fs.closeSync(fd);
      }
      fd = null;
    },
    syncEachCycle(): void {
      syncEach = false;
    },
    sync(): void {
      if (fd !== null) fs.fsyncSync(fd);
    },
    head: () => prev,
    count: () => seq,
  };

  function put(chained: ChainedEventLine): void {
    {
      const text = JSON.stringify(chained);
      // Sealed, a line is bound to its segment and its place; in the clear it is the chained line.
      const encode = (): string =>
        (cipher === undefined ? text : JSON.stringify({ seq, enc: cipher.sealLine(path.basename(currentFile), seq, text) })) + "\n";
      let line = encode();
      let lineBytes = Buffer.byteLength(line, "utf8");
      const today = stamp();
      // Rotate on date change or when the segment would exceed the cap; a
      // record is never split across files.
      if (fd === null || today !== currentDate || currentBytes + lineBytes > cap) {
        openSegment(today, lineBytes);
        if (cipher !== undefined) {
          line = encode(); // sealed again, for the segment it lands in
          lineBytes = Buffer.byteLength(line, "utf8");
        }
      }
      fs.writeSync(fd!, line);
      if (syncEach) fs.fsyncSync(fd!); // durability: flush to disk before returning
      currentBytes += lineBytes;
      prev = chained.hash;
      seq += 1;
      void currentSeq;
    }
  }
}

function readSegmentLines(file: string, cipher?: StoreCipher): ChainedEventLine[] {
  if (file.endsWith(ARCHIVE_SUFFIX)) return archiveLines(file, cipher);
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => decodeLine(line, file, cipher));
}

/** All chained lines across the directory's segments, in chain order. */
export function readChainedLines(dir: string, cipher?: StoreCipher): ChainedEventLine[] {
  return listSegments(dir).flatMap((s) => readSegmentLines(s.file, cipher));
}

/** All serialized records (chain envelope unwrapped), tags in fixed order. */
export function readJsonlSink(dir: string, cipher?: StoreCipher): SerializedEventRecord[] {
  return readChainedLines(dir, cipher).map((line) => line.record);
}

/**
 * Reconstruct a LogRecord from its serialized form — the faithful inverse of
 * `serializeEventRecord` (serialization is lossless: the flattened tags + payload
 * + kind-specific body + anchor rebuild the record exactly). This is how an
 * auditor (and a durable, disk-source-of-truth [event] log) reads records back
 * from the substrate.
 */
export function deserializeEventRecord(rec: SerializedEventRecord): LogRecord {
  if (isSerializedOfTheLog(rec)) {
    const { form, ...rest } = rec;
    return { kind: form, ...rest } as OfTheLog;
  }
  if (rec.form === "gap") {
    return {
      kind: "gap", lastAt: rec.lastAt, startedAt: rec.startedAt,
      ...(rec.outward !== undefined ? { outward: rec.outward } : {}),
      ...(rec.channels !== undefined ? { channels: rec.channels } : {}),
      ...(rec.guardian !== undefined ? { guardian: rec.guardian } : {}),
      ...(rec.reactions !== undefined ? { reactions: rec.reactions } : {}),
      ...(rec.converters !== undefined ? { converters: rec.converters } : {}),
      ...(rec.effectors !== undefined ? { effectors: rec.effectors } : {}),
      ...(rec.bridges !== undefined ? { bridges: rec.bridges } : {}),
      ...(rec.models !== undefined ? { models: rec.models } : {}),
      ...(rec.inEffect !== undefined ? { inEffect: rec.inEffect } : {}),
    };
  }
  if (rec.form === "part") return { kind: "part", part: rec.part, running: rec.running, cycle: rec.cycle, t: rec.t };
  if (rec.form === "layer-exit") {
    return {
      kind: "activity",
      activityKind: "layer-exit",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      layer: rec.layer,
      t: rec.t,
    };
  }
  if (rec.form === "provenance") {
    return {
      kind: "activity",
      activityKind: "provenance",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      from: rec.from,
      to: rec.to,
      t: rec.t,
    };
  }
  if (rec.form === "emission") {
    return {
      kind: "activity",
      activityKind: "emission",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      issuingLayer: rec.issuingLayer,
      action: rec.action,
      register: rec.register,
      t: rec.t,
      ...(rec.withheld ? { withheld: true as const } : {}),
      ...(rec.via !== undefined ? { via: rec.via } : {}),
    };
  }
  if (rec.form === "revision") {
    return {
      kind: "activity",
      activityKind: "revision",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      issuingLayer: rec.issuingLayer,
      t: rec.t,
      ...(rec.changes !== undefined ? { changes: rec.changes } : {}),
      ...(rec.digest !== undefined ? { digest: rec.digest } : {}),
      ...(rec.by !== undefined ? { by: rec.by } : {}),
    };
  }
  if (rec.form === "reaction") {
    return {
      kind: "activity", activityKind: "reaction", datumId: rec.datumId, cycleMark: rec.cycleMark, faculty: rec.faculty, action: rec.action,
      ...(rec.via !== undefined ? { via: rec.via } : {}),
      ...(rec.declared !== undefined ? { declared: rec.declared } : {}),
      t: rec.t,
    };
  }
  if (rec.form === "recording") {
    return { kind: "activity", activityKind: "recording", datumId: rec.datumId, cycleMark: rec.cycleMark, organ: rec.organ, takenAt: rec.takenAt, digest: rec.digest, t: rec.t };
  }
  if (rec.form === "conversion") {
    return {
      kind: "activity", activityKind: "conversion", datumId: rec.datumId, cycleMark: rec.cycleMark, from: rec.from, converter: rec.converter,
      ...(rec.declared !== undefined ? { declared: rec.declared } : {}),
      t: rec.t,
    };
  }
  if (rec.form === "cast") {
    return {
      kind: "activity", activityKind: "cast", datumId: rec.datumId, cycleMark: rec.cycleMark, of: rec.of, predicted: rec.predicted,
      ...(rec.emission !== undefined ? { emission: rec.emission } : {}),
      ...(rec.builtFrom !== undefined ? { builtFrom: rec.builtFrom } : {}),
      wait: rec.wait,
      ...(rec.source !== undefined ? { source: rec.source } : {}),
      ...(rec.revises !== undefined ? { revises: rec.revises } : {}),
      t: rec.t,
    };
  }
  if (rec.form === "exchange") {
    return {
      kind: "activity", activityKind: "exchange", datumId: rec.datumId, cycleMark: rec.cycleMark, issuingLayer: rec.issuingLayer, to: rec.to,
      ...(rec.model !== undefined ? { model: rec.model } : {}),
      ...(rec.via !== undefined ? { via: rec.via } : {}),
      sent: rec.sent, returned: rec.returned, t: rec.t,
    };
  }
  if (rec.form === "entry") {
    return {
      kind: "activity",
      activityKind: "entry",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      datum: {
        payload: rec.payload,
        fixed: { timestamp: rec.timestamp, cycleMark: rec.cycleMark, provenance: rec.provenance, floorTag: rec.floorTag },
        open: rec.open,
      },
      digest: rec.digest,
      t: rec.t,
    };
  }
  if (rec.form === "read") {
    return {
      kind: "activity",
      activityKind: "read",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      issuingLayer: rec.issuingLayer,
      purpose: rec.purpose,
      read: rec.read,
      ...(rec.sought !== undefined ? { sought: rec.sought } : {}),
      t: rec.t,
    };
  }
  if (rec.form === "read-record") {
    return {
      kind: "activity",
      activityKind: "read-record",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      issuingLayer: rec.issuingLayer,
      purpose: rec.purpose,
      records: rec.records,
      t: rec.t,
    };
  }
  if (rec.form === "crystallization") {
    return {
      kind: "activity",
      activityKind: "crystallization",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      t: rec.t,
    };
  }
  if (rec.form === "expectation") {
    return {
      kind: "activity",
      activityKind: "expectation",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      entity: rec.entity,
      source: rec.source,
      confidence: rec.confidence,
      recurrence: rec.recurrence,
      delta: rec.delta,
      t: rec.t,
      ...(rec.heldBy !== undefined ? { heldBy: rec.heldBy } : {}),
      ...(rec.cast !== undefined ? { cast: rec.cast } : {}),
      ...(rec.unforeseen === true ? { unforeseen: true as const } : {}),
      ...(rec.silence === true ? { silence: true as const } : {}),
      ...(rec.awaited === true ? { awaited: true as const } : {}),
      ...(rec.unconcluded !== undefined ? { unconcluded: rec.unconcluded } : {}),
    };
  }
  if (rec.form === "resistance-reading") {
    return {
      kind: "activity",
      activityKind: "resistance-reading",
      datumId: rec.datumId,
      cycleMark: rec.cycleMark,
      source: rec.source,
      entity: rec.entity,
      mismatchKind: rec.mismatchKind,
      recurrence: rec.recurrence,
      delta: rec.delta,
      signed: rec.signed,
      t: rec.t,
      ...(rec.channel !== undefined ? { channel: rec.channel } : {}),
      ...(rec.cast !== undefined ? { cast: rec.cast } : {}),
      ...(rec.heldBy !== undefined ? { heldBy: rec.heldBy } : {}),
    };
  }
  if (rec.form === "manifest") {
    return {
      kind: "manifest",
      protocol: rec.protocol,
      schemaVersion: rec.schemaVersion,
      decisions: rec.decisions,
      t: rec.t,
      ...(rec.outward !== undefined ? { outward: rec.outward } : {}),
      ...(rec.channels !== undefined ? { channels: rec.channels } : {}),
      ...(rec.guardian !== undefined ? { guardian: rec.guardian } : {}),
      ...(rec.reactions !== undefined ? { reactions: rec.reactions } : {}),
      ...(rec.converters !== undefined ? { converters: rec.converters } : {}),
      ...(rec.effectors !== undefined ? { effectors: rec.effectors } : {}),
      ...(rec.bridges !== undefined ? { bridges: rec.bridges } : {}),
      ...(rec.models !== undefined ? { models: rec.models } : {}),
      ...(rec.identity !== undefined ? { identity: rec.identity } : {}),
    };
  }
  const datum: TaggedDatum = {
    payload: rec.payload,
    fixed: {
      timestamp: rec.timestamp,
      cycleMark: rec.cycleMark,
      provenance: rec.provenance,
      floorTag: rec.floorTag,
    },
    open: rec.open,
  };
  return rec.form === "scar"
    ? {
        kind: "scar",
        event: rec.event!,
        scar: datum,
        anchor: rec.anchor,
        ...(rec.datumId !== undefined ? { datumId: rec.datumId } : {}),
      }
    : {
        kind: "activity",
        activityKind: "cycle-seal",
        datumId: rec.datumId!,
        activity: rec.activity!,
        datum,
        anchor: rec.anchor,
      };
}

/** All LogRecords across the directory's segments, read from the substrate. */
export function readLogRecords(dir: string, cipher?: StoreCipher): LogRecord[] {
  return readJsonlSink(dir, cipher).map(deserializeEventRecord);
}

/**
 * The chained lines of the log in chain order, a line at a time: read forward a
 * block at a time, so that reading the whole log holds one line, not the log.
 */
export function* iterChainedLines(dir: string, cipher?: StoreCipher, from = 0): Generator<ChainedEventLine> {
  const BLOCK = 1 << 16;
  const segments = listSegments(dir);
  // Reading from a place: the segment that holds it is the last whose first line
  // comes at or before it, and the reading begins at that line (`lineStartOf`).
  let first = 0;
  if (from > 0) {
    for (let s = segments.length - 1; s >= 0; s--) {
      const at = firstSeqOf(segments[s]!);
      if (at !== undefined && at <= from) {
        first = s;
        break;
      }
    }
  }
  for (let s = first; s < segments.length; s++) {
    const segment = segments[s]!;
    if (segment.archived) {
      // An archive: from the block that holds the place read from, block after block.
      const index = readArchiveIndex(segment.file);
      const startBlock = s === first && from > 0 ? Math.max(0, blockOf(index, from)) : 0;
      for (let b = startBlock; b < index.blocks.length; b++) {
        for (const line of readBlock(segment.file, index, b, cipher)) if (line.seq >= from) yield line;
      }
      continue;
    }
    const fd = fs.openSync(segment.file, "r");
    try {
      const block = Buffer.alloc(BLOCK);
      let rest = Buffer.alloc(0);
      const start = s === first && from > 0 ? lineStartOf(fd, fs.fstatSync(fd).size, from) : 0;
      for (let pos = start; ; ) {
        const n = fs.readSync(fd, block, 0, BLOCK, pos);
        if (n <= 0) break;
        pos += n;
        let buf = rest.length > 0 ? Buffer.concat([rest, block.subarray(0, n)]) : block.subarray(0, n);
        for (let i = buf.indexOf(0x0a); i >= 0; i = buf.indexOf(0x0a)) {
          if (i > 0) yield decodeLine(buf.subarray(0, i).toString("utf8"), segment.file, cipher);
          buf = buf.subarray(i + 1);
        }
        rest = Buffer.from(buf);
      }
      if (rest.length > 0) yield decodeLine(rest.toString("utf8"), segment.file, cipher);
    } finally {
      fs.closeSync(fd);
    }
  }
}

/**
 * Up to `count` lines of a live segment, read forward from byte `pos`, and the
 * byte the next line begins at: how an archive is made a block at a time.
 */
export function readLinesAt(file: string, pos: number, count: number, cipher?: StoreCipher): { lines: ChainedEventLine[]; next: number } {
  const fd = fs.openSync(file, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const lines: ChainedEventLine[] = [];
    const block = Buffer.alloc(1 << 16);
    let rest = Buffer.alloc(0);
    let at = pos;
    let consumed = pos;
    while (lines.length < count && at < size) {
      const n = fs.readSync(fd, block, 0, Math.min(block.length, size - at), at);
      if (n <= 0) break;
      at += n;
      let buf = rest.length > 0 ? Buffer.concat([rest, block.subarray(0, n)]) : Buffer.from(block.subarray(0, n));
      for (let i = buf.indexOf(0x0a); i >= 0 && lines.length < count; i = buf.indexOf(0x0a)) {
        if (i > 0) lines.push(decodeLine(buf.subarray(0, i).toString("utf8"), file, cipher));
        consumed += i + 1;
        buf = buf.subarray(i + 1);
      }
      rest = buf;
    }
    // A last line with no newline after it: the file's end.
    if (lines.length < count && rest.length > 0 && at >= size) {
      lines.push(decodeLine(rest.toString("utf8"), file, cipher));
      consumed += rest.length;
    }
    return { lines, next: consumed };
  } finally {
    fs.closeSync(fd);
  }
}

/** The records of the log in chain order, one at a time (`iterChainedLines`). */
export function* iterLogRecords(dir: string, cipher?: StoreCipher): Generator<LogRecord> {
  for (const line of iterChainedLines(dir, cipher)) yield deserializeEventRecord(line.record);
}

/**
 * The hash of the line at place `seq` in the chain, found without reading what
 * lies around it; undefined when the log holds no such line. What a restore
 * point is checked against: the head the chain had when it was taken.
 */
export function chainHashAt(dir: string, seq: number, cipher?: StoreCipher): string | undefined {
  if (!Number.isInteger(seq) || seq < 0) return undefined;
  const segments = listSegments(dir);
  for (let s = segments.length - 1; s >= 0; s--) {
    if (segments[s]!.archived) {
      const index = readArchiveIndex(segments[s]!.file);
      if (index.from > seq) continue;
      const b = blockOf(index, seq);
      if (b < 0) return undefined;
      return readBlock(segments[s]!.file, index, b, cipher).find((l) => l.seq === seq)?.hash;
    }
    const fd = fs.openSync(segments[s]!.file, "r");
    try {
      const size = fs.fstatSync(fd).size;
      const first = seqAt(fd, 0, size);
      if (first === undefined || first > seq) continue;
      const at = lineStartOf(fd, size, seq);
      if (seqAt(fd, at, size) !== seq) return undefined;
      const end = nextLineStart(fd, at + 1, size);
      const line = Buffer.alloc(end - at);
      fs.readSync(fd, line, 0, line.length, at);
      return decodeLine(line.toString("utf8").replace(/\n$/, ""), segments[s]!.file, cipher).hash;
    } finally {
      fs.closeSync(fd);
    }
  }
  return undefined;
}

/**
 * The records before `before` (a place in the chain), newest first, at most
 * `scan` of them (`iterLogRecordsBack`, read whole).
 */
export function readLogRecordsBack(
  dir: string,
  before: number,
  scan: number,
  cipher?: StoreCipher,
): { seq: number; record: LogRecord }[] {
  return [...iterLogRecordsBack(dir, before, scan, cipher)];
}

/** The first place at or after `pos` at which a line begins; the segment's size when none does. */
function nextLineStart(fd: number, pos: number, size: number): number {
  if (pos <= 0) return 0;
  const block = Buffer.alloc(1 << 12);
  for (let at = pos - 1; at < size; ) {
    const n = fs.readSync(fd, block, 0, Math.min(block.length, size - at), at);
    if (n <= 0) break;
    const i = block.subarray(0, n).indexOf(0x0a);
    if (i >= 0) return at + i + 1;
    at += n;
  }
  return size;
}

/**
 * The place in the chain of the line beginning at `pos`, read from its first
 * bytes: every line opens `{"seq":N,` (hash-chain.ts). Undefined when no line
 * begins there, or one that does not open so.
 */
function seqAt(fd: number, pos: number, size: number): number | undefined {
  if (pos >= size) return undefined;
  const head = Buffer.alloc(32);
  const n = fs.readSync(fd, head, 0, Math.min(head.length, size - pos), pos);
  const m = /^\{"seq":(\d+)[,}]/.exec(head.subarray(0, n).toString("latin1"));
  return m ? Number(m[1]) : undefined;
}

/**
 * Where, in a segment, the line of record `seq` begins — or, when the segment's
 * records all come before it, the segment's size. The lines of a segment are in
 * the order of the chain, so the place is found by halving, a few short reads,
 * however long the segment: a read that begins far back in the log costs what
 * it scans from there, not what lies between there and the log's end.
 */
function lineStartOf(fd: number, size: number, seq: number): number {
  // Every line beginning before `lo` comes before `seq`; `hi` is the segment's
  // size, or where a line at or after `seq` begins. Both are where lines begin.
  let lo = 0;
  let hi = size;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    let at = mid === lo ? lo : nextLineStart(fd, mid, hi);
    if (at >= hi) at = lo; // no line begins in [mid, hi): ask the one at `lo`
    const found = seqAt(fd, at, size);
    if (found === undefined) return size; // not a chained line: read from the end, as before
    if (found >= seq) hi = at;
    else lo = nextLineStart(fd, at + 1, hi);
  }
  return lo;
}

/**
 * The records before `before` (a place in the chain), newest first, at most
 * `scan` of them — read backward, a block at a time, and only as far as the
 * reader goes, so what it costs is what it scans, never the whole log (v0.3.9
 * §9, "Reading the record"). `before` may be any place in the log (v0.4.0: the
 * agent's reach is the whole log): a segment whose records all lie at or past
 * it is passed over unread, and in the segment that holds it the reading begins
 * at its line (`lineStartOf`). The records of the cycle that reads, still being
 * appended, lie past `before`.
 */
export function* iterLogRecordsBack(
  dir: string,
  before: number,
  scan: number,
  cipher?: StoreCipher,
): Generator<{ seq: number; record: LogRecord }> {
  if (scan <= 0) return;
  let taken = 0;
  const segments = listSegments(dir);
  const BLOCK = 1 << 16;
  for (let s = segments.length - 1; s >= 0; s--) {
    if (segments[s]!.archived) {
      // An archive: open the block that holds the last place before `before`, and go back block by block.
      const file = segments[s]!.file;
      const index = readArchiveIndex(file);
      if (index.from >= before) continue;
      for (let b = blockOf(index, Math.min(before, index.to) - 1); b >= 0; b--) {
        const lines = readBlock(file, index, b, cipher);
        for (let i = lines.length - 1; i >= 0; i--) {
          const line = lines[i]!;
          if (line.seq >= before) continue;
          yield { seq: line.seq, record: deserializeEventRecord(line.record) };
          if (++taken >= scan) return;
        }
      }
      continue;
    }
    const fd = fs.openSync(segments[s]!.file, "r");
    try {
      const size = fs.fstatSync(fd).size;
      const first = seqAt(fd, 0, size);
      if (first !== undefined && first >= before) continue; // wholly at or past `before`
      let pos = lineStartOf(fd, size, before);
      let rest = Buffer.alloc(0);
      for (;;) {
        const lines: Buffer[] = [];
        if (pos === 0) {
          if (rest.length > 0) lines.push(rest);
          rest = Buffer.alloc(0);
        } else {
          const n = Math.min(BLOCK, pos);
          pos -= n;
          const block = Buffer.alloc(n);
          fs.readSync(fd, block, 0, n, pos);
          const buf = Buffer.concat([block, rest]);
          // Every complete line after the first newline; what precedes it may
          // be cut, and waits for the block before.
          let end = buf.length;
          for (let i = buf.length - 1; i >= 0; i--) {
            if (buf[i] !== 0x0a) continue;
            if (end > i + 1) lines.push(buf.subarray(i + 1, end));
            end = i;
          }
          rest = buf.subarray(0, end);
        }
        for (const line of lines) {
          const text = line.toString("utf8");
          // A line past `before` is passed over by its place, without being opened.
          const place = /^\{"seq":(\d+)[,}]/.exec(text);
          if (place !== null && Number(place[1]) >= before) continue;
          const parsed = decodeLine(text, segments[s]!.file, cipher);
          if (parsed.seq >= before) continue;
          yield { seq: parsed.seq, record: deserializeEventRecord(parsed.record) };
          if (++taken >= scan) return;
        }
        if (pos === 0 && rest.length === 0) break;
      }
    } finally {
      fs.closeSync(fd);
    }
  }
}

/**
 * Verify the whole chain across all segments: detects any altered, removed,
 * inserted, or reordered line (relative to a trusted head — hash-chain.ts).
 */
export function verifyJsonlSink(dir: string, cipher?: StoreCipher): ChainVerification {
  return verifyChain(readChainedLines(dir, cipher));
}
