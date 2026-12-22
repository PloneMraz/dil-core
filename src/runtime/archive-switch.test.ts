/**
 * Archiving never stops the loop, and a host may turn it off (2026-11-12).
 *
 * A log kept on storage that is written once and never removed from (WORM)
 * will not let a segment go once it is archived. Before, the removal's failure
 * broke the cycle, and the next start, trying again, could not start at all.
 */

import { test, mock } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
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
import { keepGuardianCopy, layoutFor } from "../store/substrate.js";
import { newBoxKey } from "../store/box.js";
import { readLogRecords, verifyJsonlSink } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import type { EntryActivity, LogRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { rebuildData } from "../store/rebuild.js";
import { createSqliteDataStore } from "../store/sqlite-data-store.js";
import { run as cli } from "../cli-run.js";

function start(root: string, cycles: number, archive?: boolean, extra: { archivePlace?: string; rule?: PredictRule; onRequest?: Parameters<typeof createDaemon>[0]["onRequest"] } = {}): Daemon {
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: {
      persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root),
      ...(archive !== undefined ? { archive } : {}),
      ...(extra.archivePlace !== undefined ? { archivePlace: extra.archivePlace } : {}),
    },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
  };
  const d = createDaemon({
    host,
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 3 }, t: i }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(extra.rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8() },
    ...(extra.onRequest ? { onRequest: extra.onRequest } : {}),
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

// ── A place of its own for the archives (2026-11-12) ──

test("archives go to the place the host gives, written once; every reader finds them there", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-place-"));
  const place = path.join(root, "worm", "archives");
  try {
    const d = start(root, 80, undefined, { archivePlace: place });
    d.run();
    d.close();
    const inPlace = fs.readdirSync(place);
    assert.ok(inPlace.filter((n) => n.endsWith(".arch")).length >= 2, "archived into the place");
    assert.equal(inPlace.some((n) => n.endsWith(".tmp")), false, "nothing written under a temporary name there");
    assert.equal(files(root).some((n) => n.endsWith(".arch")), false, "and none beside the log");
    assert.ok(files(root).includes("ARCHIVE-PLACES.json"));
    const dir = layoutFor(root).eventLog;
    assert.equal(verifyJsonlSink(dir, fixtureCipher(root)).ok, true);
    const data = createSqliteDataStore(path.join(layoutFor(root).memory, "data.sqlite"), fixtureCipher(root));
    assert.deepEqual([...rebuildData(log(root))], data.entries(), "[data] reads back through archives held elsewhere");
    data.close();
    // The audit tool follows the log to its archives, wherever they lie: a guardian
    // given its copy of the store's key reads them, the loop not running.
    const g = newBoxKey();
    keepGuardianCopy(layoutFor(root), FIXTURE_KEY(), { name: "the keeper", boxPublicKey: g.boxPublicKey });
    const keysFile = path.join(root, "guardian.json");
    fs.writeFileSync(keysFile, JSON.stringify({ boxPrivateKey: g.boxPrivateKey }));
    const out = { s: "", write(x: string) { this.s += x; } };
    assert.equal(cli(["verify", root, "--guardian-keys", keysFile], out, out), 0, out.s);
    // A restart goes on, over them.
    const again = start(root, 5, undefined, { archivePlace: place });
    again.close();
    assert.equal(verifyJsonlSink(dir, fixtureCipher(root)).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("in a place written once, an attempt cut short stays where it is, unread, and the archive is written beside it under the next name", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-place-once-"));
  const place = path.join(root, "worm");
  const original = fsDefault.rmSync;
  const m = mock.method(fsDefault, "rmSync", (p: fs.PathLike, opts?: fs.RmOptions) => {
    if (String(p).startsWith(place)) throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${String(p)}'`), { code: "EPERM" });
    return original(p, opts);
  });
  syncBuiltinESMExports();
  try {
    // An earlier attempt at the first segment's archive, cut short: a few bytes, no index.
    fs.mkdirSync(place, { recursive: true });
    const d0 = start(root, 1, false);
    d0.close();
    const first = files(root).find((n) => n.endsWith(".jsonl"))!.replace(".jsonl", ".arch");
    fs.writeFileSync(path.join(place, first), "cut short");
    const d = start(root, 80, undefined, { archivePlace: place });
    d.run();
    d.close();
    const names = fs.readdirSync(place);
    assert.ok(names.includes(first), "the attempt cut short could not be removed, and was not");
    assert.ok(names.includes(first.replace(".arch", "~2.arch")), "the archive was written under the next name");
    assert.equal(told(log(root)).length, 0, "and archiving did not stop");
    assert.equal(verifyJsonlSink(layoutFor(root).eventLog, fixtureCipher(root)).ok, true);
    assert.equal(files(root).filter((n) => n === first.replace(".arch", ".jsonl")).length, 0, "its segment was retired");
  } finally {
    m.mock.restore();
    syncBuiltinESMExports();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the agent asks for what it needs; providing it is the host's to carry to the guardian", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-request-"));
  try {
    const tick = { cycle: 0 };
    let done = -1;
    const rule: PredictRule = (entityId, window, observed, contribute, ask, write, test) => {
      if (tick.cycle === 2 && done !== 2) {
        done = 2;
        test!({ kind: "request", what: "archive-place", why: "my log lies on storage I cannot archive on" });
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
    const asked: { what: string; why?: string; cycle: number }[] = [];
    const d = start(root, 4, undefined, { rule, onRequest: (r) => void asked.push(r) });
    for (let i = 0; i < 4; i++) { tick.cycle = d.cyclesRun(); d.step(); }
    d.close();
    assert.deepEqual(asked, [{ what: "archive-place", why: "my log lies on storage I cannot archive on", cycle: 2 }]);
    const said = log(root).find((r) => r.kind === "activity" && r.activityKind === "emission" && JSON.stringify(r.action).includes('"request"'));
    assert.ok(said !== undefined, "the asking is an emission, recorded as one");

    // A host that carries no requests: the agent is told no one is there to provide.
    done = -1;
    const lone = start(root, 4, undefined, { rule });
    for (let i = 0; i < 4; i++) { tick.cycle = lone.cyclesRun() - 4; lone.step(); }
    lone.close();
    assert.ok(log(root).some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:request:archive-place")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
