/**
 * What a model is to the mind: the part of the mind that computes, and the place
 * it takes.
 *
 * THE PLACE IS EMPTY, AND WHAT FILLS IT IS NOT DECIDED (Plone, 2026-12-22).
 * dil-core ships no model that thinks and favours no kind (protocol v0.4.1 §3):
 * it says what one is asked and what it may answer (`Model`), and whoever
 * deploys an agent chooses it: one that runs inside the host, and whose training
 * data has been examined and verified (§9, §11). Until then `standingModel` holds
 * the place: the mind learns, and nothing reasons from what it learned.
 *
 * On a store it is given as files (`loadModel`, load.ts): the log names it by their
 * digest, and the loop starts with no other (§9, "Replacing the model").
 *
 * Three parts, not two (CONTEXT.md §5a): the host acts on the region and carries
 * what returns inward; the mind thinks — computes, learns, enriches, expects,
 * builds forward, constructs behaviour, commands; DIL is the mechanism the data
 * runs by between them. The model is the mind's engine, and replaceable: its
 * weights are the parameter block that "may be frozen at run time" (DIL-en-v7
 * §4), not the self. Another model changes how well the mind thinks, not what
 * it is.
 *
 * A MODEL REASONS, AND ONLY REASONS (protocol §6.6; Plone, 2026-12-23). Learning is
 * the mind's: it finds what repeats, guesses, is told by the region, counts
 * (learning.ts, finding.ts), the same way whatever model stands here. The model is
 * handed what was learned and what happened, and asked for what neither says by
 * itself: what follows, through more steps than one (`follows`); what must have
 * been, for what happened to have happened (`ledTo`); and which of several things
 * said is better grounded (`weighs`). Its answer is a conclusion, resting on
 * guesses it names. The mind expects by it, and never writes it down as learned.
 * The model is not told how its conclusions fare, and is given no reward. It is to
 * keep nothing: asked the same again, it answers the same.
 *
 * Commands are still the model's to propose (`propose`): who chooses an action is
 * not settled (Plone, 2026-12-22). There it is handed more, the store to read
 * among it. The model writes nothing and acts on nothing: what it proposes, the
 * mind does through the loop's seams, so every command is the mind's, in `[event]`.
 */

import type { InfoUnit, ModField, Wait } from "../loop/types.js";
import type { Exchange, RecordView, StoreView } from "../loop/layers/t5.js";
import type { Alike, Guess, Happening } from "./guess.js";
import type { Tally } from "./learning.js";

/** What is being predicted: WHICH situation, never its answer (INV-8). */
export interface Situation {
  readonly entityId: string;
  /** What this entity returned before, oldest first — the values, and the units they came in. */
  readonly window: readonly unknown[];
  readonly windowUnits: readonly InfoUnit[];
  /** The cycle, as the field carries it. */
  readonly cycle: number;
  readonly field: ModField | undefined;
  /**
   * The agent's memory, `[data]`, to read (§9 *Reading memory*): by id, or by
   * what a datum is (`find`). What arrived in this cycle is not in it, so it
   * cannot show the answer (INV-8). For this cycle only; each read is recorded.
   * Absent where the mind's rule is run outside a cycle.
   */
  readonly memory?: StoreView;
  /** The record of what happened, `[event]`, up to this cycle, to read (§9 *Reading the record*), on the same terms. */
  readonly history?: RecordView;
}

/** What came back, now that it has. */
export interface Arrival extends Situation {
  readonly value: unknown;
  readonly unit: InfoUnit;
  /** Whether the expectation held. */
  readonly held: boolean;
  /** Whether there was one: false where nothing the agent has learned said what would come, and then nothing held or failed. */
  readonly foreseen: boolean;
  /** The value expected; undefined where nothing was, or where a cast expected only that something return, or silence. */
  readonly expected: unknown;
  /**
   * Present where the return was compared with an expectation cast earlier for
   * it (`Proposal.expects`, §6.4) and not with what the mind expects now: what
   * that one was. `silence`: nothing was expected to come, and this came; so it
   * is of a thing met for the first time, of which the store held nothing (§5).
   */
  readonly cast?: "value" | "any" | "silence";
}

/**
 * What did not come (§6.4, "silence collides"). The cycle before found it, and
 * the mind is told of it before anything that arrives in this one.
 */
export interface Silent extends Situation {
  /** The value expected; undefined where it was only that something return. `entityId` is `way:outside` where that was the least expectation of an action. */
  readonly expected: unknown;
  /** Whether it was an expectation the mind cast that failed (`Proposal.expects`). */
  readonly cast: boolean;
  /** The record of its scar, as `event:<seq>`: what a datum written from it was built from. */
  readonly record: string;
}

/** What the mind hands the model to propose from. */
export interface Context extends Arrival {
  /** Whether what came is what was expected to: an expectation that failed, or an arrival. */
  readonly on: "mismatch" | "arrival";
}

/** A guess the mind expects by, and how often it held: what the agent has met of it, and no mark for a model. */
export interface Learned extends Guess, Tally {
  /** The datum it is. */
  readonly id: string;
}
/** What the mind takes to stand for what, and how often that held. */
export interface Likeness extends Alike, Tally {
  readonly id: string;
}

/**
 * What the mind asks a model to reason from. Of the return that is now to be
 * expected it says only what it is of (INV-8).
 */
export interface Question {
  /** The entity whose next return is asked for. */
  readonly of: string;
  /** What happened, oldest first. */
  readonly happened: readonly Happening[];
  /** What the agent has learned, as far as it is expected by. */
  readonly learned: readonly Learned[];
  readonly likenesses: readonly Likeness[];
}
/** The same, where what was learned says different things: each, and the data that say it. */
export interface Dispute extends Question {
  readonly said: readonly Conclusion[];
}

/** What a model concludes the entity asked about will return, and from which guesses and likenesses, by their ids. */
export interface Conclusion {
  readonly value: unknown;
  readonly from: readonly string[];
}

/**
 * What the model expects its action to bring back (§6.4, "Action and expectation
 * are born together"). With neither `value` nor `silence`: that this entity
 * returns something.
 */
export interface Outcome {
  /** The entity the return is expected of. */
  readonly of: string;
  /** The value expected, in the form `Arrival.value` has. */
  readonly value?: unknown;
  /** Nothing is expected to come: then a return is the mismatch. */
  readonly silence?: true;
  /** How long it is waited for; the loop's declared default where not said. */
  readonly wait?: Wait;
  /** Which data the expectation is (`heldBy`, v0.3.5): units or datum ids; [] for none. */
  readonly heldBy?: readonly (InfoUnit | string)[];
  /** What it was built from beside the action: units or datum ids. */
  readonly builtFrom?: readonly (InfoUnit | string)[];
}

/** What the model proposes the host do next. */
export interface Proposal {
  /**
   * An action for the region, or one addressed to the agent's own keeper
   * (`OWN_ACTIONS`). A step in replacing this very model (§9: `report-model`,
   * `answer-model`, `propose-model`) says what it was built from (`builtFrom`):
   * units the mind handed it, or datum ids.
   */
  readonly action: unknown;
  readonly why?: string;
  /** What it will bring back. Absent: the loop holds the least one, that something returns. */
  readonly expects?: Outcome;
}

export interface Model {
  /** What the model is, in words, for the log: the mind's rule is declared by it (Plone, 2026-11-19). */
  readonly name?: string;
  /** Forward: what follows of this entity from what was learned, through as many steps as it takes, where no guess says it by itself; null: nothing does. */
  follows?(question: Question): Conclusion | null;
  /** Backward: what this entity must be, by what was learned, for what happened to have happened; asked where nothing follows. */
  ledTo?(question: Question): Conclusion | null;
  /** Which of what was learned is better grounded here, where it says different things; null: the mind goes by what held most often lately. */
  weighs?(question: Dispute): Conclusion | null;
  /** What to do next, on an arrival; null: nothing to command. */
  propose?(context: Context): Proposal | null;
  /** What to do on a silence, since nothing may arrive to propose on. */
  proposeOnSilence?(silence: Silent): Proposal | null;
  /**
   * What it sent a model since it was last asked, and what came back, exactly as
   * sent and as returned, in order — given once (v0.4.1 §9). A model that thinks
   * with nothing outside itself has none to give. What it sends to is inside the
   * host, always (§9): whoever writes a model holds it to that.
   */
  exchanged?(): readonly Exchange[];
}

/**
 * What holds the place while it is empty: nothing is concluded and nothing is
 * commanded. The mind learns all the same, and expects by each guess as it stands.
 */
export const standingModel: Model = {
  name: "the standing model: it concludes nothing",
};
