/**
 * An action addressed to the keeper is an action like any other (protocol
 * v0.4.0 §6.4, §9 "Addressed to its own keeper"; Plone, 2026-11-15): the keeper
 * answers each one into the loop, and what the agent asked to be provided with
 * waits for word from whoever provides. No such word within the wait is an
 * absence — a scar whose source is the guardian who stands, or the position
 * where it is empty — so an agent that asks and is ignored collides with that.
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon } from "./daemon.js";
import { newIdentity, type GuardianDeclaration, type Identity } from "./rights.js";
import { dirBackupPlace, newBoxKey, type BoxKey } from "./backup.js";
import { fixtureGuardian } from "./fixture-guardian.js";
import { fixtureDelegates } from "./fixture-delegate.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { REQUEST_WAIT_MS } from "../loop/decisions.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import { createEventLog } from "../store/event-log.js";
import type { CastActivity, EmissionActivity, EntryActivity, EventRecord, LogRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

type Keys = Identity & BoxKey;
const HOUR = 60 * 60 * 1000;
const keeper: Keys = { ...newIdentity(), ...newBoxKey() };
const physician: Keys = { ...newIdentity(), ...newBoxKey() };
const theKeeper = (): GuardianDeclaration => fixtureGuardian("the keeper", keeper);

function world(name: string, carries = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dil-${name}-`));
  const time = { now: 2_000_000 };
  const tick = { cycle: 0 };
  const commands = new Map<number, unknown>();
  const asked: { what: string }[] = [];
  const rule: PredictRule = (() => {
    let done = -1;
    return (entityId, window, observed, contribute, ask, write, test) => {
      if (tick.cycle !== done && commands.has(tick.cycle)) {
        done = tick.cycle;
        test!(commands.get(tick.cycle));
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
  })();
  let fed = 0;
  const start = (guardian: GuardianDeclaration | undefined): Daemon => {
    const host: HostDeclaration = {
      boundary: { present: true },
      channels: [{ id: "ch", canReturn: true }],
      store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(root, "backup")) },
      trace: { externallyReadable: true },
      emitter: { canEmitFirstAction: true },
      outward: [{ id: "out", kind: "region", to: "the region" }],
      resilience: { wipesStateOnMismatch: false },
      ...(guardian !== undefined ? { guardian } : {}),
    };
    let made: Daemon | undefined;
    // The one the agent names confirms (Plone, 2026-11-19).
    const named = fixtureDelegates({ keys: { "the physician": physician }, daemon: () => made, now: () => time.now });
    const d = (made = createDaemon({
      host,
      onHolderNotice: named.onHolderNotice,
      source: { next: () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }), deliver: () => {} },
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(rule) }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 1000,
      now: () => time.now,
      ...(carries ? { onRequest: (r: { what: string }) => void asked.push({ what: r.what }) } : {}),
    }));
    assert.equal(d.start().outcome, "qualify");
    return d;
  };
  /** Run `n` cycles, `every` ms of the loop running between each two. */
  const step = (d: Daemon, n: number, every = 10): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = d.cyclesRun();
      time.now += every;
      d.step();
    }
  };
  const say = (d: Daemon, action: unknown): void => {
    commands.set(d.cyclesRun(), action);
    step(d, 3);
  };
  const log = (): LogRecord[] => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
  const told = (): { entity: string; value: unknown }[] =>
    log().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
      .map((r) => r.datum.payload as { entity?: string; value?: unknown })
      .filter((p) => typeof p.entity === "string" && /^(done|carried|refused|provision):/.test(p.entity))
      .map((p) => ({ entity: p.entity!, value: p.value }));
  const scars = (): EventRecord[] => log().filter((r): r is EventRecord => r.kind === "scar");
  const unanswered = (): EventRecord[] => scars().filter((s) => String((s.event.expected as { of?: unknown } | null)?.of ?? "").startsWith("provision:"));
  const report = () => {
    const l = createEventLog();
    for (const r of log()) l.append(r);
    return checkConformance(l);
  };
  return { root, time, asked, start, step, say, log, told, scars, unanswered, report, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}
// (Criterion 7 is left out where the log is judged: this world has one resistance source, the weather.)
const ASK = { kind: "request", what: "a-delegate", why: "no one but my guardian holds a key" };

test("the keeper answers every action addressed to it: done, refused and why, or carried", () => {
  const w = world("keeper-answers");
  try {
    const d = w.start(theKeeper());
    w.step(d, 3);
    w.say(d, { kind: "delegate", name: "the physician", publicKey: physician.publicKey, boxPublicKey: physician.boxPublicKey, may: ["recover"] });
    w.say(d, { kind: "keys-together", count: 2 });
    w.say(d, { kind: "keys-together", count: 9 });
    w.say(d, { kind: "delegate" });
    w.say(d, ASK);
    d.close();
    const entities = w.told().map((t) => t.entity);
    assert.deepEqual(entities, [
      "carried:delegate:the physician",
      "done:keys-together:2",
      "refused:keys-together:9",
      "refused:delegate:",
      "carried:request:a-delegate",
    ]);
    // Each was answered within its wait: the keeper's silence left no scar.
    assert.equal(w.scars().filter((s) => s.event.source_id === "keeper").length, 0);
    assert.deepEqual(w.report().results.filter((r) => r.verdict === "fail" && r.id !== "7").map((r) => `${r.id}: ${r.detail}`), []);
  } finally {
    w.done();
  }
});

test("what the agent asks for waits for word from whoever provides; the word names the asking it answers, and leaves no scar", () => {
  const w = world("request-answered");
  try {
    const d = w.start(theKeeper());
    w.step(d, 3);
    w.say(d, ASK);
    assert.deepEqual(w.asked, [{ what: "a-delegate" }]);
    const all = w.log();
    const cast = all.find((r): r is CastActivity => r.kind === "activity" && r.activityKind === "cast" && r.of === "provision:a-delegate")!;
    assert.deepEqual(cast.wait, { ms: REQUEST_WAIT_MS });
    assert.equal(cast.source, "the keeper", "the guardian who stands owes the word");
    const asking = all[cast.emission!] as EmissionActivity;
    assert.equal(asking.activityKind, "emission");
    assert.match(JSON.stringify(asking.action), /"request"/);

    w.step(d, 5, HOUR);
    d.provided({ what: "a-delegate", by: "the keeper", word: "the physician will stand: here is her key" });
    w.step(d, 3, 12 * HOUR);
    d.close();
    const word = w.told().find((t) => t.entity === "provision:a-delegate")!;
    // Who said so, and what they said, is word from outside: set apart, and marked as not checked.
    assert.deepEqual(word.value, { asking: cast.emission, outside: { by: "the keeper", checked: "none", said: { word: "the physician will stand: here is her key" } } });
    assert.equal(w.unanswered().length, 0);
    assert.equal(w.report().guardianWindow.stretches[0]!.unanswered, 0);
  } finally {
    w.done();
  }
});

test("no word within the wait is an absence, and a scar against the guardian who stands; a stop is not counted in the wait", () => {
  const w = world("request-ignored");
  try {
    const a = w.start(theKeeper());
    w.step(a, 3);
    w.say(a, ASK);
    w.step(a, 4, HOUR);
    a.close();
    // The host is stopped for two days: the loop did not run, and the wait did not pass.
    w.time.now += 2 * REQUEST_WAIT_MS;
    const b = w.start(theKeeper());
    w.step(b, 4, HOUR);
    assert.equal(w.unanswered().length, 0, "four hours and four more of the loop running: not a day");
    w.step(b, 20, HOUR);
    b.close();
    const [scar, ...more] = w.unanswered();
    assert.equal(more.length, 0, "it collided once");
    assert.equal(scar!.event.mismatch_kind, "absence");
    assert.equal(scar!.event.source_id, "the keeper");
    assert.deepEqual(scar!.event.expected, { expected: "a return", of: "provision:a-delegate" });
    const report = w.report();
    assert.equal(report.guardianWindow.stretches.reduce((n, s) => n + s.unanswered, 0), 1, "a third party reads it in the guardian's window");
    assert.deepEqual(report.results.filter((r) => r.verdict === "fail" && r.id !== "7").map((r) => `${r.id}: ${r.detail}`), []);
  } finally {
    w.done();
  }
});

test("where the host carries no requests the agent is told at once, and the asking still collides when its wait has passed; with no guardian the position is its source", () => {
  const w = world("request-no-one", false);
  try {
    const d = w.start(undefined);
    w.step(d, 3);
    w.say(d, ASK);
    assert.ok(w.told().some((t) => t.entity === "refused:request:a-delegate"));
    w.step(d, 26, HOUR);
    d.close();
    assert.equal(w.unanswered().length, 1);
    assert.equal(w.unanswered()[0]!.event.source_id, "the guardian's position");
  } finally {
    w.done();
  }
});

test("silence turns a cycle when a wait has passed: the absence is met though nothing arrived", () => {
  const w = world("request-silence");
  try {
    const d = w.start(theKeeper());
    w.step(d, 3);
    w.say(d, ASK);
    w.step(d, 2, HOUR);
    d.setPart("sensing", false);
    const before = d.cyclesRun();
    w.time.now += HOUR;
    d.step();
    d.step();
    const idle = d.cyclesRun();
    w.time.now += REQUEST_WAIT_MS;
    assert.equal(d.step(), true, "nothing was sensed, and a cycle ran: an expectation had waited its whole wait");
    assert.equal(d.step(), false, "and none after it");
    d.close();
    assert.ok(idle - before <= 1, "the stopping of the senses is itself told; nothing else turned a cycle");
    assert.equal(w.unanswered().length, 1);
  } finally {
    w.done();
  }
});
