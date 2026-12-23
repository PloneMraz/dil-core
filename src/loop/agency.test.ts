/**
 * Whose a change is (protocol v0.4.1 §5 INV-6, §6.3 T2, §6.4; Plone, 2026-12-23): an
 * act the host reports as it was handed it is the agent's own, however much the mind
 * wrote in the same cycle, and what T2 made of each change stands in the cycle's seal.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { readAgency } from "../conformance/agency.js";
import { checkConformance } from "../conformance/checker.js";
import { createMind } from "../mind/mind.js";
import { standingModel } from "../mind/models/standing.js";
import { createDaemon } from "../runtime/daemon.js";
import type { HostSource } from "../runtime/host-source.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { inspectEventLog } from "../store/inspector.js";
import type { ActivityEvent, CycleSealActivity, LogRecord } from "../store/resist-event.js";
import type { HostCycleInput } from "./cycle.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8, type T2Options } from "./layers/index.js";

const press = { by: "button", do: "press" };
type Change = HostCycleInput["changes"][number];

/** The mind presses at each of these cycles, over so many things that return; the host reports what it is told to at the cycle after. */
function lived(o: { acts?: (act: unknown) => readonly unknown[]; report?: (act: unknown) => readonly Change[]; also?: (cycle: number) => Partial<HostCycleInput>; things?: number; cycles?: number; at?: readonly number[]; t2?: T2Options; events?: EventLog }): EventLog {
  const events = o.events ?? createEventLog();
  let act: unknown = null;
  let i = 0;
  const source: HostSource = {
    next() {
      if (i >= (o.cycles ?? 14)) return null;
      const also = o.also?.(i) ?? {};
      const changes = [...(act !== null ? (o.report?.(act) ?? []) : []), ...(also.changes ?? [])];
      const did = act !== null ? o.acts?.(act) : undefined;
      act = null;
      i += 1;
      return { signals: Array.from({ length: o.things ?? 1 }, (_, k) => ({ source_id: "ch", raw_payload: { entity: `e${k}`, value: "abc"[(i + k) % 3] }, t: i })), ...also, changes, ...(did !== undefined ? { acts: did } : {}) };
    },
    deliver(_response, commands) {
      act = commands[0] ?? null;
    },
  };
  const mind = createMind({ ...standingModel, propose: (c) => (c.entityId === "e0" && (o.at ?? [9]).includes(c.cycle) ? { action: press } : null) });
  const d = createDaemon({
    host: {
      boundary: { present: true }, channels: [{ id: "ch", canReturn: true }], store: { persistsAcrossCycles: true }, trace: { externallyReadable: true },
      emitter: { canEmitFirstAction: true }, outward: [{ id: "out", kind: "region", to: "the region" }], resilience: { wipesStateOnMismatch: false },
      effectors: [{ id: "button", does: ["press"] }], reactions: [{ id: "echo", to: "a knock on the wall" }],
    },
    source, data: createDataStore(), events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" },
    layers: { t1: createT1(), t2: createT2(o.t2), t3: createT3(), t4: createT4(), t5: createT5({ predict: mind.rule }), t6: createT6(), t7: createT7(), t8: createT8() },
  });
  assert.equal(d.start().outcome, "qualify");
  while (d.step());
  return events;
}
const seals = (events: EventLog): CycleSealActivity[] => events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal");
/** What was made of the changes of this name, cycle by cycle. */
const of = (events: EventLog, id: string) => seals(events).flatMap((s) => (s.activity.changes ?? []).filter((c) => c.id === id).map((c) => c.agency));
const verdicts = (events: EventLog) => checkConformance(events).results.flatMap((r) => r.claims).filter((c) => c.claim.includes("whose it is")).map((c) => c.verdict);

test("an act reported as the host was handed it is the agent's own, and so is one reported as T5 emitted it", () => {
  for (const value of [(a: unknown) => a, (a: unknown) => ({ kind: "test", action: a })]) {
    const events = lived({ report: (a) => [{ id: "button", value: value(a) }, { id: "door", value: "opened" }] });
    assert.deepEqual([of(events, "button"), of(events, "door")], [["SELF_WRITTEN"], ["ENV_PUSHED"]]);
    assert.deepEqual(verdicts(events), ["pass"]);
  }
});

test("however many writes the mind made in the cycle it acted, the act is still its own", () => {
  const events = lived({ things: 12, cycles: 60, at: [9, 23, 41, 50], report: (a) => [{ id: "button", value: a }] });
  assert.deepEqual(of(events, "button"), ["SELF_WRITTEN", "SELF_WRITTEN", "SELF_WRITTEN", "SELF_WRITTEN"]);
  assert.ok(seals(events).some((s) => (s.activity.changes ?? []).filter((c) => (c.value as { kind?: string }).kind === "write").length > 8), "more than the window holds");
  assert.deepEqual(verdicts(events), ["pass"]);
});

test("each seal keeps what was made of every change: undecided at first, then the agent's, the body's or the region's", () => {
  const events = lived({ report: (a) => [{ id: "button", value: a }], also: (c) => ({ changes: [{ id: "door", value: c }, ...(c === 6 ? [{ id: "wall", value: "echoed" }] : [])], ...(c === 6 ? { reactions: [{ faculty: "echo", action: "echoed" }] } : {}) }) });
  assert.deepEqual(of(events, "door"), [...Array(2).fill("UNDECIDED"), ...Array(12).fill("ENV_PUSHED")]);
  assert.deepEqual(of(events, "wall"), ["HOST_REACTED"]);
  assert.deepEqual(verdicts(events), ["pass"]);
  const seal = seals(events)[10]!;
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(seal)), seal, "the durable log keeps it");
  assert.match(inspectEventLog(events), /button:SELF_WRITTEN/);
});

test("an agent started again is judged from there, and one that matches by a rule of its own is not held to this one", () => {
  const report = (a: unknown) => [{ id: "button", value: a }];
  const events = lived({ report });
  lived({ report, events });
  assert.deepEqual(verdicts(events), ["pass"]);
  const own = lived({ report, t2: { matches: () => false } });
  assert.deepEqual(of(own, "button"), ["ENV_PUSHED"]);
  assert.deepEqual(verdicts(own), ["pass"]);
});

test("an act the body reports is told to be the agent's own; one by a hand the host never declared does not pass", () => {
  const reported = (events: EventLog) => checkConformance(events).results.flatMap((r) => r.claims).filter((c) => c.claim.includes("the body reported")).map((c) => c.verdict);
  const events = lived({ acts: (a) => [a], things: 12, cycles: 30, at: [9, 20] });
  assert.deepEqual(of(events, "body:button"), ["SELF_WRITTEN", "SELF_WRITTEN"]);
  assert.deepEqual([verdicts(events), reported(events)], [["pass"], ["pass"]]);
  assert.match(inspectEventLog(events), /body:button .*press.*:SELF_WRITTEN/);
  const other = lived({ acts: () => [{ by: "lever", do: "pull" }] });
  assert.deepEqual([of(other, "body:lever"), reported(other)], [["ENV_PUSHED"], ["fail"]]);
});

test("a label that the log contradicts is caught", () => {
  const records = lived({ cycles: 40, at: [9, 30], report: (a) => [{ id: "button", value: a }, { id: "door", value: "opened" }] }).all();
  assert.deepEqual(readAgency(records), { asked: true });
  const last = records.reduce((at, r, i) => (r.kind === "activity" && r.activityKind === "cycle-seal" && (r.activity.changes ?? []).some((c) => c.id === "button") ? i : at), -1);
  const saying = (id: string, agency: NonNullable<ActivityEvent["changes"]>[number]["agency"]) =>
    readAgency(records.map((r, i): LogRecord => (i === last && r.kind === "activity" && r.activityKind === "cycle-seal" ? { ...r, activity: { ...r.activity, changes: r.activity.changes!.map((c) => (c.id === id ? { ...c, agency } : c)) } } : r))).defect;
  assert.match(saying("button", "ENV_PUSHED")!, /is what the agent emitted the cycle before, and is said to be ENV_PUSHED/);
  assert.match(saying("door", "SELF_WRITTEN")!, /shows no emission or write it could be/);
  assert.match(saying("door", "HOST_REACTED")!, /shows no reaction it could be/);
  assert.match(saying("door", "UNDECIDED")!, /was left UNDECIDED/);
});
