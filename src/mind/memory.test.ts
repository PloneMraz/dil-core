/**
 * What is learned is the store's, not the model's (protocol v0.4.1 §6.6, §9;
 * Plone, 2026-12-22). The model reads the agent's memory and its record before
 * it expects, sees in neither the answer, and leaves what it read in the log. A
 * model that takes another's place finds what that one learned.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type Layers } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import type { StoreView } from "../loop/layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import type { ReadActivity, ReadRecordActivity } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import { createMind } from "./mind.js";
import type { Model } from "./model.js";

/** One loop over a store: `use` puts another model in the mind's place, over the same store. */
function agent(first: Model) {
  let model = first;
  const standsIn: Model = {
    expect: (s) => model.expect(s),
    observe: (a) => model.observe?.(a) ?? [],
    think: (c) => model.think?.(c) ?? null,
    silent: (s) => model.silent?.(s) ?? [],
  };
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5({ predict: createMind(standsIn).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const data = createDataStore();
  const events = createEventLog();
  let t = 0;
  const cycle = createCycle({
    layers, data, events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => ++t,
    admit: (s) => ({
      payload: s.raw_payload, admittingLayer: 1,
      open: { domain: "region", source: s.source_id, about: (s.raw_payload as { entity: string }).entity },
    }),
  });
  const step = (entity: string, value: unknown) =>
    cycle.run({ signals: [{ source_id: "ch", raw_payload: { entity, value }, t: ++t }], changes: [] });
  return { step, data, events, use: (next: Model) => void (model = next) };
}

const read = (events: ReturnType<typeof agent>["events"], purpose: string) =>
  events.all().filter((r): r is ReadActivity => r.kind === "activity" && r.activityKind === "read" && r.purpose === purpose);

test("a model put in another's place expects from what that one learned, before it has met anything itself", () => {
  const learner: Model = {
    expect: () => ({}),
    observe: (a) => [{ payload: { of: a.entityId, answers: "in the evening" }, tags: { about: a.entityId, note: "habit" }, builtFrom: [a.unit] }],
  };
  // It holds no notion of who this is, and learned nothing: it reads.
  const successor: Model = {
    expect: (s) => {
      const known = s.memory!.find({ domain: "mind", about: s.entityId }, "who is this", 1)[0];
      return known === undefined ? {} : { value: { entity: s.entityId, value: (known.datum.payload as { answers: string }).answers }, heldBy: [known.id] };
    },
  };
  const { step, data, events, use } = agent(learner);
  step("mother", "in the evening");
  use(successor);
  assert.equal(step("mother", "in the evening").scars, 0, "expected from memory, and it held");
  const failed = step("mother", "at noon");
  assert.ok(failed.scars > 0);
  const scarred = data.entries().filter(([, d]) => d.open["note"] === "habit" && d.fixed.provenance === "scar");
  assert.equal(scarred.length, 1, "what the other model learned bears the scar of the expectation made of it");
  const lines = read(events, "who is this");
  assert.equal(lines.length, 2, "each cycle's reading is in the log");
  assert.deepEqual(lines[1]!.read, [scarred[0]![0]]);
  assert.equal(checkConformance(events).results.find((r) => r.id === "6")!.verdict, "pass");
});

test("before it expects, neither memory nor the record shows the model what has just arrived (INV-8)", () => {
  const seen: { readonly found: unknown[]; readonly recorded: number }[] = [];
  const looks: Model = {
    expect: (s) => {
      const found = s.memory!.find({ about: s.entityId }, "before").map((f) => (f.datum.payload as { value: unknown }).value);
      const recorded = s.history!.recent("before").filter((r) => JSON.stringify(r.record).includes(`secret-${s.cycle}`)).length;
      seen.push({ found, recorded });
      return {};
    },
  };
  const { step, events } = agent(looks);
  for (let i = 0; i < 4; i++) step("weather", `secret-${i}`);
  assert.deepEqual(seen.map((x) => x.recorded), [0, 0, 0, 0]);
  assert.deepEqual(seen.map((x) => x.found), [[], ["secret-0"], ["secret-1", "secret-0"], ["secret-2", "secret-1", "secret-0"]], "the latest first");
  assert.ok(events.all().some((r): r is ReadRecordActivity => r.kind === "activity" && r.activityKind === "read-record" && r.purpose === "before"));
});

test("find matches as a query does, keeps to its limit, and is open within its cycle only", () => {
  let kept: StoreView | undefined;
  const counts: number[][] = [];
  const { step } = agent({
    expect: (s) => {
      kept = s.memory;
      const n = (cue: Record<string, string>, limit?: number) => s.memory!.find(cue, "count", limit).length;
      counts.push([n({ about: "weather" }), n({ about: "weather" }, 1), n({ about: "weather" }, 0), n({ about: "door" }), n({}), n({ about: "weather", provenance: "scar" })]);
      return {};
    },
  });
  step("weather", "sun");
  step("weather", "sun");
  step("weather", "sun");
  assert.deepEqual(counts[2], [2, 1, 0, 0, 0, 0]);
  assert.throws(() => kept!.find({ about: "weather" }, "late"), /within its cycle only/);
});

test("a model told of a silence may read memory on it", () => {
  const found: number[] = [];
  const { step } = agent({
    expect: () => ({}),
    silent: (s) => {
      found.push(s.memory!.find({ about: s.entityId }, "on a silence").length);
      return [];
    },
  });
  step("mother", "hello");
  step("mother", "hello");
  for (let i = 0; i < 3; i++) step("weather", "rain");
  assert.ok(found.length > 0);
  assert.ok(found.every((n) => n === 2));
});
