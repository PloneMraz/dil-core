/**
 * Notice and hold (protocol v0.4.0 §9).
 *
 * "While the loop runs, a recovery MUST be announced before it is carried out …
 * The agent MAY answer by emission … It cannot refuse the recovery; it MAY hold
 * it, once for each order and for no longer than a declared term. From the
 * moment of the hold the store is sealed."
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon } from "./daemon.js";
import { newIdentity, signAsk, type Identity } from "./rights.js";
import { dirBackupPlace, newBoxKey, type BoxKey } from "./backup.js";
import { openBackup, orderDigest, signOrder, signWithdrawal, type RecoveryOrder, type SignedOrder } from "./recovery.js";
import { HOLD_TERM_MS } from "./decisions.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { createSqliteDataStore } from "../store/sqlite-data-store.js";
import { createEventLog } from "../store/event-log.js";
import { rebuildData } from "../store/rebuild.js";
import { StoreClosedError } from "../store/cipher.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import type { CommitRecord, EntryActivity, HoldRecord, LogRecord, NoticeRecord, RecoveryRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import { fixtureGuardian } from "./fixture-guardian.js";

type Keys = Identity & BoxKey;
const guardian: Keys = { ...newIdentity(), ...newBoxKey() };

function world(name: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dil-${name}-`));
  const time = { now: 2_000_000 };
  const tick = { cycle: 0 };
  /** What the agent's mind commands, by cycle: set as the test goes. */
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
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(root, "backup")) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    guardian: fixtureGuardian("the keeper", guardian),
  };
  let fed = 0;
  const start = (recovery?: Parameters<typeof createDaemon>[0]["recovery"]): Daemon => {
    const d = createDaemon({
      host,
      source: { next: () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }), deliver: () => {} },
      layers: {
        t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
        t5: createT5({ predict: fixtureHeld(rule) }), t6: createT6(), t7: createT7(), t8: createT8(),
      },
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
  const onDisk = () => {
    const data = createSqliteDataStore(path.join(layoutFor(root).memory, "data.sqlite"), fixtureCipher(root));
    const held = data.entries();
    data.close();
    return held;
  };
  const opened = () => openBackup(dirBackupPlace(path.join(root, "backup")), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]);
  const order = (restorePoint: string, extra: Partial<RecoveryOrder> = {}): SignedOrder => {
    const o: RecoveryOrder = { agent: opened().agent, restorePoint, into: "place", reason: "it has read the weather wrongly since cycle 2", rests: [5, 9], t: time.now, ...extra };
    return { order: o, signatures: [signOrder(o, "the keeper", guardian.privateKey)] };
  };
  return { root, time, tick, commands, start, step, log, onDisk, opened, order, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

const c6 = (records: readonly LogRecord[]) => {
  const l = createEventLog();
  for (const r of records) l.append(r);
  return checkConformance(l).results.find((x) => x.id === "6")!;
};

test("a recovery announced enters the loop as a signal, with its grounds, and the cycle it enters makes a restore point", () => {
  const w = world("notice");
  try {
    const d = w.start();
    w.step(d, 4);
    const clean = d.commit()!;
    w.step(d, 2);
    const signed = w.order(clean);
    const commitsBefore = w.log().filter((r) => r.kind === "commit").length;
    d.announceRecovery(signed);
    assert.deepEqual(d.recoveryPending(), { digest: orderDigest(signed.order) });
    assert.throws(() => d.announceRecovery(signed), /announced already/);
    w.step(d, 1);

    const records = w.log();
    const notice = records.find((r): r is NoticeRecord => r.kind === "notice")!;
    assert.deepEqual(notice.signers, ["the keeper"]);
    assert.equal(notice.order.order.reason, signed.order.reason);
    const met = records.find((r): r is EntryActivity =>
      r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("recovery:"))!;
    // What the order says was written outside the agent: it is set apart as what was said and by whom (§4).
    const word = (met.datum.payload as { value: { outside: { by: string; checked: string; said: { restorePoint: string; reason: string; rests: number[] } } } }).value.outside;
    const said = word.said;
    assert.deepEqual([said.restorePoint, said.reason, said.rests], [clean, signed.order.reason, [5, 9]], "the agent is told which point, why, and on what records");
    assert.equal(word.by, "the keeper");
    assert.match(word.checked, /signature/);
    const commits = records.filter((r): r is CommitRecord => r.kind === "commit");
    assert.equal(commits.length, commitsBefore + 1, "a restore point of the state as it stands");
    assert.ok(commits.at(-1)!.place > records.indexOf(notice));
    d.close();

    // Announced, and not held: it is carried out by a start with the order — which, unannounced and not urgent, was refused.
    const r = w.start({ order: signed, point: w.opened().points.get(clean)! });
    r.close();
    const after = w.log();
    assert.equal(after.filter((x) => x.kind === "recovery").length, 1);
    assert.notEqual(c6(after).verdict, "fail", c6(after).detail);
    assert.equal(c6(after).claims.find((c) => c.claim.includes("every recovery"))!.verdict, "pass");
  } finally {
    w.done();
  }
});

test("the agent holds the recovery: the store is sealed, the loop runs on, and the order waits out the term", () => {
  const w = world("hold");
  try {
    const d = w.start();
    w.step(d, 4);
    const clean = d.commit()!;
    w.step(d, 1);
    const signed = w.order(clean);
    d.announceRecovery(signed);
    w.commands.set(d.cyclesRun() + 1, { kind: "hold" }); // it meets the notice, and the cycle after it holds
    w.commands.set(d.cyclesRun() + 2, { kind: "hold" }); // and tries to hold again
    w.commands.set(d.cyclesRun() + 3, { kind: "delegate", name: "a friend", publicKey: newIdentity().publicKey, may: ["read"] });
    w.step(d, 2);
    const hold = w.log().find((r): r is HoldRecord => r.kind === "hold")!;
    assert.equal(hold.digest, orderDigest(signed.order));
    assert.equal(hold.until, hold.t + HOLD_TERM_MS);
    assert.deepEqual(d.recoveryPending(), { digest: hold.digest, heldUntil: hold.until });

    // Sealed: [data] beneath is as the hold found it, while the loop runs on and the log records it all.
    const sealedAt = w.onDisk();
    const logAt = w.log().length;
    w.step(d, 4);
    assert.deepEqual(w.onDisk(), sealedAt, "nothing in [data] as it stood is altered");
    const records = w.log();
    assert.ok(records.length > logAt + 100, "the loop ran on, and the log recorded it");
    assert.equal(records.filter((r) => r.kind === "hold").length, 1, "once for each order");
    assert.ok(records.some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:hold")));
    // No right over the store is given, withdrawn or changed.
    assert.equal(records.filter((r) => r.kind === "delegation").length, 0);
    assert.ok(records.some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:delegate")));
    assert.throws(
      () => d.askOpening(signAsk({ reader: "the keeper", way: "guardianship", may: "read", until: w.time.now + 1000, t: w.time.now }, guardian.privateKey)),
      StoreClosedError,
    );
    d.close();

    // It cannot be carried out while the agent holds it…
    const point = w.opened().points.get(clean)!;
    assert.throws(() => w.start({ order: signed, point }), /the agent holds it until/);
    // …and it cannot be refused: when the term ends, it is carried out.
    w.time.now = hold.until + 1;
    const r = w.start({ order: signed, point });
    assert.equal(r.recoveryPending(), null);
    r.close();
    const after = w.log();
    const rec = after.find((x): x is RecoveryRecord => x.kind === "recovery")!;
    assert.equal(rec.restorePoint, clean);
    assert.notEqual(c6(after).verdict, "fail", c6(after).detail);

    // Read from the trace: carried out before the hold's term ended, it does not stand.
    const early = after.map((x) => (x.kind === "recovery" ? { ...x, t: hold.until - 1 } : x));
    assert.match(c6(early).detail, /carried out while the agent held it/);
  } finally {
    w.done();
  }
});

test("an order withdrawn: the seal is lifted, and [data] is brought up to what the log recorded during the hold", () => {
  const w = world("withdraw");
  try {
    const d = w.start();
    w.step(d, 4);
    const clean = d.commit()!;
    const signed = w.order(clean);
    d.announceRecovery(signed);
    w.commands.set(d.cyclesRun() + 1, { kind: "hold" });
    w.step(d, 2);
    const sealedAt = w.onDisk();
    w.step(d, 3);
    assert.deepEqual(w.onDisk(), sealedAt);

    const digest = orderDigest(signed.order);
    assert.throws(() => d.withdrawRecovery([signWithdrawal(digest, "the keeper", newIdentity().privateKey)]), /under the signature of a holder who stood behind it/);
    d.withdrawRecovery([signWithdrawal(digest, "the keeper", guardian.privateKey)]);
    assert.equal(d.recoveryPending(), null);
    assert.ok(w.onDisk().length > sealedAt.length);
    assert.deepEqual(w.onDisk(), [...rebuildData(w.log())], "exactly what the log recorded: the agent lost nothing");
    w.step(d, 2);
    assert.deepEqual(w.onDisk(), [...rebuildData(w.log())], "and it goes on unsealed");
    d.close();
    assert.throws(() => w.start({ order: signed, point: w.opened().points.get(clean)! }), /the order was withdrawn/);
  } finally {
    w.done();
  }
});

test("a hold stands through a host that goes down and comes up; an urgent order is not held", () => {
  const w = world("hold-restart");
  try {
    const d = w.start();
    w.step(d, 4);
    const clean = d.commit()!;
    const signed = w.order(clean);
    d.announceRecovery(signed);
    w.commands.set(d.cyclesRun() + 1, { kind: "hold" });
    w.step(d, 3);
    const sealedAt = w.onDisk();
    d.close();

    const again = w.start(); // the power came back; no one carried anything out
    assert.equal(again.recoveryPending()!.digest, orderDigest(signed.order));
    w.step(again, 2);
    assert.deepEqual(w.onDisk(), sealedAt, "the seal stands");
    again.withdrawRecovery([signWithdrawal(orderDigest(signed.order), "the keeper", guardian.privateKey)]);
    assert.deepEqual(w.onDisk(), [...rebuildData(w.log())], "and what the log recorded on both sides of the gap is brought up");

    // An order marked urgent: the agent's hold is not taken.
    const urgent = w.order(clean, { urgent: true, reason: "its machinery is compromised" });
    again.announceRecovery(urgent);
    w.commands.set(again.cyclesRun() + 1, { kind: "hold" });
    w.step(again, 2);
    assert.equal(again.recoveryPending()!.heldUntil, undefined);
    assert.equal(w.log().filter((r) => r.kind === "hold").length, 1, "only the first order's");
    again.close();
  } finally {
    w.done();
  }
});

test("a refusal of the guardian may be withdrawn while a recovery is held: no right changes by it (Plone, 2026-11-13)", () => {
  const w = world("hold-refusal");
  try {
    const d = w.start();
    w.commands.set(1, { kind: "refuse-guardian" });
    w.step(d, 4);
    assert.equal(w.log().filter((r) => r.kind === "refusal").length, 1);
    const clean = d.commit()!;
    w.step(d, 1);
    d.announceRecovery(w.order(clean));
    w.commands.set(d.cyclesRun() + 1, { kind: "hold" });
    w.commands.set(d.cyclesRun() + 2, { kind: "withdraw-refusal" });
    w.step(d, 4);
    const records = w.log();
    assert.equal(records.filter((r) => r.kind === "hold").length, 1, "the recovery is held");
    assert.equal(records.filter((r) => r.kind === "refusal-withdrawn").length, 1, "and the refusal withdrawn while it is");
    d.close();
  } finally {
    w.done();
  }
});
