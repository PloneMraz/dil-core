/**
 * Smoke test — the §9 commit / restore point / recovery mechanism.
 *
 * Fixed checks: a commit fires on the scar rhythm at a cycle boundary; markers
 * are content-addressed, parent-linked (a DAG) and write-once; recovery
 * restores the FULL accrued state (proved behaviourally: restored expectations
 * predict correctly, so no false scar); the [event] log is NEVER rolled back —
 * it keeps recording through a recovery; and the fork marker stamps the
 * rollback into the DAG (parent = recoveredFrom).
 *
 * v0.4.0: a restore point holds what the log does not — the state of every
 * stateful layer, the field, the driver — and no copy of `[data]`, which is
 * read back from the log up to the place the restore point names; every commit
 * and every recovery leaves a record in the log; a restore point taken on
 * another log is refused.
 */

import { FIXTURE_KEY } from "../store/fixture-key.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type DaemonDeps } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { createDirCommitStore } from "../store/commit-store.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1 } from "../loop/layers/t1.js";
import { createT2 } from "../loop/layers/t2.js";
import { createT3 } from "../loop/layers/t3.js";
import { createT4 } from "../loop/layers/t4.js";
import { createT5 } from "../loop/layers/t5.js";
import { createT6 } from "../loop/layers/t6.js";
import { createT7 } from "../loop/layers/t7.js";
import { createT8 } from "../loop/layers/t8.js";
import { createDataStore, type DataStore } from "../store/data-store.js";
import { rebuildData } from "../store/rebuild.js";
import { layoutFor } from "../store/substrate.js";
import { checkConformance } from "../conformance/checker.js";
import type { CommitRecord, RecoveryRecord } from "../store/resist-event.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput, Layers } from "../loop/cycle.js";

const host: HostDeclaration = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
};

function sig(entity: string, value: unknown) {
  return { source_id: "ch", raw_payload: { entity, value }, t: 1 };
}

function freshLayers(): Layers {
  return {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
  };
}

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "dil-commits-"));
}

function makeDaemon(
  inputs: readonly HostCycleInput[],
  opts: { commitsDir?: string; commitEvery?: number; events?: EventLog; recoverFrom?: string; data?: DataStore } = {},
) {
  const events = opts.events ?? createEventLog();
  const data = opts.data ?? createDataStore();
  const commits = opts.commitsDir ? createDirCommitStore(opts.commitsDir) : undefined;
  const deps: DaemonDeps = {
    host,
    source: scriptedSource(inputs),
    layers: freshLayers(),
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data,
    events,
    initialEmission: { action: "boot" },
    ...(commits ? { commits } : {}),
    ...(opts.commitEvery !== undefined ? { commitEvery: opts.commitEvery } : {}),
    ...(opts.recoverFrom !== undefined ? { recoverFrom: opts.recoverFrom } : {}),
  };
  return { daemon: createDaemon(deps), events, commits, data };
}

/** Inputs where 'weather' alternates → a scar every cycle after the first. */
function alternating(n: number): HostCycleInput[] {
  return Array.from({ length: n }, (_, i) => ({
    signals: [sig("weather", i % 2 ? "rain" : "sun")],
    changes: [],
  }));
}

test("a commit fires automatically after COMMIT_EVERY scars, at a cycle boundary", () => {
  const dir = tmpDir();
  try {
    const { daemon, commits } = makeDaemon(alternating(8), { commitsDir: dir, commitEvery: 3 });
    daemon.start();
    daemon.run();
    // 7 mismatches over 8 cycles, each scarring the return and the observation
    // persistence expected (v0.3.5): 14 scars, 2 a cycle → commits at 4, 8, 12
    assert.equal(commits!.list().length, 3);
    const head = commits!.getMarker(commits!.head()!);
    assert.equal(head.scarCount, 12);
    assert.ok(head.stateHash.length === 64);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("markers are parent-linked into a DAG and content-addressed (tamper self-evident)", () => {
  const dir = tmpDir();
  try {
    const { daemon, commits } = makeDaemon(alternating(8), { commitsDir: dir, commitEvery: 3 });
    daemon.start();
    daemon.run();
    const headHash = commits!.head()!;
    const head = commits!.getMarker(headHash);
    assert.ok(head.parent !== null);
    // walk the parent links back to the genesis commit
    let links = 1;
    let marker = head;
    while (marker.parent !== null) {
      marker = commits!.getMarker(marker.parent);
      links += 1;
    }
    assert.equal(links, commits!.list().length); // one chain, ending at genesis
    // tamper the head marker file → its content no longer matches its name
    const file = path.join(dir, `${headHash}.json`);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('"scarCount":12', '"scarCount":1'));
    assert.throws(() => commits!.getMarker(headHash), /fails its content address/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("manual commit() works without waiting for the rhythm", () => {
  const dir = tmpDir();
  try {
    const { daemon, commits } = makeDaemon(alternating(2), { commitsDir: dir, commitEvery: 99 });
    daemon.start();
    daemon.run();
    assert.equal(commits!.list().length, 0); // rhythm never reached
    const hash = daemon.commit(); // out-of-loop trigger
    assert.ok(hash);
    assert.equal(commits!.head(), hash);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("recovery restores the accrued learning: the restored expectation predicts, no false scar", () => {
  const dir = tmpDir();
  try {
    // Daemon A learns 'weather'→"sun" (stable), then commits manually.
    const events = createEventLog();
    const a = makeDaemon(
      [
        { signals: [sig("weather", "sun")], changes: [] },
        { signals: [sig("weather", "sun")], changes: [] },
        { signals: [sig("weather", "sun")], changes: [] },
      ],
      { commitsDir: dir, events },
    );
    a.daemon.start();
    a.daemon.run();
    const marker = a.daemon.commit()!;
    const cyclesAtCommit = a.daemon.cyclesRun();

    // Daemon B: FRESH layers/glob/data, recovered from the marker, same log.
    const b = makeDaemon(
      [{ signals: [sig("weather", "sun")], changes: [] }],
      { commitsDir: dir, events, recoverFrom: marker },
    );
    b.daemon.start();
    assert.equal(b.daemon.cyclesRun(), cyclesAtCommit); // resumed, not reset
    b.daemon.run();
    // The restored T5 window predicts "sun" → the same return collides nothing.
    assert.equal(b.daemon.lastResult()!.scars, 0);
    assert.equal(b.daemon.lastResult()!.flow, "multi-stream"); // resumed past cycle-0
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rollback undoes the LEARNING but never the LOG; the fork marker stamps the DAG", () => {
  const dir = tmpDir();
  try {
    const events = createEventLog();
    // Daemon A: learn sun (3 cycles), commit → then get "poisoned" to rain.
    const a = makeDaemon(
      [
        { signals: [sig("weather", "sun")], changes: [] },
        { signals: [sig("weather", "sun")], changes: [] },
        { signals: [sig("weather", "sun")], changes: [] },
      ],
      { commitsDir: dir, events },
    );
    a.daemon.start();
    a.daemon.run();
    const clean = a.daemon.commit()!; // the clean restore point
    const b = makeDaemon(
      [
        { signals: [sig("weather", "rain")], changes: [] }, // the "wrong" mismatch
        { signals: [sig("weather", "rain")], changes: [] }, // learned rain now
      ],
      { commitsDir: dir, events, recoverFrom: clean },
    );
    // (recoverFrom: clean here doubles as "continue A from its commit")
    b.daemon.start();
    b.daemon.run();
    const logAfterPoison = events.size();
    assert.ok(logAfterPoison > 0);

    // Third party judges the rain episode poisoned → roll back to `clean`.
    const c = makeDaemon(
      [{ signals: [sig("weather", "sun")], changes: [] }],
      { commitsDir: dir, events, recoverFrom: clean },
    );
    const logBefore = [...events.all()];
    c.daemon.start();
    // The [event] log was NOT rolled back — every record is still there, and the
    // recovery added its own (v0.4.0): where it returned to, and the fork's commit.
    assert.deepEqual(events.all().slice(0, logAfterPoison), logBefore);
    const recovery = events.all().slice(logAfterPoison).find((r): r is RecoveryRecord => r.kind === "recovery")!;
    assert.equal(recovery.restorePoint, clean);
    assert.equal(recovery.place, c.commits!.getMarker(clean).eventCount);
    // …the fork is stamped into the DAG…
    const fork = c.commits!.getMarker(c.commits!.head()!);
    assert.equal(fork.recoveredFrom, clean);
    assert.equal(fork.parent, clean);
    // …and the poisoned learning is gone: sun predicts again, no scar.
    c.daemon.run();
    assert.equal(c.daemon.lastResult()!.scars, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("without a commit store no commits fire and commit() returns null", () => {
  const { daemon } = makeDaemon(alternating(4));
  daemon.start();
  daemon.run();
  assert.equal(daemon.commit(), null);
});

// ── v0.4.0 §9: what a restore point holds, and what it leaves to the log ──

test("a restore point holds the state of every stateful layer and no copy of [data]", () => {
  const dir = tmpDir();
  try {
    const { daemon, commits, data } = makeDaemon(alternating(6), { commitsDir: dir, commitEvery: 3 });
    daemon.start();
    daemon.run();
    assert.ok(data.size() > 6, "the store holds data");
    const state = commits!.getState(commits!.getMarker(commits!.head()!).stateHash) as Record<string, unknown>;
    assert.deepEqual(Object.keys(state).sort(), ["driver", "glob", "layers"]);
    // T1, T3 and T4 accrue state too (silence held, cues asked, sightings): they were left out before.
    assert.deepEqual(Object.keys(state.layers as object).sort(), ["t1", "t2", "t3", "t4", "t5", "t6", "t7"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("every commit leaves a record in the log naming its restore point and its place", () => {
  const dir = tmpDir();
  try {
    const { daemon, commits, events } = makeDaemon(alternating(8), { commitsDir: dir, commitEvery: 3 });
    daemon.start();
    daemon.run();
    const lines = events.all().filter((r): r is CommitRecord => r.kind === "commit");
    assert.equal(lines.length, commits!.list().length);
    assert.deepEqual([...lines.map((l) => l.restorePoint)].sort(), [...commits!.list()].sort());
    for (const line of lines) {
      const marker = commits!.getMarker(line.restorePoint);
      assert.equal(line.place, marker.eventCount);
      assert.equal(line.cycle, marker.cycle);
      // The record follows the place it names: the restore point is of the log before it.
      assert.equal(events.all()[line.place], line);
    }
    assert.equal(lines[lines.length - 1]!.restorePoint, commits!.head());
    // A log with commit records is well-formed, and its store still reads back (one
    // source only in this run, so §13.7's diversity is not what is asked here).
    const failed = checkConformance(events).results.filter((r) => r.verdict === "fail" && r.id !== "7");
    assert.deepEqual(failed.map((r) => `${r.id}: ${r.detail}`), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("recovery reads [data] back from the log as at the restore point, and the log goes on reading back after it", () => {
  const dir = tmpDir();
  try {
    const events = createEventLog();
    const a = makeDaemon(alternating(5), { commitsDir: dir, events });
    a.daemon.start();
    a.daemon.run();
    const clean = a.daemon.commit()!;
    const atClean = a.data.entries();

    // The line goes on, on the same store, past the restore point.
    const b = makeDaemon(alternating(4), { commitsDir: dir, events, recoverFrom: clean, data: a.data });
    b.daemon.start();
    b.daemon.run();
    assert.ok(a.data.size() > atClean.length, "the store moved on");

    // A fresh store, recovered to `clean`: [data] is what it was then, datum for datum.
    const c = makeDaemon(alternating(3), { commitsDir: dir, events, recoverFrom: clean });
    c.daemon.start();
    assert.deepEqual(c.data.entries(), atClean);

    // And after the recovery the whole log still reads back to what [data] holds:
    // the abandoned stretch is in the log, and undone in the reading as in the store.
    c.daemon.run();
    assert.deepEqual([...rebuildData(events.all())], c.data.entries());
    assert.equal(events.all().filter((r) => r.kind === "recovery").length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a restore point taken on another log is refused: the place it names is not in this one", () => {
  const rootA = fs.mkdtempSync(path.join(os.tmpdir(), "dil-agent-a-"));
  const rootB = fs.mkdtempSync(path.join(os.tmpdir(), "dil-agent-b-"));
  const rootC = fs.mkdtempSync(path.join(os.tmpdir(), "dil-agent-c-"));
  try {
    const onDisk = (root: string, n: number, recoverFrom?: string) =>
      createDaemon({
        host: { ...host, store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY } },
        source: scriptedSource(alternating(n)),
        layers: freshLayers(),
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
        ...(recoverFrom !== undefined ? { recoverFrom } : {}),
      });
    const a = onDisk(rootA, 6);
    a.start();
    a.run();
    const ofA = a.commit()!;
    a.close();
    const b = onDisk(rootB, 8);
    b.start();
    b.run();
    b.close();

    // A's restore point, carried over to B's commit store, file for file. B's
    // store is sealed under a data key of its own: what A sealed does not open.
    fs.cpSync(layoutFor(rootA).commits, layoutFor(rootB).commits, { recursive: true, force: true });
    assert.throws(() => onDisk(rootB, 1, ofA).start(), /does not open under this key/);

    // And where two stores were sealed under one data key, the restore point is
    // still of its own log: the place it names is not in the other's.
    fs.mkdirSync(path.dirname(layoutFor(rootC).keyFile), { recursive: true });
    fs.copyFileSync(layoutFor(rootA).keyFile, layoutFor(rootC).keyFile);
    const c = onDisk(rootC, 8);
    c.start();
    c.run();
    c.close();
    fs.cpSync(layoutFor(rootA).commits, layoutFor(rootC).commits, { recursive: true, force: true });
    assert.throws(() => onDisk(rootC, 1, ofA).start(), /was not taken on this log/);

    // On its own log it recovers.
    const again = onDisk(rootA, 1, ofA);
    assert.equal(again.start().outcome, "qualify");
    again.close();
  } finally {
    fs.rmSync(rootA, { recursive: true, force: true });
    fs.rmSync(rootB, { recursive: true, force: true });
    fs.rmSync(rootC, { recursive: true, force: true });
  }
});
