/**
 * A silence on its way to the mind (protocol §6.4, "An expectation waits, and
 * silence is an answer too").
 *
 * T7 finds that something owed did not come, after T5 has done its work, and no
 * layer reads one above it (INV-3): the mind cannot meet the silence in the
 * cycle that found it. It meets it in the next, as history. The scar is by then
 * a record of `[event]`, which T5's rule may read in every cycle (§9 *Reading the
 * record*); the driver hands the rule what the record of the cycle before says
 * fell silent, and a rule that hears it leaves the `read-record` line any
 * reading leaves. What the rule writes from it names that record, `event:<seq>`.
 *
 * A return that differs reaches the rule as an arrival. Without this, a silence
 * reached no one: the scar stood in the log, and the mind went on expecting.
 *
 * A SILENCE IS NO MISMATCH OF ITSELF (§6.4; Plone, 2026-12-23). A mismatch is an answer that
 * differs from what was expected, and silence is an answer like another: it differs from
 * the expectation that something comes, it matches the expectation of silence, and where
 * nothing was expected it does neither. So the rule is asked, of what has not come once all that came this
 * cycle has, what it expected of it (`MissingRule`), since that is where its silence stands
 * among what happened; of what came it says so as it comes. Matched or unforeseen, a silence
 * leaves a line and no scar, and the mind is told of it the cycle after like any: it happened.
 */

import type { ContributeFn } from "../layer.js";
import type { InfoUnit, ModField, Predicted } from "../types.js";
import type { BodyWord } from "../acts.js";
import type { EffectorDeclared } from "../../store/resist-event.js";
import type { AskFn, ExchangeFn, ExpectFn, PassOverFn, RecordView, StoreView, TakeUpFn, TestFn, WriteFn } from "./t5.js";

/** The purpose the reading of a silence is recorded under. */
export const SILENCE_PURPOSE = "silence" as const;

export interface Silence {
  /** What fell silent: an entity, or the way an action's least expectation looked to (`way:outside`, `way:keeper`). */
  readonly entity_id: string;
  /** The cycle that found it. */
  readonly cycle: number;
  /** The place in `[event]` of the scar it left; where it was foreseen, or nothing was expected, of the line that says so. */
  readonly scar: number;
  /** Silence was what was expected: it matched, and nothing failed. */
  readonly foreseen?: true;
  /** Nothing was expected: it neither matched nor failed. */
  readonly unforeseen?: true;
  /** It was expected to come, and what that rests on still stands: it is waited for, and has not failed. */
  readonly awaited?: true;
  /** What was expected; undefined where it was only that something returns. */
  readonly predicted?: InfoUnit;
  /** The place in `[event]` of the cast it fails, where one had been made. */
  readonly cast?: number;
}

/** Those of one cycle happened together: they are taken in the order of their names, whatever was expected of each. */
export const bySilence = (a: Pick<Silence, "entity_id">, b: Pick<Silence, "entity_id">): number => (a.entity_id < b.entity_id ? -1 : a.entity_id > b.entity_id ? 1 : 0);

/** What a rule may do on hearing a silence: the roads it has at an arrival, there being none. */
export interface SilenceMeans {
  readonly contribute: ContributeFn;
  readonly ask: AskFn;
  readonly write: WriteFn;
  readonly test: TestFn;
  readonly field: ModField;
  readonly read?: StoreView;
  readonly record?: RecordView;
  readonly said: ExchangeFn;
  readonly expect: ExpectFn;
  readonly passOver: PassOverFn;
  readonly takeUp: TakeUpFn;
  readonly effectors?: readonly EffectorDeclared[];
  readonly body?: BodyWord;
  /** What an entity returned before, oldest first, as an arrival's window. */
  readonly window: (entityId: string) => readonly InfoUnit[];
}

/** The hearing of silences, before the cycle's arrivals: every one the cycle before left, at once. */
export type SilenceRule = (silences: readonly Silence[], means: SilenceMeans) => void;

/**
 * What was expected of a thing that has not come: this, or anything, or that it would not
 * (`none`), with the held data the expectation is; or that it comes, and what that rests on still
 * stands (`awaited`: neither met nor failed yet); or nothing, and then which data had
 * spoken though nothing was concluded (as `Unforeseen` for an arrival).
 */
export type Missed =
  | { readonly of: string; readonly predicted: Predicted; readonly heldBy: readonly (InfoUnit | string)[]; readonly awaited?: true }
  | { readonly of: string; readonly unforeseen: true; readonly unconcluded?: readonly string[] };
/**
 * What the rule expected of these, none of which has come though all that came this cycle
 * has. Of one it does not speak of nothing was expected. Undefined: it cannot say, and
 * what was last expected of each stands. Of what no return is owed, the answer is not used.
 */
export type MissingRule = (missing: ReadonlySet<string>, means: SilenceMeans) => readonly Missed[] | undefined;
