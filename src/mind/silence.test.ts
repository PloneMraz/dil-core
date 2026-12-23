/**
 * What does not come reaches the mind, and the mind says what its own act will
 * bring back (protocol §6.4, "Action and expectation are born together", "An
 * expectation waits, and silence is an answer too").
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type CycleDeps, type Layers } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import type { Signal } from "../loop/types.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { createMind } from "./mind.js";
import type { Context, Model, Outcome, Silent } from "./model.js";
import { standingModel } from "./models/standing.js";

const lever = (value: unknown) => ({ entity: "lever", value });

/** A region of one lever, which answers when pulled, and a panel that always returns. */
function world(model: Partial<Model>, more: Partial<Pick<CycleDeps, "parts" | "resume">> = {}) {
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5({ predict: createMind({ ...standingModel, ...model }).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const events = createEventLog();
  let t = 0;
  const cycle = createCycle({ layers, glob: createGlobMod({}, 0), data: createDataStore(), events, initialEmission: { action: "boot" }, now: () => ++t, ...more });
  const sig = (entity: string, value: unknown): Signal => ({ source_id: "ch", raw_payload: { entity, value }, t });
  /** One cycle. `pulled`: the lever was; `value`: what it answers, or nothing. */
  const step = (pulled: boolean, value?: unknown) =>
    cycle.run({
      signals: [...(value !== undefined ? [sig("lever", value)] : []), sig("panel", "on")],
      changes: [],
      present: new Set(pulled ? ["lever", "panel"] : ["panel"]),
    });
  return { step, events, cycle };
}

/** The lever answers red three times: twice is a repetition, and at the third it is foreseen. */
const learnRed = (step: (pulled: boolean, value?: unknown) => unknown): void => {
  for (let i = 0; i < 3; i++) step(true, "red");
};

/** The scars after cycle 0, in which the panel, and the lever where it answers, are met for the first time (protocol §5). */
const scars = (events: EventLog) =>
  events.all().flatMap((r) => (r.kind === "scar" && r.anchor.cycle > 0 ? [{ cycle: r.anchor.cycle, kind: r.event.mismatch_kind, expected: r.event.expected }] : []));
const heard = (events: EventLog) =>
  events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "read-record" && r.purpose === "silence" ? [{ cycle: r.cycleMark, records: r.records }] : []));

/** Pulls the lever at one cycle, saying what it expects of it. */
const pulling = (at: number, expects: Outcome | undefined, seen: Partial<Model> = {}, look: (c: Context) => void = () => undefined): Partial<Model> => ({
  propose: (c) => (look(c), c.cycle === at && c.entityId === "panel" ? { action: { pull: "lever" }, ...(expects !== undefined ? { expects } : {}) } : null),
  ...seen,
});

test("a silence reaches the mind the cycle after it was found, naming the record of its scar", () => {
  const told: Silent[] = [];
  const { step, events } = world({ proposeOnSilence: (s) => (told.push(s), null) });
  learnRed(step);
  step(true);
  assert.equal(told.length, 0, "not in the cycle that found it: no layer reads one above it (INV-3)");
  step(false);
  assert.equal(told.length, 1);
  assert.equal(told[0]!.entityId, "lever");
  assert.deepEqual(told[0]!.expected, lever("red"));
  assert.deepEqual(told[0]!.window, [lever("red"), lever("red"), lever("red")]);
  const seq = Number(told[0]!.record.slice("event:".length));
  const scar = events.all()[seq]!;
  assert.ok(scar.kind === "scar" && scar.event.mismatch_kind === "absence" && scar.anchor.cycle === 3, "the record is the scar's");
  assert.deepEqual(heard(events), [{ cycle: 4, records: [seq] }], "a record read, and recorded as read");
});

test("the mind is told of a silence though its model hears none, and the log says it read of it", () => {
  const { step, events } = world({ propose: () => null });
  learnRed(step);
  step(true);
  step(false);
  assert.deepEqual(scars(events).map((s) => [s.cycle, s.kind]), [[3, "absence"], [3, "absence"], [3, "absence"]], "the cycle's own, and the guesses it was expected by: that it comes, and what it says");
  assert.deepEqual(heard(events).map((r) => r.cycle), [4], "what does not come is learned from whatever the model (§6.6)");
});

test("it may act on a silence though nothing arrives, and a region that stays silent is thought on once", () => {
  const thoughts: string[] = [];
  const { events, cycle } = world({ proposeOnSilence: (c) => (thoughts.push(c.entityId), { action: { knock: true } }) });
  const nothing = () => cycle.run({ signals: [], changes: [], present: new Set() });
  nothing();
  nothing();
  const third = nothing();
  assert.deepEqual(third.tests, [{ knock: true }], "commanded with nothing arriving");
  nothing();
  nothing();
  assert.deepEqual(thoughts, ["way:outside"], "thought on once while it lasts");
  assert.ok(heard(events).length >= 3, "and the mind is told of it every time");
});

test("what an act was to bring back is thought on each time it does not come", () => {
  const thoughts: Silent[] = [];
  const model: Partial<Model> = {
    propose: (c) => (c.entityId === "panel" ? { action: { pull: "lever" }, expects: { of: "lever", value: lever("red") } } : null),
    proposeOnSilence: (c) => (thoughts.push(c), null),
  };
  const { step } = world(model);
  for (let i = 0; i < 4; i++) step(i > 0);
  assert.equal(thoughts.length, 2, "cycles 1 and 2 fell silent, heard in 2 and 3");
  assert.ok(thoughts.every((c) => c.cast && c.entityId === "lever"));
  assert.deepEqual(thoughts[0]!.expected, lever("red"));
});

test("the mind says what its act will bring back: held when it comes, a scar when it differs, though never seen before", () => {
  for (const [value, held] of [["red", true], ["blue", false]] as const) {
    const seen: Context[] = [];
    const { step, events } = world(pulling(1, { of: "lever", value: lever("red") }, {}, (c) => seen.push(c)));
    step(false);
    step(false);
    step(true, value);
    const back = seen.filter((a) => a.cycle > 0 && a.cast !== undefined);
    assert.equal(back.length, 1);
    assert.equal(back[0]!.cast, "value");
    assert.equal(back[0]!.held, held);
    assert.deepEqual(back[0]!.expected, lever("red"));
    assert.equal(back[0]!.on, held ? "arrival" : "mismatch");
    assert.equal(scars(events).length, held ? 0 : 1, "one deviation, and the log agrees with what the mind was told");
  }
});

test("a lever that never answered: named, its silence is a scar the mind hears; unnamed, the panel's return hides it", () => {
  for (const [expects, count] of [[{ of: "lever" }, 1], [undefined, 0]] as const) {
    const told: Silent[] = [];
    const { step, events } = world(pulling(1, expects, { proposeOnSilence: (s) => (told.push(s), null) }));
    for (let i = 0; i < 4; i++) step(i === 2);
    assert.equal(scars(events).length, count);
    assert.equal(told.length, count);
    if (count === 1) assert.deepEqual([told[0]!.entityId, told[0]!.expected, told[0]!.cast], ["lever", undefined, true]);
  }
});

test("silence foreseen matches, of an entity seen before too; a return is then the mismatch, and the mind is told so", () => {
  const quiet = world(pulling(2, { of: "lever", silence: true }));
  quiet.step(true, "red");
  quiet.step(true, "red");
  quiet.step(false);
  quiet.step(true);
  assert.deepEqual(scars(quiet.events), [], "it was foreseen: no mismatch");

  const seen: Context[] = [];
  const loud = world(pulling(2, { of: "lever", silence: true }, {}, (c) => seen.push(c)));
  loud.step(true, "red");
  loud.step(true, "red");
  loud.step(false);
  loud.step(true, "red");
  assert.equal(scars(loud.events).length, 1);
  assert.deepEqual(seen.filter((c) => c.cycle > 0 && c.on === "mismatch").map((c) => [c.cast, c.held, c.expected]), [["silence", false, undefined]]);
});

test("one silence is one scar, where a cast stands for an entity seen before; and none while the cast still waits", () => {
  const { step, events } = world(pulling(2, { of: "lever", value: lever("red"), wait: { cycles: 2 } }));
  step(true, "red");
  step(true, "red");
  step(false);
  step(true);
  assert.deepEqual(scars(events), [], "still waited for");
  step(true);
  assert.deepEqual(scars(events).map((s) => [s.cycle, s.kind]), [[4, "absence"]]);
});

test("a silence not told yet is kept: across a restart, and while the mind is stopped", () => {
  const before = world({ proposeOnSilence: () => null });
  before.step(true, "red");
  before.step(true, "red");
  before.step(true);
  const kept = before.cycle.snapshot().silences;
  assert.equal(kept?.length, 1);

  const told: Silent[] = [];
  let mind = false;
  const filled = createEventLog();
  for (const r of before.events.all()) filled.append(r);
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5({ predict: createMind({ ...standingModel, proposeOnSilence: (s) => (told.push(s), null) }).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const cycle = createCycle({
    layers, glob: createGlobMod({}, 3), data: createDataStore(), events: filled, initialEmission: { action: "boot" }, now: () => 99,
    resume: before.cycle.snapshot(), parts: () => ({ sensing: true, mind, effector: true }),
  });
  cycle.run({ signals: [], changes: [], present: new Set() });
  assert.equal(told.length, 0, "the mind is stopped");
  mind = true;
  cycle.run({ signals: [], changes: [], present: new Set() });
  assert.deepEqual(told.map((s) => [s.entityId, s.record]), [["lever", `event:${kept![0]!.scar}`]]);
});

test("a silence thought on may be foreseen from then on: it comes, and is no second mismatch", () => {
  const thoughts: Silent[] = [];
  const { step, events } = world({
    proposeOnSilence: (c) => (thoughts.push(c), { action: { pull: "lever" }, expects: { of: "lever", silence: true } }),
  });
  learnRed(step);
  step(true);
  const acted = step(false);
  step(true);
  assert.equal(thoughts.length, 1, "the silence it foresaw was no second mismatch");
  assert.deepEqual(thoughts[0]!.expected, lever("red"));
  assert.deepEqual(acted.tests, [{ pull: "lever" }]);
  assert.deepEqual(scars(events).map((s) => s.cycle), [3, 3, 3], "one silence: the cycle's own scar, and those of the guesses it was expected by");
});
