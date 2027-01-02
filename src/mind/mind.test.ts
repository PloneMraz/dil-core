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
import type { Model } from "./model.js";
import { standingModel } from "./models/standing.js";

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

test("run with no store to read, the mind is the reference law exactly", () => {
  const values = ["sun", "sun", "rain", "rain", "sun"];
  const mind = createMind().rule;
  const ref = loop();
  // As a rule outside a cycle is called: no view of the store reaches it.
  const bare = loop((id, window, observed, contribute, ask, write) => mind(id, window, observed, contribute, ask, write));
  for (const v of values) {
    ref.step(v);
    bare.step(v);
  }
  const strip = (e: EventLog) => JSON.stringify(expectations(e).map((r) => ({ ...r, t: 0 })));
  assert.equal(strip(bare.events), strip(ref.events));
});

test("what it expects is made before what came is looked at (INV-8): two that met the same expect the same, whatever then comes", () => {
  const expected = (then: unknown): unknown => {
    const { step, events } = loop(createMind().rule);
    for (const v of ["sun", "rain", "sun", "rain", "sun", "rain", "sun", then]) step(v);
    const scar = events.all().find((r) => r.kind === "scar" && r.anchor.cycle === 7)!;
    assert.ok(scar.kind === "scar");
    return (scar.event.expected as { value: unknown }).value;
  };
  assert.deepEqual(expected("fog"), w("rain"));
  assert.deepEqual(expected("snow"), w("rain"));
});

test("what it learned is written built from what it met, and carries the mind's tags", () => {
  const { step, events, data } = loop(createMind().rule);
  step("sun");
  step("sun");
  const entry = written(events)[0]!;
  assert.deepEqual(entry.builtFrom, ["signal-0-0", "signal-1-0"], "by ids, never content");
  const datum = data.get(entry.datumId)!;
  assert.equal(datum.fixed.provenance, "nascent");
  assert.deepEqual(datum.open, { ...MIND_TAGS, kind: "guess", about: "weather" });
  assert.deepEqual(datum.payload, { when: [], then: { of: "weather", value: "sun" }, held: 2, failed: 0, lately: [true, true], times: [[1, "signal-0-0"], [2, "signal-1-0"]] }, "and by which returns it was told, for the store to be asked again");
});

test("what it proposes is commanded as T5's test", () => {
  const model: Model = {
    ...standingModel,
    propose: (c) => ((c.value as { value: unknown }).value === "rain" ? { action: { kind: "open-umbrella" }, why: "rain" } : null),
  };
  const mind = createMind(model);
  const { step } = loop(mind.rule);
  assert.deepEqual(step("sun").tests, []);
  assert.deepEqual(step("rain").tests, [{ kind: "open-umbrella" }]);
  assert.equal(mind.report().commands.length, 1);
});

test("the field reaches the mind, and hangs no thought of its own on it: what stands steep is thought on, however calm it is", () => {
  let field: ModField | undefined;
  const reached = createMind({ ...standingModel, propose: (c) => ((field = c.field), null) });
  loop(reached.rule).step("sun", "rain");
  assert.ok(field !== undefined, "the field reached the model");
  // Nine dice for twenty cycles, each cycle closed in a field of this alertness.
  const thoughtsIn = (alertness: number): number => {
    const mind = createMind(standingModel);
    const rule = Object.assign((...a: Parameters<PredictRule>) => mind.rule(...a), mind.rule, { onClose: (means: Parameters<NonNullable<PredictRule["onClose"]>>[0]) => mind.rule.onClose!({ ...means, field: { ...means.field, params: { ...means.field.params, alertness } } }) });
    const layers: Layers = { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: rule }), t6: createT6(), t7: createT7(), t8: createT8() };
    const cycle = createCycle({ layers, glob: createGlobMod({}, 0), data: createDataStore(), events: createEventLog(), initialEmission: { action: "boot" }, now: () => 1 });
    for (let k = 0; k < 20; k++) cycle.run({ signals: Array.from({ length: 9 }, (_, i) => ({ source_id: "ch", raw_payload: { entity: `die-${i}`, value: (((k * 9 + i + 1) * 2654435761) >>> 9) % 6 }, t: 100 + k })), changes: [] });
    return mind.report().thoughts;
  };
  assert.ok(thoughtsIn(0) > 0);
  assert.equal(thoughtsIn(0), thoughtsIn(1));
});

test("the model is replaceable: another model, the same mind and the same seams, and the same learning", () => {
  const a = createMind(fixtureModel());
  const b = createMind({ ...standingModel, propose: () => null });
  const la = loop(a.rule);
  const lb = loop(b.rule);
  for (const v of ["sun", "rain", "sun", "rain", "sun", "rain"]) {
    la.step(v);
    lb.step(v);
  }
  assert.ok(a.report().taken > 0);
  assert.equal(a.report().taken, b.report().taken);
});

test("until a model is set up the standing one reasons, and the log says that none was set up", () => {
  const mind = createMind();
  const { step } = loop(mind.rule);
  for (const v of ["sun", "rain", "rain", "rain", "rain", "rain"]) step(v);
  const r = mind.report();
  assert.ok(r.thoughts > 0 && r.concluded > 0 && r.held > 0, "it learns, and what it expects by is concluded");
  assert.equal(r.commands.length, 0, "and it commands nothing");
  const { law, thinksWith } = mind.rule as { law?: string; thinksWith?: unknown };
  assert.equal(law, (createMind(standingModel).rule as { law?: string }).law);
  assert.match(law!, /the standing model/);
  assert.equal(thinksWith, null, "the place of the first model is still to be filled (§9)");
});

test("what a model sends another and what comes back are in the log exactly, whatever form they have, a failure too", () => {
  const link: Exchange = { to: "http://127.0.0.1:8080/v1", model: "m", sent: { state: [0.25, -1], step: 3 }, returned: { next: [0.5, 0] } };
  const failed: Exchange = { ...link, returned: { ok: false, error: "refused" } };
  const made = [link, failed];
  let out: Exchange[] = [];
  const { step, events } = loop(createMind({
    ...standingModel,
    propose: () => (made.length > 0 && out.push(made.shift()!), null),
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
