/**
 * The model reads the agent's memory and its record where it proposes what to do
 * (protocol v0.4.1 §9, *Reading memory*, *Reading the record*): it sees in neither
 * what arrived in the cycle, and what it read is in the log. That what is learned is
 * the store's and not the model's (§6.6): learning.test.ts.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import type { StoreView } from "../loop/layers/t5.js";
import type { ReadRecordActivity } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import type { Model } from "./model.js";
import { standingModel } from "./models/standing.js";

test("neither memory nor the record shows the model what has just arrived", () => {
  const seen: { readonly found: unknown[]; readonly recorded: number }[] = [];
  const looks: Model = {
    ...standingModel,
    propose: (s) => {
      const found = s.memory!.find({ domain: "region", about: s.entityId }, "before").map((f) => (f.datum.payload as { value: unknown }).value);
      const recorded = s.history!.recent("before").filter((r) => JSON.stringify(r.record).includes(`secret-${s.cycle}`)).length;
      seen.push({ found, recorded });
      return null;
    },
  };
  const { step, events } = fixtureAgent(looks);
  for (let i = 0; i < 4; i++) step(["weather", `secret-${i}`]);
  assert.deepEqual(seen.map((x) => x.recorded), [0, 0, 0, 0]);
  assert.deepEqual(seen.map((x) => x.found), [[], ["secret-0"], ["secret-1", "secret-0"], ["secret-2", "secret-1", "secret-0"]], "the latest first");
  assert.ok(events.all().some((r): r is ReadRecordActivity => r.kind === "activity" && r.activityKind === "read-record" && r.purpose === "before"));
});

test("find matches as a query does, keeps to its limit, and is open within its cycle only", () => {
  let kept: StoreView | undefined;
  const counts: number[][] = [];
  const { step } = fixtureAgent({
    ...standingModel,
    propose: (s) => {
      kept = s.memory;
      const n = (cue: Record<string, string>, limit?: number) => s.memory!.find(cue, "count", limit).length;
      counts.push([n({ domain: "region", about: "weather" }), n({ about: "weather" }, 1), n({ about: "weather" }, 0), n({ about: "door" }), n({}), n({ domain: "region", about: "weather", provenance: "scar" })]);
      return null;
    },
  });
  step(["weather", "sun"]);
  step(["weather", "sun"]);
  step(["weather", "sun"]);
  assert.deepEqual(counts[2], [2, 1, 0, 0, 0, 1], "the first that came, never met, bears its scar");
  assert.throws(() => kept!.find({ about: "weather" }, "late"), /within its cycle only/);
});

test("a model told of a silence may read memory on it", () => {
  const found: number[] = [];
  const { step } = fixtureAgent({
    ...standingModel,
    proposeOnSilence: (s) => {
      found.push(s.memory!.find({ domain: "region", about: s.entityId }, "on a silence").length);
      return null;
    },
  }, undefined, true);
  step(["mother", "hello"]);
  step(["mother", "hello"]);
  for (let i = 0; i < 3; i++) step(["weather", "rain"]);
  assert.ok(found.length > 0);
  assert.ok(found.every((n) => n === 2));
});
