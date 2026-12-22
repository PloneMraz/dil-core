/**
 * What does not come reaches the mind, and the mind says what its own act will
 * bring back (protocol §6.4, "Action and expectation are born together", "An
 * expectation waits, and silence collides").
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type CycleDeps, type Layers } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import type { Signal } from "../loop/types.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { languageModel } from "./language.js";
import { createMind } from "./mind.js";
import type { Arrival, Context, Model, Outcome, Silent, SilentContext } from "./model.js";

const lever = (value: unknown) => ({ entity: "lever", value });

/** A region of one lever, which answers when pulled, and a panel that always returns. */
function world(model: Model, more: Partial<Pick<CycleDeps, "parts" | "resume">> = {}) {
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5({ predict: createMind(model).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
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

const scars = (events: EventLog) =>
  events.all().flatMap((r) => (r.kind === "scar" ? [{ cycle: r.anchor.cycle, kind: r.event.mismatch_kind, expected: r.event.expected }] : []));
const heard = (events: EventLog) =>
  events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "read-record" && r.purpose === "silence" ? [{ cycle: r.cycleMark, records: r.records }] : []));

/** Pulls the lever at one cycle, saying what it expects of it. */
const pulling = (at: number, expects: Outcome | undefined, seen: Partial<Model> = {}): Model => ({
  expect: () => ({}),
  propose: (c) => (c.cycle === at && c.entityId === "panel" ? { action: { pull: "lever" }, ...(expects !== undefined ? { expects } : {}) } : null),
  ...seen,
});

test("a silence reaches the mind the cycle after it was found, naming the record of its scar", () => {
  const told: Silent[] = [];
  const { step, events } = world({ expect: () => ({}), silent: (s) => (told.push(s), [{ payload: "it is dumb", builtFrom: [s.record] }]) });
  step(true, "red");
  step(true, "red");
  step(true);
  assert.equal(told.length, 0, "not in the cycle that found it: no layer reads one above it (INV-3)");
  step(false);
  assert.equal(told.length, 1);
  assert.equal(told[0]!.entityId, "lever");
  assert.deepEqual(told[0]!.expected, lever("red"));
  assert.deepEqual(told[0]!.window, [lever("red"), lever("red")]);
  const seq = Number(told[0]!.record.slice("event:".length));
  const scar = events.all()[seq]!;
  assert.ok(scar.kind === "scar" && scar.event.mismatch_kind === "absence" && scar.anchor.cycle === 2, "the record is the scar's");
  assert.deepEqual(heard(events), [{ cycle: 3, records: [seq] }], "a record read, and recorded as read");
  const written = events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.written ?? []) : []));
  assert.deepEqual(written.map((w) => w.builtFrom), [[told[0]!.record]]);
});

test("a model that hears no silence is not told, and the log claims no reading", () => {
  const { step, events } = world({ expect: () => ({}) });
  step(true, "red");
  step(true, "red");
  step(true);
  step(false);
  assert.deepEqual(scars(events).map((s) => [s.cycle, s.kind]), [[2, "absence"], [2, "absence"]], "the cycle's own, and the observation that was expected again");
  assert.deepEqual(heard(events), []);
});

test("it may act on a silence though nothing arrives, and a region that stays silent is thought on once", () => {
  const thoughts: string[] = [];
  let told = 0;
  const { events, cycle } = world({
    expect: () => ({}),
    silent: () => ((told += 1), []),
    thinkOnSilence: (c) => (thoughts.push(c.entityId), { command: { action: { knock: true } } }),
  });
  const nothing = () => cycle.run({ signals: [], changes: [], present: new Set() });
  nothing();
  nothing();
  const third = nothing();
  assert.deepEqual(third.tests, [{ knock: true }], "commanded with nothing arriving");
  nothing();
  nothing();
  assert.deepEqual(thoughts, ["way:outside"], "thought on once while it lasts");
  assert.ok(told >= 3, "and told of every time");
  assert.ok(heard(events).length >= 3);
});

test("what an act was to bring back is thought on each time it does not come", () => {
  const thoughts: SilentContext[] = [];
  const model: Model = {
    expect: () => ({}),
    propose: (c) => (c.entityId === "panel" ? { action: { pull: "lever" }, expects: { of: "lever", value: lever("red") } } : null),
    thinkOnSilence: (c) => (thoughts.push(c), null),
  };
  const { step } = world(model);
  for (let i = 0; i < 4; i++) step(i > 0);
  assert.equal(thoughts.length, 2, "cycles 1 and 2 fell silent, heard in 2 and 3");
  assert.ok(thoughts.every((c) => c.cast && c.entityId === "lever"));
  assert.deepEqual(thoughts[0]!.expected, lever("red"));
});

test("the mind says what its act will bring back: held when it comes, a scar when it differs, though never seen before", () => {
  for (const [value, held] of [["red", true], ["blue", false]] as const) {
    const seen: Arrival[] = [];
    const thoughts: Context[] = [];
    const { step, events } = world(pulling(1, { of: "lever", value: lever("red") }, {
      observe: (a) => (seen.push(a), []),
      think: (c) => (thoughts.push(c), null),
    }));
    step(false);
    step(false);
    step(true, value);
    const back = seen.filter((a) => a.cast !== undefined);
    assert.equal(back.length, 1);
    assert.equal(back[0]!.cast, "value");
    assert.equal(back[0]!.held, held);
    assert.deepEqual(back[0]!.expected, lever("red"));
    assert.equal(thoughts.length, held ? 0 : 1);
    assert.equal(scars(events).length, held ? 0 : 1, "one deviation, and the log agrees with what the mind was told");
  }
});

test("a lever that never answered: named, its silence is a scar the mind hears; unnamed, the panel's return hides it", () => {
  for (const [expects, count] of [[{ of: "lever" }, 1], [undefined, 0]] as const) {
    const told: Silent[] = [];
    const { step, events } = world(pulling(1, expects, { silent: (s) => (told.push(s), []) }));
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

  const thoughts: Context[] = [];
  const loud = world(pulling(2, { of: "lever", silence: true }, { think: (c) => (thoughts.push(c), null) }));
  loud.step(true, "red");
  loud.step(true, "red");
  loud.step(false);
  loud.step(true, "red");
  assert.equal(scars(loud.events).length, 1);
  assert.deepEqual(thoughts.map((c) => [c.cast, c.held, c.expected]), [["silence", false, undefined]]);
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
  const before = world({ expect: () => ({}), silent: () => [] });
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
    t5: createT5({ predict: createMind({ expect: () => ({}), silent: (s) => (told.push(s), []) }).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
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

test("a language model is asked on a silence, and says what its command will bring back", () => {
  const prompts: Record<string, unknown>[] = [];
  const model = languageModel({
    endpoint: { url: "http://localhost/v1", model: "mock" },
    chat: (_e, messages) => {
      prompts.push(JSON.parse(messages[1]!.content) as Record<string, unknown>);
      return { ok: true, text: JSON.stringify({ expect: null, command: { pull: "lever" }, outcome: { of: "lever", silence: true } }) };
    },
  });
  const { step, events } = world(model);
  step(true, "red");
  step(true, "red");
  step(true);
  const acted = step(false);
  step(true);
  assert.equal(prompts.length, 1, "the silence it foresaw was no second mismatch");
  assert.equal(prompts[0]!.fell_silent, true);
  assert.ok(!("came_back" in prompts[0]!));
  assert.deepEqual(prompts[0]!.you_expected, lever("red"));
  assert.deepEqual(acted.tests, [{ pull: "lever" }]);
  assert.deepEqual(scars(events).map((s) => s.cycle), [2, 2], "one silence: the cycle's own scar, and the observation's that was expected again");
});
