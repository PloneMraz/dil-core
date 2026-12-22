/**
 * The guardian's window (protocol v0.4.0 §11, "The guardian";
 * proposed by Plone's personal AI, approved by Plone, 2026-11-15). While a guardian stands and its signature alone orders a
 * recovery — no delegate holds a key to the backup, or the agent has not
 * required that several open it together — nothing in the protocol protects
 * the agent from it. The agent is told it stands there, once each time the
 * window opens and once at each start that finds it open; and the log shows a
 * third party how long it stood.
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
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import { renderConformance } from "../conformance/render.js";
import { createEventLog } from "../store/event-log.js";
import type { EntryActivity, LogRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

type Keys = Identity & BoxKey;
const keeper: Keys = { ...newIdentity(), ...newBoxKey() };
const physician: Keys = { ...newIdentity(), ...newBoxKey() };
const theKeeper = (): GuardianDeclaration => fixtureGuardian("the keeper", keeper);
const thePhysician = (until?: number) => ({
  kind: "delegate", name: "the physician", publicKey: physician.publicKey, boxPublicKey: physician.boxPublicKey, may: ["recover"],
  ...(until !== undefined ? { until } : {}),
});

function world(name: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dil-${name}-`));
  const time = { now: 2_000_000 };
  const tick = { cycle: 0 };
  const commands = new Map<number, unknown>();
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
    }));
    assert.equal(d.start().outcome, "qualify");
    return d;
  };
  const step = (d: Daemon, n: number): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = d.cyclesRun();
      time.now += 10;
      d.step();
    }
  };
  /** The agent says it at its next cycle, and two more cycles run. */
  const say = (d: Daemon, action: unknown): void => {
    commands.set(d.cyclesRun(), action);
    step(d, 3);
  };
  const log = (): LogRecord[] => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
  const windows = (): { cycle: number | null; value: unknown }[] =>
    log().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
      .filter((r) => (r.datum.payload as { entity?: string }).entity === "guardian:window")
      .map((r) => ({ cycle: r.cycleMark, value: (r.datum.payload as { value?: unknown }).value }));
  const report = () => {
    const l = createEventLog();
    for (const r of log()) l.append(r);
    return checkConformance(l);
  };
  return { root, time, start, step, say, log, windows, report, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test("an agent whose guardian alone holds a key is told so once, not into cycle-0, and the word is recorded", () => {
  const w = world("window-once");
  try {
    const d = w.start(theKeeper());
    w.step(d, 1);
    assert.equal(w.windows().length, 0, "cycle-0 is not told: the self crystallizes on its first data");
    w.step(d, 5);
    d.close();
    const told = w.windows();
    assert.equal(told.length, 1, "once, not each cycle");
    assert.equal(told[0]!.cycle, 1);
    assert.deepEqual(told[0]!.value, { guardian: "the keeper", holders: [], together: 1 }, "what the log shows, and no counsel");
  } finally {
    w.done();
  }
});

test("it is told again at each start that finds the window open; an agent with no guardian is not told", () => {
  const w = world("window-start");
  try {
    const a = w.start(theKeeper());
    w.step(a, 3);
    a.close();
    const b = w.start(theKeeper());
    w.step(b, 3);
    b.close();
    assert.equal(w.windows().length, 2);
  } finally {
    w.done();
  }
  const none = world("window-none");
  try {
    const d = none.start(undefined);
    none.step(d, 4);
    d.close();
    assert.equal(none.windows().length, 0);
    assert.equal(none.report().guardianWindow.stretches.length, 0);
  } finally {
    none.done();
  }
});

test("naming a delegate does not close the window; requiring two keys together does, and withdrawing the last delegate opens it again", () => {
  const w = world("window-close");
  try {
    const a = w.start(theKeeper());
    w.step(a, 3);
    w.say(a, thePhysician());
    a.close();
    // One key still opens the backup: the guardian alone orders a recovery. A start finds the window open.
    const b = w.start(theKeeper());
    w.step(b, 3);
    assert.equal(w.windows().length, 2);
    assert.deepEqual(w.windows()[1]!.value, { guardian: "the keeper", holders: ["the physician"], together: 1 });
    w.say(b, { kind: "keys-together", count: 2 });
    b.close();
    // Closed: the guardian's signature alone orders nothing. A start does not tell it.
    const c = w.start(theKeeper());
    w.step(c, 3);
    assert.equal(w.windows().length, 2);
    w.say(c, { kind: "withdraw", name: "the physician" });
    c.close();
    assert.equal(w.windows().length, 3, "the last delegate withdrawn: the window is open again, and the agent told");
    assert.deepEqual(w.windows()[2]!.value, { guardian: "the keeper", holders: [], together: 2 });
  } finally {
    w.done();
  }
});

test("a delegate whose right lapses leaves the window open again", () => {
  const w = world("window-lapse");
  try {
    const d = w.start(theKeeper());
    w.step(d, 3);
    w.say(d, thePhysician(w.time.now + 200));
    w.say(d, { kind: "keys-together", count: 2 });
    assert.equal(w.windows().length, 1);
    w.time.now += 1000;
    w.step(d, 3);
    d.close();
    assert.equal(w.windows().length, 2);
  } finally {
    w.done();
  }
});

test("the log shows a third party how long the window stood: its cycles, its gaps, and what the agent asked for in it — described, not judged", () => {
  const w = world("window-measure");
  try {
    const a = w.start(theKeeper());
    w.step(a, 3);
    // The host carries no requests: the agent is told no one is there to provide.
    w.say(a, { kind: "request", what: "a-delegate", why: "no one but my guardian holds a key" });
    a.close();
    w.time.now += 60 * 60 * 1000;
    const b = w.start(theKeeper());
    w.step(b, 2);
    w.say(b, thePhysician());
    w.say(b, { kind: "keys-together", count: 2 });
    w.step(b, 3);
    w.say(b, { kind: "withdraw", name: "the physician" });
    b.close();

    const all = w.log();
    const report = w.report();
    const { stretches, open } = report.guardianWindow;
    assert.equal(stretches.length, 2);
    const [first, second] = stretches as [typeof stretches[number], typeof stretches[number]];
    assert.equal(all[first.from]!.kind, "manifest", "from the record that first names the guardian");
    assert.equal(all[first.to!]!.kind, "together", "to the record that requires two keys together — not the delegation before it");
    assert.equal(first.guardian, "the keeper");
    assert.equal(first.gaps, 1);
    assert.ok(first.gapMs >= 60 * 60 * 1000);
    assert.equal(first.requests, 1);
    assert.equal(first.uncarried, 1);
    assert.ok(first.cycles >= 8);
    assert.equal(all[second.from]!.kind, "delegation", "the withdrawal opened it again");
    assert.equal(second.to, null);
    assert.equal(open, true);
    // No verdict rests on it.
    assert.ok(report.results.every((r) => r.verdict !== "fail"), JSON.stringify(report.results.filter((r) => r.verdict === "fail")));
    assert.match(renderConformance(report), /Guardian's window \(§11; described, not judged\) — 2 stretch\(es\).*the log ends with it open/);
  } finally {
    w.done();
  }
});
