/**
 * A silence on its way to the mind (protocol §6.4, "An expectation waits, and
 * silence collides").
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
 * SILENCE CAN BE FORESEEN (§6.4: "unless silence is what was predicted; then silence
 * matches, and a return is the mismatch"). Whether a thing comes is asked where that
 * stands among what happens: of one that returned, as it returned, and the rule answers
 * with `none`; of one that did not, once all that came this cycle has (`NotComingRule`).
 * T7 then makes no absence of it. It leaves the line any expectation that held
 * leaves, and the mind is told of it the cycle after like any silence: it happened.
 */

import type { ContributeFn } from "../layer.js";
import type { InfoUnit, ModField } from "../types.js";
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
  /** The place in `[event]` of the scar it left; where it was foreseen, of the line that says so. */
  readonly scar: number;
  /** Silence was what was expected: it matched, and nothing failed. */
  readonly foreseen?: true;
  /** What was expected; undefined where it was only that something returns. */
  readonly predicted?: InfoUnit;
  /** The place in `[event]` of the cast it fails, where one had been made. */
  readonly cast?: number;
}

/** Those of one cycle happened together: they are taken in the order of their names, whether each was foreseen or not. */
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

/** A thing expected not to come this cycle, and the held data that expectation is. */
export interface NotComing {
  readonly of: string;
  readonly heldBy: readonly (InfoUnit | string)[];
}
/** What will not come, of what has not: asked at the end of the cycle's arrivals, being told which came. Of what no return is owed, the answer is not used. */
export type NotComingRule = (returned: ReadonlySet<string>, means: SilenceMeans) => readonly NotComing[];
