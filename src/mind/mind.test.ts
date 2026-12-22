/**
 * The mind at the loop's seams (CONTEXT.md §5a): it receives every arrival, expects
 * without the answer, looks, thinks on what failed and on what it did not foresee,
 * writes what it learned with what it was built from, and commands — and the model
 * it thinks with is replaceable. How it learns: learning.test.ts.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type Layers } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import type { PredictRule } from "../loop/layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import type { CycleSealActivity, ExchangeActivity } from "../store/resist-event.js";
import type { ModField, Signal } from "../loop/types.js";
import { createMind } from "./mind.js";
import { MIND_TAGS } from "./learning.js";
import { fixtureModel } from "./fixture-model.js";
import type { Exchange } from "../loop/layers/t5.js";
import { standingModel, type Model } from "./model.js";

/** What the region returns for the weather, as the default transducer passes it on. */
const w = (value: unknown) => ({ entity: "weather", value });

function sig(value: unknown, i: number): Signal {
  return { source_id: "ch", raw_payload: { entity: "weather", value }, t: 100 + i };
}

function loop(predict?: PredictRule, seed: Record<string, number> = {}) {
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5(predict ? { predict } : {}), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const data = createDataStore();
  const events = createEventLog();
  const glob = createGlobMod(seed, 0);
  let t = 0;
  const cycle = createCycle({ layers, glob, data, events, initialEmission: { action: "boot" }, now: () => ++t });
  let i = 0;
  const step = (...values: unknown[]) =>
    cycle.run({ signals: values.map((v) => sig(v, i++)), changes: [] });
  return { step, data, events, glob };
}

function written(events: EventLog) {
  return events
    .all()
    .filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal")
    .flatMap((r) => r.activity.written ?? []);
}

function expectations(events: EventLog) {
  return events.all().filter((r) => r.kind === "activity" && r.activityKind === "expectation");
}

test("thinking with the standing model, the mind is the reference law exactly", () => {
  const values = ["sun", "sun", "rain", "rain", "sun"];
  const ref = loop();
  const withMind = loop(createMind(standingModel).rule);
  for (const v of values) {
    ref.step(v);
    withMind.step(v);
  }
  const strip = (e: EventLog) => JSON.stringify(expectations(e).map((r) => ({ ...r, t: 0 })));
  assert.equal(strip(withMind.events), strip(ref.events));
});

test("what it expects is made before what came is looked at (INV-8): two that met the same expect the same, whatever then comes", () => {
  const expected = (then: unknown): unknown => {
    const { step, events } = loop(createMind(fixtureModel()).rule);
    for (const v of ["sun", "rain", "sun", "rain", "sun", then]) step(v);
    const scar = events.all().find((r) => r.kind === "scar" && r.anchor.cycle === 5)!;
    assert.ok(scar.kind === "scar");
    return (scar.event.expected as { value: unknown }).value;
  };
  assert.deepEqual(expected("fog"), w("rain"));
  assert.deepEqual(expected("snow"), w("rain"));
});

test("a model that suggests nothing leaves the standing expectation; one that does is asked where that was not foreseen", () => {
  let asked = 0;
  const proposes = loop(createMind({ propose: () => null }).rule);
  const mute = loop(createMind({ repeats: () => ((asked += 1), []) }).rule);
  for (const v of ["sun", "rain"]) {
    proposes.step(v);
    mute.step(v);
  }
  const after = (l: typeof mute): number => l.events.all().filter((r) => r.kind === "scar" && r.anchor.cycle > 0).length;
  assert.equal(after(proposes) > 0, true, "as it returned last, and it did not");
  assert.equal(after(mute), 0);
  assert.equal(asked, 2);
});

test("what it learned is written built from what it met, and carries the mind's tags", () => {
  const { step, events, data } = loop(createMind(fixtureModel()).rule);
  step("sun");
  step("sun");
  const entry = written(events)[0]!;
  assert.deepEqual(entry.builtFrom, ["signal-0-0", "signal-1-0"], "by ids, never content");
  const datum = data.get(entry.datumId)!;
  assert.equal(datum.fixed.provenance, "nascent");
  assert.deepEqual(datum.open, { ...MIND_TAGS, kind: "guess", about: "weather" });
  assert.deepEqual(datum.payload, { when: [], then: { of: "weather", as: { of: "weather", back: 1 } }, held: 1, failed: 0, lately: [true] });
});

test("what it proposes is commanded as T5's test", () => {
  const model: Model = {
    propose: (c) => ((c.value as { value: unknown }).value === "rain" ? { action: { kind: "open-umbrella" }, why: "rain" } : null),
  };
  const mind = createMind(model);
  const { step } = loop(mind.rule);
  assert.deepEqual(step("sun").tests, []);
  assert.deepEqual(step("rain").tests, [{ kind: "open-umbrella" }]);
  assert.equal(mind.report().commands.length, 1);
});

test("the field reaches the mind, and alertness lets it think more often in a cycle", () => {
  const thoughtsIn = (seed: Record<string, number>) => {
    let n = 0;
    let field: ModField | undefined;
    const model: Model = {
      repeats: () => ((n += 1), []),
      propose: (c) => ((field = c.field), null),
    };
    const { step } = loop(createMind(model).rule, seed);
    step("a", "b", "c");
    assert.ok(field !== undefined, "the field reached the model");
    return n;
  };
  // Cycle 0's field is the host's seed: NEUTRAL thinks once on what failed (the first, never
  // met) and once on what was not foreseen (the two after it); at full alertness it
  // may think twice on each, and one failed.
  assert.equal(thoughtsIn({}), 2);
  assert.equal(thoughtsIn({ alertness: 1 }), 3);
});

test("the model is replaceable: another model, the same mind and the same seams", () => {
  const a = createMind(fixtureModel());
  const b = createMind({ repeats: () => [] });
  const la = loop(a.rule);
  const lb = loop(b.rule);
  for (const v of ["sun", "rain", "sun", "rain"]) {
    la.step(v);
    lb.step(v);
  }
  assert.equal(a.report().expectations + a.report().unforeseen, b.report().expectations + b.report().unforeseen);
  assert.ok(a.report().held > b.report().held, "how well it thinks differs; what it is does not");
});

test("the place of the model is empty until one is chosen: the mind stands, and the log says with what", () => {
  const empty = createMind();
  const { step } = loop(empty.rule);
  step("sun");
  step("rain");
  step("rain");
  const r = empty.report();
  assert.deepEqual([r.thoughts, r.taken, r.unforeseen, r.commands.length], [0, 0, 0, 0], "it expects, and nothing thinks");
  assert.equal((empty.rule as { law?: string }).law, (createMind(standingModel).rule as { law?: string }).law);
});

test("what a model sends another and what comes back are in the log exactly, whatever form they have, a failure too", () => {
  const link: Exchange = { to: "http://127.0.0.1:8080/v1", model: "m", sent: { state: [0.25, -1], step: 3 }, returned: { next: [0.5, 0] } };
  const failed: Exchange = { ...link, returned: { ok: false, error: "refused" } };
  const made = [link, failed];
  let out: Exchange[] = [];
  const { step, events } = loop(createMind({
    repeats: () => (made.length > 0 && out.push(made.shift()!), []),
    exchanged: () => { const o = out; out = []; return o; },
  }).rule);
  const exchanges = () => events.all().filter((r): r is ExchangeActivity => r.kind === "activity" && r.activityKind === "exchange");
  assert.equal(exchanges().length, 0, "nothing was sent, nothing is recorded");
  step("rain");
  step("sun");
  step("sun");
  assert.deepEqual(exchanges().map((x) => [x.cycleMark, x.issuingLayer, x.to, x.sent, x.returned]), [
    [0, 5, link.to, link.sent, link.returned],
    [1, 5, link.to, failed.sent, failed.returned],
  ]);
});
