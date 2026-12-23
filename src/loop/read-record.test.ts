/**
 * Reading the record (protocol v0.3.9 §9).
 *
 * The whole store is the agent's memory: `[data]` its knowledge, `[event]` its
 * history, the record of what happened, which the agent reads and never alters. The rule
 * reads it through the cycle's view — an open link, handed to it every cycle —
 * and each read leaves one `read-record` line for each purpose, naming the
 * records by their place in the chain, never their content. What the agent
 * learns from it is written to `[data]`, naming the record as `event:<seq>`.
 * The checker holds both to the record the log held before the cycle that read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createCycle, type Layers } from "./cycle.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1 } from "./layers/t1.js";
import { createT2 } from "./layers/t2.js";
import { createT3 } from "./layers/t3.js";
import { createT4 } from "./layers/t4.js";
import { createT5, persistence, type PredictRule } from "./layers/t5.js";
import { createT6 } from "./layers/t6.js";
import { createT7 } from "./layers/t7.js";
import { createT8 } from "./layers/t8.js";
import { createDataStore } from "../store/data-store.js";
import { createDurableEventLog, createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { recordReadRecord, type ReadRecordActivity } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import type { Signal } from "./types.js";

function weather(value: unknown, t: number): Signal {
  return { source_id: "ch", raw_payload: { entity: "weather", value }, t };
}

/** A rule that reads the record each cycle: the cycle before's seal, and learns from it. */
function recordReadingRule(clock: { cycle: number }): PredictRule {
  return (entityId, window, observed, contribute, ask, write, _test, _field, _read, record) => {
    if (record && clock.cycle > 0) {
      const lines = record.about(`cycle-${clock.cycle - 1}`, "what happened", 3);
      if (lines.length > 0) {
        write({
          payload: { lines: lines.length },
          open: { domain: "mind", kind: "note", source: "rule" },
          builtFrom: lines.map((l) => `event:${l.seq}`),
        });
      }
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
}

function run(events: EventLog, rule: PredictRule, clock: { cycle: number }, cycles: number): void {
  const layers: Layers = {
    t1: createT1(), t2: createT2(), t3: createT3({}), t4: createT4(),
    t5: createT5({ predict: rule }), t6: createT6(), t7: createT7(), t8: createT8(),
  };
  const cycle = createCycle({
    layers,
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  for (let t = 0; t < cycles; t++) {
    clock.cycle = t;
    cycle.run({ signals: [weather(t % 2 ? "sun" : "rain", t)], changes: [] });
  }
}

function readRecordLines(events: EventLog): ReadRecordActivity[] {
  return events.all().filter((r): r is ReadRecordActivity => r.kind === "activity" && r.activityKind === "read-record");
}

test("the rule reads what happened in the cycle before, and each read leaves a line by seq", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  run(events, recordReadingRule(clock), clock, 3);
  const lines = readRecordLines(events);
  assert.deepEqual(lines.map((l) => [l.cycleMark, l.issuingLayer, l.purpose, l.records.length]), [
    [1, 5, "what happened", 3],
    [2, 5, "what happened", 3],
  ]);
  const all = events.all();
  for (const l of lines) {
    assert.equal(l.datumId, `cycle-${l.cycleMark}`, "the line is the cycle datum's");
    for (const seq of l.records) {
      const r = all[seq]!;
      assert.ok(r.kind === "activity" && r.datumId === `cycle-${l.cycleMark - 1}`, "each record read is of the cycle before");
    }
  }
  for (const rec of all) assert.deepEqual(deserializeEventRecord(serializeEventRecord(rec)), rec);
});

test("what is learned from the record names it, and the checker passes both", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  run(events, recordReadingRule(clock), clock, 4);
  const c6 = checkConformance(events).results.find((r) => r.id === "6")!;
  assert.equal(c6.verdict, "pass", c6.detail);
  assert.ok(c6.claims.some((c) => c.claim.startsWith("every record read of `[event]`") && c.verdict === "pass"));
});

test("a read of a record the log did not hold before the cycle is caught", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  run(events, recordReadingRule(clock), clock, 2);
  const ofCycle1 = events.all().findIndex((r) => r.kind === "activity" && r.activityKind === "layer-exit" && r.cycleMark === 1);
  events.append(recordReadRecord("cycle-1", 1, 5, "look", [ofCycle1], 1));
  const c6 = checkConformance(events).results.find((r) => r.id === "6")!;
  assert.equal(c6.verdict, "fail");
  assert.match(c6.detail, new RegExp(`record #${ofCycle1}, read at cycle 1`));
});

test("a rule that does not read the record leaves no `read-record` line", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  run(events, persistence, clock, 3);
  assert.equal(readRecordLines(events).length, 0);
});

test("the durable log reads back from disk, across segments, as the log in memory does", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-read-record-"));
  try {
    const durable = createDurableEventLog(dir, { maxSegmentBytes: 4096, dateStamp: () => "20261025" });
    const clock = { cycle: 0 };
    run(durable, recordReadingRule(clock), clock, 6);
    durable.sync();
    const all = durable.all();
    assert.ok(fs.readdirSync(dir).length > 2, "several segments");
    for (const [before, scan] of [[all.length, 50], [all.length - 7, 13], [40, 100], [3, 3], [0, 5]] as const) {
      const expected = all
        .slice(Math.max(0, before - scan), before)
        .map((record, i, kept) => ({ seq: before - kept.length + i, record }))
        .reverse();
      assert.deepEqual(durable.back(before, scan), expected, `before ${before}, scan ${scan}`);
    }
    durable.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cycles reads the seals of the latest cycles, newest first, each a record read", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  const seen: number[][] = [];
  const rule: PredictRule = (entityId, window, observed, contribute, ask, write, _test, _field, _read, record) => {
    if (record) seen.push(record.cycles("what happened", 2).map((r) => (r.record.kind === "activity" && r.record.activityKind === "cycle-seal" ? r.record.activity.cycle : -1)));
    return persistence(entityId, window, observed, contribute, ask, write);
  };
  run(events, rule, clock, 4);
  assert.deepEqual(seen, [[], [0], [1, 0], [2, 1]]);
  const lines = readRecordLines(events);
  assert.deepEqual(lines.map((l) => [l.cycleMark, l.purpose, l.records.length]), [[1, "what happened", 1], [2, "what happened", 2], [3, "what happened", 2]]);
});

test("the durable log read record by record stops where the reader stops, and agrees with back", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-read-record-"));
  try {
    const durable = createDurableEventLog(dir, { maxSegmentBytes: 4096, dateStamp: () => "20261025" });
    const clock = { cycle: 0 };
    run(durable, recordReadingRule(clock), clock, 5);
    durable.sync();
    const n = durable.size();
    const firstThree: number[] = [];
    for (const r of durable.iterBack(n, 1000)) {
      firstThree.push(r.seq);
      if (firstThree.length === 3) break;
    }
    assert.deepEqual(firstThree, [n - 1, n - 2, n - 3]);
    assert.deepEqual([...durable.iterBack(n - 4, 9)], durable.back(n - 4, 9));
    durable.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── v0.4.0 §9: the agent's reach is the whole log; the bound is on one read ──

import { createRecordView } from "./record-view.js";
import { recordLayerExit, recordEmission } from "../store/resist-event.js";

test("by successive reads the rule reaches every record of its history, back to the first", () => {
  const events = createEventLog();
  for (let i = 0; i < 23; i++) events.append(recordLayerExit(`d-${i}`, i, 1, i));
  const before = 20; // the cycle that reads began when the log held 20 records
  const read: number[][] = [];
  const view = createRecordView(events, before, (_p, seqs) => read.push([...seqs]), 6);
  assert.equal(view.before, 20);
  assert.equal(view.scan, 6);

  const met: number[] = [];
  for (let from = view.before; from > 0; from -= view.scan) {
    for (const r of view.recent("history", view.scan, Math.max(from, 0))) met.push(r.seq);
  }
  assert.deepEqual(met, Array.from({ length: 20 }, (_, i) => 19 - i), "every record before the cycle, once, newest first");
  assert.equal(read.length, 4, "each read told the driver what it read");

  // One read is still bounded, wherever it begins; and a filtered read begins there too.
  assert.deepEqual(view.recent("history", 100, 9).map((r) => r.seq), [8, 7, 6, 5, 4, 3]);
  assert.deepEqual(view.about("d-2", "one datum", 5, 4).map((r) => r.seq), [2]);
  assert.deepEqual(view.about("d-2", "one datum", 5, 2).map((r) => r.seq), [], "it lies at the place read from, not before it");

  // What this cycle is appending is not history yet: no read begins past `before`.
  assert.throws(() => view.recent("ahead", 1, 21), /held before this cycle/);
  assert.throws(() => view.recent("nowhere", 1, -1), /held before this cycle/);
  assert.throws(() => view.recent("nowhere", 1, 2.5), /held before this cycle/);
});

test("a read that begins far back in the durable log finds its place, across segments and past long lines", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-reach-"));
  try {
    // Small segments, so the log spans many; some lines far longer than a block read.
    const log = createDurableEventLog(dir, { maxSegmentBytes: 40_000 });
    const all = createEventLog();
    for (let i = 0; i < 400; i++) {
      const action = i % 37 === 5 ? { big: "x".repeat(150_000 + i) } : i % 11 === 0 ? { mid: "y".repeat(3000) } : { n: i };
      const rec = recordEmission(`cycle-${i}`, i, 8, action, i);
      log.append(rec);
      all.append(rec);
    }
    log.sync();
    assert.ok(fs.readdirSync(dir).length > 5, "the log spans several segments");

    for (const before of [400, 399, 250, 212, 191, 117, 43, 42, 6, 5, 1, 0, 1000]) {
      for (const scan of [1, 7, 50]) {
        assert.deepEqual(
          log.back(before, scan).map((r) => r.seq),
          all.back(before, scan).map((r) => r.seq),
          `before ${before}, scan ${scan}`,
        );
      }
    }
    assert.deepEqual(log.back(118, 3), all.back(118, 3), "the records themselves, not only their places");
    log.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("through the cycle, a read from far back leaves its line and the checker accepts it", () => {
  const events = createEventLog();
  const clock = { cycle: 0 };
  const rule: PredictRule = (entityId, window, observed, contribute, ask, write, _test, _field, _read, record) => {
    if (record && clock.cycle === 5) {
      const first = record.recent("where it began", 2, 2);
      assert.deepEqual(first.map((r) => r.seq), [1, 0]);
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
  run(events, rule, clock, 7);
  const lines = readRecordLines(events).filter((l) => l.purpose === "where it began");
  assert.deepEqual(lines.map((l) => [l.cycleMark, l.records]), [[5, [1, 0]]]);
  assert.notEqual(checkConformance(events).results.find((r) => r.id === "6")!.verdict, "fail");
});

import { createStoreCipher, newDataKey } from "../store/cipher.js";

test("a sealed log is read from any place as a log in the clear is: a line's place is not sealed with it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-reach-sealed-"));
  try {
    const cipher = createStoreCipher(newDataKey());
    const log = createDurableEventLog(dir, { maxSegmentBytes: 20_000, cipher });
    const all = createEventLog();
    for (let i = 0; i < 300; i++) {
      // Contents that do not deflate away, so the segments fill and the lines differ in length.
      const action = { n: i, noise: Array.from({ length: i % 9 === 4 ? 4000 : 20 }, (_, k) => (i * 7919 + k * 104729) % 9973) };
      const rec = recordEmission(`cycle-${i}`, i, 8, action, i);
      log.append(rec);
      all.append(rec);
    }
    log.sync();
    assert.ok(fs.readdirSync(dir).length > 5, "the log spans several segments");
    for (const before of [300, 299, 201, 133, 57, 5, 1, 0]) {
      assert.deepEqual(log.back(before, 6), all.back(before, 6), `before ${before}`);
    }
    assert.equal(log.hashAt(299), log.head(), "the chain's head is the hash of its last line");
    assert.equal(typeof log.hashAt(120), "string");
    assert.equal(log.hashAt(300), undefined);
    assert.deepEqual([...log.forward()], [...all.forward()]);
    log.close();

    // Reopened under its key, the chain resumes from the last line.
    const again = createDurableEventLog(dir, { maxSegmentBytes: 20_000, cipher });
    assert.equal(again.size(), 300);
    again.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
