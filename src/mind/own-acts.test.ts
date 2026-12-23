/**
 * What the agent did is among what it met (protocol v0.4.1 §4, §6.6; Plone,
 * 2026-12-23): the host declares what the agent can act by, and the mind learns
 * from what it did, and from having done nothing.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkConformance } from "../conformance/checker.js";
import { resisting } from "../conformance/first-meetings.js";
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
/** Of each cycle, the acts its seal says the body reported, and whose T2 told each to be. */
const reportsOf = (events: EventLog) =>
  events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal").map((r) => (r.activity.changes ?? []).filter((c) => c.datum !== undefined).map((c) => [c.value, c.agency]));
/** T2 draws its line at the third cycle: until then no act is known to be the agent's. */
const DRAWN = 2;
const NOT_KNOWN = { known: false };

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
  const claims = checkConformance(a.events).results.flatMap((r) => r.claims).filter((c) => c.claim.includes("the body reported"));
  assert.deepEqual(claims.map((c) => c.verdict), ["pass"]);
});

test("and so is having done nothing, where the host says what it could have done: what comes later than the act is foreseen only then", () => {
  assert.match(lamp(2, true).marks("lamp").slice(40), /^·+$/);
  assert.match(lamp(2, false).marks("lamp").slice(40), /[x?]/, "with no effector declared a cycle with no act leaves nothing to count by");
});

test("what the mind has at hand of what was done it makes again from the seals", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON, { id: "wheel" }] });
  const cycle = (i: number) => ((h.next = PRESSED(i)), a.step(["lamp", "dark"]));
  for (let i = 0; i < 8; i++) cycle(i);
  const lived = own(h.shown);
  // The press of cycle 0 is reported before T2 has drawn its line: whether it was done is not known.
  assert.ok(PRESSED(0));
  assert.deepEqual(lived, [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [["own act:button", i === 0 ? NOT_KNOWN : PRESSED(i) ? "press" : null], ["own act:wheel", null]].map(([of, value]) => [i, of, value])));
  assert.deepEqual(reportsOf(a.events), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i > 0 && PRESSED(i - 1) ? [[press, i < DRAWN ? "UNDECIDED" : "SELF_WRITTEN"]] : [])));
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
  for (let i = 0; i < 3; i++) a.step(["lamp", "dark"]);
  h.next = true;
  a.step(["lamp", "dark"]);
  a.step();
  a.step();
  a.step(["lamp", "lit"]);
  assert.deepEqual(own(h.shown).slice(-3), [[3, "own act:button", "press"], [4, "own act:button", null], [5, "own act:button", null]]);
});

test("the body's report is a datum like any that comes, tagged and run through every layer, and is no return", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, true, { effectors: [BUTTON] });
  for (let i = 0; i < 8; i++) ((h.next = i === 4), a.step(["lamp", "dark"]));
  const [id, datum] = a.data.entries().find(([k]) => k.startsWith("act-"))!;
  assert.deepEqual([id, datum.payload, datum.open], ["act-5-0", { entity: "body:button", value: "press" }, { domain: "body", source: "own-body", about: "body:button", kind: "act" }]);
  assert.equal(Object.keys(datum.fixed).length, 4);
  const lines = a.events.all().filter((r) => r.kind === "activity" && "datumId" in r && r.datumId === id).map((r) => (r.kind === "activity" && r.activityKind === "layer-exit" ? r.layer : (r as { activityKind: string }).activityKind));
  assert.deepEqual(lines, ["entry", 1, 2, 3, 4, 5, 6, 7, 8]);
  // Nothing was expected of it, nothing resisted in it, and it is not demanded again.
  assert.equal(a.events.all().some((r) => JSON.stringify(r).includes("body:button") && (r.kind === "scar" || (r.kind === "activity" && (r.activityKind === "expectation" || r.activityKind === "resistance-reading")))), false);
});

/** A hand that slips at every third press, over a lamp that a press made lights; what it says of a slip is `slipped`. */
function slipping(slipped: (command: unknown) => readonly unknown[]) {
  const { h, model } = hand();
  let nth = 0;
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON], hand: (commands) => (commands.length === 0 || ++nth % 3 !== 0 ? commands : slipped(commands[0])) });
  for (let i = 0; i < 120; i++) {
    h.next = PRESSED(i);
    // The hand moves between two cycles, before the lamp is seen: so is it here.
    a.step(["lamp", i > 0 && PRESSED(i - 1) && (nth + 1) % 3 !== 0 ? "lit" : "dark"]);
  }
  const casts = a.events.all().filter((r) => r.kind === "activity" && r.activityKind === "cast" && r.of.startsWith("act:")).length;
  const scars = a.events.all().filter((r) => r.kind === "scar" && r.event.source_id === "body:button");
  return { a, h, casts, kinds: scars.map((r) => (r.kind === "scar" ? r.event.mismatch_kind : "")), read: readOwnActs(a.events.all()) };
}
const NOT_DONE = { by: "button", do: null };

test("a hand that says it did nothing resists the command, and the mind learns from what was done", () => {
  const { a, h, casts, kinds, read } = slipping(() => [NOT_DONE]);
  assert.ok(kinds.length > 5 && kinds.every((k) => k === "value-mismatch"));
  // The last command is made in the last cycle, and has no answer yet.
  assert.equal(kinds.length, Math.floor((casts - 1) / 3));
  assert.deepEqual([read.defect, read.commands, read.unanswered], [undefined, casts, 0]);
  assert.match(a.marks("lamp").slice(60), /^·+$/);
  assert.ok(own(h.shown).every(([, , value]) => value === "press" || value === null));
  const scar = a.events.all().find((r) => r.kind === "scar" && r.event.source_id === "body:button")!;
  assert.ok(scar.kind === "scar");
  const said = (x: unknown) => (x as { value: unknown }).value;
  assert.deepEqual([said(scar.event.expected), said(scar.event.received)], [{ entity: "body:button", value: "press" }, { entity: "body:button", value: null }]);
});

test("a body that says nothing of a command is met as a silence, and whether it was done is not known", () => {
  const { a, h, casts, kinds, read } = slipping(() => []);
  assert.ok(kinds.length > 5 && kinds.every((k) => k === "absence"));
  assert.deepEqual([read.defect, read.commands, read.unanswered], [undefined, casts, kinds.length]);
  assert.equal(resisting(a.events.all(), a.events.all().filter((r) => r.kind === "scar")).some((x) => x.event.source_id === "body:button"), false, "and stands for no source outside");
  assert.match(checkConformance(a.events).results.find((r) => r.id === "5")!.detail, new RegExp(`${kinds.length} scar\\(s\\) of the agent's own body, Mode-A's`));
  assert.ok(own(h.shown).some(([, , value]) => JSON.stringify(value) === JSON.stringify(NOT_KNOWN)));
  const claim = checkConformance(a.events).results.flatMap((r) => r.claims).find((c) => c.claim.includes("the body reported"))!;
  assert.deepEqual([claim.verdict, claim.claim.includes(`${kinds.length} of ${casts} the body never answered`)], ["pass", true]);
  const whole = h.shown;
  a.use({ ...standingModel, concludes: (q) => ((h.shown = q.happened), null) });
  a.step(["lamp", "dark"]);
  assert.deepEqual(own(h.shown).filter(([c]) => (c as number) > 60 && (c as number) < 118), own(whole).filter(([c]) => (c as number) > 60 && (c as number) < 118), "and the same when it is made again from the store");
});

test("a hand slower than the loop answers within its time, each command its own", () => {
  const { h, model } = hand();
  const waiting: { readonly act: unknown; readonly at: number }[] = [];
  let now = 0;
  const a = fixtureAgent(model, undefined, false, {
    effectors: [{ ...BUTTON, within: { cycles: 3 } }],
    hand: (commands) => (waiting.push(...commands.map((act) => ({ act, at: now + 2 }))), waiting.splice(0, waiting.filter((x) => x.at <= now).length).map((x) => x.act)),
  });
  for (; now < 14; now++) ((h.next = now === 4 || now === 5), a.step(["lamp", "dark"]));
  // Commanded at 4 and 5, handed over at 5 and 6, reported with 7 and 8.
  assert.deepEqual(own(h.shown).filter(([c]) => (c as number) >= 3 && (c as number) < 9).map(([, , v]) => v), [null, NOT_KNOWN, NOT_KNOWN, "press", "press", null]);
  assert.deepEqual(readOwnActs(a.events.all()), { asked: true, commands: 2, unanswered: 0 });
  assert.equal(a.events.all().some((r) => r.kind === "scar" && r.event.source_id === "body:button"), false);
});

test("a hand that did other than it was told is the region's doing: a return, that resists, and no act of the mind's", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, true, { effectors: [BUTTON], hand: (commands) => commands.map(() => ({ by: "button", do: "pull" })) });
  for (let i = 0; i < 9; i++) ((h.next = i === 4), a.step(["lamp", "dark"]));
  assert.deepEqual(reportsOf(a.events)[5], [[{ by: "button", do: "pull" }, "ENV_PUSHED"]]);
  assert.ok(h.shown.some((x) => x.of === "body:button" && x.value === "pull" && x.cycle === 5));
  assert.ok(own(h.shown).every(([, , value]) => value === null), "by its own act it did nothing");
  const whole = h.shown;
  const met = a.events.all().filter((r) => r.kind === "scar" && r.event.source_id === "body:button");
  assert.equal(met.length, 1, "resisted once, and not owed again");
  a.use(model);
  a.step(["lamp", "dark"]);
  assert.deepEqual(h.shown.filter((x) => x.cycle < 8), whole.filter((x) => x.cycle < 8), "and the same when it is made again from the store");
});

test("what was withheld was not done; what goes to the keeper is no act on the region; and with the senses stopped nothing is known of what was done", () => {
  const { h, model } = hand();
  let effector = true;
  let sensing = true;
  const asks: Model = { ...model, propose: (c) => (c.cycle === 5 ? { action: { kind: "request", what: "storage" } } : model.propose!(c)) };
  const a = fixtureAgent(asks, undefined, false, { effectors: [BUTTON], parts: () => ({ mind: true, effector, sensing }) });
  for (let i = 0; i < 10; i++) {
    effector = i !== 3;
    sensing = i !== 7;
    h.next = i >= 2 && i < 5;
    a.step(...(sensing ? [["lamp", "dark"] as const] : []));
  }
  const known = [[2, "press"], [3, null], [4, "press"], [5, null], [6, NOT_KNOWN], [7, null], [8, null]];
  assert.deepEqual(own(h.shown).filter(([cycle]) => (cycle as number) >= 2).map(([cycle, , value]) => [cycle, value]), known);
  a.use(model);
  a.step(["lamp", "dark"]);
  assert.deepEqual(own(h.shown).filter(([cycle]) => (cycle as number) >= 2).map(([cycle, , value]) => [cycle, value]), [...known, [9, null]], "nor when it is made again from the store");
});

test("the body's report answers no expectation of the region's: an act that brings nothing back is still met with silence", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  for (let i = 0; i < 4; i++) a.step(["lamp", "dark"]);
  h.next = true;
  a.step(["lamp", "dark"]);
  a.step();
  assert.ok(a.events.all().some((r) => r.kind === "activity" && r.activityKind === "resistance-reading" && r.entity === "way:outside" && r.cycleMark === 5));
});

test("an act that cannot be written down, or that is nothing, is refused before the cycle begins", () => {
  for (const act of [null, undefined, () => 1, { by: "button", do: undefined }]) {
    const a = fixtureAgent(standingModel, undefined, false, { effectors: [BUTTON], hand: () => [act] });
    assert.throws(() => a.step(["lamp", "dark"]), /what cannot be written down, or nothing with no effector named/);
    assert.equal(a.events.size(), 0);
  }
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

test("what was done takes no return's place: of a lamp, its latest returns are remembered, and what was done around each", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON, { id: "wheel" }] });
  for (let i = 0; i < MIND_SHOWN + 10; i++) a.step(["lamp", "dark"]);
  const per = (of: string) => h.shown.filter((x) => x.of === of).length;
  // What was done after the return before the first of them is among it: it is what that one came of.
  assert.deepEqual([per("lamp"), per("own act:button"), per("own act:wheel")], [MIND_SHOWN, MIND_SHOWN + 1, MIND_SHOWN + 1]);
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
  refused([{ ...BUTTON, within: 3 }], /does not say how soon/);
  refused([{ ...BUTTON, within: { cycles: 0 } }], /does not say how soon/);
  refused([{ id: "button", does: [] }], /does not list what can be done with it/);
  refused([{ id: "button", does: ["press", null] }], /null, which stands for doing nothing/);
  refused([{ id: "button", does: [{ at: 1 }, { at: 1 }] }], /lists one act twice/);
  assert.equal(checkPrecondition(host([BUTTON, { id: "mouth" }])).outcome, "qualify");
  assert.equal(checkPrecondition(host([{ ...BUTTON, within: { ms: 500 } }])).outcome, "qualify");
});

test("a report the log does not bear out is caught", () => {
  const { h, model } = hand();
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  for (let i = 0; i < 5; i++) ((h.next = i === 3), a.step(["lamp", "dark"]));
  // A loop with no daemon writes no manifest: what the host declares is put in place of its first record.
  const declared = (effectors: HostDeclaration["effectors"]) => ({ kind: "gap", effectors }) as unknown as LogRecord;
  const records = [declared([BUTTON]), ...a.events.all().slice(1)];
  assert.deepEqual(readOwnActs(records), { asked: true, commands: 1, unanswered: 0 });
  assert.match(readOwnActs([declared([]), ...records.slice(1)]).defect!, /by button, which the host had not declared/);
  const at = records.findIndex((r) => r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.changes?.some((c) => c.datum !== undefined));
  const seal = records[at] as CycleSealActivity;
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(seal)), seal, "and the durable log keeps it");
  const saying = (change: (c: NonNullable<ActivityEvent["changes"]>[number]) => object | null) =>
    readOwnActs(records.map((r, i): LogRecord => (i === at ? { ...seal, activity: { ...seal.activity, changes: seal.activity.changes!.flatMap((c) => (c.datum === undefined ? [c] : [change(c)].filter((x) => x !== null))) as ActivityEvent["changes"] & object } } : r))).defect;
  assert.match(saying((c) => ({ ...c, value: { by: "button", do: "pull" } }))!, /is said to be of another act than it is/);
  assert.match(saying((c) => ({ ...c, datum: "act-9-9" }))!, /did not enter in that cycle as a report/);
  assert.match(saying(() => null)!, /whose act it was is not said/);
  assert.match(saying(({ cast: _, ...c }) => c)!, /neither the body's answer nor its silence/);
  assert.match(saying((c) => ({ ...c, cast: 0 }))!, /no command by that effector still waiting/);
});
