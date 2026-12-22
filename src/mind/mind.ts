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
 *   - **Expects** — from which situation it is (the entity, what it returned
 *     before) and from what the store holds, which is open to the model before
 *     it expects; never from the answer: the model is not shown what came back
 *     until it has said what it expects (INV-8), and the store's views do not
 *     hold what arrived in the cycle.
 *   - **Looks** — the model is shown what came back, and whether the
 *     expectation held; a model that learns from every return says what to
 *     write of it.
 *   - **Thinks** on an expectation that failed, as many times a cycle as its
 *     alertness allows (MIND_THOUGHTS_PER_CYCLE at NEUTRAL); one it was told of
 *     and did not think on is named in the cycle's record. The model revises
 *     itself, says what to write and what to ask its memory. What memory
 *     answers reaches the model the next time it thinks — asked for, never
 *     poured in.
 *   - **Hears silence** — what did not come reaches the mind the cycle after it
 *     was found (loop/layers/silence.ts): the model is told of every one, and
 *     thinks on it as on a return that differs.
 *   - **Commands** — what the model proposes, pushed as T5's test, with what the
 *     model expects it to bring back where it says (§6.4). The mind does not
 *     score its command (INV-8); the region's return does.
 *
 * Every write records what it was built from (v0.3.4). A unit names its datum
 * only where the host admitted it as one: a write built from a return the host
 * kept out is refused by the driver, as it should be.
 */

import type { InfoUnit } from "../loop/types.js";
import { namedRule, type Expecting, type ExpectFn, type PredictRule, type TestFn, type WriteFn, type WriteRequest } from "../loop/layers/t5.js";
import { STORE_CHANNEL } from "../loop/layers/t3.js";
import { ALERTNESS, axis, rising, shiftedCount } from "../loop/field.js";
import type { OpenTags } from "../store/tags.js";
import { MIND_THOUGHTS_PER_CYCLE } from "./decisions.js";

/** How the mind's rule names its seat in the log. */
const MIND_SEAT_WORD = "T5's rule";
import { standingModel, type Arrival, type Context, type Model, type Outcome, type Proposal, type Situation, type Write } from "./model.js";
import { silenceHearing } from "./silences.js";
import { heldOf } from "./load.js";

/** The open tags every datum the mind writes carries, under the model's own. */
export const MIND_TAGS: OpenTags = { domain: "mind", source: "mind" };

/** What the mind did, for a run's report (the trace itself is `[event]`). */
export interface MindReport {
  readonly expectations: number;
  readonly held: number;
  readonly thoughts: number;
  readonly writes: number;
  readonly asks: number;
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

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The mind, thinking with the model given; with none, the place stays empty (model.ts). */
export function createMind(model: Model = standingModel): Mind {
  const name = model.name ?? "a model that gives itself no name";
  const files = heldOf(model);
  let expectations = 0;
  let held = 0;
  let thoughts = 0;
  let writes = 0;
  let asks = 0;
  const commands: { cycle: number; proposal: Proposal }[] = [];
  // What memory answered, waiting for the next thought; and the cycle the mind
  // last thought in, with how often.
  let recalled: Context["recalled"][number][] = [];
  let thoughtCycle = -1;
  let thoughtsThisCycle = 0;
  // What it wrote with a model's handle, until the write comes back with its id.
  let awaited: { readonly payload: string; readonly handle: object }[] = [];

  const writeAll = (write: WriteFn, list: readonly Write[] | undefined, kind: string): void => {
    for (const w of list ?? []) {
      const request: WriteRequest = {
        payload: w.payload,
        open: { ...MIND_TAGS, kind, ...(w.tags ?? {}) },
        builtFrom: w.builtFrom,
      };
      write(request);
      writes += 1;
      if (w.handle !== undefined) awaited.push({ payload: JSON.stringify(w.payload), handle: w.handle });
    }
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
    writeAll,
    command,
    valueOf,
    thought: () => {
      thoughts += 1;
    },
    asked: () => {
      asks += 1;
    },
    takeRecalled: () => {
      const r = recalled;
      recalled = [];
      return r;
    },
  });

  const rule: PredictRule = (entityId, window, observed, _contribute, ask, write, test, field, read, record, said, expect, stood, passOver) => {
    // Whatever the model sends another model while it is asked, the mind tells
    // the driver, which records it exactly as sent and as returned (v0.4.1 §9).
    const tell = (): void => {
      for (const e of model.exchanged?.() ?? []) said?.(e);
    };
    const cycle = field?.t ?? 0;
    const standing = window.length > 0 ? window[window.length - 1]! : observed;

    // What memory answered: held for the next thought, and expected as it is. A
    // write of its own coming back tells the model, by its handle, the id it took.
    if (channelOf(observed) === STORE_CHANNEL) {
      const back = valueOf(observed) as { payload?: unknown } | null;
      if (back !== null && typeof back === "object" && "payload" in back) {
        const payload = JSON.stringify(back.payload);
        const i = awaited.findIndex((a) => a.payload === payload);
        if (i >= 0) {
          model.acknowledge?.(awaited[i]!.handle, entityId);
          awaited = awaited.filter((_, j) => j !== i);
        }
      }
      recalled.push({ id: entityId, unit: observed, value: valueOf(observed) });
      return standing;
    }

    silences.returned(entityId, channelOf(observed));

    // 1. Expect, from the situation and what the store held before it (INV-8).
    const situation: Situation = {
      entityId,
      window: window.map(valueOf),
      windowUnits: window,
      cycle,
      field,
      ...(read !== undefined ? { memory: read } : {}),
      ...(record !== undefined ? { history: record } : {}),
    };
    // Where one was cast earlier for this return, that is the expectation, and
    // no other is formed beside it (§6.4).
    const cast = stood === undefined ? undefined : stood === "any" ? "any" : stood === "none" ? "silence" : "value";
    const expected = stood === undefined ? model.expect(situation) : {};
    tell();
    expectations += 1;
    const byModel = expected.value !== undefined;
    const predicted = stood !== undefined && typeof stood !== "string" ? stood : byModel ? withValue(observed, expected.value) : standing;
    const out: InfoUnit | Expecting =
      byModel && expected.heldBy !== undefined
        ? { predicted, heldBy: expected.heldBy }
        : predicted;

    // 2. Look.
    const value = valueOf(observed);
    const hit = cast === "any" || (cast !== "silence" && same(valueOf(predicted), value));
    if (hit) held += 1;
    const arrival: Arrival = { ...situation, value, unit: observed, held: hit, expected: cast === "any" || cast === "silence" ? undefined : valueOf(predicted), ...(cast !== undefined ? { cast } : {}) };
    writeAll(write, model.observe?.(arrival), "learned");
    tell();

    // 3. Think, on an expectation that failed — as often a cycle as alertness allows.
    if (cycle !== thoughtCycle) {
      thoughtCycle = cycle;
      thoughtsThisCycle = 0;
    }
    const context: Context = { ...arrival, on: hit ? "arrival" : "mismatch", recalled };
    const allowed = shiftedCount(MIND_THOUGHTS_PER_CYCLE, rising(axis(field, ALERTNESS)));
    if (!hit && model.think !== undefined && thoughtsThisCycle < allowed) {
      thoughtsThisCycle += 1;
      thoughts += 1;
      const thinking = model.think(context);
      tell();
      recalled = [];
      if (thinking !== null) {
        writeAll(write, thinking.writes, "thought");
        for (const cue of thinking.asks ?? []) {
          ask(cue);
          asks += 1;
        }
      }
    } else if (!hit && model.think !== undefined) {
      passOver?.({ entity_id: entityId, unit: observed, why: "allowance" });
    }

    // 4. Command: what the model proposes, pushed as T5's test (§6.4).
    const proposal = model.propose?.(context) ?? null;
    tell();
    if (proposal !== null && test !== undefined) {
      command(proposal, cycle, test, expect);
    }
    return out;
  };

  return {
    // Declared by what it is: the mind, and the model it thinks with (Plone, 2026-11-19).
    // And what that model is held to (v0.4.1 §9): the standing one is this codebase's, and holds an empty place.
    rule: Object.assign(
      namedRule(
        `the mind (${MIND_SEAT_WORD}), thinking with ${name}`,
        silences.rule !== undefined ? Object.assign(rule, { onSilence: silences.rule }) : rule,
      ),
      { thinksWith: model === standingModel ? null : { name, ...(files !== undefined ? { held: files } : {}) } },
    ),
    report: () => ({ expectations, held, thoughts, writes, asks, commands: [...commands] }),
  };
}

