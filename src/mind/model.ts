/**
 * What a model is to the mind: the part of the mind that computes, and the place
 * it takes.
 *
 * THE PLACE IS EMPTY, AND WHAT FILLS IT IS NOT DECIDED (Plone, 2026-12-22).
 * dil-core ships no model that thinks and favours no kind (protocol v0.4.1 §3):
 * it says what one is asked and what it may answer (`Model`), and whoever
 * deploys an agent chooses it: one that runs inside the host, and whose training
 * data has been examined and verified (§9, §11). Until then `standingModel` holds the place: the
 * loop runs, and nothing in it learns.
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
 * WHAT IS LEARNED IS THE STORE'S (protocol §6.6; Plone, 2026-12-22). A model is
 * a way of thinking; what the agent lived through is in `[data]` and `[event]`.
 * So what a model learns while the loop runs it says to write, and what it
 * keeps in itself is a working copy it can make again from the store: after a
 * restart, or in another model's place, it finds there all there is. And what it
 * writes can be read without it. The store is open to it at every moment it is
 * asked anything, before it expects included (`Situation.memory`, `history`).
 *
 * The model writes nothing and asks nothing itself, and acts on nothing: it
 * says what to expect, what to write, what to ask, what to do next, and the
 * mind does it through the loop's seams — so every write, question and command
 * is the mind's, and in `[event]`.
 */

import type { InfoUnit, ModField, Wait } from "../loop/types.js";
import type { Description } from "../loop/layers/t3.js";
import type { Exchange, RecordView, StoreView } from "../loop/layers/t5.js";
import type { OpenTags } from "../store/tags.js";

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

/** What the model expects to come back. */
export interface Expected {
  /** The value expected; undefined: the model makes no expectation, the standing one holds. */
  readonly value?: unknown;
  /** Which data the expectation is (`heldBy`, v0.3.5): units or datum ids; [] for none. */
  readonly heldBy?: readonly (InfoUnit | string)[];
}

/** What came back, now that it has. */
export interface Arrival extends Situation {
  readonly value: unknown;
  readonly unit: InfoUnit;
  /** Whether the expectation held. */
  readonly held: boolean;
  /** The value expected; undefined where a cast expected only that something return, or silence. */
  readonly expected: unknown;
  /**
   * Present where the return was compared with an expectation cast earlier for
   * it (`Proposal.expects`, §6.4) and not with what the model expects now: what
   * that one was. `silence`: nothing was expected to come, and this came.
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

/** A datum the model asks the mind to write, anew. */
export interface Write {
  readonly payload: unknown;
  /** Open tags, over the mind's own (`domain: mind`, `source: mind`, `kind`). */
  readonly tags?: OpenTags;
  /** What it was built from: units the mind handed it, or datum ids (v0.3.4). */
  readonly builtFrom: readonly (InfoUnit | string)[];
  /**
   * A handle the model keeps for the datum: the mind tells it the datum's id
   * (`acknowledge`) when the write comes back from the store, the cycle after.
   */
  readonly handle?: object;
}

/** What the mind hands the model to think or propose from. */
export interface Context extends Arrival {
  /** Why it is being asked: an expectation that failed, or an arrival to act on. */
  readonly on: "mismatch" | "arrival";
  /** What memory answered to what was asked, since it last thought: datum id → payload. */
  readonly recalled: readonly { readonly id: string; readonly unit: InfoUnit; readonly value: unknown }[];
}

/** What came of one act of thinking. */
export interface Thinking {
  readonly writes?: readonly Write[];
  /** Questions to memory, each a cue by the store's open tags (§9, tag F). */
  readonly asks?: readonly Description[];
}

/** What the mind hands the model to think from, on a silence. */
export interface SilentContext extends Silent {
  /** What memory answered, as `Context.recalled`. */
  readonly recalled: Context["recalled"];
}

/** What came of thinking on a silence: with what to do, since nothing may arrive to propose on. */
export interface SilentThinking extends Thinking {
  readonly command?: Proposal;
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
  /** Which data the expectation is, as `Expected.heldBy`. */
  readonly heldBy?: readonly (InfoUnit | string)[];
  /** What it was built from beside the action: units or datum ids. */
  readonly builtFrom?: readonly (InfoUnit | string)[];
}

/** What the model proposes the host do next. */
export interface Proposal {
  /**
   * An action for the region, or one addressed to the agent's own keeper
   * (`OWN_ACTIONS`). A step in replacing this very model (§9: `report-model`,
   * `answer-model`, `propose-model`) says what it was built from (`builtFrom`), as
   * a write does: units the mind handed it, or datum ids.
   */
  readonly action: unknown;
  readonly why?: string;
  /** What it will bring back. Absent: the loop holds the least one, that something returns. */
  readonly expects?: Outcome;
}

export interface Model {
  /** What the model is, in words, for the log: the mind's rule is declared by it (Plone, 2026-11-19). */
  readonly name?: string;
  /** What will come back for this situation, from what it has learned (INV-8: not from the answer). */
  expect(situation: Situation): Expected;
  /** What came back — for a model that learns from every return. */
  observe?(arrival: Arrival): readonly Write[];
  /** Revise itself on an expectation that failed. */
  think?(context: Context): Thinking | null;
  /** What did not come: every silence, as `observe` is shown every return. */
  silent?(silence: Silent): readonly Write[];
  /** Revise itself on a silence, as `think` does on a return that differs. */
  thinkOnSilence?(context: SilentContext): SilentThinking | null;
  /** What to do next; null: nothing to command. */
  propose?(context: Context): Proposal | null;
  /** A datum it asked to be written, with a handle, has come back: its id. */
  acknowledge?(handle: object, datumId: string): void;
  /**
   * What it sent a model since it was last asked, and what came back, exactly as
   * sent and as returned, in order — given once (v0.4.1 §9). A model that thinks
   * with nothing outside itself has none to give. What it sends to is inside the
   * host, always (§9): whoever writes a model holds it to that.
   */
  exchanged?(): readonly Exchange[];
}

/**
 * What holds the place while it is empty: nothing learned and nothing to say, so
 * the standing expectation holds — an entity returns what it returned last. A
 * mind with it behaves exactly as T5's reference law, `persistence`.
 */
export const standingModel: Model = {
  name: "the standing model: an entity returns what it returned last",
  expect: () => ({}),
};
