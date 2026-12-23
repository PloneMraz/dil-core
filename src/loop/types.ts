/**
 * Shared types of the loop (protocol §6.1).
 *
 * The notation in §6.1 is abstract; concrete representation is DECIDE@IMPL tag A
 * (declared in decisions.ts). This module fixes the TypeScript shapes the eight
 * layers consume and produce.
 *
 * Reconciliation with the inner rings (build-order ring order: invariants are
 * innermost, the loop is outer, so the loop depends on them, never the reverse):
 *   - `LayerIndex`, `AgencyTag` are owned by the invariants ring (../invariants)
 *     and imported here — not redefined.
 *   - `ResistEvent`, `MismatchKind` are owned by the store (../store) and re-used
 *     here — the loop writes into the store, so it shares the store's shapes
 *     rather than duplicating them. (There is no `LayerTrace`: v0.3.2 §6.1 drops
 *     the path from the running types; it lives only in `[event]`, see below.)
 *
 * INV-4 at the type level: an `InfoUnit` has a NON-NULL `ref_frame`. A `Signal`
 * has none. That difference is the type-level enforcement of "meaning is a
 * function of (signal, lower-layer context)": a signal without a frame is simply
 * not yet an InfoUnit.
 */

import type { LayerIndex } from "../invariants/types.js";

// Re-export the borrowed shapes so the loop has one import surface.
export type { LayerIndex, AgencyTag } from "../invariants/types.js";
export type { ResistEvent, MismatchKind } from "../store/resist-event.js";

/**
 * The reference frame an InfoUnit is referred to (DECIDE@IMPL tag A). A non-null
 * structured handle: the lower layer that supplies the context, plus an
 * identifier of that context. Its non-nullability is INV-4 at the type level.
 */
export interface RefFrame {
  /** The lower layer whose output supplies the context (INV-3: ≤ consumer). */
  readonly boundLayer: LayerIndex;
  /** Identifier of the context frame within that layer. */
  readonly ref: string;
}

/** Raw data, not yet meaning (no ref_frame). */
export interface Signal {
  readonly source_id: string;
  readonly raw_payload: unknown;
  readonly t: number;
  /**
   * How an organ took it in, where a sense organ recorded it (v0.4.1 §4). A host
   * that changes the form of what its organ took in before the mind reads it MUST
   * say so here: a transcript is what a model made of a recording, not what was said.
   */
  readonly taken?: TakenIn;
}

/** What an organ recorded and what was made of it, as the host reports them with a signal (v0.4.1 §4). */
export interface TakenIn {
  /**
   * The recording: the organ, when it took it in, and what it took in. `content`
   * where the recording is kept (plain JSON: sound as base64 text, say); `digest`,
   * the sha256 (hex) of what the host held, where it is not. Neither where no
   * converter ran: the signal's `raw_payload` is then the recording.
   */
  readonly recording: { readonly organ: string; readonly t: number; readonly content?: unknown; readonly digest?: string };
  /**
   * What was made of it, in order: each by which converter, and what it gave.
   * The last one's content is the signal's `raw_payload`, and is not given here.
   */
  readonly conversions: readonly { readonly by: string; readonly content?: unknown }[];
}

/**
 * Information = content referred to a frame. `ref_frame` is non-null by type
 * (INV-4). The path a datum has travelled is NOT carried here: v0.3.2 §6.1 drops
 * `layer_trace` from `InfoUnit` — it duplicated, in a mutable running type, the
 * same path the append-only `[event]` log already records, and no layer read it.
 * The path is read from `[event]`, never from a running-type field.
 */
export interface InfoUnit {
  readonly content: unknown;
  readonly ref_frame: RefFrame;
  readonly t: number;
}

/**
 * Presence confirmed, not yet a self/environment line (T1 output). It is an
 * InfoUnit: the root reference frame.
 */
export type ActivityEnvironment = InfoUnit;

/** The window of prior information an Expectation was built from. */
export type HistoryWindow = readonly InfoUnit[];

/**
 * What an expectation predicts (v0.4.0 §6.4): a unit, or `any` — that something
 * returns, the least expectation an action carries — or `none`: silence is what
 * is expected, and then a return is the mismatch.
 */
export type Predicted = InfoUnit | "any" | "none";

/** How long an expectation waits for its return: cycles of the loop running, or time the loop ran. */
export interface Wait {
  readonly cycles?: number;
  readonly ms?: number;
}

/**
 * An expectation that stands, waiting for its return (v0.4.0 §6.4, "An
 * expectation waits, and silence is an answer too"). `id` is the place in `[event]` of
 * its `cast` record. `of`: the entity it is about, or the way the least
 * expectation of an action looks to — `outside` (what the host's senses bring)
 * or `keeper` (what the agent's own keeper answers). At most one stands for an
 * entity, or for a way, at a time.
 */
export interface StandingExpectation {
  readonly id: number;
  readonly of: { readonly entity: string } | { readonly way: "outside" | "keeper" };
  readonly predicted: Predicted;
  /** The place in `[event]` of the emission it was born with, when an action was. */
  readonly emission?: number;
  /** The held data it is, by id: scarred with the return where it mismatches. */
  readonly heldBy: readonly string[];
  readonly wait: Wait;
  /** Its return comes through the keeper, not the host's senses: stopped senses do not hold its wait. */
  readonly keeper: boolean;
  /** Who owes the return, where that is known: the source of the scar of its absence. */
  readonly source?: string;
  /** How long it has waited: cycles run, and time the loop ran, since it was cast. */
  readonly ranCycles: number;
  readonly ranMs: number;
}

/** A prediction about what a stable entity will return (T5). */
export interface Expectation {
  readonly predicted: InfoUnit;
  /** Strength of the prediction (a value, not a threshold). Ramps with `recurrence` (INV-5). */
  readonly confidence: number;
  /**
   * How many observations of this entity have accrued so far — the count that
   * drives `confidence`. Recorded in `[event]` (§9) so a third party can measure
   * the accumulation signature (rising confidence with rising recurrence, INV-5):
   * a reloading impostor has no memory to make either climb.
   */
  readonly recurrence: number;
  readonly built_from: HistoryWindow;
  /**
   * The held data this expectation is (v0.3.5 §6.1, §9): the datum whose content
   * is the expectation — a program the agent wrote and thinks with, or the
   * observation a persistence rule repeats — as units or datum ids. When the
   * expectation mismatches, each of them has met the mismatch and is scarred,
   * as the return is; the rest of the window, evidence only, is not.
   */
  readonly held_by: readonly (InfoUnit | string)[];
  /** Whether the rule named `held_by` itself (then every entry MUST resolve to a datum). */
  readonly held_by_declared: boolean;
}

/** The sign a PredErr carries; absence registers as negative (T7). */
export type Sign = "+" | "-";

/**
 * Prediction error — where resistance (E2) becomes information (T5/T7).
 * `observed` is null when the expected event failed to occur (absence, T7);
 * `signed` records direction, `delta` the magnitude.
 */
export interface PredErr {
  readonly observed: InfoUnit | null;
  readonly predicted: InfoUnit;
  readonly delta: number;
  readonly signed: Sign;
}

/** A model of an Other; lives fully under Mode-B, of an Other that reacts (T6). */
export interface OtherConcept {
  readonly entity_id: string;
  readonly context_map: Readonly<Record<string, unknown>>;
  readonly independence_evidence: unknown;
}

/** Relative value of an entity; exists only when N ≥ 2 (T8). */
export interface RelValue {
  readonly entity_id: string;
  readonly relative_rank: number;
  readonly comparison_basis: string;
}

/** An Other↔Other interaction observed with no self present (T8). */
export interface SocialEdge {
  readonly a_id: string;
  readonly b_id: string;
  readonly observed_interaction: unknown;
}

/**
 * GLOB-MOD, the modulatory field, reaching every layer field-to-layer (INV-7).
 * `params` carries how to read (gains/biases), never what is read. The update
 * law (blend, never last-write; effect at N+1) is implemented in glob-mod.ts.
 */
export interface ModField {
  readonly params: Readonly<Record<string, number>>;
  readonly t: number;
}

/** Output of the appraisal step (link 4, INV-8). */
export interface Appraisal {
  /** Reference to the appraised information. */
  readonly info_ref: string;
  /** Direction/value assigned, relative to the cycle's context (not a fixed scale). */
  readonly valence: number;
  readonly goal_relevance: number;
}

/**
 * An emitted action — link 5 as a lateral capability (§6.4). Emission belongs to
 * no single layer; any layer MAY invoke it when its work requires pushing to the
 * region. Whatever layer issues it, an emission carries register `↔` (a revisable
 * best-current-guess read against the next cycle's consequence), NEVER `=`
 * (INV-2): committing to an action is not promoting a correlation to an identity.
 * Its correctness is never scored by the emitting layer — only the next cycle's
 * return judges it (no internal action-arbiter, §6.4).
 *
 * The capability is genuinely afforded, not merely typed: `process` receives a
 * layer-bound `emit` (layer.ts, the structural mirror of the modulatory field),
 * so any layer CAN raise an emission and the driver records it against that
 * layer. What the minimal scripted host does NOT do is drive per-layer
 * probes/queries/tests — a *real* emission (a layer pushing to a live region and
 * reading its return) only occurs with a real host, so under the scripted host
 * the only action issued is the appraisal-driven terminal response (issuing layer
 * T8). Affording the capability is not fabricating behaviour for it.
 */
export interface Directive {
  /** The committed action pushed to the region. */
  readonly committed_action: unknown;
  /** Always `↔` — a live, revisable correlation; never `=` (INV-2). */
  readonly register: "↔";
  /** The layer that issued this emission. */
  readonly issuing_layer: LayerIndex;
  /** The appraisal(s) this action was built from. */
  readonly built_from: readonly Appraisal[];
  readonly t: number;
}
