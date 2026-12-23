/**
 * Action and expectation are born together; an expectation waits, and silence
 * is an answer too (protocol §6.4; Plone, 2026-11-15).
 *
 * The mind that commands an action forms, in the same act, an expectation of
 * what it will bring back; and what the host took in gives rise to
 * expectations of what follows from it, of another entity, at a later cycle.
 * Either stands until its return comes or its wait has passed. No return
 * within the wait is a mismatch by absence, unless silence is what was
 * predicted; then a return is the mismatch. Where the mind names none, an
 * action that goes out carries the least one: that something returns.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type Layers } from "./cycle.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./layers/index.js";
import { persistence, type Cast, type PredictRule } from "./layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import type { CastActivity, EmissionActivity, EventRecord, ExpectationActivity, ResistanceReadingActivity } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import type { Signal } from "./types.js";

const sig = (entity: string, value: unknown, t: number): Signal => ({ source_id: "ch", raw_payload: { entity, value }, t });

/** A rule that casts `cast` the first time it meets `on`, and otherwise repeats what it saw. */
function casting(on: string, cast: Cast): PredictRule {
  let done = false;
  return (entityId, window, observed, contribute, ask, write, pushTest, _field, _read, _record, _said, expect) => {
    if (!done && entityId === on) {
      done = true;
      expect!(cast);
    }
    return persistence(entityId, window, observed, contribute, ask, write, pushTest);
  };
}

function loop(rule: PredictRule, parts?: () => { sensing?: boolean; mind: boolean; effector: boolean }) {
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5({ predict: rule }), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const events = createEventLog();
  let clock = 0;
  const cycle = createCycle({
    layers, glob: createGlobMod({ appraisalGain: 1 }, 0), data: createDataStore(), events,
    initialEmission: { action: "boot" }, now: () => ++clock, ...(parts ? { parts } : {}),
  });
  const of = <K extends string>(kind: K) => events.all().filter((r) => r.kind === "activity" && r.activityKind === kind);
  return {
    cycle, events,
    casts: () => of("cast") as CastActivity[],
    readings: () => of("resistance-reading") as ResistanceReadingActivity[],
    expectations: () => of("expectation") as ExpectationActivity[],
    emissions: () => of("emission") as EmissionActivity[],
    scars: () => events.all().filter((r): r is EventRecord => r.kind === "scar"),
    place: (r: unknown) => events.all().indexOf(r as never),
  };
}
const sky = (t: number): Signal => sig("sky", "dark", t);

test("what is seen gives rise to an expectation of another entity, and it waits: its return within the wait is met, and leaves no scar", () => {
  const l = loop(casting("sky", { of: "rain", predicted: "any", wait: { cycles: 3 } }));
  l.cycle.run({ signals: [sky(1)], changes: [] });
  const cast = l.casts().find((c) => c.of === "rain")!;
  assert.deepEqual(cast.wait, { cycles: 3 });
  assert.equal(cast.predicted, "any");
  assert.equal(cast.emission, undefined, "born of what was taken in, and of no action");
  assert.deepEqual(l.cycle.standing().filter((s) => "entity" in s.of).map((s) => s.of), [{ entity: "rain" }]);

  l.cycle.run({ signals: [sky(2)], changes: [] });
  l.cycle.run({ signals: [sky(3), sig("rain", "falling", 3)], changes: [] });
  const met = l.expectations().find((e) => e.entity === "rain")!;
  assert.equal(met.cast, l.place(cast), "the return was compared with the cast that stood waiting");
  assert.equal(met.delta, 0);
  assert.equal(l.cycle.standing().some((s) => "entity" in s.of), false, "met: it stands no longer");
  l.cycle.run({ signals: [sky(4)], changes: [] });
  l.cycle.run({ signals: [sky(5)], changes: [] });
  // (Rain, once seen, is expected back like anything seen: that absence is T7's own, and names no cast.)
  assert.equal(l.readings().filter((r) => r.cast !== undefined).length, 0, "the cast was met: no absence is read against it");
});

test("no return within the wait is a mismatch by absence, and not before the wait has passed", () => {
  const l = loop(casting("sky", { of: "rain", predicted: "any", wait: { cycles: 2 } }));
  l.cycle.run({ signals: [sky(1)], changes: [] }); // cast at cycle 0
  l.cycle.run({ signals: [sky(2)], changes: [] }); // waited 1
  const waiting = (): number => l.readings().filter((r) => r.entity === "rain").length;
  assert.equal(waiting(), 0, "the wait has not passed");
  l.cycle.run({ signals: [sky(3)], changes: [] }); // waited 2: silence, where a return was expected
  const reading = l.readings().find((r) => r.entity === "rain")!;
  assert.equal(reading.mismatchKind, "absence");
  assert.equal(reading.cast, l.place(l.casts().find((c) => c.of === "rain")));
  const scar = l.scars().find((s) => (s.event.expected as { of?: string }).of === "rain")!;
  assert.equal(scar.event.mismatch_kind, "absence");
  assert.deepEqual(scar.event.expected, { expected: "a return", of: "rain" });
  assert.equal(scar.event.received, null);
  l.cycle.run({ signals: [sky(4)], changes: [] });
  assert.equal(waiting(), 1, "it collided once, and stands no longer");
  assert.deepEqual(checkConformance(l.events).results.filter((r) => r.verdict === "fail").map((r) => `${r.id}: ${r.detail}`), []);
});

test("where silence is what was predicted, silence matches and a return is the mismatch", () => {
  const quiet = loop(casting("sky", { of: "thunder", predicted: "none", wait: { cycles: 2 } }));
  for (let t = 1; t <= 4; t++) quiet.cycle.run({ signals: [sky(t)], changes: [] });
  assert.equal(quiet.readings().filter((r) => r.entity === "thunder").length, 0);
  assert.equal(quiet.scars().filter((s) => (s.event.expected as { of?: string }).of === "thunder").length, 0);
  assert.equal(quiet.cycle.standing().some((s) => "entity" in s.of), false, "its wait passed in the silence it predicted");

  const loud = loop(casting("sky", { of: "thunder", predicted: "none", wait: { cycles: 3 } }));
  loud.cycle.run({ signals: [sky(1)], changes: [] });
  loud.cycle.run({ signals: [sky(2), sig("thunder", "crack", 2)], changes: [] });
  const scar = loud.scars().find((s) => s.event.source_id === "thunder")!;
  assert.equal(scar.event.mismatch_kind, "value-mismatch");
  assert.deepEqual(scar.event.expected, { expected: "silence", of: "thunder", channel: "ch" });
});

test("an action and its expectation are born in one act: the cast names the emission, and no least expectation stands beside it", () => {
  const l = loop(casting("sky", { of: "wall", predicted: "any", with: { kind: "strike", at: "the wall" } }));
  const result = l.cycle.run({ signals: [sky(1)], changes: [] });
  assert.deepEqual(result.tests, [{ kind: "strike", at: "the wall" }], "the action is a test from T5, handed to the host");
  const cast = l.casts().find((c) => c.of === "wall")!;
  const emission = l.emissions().find((e) => e.issuingLayer === 5)!;
  assert.equal(cast.emission, l.place(emission));
  assert.deepEqual(cast.wait, { cycles: 1 }, "the declared wait, where the mind names none");
  // The wall is struck and nothing comes back: the silence is a scar.
  l.cycle.run({ signals: [sky(2)], changes: [] });
  assert.equal(l.scars().filter((s) => (s.event.expected as { of?: string }).of === "wall").length, 1);
});

test("an action that did not reach the region casts nothing: a return that could not come is no absence", () => {
  const l = loop(casting("sky", { of: "wall", predicted: "any", with: { kind: "strike" } }), () => ({ mind: true, effector: false }));
  l.cycle.run({ signals: [sky(1)], changes: [] });
  assert.equal(l.emissions().find((e) => e.issuingLayer === 5)!.withheld, true);
  assert.equal(l.casts().length, 0);
  l.cycle.run({ signals: [sky(2)], changes: [] });
  assert.equal(l.scars().filter((s) => s.event.mismatch_kind === "absence").length, 0);
});

test("an action with no expectation named carries the least one, that something returns: silence after the first emission is a scar", () => {
  const l = loop(persistence);
  l.cycle.run({ signals: [], changes: [] }); // cycle-0: the first action goes out; nothing is known yet
  const least = l.casts().find((c) => c.of === "way:outside")!;
  assert.equal(least.predicted, "any");
  assert.equal(least.emission, l.place(l.emissions().at(-1)));
  l.cycle.run({ signals: [], changes: [] }); // and nothing comes back
  const scar = l.scars()[0]!;
  assert.equal(scar.event.source_id, "region");
  assert.equal(scar.event.mismatch_kind, "absence");
  assert.deepEqual(scar.event.expected, { expected: "a return", of: "way:outside" });

  // Something returns: the least expectation is met, silently.
  const answered = loop(persistence);
  answered.cycle.run({ signals: [], changes: [] });
  answered.cycle.run({ signals: [sky(2)], changes: [] });
  assert.equal(answered.scars().filter((s) => s.event.mismatch_kind === "absence").length, 0);
});

test("one expectation stands for an entity at a time: a later cast revises the one that stood", () => {
  let n = 0;
  const rule: PredictRule = (entityId, window, observed, contribute, ask, write, pushTest, _f, _r, _rec, _said, expect) => {
    if (entityId === "sky" && n < 2) {
      n += 1;
      expect!({ of: "rain", predicted: "any", wait: { cycles: 5 } });
    }
    return persistence(entityId, window, observed, contribute, ask, write, pushTest);
  };
  const l = loop(rule);
  l.cycle.run({ signals: [sky(1)], changes: [] });
  l.cycle.run({ signals: [sky(2)], changes: [] });
  const [first, second] = l.casts().filter((c) => c.of === "rain");
  assert.equal(first!.revises, undefined);
  assert.equal(second!.revises, l.place(first));
  assert.equal(l.cycle.standing().filter((s) => "entity" in s.of).length, 1);
});

test("with the mind stopped nothing is cast and nothing waits; the wait takes up where it was", () => {
  const parts = { mind: true, effector: true };
  const l = loop(casting("sky", { of: "rain", predicted: "any", wait: { cycles: 2 } }), () => parts);
  l.cycle.run({ signals: [sky(1)], changes: [] });
  parts.mind = false;
  for (let t = 2; t <= 5; t++) l.cycle.run({ signals: [sky(t)], changes: [] });
  assert.equal(l.readings().filter((r) => r.entity === "rain").length, 0, "nothing expects while the mind is stopped");
  parts.mind = true;
  l.cycle.run({ signals: [sky(6)], changes: [] });
  assert.equal(l.readings().filter((r) => r.entity === "rain").length, 0, "one cycle waited");
  l.cycle.run({ signals: [sky(7)], changes: [] });
  assert.equal(l.readings().filter((r) => r.entity === "rain").length, 1);
});

test("the casts survive the sink, and what stands is part of the driver's state", () => {
  const l = loop(casting("sky", { of: "rain", predicted: "any", wait: { cycles: 9 } }));
  l.cycle.run({ signals: [sky(1)], changes: [] });
  for (const rec of l.events.all()) assert.deepEqual(deserializeEventRecord(serializeEventRecord(rec)), rec);
  const kept = l.cycle.snapshot().standing!;
  assert.ok(kept.some((s) => "entity" in s.of && s.of.entity === "rain"));
});
