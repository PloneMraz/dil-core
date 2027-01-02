/**
 * What a model is to the mind: the part of the mind it reasons by, and the place
 * that part takes.
 *
 * WHO FILLS THE PLACE. dil-core favours no kind of model (protocol v0.4.1 §3): it
 * says what one is asked and what it may answer (`Model`), and whoever deploys an
 * agent chooses it: one that runs inside the host, and whose training data has been
 * examined and verified (§9, §11). Until one is set up the mind reasons by the standing
 * model (models/standing.ts; Plone, 2026-12-23): a short rule, carried with the
 * implementation, so that an agent is never without something to reason by.
 *
 * On a store one is given as files (`loadModel`, load.ts): the log names it by their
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
 * ONE MIND LEARNS AND REASONS (protocol §6.6; Plone, 2026-12-23). It learns by the
 * part of it that stays: it finds what repeats, guesses, is told by the region, counts
 * (learning.ts, finding.ts), the same way whatever model it has. It reasons by its
 * model, and by nothing else: from what was learned and what happened to what this
 * entity will return (`concludes`). The way there is the model's to find: from what one
 * guess says by itself; from weighing several that say different things; from one
 * thing put in the place of another it is like; through more steps than one; or back
 * from what happened to what must have been. The line between the two parts is there so
 * that a change of model changes neither what was learned nor how the agent learns.
 *
 * What it comes to is a conclusion, resting on guesses it names. The mind expects by
 * it, and never writes it down as learned. Where a guess says by itself what will come,
 * a model is to conclude something, however doubtful: otherwise the log says that no
 * conclusion was reached, and what had spoken. A model is not told how its conclusions
 * fare, and is given no reward. It is to keep nothing: asked the same again, it answers
 * the same.
 *
 * Commands are still the model's to propose (`propose`). That is to go: choosing an
 * action belongs to the part of the mind that stays (Plone, 2026-12-23; not built).
 * There it is handed more, the store to read among it. The model writes nothing and acts on nothing: what it proposes, the
 * mind does through the loop's seams, so every command is the mind's, in `[event]`.
 */

import type { InfoUnit, ModField, Wait } from "../loop/types.js";
import type { Exchange, RecordView, StoreView } from "../loop/layers/t5.js";
import type { Alike, Answered, Guess, Happening } from "./guess.js";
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
   * The agent's knowledge, `[data]`, to read (§9 *Reading memory*): by id, or by
   * its tags and when it came (`find`). What arrived in this cycle is not in it, so it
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
  /** The value expected; undefined where nothing was, or where a cast expected only that something return, or where silence was: `foreseen` then, and not `held`. */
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
 * What did not come (§6.4, "silence is an answer too"). The cycle before found it, and
 * the mind is told of it before anything that arrives in this one.
 */
export interface Silent extends Situation {
  /** Nothing was expected of it, and nothing failed (`Arrival.foreseen`). */
  readonly unforeseen?: true;
  /** The value expected; undefined where nothing was, or where it was only that something return. `entityId` is `way:outside` where that was the least expectation of an action. */
  readonly expected: unknown;
  /** Whether it was an expectation the mind cast that failed (`Proposal.expects`). */
  readonly cast: boolean;
  /** The record of its scar, or, where nothing was expected, of the line that says so, as `event:<seq>`: what a datum written from it was built from. */
  readonly record: string;
}

/** What the mind hands the model to propose from. */
export interface Context extends Arrival {
  /** Whether what came is what was expected to: an expectation that failed, or an arrival. */
  readonly on: "mismatch" | "arrival";
}

/** A guess of the mind's, or a prior that says one (priors.ts), and how often it held the latest times it would have spoken in what is remembered, or, of a guess where those are few, that it spoke before them, counted for this question: what the agent has met of it, and no mark for a model. Nothing met of it: held 0, failed 0. */
export interface Learned extends Guess, Tally {
  /** The datum it is. */
  readonly id: string;
  /** Of a guess that a thing comes, and that waits for it: how it was answered before what is shown in `happened`. By it is told how likely the thing is to come at all, and so how long it is waited for (guess.ts, `awaiting`). */
  readonly before?: Answered;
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
  /** What happened, oldest first: what returned, and what the agent did, or did not do, as `own act:<effector>` (decisions.ts, OWN_ACT_LAW); and, of a thing that has been silent, whether it came, as `coming:<the thing>` with true or false (COMING_LAW). It may be asked of that too. */
  readonly happened: readonly Happening[];
  /** All the agent has learned, what lately failed too, and what it was told beforehand that bears on what is asked. */
  readonly learned: readonly Learned[];
  readonly likenesses: readonly Likeness[];
}
/** What a model concludes the entity asked about will return, and from which guesses, priors and likenesses, by their ids. */
export interface Conclusion {
  readonly value: unknown;
  readonly from: readonly string[];
}

/** One time a thing was as it is, or was odd: what stood of every other thing by then, and what came nearer to it than to the next such time, so many cycles after it (before it, less than none). */
export interface Moment {
  readonly cycle: number;
  readonly odd: boolean;
  /** How many cycles after it are past, of those that may have brought something around it: what has not come by then may still. */
  readonly known: number;
  readonly stood: readonly { readonly of: string; readonly value: unknown }[];
  readonly around: readonly { readonly of: string; readonly value: unknown; readonly after: number }[];
}
/** What stays open before the mind (questions.ts): that this thing was so, against what was learned of it; and all the times it was looked for that are at hand. */
export interface Puzzle {
  readonly of: string;
  readonly came: unknown;
  readonly moments: readonly Moment[];
  readonly learned: readonly Learned[];
}
/**
 * How it may have been, each as likely as it is by what was seen; together they are not more than 1.
 * `causes`: why it was so: something stood so (`value`), or came at all (`came`), or a party that was not seen. `links`: of each thing tied to it (that it says this value, or that it comes), whether that needs
 * it, comes all the same, or comes at times by another way; and of what comes all the same, whether the two go by one party or each by its own round.
 */
export interface Accounts {
  readonly causes: readonly { readonly because: { readonly of: string; readonly value: unknown } | { readonly of: string; readonly came: true } | "unseen"; readonly likely: number }[];
  readonly links: readonly { readonly of: string; readonly value?: unknown; readonly came?: true; readonly needs: number; readonly anyway: number; readonly otherwise: number; readonly together: number }[];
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
   * An action for the region, `{ by: <an effector the host declared>, do: <what> }`
   * where it is done by one of these (§4), so that the mind learns from it; or one addressed to the agent's own keeper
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
  /**
   * What this entity will return, reasoned from what was learned and what was given; null:
   * nothing of either bears on it. Where a guess it was shown says so by itself, null leaves
   * unsaid what the agent knows, and the log says that nothing was concluded.
   */
  concludes(question: Question): Conclusion | null;
  /** How what stays open may have come about: imagined, held to nothing, and never evidence. Absent: this model imagines nothing. */
  accounts?(puzzle: Puzzle): Accounts;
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
