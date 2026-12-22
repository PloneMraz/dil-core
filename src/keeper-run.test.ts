/**
 * `dil-keeper`, end to end (2026-11-12): a guardian makes its keys, the host
 * declares it, the agent runs; then, from the guardian's side and with nothing
 * but its tool, its keys and what the host keeps: the store read while the host
 * is down, the backup opened, an order written, a recovery carried out.
 */

import { test } from "node:test";
import { fixtureHeld } from "./mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { run as keeper, loadRecovery, type HolderKeys } from "./keeper-run.js";
import { createDaemon, type Daemon } from "./runtime/daemon.js";
import { scriptedSource } from "./runtime/host-source.js";
import { dirBackupPlace } from "./runtime/backup.js";
import { createGlobMod } from "./loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./loop/layers/index.js";
import { persistence, type PredictRule } from "./loop/layers/t5.js";
import { guardianStoreCipher, layoutFor } from "./store/substrate.js";
import * as dilCore from "./index.js";
import { LoopRunningError } from "./store/loop-marker.js";
import { spawnSync } from "node:child_process";
import { readLogRecords } from "./store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "./store/fixture-key.js";
import type { RecoveryRecord, RefusedRecord } from "./store/resist-event.js";
import type { HostDeclaration } from "./host/declaration.js";
import { FIXTURE_EVIDENCE, FIXTURE_SHOWN } from "./runtime/fixture-guardian.js";
import { REFUSAL_TERM_MS } from "./runtime/decisions.js";
import { declareGuardian, evidenceDigest } from "./runtime/rights.js";

const io = () => ({ s: "", write(x: string) { this.s += x; } });
function call(...argv: string[]): { code: number; out: string; err: string } {
  const out = io();
  const err = io();
  const code = keeper(argv, out, err);
  return { code, out: out.s, err: err.s };
}

function world() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "dil-keeper-"));
  const root = path.join(base, "agent");
  const theirs = path.join(base, "guardian"); // the guardian's own machine
  const keysFile = path.join(theirs, "keys.json");
  const made = call("keys", keysFile);
  assert.equal(made.code, 0, made.err);
  const pub = JSON.parse(made.out) as { publicKey: string; boxPublicKey: string };
  const hostWith = (guardian: HostDeclaration["guardian"]): HostDeclaration => ({
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(base, "backup")) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    ...(guardian ? { guardian } : {}),
  });
  // The guardian takes the position up on its own machine: what it provides, who it is, signed.
  const evidence = path.join(theirs, "identity.txt");
  fs.writeFileSync(evidence, FIXTURE_EVIDENCE);
  const accepted = call("accept", keysFile, "--name", "the keeper", "--grounds", "the machine the agent runs on", "--grounds", "its power", "--identity-method", "fixture", "--identity-evidence", evidence);
  assert.equal(accepted.code, 0, accepted.err);
  const host = hostWith(JSON.parse(accepted.out) as HostDeclaration["guardian"]);
  let fed = 0;
  const start = (cycles: number, extra: { recovery?: Parameters<typeof createDaemon>[0]["recovery"]; host?: HostDeclaration; rule?: PredictRule; now?: () => number; onHolderNotice?: Parameters<typeof createDaemon>[0]["onHolderNotice"] } = {}): Daemon => {
    const d = createDaemon({
      host: extra.host ?? host,
      source: scriptedSource(Array.from({ length: cycles }, () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }))),
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(extra.rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 4,
      ...(extra.recovery ? { recovery: extra.recovery } : {}),
      ...(extra.now ? { now: extra.now } : {}),
      ...(extra.onHolderNotice ? { onHolderNotice: extra.onHolderNotice } : {}),
    });
    assert.equal(d.start().outcome, "qualify");
    return d;
  };
  return { base, root, theirs, keysFile, pub, host, hostWith, start, done: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test("the keys are made once, readable by their holder alone; only their public halves are printed", () => {
  const w = world();
  try {
    assert.equal(fs.statSync(w.keysFile).mode & 0o777, 0o600);
    const again = call("keys", w.keysFile);
    assert.deepEqual(JSON.parse(again.out), w.pub, "the same keys, not new ones");
    const k = JSON.parse(fs.readFileSync(w.keysFile, "utf8")) as HolderKeys;
    assert.equal(again.out.includes(k.privateKey) || again.out.includes(k.boxPrivateKey), false);
  } finally {
    w.done();
  }
});

test("the guardian reads the store's files, the host down, with the copy of the store's key kept for it — and never holds the host's key", () => {
  const w = world();
  try {
    const d = w.start(8);
    d.run();
    d.close();
    const kept = JSON.parse(fs.readFileSync(layoutFor(w.root).keyFile, "utf8")) as { guardian?: { name: string; boxPublicKey: string } };
    assert.deepEqual([kept.guardian?.name, kept.guardian?.boxPublicKey], ["the keeper", w.pub.boxPublicKey]);

    const v = call("read", "verify", w.root, w.keysFile);
    assert.equal(v.code, 0, v.err);
    assert.match(v.out, /^ok — \d+ record\(s\)/);

    // Another's keys do not open it.
    const other = path.join(w.theirs, "other.json");
    call("keys", other);
    const no = call("read", "verify", w.root, other);
    assert.equal(no.code, 2);
    assert.match(no.err, /does not open with this key/);

    // Where no one stands as guardian, there is no such copy: the host comes up without one, and the copy goes.
    const lone = w.start(1, { host: w.hostWith(undefined) });
    lone.close();
    assert.equal((JSON.parse(fs.readFileSync(layoutFor(w.root).keyFile, "utf8")) as { guardian?: unknown }).guardian, undefined);
    assert.match(call("read", "verify", w.root, w.keysFile).err, /keeps no guardian's copy/);
    // And the store still opens under the host's key: its own wrap was not touched.
    assert.ok(readLogRecords(layoutFor(w.root).eventLog, fixtureCipher(w.root)).length > 0);
  } finally {
    w.done();
  }
});

test("while the loop runs, the copy of the key does not touch the store's files; once it stops, the guardian reads (v0.4.0 §9)", () => {
  const w = world();
  try {
    const keys = JSON.parse(fs.readFileSync(w.keysFile, "utf8")) as HolderKeys;
    const layout = layoutFor(w.root);
    const d = w.start(4);
    d.run();
    // The loop runs: the store is marked, by this process, on this machine.
    const mark = JSON.parse(fs.readFileSync(layout.runningFile, "utf8")) as { pid: number; host: string; since: number };
    assert.deepEqual([mark.pid, mark.host], [process.pid, os.hostname()]);
    const running = call("read", "verify", w.root, w.keysFile);
    assert.equal(running.code, 2);
    assert.match(running.err, /not read while the loop runs: it runs on this machine/);
    assert.equal(running.out, "", "nothing of the store was read");
    // The guardian's word does not stand against what this machine can see.
    assert.equal(call("read", "verify", w.root, w.keysFile, "--loop-stopped").code, 2);
    // Nor does the library offer a way round the tool.
    assert.throws(() => guardianStoreCipher(layout, keys.boxPrivateKey), LoopRunningError);
    // And the package offers no opening of the store's files under the host's key at all: that key is the loop's.
    assert.equal("openStoreCipher" in dilCore, false);
    assert.equal("loopStoreCipher" in dilCore, false);
    assert.equal("readStoreCipher" in dilCore, false);
    assert.equal("fixtureCipher" in dilCore, false);

    // The loop stops: the mark goes, and the guardian reads.
    d.stop();
    assert.equal(fs.existsSync(layout.runningFile), false);
    assert.equal(call("read", "verify", w.root, w.keysFile).code, 0);
    d.close();

    // A mark left by a loss of power: its process is gone, the loop is not running.
    const gone = spawnSync(process.execPath, ["-e", ""]).pid!;
    fs.writeFileSync(layout.runningFile, JSON.stringify({ pid: gone, host: os.hostname(), since: 1 }));
    assert.equal(call("read", "verify", w.root, w.keysFile).code, 0);

    // A mark from another machine (the disk taken to the guardian's): it cannot be checked from here.
    fs.writeFileSync(layout.runningFile, JSON.stringify({ pid: 1, host: "the-agent's-host", since: 1 }));
    const elsewhere = call("read", "verify", w.root, w.keysFile);
    assert.equal(elsewhere.code, 2);
    assert.match(elsewhere.err, /marked running on the-agent's-host, which this machine cannot check/);
    const said = call("read", "verify", w.root, w.keysFile, "--loop-stopped");
    assert.equal(said.code, 0, said.err);
    // A mark cut short is not read as stopped.
    fs.writeFileSync(layout.runningFile, "{\"pid\": 4");
    assert.equal(call("read", "verify", w.root, w.keysFile).code, 2);
    fs.rmSync(layout.runningFile);

    // It starts again: the mark is back, and the reading ends.
    const again = w.start(1);
    assert.equal(call("read", "verify", w.root, w.keysFile).code, 2);
    again.close();
    assert.equal(call("read", "verify", w.root, w.keysFile).code, 0);
  } finally {
    w.done();
  }
});

test("from the guardian's side: open the backup, write an order, and the daemon carries it out", () => {
  const w = world();
  try {
    const d = w.start(10);
    d.run();
    d.close();
    const opened = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--out", path.join(w.theirs, "opened"));
    assert.equal(opened.code, 0, opened.err);
    const summary = JSON.parse(opened.out) as { agent: string; records: number; points: { hash: string; place: number }[] };
    assert.ok(summary.points.length >= 2);
    const point = summary.points[0]!;

    const orderFile = path.join(w.theirs, "order.json");
    const ordered = call("order", orderFile, "--agent", summary.agent, "--point", point.hash, "--into", "place",
      "--reason", "it learned the weather wrongly", "--rests", "3,7", "--urgent", "--holder", `the keeper=${w.keysFile}`);
    assert.equal(ordered.code, 0, ordered.err);
    assert.equal(fs.statSync(orderFile).mode & 0o777, 0o600);

    const r = w.start(1, { recovery: loadRecovery(orderFile, path.join(w.theirs, "opened")) });
    r.close();
    const rec = readLogRecords(layoutFor(w.root).eventLog, fixtureCipher(w.root)).find((x): x is RecoveryRecord => x.kind === "recovery")!;
    assert.equal(rec.restorePoint, point.hash);
    assert.deepEqual(rec.signers, ["the keeper"]);
    assert.equal(rec.order!.order.reason, "it learned the weather wrongly");
  } finally {
    w.done();
  }
});

test("an ask signed with dil-keeper opens the store through the daemon; a withdrawal signed with it withdraws an order", () => {
  const w = world();
  try {
    const d = w.start(6);
    d.run();
    const ask = call("ask", w.keysFile, "--reader", "the keeper", "--way", "guardianship", "--minutes", "30");
    assert.equal(ask.code, 0, ask.err);
    const readKey = d.askOpening(JSON.parse(ask.out), FIXTURE_SHOWN);
    assert.ok(d.reading(readKey).events.size() > 0);

    const opened = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--out", path.join(w.theirs, "opened"));
    const summary = JSON.parse(opened.out) as { agent: string; points: { hash: string }[] };
    const orderFile = path.join(w.theirs, "order.json");
    call("order", orderFile, "--agent", summary.agent, "--point", summary.points[0]!.hash, "--into", "place", "--reason", "a check", "--rests", "1", "--holder", `the keeper=${w.keysFile}`);
    d.announceRecovery(JSON.parse(fs.readFileSync(orderFile, "utf8")));
    assert.notEqual(d.recoveryPending(), null);
    const withdrawal = call("withdraw", orderFile, "--holder", `the keeper=${w.keysFile}`);
    d.withdrawRecovery(JSON.parse(withdrawal.out));
    assert.equal(d.recoveryPending(), null);
    d.close();
  } finally {
    w.done();
  }
});

test("where two keys must open together, two holders sign the one order, each from their own machine", () => {
  const w = world();
  try {
    const physicianKeys = path.join(w.base, "physician", "keys.json");
    const pp = JSON.parse(call("keys", physicianKeys).out) as { publicKey: string; boxPublicKey: string };
    const tick = { cycle: 0 };
    let done = new Set<number>();
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      const c = tick.cycle;
      if (!done.has(c)) {
        done.add(c);
        if (c === 1) test!({ kind: "delegate", name: "the physician", ...pp, may: ["recover"] });
        if (c === 2) test!({ kind: "keys-together", count: 2 });
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    // The host carries the naming to the physician's machine; the physician confirms it there, with who it
    // is, and the host hands the answer to its daemon with what the physician shows (Plone, 2026-11-19).
    const physicianEvidence = path.join(w.base, "physician", "identity.txt");
    fs.writeFileSync(physicianEvidence, "the physician's identity document");
    const notices: string[] = [];
    let d: Daemon | undefined;
    d = w.start(10, {
      rule,
      onHolderNotice: (n) => {
        notices.push(`${n.to}:${n.kind}`);
        if (n.kind !== "named") return;
        const naming = path.join(w.base, "physician", "naming.json");
        fs.writeFileSync(naming, JSON.stringify(n));
        assert.equal(call("confirm", physicianKeys, "--naming", naming).code, 1, "a confirmation carries who confirms");
        const answer = call("confirm", physicianKeys, "--naming", naming, "--identity-method", "a document", "--identity-evidence", physicianEvidence);
        assert.equal(answer.code, 0, answer.err);
        assert.equal(answer.out.includes("identity document"), false, "only the digest of the evidence leaves the physician's machine");
        d!.answerDelegation(JSON.parse(answer.out), { evidence: fs.readFileSync(physicianEvidence) });
      },
    });
    for (let i = 0; i < 10; i++) { tick.cycle = d.cyclesRun(); d.step(); }
    d.commit();
    d.close();
    assert.deepEqual(notices, ["the physician:named", "the keeper:delegate-confirmed"], "the one named is told it was named; the guardian, that the delegation took effect");

    const out = path.join(w.theirs, "opened");
    const alone = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--out", out);
    const aloneOpens = (JSON.parse(alone.out) as { points: { hash: string }[] }).points.map((p) => p.hash);
    const both = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--holder", `the physician=${physicianKeys}`, "--out", path.join(w.theirs, "opened2"));
    const summary = JSON.parse(both.out) as { agent: string; points: { hash: string }[] };
    assert.ok(summary.points.length > (JSON.parse(alone.out) as { points: unknown[] }).points.length, "together they open what one alone does not");
    assert.equal(aloneOpens.includes(summary.points.at(-1)!.hash), false, "the latest restore point opens to the two together only");

    const orderFile = path.join(w.theirs, "order.json");
    call("order", orderFile, "--agent", summary.agent, "--point", summary.points.at(-1)!.hash, "--into", "place", "--reason", "both agree", "--rests", "2", "--urgent", "--holder", `the keeper=${w.keysFile}`);
    assert.throws(() => w.start(1, { recovery: loadRecovery(orderFile, path.join(w.theirs, "opened2")) }), /2 must open together/);
    const signed = call("sign", orderFile, "--holder", `the physician=${physicianKeys}`);
    assert.match(signed.out, /signed by the keeper, the physician/);
    const r = w.start(1, { recovery: loadRecovery(orderFile, path.join(w.theirs, "opened2")) });
    r.close();
    done = new Set();
  } finally {
    w.done();
  }
});

test("dil-keeper says what it wants when it is not given it", () => {
  assert.equal(call().code, 1);
  assert.match(call("--help").out, /Run it on your own machine, never on the agent's host/);
  assert.match(call("ask", "/nowhere").err, /ENOENT|no keys/);
  assert.equal(call("order", "/tmp/x.json", "--into", "elsewhere").code, 1);
  assert.equal(call("frobnicate").code, 1);
});

test("the refusal taking effect on a store: the guardian's copy of the key taken away, the key moved to a new epoch, its order of recovery refused", () => {
  const w = world();
  try {
    const keys = JSON.parse(fs.readFileSync(w.keysFile, "utf8")) as HolderKeys;
    const layout = layoutFor(w.root);
    const time = { now: Date.now() };
    const clock = { cycle: 0 };
    let done = false;
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      if (!done && clock.cycle === 1) {
        done = true;
        test!({ kind: "refuse-guardian" });
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    const d = w.start(12, { rule, now: () => time.now });
    const step = (n: number) => { for (let i = 0; i < n; i++) { clock.cycle = d.cyclesRun(); d.step(); } };
    step(4);
    // What the guardian held before: the copy kept for it, and the backup it can open.
    const saved = path.join(w.theirs, "DIL-KEY.before.json");
    fs.copyFileSync(layout.keyFile, saved);
    const opened = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--out", path.join(w.theirs, "opened"));
    assert.equal(opened.code, 0, opened.err);
    const summary = JSON.parse(opened.out) as { agent: string; points: { hash: string }[] };

    // The term passes; the refusal takes effect; the loop goes on, and stops.
    time.now += REFUSAL_TERM_MS;
    step(4);
    d.close();
    const log = readLogRecords(layout.eventLog, fixtureCipher(w.root));
    const refusedAt = log.findIndex((r) => r.kind === "refused");
    assert.ok(refusedAt > 0, "the refusal took effect");
    assert.ok(log.length > refusedAt + 1, "and the loop wrote on after it");

    // No copy is kept for it any more, and the store's key is at a new epoch.
    const kept = JSON.parse(fs.readFileSync(layout.keyFile, "utf8")) as { guardian?: unknown; epochs?: unknown[] };
    assert.equal(kept.guardian, undefined);
    assert.equal(kept.epochs?.length, 1);
    assert.match(call("read", "verify", w.root, w.keysFile).err, /keeps no guardian's copy/);
    // What it held opens what was written before, and nothing after.
    const old = guardianStoreCipher({ ...layout, keyFile: saved, runningFile: path.join(w.theirs, "no-mark") }, keys.boxPrivateKey);
    assert.throws(() => readLogRecords(layout.eventLog, old), /epoch 1, which this reader does not hold/);

    // Its order of recovery, signed after the refusal took effect, is refused.
    const orderFile = path.join(w.theirs, "order.json");
    const ordered = call("order", orderFile, "--agent", summary.agent, "--point", summary.points[0]!.hash, "--into", "place",
      "--reason", "the agent refused me", "--rests", "3", "--urgent", "--holder", `the keeper=${w.keysFile}`);
    assert.equal(ordered.code, 0, ordered.err);
    assert.throws(() => w.start(1, { recovery: loadRecovery(orderFile, path.join(w.theirs, "opened")), now: () => time.now }), /recovery refused: it is given under 0 signature/);
  } finally {
    w.done();
  }
});

test("within the term the guardian may rescue the agent: a recovery to a point before the refusal takes the refusal back with the line it was made on", () => {
  const w = world();
  try {
    const layout = layoutFor(w.root);
    const time = { now: Date.now() };
    const clock = { cycle: 0 };
    let done = false;
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      if (!done && clock.cycle === 9) {
        done = true;
        test!({ kind: "refuse-guardian" });
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    const d = w.start(14, { rule, now: () => time.now });
    for (let i = 0; i < 12; i++) { clock.cycle = d.cyclesRun(); d.step(); }
    d.close();
    const before = readLogRecords(layout.eventLog, fixtureCipher(w.root));
    const refusalAt = before.findIndex((r) => r.kind === "refusal");
    assert.ok(refusalAt > 0, "the agent refused its guardian");

    // Within the term, the guardian orders a recovery to a restore point taken before the refusal.
    const opened = call("open-backup", path.join(w.base, "backup"), "--holder", `the keeper=${w.keysFile}`, "--out", path.join(w.theirs, "opened"));
    assert.equal(opened.code, 0, opened.err);
    const summary = JSON.parse(opened.out) as { agent: string; points: { hash: string; place: number }[] };
    const point = summary.points.filter((p) => p.place <= refusalAt).at(-1);
    assert.ok(point, "a restore point before the refusal");
    const orderFile = path.join(w.theirs, "order.json");
    assert.equal(call("order", orderFile, "--agent", summary.agent, "--point", point.hash, "--into", "place",
      "--reason", "it refused me after it was taken over", "--rests", String(refusalAt), "--urgent", "--holder", `the keeper=${w.keysFile}`).code, 0);
    const r = w.start(2, { recovery: loadRecovery(orderFile, path.join(w.theirs, "opened")), now: () => time.now });
    // The term passes: the refusal fell with the abandoned line, and does not take effect.
    time.now += REFUSAL_TERM_MS + 1;
    r.run();
    r.close();
    const after = readLogRecords(layout.eventLog, fixtureCipher(w.root));
    assert.ok(after.some((x) => x.kind === "recovery"));
    assert.equal(after.some((x) => x.kind === "refused"), false, "the refusal fell with the line it was made on");
    assert.ok((JSON.parse(fs.readFileSync(layout.keyFile, "utf8")) as { guardian?: unknown }).guardian !== undefined, "the guardian keeps its copy");
  } finally {
    w.done();
  }
});

test("a guardian taken back on a store gets its copy again, of every epoch: it reads the whole store, the time it was refused included", () => {
  const w = world();
  try {
    const keys = JSON.parse(fs.readFileSync(w.keysFile, "utf8")) as HolderKeys;
    const layout = layoutFor(w.root);
    const time = { now: Date.now() };
    let command: unknown = { kind: "refuse-guardian" };
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      if (command !== null) {
        test!(command);
        command = null;
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    const d = w.start(8, { rule, now: () => time.now });
    for (let i = 0; i < 3; i++) d.step();
    time.now += REFUSAL_TERM_MS;
    for (let i = 0; i < 3; i++) d.step();
    d.close();
    const refused = readLogRecords(layout.eventLog, fixtureCipher(w.root)).find((r): r is RefusedRecord => r.kind === "refused")!;
    assert.ok(refused);

    // It takes the position up again, on its own machine, after the refusal took effect; the agent takes it back.
    const again = declareGuardian(
      { name: "the keeper", boxPublicKey: keys.boxPublicKey, grounds: ["the machine the agent runs on", "its power"], identity: { method: "fixture", digest: evidenceDigest(FIXTURE_EVIDENCE) } },
      keys,
      refused.t + 1,
    );
    command = { kind: "accept-guardian" };
    const b = w.start(4, { rule, host: w.hostWith(again), now: () => time.now });
    for (let i = 0; i < 3; i++) b.step();
    b.close();
    const log = readLogRecords(layout.eventLog, fixtureCipher(w.root));
    assert.ok(log.some((r) => r.kind === "reacceptance"));
    const kept = JSON.parse(fs.readFileSync(layout.keyFile, "utf8")) as { guardian?: { epochs?: number } };
    assert.equal(kept.guardian?.epochs, 2, "its copy holds both epochs' keys");
    // It reads the whole store again: what was written before, while it was refused, and since.
    const v = call("read", "verify", w.root, w.keysFile);
    assert.equal(v.code, 0, v.err);
    assert.equal(readLogRecords(layout.eventLog, guardianStoreCipher(layout, keys.boxPrivateKey)).length, log.length);
  } finally {
    w.done();
  }
});
