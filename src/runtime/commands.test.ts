/**
 * What the mind commands reaches the host's hand (`HostSource.deliver`), and
 * what the mind was told of and did not think on is in the cycle's record.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { createMind } from "../mind/mind.js";
import type { Model } from "../mind/model.js";
import { standingModel } from "../mind/models/standing.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { createDaemon } from "./daemon.js";
import { scriptedSource, type HostSource } from "./host-source.js";

const host: HostDeclaration = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
};

const sig = (entity: string, value: unknown) => ({ source_id: "ch", raw_payload: { entity, value }, t: 1 });

/** With no model, no mind: T5's own law stands. */
function agent(model: Partial<Model> | null, source: HostSource) {
  const events = createEventLog();
  const daemon = createDaemon({
    host,
    source,
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5(model === null ? {} : { predict: createMind({ ...standingModel, ...model }).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({}, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  return { daemon, events };
}

const passed = (events: EventLog) =>
  events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.passedOver ?? []).map((p) => ({ cycle: r.activity.cycle, ...p })) : []));

test("the mind's commands are handed to the host, in order, beside the cycle's response; a region that answers them closes the path", () => {
  const got: { kind: unknown; commands: readonly unknown[] }[] = [];
  let pulled: string | null = null;
  let c = 0;
  const source: HostSource = {
    next: () => (c++ < 4 ? { signals: [...(pulled !== null ? [sig(pulled, "red")] : []), sig("panel", "on")], changes: [], present: new Set(["panel"]) } : null),
    deliver(response, commands) {
      got.push({ kind: (response.action as { kind: unknown }).kind, commands });
      pulled = (commands[0] as { pull: string } | undefined)?.pull ?? null;
    },
  };
  const back: unknown[] = [];
  const { daemon } = agent({
    propose: (x) => (x.entityId !== "panel" && back.push(x.value), x.entityId === "panel" && x.cycle === 1 ? { action: { pull: "lever" } } : null),
  }, source);
  while (daemon.step());
  assert.deepEqual(got.map((g) => g.kind), ["respond", "respond", "respond", "respond"]);
  assert.deepEqual(got.map((g) => g.commands), [[], [{ pull: "lever" }], [], []]);
  assert.deepEqual(back, [{ entity: "lever", value: "red" }], "the host did it, and what it brought back came in");
});

test("a held hand is handed nothing, and what the agent addresses to its own keeper is not for the region", () => {
  const inputs: HostCycleInput[] = [0, 1, 2].map(() => ({ signals: [sig("panel", "on")], changes: [] }));
  const source = scriptedSource(inputs);
  const actions: unknown[] = [{ pull: "a" }, { kind: "request", what: "storage" }, { pull: "b" }];
  const { daemon } = agent({ propose: (x) => (x.entityId === "panel" ? { action: actions[x.cycle] } : null) }, source);
  daemon.step();
  daemon.step();
  assert.deepEqual(source.commanded, [{ pull: "a" }], "the request goes to the keeper alone");
  daemon.setPart("effector", false);
  daemon.step();
  assert.deepEqual(source.commanded, [{ pull: "a" }]);
  assert.equal(source.delivered.length, 2);
});

test("a mismatch the mind had no thought left for is named in the cycle's record, and the scar stands all the same", () => {
  const both = (v: string): HostCycleInput => ({ signals: [sig("panel", v), sig("lever", v)], changes: [] });
  const { daemon, events } = agent({ propose: () => null }, scriptedSource([both("x"), both("x"), both("x"), both("x"), both("x"), both("x"), both("y")]));
  while (daemon.step());
  // A thought goes to all that stands steep, whether it is what a thing says or that it comes, under a name of its own.
  const all = passed(events);
  assert.deepEqual(all.filter((x) => x.cycle === 0), ["panel", "lever"].map((entity, i) => ({ cycle: 0, entity, of: `signal-0-${i}`, why: "not-steep" })), "both never met: mismatches, and nothing to find in what came once");
  assert.deepEqual(all.filter((x) => x.cycle > 0), [], "from then on there is a thought for each");
  assert.ok(events.all().some((r) => r.kind === "scar" && r.datumId === "signal-6-1"), "the datum it names is the one scarred");
  const seals = events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? [r] : []));
  assert.ok(seals[1]!.activity.steep!.some((x) => x.entity === "coming:lever" && x.slope === 0 && x.looked > 0));
  const seal = seals.find((r) => r.activity.passedOver !== undefined && r.activity.steep !== undefined)!;
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(seal)), seal, "and the durable log keeps it");
});

test("a rule that thinks on nothing passes none over, and says none", () => {
  const { daemon, events } = agent(null, scriptedSource(["x", "x", "y"].map((v) => ({ signals: [sig("panel", v), sig("lever", v)], changes: [] }))));
  while (daemon.step());
  assert.deepEqual(passed(events), []);
});

test("of two that fell silent, the one that was expected is thought on first, and the model is told of which nothing was", () => {
  const on = (...es: string[]): HostCycleInput => ({ signals: es.map((e) => sig(e, "x")), changes: [], present: new Set(["a", "b", "c"]) });
  const thoughts: (readonly [string, true | undefined])[] = [];
  const { daemon } = agent(
    { proposeOnSilence: (c) => (thoughts.push([c.entityId, c.unforeseen]), null) },
    scriptedSource([on("a", "c"), on("a", "b", "c"), on("c"), on("c"), on("c")]),
  );
  while (daemon.step());
  assert.deepEqual(thoughts, [["a", undefined], ["b", true]], "b had come but once");
});

test("a silence told and not thought on is named by its record: spent thoughts, or one that only goes on", () => {
  const on = (...es: string[]): HostCycleInput => ({ signals: es.map((e) => sig(e, "x")), changes: [], present: new Set(["a", "b", "c"]) });
  const thoughts: string[] = [];
  const { daemon, events } = agent(
    { proposeOnSilence: (c) => (thoughts.push(c.entityId), null) },
    scriptedSource([on("a", "b", "c"), on("a", "b", "c"), on("c"), on("c"), on("c")]),
  );
  while (daemon.step());
  assert.deepEqual(thoughts, ["a", "b"], "one a cycle, the one passed over next");
  // What was met for the first time is passed over too, being more than one thought's worth.
  const left = passed(events).filter((p) => p.cycle > 0 && p.unforeseen === undefined);
  // What the model was not asked of bears the thing's name; what was not learned from, the name whether it comes is kept under.
  const got = left.filter((p) => !p.entity.startsWith("coming:"));
  assert.deepEqual(got.map((p) => [p.cycle, p.entity, p.why]), [[3, "b", "allowance"], [4, "a", "thought-on-before"]]);
  assert.ok(!left.some((p) => p.entity.startsWith("coming:") && p.why === "not-steep"), "that it comes no more draws a thought at once");
  for (const p of left.filter((x) => x.of!.startsWith("event:"))) {
    // Where it was learned that it comes, that was expected, and failed; until then nothing was.
    const r = events.all()[Number(p.of!.slice("event:".length))]!;
    if (r.kind === "scar") assert.ok(r.event.mismatch_kind === "absence" && r.anchor.cycle === p.cycle - 1);
    else assert.ok(r.kind === "activity" && r.activityKind === "expectation" && r.silence === true && r.unforeseen === true && r.cycleMark === p.cycle - 1);
  }
});
