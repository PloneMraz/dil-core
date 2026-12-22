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
import type { Guess, Happening } from "../mind/guess.js";
import type { Model } from "../mind/model.js";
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

function agent(model: Model, source: HostSource) {
  const events = createEventLog();
  const daemon = createDaemon({
    host,
    source,
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: createMind(model).rule }), t6: createT6(), t7: createT7(), t8: createT8(),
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
  const thoughts: string[] = [];
  // What returns is expected to return again: learned of each in turn, one thought a cycle.
  const steady = (h: readonly Happening[]): Guess[] => h.map(({ of }) => ({ when: [], then: { of, as: { of, back: 1 } } }));
  const { daemon, events } = agent({ repeats: (h) => (h.at(-1)!.cycle === 4 && thoughts.push(h.at(-1)!.of), steady(h)) }, scriptedSource([both("x"), both("x"), both("x"), both("x"), both("y")]));
  while (daemon.step());
  assert.deepEqual(thoughts, ["panel"], "one thought a cycle: the first that arrived");
  const [first, p, ...rest] = passed(events);
  assert.deepEqual(rest, []);
  assert.deepEqual(first, { cycle: 0, entity: "lever", of: "signal-0-1", why: "allowance" }, "both never met: mismatches, and one thought");
  assert.deepEqual(p, { cycle: 4, entity: "lever", of: "signal-4-1", why: "allowance" });
  assert.ok(events.all().some((r) => r.kind === "scar" && r.datumId === "signal-4-1"), "the datum it names is the one scarred");
  const seal = events.all().find((r) => r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.passedOver !== undefined && r.activity.cycle === 4)!;
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(seal)), seal, "and the durable log keeps it");
});

test("a mind that does not think on mismatches passes none over, and says none", () => {
  const { daemon, events } = agent({ propose: () => null }, scriptedSource(["x", "x", "y"].map((v) => ({ signals: [sig("panel", v), sig("lever", v)], changes: [] }))));
  while (daemon.step());
  assert.deepEqual(passed(events), []);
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
  const got = passed(events);
  assert.deepEqual(got.map((p) => [p.cycle, p.entity, p.why]), [[3, "b", "allowance"], [4, "a", "thought-on-before"]]);
  for (const p of got) {
    const scar = events.all()[Number(p.of!.slice("event:".length))]!;
    assert.ok(scar.kind === "scar" && scar.event.mismatch_kind === "absence" && scar.anchor.cycle === p.cycle - 1);
  }
});
