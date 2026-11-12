/**
 * `dil-keeper`, end to end (2026-11-12): a guardian makes its keys, the host
 * declares it, the agent runs; then, from the guardian's side and with nothing
 * but its tool, its keys and what the host keeps: the store read while the host
 * is down, the backup opened, an order written, a recovery carried out.
 */

import { test } from "node:test";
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
import { layoutFor } from "./store/substrate.js";
import { readLogRecords } from "./store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "./store/fixture-key.js";
import type { RecoveryRecord } from "./store/resist-event.js";
import type { HostDeclaration } from "./host/declaration.js";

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
  const host = hostWith({ name: "the keeper", ...pub });
  let fed = 0;
  const start = (cycles: number, extra: { recovery?: Parameters<typeof createDaemon>[0]["recovery"]; host?: HostDeclaration; rule?: PredictRule } = {}): Daemon => {
    const d = createDaemon({
      host: extra.host ?? host,
      source: scriptedSource(Array.from({ length: cycles }, () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }))),
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(extra.rule ? { predict: extra.rule } : {}), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 4,
      ...(extra.recovery ? { recovery: extra.recovery } : {}),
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
    const readKey = d.askOpening(JSON.parse(ask.out));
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
    const d = w.start(10, { rule });
    for (let i = 0; i < 10; i++) { tick.cycle = d.cyclesRun(); d.step(); }
    d.commit();
    d.close();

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
