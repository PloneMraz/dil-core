/**
 * ResistEvent — the atomic unit of the experience store (protocol §3, §9).
 *
 * The store's atomic unit is the registered mismatch (E2), NOT the document.
 * Information without collision is the root of echo-chamber drift, so what the
 * store accrues is collisions, not contents.
 *
 * Each [event] record additionally anchors the FULL field-state of its cycle
 * (DECIDE@IMPL tag G = full-field-state, see decisions.ts), so a third party can
 * re-appraise the event later under its original context (protocol §8.5, §9).
 */

import type { CONTEXT_ANCHOR_DEPTH } from "./decisions.js";
import type { TaggedDatum, Provenance, FixedTags, OpenTags } from "./tags.js";
import type { AgencyTag, LayerIndex } from "../invariants/types.js";
import type { ModelFileNamed } from "./held-model.js";
import { contentDigest, contentOf, diffContent, digestOf, type ContentChange } from "./content-diff.js";

/** The kind of mismatch a ResistEvent registers. */
export type MismatchKind = "value-mismatch" | "absence" | "unexpected-presence";

/** A registered mismatch between expectation and what the region returned. */
export interface ResistEvent {
  readonly source_id: string;
  readonly expected: unknown;
  readonly received: unknown;
  readonly mismatch_kind: MismatchKind;
  readonly t: number;
}

/**
 * The full field-state anchored with an event (DECIDE@IMPL tag G).
 *
 * The anchor carries the cycle's field parameters verbatim — `ModField.params`,
 * the whole of GLOB-MOD's representation, its `t` being the anchor's own cycle —
 * so the depth is genuinely "full field-state", not a lossy trace.
 */
export interface ContextAnchor {
  readonly depth: typeof CONTEXT_ANCHOR_DEPTH; // "full-field-state"
  readonly cycle: number;
  /** The complete field parameters in force at the event's cycle. */
  readonly fieldState: Readonly<Record<string, unknown>>;
}

/**
 * An [event] record: the ResistEvent, the `scar` datum it recorded, and the
 * context anchor. Once written to the [event] log it is read-only forever
 * (event-log.ts).
 *
 * The record INHERITS its tags from the `[data]` datum it traced: rather than
 * re-stating the fixed and open tags (which could drift), the record embeds the
 * whole scar datum, so the event carries exactly that datum's four fixed tags and
 * its ≥3 open tags (including `domain`, the reason audit-by-class works). An
 * [event] record therefore carries the same minimum of seven tags (4 fixed + ≥3
 * open) as any datum, plus the anchor. The path the datum travelled is NOT among
 * these tags — it is the stream of lean `layer-exit` lines in the log (§9).
 */
export interface EventRecord {
  readonly kind: "scar";
  readonly event: ResistEvent;
  /** The `[data]` datum that collided and held (provenance `scar`); its tags are the event's tags. */
  readonly scar: TaggedDatum;
  readonly anchor: ContextAnchor;
  /**
   * The `[data]` id of the datum that collided: the region's return the
   * expectation was compared against. Absent when the cycle datum stands for
   * the collision instead — an absence, where the region returned nothing.
   */
  readonly datumId?: string;
}

/** What a cycle found silent, and the place in the log of its record: the scar it left, or the line that says it was foreseen, or that nothing was expected of it, or that it is still waited for. */
export type SilentSeal =
  | { readonly entity: string; readonly scar: number; readonly foreseen?: undefined; readonly unforeseen?: undefined; readonly awaited?: undefined }
  | { readonly entity: string; readonly foreseen: number; readonly scar?: undefined; readonly unforeseen?: undefined; readonly awaited?: undefined }
  | { readonly entity: string; readonly unforeseen: number; readonly scar?: undefined; readonly foreseen?: undefined; readonly awaited?: undefined }
  | { readonly entity: string; readonly awaited: number; readonly scar?: undefined; readonly foreseen?: undefined; readonly unforeseen?: undefined };
/** The place of that record. */
export const silentAt = (s: SilentSeal): number => s.scar ?? s.foreseen ?? s.unforeseen ?? s.awaited!;

/**
 * One cycle's activity, for the log's AUDIT role (§9 "completeness of trace"):
 * what was emitted, what returned, in which flow mode. Trace, not experience —
 * it never becomes a scar; like all the store, it is the agent's history.
 */
export interface ActivityEvent {
  readonly cycle: number;
  readonly flow: string;
  /** The action the agent emitted this cycle (link 5). */
  readonly emitted: unknown;
  /** The entity ids observed this cycle. */
  readonly observed: readonly string[];
  /** Collisions recorded as scars this cycle. */
  readonly scars: number;
  /** When the cycle began (host clock, epoch-ms): the cycle datum's own timestamp. */
  readonly t: number;
  /**
   * The parts that were stopped while this cycle ran (v0.4.0 §6.5): sensing (no
   * signal of the region was taken in), the mind (no expectation was formed,
   * nothing commanded an emission) or the effector (what was emitted did not
   * reach the region). Absent when all ran, so every other seal is
   * byte-identical.
   */
  readonly stopped?: readonly ("sensing" | "mind" | "effector")[];
  /**
   * What the mind was told of this cycle and did not think on: a model is asked of a
   * declared number of silences a cycle, and more may collide, or come unforeseen
   * (`unforeseen`; a record written before 2026-12-23 does not name those). `of`: the
   * datum that collided, or `event:<seq>`, the scar of a silence. `why`: its
   * thoughts of the cycle were spent (`allowance`), or it had come but once, or nothing in it stood steep (`not-steep`), or it is a silence that only
   * goes on, and was thought on when it began (`thought-on-before`); or what failed
   * was a conclusion, and what was learned had foreseen what came
   * (`learned-already`). Absent:
   * none was passed over, or the mind does not say.
   */
  readonly passedOver?: readonly { readonly entity: string; readonly of?: string; readonly why: "allowance" | "not-steep" | "thought-on-before" | "learned-already"; readonly unforeseen?: true }[];
  /**
   * What had been left so before, and was thought on in this cycle: the thing, and
   * the datum thought on. Absent: nothing was.
   */
  readonly takenUp?: readonly { readonly entity: string; readonly of: string; readonly unforeseen?: true }[];
  /**
   * How steep each thing that came, was silent or was thought on in this cycle stood before the mind when it closed (loop/layers/t5.ts `Steep`), by
   * which the next thought goes to the steepest; what is not named stands as an earlier seal says. Absent: none changed, or the seal was written before this was kept.
   */
  readonly steep?: readonly { readonly entity: string; readonly of?: string; readonly slope: number; readonly odd: number; readonly now: number; readonly unseen: number; readonly looked: number; readonly against?: readonly string[] }[];
  /**
   * What T2 made of each change of this cycle (INV-6; v0.4.1 §6.3): the change as
   * the host reported it, or as the agent's own store answered, and whose it is.
   * `UNDECIDED` stands only while the line is not yet trusted. Absent: nothing was
   * reported to change, or the seal was written before this was kept. `datum`: the
   * change is an act the body reported it did, and this is the datum the report is
   * (§4, loop/acts.ts). What the mind did is read here, and nowhere else (§6.6).
   * `cast`: the place of the expectation that report answers, born with a command.
   */
  readonly changes?: readonly { readonly id: string; readonly value: unknown; readonly agency: AgencyTag; readonly datum?: string; readonly cast?: number }[];
  /** The effectors by which a command waited for the body's answer, and had none by the end of this cycle (§6.4). Absent: none did. */
  readonly unsaid?: readonly string[];
  /**
   * What this cycle found silent (§6.4): of what a return was expected, and the place of the
   * scar it left (`scar`); or, where silence was what was expected (`foreseen`) or nothing
   * was (`unforeseen`), or it is still waited for (`awaited`), of the line that says so, there being no scar. The mind is told of it in the next, and what it keeps of what happened is made again
   * from this (§6.6). Absent: nothing was, or the seal was written before this was kept.
   */
  readonly silent?: readonly SilentSeal[];
  /**
   * When the cycle closed, as its seal was written. With `t`, how long the cycle
   * took; with every other record's own time, where inside it the time went.
   * Absent on records written before it was kept.
   */
  readonly closedAt?: number;
  /**
   * The full tag set of every datum recalled from the store that ran this
   * cycle (§6.4 T3 query) — as it stands after running. TAGS ONLY, NO CONTENT.
   *
   * §9: the open layer exists so "the `[event]` log [is] auditable by data
   * class", and §13.6 asks a third party to confirm "host data entered only via
   * the tagging-gate" from the trace — neither is possible while a recalled
   * datum's tags live only in mutable `[data]`. The content stays out: an
   * activity record is trace, not experience, and §9 keeps the trail complete
   * "without letting uncontested information become experience".
   * Absent when nothing was recalled, so every other record is byte-identical.
   */
  readonly recalled?: readonly RecalledTags[];
  /**
   * The full tag set of every region return that entered `[data]` this cycle,
   * as it stands after running. What the region returns is data: it is what an
   * expectation is compared against, so without it a `scar` would name nothing
   * that collided. Tags only, never content, for the same reason as `recalled`.
   * Absent when nothing was admitted.
   */
  readonly admitted?: readonly RecalledTags[];
  /**
   * The full tag set of every datum the agent wrote this cycle — written anew
   * (entering at `nascent`) or revised (its provenance unchanged) — as it stands
   * once written (v0.3.3). Tags only, never content: what a revised datum holds
   * is in `[data]` (v0.3.6 §9). Each of these arrives at T1
   * the next cycle and runs every layer. Absent when nothing was written. Each
   * also says what it was built from (v0.3.4).
   */
  readonly written?: readonly WrittenTags[];
}

/** One recalled datum's tag set, as the activity record carries it. */
export interface RecalledTags {
  readonly datumId: string;
  readonly fixed: FixedTags;
  readonly open: OpenTags;
}

/**
 * A datum the agent wrote, as the activity record carries it (v0.3.4 §9): its
 * tag set, and the ids of the data it was built from — never their content, as
 * an Expectation carries `built_from` and a Directive its Appraisals (§6.1). An
 * empty list says it was built from nothing held in the store.
 */
export interface WrittenTags extends RecalledTags {
  readonly builtFrom: readonly string[];
}

/**
 * Activity records — the log's TRACE lines (§9: "an activity record is trace, not
 * experience"; none becomes a scar). Every movement of a datum is a
 * line, written as it occurs: it is only a log, dense but only a log. The kinds:
 *
 *   - `cycle-seal`  — the per-cycle record §9 mandates (emitted/observed/flow),
 *     embedding the cycle datum + its context anchor;
 *   - `layer-exit`  — a datum exited one layer (lean: what/where);
 *   - `provenance`  — a datum moved along a provenance edge (lean: from→to).
 *
 * `layer-exit`/`provenance` are lean (a `datumId` + the move) — they carry no
 * embedded datum and no full anchor; the datum with its tags lives on the
 * cycle-seal and scar records. `datumId` is the key a datum takes in `[data]`, so
 * a datum's whole path (and, later, its circuit count — §9) is read by gathering
 * its lines from `[event]`.
 */
export interface CycleSealActivity {
  readonly kind: "activity";
  readonly activityKind: "cycle-seal";
  readonly datumId: string;
  readonly activity: ActivityEvent;
  /** The cycle datum (provenance `running`, or `scar` if the cycle collided). */
  readonly datum: TaggedDatum;
  readonly anchor: ContextAnchor;
}

/**
 * An entry (v0.4.0, §9 "Tagging-gate"): a datum came into the store through the
 * gate, and this is the datum as it entered — its four fixed tags, its open
 * tags, and its content. "The content it entered with MUST be recoverable from
 * the record": here it is held in the record (ENTRY_CONTENT). One line for each
 * datum, written as it enters: host data admitted as `prior` (no cycle-mark
 * yet), a return from the region at `running`, a datum the agent wrote anew at
 * `nascent`. The loop's own per-cycle datum enters by its cycle seal, which
 * embeds it whole. The loop never works on what this line holds: what the datum
 * holds now is in `[data]`.
 */
export interface EntryActivity {
  readonly kind: "activity";
  readonly activityKind: "entry";
  readonly datumId: string;
  /** The cycle it entered in; null for host data admitted before any cycle. */
  readonly cycleMark: number | null;
  /** The datum as it entered. */
  readonly datum: TaggedDatum;
  /** The digest of its content as it entered (content-diff.ts). */
  readonly digest: string;
  readonly t: number;
}

/**
 * A revision (v0.3.3, §9 "Revision is not entry"): the agent rewrote the content
 * of a datum it already holds. The datum stays the same datum — no provenance
 * move, no entry. Since v0.4.0 the record says what was revised: each part of
 * the datum that changed, of its content or of its open tags — where it lies,
 * what it held before, what it holds after — and a digest of the content after.
 * From a datum's entry and its revisions, what it held at any cycle reads back
 * exactly. The loop never works on what the log holds: what the datum holds now
 * is in `[data]`. A record written before v0.4.0 is bare: it carries neither.
 */
export interface RevisionActivity {
  readonly kind: "activity";
  readonly activityKind: "revision";
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer whose work wrote the revision. */
  readonly issuingLayer: LayerIndex;
  readonly t: number;
  /** What changed, part by part (v0.4.0); absent on a record written before. */
  readonly changes?: readonly ContentChange[];
  /** The digest of the datum's content after the revision (v0.4.0). */
  readonly digest?: string;
  /**
   * Who altered it, when it was not the agent (v0.4.0 §9, "Rights over the
   * store": "an alteration of `[data]` by anyone other than the agent MUST be
   * recorded in the `[event]` log as a revision is, naming who altered it").
   */
  readonly by?: string;
}

/** What memory was looked for by: the tags every datum had to carry, and of which cycles. */
export interface Sought {
  readonly tags: Readonly<Record<string, string>>;
  readonly cycles?: { readonly from?: number; readonly to?: number };
}

/**
 * A read of `[data]` (v0.3.7, §9 "Reading memory"): T5's rule read these data
 * directly, through the cycle's read-only view — no query, no pass through the
 * layers. One line for each purpose, each cycle: which data, in which cycle, by
 * which layer, for what. Like an emission's, the line is the cycle datum's. It
 * carries no content: what was read is in `[data]`.
 */
export interface ReadActivity {
  readonly kind: "activity";
  readonly activityKind: "read";
  /** The cycle datum the read belongs to. */
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer whose work read (T5). */
  readonly issuingLayer: LayerIndex;
  /** What the data were read for, as the reader names it. */
  readonly purpose: string;
  /** The data read, by id, in the order first read. */
  readonly read: readonly string[];
  /** What data were looked for by, where they were not read by their ids (Plone, 2026-12-23). Absent on a line written before, or where none were. */
  readonly sought?: readonly Sought[];
  readonly t: number;
}

/**
 * A read of `[event]` (v0.3.9, §9 "Reading the record"): T5's rule read these
 * records of the agent's history, through the cycle's read-only view of the log.
 * One line for each purpose, each cycle: which records, by their place in the
 * chain (`seq`), in which cycle, by which layer, for what. Like a `read` line,
 * it is the cycle datum's and carries no content: what was read is in the log.
 */
export interface ReadRecordActivity {
  readonly kind: "activity";
  readonly activityKind: "read-record";
  /** The cycle datum the read belongs to. */
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer whose work read (T5). */
  readonly issuingLayer: LayerIndex;
  /** What the records were read for, as the reader names it. */
  readonly purpose: string;
  /** The records read, by their place in the chain, in the order first read. */
  readonly records: readonly number[];
  readonly t: number;
}

export interface LayerExitActivity {
  readonly kind: "activity";
  readonly activityKind: "layer-exit";
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer the datum just exited (T1–T8). */
  readonly layer: LayerIndex;
  readonly t: number;
}

export interface ProvenanceActivity {
  readonly kind: "activity";
  readonly activityKind: "provenance";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly from: Provenance;
  readonly to: Provenance;
  readonly t: number;
}

/**
 * An emission — link 5 as a lateral capability (§6.4). A datum's committed action
 * pushed to the region, naming the layer that issued it. Trace, not experience;
 * register is always `↔` (never `=`, INV-2). Its correctness is judged only by
 * the next cycle's return, never by the emitting layer (no arbiter).
 */
export interface EmissionActivity {
  readonly kind: "activity";
  readonly activityKind: "emission";
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer that issued this emission (§6.4, §9). */
  readonly issuingLayer: LayerIndex;
  /** The committed action pushed to the region. */
  readonly action: unknown;
  /** Always `↔` — a live, revisable correlation; never `=` (INV-2). */
  readonly register: "↔";
  readonly t: number;
  /**
   * Present, and true, when the emission did not reach the region: the effector
   * was stopped (v0.4.0 §6.5). It "MUST be recorded as withheld and MUST NOT
   * cast an expectation of a return". Absent on an emission that went out.
   */
  readonly withheld?: true;
  /**
   * The outward channel the emission left by, or was for when withheld — one
   * the host declared (v0.4.0 §9, "What leaves the store"). Absent on an
   * emission to the agent's own store, which leaves nothing.
   */
  readonly via?: string;
}

/**
 * An exchange with a model (v0.4.0 §9, "What leaves the store"): what the mind
 * sent a model it thinks with, and what came back, exactly as it was. So that when
 * something went wrong it can be told whether the model was told the wrong thing
 * or the model made the wrong thing of it (Plone, 2026-11-11). Recorded for a
 * model inside the host as for one outside it. A log of v0.4.0 may show one
 * outside, with the outward channel it went by (`via`); from v0.4.1 on none may
 * be (§9), and the checker fails a log that shows it.
 * Like an emission's, the line is the cycle datum's.
 */
export interface ExchangeActivity {
  readonly kind: "activity";
  readonly activityKind: "exchange";
  /** The cycle datum the exchange belongs to. */
  readonly datumId: string;
  readonly cycleMark: number;
  /** The layer whose work asked (T5, where the mind sits). */
  readonly issuingLayer: LayerIndex;
  /** The model's address. */
  readonly to: string;
  /** Its name there, when it has one. */
  readonly model?: string;
  /** The outward channel it went by; absent for a model inside the host. */
  readonly via?: string;
  /** What was sent, exactly as it was sent. */
  readonly sent: unknown;
  /** What came back, exactly as it came — an answer, or why there was none. */
  readonly returned: unknown;
  readonly t: number;
}

/**
 * Crystallization — the ONE-TIME event where T2 first draws the self/environment
 * distinction (§7: "the self crystallizes at that T2 [of cycle-0]"). It records
 * the *act* of distinguishing self from environment — a trace a third party reads
 * (E4) — NOT the self and NOT its persistence: recording a stable/continuing self
 * would be the internal continuity claim §7 forbids. A fresh (non-recovered)
 * self-line crystallizes exactly once; recovery resumes a line, it does not
 * re-crystallize.
 */
export interface CrystallizationActivity {
  readonly kind: "activity";
  readonly activityKind: "crystallization";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly t: number;
}

/**
 * An expectation reading — the observable consequence of accumulation (INV-5,
 * §6.3 T5). Each cycle, per observed entity, T5's prediction strength: `confidence`
 * (∈ [0,1]) driven by `recurrence` (observations accrued for that entity), and
 * `delta` — the magnitude of the prediction error at this probe (the signed
 * PredErr T5 emits; sign is always `+` on this line, as absence/negative is T7's).
 * Trace, not experience. Recording it makes INV-5 measurable from the log, not
 * merely self-declared: over an entity's readings, an accruing self shows
 * confidence and recurrence CLIMB together and confidence saturate; a reloading
 * impostor, having no memory to increment, cannot make either climb. `delta`
 * additionally gives a third party the per-probe prediction error for EVERY probe —
 * including the non-colliding ones that leave no scar — so prediction accuracy
 * over time is measurable, not just confidence. `datumId` is the cycle datum
 * (cycle-N); `entity` is the subject whose expectation this reads; `source` is
 * that same subject as a RESISTANCE-SOURCE identity — the EXPLICIT join key to a
 * scar's `source_id` (for a value-mismatch, `source === entity === scar.source_id`),
 * so a third party can correlate the learning signal here with the collisions a
 * source produced, without assuming an internal convention.
 */
export interface ExpectationActivity {
  readonly kind: "activity";
  readonly activityKind: "expectation";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly entity: string;
  /** The resistance-source identity — the join key to a scar's `source_id`. */
  readonly source: string;
  readonly confidence: number;
  readonly recurrence: number;
  /** Magnitude of the prediction error at this probe (PredErr.delta, §6.3 T5). */
  readonly delta: number;
  readonly t: number;
  /** The held data the expectation was, by id (v0.3.5 §9); absent when none. */
  readonly heldBy?: readonly string[];
  /** The place in the log of the cast this return was compared with, where it met one that stood waiting (v0.4.0 §6.4). */
  readonly cast?: number;
  /** Nothing the agent had learned said what would come (v0.4.1 §6.6): nothing was expected, and `delta` 0 says no more than that nothing failed. */
  readonly unforeseen?: true;
  /** Nothing came, and there is no return this line is of (v0.4.1 §6.4): silence was what was expected, and held; or, with `unforeseen`, nothing was. `delta` is 0. */
  readonly silence?: true;
  /** Only beside `silence`: it was expected to come, by the data named in `heldBy`, and what they were read from still stands, so it is waited for: neither met nor failed yet. */
  readonly awaited?: true;
  /**
   * Only beside `unforeseen`: the guesses, by id, that had said what would come, where
   * the mind reasoned by its model and came to no conclusion to expect by (v0.4.1
   * §6.6). The model in place then does not do what it is for, and this is the record.
   */
  readonly unconcluded?: readonly string[];
}

/**
 * A resistance reading for an ABSENCE (§8, T7) — the source-keyed record that the
 * expectation line (T5, value-mismatch only) does not cover. A live region that
 * keeps withholding an expected return is resisting by absence; recording it here,
 * per source, lets a third party measure that resistance too. `source` is the
 * scar-side identity (`region`, matching the absence scar's `source_id` — the
 * EXPLICIT join key); `entity` is the specific subject that fell silent; together
 * with `recurrence`+`delta` this feeds the absorption measure (§8.3) for absences,
 * so it is not the case that only value-mismatch resistance is trace-measurable.
 */
export interface ResistanceReadingActivity {
  readonly kind: "activity";
  readonly activityKind: "resistance-reading";
  readonly datumId: string;
  readonly cycleMark: number;
  /** The resistance-source identity — the join key to a scar's `source_id`. */
  readonly source: string;
  /** The specific entity whose absence this reads (the subject of the resistance). */
  readonly entity: string;
  readonly mismatchKind: MismatchKind;
  readonly recurrence: number;
  readonly delta: number;
  readonly signed: "+" | "-";
  readonly t: number;
  /** The channel the entity had returned on (v0.4.0); absent when it named none, and on records written before. */
  readonly channel?: string;
  /** The place in the log of the cast whose wait passed with no return (v0.4.0 §6.4); absent on an absence of what had been seen. */
  readonly cast?: number;
  /** The held data the failed expectation was, by id (v0.3.5 §9); absent when none, and on records written before it was said. */
  readonly heldBy?: readonly string[];
}

/**
 * An expectation cast to wait for its return (v0.4.0 §6.4, "Action and
 * expectation are born together"; Plone, 2026-11-15). The mind that commands an
 * action forms, in the same act, an expectation of what it will bring back; and
 * what the host took in gives rise to expectations of what follows from it.
 * Either way the expectation stands until its return comes or its wait has
 * passed, and no return within the wait is a mismatch by absence — unless
 * silence is what was predicted.
 *
 * `of`: what it is about — an entity, which need not be the one that gave rise
 * to it, or a way a return comes by (`way:outside`, `way:keeper`) for the least
 * expectation an action carries: that something returns. `predicted`: the
 * content expected, or `any` (something), or `none` (silence). `emission`: the
 * place in the log of the action it was born with. `builtFrom`: the data it was
 * built from, by id. `wait`: how long it stands, in cycles of the loop running
 * or in time the loop ran. `source`: who owes the return, where that is known —
 * the join key to the scar of its absence. `revises`: the place of the cast it
 * takes the place of, since one expectation stands for an entity at a time.
 */
export interface CastActivity {
  readonly kind: "activity";
  readonly activityKind: "cast";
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

/**
 * What the substrate did of itself (v0.4.0 §6.5): the host was acted upon and
 * reacted, as a body does, the mind commanding nothing. It is no emission and
 * carries no expectation; it is the agent's own all the same, and "what leaves
 * by it MUST leave by a channel the host declared and MUST be recorded".
 * `faculty`: the reaction the host declared, by its name. `action`: what the
 * substrate did, as the host reports it. `via`: the outward channel the host
 * declared for that faculty; absent where it leaves by none — or where the
 * host declared no such faculty, which the record then shows.
 */
export interface ReactionActivity {
  readonly kind: "activity";
  readonly activityKind: "reaction";
  readonly datumId: string;
  readonly cycleMark: number;
  readonly faculty: string;
  readonly action: unknown;
  readonly via?: string;
  /** True where the host had declared the faculty; absent where it had not. */
  readonly declared?: true;
  readonly t: number;
}

/**
 * What a sense organ took in (v0.4.1 §4): the first form in which the host held
 * it. It is not what happened — noise, a fault or the organ's own limits may
 * have made it wrong — and it is told apart from what was made of it, so that a
 * third party can set the one beside the other. The datum it names entered just
 * before, its content in that `entry`. A recording not kept has no such record:
 * its first conversion says what it was (`UnkeptRecording`).
 */
export interface RecordingActivity {
  readonly kind: "activity";
  readonly activityKind: "recording";
  /** The recording, a datum of its own. */
  readonly datumId: string;
  readonly cycleMark: number;
  /** The organ that took it in, as the host names it. */
  readonly organ: string;
  /** When the organ took it in, by the host's clock; `t` is when it was recorded. */
  readonly takenAt: number;
  /** sha256 of the recording's payload (`payloadDigest`). */
  readonly digest: string;
  readonly t: number;
}

/** A recording the host did not keep: its organ, its time, its digest, and that it was not kept (v0.4.1 §4). */
export interface UnkeptRecording {
  readonly organ: string;
  readonly takenAt: number;
  /** sha256 (hex) of the recording as the host held it. */
  readonly digest: string;
  readonly kept: false;
}

/**
 * What a converter made (v0.4.1 §4): of a recording, or of an earlier
 * conversion. A transcript is one: what a model made of a recording, not what
 * was said. A later and better one is another conversion; this one stays, since
 * it is what the mind read.
 */
export interface ConversionActivity {
  readonly kind: "activity";
  readonly activityKind: "conversion";
  /** What was made, a datum of its own. */
  readonly datumId: string;
  readonly cycleMark: number;
  /** What it was made from: a recording or an earlier conversion, by its datum; or a recording that was not kept. */
  readonly from: string | UnkeptRecording;
  /** The converter, by the name the host declared. */
  readonly converter: string;
  /** True where the host had declared the converter; absent where it had not. */
  readonly declared?: true;
  readonly t: number;
}

export type ActivityRecord =
  | RecordingActivity
  | ConversionActivity
  | ReactionActivity
  | CastActivity
  | CycleSealActivity
  | LayerExitActivity
  | ProvenanceActivity
  | EmissionActivity
  | CrystallizationActivity
  | ExpectationActivity
  | ResistanceReadingActivity
  | RevisionActivity
  | EntryActivity
  | ExchangeActivity
  | ReadActivity
  | ReadRecordActivity;

/**
 * The manifest — the log's CONSTITUTION (§9, §8.5). A one-time genesis record,
 * the first line of a fresh `[event]` log, declaring the DECIDE@IMPL configuration
 * the run operates under: the numeric thresholds, the appraisal anchor and its
 * transducer identity, the Mode-B source and reflection mechanism, the store /
 * context-anchor / forward-building choices. It is neither a scar (experience) nor
 * a datum-activity (it belongs to no cycle or datum) — it is log-level metadata,
 * so it carries no datumId, cycleMark, or provenance. Recording it makes the log
 * self-describing about the LAW it ran under, not only its tag schema (the per-line
 * schemaVersion): a third party reading only `[event]` can now re-appraise the
 * trace under the very constants that governed it, and — being hash-chained like
 * every line — the constitution is tamper-evident and inseparable from its run.
 */
export interface ManifestRecord {
  readonly kind: "manifest";
  readonly protocol: string;
  readonly schemaVersion: number;
  /** The declared DECIDE@IMPL constitution (runtime/manifest.ts collects it). */
  readonly decisions: Readonly<Record<string, unknown>>;
  readonly t: number;
  /**
   * The outward channels the host declared at this start (v0.4.0 §4, §9): every
   * way by which content can leave it. Absent on a log written before.
   */
  readonly outward?: readonly OutwardDeclared[];
  /** The channels that return, as the host declared them at this start (v0.4.0 §6.5). */
  readonly channels?: readonly ChannelDeclared[];
  /** Who stands as guardian at this start; absent when no one does (v0.4.0 §9). */
  readonly guardian?: GuardianDeclared;
  /** What the substrate does of itself, as the host declares it at this start (v0.4.0 §6.5); absent where it declares none, and on a log written before. */
  readonly reactions?: readonly ReactionDeclared[];
  /** The converters the host declares at this start (v0.4.1 §4); absent where it declares none, and on a log written before. */
  readonly converters?: readonly ConverterDeclared[];
  /** The effectors the host declares at this start, and what each can do (v0.4.1 §4); absent where it says of none, and on a log written before. */
  readonly effectors?: readonly EffectorDeclared[];
  /** The bridges of thought's at this start (v0.4.1 §6.6); absent where it has none, and on a log written before. */
  readonly bridges?: readonly BridgeDeclared[];
  /** The models the mind thinks with at this start (v0.4.1 §9); empty where none stands there, absent on a log written before. */
  readonly models?: readonly ModelDeclared[];
  /**
   * The public half of the agent's identity key (v0.4.0 §9): "at cycle-0 the
   * host makes an identity key … whose public half that record carries, so that
   * no two agents have the same first record". Absent on a fixture with no keys.
   */
  readonly identity?: string;
}

/** A returning channel as the host declared it: its name, and whether it returns of itself. */
export interface ChannelDeclared {
  readonly id: string;
  readonly returnsOfItself: boolean;
  /**
   * True on the keeper's door (v0.4.0 §4): the host's way in that is not one of
   * its senses, at which those of the region who hold a position reach the
   * agent, and by which the keeper tells the loop what it did. It does not stop
   * with the senses. Absent on a sense.
   */
  readonly door?: true;
}

/**
 * What the substrate does of itself, as the host declared it (v0.4.0 §6.5): the
 * faculty's name, what acts on the host to bring it about, and the outward
 * channel it leaves by, where it leaves the host at all.
 */
export interface ReactionDeclared {
  readonly id: string;
  readonly to: string;
  readonly via?: string;
}

/**
 * A converter as the host declared it (v0.4.1 §4): its name, the form it takes
 * and the form it gives, and its model by name and by what fixes it.
 */
export interface ConverterDeclared {
  readonly id: string;
  readonly takes: string;
  readonly gives: string;
  readonly model: { readonly name: string; readonly weights?: string; readonly version?: string };
}

/** An effector as the host declared it (v0.4.1 §4): its name, and what can be done with it, where that can be listed. */
export interface EffectorDeclared {
  readonly id: string;
  readonly does?: readonly unknown[];
  readonly within?: { readonly cycles?: number; readonly ms?: number };
}

/**
 * A model the mind thinks with (v0.4.1 §9, "Replacing the model"): the place it
 * stands in, its name, and the digest of the files it was loaded from, each with
 * its own digest and length, so that a reader can compute the whole again
 * (held-model.ts). Without a digest nothing fixes it: a fixture with no store.
 */
export interface ModelDeclared {
  readonly place: "thought";
  readonly name: string;
  readonly digest?: string;
  readonly files?: readonly ModelFileNamed[];
}

/**
 * A bridge of thought's (v0.4.1 §6.6): the channel it stands at, and the digest of the files it was
 * loaded from, as a model's (`ModelDeclared`). What the mind learned of what a channel brought was
 * learned of what this one made of it: where two starts name different ones, what lies between them
 * was learned by another. Without a digest nothing fixes it: a fixture with no store.
 */
export interface BridgeDeclared {
  readonly channel: string;
  readonly digest?: string;
  readonly files?: readonly ModelFileNamed[];
}

/** An outward channel as the host declared it: its name, what it leads to, and where. */
export interface OutwardDeclared {
  readonly id: string;
  readonly kind: string;
  readonly to: string;
}

/**
 * A commit (v0.4.0 §9): "every commit MUST leave a record in the `[event]` log
 * carrying the content address of its restore point". Log-level, like the
 * manifest: it belongs to no datum. `place` is how many records the log held
 * when the restore point was taken — the place in the chain up to which the
 * log, with the restore point, holds the entire system.
 */
export interface CommitRecord {
  readonly kind: "commit";
  /** The content address of the restore point (its marker in the commit store). */
  readonly restorePoint: string;
  readonly place: number;
  /** The cycle boundary it was taken at. */
  readonly cycle: number;
  readonly t: number;
}

/**
 * A recovery (v0.4.0 §9): the system was returned to a restore point. From this
 * record on, `[data]` is what it was at that restore point's `place`: the
 * records between there and here are the abandoned stretch — still in the log,
 * read by the agent, altered by nothing. Who ordered it, under which key and on
 * what grounds, join this record when recovery by order is built.
 */
export interface RecoveryRecord {
  readonly kind: "recovery";
  /** The restore point returned to. */
  readonly restorePoint: string;
  /** The place in the chain that restore point was taken at. */
  readonly place: number;
  /** The cycle the loop resumes at. */
  readonly cycle: number;
  readonly t: number;
  /**
   * The order it was carried out under, whole (v0.4.0 §9): who ordered it, on
   * what grounds — the reason, and the records of the log it rests on — and the
   * signatures it was given under, so that the judgment can itself be judged
   * from the log alone. Absent on a fixture with no keys.
   */
  readonly order?: SignedOrderRecorded;
  /** The holders whose signature on the order held, when it was weighed. */
  readonly signers?: readonly string[];
  /**
   * The public half of the identity key the agent signs with from this record
   * on, when the recovery was into another host: "the secret half of the
   * identity key is lost with its host".
   */
  readonly identity?: string;
}

/** An order of recovery as the log keeps it (runtime/recovery.ts writes and signs it). */
export interface SignedOrderRecorded {
  readonly order: {
    readonly agent: string;
    readonly restorePoint: string;
    readonly into: "place" | "host";
    readonly reason: string;
    readonly rests: readonly number[];
    readonly urgent?: true;
    readonly t: number;
  };
  readonly signatures: readonly { readonly holder: string; readonly signature: string }[];
}

/**
 * How many keys must open the backup together, as the agent declared it (v0.4.0
 * §9: "By default one key opens the backup; the agent MAY instead require that
 * several open it together, and MUST declare which").
 */
export interface TogetherRecord {
  readonly kind: "together";
  readonly count: number;
  /** The cycle in which the agent declared it. */
  readonly cycle: number;
  readonly t: number;
}

/**
 * A recovery announced (v0.4.0 §9, "Notice and hold"): "the order enters the
 * loop as a signal, naming the restore point, the reason, and the records of
 * the log it rests on". The order whole, its digest, and the holders whose
 * signature held when it entered: "the order is judged by the rights the log
 * showed when it entered".
 */
export interface NoticeRecord {
  readonly kind: "notice";
  readonly digest: string;
  readonly order: SignedOrderRecorded;
  readonly signers: readonly string[];
  readonly t: number;
}

/**
 * A recovery held by the agent (v0.4.0 §9): "It cannot refuse the recovery; it
 * MAY hold it, once for each order and for no longer than a declared term."
 * From this record until the order is carried out or withdrawn, the store is
 * sealed.
 */
export interface HoldRecord {
  readonly kind: "hold";
  /** The order held, by its digest. */
  readonly digest: string;
  /** When the hold ends. */
  readonly until: number;
  readonly cycle: number;
  readonly t: number;
}

/**
 * A closed segment archived (DECIDE@IMPL tag F, ARCHIVE): its lines, unchanged,
 * now kept in blocks compressed and sealed, and the segment removed. Which
 * places of the chain, from which segment into which archive, and the digest of
 * the lines, so that the archive can be held to them.
 */
export interface ArchiveRecord {
  readonly kind: "archive";
  readonly segment: string;
  readonly archive: string;
  readonly from: number;
  readonly to: number;
  readonly digest: string;
  readonly t: number;
}

/** An announced order withdrawn before it was carried out, by a holder whose signature held. */
export interface WithdrawalRecord {
  readonly kind: "withdrawal";
  readonly digest: string;
  readonly by: readonly string[];
  readonly t: number;
}

/**
 * A part stopped or started (v0.4.0 §6.5): sensing, the mind or the effector.
 * The loop runs on through it; the record says from when a stretch of the log
 * is to be read as one in which the agent did not sense, did not think, or
 * could not act.
 */
export interface PartRecord {
  readonly kind: "part";
  readonly part: "sensing" | "mind" | "effector";
  /** True: it runs from here. False: it is stopped from here. */
  readonly running: boolean;
  /** The cycle about to run when it changed. */
  readonly cycle: number;
  readonly t: number;
}

/**
 * An opening (v0.4.0 §9, "The store is closed; it is opened by consent"): the
 * right — "a record in the `[event]` log naming the reader and the term". By
 * which of the three ways it came, what it allows (to read the whole store, or
 * to alter `[data]`: granted apart), and from when to when. It carries the
 * digest of the read key issued with it, never the key. `ends` names the key it
 * ended, when one was still valid: at most one is, at any time.
 */
export interface OpeningRecord {
  readonly kind: "opening";
  readonly may: "read" | "alter";
  readonly reader: string;
  readonly way: "consent" | "delegation" | "guardianship";
  /** By guardianship or delegation: the method by which the asker's identity was checked against its anchor at this ask. */
  readonly identity?: string;
  readonly from: number;
  readonly until: number;
  /** The digest of the read key issued for this opening. */
  readonly key: string;
  /** The digest of the key this opening ended, when it ended one. */
  readonly ends?: string;
  readonly t: number;
}

/**
 * A delegation (v0.4.0 §9): "While it can decide, the agent names who may open
 * the store and under what conditions. The delegation MUST be recorded in the
 * `[event]` log." Who, by the public half of their identity; what they may do;
 * until when, if it ends. `withdrawn` on a later record takes it back. It is a
 * naming: it gives no right and holds no key until the one named confirms it
 * (`delegate-answer`; Plone, 2026-11-19). `ends` on the record that takes it
 * back: the digests of the keys issued under it whose term had not passed, which
 * open nothing from here on (v0.4.1 §9; Plone, 2026-12-22).
 */
export interface DelegationRecord {
  readonly kind: "delegation";
  readonly name: string;
  readonly publicKey: string;
  /** The public half of the key by which the delegate opens the backup, when it may recover. */
  readonly boxPublicKey?: string;
  readonly may: readonly string[];
  readonly until?: number;
  readonly withdrawn?: true;
  readonly ends?: readonly string[];
  /** The cycle in which the agent made it. */
  readonly cycle: number;
  readonly t: number;
}

/**
 * A delegate's answer to its naming (Plone, 2026-11-19): the position is the
 * agent's choice, and it holds only when the one named confirms it and is
 * authenticated. It confirms what the agent gave, and nothing wider; it may
 * decline, and it may later give the position up. `naming` is the place in the
 * log of the delegation it answers. A confirmation, and a giving up, carry who
 * it is, anchored — the method, and the digest of its evidence, never the
 * evidence — and `checked` names how what it showed was checked against that.
 * A giving up ends the delegation, and a confirmation ends the one that held
 * before it: `ends`, the digests of the keys issued under the one that ended whose
 * term had not passed (v0.4.1 §9; Plone, 2026-12-22). The host's word, not signed.
 */
export interface DelegateAnswerRecord {
  readonly kind: "delegate-answer";
  readonly name: string;
  readonly naming: number;
  readonly answer: "confirm" | "decline" | "resign";
  /** Who it is, anchored: on a confirmation. */
  readonly identity?: { readonly method: string; readonly digest: string };
  /** How what it showed was checked against its anchor: on a confirmation and a giving up. */
  readonly checked?: string;
  readonly ends?: readonly string[];
  /** Its signature over the answer, under the key the naming names (rights.ts, `delegateAnswerText`). */
  readonly signature: string;
  /** When it signed the answer. */
  readonly signed: number;
  readonly t: number;
}

/**
 * The guardian's objection to a delegation (Plone, 2026-11-19): it provides
 * what the agent runs on, and it may say that it objects to whom the agent
 * named, under its own signature, once for each naming. It is its word, and it
 * changes no right: the choice stays the agent's.
 */
export interface ObjectionRecord {
  readonly kind: "objection";
  readonly by: string;
  /** The public half of the guardian's identity, the signature's key. */
  readonly publicKey: string;
  readonly delegate: string;
  readonly naming: number;
  /** What it said, as it said it: word from outside, signed. */
  readonly word?: string;
  readonly signature: string;
  readonly signed: number;
  readonly t: number;
}

/** Who stands as guardian, as the host declared it: a name, and the public half of an identity. */
export interface GuardianDeclared {
  readonly name: string;
  readonly publicKey: string;
  /** The public half of the key by which the guardian opens the backup; absent when it holds none. */
  readonly boxPublicKey?: string;
  /** What the guardian provides the agent runs on: the grounds of the position (absent in logs before 2026-11-13). */
  readonly grounds?: readonly string[];
  /** Who the guardian is, anchored: the method, and the digest of the evidence — never the evidence. */
  readonly identity?: { readonly method: string; readonly digest: string };
  /** The guardian's own signature over the rest: it took up the position. */
  readonly accepted?: { readonly t: number; readonly signature: string };
}

/**
 * A gap (v0.4.0 §9, "The gap"): the daemon started on a log that already held
 * records. Between the last record before the stop and this start the loop did
 * not run. "The guardian could read the store from the disk with its copy of
 * the key, as is its privilege …, and so could whoever else held both the disk
 * and that copy …; either way, no record was made." The record cannot say
 * whether anyone did; it says when the agent could not have known.
 */
export interface GapRecord {
  readonly kind: "gap";
  /** The time of the last record before the stop. */
  readonly lastAt: number;
  /** The time of this start. */
  readonly startedAt: number;
  /** The outward channels the host declares at this start: they hold from here. */
  readonly outward?: readonly OutwardDeclared[];
  /** The channels that return, as the host declares them at this start. */
  readonly channels?: readonly ChannelDeclared[];
  /** Who stands as guardian from this start; absent when no one does. */
  readonly guardian?: GuardianDeclared;
  /** What the substrate does of itself, as the host declares it at this start (v0.4.0 §6.5); absent where it declares none, and on a log written before. */
  readonly reactions?: readonly ReactionDeclared[];
  /** The converters the host declares at this start (v0.4.1 §4); absent where it declares none, and on a log written before. */
  readonly converters?: readonly ConverterDeclared[];
  /** The effectors the host declares at this start, and what each can do (v0.4.1 §4); absent where it says of none, and on a log written before. */
  readonly effectors?: readonly EffectorDeclared[];
  /** The bridges of thought's at this start (v0.4.1 §6.6); absent where it has none, and on a log written before. */
  readonly bridges?: readonly BridgeDeclared[];
  /** The models the mind thinks with at this start (v0.4.1 §9); empty where none stands there, absent on a log written before. */
  readonly models?: readonly ModelDeclared[];
  /**
   * The declared values this start runs under, where a deployment may set them
   * otherwise than the decisions files (Plone, 2026-11-19): they hold from here.
   * Absent on a log written before.
   */
  readonly inEffect?: Readonly<Record<string, number | string>>;
}

/**
 * The law changed (v0.4.1 §13): a log begun under an earlier version of the
 * protocol is continued under a later one. Every record after this one is
 * judged by the version it names; every record before it, by the version in
 * force then. Written by the start that finds the change, with the choices the
 * run operates under from here, as the manifest carries those of the beginning.
 */
export interface LawRecord {
  readonly kind: "law";
  /** The version in force until here. */
  readonly from: string;
  /** The version in force from here on. */
  readonly protocol: string;
  readonly schemaVersion: number;
  readonly decisions: Readonly<Record<string, unknown>>;
  readonly t: number;
}

/**
 * What the [event] log holds: scars (experience), activity records (trace), a
 * one-time manifest (the constitution the run operates under), and the records
 * of commits, recoveries and gaps.
 */
/**
 * The agent refuses its guardian (v0.4.0 §9; Plone, 2026-11-13). Recorded when
 * it says so; it takes effect at `effective`, a declared term later
 * (REFUSAL_TERM_MS), when the four privileges of the position are withdrawn
 * together — the store's opening by guardianship, the copy of its key, a key to
 * the backup, the signing of an order of recovery. The guardian is told.
 */
export interface RefusalRecord {
  readonly kind: "refusal";
  readonly name: string;
  readonly publicKey: string;
  /** The digest that anchors the guardian's identity: the refusal is of the person, under whatever key. */
  readonly identity?: string;
  readonly effective: number;
  readonly cycle: number;
  readonly t: number;
}

/**
 * The refusal took effect: the guardian's privileges withdrawn, the rights it
 * held ended (`ends`, by the digests of their keys), its copy of the store's key
 * taken away and the store's data key moved to a new `epoch`, so that what it
 * held opens nothing written from here on.
 */
export interface RefusedRecord {
  readonly kind: "refused";
  readonly name: string;
  readonly publicKey: string;
  readonly identity?: string;
  /** The place in the chain of the refusal that took effect. */
  readonly refusal: number;
  readonly epoch?: number;
  readonly ends: readonly string[];
  readonly t: number;
}

/**
 * Another person took the guardian's position up over a log that already holds
 * a past (v0.4.0 §9; proposed by Plone's personal AI, approved by Plone, 2026-11-15). It is taken by default, and from this
 * record on; what the log held before this record is not opened to it until a
 * declared `term` of the loop running has passed and the agent has not refused
 * it (`settled`). The store's data key moves to a new `epoch` here, and the copy
 * kept for the newcomer holds the keys from that epoch on. `agentKey`: the
 * public half of the agent's identity key, so that the parts of the backup
 * written for the newcomer, which begin at this record, can be held to it.
 */
export interface TakingUpRecord {
  readonly kind: "taking-up";
  readonly name: string;
  readonly publicKey: string;
  readonly identity?: string;
  readonly epoch?: number;
  readonly term: number;
  readonly agentKey?: string;
  readonly t: number;
}

/**
 * The newcomer's term passed (proposed by Plone's personal AI, approved by Plone, 2026-11-15): the agent met the word of its
 * taking up at `met`, the loop ran `ran` ms since, and it was not refused. The
 * position's privileges are its whole, the past included.
 */
export interface SettledRecord {
  readonly kind: "settled";
  readonly name: string;
  readonly publicKey: string;
  readonly identity?: string;
  /** The place in the chain of its taking up. */
  readonly takingUp: number;
  readonly met: number;
  readonly ran: number;
  readonly t: number;
}

/**
 * The agent withdrew a refusal of its guardian before it took effect (Plone,
 * 2026-11-13): no privilege had left the guardian, and none does. The guardian
 * is told.
 */
export interface RefusalWithdrawnRecord {
  readonly kind: "refusal-withdrawn";
  readonly name: string;
  /** The place in the chain of the refusal withdrawn. */
  readonly refusal: number;
  readonly cycle: number;
  readonly t: number;
}

/**
 * The agent took back a guardian it had refused (Plone, 2026-11-13): by an act
 * of its own, the guardian having taken the position up again under a signature
 * made after its refusal took effect. The privileges are its again, the copy of
 * the store's key among them — of every epoch, the time it was refused included.
 */
export interface ReacceptanceRecord {
  readonly kind: "reacceptance";
  readonly name: string;
  readonly publicKey: string;
  readonly identity?: string;
  /** The place in the chain of the refusal's effect (`refused`) this takes back. */
  readonly refused: number;
  /** When the guardian signed its new acceptance. */
  readonly accepted: number;
  readonly cycle: number;
  readonly t: number;
}

/** Who took a step of a replacement (v0.4.1 §9): the agent, by its emission to its own keeper; or the guardian, under its own signature. One of the two. */
export interface ModelStepBy {
  /** The cycle of the agent's emission, and the data it was built from: ids of `[data]`, or records of the log as `event:<seq>`. */
  readonly agent?: { readonly cycle: number; readonly builtFrom: readonly string[] };
  /** The guardian: its name and key, the digest its identity is anchored by and the method it was checked with, the agent it signed of, and its signature over the step. */
  readonly guardian?: {
    readonly name: string;
    readonly publicKey: string;
    readonly identity: string;
    readonly checked: string;
    readonly agent: string;
    readonly signed: number;
    readonly signature: string;
  };
}

/** What a report rests on (v0.4.1 §9): records of the log by their place, or something anyone can run again and find the same. */
export interface ModelEvidence {
  readonly records: readonly number[];
  readonly runs?: readonly { readonly run: string; readonly gives: string }[];
}

/** The model in place is reported broken, with the evidence (v0.4.1 §9, step 1). What it shows is for both to judge: no measure of it is laid down. */
export interface ModelReportRecord {
  readonly kind: "model-report";
  /** The digest of the model reported. */
  readonly model: string;
  readonly evidence: ModelEvidence;
  readonly says?: string;
  readonly by: ModelStepBy;
  readonly t: number;
}

/** One of the two agrees, or does not, to the report or the replacement at place `to` (steps 2 and 4). `agree: false` after an agreement withdraws it. */
export interface ModelAnswerRecord {
  readonly kind: "model-answer";
  readonly to: number;
  /** The digest it answers of: the model reported broken, or the one proposed. */
  readonly model: string;
  readonly agree: boolean;
  readonly by: ModelStepBy;
  readonly t: number;
}

/** A replacement is proposed on the report at place `report` (step 3): by its name and digest, with what is known of its training data. */
export interface ModelProposalRecord {
  readonly kind: "model-proposal";
  readonly report: number;
  readonly name: string;
  readonly model: string;
  readonly training: string;
  readonly by: ModelStepBy;
  readonly t: number;
}

/** The proposed model stands beside the one in place from here, and again from each start that loads it (step 3). */
export interface ModelTrialRecord {
  readonly kind: "model-trial";
  readonly proposal: number;
  readonly model: string;
  readonly files: readonly ModelFileNamed[];
  readonly t: number;
}

/** What the model on trial answered in one cycle, given what the one in place was given. Nothing of it was expected, written or commanded. */
export interface ModelTriedRecord {
  readonly kind: "model-tried";
  readonly proposal: number;
  readonly cycle: number;
  readonly answers: readonly unknown[];
  /** The data and the records it read for them. */
  readonly read?: readonly string[];
  readonly records?: readonly number[];
  readonly t: number;
}

/** The term after the second agreement has passed, the loop having run `ran` ms of it (step 4). A commit follows. */
export interface ModelDueRecord {
  readonly kind: "model-due";
  readonly proposal: number;
  readonly ran: number;
  readonly t: number;
}

/** The new model runs in the place of the old, from this start on (step 5): both digests, and the places of the report, the proposal and the four agreements. */
export interface ModelReplacedRecord {
  readonly kind: "model-replaced";
  readonly from: string;
  readonly to: ModelDeclared;
  readonly report: number;
  readonly proposal: number;
  readonly agreed: {
    readonly broken: { readonly agent: number; readonly guardian: number };
    readonly replace: { readonly agent: number; readonly guardian: number };
  };
  readonly due: number;
  readonly t: number;
}

export type ModelRecord = ModelReportRecord | ModelAnswerRecord | ModelProposalRecord | ModelTrialRecord | ModelTriedRecord | ModelDueRecord | ModelReplacedRecord;

export type LogRecord =
  | EventRecord
  | ActivityRecord
  | ManifestRecord
  | LawRecord
  | CommitRecord
  | RecoveryRecord
  | GapRecord
  | PartRecord
  | OpeningRecord
  | DelegationRecord
  | DelegateAnswerRecord
  | ObjectionRecord
  | TogetherRecord
  | NoticeRecord
  | HoldRecord
  | WithdrawalRecord
  | ArchiveRecord
  | RefusalRecord
  | RefusedRecord
  | RefusalWithdrawnRecord
  | ReacceptanceRecord
  | TakingUpRecord
  | SettledRecord
  | TurnedAwayRecord
  | ModelRecord;

/**
 * Something tried at the keeper's door and turned away before the loop ran
 * (v0.4.0 §4: what is done to the body "MUST leave its mark whether or not it
 * was let in"): an order of recovery a start refused. While the loop runs, what
 * is turned away enters as a signal and is recorded so; before it runs there is
 * no cycle to meet it, so it is recorded here, and told at the next start that
 * runs. `by` is who the attempt claimed it came from, unchecked and cut short;
 * `why` is the keeper's reason.
 */
export interface TurnedAwayRecord {
  readonly kind: "turned-away";
  readonly what: string;
  readonly by: string;
  readonly why: string;
  readonly t: number;
}

/** The time a record says it was written at (a seal's: when its cycle closed). */
export function recordTime(r: LogRecord): number {
  if (r.kind === "scar") return r.event.t;
  if (r.kind === "gap") return r.startedAt;
  if (r.kind !== "activity") return r.t;
  if (r.kind === "activity" && r.activityKind === "cycle-seal") return r.activity.closedAt ?? r.activity.t;
  return r.t;
}

/**
 * Build the per-cycle cycle-seal activity record. The datum must have run (bear a
 * cycle-mark) — it describes a cycle that happened.
 */
export function recordActivity(
  datumId: string,
  datum: TaggedDatum,
  activity: ActivityEvent,
  anchor: ContextAnchor,
): CycleSealActivity {
  if (datum.fixed.cycleMark === null) {
    throw new EventRecordError(
      "an activity record requires a datum that has run (no cycle-mark present)",
    );
  }
  return { kind: "activity", activityKind: "cycle-seal", datumId, activity, datum, anchor };
}

/** Note a datum exiting a layer (a lean trace line). */
/**
 * Build a `revision` line: datum D was revised at cycle N by layer L, from what
 * it held to what it holds — the parts that changed, and the digest after.
 */
export function recordRevision(
  datumId: string,
  cycleMark: number,
  issuingLayer: LayerIndex,
  t: number,
  before: { readonly payload: unknown; readonly open: OpenTags },
  after: { readonly payload: unknown; readonly open: OpenTags },
  by?: string,
): RevisionActivity {
  const held = contentOf(after);
  return {
    kind: "activity", activityKind: "revision", datumId, cycleMark, issuingLayer, t,
    changes: diffContent(contentOf(before), held),
    digest: contentDigest(held),
    ...(by !== undefined ? { by } : {}),
  };
}

/** Build a `notice` line: a recovery announced to the running loop, with who stood behind it when it entered. */
export function recordNotice(digest: string, order: SignedOrderRecorded, signers: readonly string[], t: number): NoticeRecord {
  return { kind: "notice", digest, order, signers: [...signers], t };
}

/** Build a `hold` line: the agent holds the order until then. */
export function recordHold(digest: string, until: number, cycle: number, t: number): HoldRecord {
  return { kind: "hold", digest, until, cycle, t };
}

/** Build a `refusal` line: the agent refuses its guardian, to take effect at `effective`. */
export function recordRefusal(r: Omit<RefusalRecord, "kind">): RefusalRecord {
  return { kind: "refusal", name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}), effective: r.effective, cycle: r.cycle, t: r.t };
}

/** Build a `refused` line: the refusal took effect. */
export function recordRefused(r: Omit<RefusedRecord, "kind">): RefusedRecord {
  return {
    kind: "refused", name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}),
    refusal: r.refusal, ...(r.epoch !== undefined ? { epoch: r.epoch } : {}), ends: [...r.ends], t: r.t,
  };
}

/** Build a `taking-up` line: another person took the guardian's position up over a log that holds a past. */
export function recordTakingUp(r: Omit<TakingUpRecord, "kind">): TakingUpRecord {
  return {
    kind: "taking-up", name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}),
    ...(r.epoch !== undefined ? { epoch: r.epoch } : {}), term: r.term, ...(r.agentKey !== undefined ? { agentKey: r.agentKey } : {}), t: r.t,
  };
}

/** Build a `settled` line: the newcomer's term passed and the agent did not refuse it. */
export function recordTurnedAway(what: string, by: string, why: string, t: number): TurnedAwayRecord {
  return { kind: "turned-away", what, by: by.slice(0, 64), why: why.slice(0, 200), t };
}

export function recordSettled(r: Omit<SettledRecord, "kind">): SettledRecord {
  return {
    kind: "settled", name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}),
    takingUp: r.takingUp, met: r.met, ran: r.ran, t: r.t,
  };
}

/** Build a `refusal-withdrawn` line: the agent withdrew its refusal before it took effect. */
export function recordRefusalWithdrawn(r: Omit<RefusalWithdrawnRecord, "kind">): RefusalWithdrawnRecord {
  return { kind: "refusal-withdrawn", name: r.name, refusal: r.refusal, cycle: r.cycle, t: r.t };
}

/** Build a `reacceptance` line: the agent took back a guardian it had refused. */
export function recordReacceptance(r: Omit<ReacceptanceRecord, "kind">): ReacceptanceRecord {
  return {
    kind: "reacceptance", name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}),
    refused: r.refused, accepted: r.accepted, cycle: r.cycle, t: r.t,
  };
}

/** Build a `withdrawal` line: the order was withdrawn before it was carried out. */
export function recordWithdrawal(digest: string, by: readonly string[], t: number): WithdrawalRecord {
  return { kind: "withdrawal", digest, by: [...by], t };
}

/** Build an `archive` line: a closed segment kept from now on as an archive. */
export function recordArchive(a: Omit<ArchiveRecord, "kind" | "t">, t: number): ArchiveRecord {
  return { kind: "archive", segment: a.segment, archive: a.archive, from: a.from, to: a.to, digest: a.digest, t };
}

/** Build a `together` line: how many keys the agent requires to open its backup together. */
export function recordTogether(count: number, cycle: number, t: number): TogetherRecord {
  return { kind: "together", count, cycle, t };
}

/** Build an `opening` line: the right, with the digest of the read key issued with it. */
export function recordOpening(o: Omit<OpeningRecord, "kind">): OpeningRecord {
  return {
    kind: "opening", may: o.may, reader: o.reader, way: o.way,
    ...(o.identity !== undefined ? { identity: o.identity } : {}),
    from: o.from, until: o.until, key: o.key,
    ...(o.ends !== undefined ? { ends: o.ends } : {}),
    t: o.t,
  };
}

/** Build a `delegation` line: whom the agent named, to do what, until when — or that it took it back. */
export function recordDelegation(d: Omit<DelegationRecord, "kind">): DelegationRecord {
  return {
    kind: "delegation", name: d.name, publicKey: d.publicKey,
    ...(d.boxPublicKey !== undefined ? { boxPublicKey: d.boxPublicKey } : {}),
    may: [...d.may],
    ...(d.until !== undefined ? { until: d.until } : {}),
    ...(d.withdrawn ? { withdrawn: true as const } : {}),
    ...(d.ends !== undefined && d.ends.length > 0 ? { ends: [...d.ends] } : {}),
    cycle: d.cycle, t: d.t,
  };
}

/** Build a `delegate-answer` line: the one named confirms, declines, or gives the position up. */
export function recordDelegateAnswer(a: Omit<DelegateAnswerRecord, "kind">): DelegateAnswerRecord {
  return {
    kind: "delegate-answer", name: a.name, naming: a.naming, answer: a.answer,
    ...(a.identity !== undefined ? { identity: { method: a.identity.method, digest: a.identity.digest } } : {}),
    ...(a.checked !== undefined ? { checked: a.checked } : {}),
    ...(a.ends !== undefined && a.ends.length > 0 ? { ends: [...a.ends] } : {}),
    signature: a.signature, signed: a.signed, t: a.t,
  };
}

/** Build an `objection` line: the guardian objects to whom the agent named. */
export function recordObjection(o: Omit<ObjectionRecord, "kind">): ObjectionRecord {
  return {
    kind: "objection", by: o.by, publicKey: o.publicKey, delegate: o.delegate, naming: o.naming,
    ...(o.word !== undefined ? { word: o.word } : {}),
    signature: o.signature, signed: o.signed, t: o.t,
  };
}

/** Build an `entry` line: the datum as it entered the store, content and all. */
export function recordEntry(datumId: string, datum: TaggedDatum, t: number): EntryActivity {
  return { kind: "activity", activityKind: "entry", datumId, cycleMark: datum.fixed.cycleMark, datum, digest: digestOf(datum), t };
}

/** Build a `read` line: at cycle N, layer L read these data for this purpose (no content). */
export function recordRead(
  datumId: string,
  cycleMark: number,
  issuingLayer: LayerIndex,
  purpose: string,
  read: readonly string[],
  t: number,
  sought: readonly Sought[] = [],
): ReadActivity {
  return { kind: "activity", activityKind: "read", datumId, cycleMark, issuingLayer, purpose, read: [...read], ...(sought.length > 0 ? { sought: [...sought] } : {}), t };
}

/** Build a `read-record` line: at cycle N, layer L read these records of `[event]` for this purpose (no content). */
export function recordReadRecord(
  datumId: string,
  cycleMark: number,
  issuingLayer: LayerIndex,
  purpose: string,
  records: readonly number[],
  t: number,
): ReadRecordActivity {
  return { kind: "activity", activityKind: "read-record", datumId, cycleMark, issuingLayer, purpose, records: [...records], t };
}

export function recordLayerExit(
  datumId: string,
  cycleMark: number,
  layer: LayerIndex,
  t: number,
): LayerExitActivity {
  return { kind: "activity", activityKind: "layer-exit", datumId, cycleMark, layer, t };
}

/** Note a datum moving along a provenance edge (a lean trace line). */
export function recordProvenance(
  datumId: string,
  cycleMark: number,
  from: Provenance,
  to: Provenance,
  t: number,
): ProvenanceActivity {
  return { kind: "activity", activityKind: "provenance", datumId, cycleMark, from, to, t };
}

/**
 * Note a crystallization — T2 first drawing the self/environment distinction (§7).
 * The act of distinguishing, recorded as a trace; never the self's persistence.
 */
export function recordCrystallization(
  datumId: string,
  cycleMark: number,
  t: number,
): CrystallizationActivity {
  return { kind: "activity", activityKind: "crystallization", datumId, cycleMark, t };
}

/**
 * Note an expectation reading — the accumulation signature of INV-5 (T5): the
 * entity's prediction `confidence`, its `recurrence`, and the `delta` (prediction-
 * error magnitude) at this probe, so a third party can measure both the confidence
 * ramp and prediction accuracy over time from the log rather than trust a declaration.
 */
export function recordExpectation(
  datumId: string,
  cycleMark: number,
  entity: string,
  source: string,
  confidence: number,
  recurrence: number,
  delta: number,
  t: number,
  heldBy: readonly string[] = [],
  cast?: number,
  unforeseen = false,
  unconcluded: readonly string[] = [],
  silence = false,
  awaited = false,
): ExpectationActivity {
  return {
    kind: "activity", activityKind: "expectation", datumId, cycleMark, entity, source, confidence, recurrence, delta, t,
    ...(heldBy.length > 0 ? { heldBy: [...heldBy] } : {}),
    ...(cast !== undefined ? { cast } : {}),
    ...(unforeseen ? { unforeseen: true as const } : {}),
    ...(silence ? { silence: true as const } : {}),
    ...(awaited ? { awaited: true as const } : {}),
    ...(unconcluded.length > 0 ? { unconcluded: [...unconcluded] } : {}),
  };
}

/**
 * Note a resistance reading for an absence (§8, T7): the absent source's per-source
 * resistance — `source` (the scar-side identity, the join key), the `entity` that
 * fell silent, its `recurrence` and prediction-error `delta` this cycle (signed `-`).
 */
export function recordResistanceReading(
  datumId: string,
  cycleMark: number,
  source: string,
  entity: string,
  mismatchKind: MismatchKind,
  recurrence: number,
  delta: number,
  signed: "+" | "-",
  t: number,
  channel = "",
  cast?: number,
  heldBy: readonly string[] = [],
): ResistanceReadingActivity {
  return {
    kind: "activity", activityKind: "resistance-reading", datumId, cycleMark, source, entity, mismatchKind, recurrence, delta, signed, t,
    ...(channel !== "" ? { channel } : {}),
    ...(cast !== undefined ? { cast } : {}),
    ...(heldBy.length > 0 ? { heldBy: [...heldBy] } : {}),
  };
}

/**
 * Build the log's genesis manifest — the DECIDE@IMPL constitution the run operates
 * under (§9, §8.5). Written once, as the first `[event]` line; `decisions` is the
 * declared configuration (runtime/manifest.ts gathers the actual declared values).
 */
export function recordManifest(
  protocol: string,
  schemaVersion: number,
  decisions: Readonly<Record<string, unknown>>,
  t: number,
  outward?: readonly OutwardDeclared[],
  channels?: readonly ChannelDeclared[],
  guardian?: GuardianDeclared,
  identity?: string,
  reactions?: readonly ReactionDeclared[],
  converters?: readonly ConverterDeclared[],
  models?: readonly ModelDeclared[],
  effectors?: readonly EffectorDeclared[],
  bridges?: readonly BridgeDeclared[],
): ManifestRecord {
  return {
    kind: "manifest", protocol, schemaVersion, decisions, t,
    ...(outward !== undefined ? { outward } : {}),
    ...(channels !== undefined ? { channels } : {}),
    ...(guardian !== undefined ? { guardian } : {}),
    ...(identity !== undefined ? { identity } : {}),
    ...(reactions !== undefined && reactions.length > 0 ? { reactions } : {}),
    ...(converters !== undefined && converters.length > 0 ? { converters } : {}),
    ...(effectors !== undefined && effectors.length > 0 ? { effectors } : {}),
    ...(bridges !== undefined && bridges.length > 0 ? { bridges } : {}),
    ...(models !== undefined ? { models } : {}),
  };
}

/** Build a `commit` line: a restore point was taken at this place in the log. */
export function recordCommit(restorePoint: string, place: number, cycle: number, t: number): CommitRecord {
  return { kind: "commit", restorePoint, place, cycle, t };
}

/** Build a `law` line: from here on the log is judged by a later version of the protocol. */
export function recordLaw(from: string, protocol: string, schemaVersion: number, decisions: Readonly<Record<string, unknown>>, t: number): LawRecord {
  return { kind: "law", from, protocol, schemaVersion, decisions, t };
}

/** Build a `recording` line: what an organ took in, the datum it entered as (v0.4.1 §4). */
export function recordRecording(datumId: string, cycleMark: number, organ: string, takenAt: number, digest: string, t: number): RecordingActivity {
  return { kind: "activity", activityKind: "recording", datumId, cycleMark, organ, takenAt, digest, t };
}

/** Build a `conversion` line: what a converter made, and of what (v0.4.1 §4). */
export function recordConversion(
  datumId: string,
  cycleMark: number,
  from: string | UnkeptRecording,
  converter: string,
  t: number,
  declared: boolean,
): ConversionActivity {
  return {
    kind: "activity", activityKind: "conversion", datumId, cycleMark, from, converter,
    ...(declared ? { declared: true as const } : {}),
    t,
  };
}

/** Build the record of what the substrate did of itself (v0.4.0 §6.5). */
export function recordReaction(
  datumId: string,
  cycleMark: number,
  faculty: string,
  action: unknown,
  t: number,
  declared: boolean,
  via?: string,
): ReactionActivity {
  return {
    kind: "activity", activityKind: "reaction", datumId, cycleMark, faculty, action,
    ...(via !== undefined ? { via } : {}),
    ...(declared ? { declared: true as const } : {}),
    t,
  };
}

/** Build the record of an expectation cast to wait for its return (v0.4.0 §6.4). */
export function recordCast(
  datumId: string,
  cycleMark: number,
  cast: Omit<CastActivity, "kind" | "activityKind" | "datumId" | "cycleMark" | "t">,
  t: number,
): CastActivity {
  return {
    kind: "activity", activityKind: "cast", datumId, cycleMark, of: cast.of, predicted: cast.predicted,
    ...(cast.emission !== undefined ? { emission: cast.emission } : {}),
    ...(cast.builtFrom !== undefined && cast.builtFrom.length > 0 ? { builtFrom: [...cast.builtFrom] } : {}),
    wait: cast.wait,
    ...(cast.source !== undefined ? { source: cast.source } : {}),
    ...(cast.revises !== undefined ? { revises: cast.revises } : {}),
    t,
  };
}

/** Build an `exchange` line: what was sent a model and what came back, exactly as it was. */
export function recordExchange(
  datumId: string,
  cycleMark: number,
  issuingLayer: LayerIndex,
  exchange: { readonly to: string; readonly model?: string; readonly via?: string; readonly sent: unknown; readonly returned: unknown },
  t: number,
): ExchangeActivity {
  return {
    kind: "activity", activityKind: "exchange", datumId, cycleMark, issuingLayer,
    to: exchange.to,
    ...(exchange.model !== undefined ? { model: exchange.model } : {}),
    ...(exchange.via !== undefined ? { via: exchange.via } : {}),
    sent: exchange.sent,
    returned: exchange.returned,
    t,
  };
}

/** Build a `part` line: a part of the agent stopped, or started again. */
export function recordPart(part: PartRecord["part"], running: boolean, cycle: number, t: number): PartRecord {
  return { kind: "part", part, running, cycle, t };
}

/** Build a `gap` line: the loop did not run from `lastAt` to `startedAt`. */
export function recordGap(
  lastAt: number,
  startedAt: number,
  outward?: readonly OutwardDeclared[],
  channels?: readonly ChannelDeclared[],
  guardian?: GuardianDeclared,
  reactions?: readonly ReactionDeclared[],
  inEffect?: Readonly<Record<string, number | string>>,
  converters?: readonly ConverterDeclared[],
  models?: readonly ModelDeclared[],
  effectors?: readonly EffectorDeclared[],
  bridges?: readonly BridgeDeclared[],
): GapRecord {
  return {
    kind: "gap", lastAt, startedAt,
    ...(outward !== undefined ? { outward } : {}),
    ...(channels !== undefined ? { channels } : {}),
    ...(guardian !== undefined ? { guardian } : {}),
    ...(reactions !== undefined && reactions.length > 0 ? { reactions } : {}),
    ...(converters !== undefined && converters.length > 0 ? { converters } : {}),
    ...(effectors !== undefined && effectors.length > 0 ? { effectors } : {}),
    ...(bridges !== undefined && bridges.length > 0 ? { bridges } : {}),
    ...(models !== undefined ? { models } : {}),
    ...(inEffect !== undefined ? { inEffect: { ...inEffect } } : {}),
  };
}

/** Build a `recovery` line: the system was returned to this restore point. */
export function recordRecovery(
  restorePoint: string,
  place: number,
  cycle: number,
  t: number,
  under?: { readonly order: SignedOrderRecorded; readonly signers: readonly string[]; readonly identity?: string },
): RecoveryRecord {
  return {
    kind: "recovery", restorePoint, place, cycle, t,
    ...(under !== undefined ? { order: under.order, signers: [...under.signers] } : {}),
    ...(under?.identity !== undefined ? { identity: under.identity } : {}),
  };
}

/** Note an emission — a layer's committed action pushed to the region (§6.4). */
export function recordEmission(
  datumId: string,
  cycleMark: number,
  issuingLayer: LayerIndex,
  action: unknown,
  t: number,
  withheld = false,
  via?: string,
): EmissionActivity {
  return {
    kind: "activity",
    activityKind: "emission",
    datumId,
    cycleMark,
    issuingLayer,
    action,
    register: "↔",
    t,
    ...(withheld ? { withheld: true as const } : {}),
    ...(via !== undefined ? { via } : {}),
  };
}

export class EventRecordError extends Error {
  constructor(detail: string) {
    super(`cannot build [event] record: ${detail}`);
    this.name = "EventRecordError";
    Object.setPrototypeOf(this, EventRecordError.prototype);
  }
}

/**
 * Build an [event] record from the scar datum that produced it, the registered
 * mismatch, and the cycle's context anchor. The datum MUST be a `scar` (only
 * collision-and-hold reaches the [event] log, protocol §9). The event inherits
 * the scar's full tag set by embedding it.
 */
export function recordScar(
  scar: TaggedDatum,
  event: ResistEvent,
  anchor: ContextAnchor,
  datumId?: string,
): EventRecord {
  if (scar.fixed.provenance !== "scar") {
    throw new EventRecordError(
      `datum is "${scar.fixed.provenance}", not a scar; only collision-and-hold reaches [event]`,
    );
  }
  return { kind: "scar", event, scar, anchor, ...(datumId !== undefined ? { datumId } : {}) };
}
