/**
 * The mind — the thinking, seated at the loop's seams (CONTEXT.md §5a).
 *
 * The host acts on the region and carries what returns inward; DIL is the
 * mechanism the data runs by; the mind is where it is thought about. It sits at
 * T5's rule, the seam §6 leaves for the update law, and through it the mind
 * receives every arrival and has the loop's four roads outward: the expectation
 * it returns, `ask` (a question to its own memory), `write` (a datum into the
 * store), `test` (a command pushed to the region, §6.4). The field reaches it as
 * it reaches every layer (INV-7).
 *
 * WHAT IT DOES, whatever its model:
 *
 *   - **Expects** — by what it concludes, reasoning by its model from what the agent has
 *     learned and the store holds, and what was met before (learning.ts, reasoning.ts);
 *     never from the answer, which is looked at only once the expectation is made
 *     (INV-8). It expects by nothing beside that. Where nothing learned or given says what will
 *     come, it says so: the arrival was not foreseen. Where a guess did say and no
 *     conclusion was reached, the log says so, and what had spoken.
 *   - **Looks** — each guess that spoke of what came is told whether it held.
 *   - **Thinks** on an expectation that failed, as many times a cycle as its
 *     alertness allows (MIND_THOUGHTS_PER_CYCLE at NEUTRAL). It looks for what would
 *     have foreseen it (finding.ts), and takes what fits what happened. It thinks
 *     on what was not foreseen in the same way, within an allowance of its own.
 *     What gets no thought is named in the cycle's record and waits its turn: a
 *     thought goes to what has waited longest (waiting.ts).
 *   - **Hears silence** — what did not come reaches the mind the cycle after it
 *     was found (loop/layers/silence.ts). It learns from that whether a thing comes
 *     (coming.ts), and the model may propose what to do on it. A silence is a mismatch
 *     where the mind expected the thing to come. Where it concluded that it would not,
 *     its return is the mismatch; where it concluded nothing, neither is (§6.4).
 *   - **Commands** — what the model proposes, pushed as T5's test, with what the
 *     model expects it to bring back where it says (§6.4). The mind does not
 *     score its command (INV-8); the region's return does.
 *
 * WHERE NOTHING CAN BE LEARNED, the rule being run outside a cycle with no store,
 * the standing expectation holds: an entity returns what it returned last.
 */

import type { InfoUnit, ModField } from "../loop/types.js";
import { bySilence, type Missed, type MissingRule, type SilenceMeans, type SilenceRule } from "../loop/layers/silence.js";
import { namedRule, type Expecting, type ExpectingSilence, type ExpectFn, type PredictRule, type TakeUpFn, type TestFn, type Unforeseen } from "../loop/layers/t5.js";
import { INWARD } from "../loop/layers/t5.js";
import { STORE_CHANNEL } from "../loop/layers/t3.js";
import { ALERTNESS, axis, rising, shiftedCount } from "../loop/field.js";
import { MIND_THOUGHTS_PER_CYCLE } from "./decisions.js";

/** How the mind's rule names its seat in the log. */
const MIND_SEAT_WORD = "T5's rule";
import type { Arrival, Context, Model, Outcome, Proposal, Situation } from "./model.js";
import { standingModel } from "./models/standing.js";
import { bridgesNamed, type Bridges } from "./bridges.js";
import { createLearning, saidOf, type Views } from "./learning.js";
import { same } from "./guess.js";
import { createWaiting, MATTERS, type Matter } from "./waiting.js";
import { silenceHearing } from "./silences.js";
import { comingOf, ofAThing } from "./coming.js";
import { heldOf } from "./load.js";

/** What the mind did, for a run's report (the trace itself is `[event]`). */
export interface MindReport {
  /** Arrivals it had an expectation of, and how many held; and those it had none of. */
  readonly expectations: number;
  readonly held: number;
  readonly unforeseen: number;
  readonly thoughts: number;
  /** Guesses and likenesses it found and took. */
  readonly taken: number;
  /** What it concluded: expected by, and refused because it did not rest on what was learned. */
  readonly concluded: number;
  readonly refused: number;
  /** Arrivals of which something learned had said what would come, and no conclusion was reached to expect by. */
  readonly unconcluded: number;
  readonly commands: readonly { readonly cycle: number; readonly proposal: Proposal }[];
}

export interface Mind {
  /** The mind at T5's seam: one rule, every arrival. */
  readonly rule: PredictRule;
  report(): MindReport;
}

function valueOf(unit: InfoUnit): unknown {
  const c = unit.content as { value?: unknown } | null;
  return c !== null && typeof c === "object" && "value" in c ? c.value : unit.content;
}

function withValue(unit: InfoUnit, value: unknown): InfoUnit {
  const c = unit.content;
  const content =
    c !== null && typeof c === "object" && "value" in (c as object) ? { ...(c as object), value } : value;
  return { ...unit, content };
}

function channelOf(unit: InfoUnit): unknown {
  const c = unit.content as { channel?: unknown } | null;
  return c !== null && typeof c === "object" ? c.channel : undefined;
}

/** The unit an outcome predicts, or `any`, or `none`: it says its value, and not by which channel it will come. */
function predictedOf(o: Outcome, cycle: number): InfoUnit | "any" | "none" {
  if (o.silence) return "none";
  if (o.value === undefined) return "any";
  return { content: { value: o.value }, ref_frame: { boundLayer: 5, ref: "the mind's cast" }, t: cycle };
}

/** A value expected, in the form this entity's returns have: as its last one was, with the value in its place. */
function returning(entityId: string, value: unknown, last: unknown): unknown {
  if (last === undefined) return { entity: entityId, value };
  return last !== null && typeof last === "object" && "value" in last ? { ...last, value } : value;
}

/** The mind, thinking with the model given; until one is, with the standing one (models/standing.ts). `bridges`: those that stand at T3 (`atT3`), by which it reads again what the store holds. */
export function createMind(model: Model = standingModel, bridges: Bridges = {}): Mind {
  const name = model.name ?? "a model that gives itself no name";
  const files = heldOf(model);
  let expectations = 0;
  let held = 0;
  let unforeseen = 0;
  let unconcluded = 0;
  let thoughts = 0;
  const commands: { cycle: number; proposal: Proposal }[] = [];
  // The cycle the mind last thought in, with how often: on what failed, and on what was not foreseen.
  let thoughtCycle = -1;
  const none = { failed: 0, unforeseen: 0, coming: 0 };
  let spent: Record<Matter, number> = { ...none };
  const waiting = createWaiting();
  // Whatever the model sent another model while it was asked, the mind tells the
  // driver, which records it exactly as sent and as returned (v0.4.1 §9).
  let said: Parameters<PredictRule>[10];
  const tell = (): void => {
    for (const e of model.exchanged?.() ?? []) said?.(e);
  };
  const learning = createLearning(model, tell, waiting, bridges);

  /**
   * Think: on what came against the mind now, where something did, and on what waited, each matter as often a cycle
   * as alertness allows, what has waited longest first. Returns whether this is left.
   */
  function think(views: Views, field: ModField | undefined, its: { readonly matter: Matter; readonly of: string; readonly id: string | undefined } | null, takeUp: TakeUpFn | undefined): boolean {
    if (views.cycle !== thoughtCycle) {
      thoughtCycle = views.cycle;
      spent = { ...none };
    }
    const allowed = shiftedCount(MIND_THOUGHTS_PER_CYCLE, rising(axis(field, ALERTNESS)));
    const waited = its !== null && waiting.has(its.matter, its.of);
    let left = its !== null;
    if (its?.id !== undefined) waiting.add(its.matter, { of: its.of, id: its.id });
    const turn = (m: Matter, of: string, datum: string | undefined): void => {
      const own = m === its?.matter && of === its.of;
      spent[m] += 1;
      thoughts += 1;
      waiting.done(m, of);
      if (datum !== undefined) {
        learning.think(views, { of, id: datum });
        // Named where it had been left before: what is thought on as it comes never waited.
        if (!own || waited) takeUp?.({ entity_id: of, datum, ...(m === "unforeseen" ? { unforeseen: true } : {}) });
      }
      if (own) left = false;
    };
    for (const m of MATTERS) {
      while (spent[m] < allowed) {
        const next = waiting.next(m, learning.atHand, learning.cameBefore);
        if (next === undefined) break;
        turn(m, next.of, next.id);
      }
    }
    // What came but once has nothing in it to find: it takes a thought no one waits for.
    if (left && spent[its!.matter] < allowed) turn(its!.matter, its!.of, its!.id);
    return left;
  }

  /** What did not come is learned from like what did, whatever the model (§6.6); and the model may propose on it. */
  const viewsOf = ({ read, record, write, field, effectors = [], body }: SilenceMeans): Views | null =>
    read !== undefined && record !== undefined ? { cycle: field.t, memory: read, history: record, write, effectors, body } : null;
  const hearing: SilenceRule = (found, means) => {
    const views = viewsOf(means);
    for (const s of views === null ? [] : [...found].sort(bySilence)) {
      const says = ofAThing(s.entity_id) ? learning.silent(s, views!) : undefined;
      if (says === undefined) continue;
      const of = comingOf(s.entity_id);
      // Whether another guess is looked for is told by what was learned, and not by what was concluded from it.
      if (says.includes(false)) {
        if (s.foreseen !== true && s.unforeseen !== true) means.passOver({ entity_id: of, scar: s.scar, why: "learned-already" });
      } else if (think(views!, means.field, { matter: "coming", of, id: `event:${s.scar}` }, means.takeUp)) means.passOver({ entity_id: of, scar: s.scar, why: "allowance" });
    }
    // What was foreseen matched: there is nothing to propose on.
    const failed = found.filter((s) => s.foreseen !== true);
    if (failed.length > 0) silences.rule?.(failed, means);
  };
  /** What the mind expected of what did not come, asked once all that came has (§6.4): by what it concludes, and by nothing else. */
  const ofMissing: MissingRule = (missing, means) => {
    said = means.said;
    const views = viewsOf(means);
    return views === null ? undefined : learning.ofMissing(missing, views).map((x): Missed => {
      if (x.comes === null) return { of: x.of, unforeseen: true, ...(x.unconcluded.length > 0 ? { unconcluded: x.unconcluded } : {}) };
      if (!x.comes) return { of: x.of, predicted: "none", heldBy: x.heldBy };
      const last = means.window(x.of).at(-1);
      return { of: x.of, predicted: x.says === undefined || last === undefined ? "any" : withValue(last, returning(x.of, x.says.value, valueOf(last))), heldBy: x.heldBy };
    });
  };

  // What the model proposes, commanded: with its expectation in the same act
  // where the model says one, and otherwise with the least, which the driver holds.
  const command = (proposal: Proposal, cycle: number, test: TestFn, expect: ExpectFn | undefined): void => {
    const o = proposal.expects;
    if (o !== undefined && expect !== undefined) {
      expect({
        of: o.of,
        predicted: predictedOf(o, cycle),
        with: proposal.action,
        ...(o.wait !== undefined ? { wait: o.wait } : {}),
        ...(o.heldBy !== undefined ? { heldBy: o.heldBy } : {}),
        ...(o.builtFrom !== undefined ? { builtFrom: o.builtFrom } : {}),
      });
    } else test(proposal.action);
    commands.push({ cycle, proposal });
  };
  const silences = silenceHearing(model, {
    command,
    valueOf,
    thought: () => {
      thoughts += 1;
    },
  });

  const rule: PredictRule = (entityId, window, observed, _contribute, _ask, write, test, field, read, record, sayExchange, expect, stood, passOver, takeUp, effectors, body) => {
    said = sayExchange;
    const cycle = field?.t ?? 0;
    const standing = window.length > 0 ? window[window.length - 1]! : observed;

    // Its own memory: a guess it revised comes back changed each time, and is
    // expected as the store holds it. That it is so is no collision (INV-6), and
    // there is nothing to learn from it.
    if (channelOf(observed) === STORE_CHANNEL) {
      learning.ran(cycle);
      const holds = read?.read(entityId, "what it wrote");
      const back = valueOf(observed);
      if (holds === undefined || back === null || typeof back !== "object") return standing;
      return { predicted: withValue(observed, { ...back, payload: holds.payload }), heldBy: [] };
    }

    silences.returned(entityId, channelOf(observed));
    const views: Views | null = read !== undefined && record !== undefined ? { cycle, memory: read, history: record, write, effectors: effectors ?? [], body } : null;

    // 1. Expect, from what was met before (INV-8). Where one was cast earlier for
    // this return, that is the expectation, and none is formed beside it (§6.4);
    // what the guesses say is still set beside what comes, for their tally.
    // Otherwise it is what the mind concludes, by its model, from what was learned (§6.6).
    const cast = stood === undefined ? undefined : stood === "any" ? "any" : stood === "none" ? "silence" : "value";
    const says = views !== null ? learning.expect(entityId, views, cast === undefined, !INWARD.has(channelOf(observed))) : null;
    const guessed = says?.concluded ?? null;
    const quiet = says?.silence ?? null;
    const last = window.length > 0 ? valueOf(window[window.length - 1]!) : undefined;
    const foreseen = cast !== undefined || views === null || guessed !== null || quiet !== null;
    const predicted =
      stood !== undefined && typeof stood !== "string" ? stood : guessed !== null ? withValue(observed, returning(entityId, guessed.value, last)) : standing;
    const out: InfoUnit | Expecting | ExpectingSilence | Unforeseen = views === null ? predicted : quiet !== null ? { predicted: "none", heldBy: quiet } : guessed !== null ? { predicted, heldBy: guessed.heldBy } : { unforeseen: true, ...(says!.unconcluded.length > 0 ? { unconcluded: says!.unconcluded } : {}) };
    if (foreseen) expectations += 1;
    else unforeseen += 1;
    if (says !== null && says.unconcluded.length > 0) unconcluded += 1;

    // 2. Look.
    const value = valueOf(observed);
    const hit = foreseen && quiet === null && (cast === "any" || (cast !== "silence" && same(valueOf(predicted), value)));
    if (hit) held += 1;
    const id = views !== null ? learning.met(entityId, saidOf(value), observed, views) : undefined;

    // 3. Think, on an expectation that failed and on what was not foreseen: each
    // as often a cycle as alertness allows, what has waited longest first. Whether
    // it was foreseen is told by what was learned and not by what the model
    // concluded from it, so that the mind learns the same whatever it reasons with (§6.6).
    if (views !== null) {
      const known = cast !== undefined || says!.said.length > 0;
      const right = cast !== undefined ? hit : says!.said.some((x) => same(x, saidOf(value)));
      const matter: Matter | null = right ? null : known ? "failed" : "unforeseen";
      const left = think(views, field, matter === null ? null : { matter, of: entityId, id }, takeUp);
      if (left) passOver?.({ entity_id: entityId, unit: observed, why: "allowance", ...(matter === "unforeseen" ? { unforeseen: true } : {}) });
      else if (right && foreseen && !hit && quiet === null) passOver?.({ entity_id: entityId, unit: observed, why: "learned-already" });
      // And that it came at all, of a thing that has been silent.
      if (says!.coming !== undefined) {
        const of = comingOf(entityId);
        if (says!.coming.includes(true)) {
          if (quiet !== null) passOver?.({ entity_id: of, unit: observed, why: "learned-already" });
        } else if (think(views, field, { matter: "coming", of, id }, takeUp)) passOver?.({ entity_id: of, unit: observed, why: "allowance" });
      }
    }

    // 4. Command: what the model proposes, pushed as T5's test (§6.4).
    if (model.propose !== undefined) {
      const situation: Situation = {
        entityId,
        window: window.map(valueOf),
        windowUnits: window,
        cycle,
        field,
        ...(read !== undefined ? { memory: read } : {}),
        ...(record !== undefined ? { history: record } : {}),
      };
      const arrival: Arrival = {
        ...situation, value, unit: observed, held: hit, foreseen,
        expected: !foreseen || quiet !== null || cast === "any" || cast === "silence" ? undefined : valueOf(predicted),
        ...(cast !== undefined ? { cast } : {}),
      };
      const context: Context = { ...arrival, on: foreseen && !hit ? "mismatch" : "arrival" };
      const proposal = model.propose(context);
      tell();
      if (proposal !== null && test !== undefined) command(proposal, cycle, test, expect);
    }
    return out;
  };

  return {
    // Declared by what it is: the mind, and the model it thinks with (Plone, 2026-11-19).
    // And what that model is held to (v0.4.1 §9): the standing one is this codebase's, and the place is still to be filled.
    rule: Object.assign(
      namedRule(
        `the mind (${MIND_SEAT_WORD}), thinking with ${name}`,
        Object.assign(rule, { onSilence: hearing, ofMissing }),
      ),
      { thinksWith: model === standingModel ? null : { name, ...(files !== undefined ? { held: files } : {}) }, bridges: bridgesNamed(bridges) },
    ),
    report: () => ({ expectations, held, unforeseen, unconcluded, thoughts, ...learning.report(), commands: [...commands] }),
  };
}

