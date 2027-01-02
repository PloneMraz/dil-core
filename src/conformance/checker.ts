/**
 * The conformance checker (protocol §13; stage 6).
 *
 * A system conforms iff a third party, reading only its externally verifiable
 * traces and not its internals, can confirm the seven criteria of §13. The one
 * trace is the `[event]` log (CONTEXT.md §7) — the same append-only, read-only
 * log the loop already writes. This checker reads it (plus a few observable
 * facts a third party can also see: the gate outcome, the diversity signal) and
 * scores each criterion.
 *
 * It is deliberately HONEST about the GRADE of evidence behind each verdict. §13
 * demands confirmation "from traces alone", but several criteria rest partly on
 * facts a third party CANNOT read from the log — channel separation, loop
 * closure, the absence of an action-arbiter, Mode-B holding no store handle: these
 * are guaranteed structurally (by construction/type, verified by tests), not by
 * any trace. Others are read from a declared decision (reflection), and self-
 * continuity (§7) is attributable only by a third party, never machine-certified.
 * So each criterion decomposes into `claims`, each carrying its `basis` — `trace`,
 * `structural`, `declared`, or `third-party` — and the criterion verdict rolls up
 * from them. This keeps the report from overstating what the traces alone prove:
 * an auditor can recompute a trace-only conformance by reading only the `trace`
 * claims. A per-criterion result is a valid conformance statement (§13).
 */

import { measureGuardianWindow, type GuardianWindowReport } from "./window.js";
import { laterLaws, readConversions, type LawStretch } from "./conversions.js";
import { readAgency } from "./agency.js";
import { readOwnActs } from "./own-acts.js";
import { readForeseenSilences } from "./foreseen-silences.js";
import { resisting } from "./first-meetings.js";
import { readLocalModels } from "./local-models.js";
import { readDelegatedOpenings } from "./delegated-openings.js";
import { readNamedModels } from "./named-models.js";
import type { EventLog } from "../store/event-log.js";
import type {
  EventRecord,
  LogRecord,
  CycleSealActivity,
  LayerExitActivity,
  ProvenanceActivity,
  RevisionActivity,
  EmissionActivity,
  CrystallizationActivity,
  ExpectationActivity,
  ResistanceReadingActivity,
  ReadActivity,
  ReadRecordActivity,
  EntryActivity,
  ManifestRecord,
  OpeningRecord,
} from "../store/resist-event.js";
import type { TaggedDatum } from "../store/tags.js";
import { rebuildData } from "../store/rebuild.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { isProvenanceEdge } from "../store/data-store.js";
import { recordSeq } from "../store/event-log.js";
import { invalidOpenTagReason, type OpenTags as OpenTagsLike } from "../store/tags.js";
import type { GateResult } from "../precondition/gate.js";
import { isOutsideHost } from "../host/declaration.js";
import { orderDigest, signersOf } from "../runtime/recovery.js";
import { delegateAnswerText, isAnchor, objectionText, signedBy } from "../runtime/rights.js";
import { isBody } from "../loop/acts.js";
import { ownActionOf } from "../loop/decisions.js";
import { REFLECTION_MECHANISM } from "../runtime/decisions.js";
import {
  CONFORMANCE_DIVERSITY_WINDOW,
  CONFORMANCE_MIN_DISTINCT_SOURCES,
} from "./decisions.js";

export type ConformanceVerdict = "pass" | "partial" | "fail" | "unverifiable";

/**
 * HOW a claim is established — the epistemic grade §13 turns on:
 *   - `trace`       — confirmable by a third party reading only the [event] log
 *                     (the canonical §13 evidence);
 *   - `structural`  — guaranteed by construction/type, verified by tests, NOT
 *                     readable from any trace (channel separation, loop closure,
 *                     the absence of an action-arbiter, Mode-B's lack of a store
 *                     handle). A structural PASS is trusted, not trace-confirmed;
 *   - `declared`    — read from a stated DECIDE@IMPL choice or a computed gate
 *                     artifact (the reflection mechanism, the host gate);
 *   - `third-party` — attributable only from outside the loop, never machine-
 *                     certifiable (self-continuity, §7); such claims cap at
 *                     `partial` and can never carry a criterion to `pass`.
 */
export type EvidenceBasis = "trace" | "structural" | "declared" | "third-party";

/** One sub-claim of a criterion, tagged with how it is established. */
export interface ClaimCheck {
  readonly claim: string;
  readonly basis: EvidenceBasis;
  readonly verdict: ConformanceVerdict;
}

export interface CriterionResult {
  readonly id: string;
  readonly title: string;
  /** Rolled up from `claims` (single source of truth); see `rollUp`. */
  readonly verdict: ConformanceVerdict;
  /** The criterion decomposed by evidence basis (trace / structural / declared / third-party). */
  readonly claims: readonly ClaimCheck[];
  /** A human-readable summary of the criterion (the roll-up's rationale). */
  readonly detail: string;
}

export interface ConformanceReport {
  readonly results: readonly CriterionResult[];
  readonly summary: Readonly<Record<ConformanceVerdict, number>>;
  /**
   * The law the log was judged under: the one its own first record declares.
   * `[event]` is immutable and self-describing, so a log is read by the law it
   * was written under, not by the reader's: what a later version of the
   * protocol asks of a record is not asked of a log written before it. Null
   * where the log has no manifest; it is then judged under the current law.
   */
  readonly law: {
    readonly protocol: string | null;
    readonly schemaVersion: number | null;
    /** True when the log was written before v0.4.0 (schema 6): its clauses on content are not asked of it. */
    readonly beforeContent: boolean;
    /**
     * The later versions the log was continued under (v0.4.1 §13), each from the
     * record that says so on: what is written there is judged by it. Absent where
     * the log is of one law.
     */
    readonly later?: readonly LawStretch[];
  };
  /**
   * The guardian's window (§11), as the log shows it: the stretches in which a
   * guardian stood and its signature alone ordered a recovery. Described, not
   * judged — no verdict above rests on it.
   */
  readonly guardianWindow: GuardianWindowReport;
}

/**
 * Observable facts a third party can read alongside the [event] log.
 *
 * There is NO self-attestation flag here: a criterion satisfied by the caller's
 * own claim is not a measurement. Diversity (criterion 7) is derived from the
 * recorded resistance-source distribution; reflection (criterion 5) is read from
 * the declared REFLECTION_MECHANISM. Only the gate outcome — itself a structured
 * result the system computed, not a bare boolean — is accepted here.
 */
export interface ObservableFacts {
  /** The precondition gate outcome (criterion 2). */
  readonly gate?: GateResult;
}

/** Build a claim. */
function claim(text: string, basis: EvidenceBasis, verdict: ConformanceVerdict): ClaimCheck {
  return { claim: text, basis, verdict };
}

/**
 * Roll a criterion's verdict up from its claims. A single failing claim fails the
 * criterion; an unverifiable claim (no traces to read) leaves it unverifiable; a
 * partial claim (limited evidence, or a third-party claim that never reaches pass)
 * caps it at partial; only when every claim passes does the criterion pass.
 */
function rollUp(claims: readonly ClaimCheck[]): ConformanceVerdict {
  if (claims.some((c) => c.verdict === "fail")) return "fail";
  if (claims.some((c) => c.verdict === "unverifiable")) return "unverifiable";
  if (claims.some((c) => c.verdict === "partial")) return "partial";
  return "pass";
}

/** Records that embed a datum + anchor (scar or cycle-seal); lean lines do not. */
type DatumBearing = EventRecord | CycleSealActivity;

function isDatumBearing(rec: LogRecord): rec is DatumBearing {
  return rec.kind === "scar" || (rec.kind === "activity" && rec.activityKind === "cycle-seal");
}
function datumOf(rec: DatumBearing): TaggedDatum {
  return rec.kind === "scar" ? rec.scar : rec.datum;
}

/**
 * Measure the accumulation signature of INV-5 from the expectation readings alone
 * (the answer to "is this an accruing self or a reloading impostor?", read by a
 * third party on a foreign system). Group the readings by entity, ordered by
 * cycle, and inspect each entity's (recurrence, confidence) series. Confidence is
 * a function of the count accrued, monotone until it saturates at 1 (T5), so in
 * one entity's series:
 *   - FAIL — the reloading signature: recurrence regressed (the count reset);
 *     confidence moved while recurrence stood still (it was not accrual that moved
 *     it); confidence fell while recurrence rose, at any level, saturation
 *     included; or recurrence rose while unsaturated and confidence did not.
 *   - PASS — a reading below saturation, and a later one at saturation with a
 *     greater recurrence: confidence ramped to 1 as recurrence climbed, which is
 *     accumulation demonstrably observable in the trace.
 *   - PARTIAL — readings present and none failing, but no entity ramped to
 *     saturation (too little recurrence to establish the ramp — never a false pass).
 * A silence foreseen (§6.4) is no reading of the ramp: nothing returned to be accrued.
 * Until 2026-10-19 a pass needed only a confidence below 1 and one at 1 in an
 * entity's series, in any order and at any recurrence: a confidence raised with
 * recurrence standing still, or fallen from saturation as recurrence rose, passed.
 */
function measureAccumulation(
  readings: readonly ExpectationActivity[],
): { verdict: ConformanceVerdict; note: string } {
  if (readings.length === 0) {
    return { verdict: "partial", note: "no expectation readings — accumulation not measurable from these traces" };
  }
  const byEntity = new Map<string, ExpectationActivity[]>();
  for (const e of readings) {
    const s = byEntity.get(e.entity) ?? [];
    s.push(e);
    byEntity.set(e.entity, s);
  }
  const fail = (note: string) => ({ verdict: "fail" as const, note });
  let sawRamp = false;
  for (const series of byEntity.values()) {
    series.sort((a, b) => a.cycleMark - b.cycleMark); // stable: a cycle's readings keep the log's order
    for (let i = 1; i < series.length; i++) {
      const prev = series[i - 1]!;
      const cur = series[i]!;
      const who = `entity "${cur.entity}"`;
      if (cur.recurrence < prev.recurrence) {
        return fail(`${who} recurrence regressed ${prev.recurrence}→${cur.recurrence} — memory reset, the reloading signature (INV-5)`);
      }
      if (cur.recurrence === prev.recurrence && cur.confidence !== prev.confidence) {
        return fail(`${who} confidence moved ${prev.confidence}→${cur.confidence} while recurrence stood at ${cur.recurrence} — not accrual moving it (INV-5)`);
      }
      if (cur.recurrence > prev.recurrence && cur.confidence < prev.confidence) {
        return fail(`${who} confidence fell ${prev.confidence}→${cur.confidence} as recurrence climbed ${prev.recurrence}→${cur.recurrence} — accrual not driving the ramp (INV-5)`);
      }
      // Genuine accrual: while unsaturated, a rise in recurrence MUST lift
      // confidence. Recurrence climbing with confidence flat is the broken or
      // faked ramp of something with no real memory behind the number.
      if (cur.recurrence > prev.recurrence && prev.confidence < 1 && cur.confidence <= prev.confidence) {
        return fail(`${who} confidence did not rise ${prev.confidence}→${cur.confidence} though recurrence climbed while unsaturated — accrual not driving the ramp (INV-5)`);
      }
    }
    const first = series.findIndex((e) => e.confidence < 1);
    if (first >= 0 && series.slice(first + 1).some((e) => e.confidence >= 1 && e.recurrence > series[first]!.recurrence)) {
      sawRamp = true;
    }
  }
  return sawRamp
    ? {
        verdict: "pass",
        note: "accumulation observable: an entity's confidence ramped with recurrence to saturation (INV-5) — a reloading impostor has no memory to make it climb",
      }
    : {
        verdict: "partial",
        note: "expectation readings present and none failing, but none has ramped to saturation yet — insufficient recurrence to establish accumulation",
      };
}

function wellFormedStore(rec: LogRecord): string | null {
  // The genesis manifest (§9): the run's constitution — protocol, schema, and the
  // declared DECIDE@IMPL configuration. It is log-level metadata, tied to no datum.
  if (rec.kind === "manifest") {
    if (typeof rec.protocol !== "string" || typeof rec.schemaVersion !== "number") {
      return "manifest record is malformed (missing protocol/schemaVersion)";
    }
    if (rec.decisions === null || typeof rec.decisions !== "object") {
      return "manifest record carries no declared decisions";
    }
    return null;
  }
  // A change of the law the log is written under (v0.4.1 §13).
  if (rec.kind === "law") {
    if (typeof rec.from !== "string" || typeof rec.protocol !== "string" || typeof rec.schemaVersion !== "number") return "a `law` record does not say which version it leaves, or which holds from it on";
    if (rec.decisions === null || typeof rec.decisions !== "object") return "a `law` record carries no declared decisions";
    return null;
  }
  // A commit or a recovery (v0.4.0 §9): log-level too, naming a restore point
  // by its content address and the place in the chain it was taken at.
  if (rec.kind === "commit" || rec.kind === "recovery") {
    if (typeof rec.restorePoint !== "string" || !/^[0-9a-f]{64}$/.test(rec.restorePoint)) {
      return `a ${rec.kind} record names no restore point by its content address`;
    }
    if (!Number.isInteger(rec.place) || rec.place < 0) return `a ${rec.kind} record names no place in the chain`;
    return null;
  }
  // An opening or a delegation (v0.4.0 §9): who, what they may do, from when to when.
  if (rec.kind === "opening") {
    if (typeof rec.reader !== "string" || rec.reader.length === 0) return "an opening names no reader";
    if (!["consent", "delegation", "guardianship"].includes(rec.way)) return "an opening came by none of the three ways";
    if (rec.may !== "read" && rec.may !== "alter") return "an opening does not say what it allows";
    if (typeof rec.from !== "number" || typeof rec.until !== "number" || !(rec.until > rec.from)) return "an opening has no term: it does not begin and end";
    if (typeof rec.key !== "string" || !/^[0-9a-f]{64}$/.test(rec.key)) return "an opening carries no digest of its read key";
    return null;
  }
  if (rec.kind === "delegation") {
    if (typeof rec.name !== "string" || rec.name.length === 0 || typeof rec.publicKey !== "string") return "a delegation does not name whom, by a key";
    if (!Array.isArray(rec.may)) return "a delegation does not say what it allows";
    if (rec.ends !== undefined && (rec.withdrawn !== true || !Array.isArray(rec.ends))) return "a delegation names keys as ended, and takes nothing back";
    return null;
  }
  // The answer of the one named, and the guardian's objection (Plone, 2026-11-19).
  if (rec.kind === "delegate-answer") {
    if (typeof rec.name !== "string" || rec.name.length === 0 || !Number.isInteger(rec.naming)) return "a delegate's answer names no naming";
    if (!["confirm", "decline", "resign"].includes(rec.answer)) return "a delegate's answer neither confirms, declines, nor gives the position up";
    if (rec.ends !== undefined && (rec.answer === "decline" || !Array.isArray(rec.ends))) return "a delegate's answer names keys as ended, and ends no delegation";
    if (typeof rec.signature !== "string" || typeof rec.signed !== "number") return "a delegate's answer is not signed";
    if (rec.answer === "confirm" && (!isAnchor(rec.identity) || typeof rec.checked !== "string")) return "a confirmation carries no anchored identity, checked";
    return null;
  }
  if (rec.kind === "objection") {
    if (typeof rec.by !== "string" || typeof rec.publicKey !== "string" || typeof rec.delegate !== "string" || !Number.isInteger(rec.naming)) return "an objection names no guardian, by a key, or no naming";
    if (typeof rec.signature !== "string" || typeof rec.signed !== "number") return "an objection is not signed";
    return null;
  }
  // The steps by which a model is replaced (v0.4.1 §9): each names what it is a step in. Whether it stands is weighed in named-models.ts.
  if (rec.kind === "model-report" || rec.kind === "model-proposal" || rec.kind === "model-answer") {
    if (rec.by === null || typeof rec.by !== "object") return `a ${rec.kind} does not say who made it`;
    if (typeof rec.model !== "string" || !/^[0-9a-f]{64}$/.test(rec.model)) return `a ${rec.kind} names no model by its digest`;
    return null;
  }
  if (rec.kind === "model-trial" || rec.kind === "model-tried" || rec.kind === "model-due") {
    return Number.isInteger(rec.proposal) ? null : `a ${rec.kind} record names no proposal`;
  }
  if (rec.kind === "model-replaced") {
    return typeof rec.from === "string" && typeof rec.to?.digest === "string" ? null : "a `model-replaced` record does not name both models by their digests";
  }
  // The backup's rule, and a recovery's notice, hold and withdrawal (v0.4.0 §9).
  if (rec.kind === "archive") {
    if (!Number.isInteger(rec.from) || !Number.isInteger(rec.to) || rec.to <= rec.from) return "an archive record names no stretch of the chain";
    if (typeof rec.digest !== "string" || !/^[0-9a-f]{64}$/.test(rec.digest)) return "an archive record carries no digest";
    return null;
  }
  if (rec.kind === "together") {
    if (!Number.isInteger(rec.count) || rec.count < 1) return "a `together` record names no number of keys";
    return null;
  }
  if (rec.kind === "notice" || rec.kind === "hold" || rec.kind === "withdrawal") {
    if (typeof rec.digest !== "string" || !/^[0-9a-f]{64}$/.test(rec.digest)) return `a ${rec.kind} names no order by its digest`;
    if (rec.kind === "notice" && (typeof rec.order?.order?.reason !== "string" || !Array.isArray(rec.order.order.rests))) {
      return "a notice carries no grounds: the reason, and the records it rests on";
    }
    if (rec.kind === "hold" && typeof rec.until !== "number") return "a hold has no term";
    return null;
  }
  // The guardian refused, and the refusal taking effect (Plone, 2026-11-13).
  if (rec.kind === "refusal" || rec.kind === "refused") {
    if (typeof rec.name !== "string" || rec.name.length === 0 || typeof rec.publicKey !== "string") return `a ${rec.kind} does not name the guardian, by a key`;
    if (rec.kind === "refusal" && !(typeof rec.effective === "number" && rec.effective > rec.t)) return "a refusal takes effect at no time after it was made";
    if (rec.kind === "refused" && (!Number.isInteger(rec.refusal) || !Array.isArray(rec.ends))) return "a `refused` record names no refusal";
    return null;
  }
  // A guardian newly in the position, and its term passing (proposed by Plone's personal AI, approved by Plone, 2026-11-15).
  if (rec.kind === "taking-up") {
    if (typeof rec.name !== "string" || rec.name.length === 0 || typeof rec.publicKey !== "string") return "a taking-up does not name the guardian, by a key";
    if (!(typeof rec.term === "number" && rec.term > 0)) return "a taking-up declares no term";
    return null;
  }
  if (rec.kind === "turned-away") {
    if (typeof rec.what !== "string" || typeof rec.by !== "string" || typeof rec.why !== "string") return "a `turned-away` record does not say what was turned away, from whom, and why";
    return null;
  }
  if (rec.kind === "settled") {
    if (typeof rec.name !== "string" || typeof rec.publicKey !== "string" || !Number.isInteger(rec.takingUp)) return "a `settled` record names no taking-up";
    if (typeof rec.met !== "number" || typeof rec.ran !== "number") return "a `settled` record does not say how long the loop ran";
    return null;
  }
  if (rec.kind === "refusal-withdrawn") {
    if (typeof rec.name !== "string" || !Number.isInteger(rec.refusal)) return "a withdrawal of a refusal names no refusal";
    return null;
  }
  if (rec.kind === "reacceptance") {
    if (typeof rec.name !== "string" || typeof rec.publicKey !== "string" || !Number.isInteger(rec.refused) || typeof rec.accepted !== "number") {
      return "a reacceptance names no guardian, no refusal it takes back, or no acceptance";
    }
    return null;
  }
  // A part stopped or started (v0.4.0 §6.5).
  if (rec.kind === "part") {
    if (!["sensing", "mind", "effector"].includes(rec.part) || typeof rec.running !== "boolean") return "a part record names no part, or not whether it runs";
    return null;
  }
  // A gap (v0.4.0 §9): the loop did not run between two times.
  if (rec.kind === "gap") {
    if (typeof rec.lastAt !== "number" || typeof rec.startedAt !== "number") return "a gap record does not say from when to when";
    return null;
  }
  // Lean trace lines (layer-exit / provenance): only a datumId + the move.
  if (rec.kind === "activity" && rec.activityKind !== "cycle-seal") {
    if (typeof rec.datumId !== "string" || rec.datumId.length === 0) {
      return "a trace line carries no datumId";
    }
    // An arrival nothing learned foresaw (v0.4.1 §6.6): nothing was expected, so nothing failed and no data were the expectation.
    if (rec.activityKind === "expectation" && rec.unforeseen === true && (rec.delta !== 0 || rec.heldBy !== undefined || rec.cast !== undefined)) {
      return "an arrival said not to have been foreseen shows an expectation: what held it, or that it failed";
    }
    // A silence still waited for (v0.4.1 §6.4): something was expected, by data that are named, and it has not failed.
    if (rec.activityKind === "expectation" && rec.awaited !== undefined && (rec.awaited !== true || rec.silence !== true || rec.unforeseen === true || rec.cast !== undefined || rec.delta !== 0 || !Array.isArray(rec.heldBy) || rec.heldBy.length === 0)) {
      return "a silence is said to be still waited for, and the line does not say by which data, or says that it failed, or that nothing was expected";
    }
    // That no conclusion was reached though something learned had spoken (v0.4.1 §6.6) is said of an arrival for which nothing was expected, and names what had spoken.
    if (rec.activityKind === "expectation" && rec.unconcluded !== undefined && (rec.unforeseen !== true || !Array.isArray(rec.unconcluded) || rec.unconcluded.length === 0 || !rec.unconcluded.every((id) => typeof id === "string" && id.length > 0))) {
      return "no conclusion is said to have been reached though something learned had spoken, and the line shows an expectation, or not what had spoken";
    }
    if (rec.activityKind === "entry") {
      // An entry embeds the datum as it entered (v0.4.0): its tag set is the
      // gate's, and host data admitted before any cycle bears no cycle-mark.
      const f = rec.datum?.fixed;
      if (f === undefined || typeof f.timestamp !== "number" || typeof f.provenance !== "string" || typeof f.floorTag !== "number") {
        return `the entry of ${rec.datumId} lacks the four fixed tags`;
      }
      const bad = invalidOpenTagReason(rec.datum.open);
      if (bad !== null) return `the entry of ${rec.datumId}: ${bad}`;
      if (rec.cycleMark === null && f.provenance !== "prior") return `the entry of ${rec.datumId} bears no cycle-mark and is not \`prior\``;
      return null;
    }
    if (typeof rec.cycleMark !== "number") return "a trace line carries no cycle-mark";
    return null;
  }
  const datum = datumOf(rec as DatumBearing);
  const anchor = (rec as DatumBearing).anchor;
  if (rec.kind === "scar") {
    if (!rec.event || typeof rec.event.source_id !== "string" || !rec.event.mismatch_kind) {
      return "record is not a ResistEvent";
    }
    if (datum.fixed?.provenance !== "scar") return "scar record embeds a non-scar datum";
  } else {
    if (typeof (rec as CycleSealActivity).activity?.cycle !== "number") return "cycle-seal carries no cycle";
    if (datum.fixed?.provenance !== "running" && datum.fixed?.provenance !== "scar") {
      return "cycle-seal embeds a datum that has not run";
    }
  }
  const f = datum.fixed;
  if (!f || typeof f.timestamp !== "number" || typeof f.floorTag !== "number") {
    return "missing fixed tags";
  }
  if (!datum.open || typeof datum.open.domain !== "string" || datum.open.domain.length === 0) {
    return "missing mandatory open tag `domain`";
  }
  if (Object.keys(datum.open).length < 3) return "fewer than three open tags";
  if (!anchor || anchor.depth == null || typeof anchor.cycle !== "number") {
    return "missing context anchor";
  }
  return null;
}

function coversAllLayers(layers: ReadonlySet<number>): boolean {
  for (let layer = 1; layer <= 8; layer++) if (!layers.has(layer)) return false;
  return true;
}

export function checkConformance(
  // Only its records are read: a log on disk, or one read through the agent (`daemon.reading`).
  events: Pick<EventLog, "all">,
  facts: ObservableFacts = {},
): ConformanceReport {
  const records = events.all();
  const scars = records.filter((r): r is EventRecord => r.kind === "scar");
  const datumBearing = records.filter(isDatumBearing);
  const layerExits = records.filter(
    (r): r is LayerExitActivity => r.kind === "activity" && r.activityKind === "layer-exit",
  );
  const cycleSeals = records.filter(
    (r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal",
  );
  const provenanceLines = records.filter(
    (r): r is ProvenanceActivity => r.kind === "activity" && r.activityKind === "provenance",
  );
  const revisions = records.filter(
    (r): r is RevisionActivity => r.kind === "activity" && r.activityKind === "revision",
  );
  const entries = records.filter(
    (r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry",
  );
  /**
   * The schema the log was written under, by its own first record. A log with
   * no manifest is read under the current one. Before 6 (v0.4.0) an entry
   * carried tags only and a revision was bare, as the protocol then asked: such
   * a log is judged under the law it declares, and what v0.4.0 asks of a record
   * is not asked of it. The report says which law that was (`law`).
   */
  const manifest = records.find((r): r is ManifestRecord => r.kind === "manifest");
  const carriesContent = (manifest?.schemaVersion ?? SCHEMA_VERSION) >= 6;
  const emissions = records.filter(
    (r): r is EmissionActivity => r.kind === "activity" && r.activityKind === "emission",
  );
  const crystallizations = records.filter(
    (r): r is CrystallizationActivity => r.kind === "activity" && r.activityKind === "crystallization",
  );
  const expectations = records.filter(
    (r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation",
  );
  const readLines = records.filter(
    (r): r is ReadActivity => r.kind === "activity" && r.activityKind === "read",
  );
  const readRecordLines = records.filter(
    (r): r is ReadRecordActivity => r.kind === "activity" && r.activityKind === "read-record",
  );
  /**
   * Where each cycle's records begin in the chain (`seq`, a record's index in the
   * log): what the log held before a cycle is what lies before that (v0.3.9).
   */
  const cycleBegins = new Map<number, number>();
  records.forEach((r, seq) => {
    // A record of the log itself — its manifest, a commit, a recovery, a gap, a
    // part, an opening, a delegation — belongs to no cycle's datum.
    if (r.kind !== "scar" && r.kind !== "activity") return;
    // Host data admitted before any cycle: its entry belongs to none.
    if (r.kind === "activity" && r.activityKind === "entry" && r.cycleMark === null) return;
    const c = r.kind === "scar" ? r.anchor.cycle : r.activityKind === "cycle-seal" ? r.activity.cycle : (r.cycleMark as number);
    if (!cycleBegins.has(c)) cycleBegins.set(c, seq);
  });
  /** v0.3.9: a record of the history the log held before `cycle`. */
  const heldBefore = (seq: number, cycle: number): boolean =>
    Number.isInteger(seq) && seq >= 0 && seq < (cycleBegins.get(cycle) ?? records.length);
  const results: CriterionResult[] = [];

  /** Push a criterion, rolling its verdict up from the claims. */
  function push(id: string, title: string, claims: readonly ClaimCheck[], detail: string): void {
    results.push({ id, title, verdict: rollUp(claims), claims, detail });
  }

  // C1 — Invariants (§5): no `=` emitted; four fixed tags present (trace). Channel
  // separation is structural — a third party cannot read it from the log.
  if (records.length === 0) {
    push("1", "Invariants", [claim("four fixed tags on every record", "trace", "unverifiable")], "no [event] records to read");
  } else {
    const badFixed = datumBearing.find((r) => Object.keys(datumOf(r).fixed).length !== 4);
    const badEquals = emissions.find((e) => e.register !== "↔");
    const claims: ClaimCheck[] = [
      claim("four fixed tags present on every record", "trace", badFixed ? "fail" : "pass"),
      claim("no `=` emitted — every emission register is ↔ (INV-2)", "trace", badEquals ? "fail" : "pass"),
      claim("meaning-channel and modulatory field implemented separately", "structural", "pass"),
    ];
    push(
      "1",
      "Invariants",
      claims,
      badFixed
        ? "a record lacks the four fixed tags"
        : badEquals
          ? "an emission carries register `=` — INV-2 forbids a running loop emitting `=`"
          : "no `=` in traces; four fixed tags present (channel separation verified structurally, not from traces)",
    );
  }

  // C2 — Host conditions (§4): from the gate outcome, a computed artifact derived
  // from the host's declared/probed conditions (basis `declared`).
  if (!facts.gate) {
    push("2", "Host conditions", [claim("host conditions E1–E4 and P met (gate outcome)", "declared", "unverifiable")], "no gate result supplied");
  } else {
    const probed = facts.gate.checks.filter((c) => c.basis === "probed").length;
    const declared = facts.gate.checks.length - probed;
    const qualified = facts.gate.outcome === "qualify";
    push(
      "2",
      "Host conditions",
      [claim("host conditions E1–E4 and P met (gate outcome)", "declared", qualified ? "pass" : "fail")],
      qualified
        ? `E1–E4 and P met; the loop qualified to run (${probed} probed, ${declared} declared)`
        : `clean non-start: ${facts.gate.reason}`,
    );
  }

  // C3 — Loop (§6): path T1→T8, flow-mode consistency, and emission well-formedness
  // are trace-verifiable; loop closure (INV-1) and the absence of an action-arbiter
  // are structural — verified by construction, not readable from the log.
  if (records.length === 0) {
    push("3", "Loop", [claim("every cycle datum's path covers T1→T8", "trace", "unverifiable")], "no [event] records to read");
  } else {
    // The path lives in [event]: gather each datum's layer-exit lines and check it
    // traversed T1→T8 (§13.6 — read from the log, never from a tag).
    const layersByDatum = new Map<string, Set<number>>();
    for (const le of layerExits) {
      const s = layersByDatum.get(le.datumId) ?? new Set<number>();
      s.add(le.layer);
      layersByDatum.set(le.datumId, s);
    }
    const incomplete = cycleSeals.find(
      (r) => !coversAllLayers(layersByDatum.get(r.datumId) ?? new Set<number>()),
    );
    // The flow mode is the cycle's, so it is on the cycle datum each seal
    // embeds. A scar embeds the datum that collided — a return from the region,
    // which ran in a flow mode but does not carry one as a dimension of its own.
    const flowRecorded = cycleSeals.every((r) => typeof r.datum.open.flow === "string");
    const flowInconsistent = datumBearing.find((r) => {
      const flow = datumOf(r).open.flow;
      const mark = datumOf(r).fixed.cycleMark;
      if (flow === undefined || mark === null) return false;
      return mark === 0 ? flow !== "single-threaded" : flow !== "multi-stream";
    });
    // §13.3 (link 5, §6.4): every emission carries register ↔ and names a valid
    // issuing layer (1–8). The ABSENCE of an action-arbiter is not readable from
    // the trace (absence of evidence) — it is structural, like channel separation.
    const badEmission = emissions.find(
      (e) => e.register !== "↔" || !(e.issuingLayer >= 1 && e.issuingLayer <= 8),
    );
    // A datum recalled from the store runs the layers with the cycle datum, and
    // its exits are recorded under its own id and that cycle's mark (§9).
    const recalledRuns = cycleSeals.flatMap((r) =>
      (r.activity.recalled ?? []).map((t) => ({ datumId: t.datumId, cycle: r.activity.cycle })),
    );
    const recalledPathGap = recalledRuns.find(({ datumId, cycle }) => {
      const layers = new Set(
        layerExits.filter((le) => le.datumId === datumId && le.cycleMark === cycle).map((le) => le.layer),
      );
      return !coversAllLayers(layers);
    });
    // So does every return the region gave that entered `[data]`.
    const admittedRuns = cycleSeals.flatMap((r) =>
      (r.activity.admitted ?? []).map((t) => ({ datumId: t.datumId, cycle: r.activity.cycle })),
    );
    const admittedPathGap = admittedRuns.find(({ datumId, cycle }) => {
      const layers = new Set(
        layerExits.filter((le) => le.datumId === datumId && le.cycleMark === cycle).map((le) => le.layer),
      );
      return !coversAllLayers(layers);
    });
    // And a datum the rule wrote runs at the cycle after it was written
    // (v0.3.3 §9), where that cycle is in the trace.
    const sealedCycles = new Set(cycleSeals.map((r) => r.activity.cycle));
    const writtenRuns = cycleSeals
      .flatMap((r) => (r.activity.written ?? []).map((t) => ({ datumId: t.datumId, cycle: r.activity.cycle + 1 })))
      .filter(({ cycle }) => sealedCycles.has(cycle));
    const writtenPathGap = writtenRuns.find(({ datumId, cycle }) => {
      const layers = new Set(
        layerExits.filter((le) => le.datumId === datumId && le.cycleMark === cycle).map((le) => le.layer),
      );
      return !coversAllLayers(layers);
    });
    // v0.4.0 §6.5: what may stop while the loop runs, read from the seals that
    // say a part was stopped. With the mind stopped "no expectation is formed"
    // and nothing commands an emission; with the effector stopped an emission
    // for the region "MUST be recorded as withheld"; and "a return that could not
    // come is not an absence, and no scar is made of it" — neither in a cycle
    // where nothing expects, nor in the one after an emission that did not go out.
    const stoppedSeals = cycleSeals.filter((r) => (r.activity.stopped ?? []).length > 0);
    const mindStoppedAt = new Set(stoppedSeals.filter((r) => r.activity.stopped!.includes("mind")).map((r) => r.activity.cycle));
    const effectorStoppedAt = new Set(stoppedSeals.filter((r) => r.activity.stopped!.includes("effector")).map((r) => r.activity.cycle));
    const thoughtWhileStopped =
      expectations.find((x) => mindStoppedAt.has(x.cycleMark)) ?? emissions.find((e) => mindStoppedAt.has(e.cycleMark));
    const toTheStore = (action: unknown): boolean =>
      action !== null && typeof action === "object" && (action as { kind?: unknown }).kind === "query";
    const wentOut = emissions.find((e) => effectorStoppedAt.has(e.cycleMark) && !toTheStore(e.action) && ownActionOf(e.action) === undefined && e.withheld !== true);
    const unowed = new Set<number>(mindStoppedAt);
    for (const c of [...mindStoppedAt, ...effectorStoppedAt]) unowed.add(c + 1);
    // Where no return was owed, an absence is still one on a channel the host
    // had declared as returning of itself — unless the mind was stopped, when
    // nothing expects at all. Read in order: the declaration that held by then.
    let ofItself = new Set<string>();
    const allowedAt = new Set<number>();
    let falseAbsence: { cycle: number; entity?: string } | undefined;
    for (const r of records) {
      if ((r.kind === "manifest" || r.kind === "gap") && r.channels !== undefined) {
        ofItself = new Set(r.channels.filter((c) => c.returnsOfItself).map((c) => c.id));
      }
      if (falseAbsence !== undefined) break;
      // An absence read against a cast (§6.4): the cast is in the log, before
      // it, and its wait had passed — one that waits in cycles, by the cycles.
      if (r.kind === "activity" && r.activityKind === "resistance-reading" && r.mismatchKind === "absence" && r.cast !== undefined) {
        const cast = records[r.cast];
        const held = cast !== undefined && cast.kind === "activity" && cast.activityKind === "cast" ? cast : undefined;
        if (held === undefined || (held.wait.cycles !== undefined && r.cycleMark - held.cycleMark < held.wait.cycles)) {
          falseAbsence = { cycle: r.cycleMark, entity: r.entity };
          break;
        }
      }
      if (r.kind === "activity" && r.activityKind === "resistance-reading" && r.mismatchKind === "absence" && unowed.has(r.cycleMark)) {
        // What was cast to wait stands on its own: it was owed from when it was cast, whatever the hand did since.
        if (mindStoppedAt.has(r.cycleMark) || (r.cast === undefined && !ofItself.has(r.channel ?? ""))) falseAbsence = { cycle: r.cycleMark, entity: r.entity };
        else allowedAt.add(r.cycleMark);
      }
    }
    // And no absence scar stands in such a cycle without a reading that allows it.
    if (falseAbsence === undefined) {
      const bare = scars.find((sc) => sc.event.mismatch_kind === "absence" && unowed.has(sc.anchor.cycle) && !allowedAt.has(sc.anchor.cycle));
      if (bare) falseAbsence = { cycle: bare.anchor.cycle };
    }
    const partClaims: ClaimCheck[] =
      stoppedSeals.length === 0
        ? []
        : [
            claim("while the mind was stopped no expectation was formed and nothing was emitted (§6.5, v0.4.0)", "trace", thoughtWhileStopped ? "fail" : "pass"),
            claim("with the effector stopped every emission for the region is recorded as withheld (§6.5, v0.4.0)", "trace", wentOut ? "fail" : "pass"),
            claim("no absence was made a scar where no return was owed — a cycle in which the mind was stopped, or the one after an emission that did not go out, save on a channel declared to return of itself (§6.5, v0.4.0)", "trace", falseAbsence ? "fail" : "pass"),
          ];
    const claims: ClaimCheck[] = [
      claim("every cycle datum's path covers T1→T8 (from layer-exit lines)", "trace", incomplete ? "fail" : "pass"),
      ...(recalledRuns.length > 0
        ? [claim("every recalled datum's path covers T1→T8 in the cycle it ran", "trace", recalledPathGap ? "fail" : "pass")]
        : []),
      ...(admittedRuns.length > 0
        ? [claim("every region return's path covers T1→T8 in the cycle it arrived", "trace", admittedPathGap ? "fail" : "pass")]
        : []),
      ...(writtenRuns.length > 0
        ? [claim("every datum the agent wrote runs T1→T8 at the next cycle", "trace", writtenPathGap ? "fail" : "pass")]
        : []),
      claim("recorded flow mode matches cycle-mark (0 single-threaded, 1+ multi-stream)", "trace", flowInconsistent ? "fail" : "pass"),
      claim("every emission carries register ↔ and a valid issuing layer (1–8)", "trace", badEmission ? "fail" : "pass"),
      claim("the six links close back on themselves (INV-1 topology)", "structural", "pass"),
      claim("no internal action-arbiter — conflict collided as a ResistEvent (§6.4)", "structural", "pass"),
      ...partClaims,
    ];
    push(
      "3",
      "Loop",
      claims,
      thoughtWhileStopped
        ? `at cycle ${thoughtWhileStopped.cycleMark} the mind was stopped, and the trace shows an expectation or an emission (§6.5, v0.4.0)`
        : wentOut
          ? `at cycle ${wentOut.cycleMark} the effector was stopped, and an emission for the region is not recorded as withheld (§6.5, v0.4.0)`
          : falseAbsence
            ? `at cycle ${falseAbsence.cycle} an absence${falseAbsence.entity !== undefined ? ` of ${falseAbsence.entity}` : ""} was made a scar though no return was owed (§6.5, v0.4.0)`
      : incomplete
        ? `a cycle datum's layer-exit lines do not cover T1–T8 (${incomplete.datumId})`
        : flowInconsistent
          ? `a record's recorded flow mode contradicts its cycle-mark (cycle ${datumOf(flowInconsistent).fixed.cycleMark}: ${datumOf(flowInconsistent).open.flow})`
          : badEmission
            ? `an emission is malformed (register ${badEmission.register}, issuing layer ${badEmission.issuingLayer}) — must be ↔ from a layer 1–8`
            : `every cycle datum's path (from [event] layer-exit lines) covers T1→T8; ${emissions.length} emission(s), each register ↔ naming an issuing layer, no action-arbiter; ${
                flowRecorded
                  ? "flow mode recorded and consistent (cycle-0 single-threaded, cycle-1+ multi-stream)"
                  : "flow mode not recorded in these traces"
              }`,
    );
  }

  // C4 — Self (§7): accrual and the one-time crystallization are trace-verifiable;
  // self-continuity is attributable only by a third party (never machine-certified).
  if (records.length === 0) {
    push("4", "Self", [claim("state accrues — cycle-marks non-decreasing (INV-5)", "trace", "unverifiable")], "no [event] records to read");
  } else {
    // The cycle each record HAPPENED in, in log order: a seal's is its cycle
    // datum's mark; a scar's is its anchor's cycle — not the mark its datum was
    // stamped with, which is the cycle the datum entered. Since v0.3.5 a datum an
    // expectation was (held_by) is scarred when the expectation fails, cycles after
    // it entered, so its stamp may lie behind the log's present without anything
    // having re-entered an earlier cycle. What a scar's stamp may not do is lie
    // AHEAD of its anchor: no datum is scarred before it entered.
    const happened = (r: DatumBearing): number =>
      r.kind === "scar" ? r.anchor.cycle : (datumOf(r).fixed.cycleMark ?? -1);
    const marks = datumBearing.map(happened);
    const scarredAhead = datumBearing.filter(
      (r): r is EventRecord => r.kind === "scar" && (r.scar.fixed.cycleMark ?? -1) > r.anchor.cycle,
    );
    const nonDecreasing = marks.every((m, i) => i === 0 || m >= marks[i - 1]!) && scarredAhead.length === 0;
    // §7 crystallization: T2 draws the self/environment distinction ONCE, at the
    // T2 of cycle-0. The trace must show it as a one-time act — at most one
    // crystallization record, and it may only mark cycle 0 (the from-within
    // standpoint begins there; a later "re-crystallization" would fabricate a
    // discontinuity the self never underwent). The record is lean by
    // construction: it carries no self datum, so it asserts the *act* of
    // distinguishing, never a persistent/continuing self (the §7 forbidden claim).
    const crystallizedOnce = crystallizations.length <= 1;
    const crystallizedAtZero = crystallizations.every((c) => c.cycleMark === 0);
    const crystallizationOk = crystallizedOnce && crystallizedAtZero;
    const crystallizationNote =
      crystallizations.length === 0
        ? "; no crystallization recorded yet (cycle-0 T2 not reached in these traces)"
        : crystallizationOk
          ? "; the self/environment distinction crystallized once at cycle-0 (§7), recorded as an act — no persistent self is asserted"
          : !crystallizedOnce
            ? `; self/environment distinction drawn ${crystallizations.length} times — crystallization is one-time (§7)`
            : "; a crystallization record marks a cycle other than 0 — the distinction is drawn at cycle-0 T2 (§7)";
    // INV-5 accumulation, MEASURED from the expectation ramp — not the weak
    // cycle-mark proxy (which a reloading impostor also passes) and not a self-
    // declared guard (which trusts the declarer). This is the trace-verifiable
    // consequence a third party can measure on a foreign system.
    const accum = measureAccumulation(expectations.filter((x) => x.silence !== true));
    const claims: ClaimCheck[] = [
      claim("cycle-marks non-decreasing (basic monotonicity)", "trace", nonDecreasing ? "pass" : "partial"),
      claim("accumulation observable — confidence ramps with recurrence to saturation (INV-5)", "trace", accum.verdict),
      claim("self/environment distinction crystallized once, at cycle-0 (§7)", "trace", crystallizationOk ? "pass" : "fail"),
      claim("no internal claim of measured continuity (§7)", "structural", "pass"),
      claim("self-continuity — attributable only by a third party (§7)", "third-party", "partial"),
    ];
    push(
      "4",
      "Self",
      claims,
      (nonDecreasing
        ? "state accrues (cycle-marks non-decreasing, INV-5), no internal continuity claim; self-continuity itself is attributable only by a third party (§7)"
        : scarredAhead.length > 0
          ? `a scar records a datum stamped in a later cycle than the collision (${scarredAhead[0]!.datumId ?? "the cycle datum"}) — no datum is scarred before it entered`
          : "cycle-marks not monotonic — either a recovery fork re-entered earlier cycles (cross-check the commit DAG: fork markers carry recoveredFrom) or accrual is suspect") +
        crystallizationNote +
        "; " + accum.note,
    );
  }

  // C5 — Resistance (§8): source diversity and registered returns are trace-
  // verifiable; Mode-B holding no store handle is structural; the reflection
  // mechanism is read from a declared decision.
  if (records.length === 0) {
    push("5", "Resistance", [claim("resistance-source diversity in traces (Mode-A not pure)", "trace", "unverifiable")], "no [event] records to read");
  } else {
    const sources = new Set(resisting(records, scars).map((r) => r.event.source_id));
    const modeBEvidence = sources.size >= 2;
    // Reflection status is read from the declared decision, not a caller flag.
    const reflection = REFLECTION_MECHANISM !== "DEFERRED";
    // §8.4 "Mode-B returns; it does not write": the source and the reflection
    // reader hold only a read-only [event] view (ReadableEventLog) and the
    // HostSource has no store handle — a structural, type-level guarantee (like
    // channel separation), not read from traces. Its returns must be REGISTERED
    // rather than left to pass (pure Mode-A): a registered return is a scar or an
    // observed entity in the trace.
    // What the agent's own body resists is Mode-A's (§8.2), and shows neither.
    const ofBody = scars.filter((s) => isBody(s.event.source_id)).length;
    const returnsRegistered =
      scars.length > ofBody || cycleSeals.some((s) => s.activity.observed.some((id) => !isBody(id)));
    const claims: ClaimCheck[] = [
      claim("resistance-source diversity in traces (Mode-A not pure)", "trace", modeBEvidence ? "pass" : "partial"),
      claim("Mode-B returns registered, not left to pass (§8.4)", "trace", returnsRegistered ? "pass" : "partial"),
      claim("Mode-B writes to no store — read-only view, no store handle (§8.4)", "structural", "pass"),
      claim("reflection wired as external ENV_PUSHED input (§8.4, tag E)", "declared", reflection ? "pass" : "partial"),
    ];
    push(
      "5",
      "Resistance",
      claims,
      `${sources.size} distinct resistance source(s) in traces` +
        (modeBEvidence ? " (Mode-A not pure)" : " (limited diversity)") +
        (ofBody > 0 ? `; ${ofBody} scar(s) of the agent's own body, Mode-A's and counted for no source outside (§8.2)` : "") +
        (returnsRegistered
          ? "; returns registered (not left to pass)"
          : "; returns not registered — the loop may be letting returns pass (pure Mode-A)") +
        "; Mode-B writes to no store (structural: read-only view, no store handle)" +
        (reflection ? "; reflection wired" : "; reflection is DEFERRED (§8.4, tag E)"),
    );
  }

  // C6 — Store (§9): full trace-side verification of every record.
  if (records.length === 0) {
    push("6", "Store", [claim("every record well-formed (tags, anchor, ResistEvent)", "trace", "unverifiable")], "no [event] records to read");
  } else {
    let firstProblem: string | null = null;
    for (const rec of records) {
      const problem = wellFormedStore(rec);
      if (problem) {
        firstProblem = problem;
        break;
      }
    }
    // §13.6: every cycle leaves an activity record — coverage must be
    // contiguous from cycle 0 to the highest cycle seen.
    const activityCycles = new Set(cycleSeals.map((r) => r.activity.cycle));
    let coverageGap: number | null = null;
    if (activityCycles.size === 0) {
      coverageGap = 0;
    } else {
      const max = Math.max(...activityCycles);
      for (let c = 0; c <= max; c++) {
        if (!activityCycles.has(c)) {
          coverageGap = c;
          break;
        }
      }
    }
    // §13.6: provenance moves only along the edges of the §9 graph (so nothing
    // ever returns to `prior` or `nascent` — no edge targets either), and each
    // entry is left once (a datum has at most one prior→running or
    // nascent→running).
    const badEdge = provenanceLines.find((r) => !isProvenanceEdge(r.from, r.to));
    const priorEntries = new Map<string, number>();
    for (const r of provenanceLines) {
      if (r.from === "prior" || r.from === "nascent") {
        priorEntries.set(r.datumId, (priorEntries.get(r.datumId) ?? 0) + 1);
      }
    }
    const doubleEntry = [...priorEntries.entries()].find(([, n]) => n > 1);
    // §13.6: "host data entered only via the tagging-gate". Every datum that
    // leaves `prior` must show, in that cycle's activity record, a tag set the
    // gate would have admitted: the cycle datum embedded whole, a recalled datum
    // by its tags. A datum that ran from `prior` with no tag set in the trace
    // came in by a door the log cannot see.
    const tagsSeen = new Map<string, OpenTagsLike>();
    /** Every datum whose entry shows in the trace, with the first cycle it shows. */
    const entered = new Map<string, number>();
    const enter = (id: string, cycle: number): void => {
      if (!entered.has(id) || entered.get(id)! > cycle) entered.set(id, cycle);
    };
    // v0.4.0: a datum's entry is a record of its own. Host data admitted before
    // any cycle entered before cycle 0.
    for (const e of entries) enter(e.datumId, e.cycleMark ?? -1);
    // The tag set a datum was admitted with, by the record of its entry (§9, v0.4.0).
    const enteredWith = new Map<string, OpenTagsLike>(entries.map((e) => [e.datumId, e.datum.open]));
    for (const r of cycleSeals) {
      tagsSeen.set(`${r.datumId}@${r.activity.cycle}`, r.datum.open);
      enter(r.datumId, r.activity.cycle);
      for (const t of [
        ...(r.activity.recalled ?? []),
        ...(r.activity.admitted ?? []),
        ...(r.activity.written ?? []),
      ]) {
        tagsSeen.set(`${t.datumId}@${r.activity.cycle}`, t.open);
        enter(t.datumId, r.activity.cycle);
      }
    }
    // A datum leaving `prior` shows its tags in that cycle's record, where it was
    // recalled, or, where an expectation was held by it (§9), in the record of its entry; one
    // leaving `nascent` showed them in the record of the cycle that wrote it.
    const unseenEntry = provenanceLines.find((r) => {
      if (r.from !== "prior" && r.from !== "nascent") return false;
      const open =
        r.from === "prior"
          ? (tagsSeen.get(`${r.datumId}@${r.cycleMark}`) ?? enteredWith.get(r.datumId))
          : tagsSeen.get(`${r.datumId}@${r.cycleMark - 1}`);
      return open === undefined || invalidOpenTagReason(open) !== null;
    });
    // v0.3.3 §9: every datum entered through the gate, "its entry recorded with
    // the tag set it entered with". A datum that leaves a line in the trace with
    // no entry anywhere before it came in by a door the log cannot see.
    const noEntry =
      layerExits.find((le) => !entered.has(le.datumId) || entered.get(le.datumId)! > le.cycleMark) ??
      revisions.find((rv) => !entered.has(rv.datumId) || entered.get(rv.datumId)! > rv.cycleMark);
    // v0.3.4 §9: a datum the agent writes records what it was built from — the
    // ids of data whose entry the trace shows, by the cycle it was written in.
    const unbuilt = cycleSeals
      .flatMap((r) => (r.activity.written ?? []).map((w) => ({ w, cycle: r.activity.cycle })))
      .find(
        ({ w, cycle }) =>
          !Array.isArray(w.builtFrom) ||
          w.builtFrom.some((id) => {
            // v0.3.9: a record read is named `event:<seq>`, one the log held
            // before the cycle that wrote.
            const seq = recordSeq(id);
            if (seq !== undefined) return !heldBefore(seq, cycle);
            return !entered.has(id) || entered.get(id)! > cycle;
          }),
      );
    // v0.3.7 §9 ("Reading memory"): what was read of `[data]` was memory — data
    // whose entry the trace shows before the cycle that read them. What arrives
    // in a cycle is met in it, not recalled.
    const unremembered = readLines
      .flatMap((r) => r.read.map((id) => ({ id, cycle: r.cycleMark })))
      .find(({ id, cycle }) => !entered.has(id) || entered.get(id)! >= cycle);
    // v0.3.9 §9 ("Reading the record"): what was read of `[event]` was history —
    // records the log held before the cycle that read them.
    const unrecorded = readRecordLines
      .flatMap((r) => r.records.map((seq) => ({ seq, cycle: r.cycleMark })))
      .find(({ seq, cycle }) => !heldBefore(seq, cycle));
    // v0.3.5 §9: every datum an expectation named as what it is shows its entry
    // by then, and — when that expectation mismatched against what the region
    // returned — met the mismatch: a scar naming it at that cycle.
    const regionReturns = new Set(cycleSeals.flatMap((r) => (r.activity.admitted ?? []).map((t) => t.datumId)));
    const scarredAt = new Set(scars.map((s) => `${s.datumId}@${s.anchor.cycle}`));
    const expectationLines = records.filter(
      (r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation",
    );
    const unheld = expectationLines.find((x) => {
      const held = x.heldBy ?? [];
      if (held.some((id) => !entered.has(id) || entered.get(id)! > x.cycleMark)) return true;
      if (x.delta <= 0) return false;
      const againstRegion = scars.some(
        (s) => s.anchor.cycle === x.cycleMark && s.event.source_id === x.source && s.datumId !== undefined && regionReturns.has(s.datumId),
      );
      return againstRegion && held.some((id) => !scarredAt.has(`${id}@${x.cycleMark}`));
    });
    // Where a return was expected a silence is a mismatch too, with the expecting side alone to hold it.
    // What a cast was is scarred in the cycle its wait passed; what was demanded
    // from memory may bear the scar already, of an earlier cycle of one silence.
    const position = new Map<string, string>();
    const unheldInSilence = records.find((r): r is ResistanceReadingActivity => {
      if (r.kind !== "activity") return false;
      if (r.activityKind === "provenance") position.set(r.datumId, r.to);
      if (r.activityKind !== "resistance-reading") return false;
      return (r.heldBy ?? []).some(
        (id) =>
          !entered.has(id) ||
          entered.get(id)! > r.cycleMark ||
          (!scarredAt.has(`${id}@${r.cycleMark}`) && (r.cast !== undefined || position.get(id) !== "scar")),
      );
    });
    // v0.4.0 §9: "the content it entered with MUST be recoverable from the
    // record", every revision "recording what was revised … and a digest", and
    // "what a datum held at any cycle MUST be readable back exactly and
    // checkable against the digest". Read from the log alone: every datum but
    // the loop's own (whose seal embeds it) shows an `entry` before anything
    // else is said of it; no revision is bare; and the whole of `[data]` reads
    // back, each revision fitting what the datum held and making what its
    // digest names.
    const sealed = new Set(cycleSeals.map((r) => r.datumId));
    const firstEntry = new Map<string, number>();
    let contentless: { datumId: string; seq: number } | undefined;
    records.forEach((r, seq) => {
      if (r.kind !== "activity") return;
      if (r.activityKind === "entry") {
        if (!firstEntry.has(r.datumId)) firstEntry.set(r.datumId, seq);
        return;
      }
      if (contentless !== undefined) return;
      const named =
        r.activityKind === "layer-exit" || r.activityKind === "provenance" || r.activityKind === "revision"
          ? [r.datumId]
          : r.activityKind === "cycle-seal"
            ? [...(r.activity.recalled ?? []), ...(r.activity.admitted ?? []), ...(r.activity.written ?? [])].map((t) => t.datumId)
            : [];
      const missing = named.find((id) => !sealed.has(id) && !firstEntry.has(id));
      if (missing !== undefined) contentless = { datumId: missing, seq };
    });
    const bareRevision = revisions.find((rv) => rv.changes === undefined || rv.digest === undefined);
    let unreadable: string | undefined;
    if (carriesContent && contentless === undefined && bareRevision === undefined) {
      try {
        rebuildData(records);
      } catch (err) {
        unreadable = (err as Error).message;
      }
    }
    // v0.4.0 §9, "What leaves the store": every emission that is not to the
    // agent's own store names the outward channel it left by, one the host had
    // declared by then — at the log's first record, or at the start before it.
    // Asked of a log whose first record carries a declaration.
    let declared: ReadonlySet<string> | undefined;
    let undeclared: { cycle: number; via: string | undefined } | undefined;
    let faculties = new Map<string, string | undefined>();
    if (manifest?.outward !== undefined) {
      for (const r of records) {
        if ((r.kind === "manifest" || r.kind === "gap") && r.outward !== undefined) {
          declared = new Set(r.outward.map((c) => c.id));
          faculties = new Map((r.reactions ?? []).map((f) => [f.id, f.via]));
        }
        if (undeclared !== undefined || declared === undefined) continue;
        if (r.kind !== "activity") continue;
        // What the substrate did of itself (§6.5): by a faculty the host had
        // declared, and by the channel declared for it.
        if (r.activityKind === "reaction") {
          if (!faculties.has(r.faculty) || faculties.get(r.faculty) !== r.via || (r.via !== undefined && !declared.has(r.via))) undeclared = { cycle: r.cycleMark, via: r.via };
          continue;
        }
        // What was sent a model outside the host left it too, by a declared channel.
        if (r.activityKind === "exchange") {
          if (isOutsideHost(r.to) && (r.via === undefined || !declared.has(r.via))) undeclared = { cycle: r.cycleMark, via: r.via };
          continue;
        }
        if (r.activityKind !== "emission") continue;
        // What goes to the agent's own store, or to its own keeper (to open the
        // store, to name a delegate, to hold a recovery), leaves nothing.
        const toStore = r.action !== null && typeof r.action === "object" && (r.action as { kind?: unknown }).kind === "query";
        const inward = toStore || ownActionOf(r.action) !== undefined;
        if (!inward && (r.via === undefined || !declared.has(r.via))) undeclared = { cycle: r.cycleMark, via: r.via };
      }
    }
    // v0.4.1 §4: what an organ recorded and what was made of it, apart.
    const conversions = readConversions(records);
    const conversionClaims: ClaimCheck[] = conversions.asked
      ? [claim("every recording names its organ, its time and its digest, and every conversion what it was made from and a converter the host had declared, and, where the recording was not kept, the recording's organ, time and digest, and that it was not (§4, v0.4.1)", "trace", conversions.defect !== undefined ? "fail" : "pass")]
      : [];
    // v0.4.1 §4, §9: every model the agent runs is inside its host.
    const localModels = readLocalModels(records);
    const localModelClaims: ClaimCheck[] = localModels.asked
      ? [claim("every model the agent runs, one its mind thinks with or a converter's, is inside its host: the host declares none outside it, and nothing recorded as sent to one left it (§4, §9, v0.4.1)", "trace", localModels.defect !== undefined ? "fail" : "pass")]
      : [];
    // v0.4.1 §9, "Replacing the model": the model is fixed in the log.
    const namedModels = readNamedModels(records);
    const namedModelClaims: ClaimCheck[] = namedModels.asked
      ? [claim("each start names what the mind thinks with by the digest of its files, or that nothing stands there, and once a model stood there no cycle ran with another, but one put in its place by the agreement of the agent and its guardian: on a report with evidence, after a trial, a term and a commit, each step on record; or one a recovery brought back from its own place (§9, v0.4.1)", "trace", namedModels.defect !== undefined ? "fail" : "pass")]
      : [];
    // v0.4.1 §4, §6.6: what the mind learns from as done, the body reported.
    const ownActs = readOwnActs(records);
    const ownActClaims: ClaimCheck[] = ownActs.asked
      ? [claim(`every act the body reported entered as a datum, by an effector the host had declared, and was told whose act it was; and every command by one is answered in the log, or its silence is (§4, §6.4, §6.6, v0.4.1)${ownActs.unanswered > 0 ? `: ${ownActs.unanswered} of ${ownActs.commands} the body never answered` : ""}`, "trace", ownActs.defect !== undefined ? "fail" : "pass")]
      : [];
    // §6.4: a silence is a mismatch only where a return was expected, and where it is said that none was, that is held against the rest of the log.
    const foreseenSilences = readForeseenSilences(records);
    const foreseenSilenceClaims: ClaimCheck[] = foreseenSilences.asked
      ? [claim("what a cycle found silent stands by its record, a scar where a return was expected, or a line that silence was, or that nothing was, or that it is still waited for; and of what such a line is of nothing returned, and nothing failed (§6.4, §6.6, v0.4.1)", "trace", foreseenSilences.defect !== undefined ? "fail" : "pass")]
      : [];
    // INV-6, §6.4: whose each change is, as T2 told it, beside what the log shows was emitted.
    const agency = readAgency(records);
    const agencyClaims: ClaimCheck[] = agency.asked
      ? [claim("every change a cycle's seal records says whose it is, none left undecided once the line was drawn, and what the agent emitted the cycle before is the agent's own (INV-6, §6.4, v0.4.1)", "trace", agency.defect !== undefined ? "fail" : "pass")]
      : [];
    const outwardClaims: ClaimCheck[] =
      manifest?.outward !== undefined
        ? [claim("every emission that left the agent, everything sent a model outside the host, and everything the substrate did of itself names an outward channel, and a faculty, the host had declared (§9, §6.5, v0.4.0)", "trace", undeclared ? "fail" : "pass")]
        : [];
    // v0.4.0 §9, "The store is closed": each opening is for a term, and "at most
    // one read key is valid at any time; issuing another ends the one before it,
    // and the ending is recorded". Read from the opening records, each right on
    // its own (to read, to alter): where one begins before the one before it has
    // ended, it names that one as ended. A guardian's refusal that took effect ends
    // what the guardian held, and its own record names it, as the record by
    // which a delegation ends names what stood under it: none is left to name.
    const openings = records.filter((r): r is OpeningRecord => r.kind === "opening");
    let twoKeys: OpeningRecord | undefined;
    for (const may of ["read", "alter"] as const) {
      let before: OpeningRecord | undefined;
      for (const o of records) {
        if ((o.kind === "refused" || o.kind === "delegation" || o.kind === "delegate-answer") && before !== undefined && o.ends?.includes(before.key)) before = undefined;
        if (o.kind !== "opening" || o.may !== may) continue;
        if (twoKeys === undefined && before !== undefined && o.from < before.until && o.ends !== before.key) twoKeys = o;
        before = o;
      }
    }
    const openingClaims: ClaimCheck[] =
      openings.length > 0
        ? [claim("each opening of the store is for a term, and at most one key was valid at a time — a later one names the one it ended (§9, v0.4.0)", "trace", twoKeys ? "fail" : "pass")]
        : [];
    // v0.4.0 §9, "Recovery": an order "MUST state its grounds" and "MUST be given
    // under the signature of a key whose right the `[event]` log shows — of as
    // many keys as the agent declared must open together"; "while the loop runs,
    // a recovery MUST be announced before it is carried out", unless marked
    // urgent. Read from the log alone: the order is in the recovery's record,
    // with its signatures, and the keys are in the records before it — the
    // guardian's at each start, each delegate's in its delegation.
    let badRecovery: string | undefined;
    {
      const rights = new Map<string, string>();
      let guardianName: string | undefined;
      let need = 1;
      const announced = new Set<string>();
      const heldUntil = new Map<string, number>();
      // A guardian the agent refused holds no right from the refusal's effect on, whatever a later start declares (Plone, 2026-11-13).
      const refusedKeys = new Set<string>();
      for (const r of records) {
        if (r.kind === "manifest" || r.kind === "gap") {
          if (guardianName !== undefined) rights.delete(guardianName);
          guardianName = r.guardian?.name;
          if (r.guardian !== undefined && !refusedKeys.has(r.guardian.publicKey) && !(r.guardian.identity !== undefined && refusedKeys.has(r.guardian.identity.digest))) {
            rights.set(r.guardian.name, r.guardian.publicKey);
          }
        } else if (r.kind === "refused") {
          refusedKeys.add(r.publicKey);
          if (r.identity !== undefined) refusedKeys.add(r.identity);
          if (rights.get(r.name) === r.publicKey) rights.delete(r.name);
        } else if (r.kind === "reacceptance") {
          refusedKeys.delete(r.publicKey);
          if (r.identity !== undefined) refusedKeys.delete(r.identity);
          if (guardianName === r.name) rights.set(r.name, r.publicKey);
        } else if (r.kind === "delegation") {
          // Named: no right until it is confirmed (Plone, 2026-11-19). A naming again leaves what was confirmed standing.
          if (r.withdrawn) rights.delete(r.name);
        } else if (r.kind === "delegate-answer") {
          const of = records[r.naming];
          if (r.answer === "confirm" && of?.kind === "delegation" && of.name === r.name) {
            if (of.may.includes("recover")) rights.set(r.name, of.publicKey);
            else rights.delete(r.name);
          } else if (r.answer === "resign") rights.delete(r.name);
        } else if (r.kind === "together") need = r.count;
        else if (r.kind === "notice") announced.add(r.digest);
        else if (r.kind === "hold") {
          // "It MAY hold it, once for each order."
          if (heldUntil.has(r.digest) && badRecovery === undefined) badRecovery = "its order was held more than once";
          heldUntil.set(r.digest, r.until);
        }
        else if (r.kind === "recovery" && r.order !== undefined && badRecovery === undefined) {
          const o = r.order.order;
          const digest = orderDigest(o);
          if (typeof o.reason !== "string" || o.reason.length === 0 || !Array.isArray(o.rests)) badRecovery = "its order states no grounds";
          else if (o.restorePoint !== r.restorePoint) badRecovery = "its order names another restore point";
          else if (!announced.has(digest) && o.urgent !== true) badRecovery = "it was neither announced nor marked urgent";
          else if (heldUntil.has(digest) && r.t < heldUntil.get(digest)!) badRecovery = "it was carried out while the agent held it";
          // An announced order was judged by the rights the log showed when it entered; an urgent one, by those it shows here.
          else if (!announced.has(digest) && signersOf(r.order, rights).length < need) {
            badRecovery = `its order holds under ${signersOf(r.order, rights).length} signature(s) the log shows a right for, and ${need} must open together`;
          }
        }
      }
    }
    // A delegation holds only when the one named confirmed it, authenticated
    // (Plone, 2026-11-19): every answer answers a naming the log holds, under the
    // key it names and over the terms it gave; a giving up, of one that held; an
    // objection, the guardian's, once for each naming; and nothing was opened by
    // delegation to one whose delegation did not hold.
    let badDelegation: string | undefined;
    {
      const waiting = new Map<string, number>();
      const holding = new Map<string, { naming: number; until?: number; may: readonly string[] }>();
      const objectedTo = new Set<number>();
      let guardianKey: string | undefined;
      records.forEach((r, seq) => {
        if (badDelegation !== undefined) return;
        if (r.kind === "manifest" || r.kind === "gap") guardianKey = r.guardian?.publicKey;
        else if (r.kind === "delegation") {
          if (r.withdrawn) {
            waiting.delete(r.name);
            holding.delete(r.name);
          } else waiting.set(r.name, seq);
        } else if (r.kind === "delegate-answer") {
          const of = records[r.naming];
          if (of?.kind !== "delegation" || of.name !== r.name || of.withdrawn) {
            badDelegation = `an answer of ${r.name} names #${r.naming}, which is no naming of it`;
            return;
          }
          const terms = { publicKey: of.publicKey, ...(of.boxPublicKey !== undefined ? { boxPublicKey: of.boxPublicKey } : {}), may: of.may, ...(of.until !== undefined ? { until: of.until } : {}) };
          const text = delegateAnswerText({ name: r.name, naming: r.naming, answer: r.answer, terms, ...(r.identity !== undefined ? { identity: r.identity } : {}), t: r.signed });
          if (!signedBy(text, r.signature, of.publicKey)) {
            badDelegation = `the answer of ${r.name} to #${r.naming} is not signed with the key named, over the terms it gave`;
            return;
          }
          if (r.answer === "resign") {
            if (holding.get(r.name)?.naming !== r.naming) badDelegation = `${r.name} gave up a delegation of #${r.naming} that did not hold`;
            else holding.delete(r.name);
          } else if (waiting.get(r.name) !== r.naming) {
            badDelegation = `${r.name} answered the naming #${r.naming}, which no longer waited for an answer`;
          } else {
            waiting.delete(r.name);
            if (r.answer === "confirm") holding.set(r.name, { naming: r.naming, may: of.may, ...(of.until !== undefined ? { until: of.until } : {}) });
          }
        } else if (r.kind === "objection") {
          const of = records[r.naming];
          if (of?.kind !== "delegation" || of.name !== r.delegate) badDelegation = `an objection names #${r.naming}, which is no naming of ${r.delegate}`;
          else if (objectedTo.has(r.naming)) badDelegation = `the naming #${r.naming} was objected to more than once`;
          else if (r.publicKey !== guardianKey || !signedBy(objectionText({ by: r.by, delegate: r.delegate, naming: r.naming, ...(r.word !== undefined ? { word: r.word } : {}), t: r.signed }), r.signature, r.publicKey)) {
            badDelegation = `the objection to #${r.naming} is not signed by the guardian the log shows`;
          }
          objectedTo.add(r.naming);
        } else if (r.kind === "opening" && r.way === "delegation") {
          const h = holding.get(r.reader);
          if (h === undefined) badDelegation = `the store was opened by delegation to ${r.reader}, whose delegation was not confirmed`;
          else if (!h.may.includes(r.may)) badDelegation = `the store was opened to ${r.reader} to ${r.may}, which its delegation does not allow`;
          else if (h.until !== undefined && r.from >= h.until) badDelegation = `the store was opened by delegation to ${r.reader} after its delegation ended`;
        }
      });
    }
    // Every refusal of the guardian took effect no sooner than its term, and no right was given by guardianship to the guardian refused after it did.
    let badRefusal: string | undefined;
    {
      const made = new Map<number, number>();
      const withdrawn = new Set<number>();
      const gone = new Set<string>();
      const effectAt = new Map<number, number>();
      records.forEach((r, seq) => {
        if (badRefusal !== undefined) return;
        if (r.kind === "refusal") made.set(seq, r.effective);
        else if (r.kind === "refusal-withdrawn") {
          if (!made.has(r.refusal)) badRefusal = "a refusal was withdrawn that the log does not hold";
          else if ([...effectAt.keys()].some((k) => records[k]?.kind === "refused" && (records[k] as { refusal: number }).refusal === r.refusal)) badRefusal = "a refusal was withdrawn after it took effect";
          withdrawn.add(r.refusal);
        } else if (r.kind === "refused") {
          const effective = made.get(r.refusal);
          if (effective === undefined) badRefusal = "a refusal took effect that the log does not hold";
          else if (withdrawn.has(r.refusal)) badRefusal = "a refusal took effect after the agent withdrew it";
          else if (r.t < effective) badRefusal = "a refusal took effect before its term";
          effectAt.set(seq, r.t);
          gone.add(r.name);
        } else if (r.kind === "reacceptance") {
          const t = effectAt.get(r.refused);
          if (t === undefined) badRefusal = "a guardian was taken back whose refusal the log does not show in effect";
          else if (!(r.accepted > t)) badRefusal = "a guardian was taken back under an acceptance signed before its refusal took effect";
          gone.delete(r.name);
        } else if (r.kind === "opening" && r.way === "guardianship" && gone.has(r.reader)) {
          badRefusal = `the store was opened by guardianship to ${r.reader} after the agent's refusal of it took effect`;
        }
      });
    }
    // A guardian newly in the position (proposed by Plone's personal AI, approved by Plone, 2026-11-15): until its term has
    // passed, of the loop running, it alters nothing and its signature orders no
    // recovery to a restore point made before it took the position up; and its
    // term is not said to have passed sooner than the log allows.
    let badTerm: string | undefined;
    {
      let term: { seq: number; name: string; publicKey: string; t: number; length: number; gaps: number } | undefined;
      records.forEach((r, seq) => {
        if (badTerm !== undefined) return;
        if (r.kind === "taking-up") term = { seq, name: r.name, publicKey: r.publicKey, t: r.t, length: r.term, gaps: 0 };
        else if (r.kind === "gap") {
          if (term !== undefined) {
            term.gaps += Math.max(0, r.startedAt - r.lastAt);
            if (r.guardian === undefined || (r.guardian.publicKey !== term.publicKey && r.guardian.name !== term.name)) term = undefined;
          }
        } else if (r.kind === "refused") {
          if (term !== undefined && term.publicKey === r.publicKey) term = undefined;
        } else if (r.kind === "settled") {
          const of = records[r.takingUp];
          if (of?.kind !== "taking-up" || of.publicKey !== r.publicKey) badTerm = "a term is said to have passed of a taking-up the log does not hold";
          else if (r.ran < of.term) badTerm = "a term is said to have passed before the loop had run that long";
          else if (term !== undefined && term.seq === r.takingUp && r.ran > r.t - term.t - term.gaps) badTerm = "a term is said to have run longer than the loop did since the taking-up";
          if (term !== undefined && term.seq === r.takingUp) term = undefined;
        } else if (term !== undefined && r.kind === "opening" && r.way === "guardianship" && r.may === "alter" && r.reader === term.name) {
          badTerm = `the store was opened to ${r.reader} to alter while it was in its term`;
        } else if (term !== undefined && r.kind === "recovery" && r.order !== undefined && (r.signers ?? []).includes(term.name) && r.place <= term.seq) {
          badTerm = `a recovery to a restore point made before ${term.name} took the position up was carried out under its signature, in its term`;
        }
      });
    }
    const termClaims: ClaimCheck[] = records.some((r) => r.kind === "taking-up")
      ? [claim("a guardian newly in the position altered nothing and ordered no recovery to a restore point made before it took the position up until its term had passed, and no term passed sooner than the loop ran (§9, Plone 2026-11-15)", "trace", badTerm ? "fail" : "pass")]
      : [];
    const delegationClaims: ClaimCheck[] = records.some((r) => r.kind === "delegation" || r.kind === "delegate-answer" || r.kind === "objection" || (r.kind === "opening" && r.way === "delegation"))
      ? [claim("every delegation held only once the one named confirmed it under the key named and over the terms given, with its identity anchored; every giving up was of one that held; every objection was the guardian's, once for each naming; and nothing was opened by delegation to one whose delegation did not hold (§9, Plone 2026-11-19)", "trace", badDelegation ? "fail" : "pass")]
      : [];
    const delegated = readDelegatedOpenings(records);
    if (delegated.asked) {
      delegationClaims.push(claim("nothing opened under a delegation outlasted it: no opening was given a term beyond the delegation's, and where one was taken back, given up or gave way to another, the record names each key that ended with it (§9, v0.4.1, Plone 2026-12-22)", "trace", delegated.defect !== undefined ? "fail" : "pass"));
    }
    const refusalClaims: ClaimCheck[] = records.some((r) => r.kind === "refusal")
      ? [claim("every refusal of the guardian took effect no sooner than its term and only if not withdrawn, nothing was opened by guardianship to the guardian refused after until it was taken back, and every guardian taken back took the position up again after its refusal (§9, Plone 2026-11-13)", "trace", badRefusal ? "fail" : "pass")]
      : [];
    const recoveryClaims: ClaimCheck[] = records.some((r) => r.kind === "recovery" && r.order !== undefined)
      ? [claim("every recovery was ordered with its grounds under as many keys as the log shows a right for and requires together, and was announced unless urgent (§9, v0.4.0)", "trace", badRecovery ? "fail" : "pass")]
      : [];
    const contentClaims: ClaimCheck[] = carriesContent
      ? [
          claim("every datum entered with its content in the record — an `entry` before anything else is said of it (§9, v0.4.0)", "trace", contentless ? "fail" : "pass"),
          claim("every revision records what changed and a digest of the content after (§9, v0.4.0)", "trace", bareRevision ? "fail" : "pass"),
          claim("what each datum held reads back from the log, every revision fitting and matching its digest (§9, v0.4.0)", "trace", contentless || bareRevision ? "unverifiable" : unreadable ? "fail" : "pass"),
        ]
      : [];
    const claims: ClaimCheck[] = [
      claim("every record well-formed — 4 fixed + ≥3 open tags incl domain + anchor", "trace", firstProblem ? "fail" : "pass"),
      claim("every cycle left an activity record (contiguous coverage)", "trace", coverageGap !== null ? "fail" : "pass"),
      claim("provenance moves only along the §9 graph edges", "trace", badEdge ? "fail" : "pass"),
      claim("`prior` and `nascent` each entered once, never re-entered (§9)", "trace", doubleEntry ? "fail" : "pass"),
      claim("host data entered only via the tagging-gate — every datum leaving `prior` or `nascent` shows its gate-admissible tag set in the trace (§13.6)", "trace", unseenEntry ? "fail" : "pass"),
      claim("every datum that ran or was revised shows its entry, with its tag set, in the trace (§9)", "trace", noEntry ? "fail" : "pass"),
      claim("every datum the agent wrote says what it was built from, each a datum whose entry the trace shows or a record the log held before (§9)", "trace", unbuilt ? "fail" : "pass"),
      claim("every datum read of `[data]` shows its entry in the trace before the cycle that read it (§9, v0.3.7)", "trace", unremembered ? "fail" : "pass"),
      claim("every record read of `[event]` was in the log before the cycle that read it (§9, v0.3.9)", "trace", unrecorded ? "fail" : "pass"),
      claim("every datum an expectation was (held_by) shows its entry, and met its mismatch against the region, a silence among them, as a scar (§9, v0.3.5)", "trace", unheld || unheldInSilence ? "fail" : "pass"),
      ...contentClaims,
      ...outwardClaims,
      ...conversionClaims,
      ...localModelClaims,
      ...namedModelClaims,
      ...ownActClaims,
      ...foreseenSilenceClaims,
      ...agencyClaims,
      ...openingClaims,
      ...recoveryClaims,
      ...delegationClaims,
      ...refusalClaims,
      ...termClaims,
    ];
    push(
      "6",
      "Store",
      claims,
      firstProblem
        ? `a record failed: ${firstProblem}`
        : coverageGap !== null
          ? `activity-record coverage gap: no activity record for cycle ${coverageGap}`
          : badEdge
            ? `illegal provenance move in the trace: ${badEdge.from} → ${badEdge.to} (${badEdge.datumId})`
            : doubleEntry
              ? `datum ${doubleEntry[0]} entered \`prior\` more than once; prior is a one-way entry (§9)`
              : unseenEntry
                ? `datum ${unseenEntry.datumId} left \`${unseenEntry.from}\` at cycle ${unseenEntry.cycleMark} with no gate-admissible tag set in the trace (§13.6)`
              : noEntry
                ? `datum ${noEntry.datumId} appears at cycle ${noEntry.cycleMark} with no recorded entry before it (§9)`
              : unbuilt
                ? `datum ${unbuilt.w.datumId}, written at cycle ${unbuilt.cycle}, does not say what it was built from, or names data with no recorded entry or a record the log did not hold before (§9)`
              : unremembered
                ? `datum ${unremembered.id}, read at cycle ${unremembered.cycle}, shows no entry before that cycle (§9, v0.3.7)`
              : unrecorded
                ? `record #${unrecorded.seq}, read at cycle ${unrecorded.cycle}, was not in the log before that cycle (§9, v0.3.9)`
              : carriesContent && contentless
                ? `datum ${contentless.datumId} is named by record #${contentless.seq} with no \`entry\` carrying its content before it (§9, v0.4.0)`
              : carriesContent && bareRevision
                ? `the revision of ${bareRevision.datumId} at cycle ${bareRevision.cycleMark} is bare: it records neither what changed nor a digest (§9, v0.4.0)`
              : unreadable
                ? `${unreadable} (§9, v0.4.0)`
              : badRecovery
                ? `a recovery does not stand by the log: ${badRecovery} (§9, v0.4.0)`
              : badDelegation
                ? `a delegation does not stand by the log: ${badDelegation} (§9, Plone 2026-11-19)`
              : delegated.defect !== undefined
                ? `${delegated.defect} (§9, v0.4.1)`
              : twoKeys
                ? `the opening to ${twoKeys.reader} began while another key to ${twoKeys.may} was still valid, and does not name it as ended (§9, v0.4.0)`
              : undeclared
                ? `at cycle ${undeclared.cycle} something left ${undeclared.via === undefined ? "by no named channel" : `by "${undeclared.via}", a channel the host had not declared`} (§9, v0.4.0)`
              : conversions.defect !== undefined
                ? `${conversions.defect} (§4, v0.4.1)`
              : localModels.defect !== undefined
                ? `${localModels.defect} (§4, §9, v0.4.1)`
              : namedModels.defect !== undefined
                ? `${namedModels.defect} (§9, v0.4.1)`
              : ownActs.defect !== undefined
                ? `${ownActs.defect} (§4, §6.4, §6.6, v0.4.1)`
              : agency.defect !== undefined
                ? `${agency.defect} (INV-6, §6.4, v0.4.1)`
              : unheld
                ? `the expectation for ${unheld.entity} at cycle ${unheld.cycleMark} names as what it is data with no recorded entry, or data that did not scar when it mismatched against the region (§9)`
              : unheldInSilence
                ? `what was expected of ${unheldInSilence.entity} did not come at cycle ${unheldInSilence.cycleMark}, and the data named as that expectation show no entry, or no scar of it (§9)`
              : foreseenSilences.defect !== undefined
                ? `${foreseenSilences.defect} (§6.4, §6.6, v0.4.1)`
              : "scars carry the ResistEvent and every cycle left an activity record; provenance moves only along the §9 graph edges (prior and nascent each entered once); every datum that ran shows its entry; all records carry four fixed tags, ≥3 open tags incl domain, and a context anchor; the log is append-only with read-only records",
    );
  }

  // C7 — Failure signals (§11): resistance-source diversity, DERIVED from the
  // [event] log's source_id distribution — never from a caller's claim. Over the
  // most recent CONFORMANCE_DIVERSITY_WINDOW records: enough evidence + diverse
  // → pass; enough evidence + collapsed → fail (diversity loss established);
  // not enough evidence to establish diversity → partial (never pass).
  {
    const window = resisting(records, scars).slice(-CONFORMANCE_DIVERSITY_WINDOW);
    if (window.length < CONFORMANCE_DIVERSITY_WINDOW) {
      push(
        "7",
        "Failure signals",
        [claim("resistance-source diversity established from traces", "trace", "partial")],
        `insufficient evidence: ${window.length} recorded collision(s) < window ${CONFORMANCE_DIVERSITY_WINDOW}; diversity cannot be established from traces`,
      );
    } else {
      const distinct = new Set(window.map((r) => r.event.source_id)).size;
      const diverse = distinct >= CONFORMANCE_MIN_DISTINCT_SOURCES;
      push(
        "7",
        "Failure signals",
        [claim("resistance-source diversity established from traces", "trace", diverse ? "pass" : "fail")],
        diverse
          ? `resistance-source diversity established from traces: ${distinct} distinct sources over the last ${CONFORMANCE_DIVERSITY_WINDOW} records`
          : `diversity-loss established from traces: only ${distinct} distinct source(s) over the last ${CONFORMANCE_DIVERSITY_WINDOW} records (< ${CONFORMANCE_MIN_DISTINCT_SOURCES})`,
      );
    }
  }

  const summary: Record<ConformanceVerdict, number> = { pass: 0, partial: 0, fail: 0, unverifiable: 0 };
  for (const r of results) summary[r.verdict] += 1;
  const later = laterLaws(records);

  return {
    results,
    summary,
    law: {
      protocol: manifest?.protocol ?? null, schemaVersion: manifest?.schemaVersion ?? null, beforeContent: !carriesContent,
      ...(later.length > 0 ? { later } : {}),
    },
    guardianWindow: measureGuardianWindow(records),
  };
}
