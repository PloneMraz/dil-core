/**
 * T5 — Temporal Expectation (protocol §6.3; stage 4d).
 *
 * Builds an Expectation per entity and emits a signed PredErr. This is where
 * resistance (E2) becomes information: a mismatch between what was predicted and
 * what the region returned enters as a signed PredErr — the precursor of a
 * ResistEvent (the cycle driver decides whether it holds into a scar, 4e).
 *
 * Update law (DECIDE@IMPL, declared): persistence by default — predict the most
 * recent observation for the entity — and host-declarable through `PredictRule`.
 * This satisfies C2: against a stable entity the prediction matches and PredErr
 * falls to zero with repetition. State accrues per entity across cycles (INV-5);
 * the window is bounded by BASELINE_WINDOW and confidence ramps over
 * SUFFICIENT_RECURRENCE.
 *
 * WHY THE RULE IS A SEAM. §9 makes the store the seat of experience — "the self
 * accrues from scars" — and §10 requires a private store to carry the
 * resistance-retrieval channel. The channel is the record's view, handed to
 * the rule every cycle (`RecordView`, v0.3.9): an open link, never a switch. A
 * rule may read the `[event]` log through it and answer "what did the region
 * give, last time, here"; see `loop/recollection.ts`.
 *
 * WHICH SLOT THE RECORD ENTERS, AND WHY IT MATTERS. The record supplies the
 * EXPECTATION; the region supplies the OBSERVATION. It must not be the other way
 * round. `recurrence` counts observations, and §13.4 reads a climbing
 * confidence-with-recurrence as the signature that separates an accruing self
 * from "a reloading impostor [that] cannot make either climb". Let recollections
 * in through the observation slot and an agent inflates its own confidence by
 * re-reading its own log — becoming precisely the impostor that signature exists
 * to catch. Through the expectation slot nothing of the sort is possible: only
 * what the region returned ever enters the window.
 *
 * THE FIELD (INV-7). T5 reads `exploration`: how long a baseline it keeps —
 * exploring keeps less, consolidating more; the declared BASELINE_WINDOW at
 * NEUTRAL. What is accrued is kept whole; the field shifts only how much of it
 * is read. It does NOT read the field into confidence: §13.4 reads a confidence
 * that fails to rise with recurrence as the reloading signature, so a field
 * that slowed or lowered it would make an accruing loop read as a faked one
 * (store/decisions.ts FIT_FLOOR). It votes `alertness` from what only it sees:
 * the share of this cycle's entities whose return did not match.
 */

import type { ContributeFn, HoldsUnits, LayerSpec, Snapshottable } from "../layer.js";
import type { Expectation, InfoUnit, ModField, PredErr, Predicted, StandingExpectation, Wait } from "../types.js";
import type { BoundInfo } from "./t4.js";
import { BODY_CHANNEL, answered, isNoReturn, type BodyWord, type ReportedAct } from "../acts.js";
import { STORE_CHANNEL, storeQuery, type Description } from "./t3.js";
import type { Missed, MissingRule, Silence, SilenceMeans, SilenceRule } from "./silence.js";
import { tryArrival, tryMissing, tryClosing, trySilences, type TrialAnswer, type TrialViews } from "./trial.js";
import type { OpenTags, TaggedDatum } from "../../store/tags.js";
import type { SeqRecord } from "../../store/event-log.js";
import type { Cycles } from "../../store/tag-index.js";
import type { EffectorDeclared } from "../../store/resist-event.js";
import type { BridgeStanding, Thinker } from "../../store/held-model.js";
import { BASELINE_WINDOW, EXPECTATION_UPDATE_LAW, OWN_CHANNEL, SUFFICIENT_RECURRENCE } from "../decisions.js";
import { ALERTNESS, EXPLORATION, axis, castVotes, falling, shiftedCount } from "../field.js";

export interface T5Result {
  readonly entity_id: string;
  readonly expectation: Expectation;
  readonly predErr: PredErr;
  /** The cast this return was compared with, where one stood waiting for it (v0.4.0 §6.4). */
  readonly cast?: number;
  /** Silence was what was expected, and this came (§6.4). */
  readonly silence?: true;
  /** Nothing the rule holds said what would come: nothing was expected, and so nothing failed (v0.4.1 §6.6, `Unforeseen`). */
  readonly unforeseen?: true;
  /** Where it was not foreseen: the data that had said what would come, where the rule came to no conclusion (`Unforeseen.unconcluded`). */
  readonly unconcluded?: readonly string[];
  /** It was met for the first time, and the store held nothing of it: that it came at all is the mismatch (§5). */
  readonly neverMet?: true;
}

/**
 * An expectation the rule casts to wait for its return (v0.4.0 §6.4). `of`: the
 * entity it is about, which need not be the one in front of the rule — dark
 * cloud is seen, and rain is expected. `predicted`: the unit expected, `any`
 * (something returns) or `none` (silence). `wait`: how long it stands; the
 * declared default where the rule names none. `with`: an action the mind
 * commands in the same act — the expectation is born with it, and the action is
 * recorded as a test from T5. `heldBy`: the held data the expectation is, as
 * for `Expecting`. `builtFrom`: the data it was built from.
 */
export interface Cast {
  readonly of: string;
  readonly predicted: Predicted;
  readonly wait?: Wait;
  readonly with?: unknown;
  readonly heldBy?: readonly (InfoUnit | string)[];
  readonly builtFrom?: readonly (InfoUnit | string)[];
}

/** A cast as T5 hands it to the driver: with the emission it was born with, where an action was commanded. */
export interface CastMade extends Cast {
  readonly emitted?: RegionTest;
}

/** Casting an expectation to wait for its return. */
export type ExpectFn = (cast: Cast) => void;

/**
 * The rule's read-only view of `[data]`, for one cycle (v0.3.7 §9, "Reading
 * memory"). The whole store is the agent's memory, and what the mind computes
 * from it may take from `[data]` directly: `ask` answers a cycle later and runs every
 * layer; `read` returns a datum as `[data]` holds it, in the cycle. Memory
 * alone: a datum admitted in the cycle reading is met in it, not recalled, and
 * is not returned — nor is anything written in the cycle, which the driver takes
 * after the pass. Each read is recorded in `[event]`, one `read` line for each
 * purpose. `idOf` names the datum an observation unit came from, so the rule can
 * read it in a later cycle by its id. `find` reads by what a datum is: every
 * datum that carries the cue, as `ask` matches one (its open tags, and
 * `provenance`), the latest to enter first, at most `limit`; and by when, where
 * `cycles` is given: of the data that bear the mark of those cycles. Without it a rule
 * that wrote none of what memory holds could not reach it: it knows no id. What was
 * looked for is recorded with what was read.
 */
export interface StoreView {
  read(datumId: string, purpose: string): TaggedDatum | undefined;
  find(cue: Description, purpose: string, limit?: number, cycles?: Cycles): readonly Found[];
  idOf(unit: InfoUnit): string | undefined;
}

/** What `StoreView.find` returns: a datum as `[data]` holds it, and its id. */
export interface Found {
  readonly id: string;
  readonly datum: TaggedDatum;
}

/**
 * The rule's read-only view of `[event]`, for one cycle (v0.3.9 §9, "Reading the
 * record"). The whole store is the agent's memory; `[data]` is its knowledge and
 * `[event]` its history, the record of what happened, which the agent reads and never alters.
 * The link is open: the driver hands it to the rule every cycle, and whether to
 * read is the rule's. Each way of reading goes back from a place in the chain
 * (`from`; by default `before`, the newest record before the cycle that reads),
 * through at most `scan` records, and returns at most `limit`. The bound is on
 * one read, never on the reach (v0.4.0 §9): a read may begin at any place the
 * log held before the cycle, so by reading again from `from - scan` the rule
 * reaches any record of its history, back to the first. The ways of reading: `recent`, every record; `about`, the records of one datum (its
 * entry, its moves, its revisions, the lines it left, and for a cycle datum its
 * seal and the lines of its cycle); `scars`, the scars recorded against one
 * resistance source; `cycles`, the seals of the latest cycles — what each
 * admitted, emitted and wrote — so what happened is read cycle by cycle without
 * every line between. What it returns is what was read: each is recorded in
 * `[event]`, one `read-record` line for each purpose, by its place in the chain
 * (`seq`). What the agent learns from it it writes to `[data]`, naming a record
 * read among what the datum was built from as `event:<seq>`.
 */
export interface RecordView {
  /** How many records the log held before the cycle that reads: where a read begins by default. */
  readonly before: number;
  /** How many records one read goes back through, at most. */
  readonly scan: number;
  recent(purpose: string, limit?: number, from?: number): readonly SeqRecord[];
  about(datumId: string, purpose: string, limit?: number, from?: number): readonly SeqRecord[];
  scars(sourceId: string, purpose: string, limit?: number, from?: number): readonly SeqRecord[];
  cycles(purpose: string, limit?: number, from?: number): readonly SeqRecord[];
}

export interface T5Input {
  readonly bound: readonly BoundInfo[];
  /** What the region says is there this cycle, from the driver, where the host says (`T7Input.present`): what is not is not silent. */
  readonly present?: ReadonlySet<string>;
  /** The datum an observation is, from the driver. */
  readonly idOf?: (unit: InfoUnit) => string | undefined;
  /** The cycle's view of `[data]`, from the driver (v0.3.7). */
  readonly view?: StoreView;
  /** The cycle's view of `[event]`, from the driver (v0.3.9). */
  readonly record?: RecordView;
  /**
   * True while the mind is stopped (v0.4.0 §6.5): "No expectation is formed,
   * and no other rule MAY stand in for the mind's." What arrives is still kept
   * in each entity's window, as what arrived; the rule is not asked.
   */
  readonly mindStopped?: boolean;
  /**
   * The expectations that stand for an entity, waiting for its return (v0.4.0
   * §6.4), from the driver: what returns for one of them is compared with it.
   */
  readonly standing?: readonly StandingExpectation[];
  /**
   * Whether the store held anything of an entity before this cycle, from the
   * driver. Of one it holds nothing of, and that never came before, the
   * standing expectation is that nothing arrives (§5): its first return is a
   * mismatch (`NEVER_MET_LAW`). Absent where T5 is run outside a cycle and there
   * is no store to ask: then nothing is said of it.
   */
  readonly holds?: (entity: string) => boolean;
  /** What the cycle before found silent, from its record (§6.4, `silence.ts`): told to a rule that hears it. */
  readonly silences?: readonly Silence[];
  /** The effectors the host declared, and what each can do (v0.4.1 §4), from the driver. */
  readonly effectors?: readonly EffectorDeclared[];
  /**
   * What the body reported it did since the cycle before, with whose act T2 told each
   * to be (loop/acts.ts). Absent where no report was taken in, the senses being
   * stopped: that nothing was done is then not known.
   */
  readonly acts?: readonly ReportedAct[];
  /** The views of the store for a model on trial beside the rule (v0.4.1 §9): its own, so that its reads are not the mind's. */
  readonly trial?: TrialViews;
}

export interface T5Output {
  readonly results: readonly T5Result[];
  /** What the rule wrote this cycle, in order; the driver takes each into `[data]` (v0.3.3). */
  readonly writes?: readonly WriteRequest[];
  /** The actions the rule pushed to the region as tests this cycle, in order (§6.4). */
  readonly tests?: readonly unknown[];
  /** What the rule sent its model and what came back this cycle, in order (v0.4.0 §9). */
  readonly exchanges?: readonly Exchange[];
  /** The expectations the rule cast this cycle, in order (v0.4.0 §6.4); the driver holds them while they wait. */
  readonly casts?: readonly CastMade[];
  /** The casts whose return came this cycle, by the place of their record. */
  readonly met?: readonly number[];
  /** The collisions the rule was told of and did not think on, as it said (`PassOver`). */
  readonly passedOver?: readonly PassOver[];
  /** What it had left before, and thought on now. */
  readonly takenUp?: readonly TakenUp[];
  /** How steep what came, or was thought on, now stands before the mind. */
  readonly steep?: readonly Steep[];
  /** The silences the rule was told of, by the place of their scars: records it read. */
  readonly heard?: readonly number[];
  /** What the rule expected of each thing that did not come (`silence.ts`), with how much was accrued of it: T7 sets its silence beside that. Absent: the rule does not say, and what was last expected stands. */
  readonly missing?: readonly (Missed & { readonly confidence: number; readonly recurrence: number })[];
  /** What a model on trial answered, given what the rule was given (v0.4.1 §9). Nothing of it goes anywhere but the log. */
  readonly tried?: readonly TrialAnswer[];
}

export interface T5Options {
  readonly baselineWindow?: number;
  readonly sufficientRecurrence?: number;
  /** The declared update law. Defaults to `persistence`. */
  readonly predict?: PredictRule;
  /**
   * What the rule is, said in words for the log (Plone, 2026-11-19), where the
   * rule does not say it itself (`namedRule`). The manifest declares the law
   * that governed the run, never the one a decisions file would have.
   */
  readonly law?: string;
}

/** A rule that says what it is: the words the log declares it by (`lawOf`). */
export function namedRule(law: string, rule: PredictRule): PredictRule {
  const named: PredictRule = (...args) => rule(...args);
  return Object.assign(
    named,
    { law },
    rule.onSilence !== undefined ? { onSilence: rule.onSilence } : {},
    rule.ofMissing !== undefined ? { ofMissing: rule.ofMissing } : {},
    rule.onClose !== undefined ? { onClose: rule.onClose } : {},
    rule.thinksWith !== undefined ? { thinksWith: rule.thinksWith } : {},
    rule.bridges !== undefined ? { bridges: rule.bridges } : {},
  );
}

/**
 * The update law a rule is, in words: the reference law's declaration for
 * `persistence`, what a named rule says of itself, and otherwise that its
 * builder gave a rule and did not name it — never the reference law's words for
 * a rule that is not it.
 */
export function lawOf(rule: PredictRule | undefined): string {
  if (rule === undefined || rule === persistence) return EXPECTATION_UPDATE_LAW;
  return typeof rule.law === "string" && rule.law.length > 0 ? rule.law : "a rule its builder gave and did not name (T5Options.law, namedRule)";
}

/**
 * What thinks where a rule stands (v0.4.1 §9, "Replacing the model"): null where
 * the place is empty and this codebase's own standing law holds it; what the rule
 * says it thinks with; and otherwise the rule itself, which nothing fixes.
 */
export function thinkerOf(rule: PredictRule | undefined): Thinker | null {
  if (rule === undefined || rule === persistence) return null;
  return rule.thinksWith !== undefined ? rule.thinksWith : { name: lawOf(rule) };
}

/**
 * Builds the expectation for one entity (DECIDE@IMPL, host-declared).
 *
 * It receives the entity, the accrued window for that entity, and this cycle's
 * observation. It MUST NOT read the observation's content as the answer: that is
 * what it is being asked to predict, and using it would make the prediction
 * error self-scoring (INV-8). It may read the observation to identify WHICH
 * situation is being predicted — that is the question, not the answer.
 *
 * It also receives `contribute`, the up-channel into the field (INV-7), bound to
 * T5. **Why a rule needs it.** Where the mind thinks with a model, the model is
 * the only thing that reads the situation closely enough to say anything about
 * it, and a rule is not a layer: without this it can form an expectation and can
 * report nothing, so its reading of its own situation is computed and thrown away.
 * Measured on a live host, the field held two constants and three quantities
 * that went flat by cycle 8 — it had almost no context to compose from, and the
 * one thing that knew any was on the far side of this seam.
 *
 * A rule that has nothing to report omits the parameter.
 *
 * And it receives `ask`, the store query, issued from T5. **Why a rule needs
 * it.** The rule is where the thinking is, and thinking that meets a problem goes
 * to memory for what bears on it: the rule chooses what to read, and the store is
 * not poured into it. §6.4 gives the means — "emission is a lateral capability
 * any layer MAY invoke: when a layer's own work requires pushing to the region —
 * to obtain what it lacks" — and names the query among the emissions a layer
 * already presupposes. Before this, only T3 could ask, and only about what had
 * just arrived; the part of the loop that knew what it was missing could not.
 *
 * `ask` takes a cue — the open-tag pairs to match (§9, tag F) — and can emit
 * nothing but a query. Reading memory is the rule's; acting on the region is
 * not, and an expectation never becomes a choice. The query is an emission like
 * any other: register ↔, one activity record naming T5 as its issuing layer, and
 * its answer arrives at T1 next cycle and runs every layer, so what the rule
 * read is in the trace. Nothing counts or limits how often a rule asks.
 *
 * And it receives `write`, the one way the rule's product enters the store
 * (v0.3.3). **Why a rule needs it.** Where the thinking is a model, what it
 * makes — a program predicting the region, say — is data, and data that is not
 * in `[data]` cannot be recalled, snapshotted, or read back by a third party.
 * `write` without a `datumId` writes a datum anew: it enters at `nascent`,
 * bearing this cycle's mark. With a `datumId` it revises a datum already held:
 * the content changes, the provenance does not, and a `revision` line is
 * recorded. Either way the datum arrives at T1 next cycle, is classified
 * SELF_WRITTEN at T2, and runs every layer. The driver does the admitting and
 * the recording; the rule only says what to write.
 *
 * And it receives `test`, the emission §6.4 names as T5's own: "an action that
 * pushes to the region to see whether the return matches the Expectation just
 * built". **Why a rule needs it.** Where the thinking is a model, working out the
 * region is not only predicting what comes back but deciding what to try next,
 * so that the return can meet the expectation. The rule thinks; it does not act:
 * `test` records the action as an emission from T5 (register ↔, one activity
 * record naming T5), and the action reaches the region only if the host has
 * effectors to carry it out — dil-core has none, and records it. It is readable by T2
 * next cycle, like every lateral emission. `CycleResult.tests` hands the cycle's
 * tests to the host.
 *
 * It returns the expected unit, or the expected unit with the held data it is
 * (`Expecting`, v0.3.5). **Why a rule needs to say that.** When an expectation
 * mismatches, every datum that met the mismatch is scarred (§9): the return,
 * and the datum the expectation is. A rule that returns a unit it took from its
 * window — persistence does — needs to say nothing, since the driver knows which
 * datum that unit came from. A rule that makes its expectation anew — by running
 * a program it wrote, say — is the only thing that knows which datum it ran, so
 * it names it: `heldBy`, units or datum ids, `[]` for nothing held.
 *
 * And it receives `field`, the cycle's GLOB-MOD (INV-7), read-only background
 * like every layer's. **Why a rule needs it.** The rule is where the thinking
 * is, and thinking is conditioned by the field as every layer's reading is —
 * how alert to mismatch, how far to explore: "same data plus a different field
 * yields different meaning". A rule that does not read it omits the parameter.
 *
 * And it receives `read`, the cycle's view of `[data]` (`StoreView`, v0.3.7):
 * what the mind computes from, it may read from its memory directly, each read
 * recorded. A rule that does not read omits the parameter.
 *
 * And it receives `record`, the cycle's view of `[event]` (`RecordView`,
 * v0.3.9): the record of what happened, open to it every cycle, each read
 * recorded. A rule that does not read the record omits the parameter.
 *
 * And it receives `expect` (v0.4.0 §6.4; Plone, 2026-11-15). **Why a rule needs
 * it.** What the rule returns is an expectation of the entity in front of it,
 * compared in the cycle. But the mind expects more than that: what an action it
 * commands will bring back, and what follows from what it sees — of another
 * entity, at a later cycle. `expect` casts such an expectation to wait: it
 * stands until its return comes or its wait has passed, and no return within
 * the wait is a mismatch by absence, unless silence is what was predicted. With
 * `with`, the action is commanded in the same act. One expectation stands for
 * an entity at a time: a cast for an entity that has one revises it.
 *
 * And it receives `stood`: the expectation cast earlier that this return is
 * compared with, where one stood for the entity. What the rule returns is then
 * not used: the expectation was already made, and the rule must know which it
 * was to know whether it failed. For a thing never met it is `"none"`, cast by
 * no one: where the store holds nothing, that nothing arrives is what stands (§5).
 *
 * And it receives `passOver`, to say which collision, or which return it had not
 * foreseen, it was told of and did not think on. A rule that thinks a bounded number
 * of times a cycle leaves some, and the scar alone does not tell which: the cycle's
 * record then says it. And `takeUp`, to say that one left before was thought on now:
 * from the two, a mind that starts again knows what still waits.
 *
 * And it receives `effectors`, what the host declared the agent can act by and what
 * each can do (v0.4.1 §4). **Why a rule needs it.** To know that it did nothing, it
 * must know what it could have done. And `body`, what the body reported it did since
 * the cycle before, whose act T2 told each to be, and which commands it has not
 * answered; undefined where no report was taken in. A report of the agent's own act is
 * no return: it meets what stood for it in silence, and no rule is asked of it. One
 * that is not, the hand that did otherwise or was moved by another, is.
 *
 * A rule that hears silences (`onSilence`) is told, before the cycle's arrivals,
 * what the cycle before found silent: a silence arrives as nothing, so no call
 * of the rule itself could carry it (`silence.ts`). And one that says so (`ofMissing`)
 * is asked, after them, what it expected of each thing that did not come. Of a rule that
 * does not, what it last expected of a thing goes on standing.
 */
export type PredictRule = ((
  entityId: string,
  window: readonly InfoUnit[],
  observed: InfoUnit,
  contribute: ContributeFn,
  ask: AskFn,
  write: WriteFn,
  test?: TestFn,
  field?: ModField,
  read?: StoreView,
  record?: RecordView,
  said?: ExchangeFn,
  expect?: ExpectFn,
  stood?: Predicted,
  passOver?: PassOverFn,
  takeUp?: TakeUpFn,
  effectors?: readonly EffectorDeclared[],
  body?: BodyWord,
) => InfoUnit | Expecting | ExpectingSilence | Unforeseen) & {
  /** What the rule is, in words, for the log (`namedRule`, `lawOf`; Plone, 2026-11-19). */
  readonly law?: string;
  /** Told of what the cycle before found silent; absent: the rule does not hear silences. */
  readonly onSilence?: SilenceRule;
  /** Asked, after the cycle's arrivals, what it expected of what did not come. */
  readonly ofMissing?: MissingRule;
  /** Asked when the cycle's arrivals are over (`ClosingRule`). */
  readonly onClose?: ClosingRule;
  /** The model it thinks with, and what that is held to; null: none, the place is empty (v0.4.1 §9). */
  readonly thinksWith?: Thinker | null;
  /** The bridges of thought's it reads the store again by (§6.6). */
  readonly bridges?: readonly BridgeStanding[];
};

/**
 * What the mind sent a model it thinks with, and what came back, exactly as it was
 * (v0.4.1 §9, "What leaves the store"). `to` is the model's address and `model`
 * its name there. The model is inside the host (§9), and so is the address: a
 * log that shows another does not pass. The driver records each: a layer does
 * not write the log.
 */
export interface Exchange {
  readonly to: string;
  readonly model?: string;
  readonly sent: unknown;
  readonly returned: unknown;
}

/** The rule's telling of an exchange with its model. */
export type ExchangeFn = (exchange: Exchange) => void;

/** What the mind was told of and did not think on: a return (`unit`), or a silence (`scar`, the place of its record). */
export interface PassOver {
  readonly entity_id: string;
  readonly unit?: InfoUnit;
  readonly scar?: number;
  /**
   * It draws no thought: it came but once, or nothing in it stands steep (`not-steep`); or the silences the model is asked of in a cycle were spent (`allowance`); or a silence that goes on, thought on when
   * it began; or what failed was a conclusion, and what was learned had foreseen what came.
   */
  readonly why: "allowance" | "not-steep" | "thought-on-before" | "learned-already";
  /** Nothing learned had foreseen it: no collision, and left all the same. */
  readonly unforeseen?: true;
}

/** The rule's saying so. */
export type PassOverFn = (passed: PassOver) => void;

/** A return left without a thought before, and thought on now: the thing, and the datum. */
export interface TakenUp {
  readonly entity_id: string;
  readonly datum: string;
  readonly unforeseen?: true;
}

/** The rule's saying so: the last parameter of `PredictRule`. */
export type TakeUpFn = (taken: TakenUp) => void;

/**
 * How steep a thing stands before the mind (mind/slope.ts): what came of it that is neither accounted for nor thought on, in
 * doublings (`slope`), and the datum or record at which it is to be thought on (`of`; absent where it is flat). It is the sum of how odd what came was at the most (`odd`; `now`: what is
 * left of that once its usual returns since are taken from it) and of what was not looked at (`unseen`). `looked`: with how many of its returns at hand it was last thought on.
 */
export interface Steep {
  readonly entity: string;
  readonly of?: string;
  readonly slope: number;
  readonly odd: number;
  readonly now: number;
  readonly unseen: number;
  readonly looked: number;
  /** The data or records of what came against something learned since it was last thought on, and was odd by itself; absent: none. */
  readonly against?: readonly string[];
}
/** Asked once a cycle, when all that came has and what did not is known: the mind thinks here, and says how steep what came now stands. */
export type ClosingRule = (means: SilenceMeans) => readonly Steep[];

/** An action pushed to the region to test an expectation (§6.4). It emits nothing else. */
export type TestFn = (action: unknown) => void;

/** The emission a test is recorded as: an action for the region, from T5. */
export interface RegionTest {
  readonly kind: "test";
  readonly action: unknown;
}

/** The channels by which the agent's own store, its keeper and its body speak: nothing that came by one is owed again. */
export const INWARD: ReadonlySet<unknown> = new Set([STORE_CHANNEL, OWN_CHANNEL, BODY_CHANNEL]);

/** The physical channel a unit arrived on (T3 types it into the content). */
function channelOf(unit: InfoUnit | null): unknown {
  if (unit === null) return undefined;
  const content = unit.content as { channel?: unknown } | null;
  return content !== null && typeof content === "object" ? content.channel : undefined;
}

export function regionTest(action: unknown): RegionTest {
  return { kind: "test", action };
}

/** What an emission commands, where it is a test of T5's; undefined: it is none. */
export function testedAct(emitted: unknown): unknown {
  const e = emitted as { readonly kind?: unknown; readonly action?: unknown } | null | undefined;
  return e !== null && typeof e === "object" && e.kind === "test" ? e.action : undefined;
}

/** An expectation, with the held data it is (v0.3.5 §6.1). */
export interface Expecting {
  readonly predicted: InfoUnit;
  readonly heldBy: readonly (InfoUnit | string)[];
}

/** An expectation that it would not come, with the held data it is: its coming is the mismatch (§6.4). */
export interface ExpectingSilence {
  readonly predicted: "none";
  readonly heldBy: readonly (InfoUnit | string)[];
}

/**
 * What a rule returns where nothing it holds says what will come of a thing met
 * before (v0.4.1 §6.6): the arrival was not foreseen. Nothing was expected, so
 * nothing held or failed: no scar, no vote, and a line in the log that says so. It
 * is not the same as silence predicted (`none`), where a return is the mismatch;
 * and that is what stands for a thing never met, whatever a rule returns
 * (`NEVER_MET_LAW`).
 */
export interface Unforeseen {
  readonly unforeseen: true;
  /**
   * Something the agent has learned had said what would come, and the mind, reasoning
   * by its model, came to no conclusion it could expect by (§6.6): which data spoke,
   * by id. Nothing was expected all the same: the gap is not filled in another way.
   */
  readonly unconcluded?: readonly string[];
}

function isUnforeseen(out: InfoUnit | Expecting | ExpectingSilence | Unforeseen): out is Unforeseen {
  return (out as Unforeseen).unforeseen === true;
}

function isExpecting(out: InfoUnit | Expecting | ExpectingSilence): out is Expecting | ExpectingSilence {
  return (out as Expecting).heldBy !== undefined && (out as Expecting).predicted !== undefined;
}

/** A store query from the rule, by cue (§6.4, §9). It emits nothing else. */
export type AskFn = (cue: Description) => void;

/** What the rule asks to be written: a datum anew, or a revision of one it holds. */
export interface WriteRequest {
  /** The datum to revise; absent to write one anew. */
  readonly datumId?: string;
  readonly payload: unknown;
  /** Required for a datum written anew; for a revision, replaces its open tags when given. */
  readonly open?: OpenTags;
  /**
   * What it was built from (v0.3.4 §9): the observations the rule drew on — units
   * from its window or the one in front of it — and data it recalled, by id. The
   * driver records the ids, never the content. An empty list says nothing held
   * in the store went into it.
   */
  readonly builtFrom: readonly (InfoUnit | string)[];
}

/** Writing from the rule into `[data]`, through the driver (v0.3.3). */
export type WriteFn = (request: WriteRequest) => void;

/**
 * The reference update law: predict the most recent observation, or the
 * observation itself when the entity is fresh.
 *
 * Stays the default, so a host that declares no rule behaves exactly as before.
 */
export const persistence: PredictRule = (_entityId, window, observed) =>
  window.length > 0 ? window[window.length - 1]! : observed;

/** The entity a unit names, as T3 typed it into the content (T4 binds a first sighting as a stranger). */
function namedIn(unit: InfoUnit): string | undefined {
  const value = (unit.content as { value?: unknown } | null)?.value;
  const entity = value !== null && typeof value === "object" ? (value as { entity?: unknown }).entity : undefined;
  return typeof entity === "string" ? entity : undefined;
}

/**
 * What a standing expectation predicted, as a unit (INV-4): the unit it named,
 * or — for `any` and `none` — one saying so, in the frame of what it is set
 * against.
 */
export function predictedUnit(of: string, predicted: Predicted, frame: InfoUnit["ref_frame"], t: number, channel?: unknown): InfoUnit {
  if (typeof predicted !== "string") return predicted;
  // The channel the return came by, where one did: what T7 keeps of the entity says how it returns.
  return { content: { expected: predicted === "any" ? "a return" : "silence", of, ...(typeof channel === "string" ? { channel } : {}) }, ref_frame: frame, t };
}

/**
 * A predicted unit set beside the return it waited for. A cast is made before
 * its return, and may not know by which channel or in what form it will come:
 * what it leaves unsaid is taken as it came, and what it says is compared.
 */
function setBeside(predicted: InfoUnit, observed: InfoUnit): InfoUnit {
  const isRecord = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
  if (!isRecord(predicted.content) || !isRecord(observed.content)) return predicted;
  return { ...predicted, content: { ...observed.content, ...predicted.content } };
}

function contentEqual(a: InfoUnit, b: InfoUnit): boolean {
  return JSON.stringify(a.content) === JSON.stringify(b.content);
}

export function createT5(opts: T5Options = {}): LayerSpec<T5Input, T5Output> & Snapshottable & HoldsUnits {
  const windowSize = opts.baselineWindow ?? BASELINE_WINDOW;
  const recurrence = opts.sufficientRecurrence ?? SUFFICIENT_RECURRENCE;
  const predict = opts.predict ?? persistence;

  // Accruing per-entity state (INV-5): accumulated, never reloaded.
  const windows = new Map<string, InfoUnit[]>();
  const counts = new Map<string, number>();
  /** Another rule, tried beside the one in place (v0.4.1 §9, "Replacing the model"). */
  let beside: PredictRule | null = null;

  return {
    index: 5,
    consumes: [2, 4],
    inEffect: { BASELINE_WINDOW: windowSize, SUFFICIENT_RECURRENCE: recurrence, EXPECTATION_UPDATE_LAW: opts.law ?? lawOf(opts.predict) },
    thinksWith: thinkerOf(opts.predict),
    bridges: opts.predict?.bridges ?? [],
    tryBeside(rule) {
      beside = rule;
    },
    // §9 snapshot surface (recovery-only restore; see Snapshottable).
    snapshot: () => ({ windows: [...windows.entries()], counts: [...counts.entries()] }),
    restore(state: unknown): void {
      const s = state as { windows: [string, InfoUnit[]][]; counts: [string, number][] };
      windows.clear();
      for (const [k, v] of s.windows) windows.set(k, v);
      counts.clear();
      for (const [k, v] of s.counts) counts.set(k, v);
    },
    heldUnits: () => windows.entries(),
    process(input, field, emit, contribute): T5Output {
      // What the agent did itself, as its body reports it, is no return: nothing is
      // expected of it, and nothing resisted in it (INV-6).
      const answers = answered(input.acts ?? [], input.standing ?? []);
      const body: BodyWord | undefined = input.acts !== undefined ? { acts: input.acts, unsaid: answers.unsaid } : undefined;
      const noReturn = new Set((input.acts ?? []).filter(isNoReturn).map((a) => a.datum));
      const bound = noReturn.size === 0 ? input.bound : input.bound.filter((b) => !noReturn.has(input.idOf?.(b.unit) ?? ""));
      if (input.mindStopped) {
        // The mind is stopped: nothing expects. No rule is asked — not the
        // declared one, and not the reference one in its place. What arrived
        // is accrued as what arrived, for the mind to find when it runs again.
        for (const b of bound) {
          const nextWindow = [...(windows.get(b.entity_id) ?? []), b.unit];
          while (nextWindow.length > windowSize * 2) nextWindow.shift();
          windows.set(b.entity_id, nextWindow);
          counts.set(b.entity_id, (counts.get(b.entity_id) ?? 0) + 1);
        }
        return { results: [] };
      }
      // The field's reading of this cycle's thresholds (INV-7, down-channel).
      const windowNow = shiftedCount(windowSize, falling(axis(field, EXPLORATION)));
      // The rule's road outward: a query to the store, issued from T5.
      const ask: AskFn = (cue) => emit(storeQuery(cue));
      // And its road into the store: what it writes, handed to the driver.
      const writes: WriteRequest[] = [];
      const write: WriteFn = (request) => {
        writes.push(request);
      };
      // And its road to the region: a test, recorded from T5 (§6.4).
      const exchanges: Exchange[] = [];
      const said: ExchangeFn = (exchange) => {
        exchanges.push(exchange);
      };
      const tests: unknown[] = [];
      const test: TestFn = (action) => {
        tests.push(action);
        emit(regionTest(action));
      };
      // And what it casts to wait: an expectation of what follows from what it
      // sees, or of what an action it commands in the same act will bring back.
      const casts: CastMade[] = [];
      const expect: ExpectFn = (cast) => {
        if (cast.with === undefined) {
          casts.push(cast);
          return;
        }
        const emitted = regionTest(cast.with);
        tests.push(cast.with);
        emit(emitted);
        casts.push({ ...cast, emitted });
      };
      const met: number[] = [...answers.by].filter(([datum]) => noReturn.has(datum)).map(([, s]) => s.id);
      const metNow = new Set<string>();
      // What the cycle before found silent, told before anything that arrived.
      const heard: number[] = [];
      const passedOver: PassOver[] = [];
      const passOver: PassOverFn = (p) => {
        passedOver.push(p);
      };
      const takenUp: TakenUp[] = [];
      const takeUp: TakeUpFn = (x) => {
        takenUp.push(x);
      };
      const windowOf = (entityId: string): readonly InfoUnit[] => (windows.get(entityId) ?? []).slice(-windowNow);
      const means: SilenceMeans = {
        contribute, ask, write, test, field, said, expect, passOver, takeUp,
        ...(input.effectors !== undefined ? { effectors: input.effectors } : {}),
        ...(body !== undefined ? { body } : {}),
        ...(input.view !== undefined ? { read: input.view } : {}),
        ...(input.record !== undefined ? { record: input.record } : {}),
        window: windowOf,
      };
      if (predict.onSilence !== undefined && input.silences !== undefined && input.silences.length > 0) {
        for (const s of input.silences) heard.push(s.scar);
        predict.onSilence(input.silences, means);
      }
      const tried: TrialAnswer[] = [];
      if (beside !== null && input.silences !== undefined) {
        const answer = trySilences(beside, input.silences, windowOf, field, input.trial ?? {}, input.effectors, body);
        if (answer !== null) tried.push(answer);
      }
      const results = bound.map((b): T5Result => {
        const id = b.entity_id;
        const observed = b.unit;
        const window = (windows.get(id) ?? []).slice(-windowNow);
        const count = counts.get(id) ?? 0;

        // An expectation that stood waiting for this entity: the return is
        // compared with it, and not with what the rule makes of the entity now.
        const named = namedIn(observed);
        // A report of the body's is compared with the command it answers.
        const command = answers.by.get(input.idOf?.(observed) ?? "");
        const stood = command ?? input.standing?.find((s) => "entity" in s.of && (s.of.entity === id || s.of.entity === named) && !met.includes(s.id));
        // Met never before, and nothing of it in the store: that nothing arrives
        // is what stood (§5), whatever the rule. What the store itself sends back it
        // holds, and what its own keeper says is no return of the region's.
        const name = named ?? id;
        const neverMet =
          stood === undefined && input.holds !== undefined && channelOf(observed) !== STORE_CHANNEL && channelOf(observed) !== OWN_CHANNEL &&
          !metNow.has(name) && (counts.get(name) ?? 0) === 0 && !input.holds(name);
        metNow.add(name);
        const awaited = neverMet ? "none" : stood === undefined || typeof stood.predicted === "string" ? stood?.predicted : setBeside(stood.predicted, observed);

        // The declared update law. Whatever the rule, what leaves here is an
        // expectation and never a choice.
        // The rule may report upward into the field; the contribution is bound
        // to T5, since it is T5's declared rule that made it. It may also ask
        // the store; the query is traced to T5 for the same reason.
        const out = predict(id, window, observed, contribute, ask, write, test, field, input.view, input.record, said, expect, awaited, passOver, takeUp, input.effectors, body);
        // And the one on trial, of the same arrival, after it: it is told nothing of what this one said.
        if (beside !== null) tried.push(tryArrival(beside, id, window, observed, field, awaited, input.trial ?? {}, input.effectors, body));
        const confidence = Math.min(1, count / recurrence);
        if (stood !== undefined && awaited !== undefined && "entity" in stood.of) {
          met.push(stood.id);
          const predicted = predictedUnit(stood.of.entity, awaited, observed.ref_frame, observed.t, channelOf(observed));
          const matched = stood.predicted === "any" ? true : stood.predicted === "none" ? false : contentEqual(observed, predicted);
          const nextWindow = [...(windows.get(id) ?? []), observed];
          while (nextWindow.length > windowSize * 2) nextWindow.shift();
          windows.set(id, nextWindow);
          counts.set(id, count + 1);
          return {
            entity_id: stood === command ? id : stood.of.entity,
            expectation: { predicted, confidence, recurrence: count, built_from: window.slice(), held_by: stood.heldBy.slice(), held_by_declared: true },
            predErr: { observed, predicted, delta: matched ? 0 : 1, signed: "+" },
            cast: stood.id,
            ...(stood.predicted === "none" ? { silence: true as const } : {}),
          };
        }
        // Accrue this observation into the bounded window: kept up to the longest
        // baseline the field can ask for, read up to the one it asks for now.
        const nextWindow = [...(windows.get(id) ?? []), observed];
        while (nextWindow.length > windowSize * 2) nextWindow.shift();
        windows.set(id, nextWindow);
        counts.set(id, count + 1);
        if (neverMet) {
          const predicted = predictedUnit(name, "none", observed.ref_frame, observed.t, channelOf(observed));
          return {
            entity_id: id,
            expectation: { predicted, confidence, recurrence: count, built_from: [], held_by: [], held_by_declared: true },
            predErr: { observed, predicted, delta: 1, signed: "+" },
            neverMet: true,
            silence: true,
          };
        }
        if (isUnforeseen(out)) {
          // Nothing was expected: nothing to compare. What came is accrued all the same.
          const predicted = predictedUnit(id, "any", observed.ref_frame, observed.t, channelOf(observed));
          return {
            entity_id: id,
            expectation: { predicted, confidence, recurrence: count, built_from: window.slice(), held_by: [], held_by_declared: true },
            predErr: { observed, predicted, delta: 0, signed: "+" },
            unforeseen: true,
            ...(out.unconcluded !== undefined && out.unconcluded.length > 0 ? { unconcluded: out.unconcluded } : {}),
          };
        }
        const silence = isExpecting(out) && out.predicted === "none";
        const predicted = predictedUnit(id, isExpecting(out) ? out.predicted : out, observed.ref_frame, observed.t, channelOf(observed));

        const matched = !silence && contentEqual(observed, predicted);
        const predErr: PredErr = {
          observed,
          predicted,
          delta: matched ? 0 : 1,
          // present observation differing from prediction is a positive surprise;
          // absence (a negative) is registered at T7.
          signed: "+",
        };
        const expectation: Expectation = {
          predicted,
          confidence,
          recurrence: count, // observations accrued so far (pre this one); drives confidence
          built_from: window.slice(),
          // Named by the rule, or — for a rule that returned a unit it took from
          // its window — that unit, which the driver resolves to its datum.
          held_by: isExpecting(out) ? out.heldBy.slice() : [out],
          held_by_declared: isExpecting(out),
        };

        return { entity_id: id, expectation, predErr, ...(silence ? { silence: true as const } : {}) };
      });
      // All that came has: what was expected of the rest (§6.4).
      const returned = new Set([...bound.map((b) => b.entity_id), ...metNow]);
      // Only of what could have: what the region says is not there is not silent, and what the
      // agent's own store, keeper or body sent is owed by none of them.
      const missing = new Set([...windows].flatMap(([id, w]) => (!returned.has(id) && (input.present === undefined || input.present.has(id)) && !INWARD.has(channelOf(w.at(-1)!)) ? [id] : [])));
      const told = missing.size === 0 ? [] : predict.ofMissing?.(missing, means);
      const ofMissing =
        predict.ofMissing === undefined || told === undefined
          ? undefined
          : [...missing].map((of) => ({
              ...(told.find((m) => m.of === of) ?? { of, unforeseen: true as const }),
              confidence: Math.min(1, (counts.get(of) ?? 0) / recurrence),
              recurrence: counts.get(of) ?? 0,
            }));
      if (beside !== null) {
        const answer = tryMissing(beside, missing, windowOf, field, input.trial ?? {}, input.effectors, body);
        if (answer !== null) tried.push(answer);
      }
      const steep = predict.onClose?.(means) ?? [];
      if (beside !== null) {
        const answer = tryClosing(beside, windowOf, field, input.trial ?? {}, input.effectors, body);
        if (answer !== null) tried.push(answer);
      }
      // Its vote: how much of what returned did not match what it expected — of
      // what the region and the Others returned. What comes back on the store's
      // own channel (the agent's writes, its memory's answers) returns as it was
      // written and never mismatches; counted, it held the vote down however
      // often the region collided (dil-arc3, 2026-10-11: 0.11 where the region's
      // returns alone gave 0.26). No vote when nothing came from outside, or nothing was expected of what came.
      const fromOutside = results.filter((r) => channelOf(r.predErr.observed) !== STORE_CHANNEL && r.unforeseen !== true);
      castVotes(contribute, {
        [ALERTNESS]:
          fromOutside.length > 0
            ? fromOutside.reduce((sum, r) => sum + r.predErr.delta, 0) / fromOutside.length
            : undefined,
      });
      return {
        results,
        ...(writes.length > 0 ? { writes } : {}),
        ...(tests.length > 0 ? { tests } : {}),
        ...(exchanges.length > 0 ? { exchanges } : {}),
        ...(casts.length > 0 ? { casts } : {}),
        ...(met.length > 0 ? { met } : {}),
        ...(heard.length > 0 ? { heard } : {}),
        ...(passedOver.length > 0 ? { passedOver } : {}),
        ...(takenUp.length > 0 ? { takenUp } : {}),
        ...(steep.length > 0 ? { steep } : {}),
        ...(ofMissing !== undefined ? { missing: ofMissing } : {}),
        ...(tried.length > 0 ? { tried } : {}),
      };
    },
    // INV-4: predicted and observed are InfoUnits leaving the layer.
    infoUnits: (out) =>
      out.results.flatMap((r) =>
        r.predErr.observed
          ? [r.expectation.predicted, r.predErr.observed]
          : [r.expectation.predicted],
      ),
  };
}
