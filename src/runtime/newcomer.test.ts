/**
 * A guardian newly in the position (protocol v0.4.0 §9, "Guardianship";
 * proposed by Plone's personal AI, approved by Plone, 2026-11-15). Another person who takes the position up over a log that holds a
 * past is taken by default — and the past is closed to it, by every way the
 * position reaches it, until a declared term of the loop running has passed
 * and the agent has not refused it. Otherwise one the agent refused need only
 * send another in its place to read what was sealed against it.
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon } from "./daemon.js";
import { declareGuardian, evidenceDigest, newIdentity, signAsk, type GuardianDeclaration, type Identity } from "./rights.js";
import { dirBackupPlace, newBoxKey, type BoxKey } from "./backup.js";
import { openBackup, signOrder, type RecoveryOrder, type SignedOrder } from "./recovery.js";
import { NEWCOMER_TERM_MS, REFUSAL_TERM_MS } from "./decisions.js";
import { fixtureGuardian, FIXTURE_SHOWN } from "./fixture-guardian.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { guardianStoreCipher, layoutFor } from "../store/substrate.js";
import { iterChainedLines, readLogRecords } from "../store/event-sink.js";
import { EpochNotHeldError } from "../store/cipher.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import { createEventLog } from "../store/event-log.js";
import type { CommitRecord, EntryActivity, LogRecord, SettledRecord, TakingUpRecord, TurnedAwayRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

type Keys = Identity & BoxKey;
const HOUR = 60 * 60 * 1000;
const keeper: Keys = { ...newIdentity(), ...newBoxKey() };
const provider: Keys = { ...newIdentity(), ...newBoxKey() };
const PROVIDER_EVIDENCE = "the provider's identity document";
const theKeeper = (keys: Keys = keeper): GuardianDeclaration => fixtureGuardian("the keeper", keys);
const theProvider = (): GuardianDeclaration =>
  declareGuardian({ name: "the provider", boxPublicKey: provider.boxPublicKey, grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest(PROVIDER_EVIDENCE) } }, provider);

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
  const place = dirBackupPlace(path.join(root, "backup"));
  let fed = 0;
  const start = (guardian: GuardianDeclaration | undefined, recovery?: Parameters<typeof createDaemon>[0]["recovery"]): Daemon => {
    const host: HostDeclaration = {
      boundary: { present: true },
      channels: [{ id: "ch", canReturn: true }],
      store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: place },
      trace: { externallyReadable: true },
      emitter: { canEmitFirstAction: true },
      outward: [{ id: "out", kind: "region", to: "the region" }],
      resilience: { wipesStateOnMismatch: false },
      ...(guardian !== undefined ? { guardian } : {}),
    };
    const d = createDaemon({
      host,
      source: { next: () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }), deliver: () => {} },
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(rule) }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 1000,
      now: () => time.now,
      ...(recovery ? { recovery } : {}),
    });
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
  const log = (): LogRecord[] => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
  const told = (): string[] =>
    log().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
      .map((r) => (r.datum.payload as { entity?: string }).entity ?? "")
      .filter((e) => e.startsWith("guardian:") || e.startsWith("backup:"));
  const takingUp = (): { seq: number; record: TakingUpRecord } => {
    const all = log();
    const seq = all.findIndex((r) => r.kind === "taking-up");
    return { seq, record: all[seq] as TakingUpRecord };
  };
  const ask = (who: Identity, reader: string, may: "read" | "alter" = "read") => signAsk({ reader, way: "guardianship", may, until: time.now + HOUR, t: time.now }, who.privateKey);
  const conformance = () => {
    const l = createEventLog();
    for (const r of log()) l.append(r);
    return checkConformance(l).results.find((x) => x.id === "6")!;
  };
  return { root, time, commands, place, start, step, log, told, takingUp, ask, conformance, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

/** A first guardian runs the agent a while and goes; another person takes the position up. */
function succeeded(name: string) {
  const w = world(name);
  const first = w.start(theKeeper());
  w.step(first, 4);
  const before = first.commit()!;
  w.step(first, 2);
  first.close();
  const past = w.log().length;
  const d = w.start(theProvider());
  return { w, d, past, before };
}

test("the first guardian, the same guardian again, and the same person under another key stand in no term", () => {
  const w = world("no-term");
  try {
    const a = w.start(theKeeper());
    w.step(a, 2);
    a.close();
    const b = w.start(theKeeper());
    w.step(b, 2);
    b.close();
    const rekeyed: Keys = { ...newIdentity(), ...newBoxKey() };
    const c = w.start(theKeeper(rekeyed));
    w.step(c, 2);
    c.close();
    assert.equal(w.log().filter((r) => r.kind === "taking-up").length, 0);
    assert.deepEqual(w.told().filter((e) => e.startsWith("guardian:") && e !== "guardian:window"), ["guardian:rekeyed"]);
    // Its copy of the store's key holds every epoch: it reads the whole log.
    const cipher = guardianStoreCipher(layoutFor(w.root), rekeyed.boxPrivateKey);
    assert.equal(readLogRecords(layoutFor(w.root).eventLog, cipher).length, w.log().length);
  } finally {
    w.done();
  }
});

test("another person takes the position up: its taking up is recorded, the store's key moves to a new epoch, and its copy opens nothing sealed before", () => {
  const { w, d, past } = succeeded("copy");
  try {
    w.step(d, 3);
    d.close();
    const { seq, record } = w.takingUp();
    assert.equal(seq, past, "recorded before the gap that names it");
    assert.equal(w.log()[seq + 1]!.kind, "gap");
    assert.deepEqual([record.name, record.epoch, record.term], ["the provider", 1, NEWCOMER_TERM_MS]);
    // The copy kept for it: from the epoch of its taking up.
    const kept = JSON.parse(fs.readFileSync(layoutFor(w.root).keyFile, "utf8")) as { guardian: { name: string; from?: number; epochs: number } };
    assert.deepEqual([kept.guardian.name, kept.guardian.from, kept.guardian.epochs], ["the provider", 1, 2]);
    const cipher = guardianStoreCipher(layoutFor(w.root), provider.boxPrivateKey);
    // What was written before it took the position up does not open under what it holds…
    assert.throws(() => readLogRecords(layoutFor(w.root).eventLog, cipher), EpochNotHeldError);
    // …and from the record of its taking up on, it does.
    const mine = [...iterChainedLines(layoutFor(w.root).eventLog, cipher, seq)];
    assert.equal(mine.length, w.log().length - seq);
    assert.equal((mine[0]!.record as { form?: string }).form, "taking-up");
    // The one before holds no copy any more.
    assert.throws(() => guardianStoreCipher(layoutFor(w.root), keeper.boxPrivateKey), /does not open with this key/);
  } finally {
    w.done();
  }
});

test("in its term it reads through the agent from its taking up on, and alters nothing", () => {
  const { w, d, past } = succeeded("reading");
  try {
    w.step(d, 3);
    const show = { evidence: PROVIDER_EVIDENCE };
    assert.throws(() => d.askOpening(w.ask(provider, "the provider", "alter"), show), /newly in the position: it alters nothing/);
    const reading = d.reading(d.askOpening(w.ask(provider, "the provider"), show));
    assert.equal(reading.from, past);
    const all = reading.events.all();
    assert.equal(all[0]!.kind, "taking-up");
    assert.equal(all.length, reading.events.size() - past);
    assert.equal([...reading.events.forward()].length, all.length);
    assert.ok(reading.events.back(reading.events.size(), 10_000).every((x) => x.seq >= past));
    assert.deepEqual(reading.events.back(past, 10), [], "nothing before it");
    // `[data]`: what entered since, and nothing that entered before.
    const before = new Set(w.log().slice(0, past).filter((r): r is EntryActivity => r.kind === "activity" && (r.activityKind === "entry" || r.activityKind === "cycle-seal")).map((r) => r.datumId));
    assert.ok(before.size > 0);
    const shown = reading.data.entries().map(([id]) => id);
    assert.ok(shown.length > 0);
    assert.equal(shown.some((id) => before.has(id)), false);
    assert.equal(reading.data.get([...before][0]!), undefined);
    assert.equal(reading.data.size(), shown.length);
    d.close();
  } finally {
    w.done();
  }
});

test("the term is counted while the loop runs, from the cycle that met the word of it: waiting with the loop stopped opens nothing", () => {
  const { w, d, past } = succeeded("term");
  try {
    // A day passes before any cycle has met the word: the term has not begun.
    w.time.now += 2 * NEWCOMER_TERM_MS;
    w.step(d, 1);
    assert.ok(w.told().includes("guardian:term"));
    w.step(d, 2);
    assert.equal(w.log().filter((r) => r.kind === "settled").length, 0);
    d.close();
    // The loop is stopped for two terms, and started again: a gap is not of the term.
    w.time.now += 2 * NEWCOMER_TERM_MS;
    const again = w.start(theProvider());
    w.step(again, 3);
    assert.equal(w.log().filter((r) => r.kind === "settled").length, 0, "the newcomer cannot wait the term out with the loop stopped");
    assert.throws(() => readLogRecords(layoutFor(w.root).eventLog, (again.close(), guardianStoreCipher(layoutFor(w.root), provider.boxPrivateKey))), EpochNotHeldError);

    // The loop runs the term: the agent did not refuse, and the past is opened to it.
    const last = w.start(theProvider());
    w.step(last, 1);
    w.time.now += NEWCOMER_TERM_MS;
    w.step(last, 2);
    const settled = w.log().find((r): r is SettledRecord => r.kind === "settled")!;
    assert.equal(settled.takingUp, past);
    assert.ok(settled.ran >= NEWCOMER_TERM_MS && settled.ran < NEWCOMER_TERM_MS + HOUR);
    assert.ok(w.told().includes("guardian:settled"));
    const reading = last.reading(last.askOpening(w.ask(provider, "the provider"), { evidence: PROVIDER_EVIDENCE }));
    assert.equal(reading.from, 0);
    assert.equal(reading.events.all().length, reading.events.size());
    assert.ok(last.askOpening(w.ask(provider, "the provider", "alter"), { evidence: PROVIDER_EVIDENCE }).length > 0);
    last.close();
    const cipher = guardianStoreCipher(layoutFor(w.root), provider.boxPrivateKey);
    assert.equal(readLogRecords(layoutFor(w.root).eventLog, cipher).length, w.log().length, "its copy holds every epoch now");
    assert.equal(w.conformance().claims.find((c) => /newly in the position/.test(c.claim))!.verdict, "pass");
  } finally {
    w.done();
  }
});

test("the agent refuses it within the term: the past is never opened to it", () => {
  const { w, d } = succeeded("refused");
  try {
    w.step(d, 1);
    w.commands.set(d.cyclesRun() + 1, { kind: "refuse-guardian" });
    w.step(d, 3);
    assert.equal(w.log().filter((r) => r.kind === "refusal").length, 1);
    // The newcomer's term passes while the refusal waits: it is not settled.
    w.time.now += NEWCOMER_TERM_MS - HOUR;
    w.step(d, 2);
    assert.equal(w.log().filter((r) => r.kind === "settled").length, 0);
    w.time.now += REFUSAL_TERM_MS;
    w.step(d, 3);
    assert.equal(w.log().filter((r) => r.kind === "refused").length, 1);
    assert.equal(w.log().filter((r) => r.kind === "settled").length, 0);
    assert.throws(() => d.askOpening(w.ask(provider, "the provider"), { evidence: PROVIDER_EVIDENCE }), /the agent refused its guardian/);
    d.close();
    assert.throws(() => guardianStoreCipher(layoutFor(w.root), provider.boxPrivateKey), /keeps no guardian's copy/);
  } finally {
    w.done();
  }
});

test("the backup: in its term it opens the log and the restore points from its taking up on; the whole is kept for the others, or in trust", () => {
  const { w, d, past, before } = succeeded("backup");
  try {
    w.step(d, 2);
    const since = d.commit()!;
    w.step(d, 1);
    assert.ok(w.told().includes("backup:no-key"), "no one else holds a key: the agent is told the whole is held in trust");
    const mine = openBackup(w.place, [{ name: "the provider", boxPrivateKey: provider.boxPrivateKey }]);
    assert.equal(mine.from, past);
    assert.equal(mine.log[0]!.seq, past);
    assert.deepEqual([...mine.points.keys()], [since], "the restore point made before it took the position up is not among them");
    assert.equal(mine.points.has(before), false);

    // Its signature orders no recovery to a restore point made before it took the position up…
    const order = (restorePoint: string): SignedOrder => {
      const o: RecoveryOrder = { agent: mine.agent, restorePoint, into: "place", reason: "it has read the weather wrongly", rests: [past + 1], urgent: true, t: w.time.now };
      return { order: o, signatures: [signOrder(o, "the provider", provider.privateKey)] };
    };
    assert.throws(() => d.announceRecovery(order(before)), /0 signature\(s\)/);
    d.close();
    // The keeper's old parts still hold that point: the newcomer may have been handed it. Its order is refused all the same.
    const old = openBackup(w.place, [{ name: "the keeper", boxPrivateKey: keeper.boxPrivateKey }]);
    assert.throws(() => w.start(theProvider(), { order: order(before), point: old.points.get(before)! }), /recovery refused: it is given under 0 signature/);
    // Turned away before the loop ran, it leaves its mark all the same (§4): in the log now, and told at the next start that runs.
    const away = w.log().filter((r): r is TurnedAwayRecord => r.kind === "turned-away");
    assert.deepEqual(away.map((r) => [r.what, r.by]), [["recovery", "the provider"]]);
    assert.match(away[0]!.why, /0 signature/);
    // …and to one made since, it does.
    const back = w.start(theProvider(), { order: order(since), point: mine.points.get(since)! });
    w.step(back, 1);
    const told = w.log().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
      .map((r) => r.datum.payload as { entity?: string; value?: { times?: number; outside?: { by: string; checked: string } } })
      .filter((x) => x.entity === "door:turned-away:recovery");
    assert.deepEqual(told.map((x) => [x.value!.times, x.value!.outside]), [[1, { by: "the provider", checked: "none" }]]);
    assert.equal(w.log().filter((r) => r.kind === "recovery").length, 1);
    assert.equal(w.conformance().claims.find((c) => /newly in the position/.test(c.claim))!.verdict, "pass");

    // The term passes: the backup is written whole for it.
    w.time.now += NEWCOMER_TERM_MS;
    w.step(back, 2);
    assert.equal(w.log().filter((r) => r.kind === "settled").length, 1);
    back.close();
    const whole = openBackup(w.place, [{ name: "the provider", boxPrivateKey: provider.boxPrivateKey }]);
    assert.equal(whole.from, 0);
    // The backup follows the log at each shipment: this one was made as the term passed.
    assert.ok(whole.log.length > w.log().findIndex((r) => r.kind === "settled"), "the whole log, to the record of the term passing and on");
    assert.ok((w.log().find((r): r is CommitRecord => r.kind === "commit" && r.restorePoint === before)) !== undefined);
  } finally {
    w.done();
  }
});

test("a start cut short after the taking up finds the same newcomer in its term, and one it replaces ends the term", () => {
  const { w, d, past } = succeeded("again");
  try {
    w.step(d, 2);
    d.close();
    const again = w.start(theProvider());
    w.step(again, 2);
    again.close();
    assert.equal(w.log().filter((r) => r.kind === "taking-up").length, 1, "the same newcomer: one taking up");
    assert.throws(() => readLogRecords(layoutFor(w.root).eventLog, guardianStoreCipher(layoutFor(w.root), provider.boxPrivateKey)), EpochNotHeldError);
    // The first guardian comes back in the newcomer's place: it is new again, and stands in a term of its own.
    const back = w.start(theKeeper());
    const reading = back.reading(back.askOpening(w.ask(keeper, "the keeper"), FIXTURE_SHOWN));
    assert.ok(reading.from > past);
    back.close();
    assert.equal(w.log().filter((r) => r.kind === "taking-up").length, 2);
  } finally {
    w.done();
  }
});
