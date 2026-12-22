/**
 * The backup and recovery by order (protocol v0.4.0 §9).
 *
 * "The backup is the log and the restore points, kept outside the store … It is
 * the agent's second life." "Recovery is full-system, and is a third party's,
 * never the agent's own: the agent holds neither a key that signs an order nor
 * a key that opens a restore point."
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon } from "./daemon.js";
import { fixtureDelegates } from "./fixture-delegate.js";
import { scriptedSource } from "./host-source.js";
import { newIdentity, type Identity } from "./rights.js";
import { dirBackupPlace, newBoxKey, openPart, type BoxKey, type Part } from "./backup.js";
import { openBackup, orderDigest, signOrder, type RecoveryOrder, type SignedOrder } from "./recovery.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords, verifyJsonlSink } from "../store/event-sink.js";
import { createSqliteDataStore } from "../store/sqlite-data-store.js";
import { rebuildData } from "../store/rebuild.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import type { CommitRecord, EntryActivity, ManifestRecord, RecoveryRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

type Keys = Identity & BoxKey;
const newKeys = (): Keys => ({ ...newIdentity(), ...newBoxKey() });

function hostAt(root: string, guardian?: { name: string; keys: Keys }): HostDeclaration {
  return {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(root, "backup")) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    ...(guardian ? { guardian: fixtureGuardian(guardian.name, guardian.keys) } : {}),
  };
}

function commanding(at: Map<number, unknown>, clock: { cycle: number }): PredictRule {
  let done = -1;
  return (entityId, window, observed, contribute, ask, write, test) => {
    if (clock.cycle !== done && at.has(clock.cycle)) {
      done = clock.cycle;
      test!(at.get(clock.cycle));
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
}

function daemonAt(host: HostDeclaration, cycles: number, extra: { rule?: PredictRule; recovery?: Parameters<typeof createDaemon>[0]["recovery"]; offset?: number; delegates?: Record<string, { privateKey: string }> } = {}): Daemon {
  let made: Daemon | undefined;
  // Those the agent names confirm (Plone, 2026-11-19).
  const named = fixtureDelegates({ keys: extra.delegates ?? {}, daemon: () => made });
  return (made = createDaemon({
    host,
    onHolderNotice: named.onHolderNotice,
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({
      signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: (i + (extra.offset ?? 0)) % 2 ? "rain" : "sun" }, t: i }],
      changes: [],
    }))),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: fixtureHeld(extra.rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
    commitEvery: 2,
    ...(extra.recovery ? { recovery: extra.recovery } : {}),
  }));
}

const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `dil-${name}-`));
const logOf = (root: string) => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
function dataOf(root: string) {
  const data = createSqliteDataStore(path.join(layoutFor(root).memory, "data.sqlite"), fixtureCipher(root));
  const held = data.entries();
  data.close();
  return held;
}
const place = (root: string) => dirBackupPlace(path.join(root, "backup"));
const holder = (name: string, keys: Keys) => ({ name, boxPrivateKey: keys.boxPrivateKey });
function orderFor(agent: string, restorePoint: string, into: "place" | "host", extra: Partial<RecoveryOrder> = {}): RecoveryOrder {
  return { agent, restorePoint, into, reason: "the weather was read wrongly from here on", rests: [3], urgent: true, t: Date.now(), ...extra };
}

test("the backup is written from the first record: the log and the restore points, sealed for the guardian, which the host cannot read", () => {
  const root = tmp("backup");
  try {
    const guardian = newKeys();
    const d = daemonAt(hostAt(root, { name: "the keeper", keys: guardian }), 8);
    d.start();
    d.run();
    d.close();

    const log = logOf(root);
    const first = log[0] as ManifestRecord;
    assert.equal(typeof first.identity, "string", "the first record carries the agent's identity key");
    const commits = log.filter((r): r is CommitRecord => r.kind === "commit");
    assert.ok(commits.length >= 2);

    const opened = openBackup(place(root), [holder("the keeper", guardian)]);
    assert.deepEqual(opened.log.map((l) => l.seq), Array.from({ length: opened.log.length }, (_, i) => i), "one chain from the first record");
    assert.ok(opened.log.length > commits.at(-1)!.place, "as far as the last commit, and its record");
    assert.deepEqual([...opened.points.keys()].sort(), commits.map((c) => c.restorePoint).sort(), "every restore point the log names");

    // The host has no key to it: neither its own key nor anyone else's opens a part.
    const aPart = JSON.parse(Buffer.from(place(root).read(place(root).list()[0]!)).toString("utf8")) as Part;
    assert.equal(aPart.trust, undefined);
    assert.throws(() => openPart(aPart, { trustKey: FIXTURE_KEY() }), /1 of its holders together; 0 came/);
    assert.throws(() => openBackup(place(root), [holder("the keeper", newKeys())]), /no set of parts in the place opens/);
    // And nothing of a restore point rests in the store.
    assert.deepEqual(fs.readdirSync(layoutFor(root).commits), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("recovery in place, by order: the holder opens the restore point, the daemon checks it all against the log, and [data] is what it was", () => {
  const root = tmp("recover");
  try {
    const guardian = newKeys();
    const host = hostAt(root, { name: "the keeper", keys: guardian });
    const a = daemonAt(host, 5);
    a.start();
    a.run();
    const clean = a.commit()!;
    a.close();
    const atClean = dataOf(root);
    const b = daemonAt(host, 4, { offset: 1 });
    b.start();
    b.run();
    b.close();
    assert.ok(dataOf(root).length > atClean.length, "the store moved on");
    const sizeBefore = logOf(root).length;

    const opened = openBackup(place(root), [holder("the keeper", guardian)]);
    const order = orderFor(opened.agent, clean, "place");
    const signed: SignedOrder = { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] };
    const c = daemonAt(host, 2, { recovery: { order: signed, point: opened.points.get(clean)! } });
    assert.equal(c.start().outcome, "qualify");
    assert.deepEqual(dataOf(root).filter(([id]) => atClean.some(([k]) => k === id)), atClean, "datum for datum, as at the restore point");
    c.run();
    c.close();

    const log = logOf(root);
    assert.deepEqual(log.slice(0, sizeBefore), logOf(root).slice(0, sizeBefore), "the log was not rolled back");
    const rec = log.find((r): r is RecoveryRecord => r.kind === "recovery")!;
    assert.equal(rec.restorePoint, clean);
    assert.deepEqual(rec.signers, ["the keeper"]);
    assert.equal(rec.order!.order.reason, order.reason, "the grounds are in the log, with the order");
    assert.deepEqual(rec.order!.order.rests, [3]);
    assert.equal(rec.identity, undefined, "in place: the agent signs with the key it had");
    assert.deepEqual([...rebuildData(log)], dataOf(root), "and the whole log still reads back to what [data] holds");
    assert.equal(verifyJsonlSink(layoutFor(root).eventLog, fixtureCipher(root)).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an order that is not what the log allows is refused before anything is done", () => {
  const root = tmp("refuse");
  try {
    const guardian = newKeys();
    const stranger = newKeys();
    const host = hostAt(root, { name: "the keeper", keys: guardian });
    const a = daemonAt(host, 6);
    a.start();
    a.run();
    const clean = a.commit()!;
    a.close();
    const opened = openBackup(place(root), [holder("the keeper", guardian)]);
    const point = opened.points.get(clean)!;
    const other = [...opened.points.entries()].find(([hash]) => hash !== clean)![1];
    const before = logOf(root).length;
    const attempt = (order: RecoveryOrder, by: [string, Keys][], p = point) =>
      daemonAt(host, 1, { recovery: { order: { order, signatures: by.map(([n, k]) => signOrder(order, n, k.privateKey)) }, point: p } });

    const good = orderFor(opened.agent, clean, "place");
    assert.throws(() => attempt(good, [["the keeper", stranger]]).start(), /under 0 signature\(s\) the log shows a right for/);
    assert.throws(() => attempt(good, [["a stranger", stranger]]).start(), /under 0 signature/);
    assert.throws(() => attempt(orderFor("0".repeat(64), clean, "place"), [["the keeper", guardian]]).start(), /the order is of another agent/);
    assert.throws(() => attempt(good, [["the keeper", guardian]], other).start(), /not the one the order names/);
    assert.throws(() => attempt(good, [["the keeper", guardian]], { ...point, state: point.state + " " }).start(), /state handed over is not the one/);
    const { urgent: _u, ...calm } = good;
    assert.throws(() => attempt(calm as RecoveryOrder, [["the keeper", guardian]]).start(), /announced before it is carried out, unless it is marked urgent/);
    assert.throws(() => attempt(orderFor(opened.agent, clean, "host"), [["the keeper", guardian]]).start(), /no log came with it/);
    // Each refusal left only the gap of its start: no recovery was recorded, and [data] was not touched.
    assert.equal(logOf(root).filter((r) => r.kind === "recovery").length, 0);
    assert.ok(logOf(root).length > before);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("recovery into another host: the agent lives on from its backup, under its own first record and a new identity key", () => {
  const rootA = tmp("host-a");
  const rootB = tmp("host-b");
  const rootC = tmp("host-c");
  try {
    const guardian = newKeys();
    const a = daemonAt(hostAt(rootA, { name: "the keeper", keys: guardian }), 7);
    a.start();
    a.run();
    const last = a.commit()!;
    a.close();
    const firstOfA = logOf(rootA)[0] as ManifestRecord;
    const dataAtLast = dataOf(rootA);

    // Host A is lost. What is left is the backup, and the guardian's keys.
    const opened = openBackup(place(rootA), [holder("the keeper", guardian)]);
    const order = orderFor(opened.agent, last, "host");
    const signed: SignedOrder = { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] };
    const hostB = hostAt(rootB, { name: "the keeper", keys: guardian });
    const b = daemonAt(hostB, 3, { recovery: { order: signed, point: opened.points.get(last)!, log: opened.log } });
    assert.equal(b.start().outcome, "qualify");
    b.run();
    b.close();

    const logB = logOf(rootB);
    assert.deepEqual(logB[0], firstOfA, "the same first record: the same agent");
    assert.deepEqual(logB.slice(0, opened.log.length), logOf(rootA).slice(0, opened.log.length), "its history, record for record");
    const rec = logB.find((r): r is RecoveryRecord => r.kind === "recovery")!;
    assert.equal(typeof rec.identity, "string");
    assert.notEqual(rec.identity, firstOfA.identity, "the secret half of the old key was lost with its host: the record carries the new one");
    assert.ok(logB.some((r) => r.kind === "gap"), "and the gap between the two hosts is in the log");
    assert.equal(verifyJsonlSink(layoutFor(rootB).eventLog, fixtureCipher(rootB)).ok, true, "one chain, across the two hosts");
    const dataB = new Map(dataOf(rootB));
    for (const [id, datum] of dataAtLast) {
      const now = dataB.get(id)!;
      assert.deepEqual({ ...now, fixed: { ...now.fixed, provenance: datum.fixed.provenance } }, datum, `${id} came with it`);
      // What it expects from in its new host is what it saw in the old one, in use again: a move the log shows.
      if (now.fixed.provenance !== datum.fixed.provenance) {
        assert.ok(
          logB.slice(opened.log.length).some((r) => r.kind === "activity" && r.activityKind === "provenance" && r.datumId === id && r.to === now.fixed.provenance),
          `${id} moved, and the log says so`,
        );
      }
    }
    // It goes on being backed up, from its new host, signed with its new key.
    const again = openBackup(place(rootB), [holder("the keeper", guardian)]);
    assert.equal(again.agent, opened.agent);
    assert.ok(again.log.length > opened.log.length);

    // The backup of one agent is never laid over another: a host that has an agent of its own refuses it.
    const c = daemonAt(hostAt(rootC, { name: "the keeper", keys: guardian }), 3);
    c.start();
    c.run();
    c.close();
    assert.throws(
      () => daemonAt(hostAt(rootC, { name: "the keeper", keys: guardian }), 1, { recovery: { order: signed, point: opened.points.get(last)!, log: opened.log } }).start(),
      /already holds a log; the backup of one agent is never laid over another/,
    );
  } finally {
    for (const r of [rootA, rootB, rootC]) fs.rmSync(r, { recursive: true, force: true });
  }
});

test("while no one holds a key the backup is still written, in trust; the agent is told, names a delegate, and the whole of it is handed over", () => {
  const root = tmp("vacancy");
  try {
    const physician = newKeys();
    const tick = { cycle: 0 };
    const rule = commanding(new Map<number, unknown>([
      [4, { kind: "delegate", name: "the physician", publicKey: physician.publicKey, boxPublicKey: physician.boxPublicKey, may: ["recover"] }],
    ]), tick);
    const d = daemonAt(hostAt(root), 8, { rule, delegates: { "the physician": physician } });
    d.start();
    const step = (n: number) => { for (let i = 0; i < n; i++) { tick.cycle = d.cyclesRun(); d.step(); } };
    step(4);

    // No guardian, no delegate: parts are made, and open to no one but the host's trust.
    const inTrust = place(root).list();
    assert.ok(inTrust.length > 0 && inTrust.every((n) => n.startsWith("e0000-")));
    const part = JSON.parse(Buffer.from(place(root).read(inTrust[0]!)).toString("utf8")) as Part;
    assert.equal(typeof part.trust, "string");
    assert.deepEqual(part.sealedTo, []);
    assert.throws(() => openBackup(place(root), [holder("the physician", physician)]), /no set of parts in the place opens/);

    step(4); // at cycle 4 the agent names the physician to recover
    d.close();
    // It had been told that no one held a key: a signal at the keeper's door, entered and recorded.
    const told = logOf(root).find((r): r is EntryActivity =>
      r.kind === "activity" && r.activityKind === "entry" && (r.datum.payload as { entity?: string }).entity === "backup:no-key");
    assert.ok(told !== undefined);
    assert.equal(told.cycleMark, 0, "at once, in its first cycle");

    // A new set of holders is a new epoch: the whole log again, for the one named.
    assert.ok(place(root).list().some((n) => n.startsWith("e0001-log-000000000000-")));
    const opened = openBackup(place(root), [holder("the physician", physician)]);
    assert.equal(opened.log[0]!.seq, 0);
    assert.ok(opened.points.size > 0);
    assert.ok(opened.log.some((l) => (l.record as { form?: string }).form === "delegation"), "back to the first record, and on to its own naming");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("where the agent requires two keys together, one holder alone neither opens the backup nor orders a recovery", () => {
  const root = tmp("together");
  try {
    const guardian = newKeys();
    const physician = newKeys();
    const friend = newKeys();
    const third = newKeys();
    const tick = { cycle: 0 };
    const rule = commanding(new Map<number, unknown>([
      [1, { kind: "delegate", name: "the physician", publicKey: physician.publicKey, boxPublicKey: physician.boxPublicKey, may: ["recover"] }],
      [2, { kind: "delegate", name: "the friend", publicKey: friend.publicKey, boxPublicKey: friend.boxPublicKey, may: ["recover"] }],
      [3, { kind: "delegate", name: "a third", publicKey: third.publicKey, boxPublicKey: third.boxPublicKey, may: ["recover"] }],
      [4, { kind: "keys-together", count: 2 }],
    ]), tick);
    const host = hostAt(root, { name: "the keeper", keys: guardian });
    const d = daemonAt(host, 8, { rule, delegates: { "the physician": physician, "the friend": friend, "a third": third } });
    d.start();
    for (let i = 0; i < 8; i++) { tick.cycle = d.cyclesRun(); d.step(); }
    const last = d.commit()!;
    d.close();

    const log = logOf(root);
    // At most three keys: the guardian's and two delegates'. The third delegate was not named, and the agent was told.
    assert.deepEqual(log.filter((r) => r.kind === "delegation").map((r) => (r as { name: string }).name), ["the physician", "the friend"]);
    // The keeper's refusal is the answer the naming waited for.
    assert.ok(log.some((r) => r.kind === "activity" && r.activityKind === "entry" && (r.datum.payload as { entity?: string }).entity === "delegation:a third"
      && (r.datum.payload as { value?: { answer?: string } }).value?.answer === "refused by the keeper"));
    assert.deepEqual(log.filter((r) => r.kind === "together").map((r) => (r as { count: number }).count), [2]);

    // Alone, the guardian opens only what was made before two were required: "those made before still do".
    assert.equal(openBackup(place(root), [holder("the keeper", guardian)]).points.has(last), false);
    const opened = openBackup(place(root), [holder("the keeper", guardian), holder("the friend", friend)]);
    assert.ok(opened.points.has(last));

    const order = orderFor(opened.agent, last, "place");
    const one: SignedOrder = { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] };
    assert.throws(() => daemonAt(host, 1, { recovery: { order: one, point: opened.points.get(last)! } }).start(), /under 1 signature\(s\) the log shows a right for; 2 must open together/);
    const two: SignedOrder = { order, signatures: [...one.signatures, signOrder(order, "the physician", physician.privateKey)] };
    const r = daemonAt(host, 1, { recovery: { order: two, point: opened.points.get(last)! } });
    assert.equal(r.start().outcome, "qualify");
    r.close();
    assert.deepEqual(logOf(root).find((x): x is RecoveryRecord => x.kind === "recovery")!.signers, ["the keeper", "the physician"]);
    assert.equal(orderDigest(order).length, 64);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ── What the log shows of a recovery, read by the checker and by the agent ──

import { checkConformance } from "../conformance/checker.js";
import { createEventLog } from "../store/event-log.js";
import { createRecordView } from "../loop/record-view.js";

test("a recovery stands by the log alone: its order, its grounds and its signatures are checked from the trace", () => {
  const root = tmp("trace");
  try {
    const guardian = newKeys();
    const host = hostAt(root, { name: "the keeper", keys: guardian });
    const a = daemonAt(host, 6);
    a.start();
    a.run();
    const clean = a.commit()!;
    a.close();
    const opened = openBackup(place(root), [holder("the keeper", guardian)]);
    const order = orderFor(opened.agent, clean, "place");
    const r = daemonAt(host, 2, { recovery: { order: { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] }, point: opened.points.get(clean)! } });
    r.start();
    r.run();
    r.close();

    const records = logOf(root);
    const asLog = (rs: typeof records) => { const l = createEventLog(); for (const x of rs) l.append(x); return l; };
    const c6 = (rs: typeof records) => checkConformance(asLog(rs)).results.find((x) => x.id === "6")!;
    assert.notEqual(c6(records).verdict, "fail", c6(records).detail);
    assert.equal(c6(records).claims.find((c) => c.claim.includes("every recovery"))!.verdict, "pass");

    // The same log with the order's signature made by someone the log shows no right for.
    const forged = records.map((x) => x.kind === "recovery" ? { ...x, order: { order: x.order!.order, signatures: [signOrder(x.order!.order, "the keeper", newKeys().privateKey)] } } : x);
    assert.equal(c6(forged).verdict, "fail");
    assert.match(c6(forged).detail, /holds under 0 signature\(s\) the log shows a right for/);
    // And with its grounds taken out.
    const groundless = records.map((x) => x.kind === "recovery" ? { ...x, order: { ...x.order!, order: { ...x.order!.order, reason: "" } } } : x);
    assert.match(c6(groundless).detail, /its order states no grounds/);

    // The agent reads the stretch that was abandoned, and each record of it is marked; none is altered.
    const rec = records.findIndex((x) => x.kind === "recovery");
    const place0 = (records[rec] as RecoveryRecord).place;
    const view = createRecordView(asLog(records), records.length, () => {}, 4096, () => [[place0, rec]]);
    const read = view.recent("what happened", records.length);
    assert.ok(rec > place0, "a stretch lies between the restore point and the recovery");
    for (const x of read) assert.equal(x.abandoned === true, x.seq >= place0 && x.seq < rec, `record #${x.seq}`);
    assert.deepEqual(read.map((x) => x.record).reverse(), records, "what it reads is the log as it is");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ── The whole log shipped again for a new set of holders, its first stretch already archived (2026-11-12) ──

import { readChainedLines } from "../store/event-sink.js";
import { fixtureGuardian } from "./fixture-guardian.js";

test("a new set of holders gets the whole log again, read through the archives its first stretch now lies in; and the agent recovers from it into another host", () => {
  const rootA = tmp("reship-a");
  const rootB = tmp("reship-b");
  try {
    const physician = newKeys();
    const tick = { cycle: 0 };
    let named = false;
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      // Late in the run, once the first segments are archived, the agent names a delegate to recover.
      if (tick.cycle === 70 && !named) {
        named = true;
        test!({ kind: "delegate", name: "the physician", publicKey: physician.publicKey, boxPublicKey: physician.boxPublicKey, may: ["recover"] });
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    const host = hostAt(rootA); // no guardian: the backup starts in trust
    let made: Daemon | undefined;
    const confirming = fixtureDelegates({ keys: { "the physician": physician }, daemon: () => made });
    const d = (made = createDaemon({
      host,
      onHolderNotice: confirming.onHolderNotice,
      source: scriptedSource(Array.from({ length: 90 }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 3 }, t: i }], changes: [] }))),
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(rule) }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 2,
      segments: { maxSegmentBytes: 300_000 },
    }));
    d.start();
    let archivedBeforeNaming = 0;
    for (let i = 0; i < 90; i++) {
      tick.cycle = d.cyclesRun();
      if (tick.cycle === 70) archivedBeforeNaming = fs.readdirSync(layoutFor(rootA).eventLog).filter((n) => n.endsWith(".arch")).length;
      d.step();
    }
    const last = d.commit()!;
    d.close();

    // The first stretch of the log was archived before the delegate was named.
    assert.ok(archivedBeforeNaming >= 2, `${archivedBeforeNaming} segments were archived before the naming`);
    const records = logOf(rootA);
    const namedAt = records.findIndex((r) => r.kind === "delegation");
    const firstArchive = records.find((r) => r.kind === "archive") as { to: number } | undefined;
    assert.ok(firstArchive !== undefined && firstArchive.to < namedAt, "the shipment began over archived records");

    // The new epoch holds the whole log, from the first record, line for line as the store holds it.
    const backupFiles = place(rootA).list();
    assert.ok(backupFiles.some((n) => n.startsWith("e0001-log-000000000000-")), "the whole log, again, for the one named");
    const opened = openBackup(place(rootA), [holder("the physician", physician)]);
    const inStore = readChainedLines(layoutFor(rootA).eventLog, fixtureCipher(rootA));
    assert.deepEqual(opened.log, inStore.slice(0, opened.log.length), "every line, the archived ones included, exactly");
    assert.ok(opened.log.length > namedAt, "on past the naming");
    assert.ok(opened.points.has(last), "and the latest restore point");

    // Host A is lost. The physician alone recovers the agent into host B from that backup.
    const order = orderFor(opened.agent, last, "host");
    const signed: SignedOrder = { order, signatures: [signOrder(order, "the physician", physician.privateKey)] };
    const b = daemonAt(hostAt(rootB), 3, { recovery: { order: signed, point: opened.points.get(last)!, log: opened.log } });
    assert.equal(b.start().outcome, "qualify");
    b.run();
    b.close();
    assert.deepEqual(logOf(rootB)[0], records[0], "the same agent: the same first record");
    assert.equal(verifyJsonlSink(layoutFor(rootB).eventLog, fixtureCipher(rootB)).ok, true);
    assert.ok(logOf(rootB).some((r) => r.kind === "recovery"));
  } finally {
    fs.rmSync(rootA, { recursive: true, force: true });
    fs.rmSync(rootB, { recursive: true, force: true });
  }
});
