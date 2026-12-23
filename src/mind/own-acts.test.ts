/**
 * What the agent did is among what it met (protocol v0.4.1 §4, §6.6; Plone,
 * 2026-12-23): the host declares what the agent can act by, and the mind learns
 * from what it did, and from having done nothing.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkConformance } from "../conformance/checker.js";
import { readOwnActs } from "../conformance/own-acts.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { checkPrecondition } from "../precondition/gate.js";
import { createDaemon } from "../runtime/daemon.js";
import { scriptedSource } from "../runtime/host-source.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import type { ActivityEvent, CycleSealActivity, GapRecord, LogRecord, ManifestRecord } from "../store/resist-event.js";
import { MIND_SHOWN } from "./decisions.js";
import { fixtureAgent } from "./fixture-agent.js";
import type { Happening } from "./guess.js";
import { createMind } from "./mind.js";
import type { Model } from "./model.js";
import { standingModel } from "./models/standing.js";

const BUTTON = { id: "button", does: ["press"] };
const press = { by: "button", do: "press" };

/** Presses when told to, and keeps what it was last shown. */
function hand() {
  const h = { next: false, shown: [] as readonly Happening[] };
  const model: Model = {
    ...standingModel,
    concludes: (q) => ((h.shown = q.happened), standingModel.concludes(q)),
    propose: () => (h.next ? ((h.next = false), { action: press }) : null),
  };
  return { h, model };
}
/** Pressed in these cycles, by no order of its own. */
const PRESSED = (i: number): boolean => (i * i + (i >> 2)) % 5 < 2;
const own = (shown: readonly Happening[]) => shown.filter((x) => x.of.startsWith("own act")).map((x) => [x.cycle, x.of, x.value]);
const didOf = (events: EventLog): ActivityEvent["did"][] =>
  events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal").map((r) => r.activity.did);

/** A lamp that is lit so many cycles after the button was pressed, and dark otherwise. */
function lamp(after: number, declared: boolean, cycles = 80) {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, declared ? { effectors: [BUTTON] } : {});
  for (let i = 0; i < cycles; i++) {
    h.next = PRESSED(i);
    a.step(["lamp", i >= after && PRESSED(i - after) ? "lit" : "dark"]);
  }
  return a;
}

test("what the agent did is learned from: a lamp that is lit by its own press comes to be foreseen", () => {
  const a = lamp(1, true);
  assert.match(a.marks("lamp").slice(40), /^·+$/);
  assert.ok(a.guesses().some((g) => g.then.of === "lamp" && g.when.some((c) => c.of === "own act:button")), "by a guess that names its own act");
  const claims = checkConformance(a.events).results.flatMap((r) => r.claims).filter((c) => c.claim.includes("the mind did"));
  assert.deepEqual(claims.map((c) => c.verdict), ["pass"]);
});

test("and so is having done nothing, where the host says what it could have done: what comes later than the act is foreseen only then", () => {
  assert.match(lamp(2, true).marks("lamp").slice(40), /^·+$/);
  assert.match(lamp(2, false).marks("lamp").slice(40), /[x?]/, "with no effector declared a cycle with no act leaves nothing to count by");
});

test("the seal says what was done, and what the mind has at hand it makes again from there", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON, { id: "wheel" }] });
  const cycle = (i: number) => ((h.next = PRESSED(i)), a.step(["lamp", "dark"]));
  for (let i = 0; i < 8; i++) cycle(i);
  const lived = own(h.shown);
  assert.deepEqual(lived, [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [["own act:button", PRESSED(i) ? "press" : null], ["own act:wheel", null]].map(([of, value]) => [i, of, value])));
  assert.deepEqual(didOf(a.events).map((d) => d?.map((x) => x.act)), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (PRESSED(i) ? [press] : undefined)));
  // Another mind over the same store, with nothing at hand: it reads the same.
  const whole = h.shown;
  a.use(model);
  cycle(8);
  assert.deepEqual(h.shown.filter((x) => x.cycle < 7), whole.filter((x) => x.cycle < 7));
  assert.deepEqual(own(h.shown).slice(0, lived.length), lived);
});

test("an act is kept whatever came between: a cycle in which nothing returned, and one in which only the mind's own writes did", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  a.step(["lamp", "dark"]);
  h.next = true;
  a.step(["lamp", "dark"]);
  a.step();
  a.step();
  a.step(["lamp", "lit"]);
  assert.deepEqual(own(h.shown), [[0, "own act:button", null], [1, "own act:button", "press"], [2, "own act:button", null], [3, "own act:button", null]]);
});

test("what was withheld was not done, and what goes to the keeper is no act on the region", () => {
  const { h, model } = hand();
  let effector = true;
  const asks: Model = { ...model, propose: (c) => (c.cycle === 3 ? { action: { kind: "request", what: "storage" } } : model.propose!(c)) };
  const a = fixtureAgent(asks, undefined, false, { effectors: [BUTTON], parts: () => ({ mind: true, effector }) });
  for (let i = 0; i < 6; i++) {
    effector = i !== 1;
    h.next = i < 3;
    a.step(["lamp", "dark"]);
  }
  assert.deepEqual(own(h.shown).map(([, , value]) => value), ["press", null, "press", null, null]);
  assert.deepEqual(didOf(a.events).map((d) => d?.length), [1, undefined, 1, undefined, undefined, undefined]);
});

test("nothing the region returns is taken for an act of the agent's (INV-6)", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  for (let i = 0; i < 6; i++) a.step(["own act:button", "press"], ["lamp", "dark"]);
  const said = own(h.shown).map(([, , value]) => value);
  assert.deepEqual(said, [null, null, null, null, null]);
  a.use(model);
  a.step(["lamp", "dark"]);
  assert.deepEqual(own(h.shown).map(([, , value]) => value), [null, null, null, null, null, null], "nor when it is made again from the store");
});

test("what was done takes no return's place among the latest", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON, { id: "wheel" }] });
  for (let i = 0; i < MIND_SHOWN + 10; i++) a.step(["lamp", "dark"]);
  const per = (of: string) => h.shown.filter((x) => x.of === of).length;
  assert.deepEqual([per("lamp"), per("own act:button"), per("own act:wheel")], [MIND_SHOWN, MIND_SHOWN, MIND_SHOWN]);
});

const host = (effectors?: HostDeclaration["effectors"]): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
  ...(effectors !== undefined ? { effectors } : {}),
});

test("the host declares its effectors and what each can do, each start records them, and the mind is told", () => {
  const { h, model } = hand();
  const events = createEventLog();
  const data = createDataStore();
  const inputs = (n: number): HostCycleInput[] => Array.from({ length: n }, () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "lamp", value: "dark" }, t: 1 }], changes: [] }));
  const run = (effectors: HostDeclaration["effectors"], n: number): void => {
    const d = createDaemon({
      host: host(effectors), source: scriptedSource(inputs(n)), data, events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" },
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: createMind(model).rule }), t6: createT6(), t7: createT7(), t8: createT8() },
    });
    assert.equal(d.start().outcome, "qualify");
    while (d.step());
  };
  run([BUTTON], 3);
  assert.deepEqual(own(h.shown), [[0, "own act:button", null], [1, "own act:button", null]]);
  run([BUTTON, { id: "mouth" }], 1);
  const manifest = events.all()[0] as ManifestRecord;
  const gap = events.all().find((r): r is GapRecord => r.kind === "gap")!;
  assert.deepEqual(manifest.effectors, [BUTTON]);
  assert.deepEqual(gap.effectors, [BUTTON, { id: "mouth" }]);
  for (const r of [manifest, gap]) assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
});

test("an effector that is not wholly declared, or that says what its act brings, does not start the loop", () => {
  const refused = (effectors: unknown, why: RegExp): void => {
    const g = checkPrecondition(host(effectors as HostDeclaration["effectors"]));
    assert.equal(g.outcome, "non-start");
    assert.match(g.outcome === "non-start" ? g.reason : "", why);
  };
  refused([{ does: ["press"] }], /an effector has no name/);
  refused([BUTTON, BUTTON], /two effectors bear one name/);
  refused([{ ...BUTTON, brings: "light" }], /says "brings" of itself/);
  refused([{ id: "button", does: [] }], /does not list what can be done with it/);
  refused([{ id: "button", does: ["press", null] }], /null, which stands for doing nothing/);
  refused([{ id: "button", does: [{ at: 1 }, { at: 1 }] }], /lists one act twice/);
  assert.equal(checkPrecondition(host([BUTTON, { id: "mouth" }])).outcome, "qualify");
});

test("a seal that says the mind did what it did not is caught from the log", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  for (let i = 0; i < 3; i++) ((h.next = true), a.step(["lamp", "dark"]));
  const records = a.events.all();
  assert.deepEqual(readOwnActs(records), { asked: true });
  const seal = records.find((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.did !== undefined)!;
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(seal)), seal, "and the durable log keeps it");
  const { emission } = seal.activity.did![0]!;
  const changed = (at: number, to: (r: LogRecord) => unknown) => readOwnActs(records.map((r, i) => (i === at ? (to(r) as LogRecord) : r))).defect;
  const saying = (did: ActivityEvent["did"]) => changed(records.indexOf(seal), () => ({ ...seal, activity: { ...seal.activity, did } }));
  assert.match(saying([{ act: { by: "button", do: "pull" }, emission }])!, /is of another act/);
  assert.match(saying([{ act: press, emission: 0 }])!, /is no emission of the mind's in that cycle/);
  assert.match(changed(emission, (r) => ({ ...r, withheld: true }))!, /did not reach the region/);
});
