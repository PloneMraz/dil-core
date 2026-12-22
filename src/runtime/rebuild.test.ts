/**
 * `[data]` reads back from the `[event]` log (protocol v0.4.0 §9): "from its
 * entry and its revisions, what a datum held at any cycle MUST be readable back
 * exactly". A daemon on a real substrate — host data admitted as `prior`, region
 * returns, a mind that asks, writes anew and revises, collisions that scar — and
 * then nothing but the log on disk: replayed, it gives what SQLite holds.
 */

import { fixtureBackup } from "./fixture-backup.js";
import { fixtureHeld } from "../mind/fixture-held.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords, verifyJsonlSink } from "../store/event-sink.js";
import { createSqliteDataStore } from "../store/sqlite-data-store.js";
import { rebuildData, RebuildError } from "../store/rebuild.js";
import { checkConformance } from "../conformance/checker.js";
import { createEventLog } from "../store/event-log.js";
import type { EntryActivity, LogRecord, RevisionActivity } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput } from "../loop/cycle.js";

const TAGS = { domain: "model", kind: "program", object: "weather" };

/** A mind that asks the store once, writes a program, and revises it twice. */
function writingMind(): PredictRule {
  let weatherSeen = 0;
  let asked = false;
  return (entityId, window, observed, contribute, ask, write) => {
    if (!asked) {
      asked = true;
      ask({ kind: "text" });
    }
    if (entityId === "weather") {
      weatherSeen += 1; // once a cycle
      if (weatherSeen === 1) {
        write({ builtFrom: [], payload: { code: "expect sun\n".repeat(12), notes: ["first"] }, open: TAGS });
      } else if (weatherSeen === 5) {
        write({ builtFrom: [], datumId: "written-0-0", payload: { code: "expect sun\n".repeat(11) + "expect rain\n", notes: ["first", "second"] } });
      } else if (weatherSeen === 9) {
        write({ builtFrom: [], datumId: "written-0-0", payload: { code: "expect rain\n", notes: [] }, open: { ...TAGS, object: "sky" } });
      }
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
}

function runOnDisk(root: string, cycles: number, before = 0): void {
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: {
      persistsAcrossCycles: true,
      root,
      key: FIXTURE_KEY, backup: fixtureBackup(root),
      preexisting: {
        scan: () => [
          { id: "seed", payload: { note: "prior fact" }, open: { domain: "note", kind: "text", source: "host" } },
          { id: "unread", payload: { note: "never recalled" }, open: { domain: "note", kind: "memo", source: "host" } },
        ],
      },
    },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
  };
  const inputs: HostCycleInput[] = [];
  for (let i = 0; i < cycles; i++) {
    inputs.push({
      signals: [
        { source_id: "ch", raw_payload: { entity: "weather", value: i % 3 ? "rain" : "sun" }, t: i },
        { source_id: "ch", raw_payload: { entity: "tide", value: i % 2 }, t: i },
      ],
      changes: [],
    });
  }
  const daemon = createDaemon({
    host,
    source: scriptedSource(inputs),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: fixtureHeld(writingMind()) }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  daemon.run();
  assert.equal(daemon.cyclesRun(), before + cycles);
  daemon.close();
}

function onDisk(root: string): { records: LogRecord[]; held: readonly (readonly [string, unknown])[] } {
  const layout = layoutFor(root);
  const data = createSqliteDataStore(path.join(layout.memory, "data.sqlite"), fixtureCipher(root));
  const held = data.entries();
  data.close();
  return { records: readLogRecords(layout.eventLog, fixtureCipher(root)), held };
}

test("what `[data]` holds reads back from the log alone, datum for datum", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-rebuild-"));
  try {
    runOnDisk(root, 12);
    const { records, held } = onDisk(root);

    // The run met everything a datum can meet: entries of all three kinds,
    // revisions of content and of tags, and scars.
    const entries = records.filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry");
    assert.deepEqual([...new Set(entries.map((e) => e.datum.fixed.provenance))].sort(), ["nascent", "prior", "running"]);
    const revisions = records.filter((r): r is RevisionActivity => r.kind === "activity" && r.activityKind === "revision");
    assert.equal(revisions.length, 2);
    assert.ok(records.some((r) => r.kind === "scar"), "collisions scarred");
    assert.ok(held.some(([, d]) => (d as { fixed: { provenance: string } }).fixed.provenance === "scar"));

    assert.deepEqual([...rebuildData(records)], held);

    // The first revision changed one place of a long text and added a note: it
    // records those, not the text.
    assert.equal(revisions[0]!.changes!.length, 2);
    assert.ok(JSON.stringify(revisions[0]!.changes).length < 200, "the place that changed, not the text");

    // And the checker, reading only the log, finds criterion 6 met.
    const log = createEventLog();
    for (const r of records) log.append(r);
    const c6 = checkConformance(log).results.find((r) => r.id === "6")!;
    assert.notEqual(c6.verdict, "fail", c6.detail);
    assert.ok(c6.claims.filter((c) => c.claim.includes("v0.4.0")).every((c) => c.verdict === "pass"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("read to an earlier place in the log, `[data]` is what it was then", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-rebuild-"));
  try {
    runOnDisk(root, 12);
    const { records } = onDisk(root);
    const firstRevision = records.findIndex((r) => r.kind === "activity" && r.activityKind === "revision");
    const before = rebuildData(records, firstRevision).get("written-0-0")!;
    const after = rebuildData(records, firstRevision + 1).get("written-0-0")!;
    assert.deepEqual((before.payload as { notes: string[] }).notes, ["first"]);
    assert.deepEqual((after.payload as { notes: string[] }).notes, ["first", "second"]);
    assert.deepEqual(rebuildData(records).get("written-0-0")!.open, { ...TAGS, object: "sky" });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a log that was tampered with in memory does not read back", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-rebuild-"));
  try {
    runOnDisk(root, 12);
    const { records } = onDisk(root);
    const i = records.findIndex((r) => r.kind === "activity" && r.activityKind === "revision");
    const forged = [...records];
    forged[i] = { ...(records[i] as RevisionActivity), digest: "0".repeat(64) };
    assert.throws(() => rebuildData(forged), RebuildError);
    const dropped = records.filter((r) => !(r.kind === "activity" && r.activityKind === "entry" && r.datumId === "written-0-0"));
    assert.throws(() => rebuildData(dropped), /no entry before/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a host item the store already holds is not admitted a second time on reopen", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-rebuild-"));
  try {
    runOnDisk(root, 6);
    runOnDisk(root, 6, 6); // the same substrate, started again: the loop takes up its line at cycle 6
    const { records, held } = onDisk(root);
    // One line, not two: no cycle was run twice, no datum entered twice, and the log reads back to what [data] holds.
    const seals = records.filter((r) => r.kind === "activity" && r.activityKind === "cycle-seal").map((r) => (r as { activity: { cycle: number } }).activity.cycle);
    assert.deepEqual(seals, Array.from({ length: 12 }, (_, i) => i));
    assert.deepEqual([...rebuildData(records)], held);
    const seeds = records.filter((r) => r.kind === "activity" && r.activityKind === "entry" && r.datumId === "seed");
    assert.equal(seeds.length, 1, "`prior` is entered once");
    assert.notEqual((held.find(([id]) => id === "seed")![1] as { fixed: { provenance: string } }).fixed.provenance, "prior", "what it became is kept");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ── The daemon archives the closed segments of its log, between cycles ──

test("a daemon archives its closed segments as it runs, records each, and reads through them as before", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-daemon-archive-"));
  try {
    const host: HostDeclaration = {
      boundary: { present: true },
      channels: [{ id: "ch", canReturn: true }],
      store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) },
      trace: { externallyReadable: true },
      emitter: { canEmitFirstAction: true },
      outward: [{ id: "out", kind: "region", to: "the region" }],
      resilience: { wipesStateOnMismatch: false },
    };
    const start = (cycles: number) => {
      const d = createDaemon({
        host,
        source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 3 }, t: i }], changes: [] }))),
        layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8() },
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
        segments: { maxSegmentBytes: 300_000 },
      });
      assert.equal(d.start().outcome, "qualify");
      d.run();
      return d;
    };
    const d = start(120);
    const { records, held } = onDisk(root);
    const archives = records.filter((r) => r.kind === "archive");
    assert.ok(archives.length >= 2, "closed segments were archived as the loop ran");
    const dir = layoutFor(root).eventLog;
    assert.equal(fs.readdirSync(dir).filter((n) => n.endsWith(".jsonl")).length <= 2, true, "the live segment, and at most one still being archived");
    assert.deepEqual([...rebuildData(records)], held, "and [data] still reads back from the whole log");
    d.close();
    assert.equal(verifyJsonlSink(dir, fixtureCipher(root)).ok, true);
    // A restart goes on, over archives.
    const again = start(5);
    again.close();
    assert.equal(verifyJsonlSink(dir, fixtureCipher(root)).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("where the loop was is written whole or not at all: a write cut short leaves the last whole one", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-resume-"));
  try {
    runOnDisk(root, 6);
    const file = path.join(layoutFor(root).memory, "resume.sealed");
    const whole = fs.readFileSync(file);
    // A stop in the middle of the next write: its temporary file, cut short, is all it left.
    fs.writeFileSync(`${file}.tmp`, whole.subarray(0, 40));
    runOnDisk(root, 6, 6);
    const seals = onDisk(root).records.filter((r) => r.kind === "activity" && r.activityKind === "cycle-seal").map((r) => (r as { activity: { cycle: number } }).activity.cycle);
    assert.deepEqual(seals, Array.from({ length: 12 }, (_, i) => i), "it took up its line where it was");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
