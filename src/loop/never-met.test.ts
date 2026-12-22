/**
 * Where the store holds nothing for what arrives, the standing expectation is
 * that nothing arrives (protocol §5, §6.6; Plone, 2026-12-22): the first return
 * of a thing never met is a mismatch, once, whatever rule T5 runs.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type HostCycleInput } from "./cycle.js";
import { OWN_CHANNEL } from "./decisions.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./layers/index.js";
import { persistence, type PredictRule } from "./layers/t5.js";
import { checkConformance } from "../conformance/checker.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import { admitHostData } from "../store/tagging-gate.js";
import type { ExpectationActivity } from "../store/resist-event.js";

function loop(rule: PredictRule = persistence, mind = { on: true }) {
  const data = createDataStore();
  const events = createEventLog();
  let t = 0;
  const cycle = createCycle({
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: rule }), t6: createT6(), t7: createT7(), t8: createT8() },
    data, events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => ++t, parts: () => ({ sensing: true, mind: mind.on, effector: true }),
  });
  const step = (...returns: readonly (readonly [string, unknown])[]) =>
    cycle.run({ signals: returns.map(([entity, value]) => ({ source_id: "ch", raw_payload: { entity, value }, t })), changes: [], present: new Set(returns.map(([e]) => e)) } satisfies HostCycleInput);
  const deltas = (entity: string) =>
    events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.entity === entity).map((r) => r.delta);
  /** The agent's own keeper tells it something. */
  const keeper = (entity: string, value: unknown) => cycle.run({ signals: [{ source_id: OWN_CHANNEL, raw_payload: { entity, value }, t }], changes: [], present: new Set() });
  return { data, events, step, deltas, keeper };
}

test("the first return of a thing never met is a mismatch, and only the first, in a cycle or over cycles", () => {
  const l = loop();
  assert.equal(l.step(["door", "shut"], ["door", "shut"]).scars, 1);
  l.step(["door", "shut"], ["cat", "in"]);
  assert.deepEqual(l.deltas("door"), [1, 0, 0]);
  assert.deepEqual(l.deltas("cat"), [1]);
  assert.deepEqual(checkConformance(l.events).results.filter((r) => r.verdict === "fail"), []);
});

test("what the store holds something of is not met for the first time, though it never returned", () => {
  for (const [open, payload] of [
    [{ domain: "region", source: "host", about: "door" }, "it is oak"],
    [{ domain: "region", source: "host", format: "object" }, { entity: "door", value: "shut" }],
  ] as const) {
    const l = loop();
    l.data.put("told-before", admitHostData({ payload, admittingLayer: 1, open }, 0));
    l.step(["door", "shut"], ["cat", "in"]);
    assert.deepEqual([l.deltas("door"), l.deltas("cat")], [[0], [1]]);
  }
});

test("the rule is told that silence is what stood; what the agent writes comes back to it as no stranger", () => {
  const stood: [string, unknown][] = [];
  const rule: PredictRule = (id, window, observed, contribute, ask, write, _t, _f, _r, _rec, _s, _e, waited) => {
    stood.push([id, waited]);
    if (id === "door" && window.length === 0) write({ payload: "a door", open: { domain: "d", kind: "k", source: "s" }, builtFrom: [observed] });
    return persistence(id, window, observed, contribute, ask, write);
  };
  const l = loop(rule);
  l.step(["door", "shut"]);
  l.step(["door", "shut"]);
  assert.deepEqual(stood, [["door", "none"], ["door", undefined], ["written-0-0", undefined]]);
  assert.deepEqual(l.deltas("written-0-0"), [0]);
});

test("an expectation cast for it is what its first return is compared with", () => {
  const rule: PredictRule = (id, window, observed, contribute, ask, write, _t, _f, _r, _rec, _s, expect) => {
    if (id === "sky" && window.length === 0) expect!({ of: "rain", predicted: "any" });
    return persistence(id, window, observed, contribute, ask, write);
  };
  const l = loop(rule);
  l.step(["sky", "dark"]);
  l.step(["sky", "dark"], ["rain", "falls"]);
  assert.deepEqual(l.deltas("rain"), [0]);
});

test("what came while the mind was stopped was expected by nothing, and is known when it runs again", () => {
  const mind = { on: false };
  const l = loop(persistence, mind);
  assert.equal(l.step(["door", "shut"]).scars, 0);
  mind.on = true;
  l.step(["door", "shut"]);
  assert.deepEqual(l.deltas("door"), [0]);
});

test("the keeper's word is no return of the region's: the first of it is no mismatch", () => {
  const l = loop();
  assert.equal(l.step(["door", "shut"]).scars, 1);
  l.keeper("backup:no-key", "since noon");
  assert.deepEqual(l.deltas("backup:no-key"), [0]);
});

test("things that only came are not counted as sources that resist: one that contradicts is", () => {
  const verdict = (l: ReturnType<typeof loop>, id: string) => checkConformance(l.events).results.find((r) => r.id === id)!;
  const l = loop();
  assert.deepEqual(l.step(["door", "shut"], ["cat", "in"], ["sky", "dark"]).collisionSources, []);
  assert.match(verdict(l, "5").detail, /^0 distinct resistance source/);
  for (let i = 0; i < 10; i++) l.step([`thing-${i}`, "here"]);
  assert.match(verdict(l, "7").detail, /0 recorded collision/, "however many come");
  assert.deepEqual(l.step(["door", "open"], ["cat", "out"]).collisionSources, ["door", "cat"]);
  assert.equal(verdict(l, "5").verdict, "pass");
});
