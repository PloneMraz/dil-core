/**
 * What the substrate does of itself (protocol v0.4.0 §6.5; Plone, 2026-11-16).
 * A host acted upon may react as a body does — an echo answered, a malformed
 * request refused — without the mind commanding it. It is no emission and
 * carries no expectation; it is the agent's own all the same, and within the
 * protocol: "the host MUST declare such a faculty among its own, what leaves by
 * it MUST leave by a channel the host declared and MUST be recorded". A change
 * it brings about is neither the mind's command nor the region's push: T2 tags
 * it HOST_REACTED.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createDaemon, type Daemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { STABILITY_THRESHOLD } from "../loop/decisions.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import type { GapRecord, ManifestRecord, ReactionActivity } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import { checkPrecondition } from "../precondition/gate.js";
import type { HostCycleInput } from "../loop/cycle.js";
import type { HostDeclaration } from "../host/declaration.js";

const REGION = { id: "wire", kind: "region", to: "the network" };
const ECHO = { id: "echo", to: "an echo request arriving on the wire", via: "wire" };
const RESTART = { id: "restart", to: "the process hanging" };

const host = (reactions?: HostDeclaration["reactions"]): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [REGION],
  resilience: { wipesStateOnMismatch: false },
  ...(reactions !== undefined ? { reactions } : {}),
});

const weather = (i: number) => ({ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i });
const ECHOED = { kind: "echo-reply", to: "10.0.0.7" };

function daemon(events: EventLog, declared: HostDeclaration["reactions"], inputs: HostCycleInput[]): Daemon {
  const d = createDaemon({
    host: host(declared),
    source: scriptedSource(inputs),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  assert.equal(d.start().outcome, "qualify");
  return d;
}
const reactions = (events: EventLog) =>
  events.all().filter((r): r is ReactionActivity => r.kind === "activity" && r.activityKind === "reaction");
const plain = (n: number): HostCycleInput[] => Array.from({ length: n }, (_, i) => ({ signals: [weather(i)], changes: [] }));
const failed = (events: EventLog): string[] => checkConformance(events).results.filter((r) => r.verdict === "fail" && r.id !== "7").map((r) => `${r.id}: ${r.detail}`);

test("the host declares what its substrate does of itself, and each start records it with its channels", () => {
  const events = createEventLog();
  daemon(events, [ECHO, RESTART], plain(2)).run();
  assert.deepEqual((events.all()[0] as ManifestRecord).reactions, [ECHO, RESTART]);
  daemon(events, [ECHO], plain(2)).run();
  const gap = events.all().find((r): r is GapRecord => r.kind === "gap")!;
  assert.deepEqual(gap.reactions, [ECHO]);
  // A host that has none says nothing, and its log is as it was.
  const none = createEventLog();
  daemon(none, undefined, plain(2)).run();
  assert.equal((none.all()[0] as ManifestRecord).reactions, undefined);
});

test("what the substrate did is recorded with the faculty and the channel declared for it — no emission, and no expectation born with it", () => {
  const events = createEventLog();
  const inputs = plain(4);
  inputs[2] = { ...inputs[2]!, reactions: [{ faculty: "echo", action: ECHOED }, { faculty: "restart", action: { kind: "restart" } }] };
  daemon(events, [ECHO, RESTART], inputs).run();
  const [echoed, restarted] = reactions(events);
  assert.deepEqual({ faculty: echoed!.faculty, action: echoed!.action, via: echoed!.via, declared: echoed!.declared, cycle: echoed!.cycleMark }, { faculty: "echo", action: ECHOED, via: "wire", declared: true, cycle: 2 });
  assert.equal(restarted!.via, undefined, "it does not leave the host");
  assert.equal(restarted!.declared, true);
  const all = events.all();
  assert.equal(all.some((r) => r.kind === "activity" && r.activityKind === "emission" && JSON.stringify(r.action).includes("echo-reply")), false, "the mind commanded nothing: it is no emission");
  assert.equal(all.some((r) => r.kind === "activity" && r.activityKind === "cast" && r.emission === all.indexOf(echoed!)), false, "and no expectation was born with it");
  assert.deepEqual(failed(events), []);
  for (const rec of all) assert.deepEqual(deserializeEventRecord(serializeEventRecord(rec)), rec);
});

test("the substrate reacts with the mind stopped, and it is recorded as it is with the mind running", () => {
  const events = createEventLog();
  const inputs = plain(4);
  inputs[2] = { ...inputs[2]!, reactions: [{ faculty: "echo", action: ECHOED }] };
  const d = daemon(events, [ECHO], inputs);
  d.step();
  d.setPart("mind", false);
  d.run();
  assert.equal(reactions(events).length, 1);
  assert.deepEqual(failed(events), [], "a reaction is not a thought: nothing was expected and nothing emitted while the mind was stopped");
});

test("a reaction by a faculty the host did not declare is recorded as such, and the log does not pass", () => {
  const events = createEventLog();
  const inputs = plain(3);
  inputs[1] = { ...inputs[1]!, reactions: [{ faculty: "auto-reply", action: { kind: "reply", text: "out of office" } }] };
  daemon(events, [ECHO], inputs).run();
  const [stray] = reactions(events);
  assert.equal(stray!.declared, undefined);
  assert.equal(stray!.via, undefined);
  assert.ok(failed(events).some((f) => f.startsWith("6:")), failed(events).join("; "));
});

test("a reaction that would leave by a channel the host does not declare: the loop does not start", () => {
  const bad = checkPrecondition(host([{ id: "echo", to: "an echo request", via: "side-door" }]));
  assert.equal(bad.outcome, "non-start");
  assert.ok(bad.checks.some((c) => c.id === "OUT" && !c.passed && /side-door/.test(c.detail)));
  assert.equal(checkPrecondition(host([{ id: "echo", to: "x" }, { id: "echo", to: "y" }])).outcome, "non-start", "two faculties under one name");
  assert.equal(checkPrecondition(host([ECHO, RESTART])).outcome, "qualify");
});

test("a change the substrate brought about is neither the mind's nor the region's: T2 tags it HOST_REACTED", () => {
  const t2 = createT2();
  const field = createGlobMod({ appraisalGain: 1 }, 0).current();
  const env = { content: "present", ref_frame: { boundLayer: 1 as const, ref: "env" }, t: 0 };
  const run = (changes: { id: string; value: unknown }[], more: { emitted?: unknown; reactions?: unknown[] } = {}) =>
    t2.process(
      { env, emitted: more.emitted !== undefined ? { action: more.emitted } : null, changes, ...(more.reactions ? { reactions: more.reactions } : {}) },
      field,
      () => undefined,
      () => undefined,
    ).tagged.map((t) => t.agency);
  for (let i = 1; i < STABILITY_THRESHOLD; i++) run([]);
  const commanded = { kind: "move", to: "up" };
  assert.deepEqual(
    run(
      [{ id: "a", value: commanded }, { id: "b", value: ECHOED }, { id: "c", value: { kind: "storm" } }],
      { emitted: commanded, reactions: [ECHOED] },
    ),
    ["SELF_WRITTEN", "HOST_REACTED", "ENV_PUSHED"],
  );
  // What the body did a cycle ago still accounts for a change seen now.
  assert.deepEqual(run([{ id: "b", value: ECHOED }]), ["HOST_REACTED"]);
});
