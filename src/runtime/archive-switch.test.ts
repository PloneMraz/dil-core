/**
 * Archiving never stops the loop, and a host may turn it off (2026-11-12).
 *
 * A log kept on storage that is written once and never removed from (WORM)
 * will not let a segment go once it is archived. Before, the removal's failure
 * broke the cycle, and the next start, trying again, could not start at all.
 */

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fsDefault from "node:fs";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { syncBuiltinESMExports } from "node:module";

import { createDaemon, type Daemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { fixtureBackup } from "./fixture-backup.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords, verifyJsonlSink } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import type { EntryActivity, LogRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

function start(root: string, cycles: number, archive?: boolean): Daemon {
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root), ...(archive !== undefined ? { archive } : {}) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
  };
  const d = createDaemon({
    host,
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 3 }, t: i }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
    segments: { maxSegmentBytes: 300_000 },
  });
  assert.equal(d.start().outcome, "qualify");
  return d;
}

const files = (root: string) => fs.readdirSync(layoutFor(root).eventLog);
const log = (root: string): LogRecord[] => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
const told = (records: readonly LogRecord[]) =>
  records.filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry" && (r.datum.payload as { entity?: string }).entity === "archive:stopped");

/** A place that will not let a segment of the log go, as storage written once will not. */
function writtenOnce(root: string) {
  const original = fsDefault.rmSync;
  const m = mock.method(fsDefault, "rmSync", (p: fs.PathLike, opts?: fs.RmOptions) => {
    if (String(p).startsWith(layoutFor(root).eventLog) && String(p).endsWith(".jsonl")) {
      throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${String(p)}'`), { code: "EPERM" });
    }
    return original(p, opts);
  });
  syncBuiltinESMExports();
  return () => {
    m.mock.restore();
    syncBuiltinESMExports();
  };
}

test("where a segment cannot be removed, archiving stops and the loop runs on; the agent is told, and the log reads as before", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-worm-"));
  const restore = writtenOnce(root);
  try {
    const d = start(root, 80);
    d.run();
    assert.equal(d.cyclesRun(), 80, "every cycle ran");
    d.close();
    const records = log(root);
    assert.equal(told(records).length, 1, "told once, in the cycle after");
    assert.match(String((told(records)[0]!.datum.payload as { value: { why: string } }).value.why), /EPERM/);
    // The archive made, and its segment left beside it: the segment is what is read.
    assert.ok(files(root).some((n) => n.endsWith(".arch")));
    assert.equal(verifyJsonlSink(layoutFor(root).eventLog, fixtureCipher(root)).ok, true);

    // The next start, the place unchanged: it starts, tries, stops, and says so again.
    const again = start(root, 5);
    again.run();
    again.close();
    assert.equal(told(log(root)).length, 2);
  } finally {
    restore();
  }
  try {
    // The place lets go now: the next start completes what was left.
    const lastly = start(root, 2);
    lastly.close();
    const live = files(root).filter((n) => n.endsWith(".jsonl"));
    const archived = files(root).filter((n) => n.endsWith(".arch")).map((n) => n.replace(".arch", ".jsonl"));
    assert.equal(live.filter((n) => archived.includes(n)).length, 0, "no segment stands beside its archive");
    assert.equal(verifyJsonlSink(layoutFor(root).eventLog, fixtureCipher(root)).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a host that turns archiving off keeps its log as it was written, segment by segment", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-no-archive-"));
  try {
    const d = start(root, 80, false);
    d.run();
    d.close();
    assert.ok(files(root).filter((n) => n.endsWith(".jsonl")).length > 2, "several segments, all closed but one");
    assert.equal(files(root).some((n) => n.includes(".arch")), false);
    const records = log(root);
    assert.equal(records.some((r) => r.kind === "archive"), false);
    assert.equal(told(records).length, 0, "nothing stopped: it was never on");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
