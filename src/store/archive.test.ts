/**
 * Archiving the closed segments of the `[event]` log (Plone, 2026-11-12): the
 * lines unchanged, the bytes on disk eight times fewer, every reader reading
 * through it as through the segment it was.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createArchiver } from "./archive.js";
import { readArchiveIndex } from "./archive-format.js";
import { createDurableEventLog, createEventLog } from "./event-log.js";
import { chainHashAt, iterChainedLines, listSegments, readChainedLines, readLogRecords, verifyJsonlSink } from "./event-sink.js";
import { createStoreCipher, newDataKey, StoreClosedError } from "./cipher.js";
import { recordEmission } from "./resist-event.js";
import { ARCHIVE_BLOCK_LINES } from "./decisions.js";

/** A log of `n` records over many small segments, and the same log in memory to hold it to. */
function written(n: number, cipher = createStoreCipher(newDataKey())) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-archive-"));
  const log = createDurableEventLog(dir, { maxSegmentBytes: 400_000, cipher });
  const all = createEventLog();
  for (let i = 0; i < n; i++) {
    const rec = recordEmission(`cycle-${i}`, i, 8, { kind: "respond", n: i, noise: i % 50 === 7 ? "x".repeat(40_000) : (i * 7919) % 9973 }, i);
    log.append(rec);
    all.append(rec);
  }
  log.sync();
  return { dir, log, all, cipher };
}

/** Archive every closed segment, recording nothing: a test of the archive alone. */
function archiveAll(dir: string, cipher: ReturnType<typeof createStoreCipher> | undefined): number {
  const a = createArchiver(dir, cipher);
  let made = 0;
  for (let guard = 0; guard < 10_000; guard++) {
    const done = a.step(1);
    if (done === null) {
      if (listSegments(dir).slice(0, -1).every((s) => s.archived)) break;
      continue;
    }
    a.retire(done);
    made += 1;
  }
  return made;
}

const bytesOf = (dir: string, ext: string) =>
  fs.readdirSync(dir).filter((n) => n.endsWith(ext)).reduce((s, n) => s + fs.statSync(path.join(dir, n)).size, 0);

test("closed segments are archived: the chain and every record unchanged, the bytes many times fewer", () => {
  const { dir, log, cipher } = written(9000);
  try {
    const before = readChainedLines(dir, cipher);
    const liveBytes = bytesOf(dir, ".jsonl");
    const segments = listSegments(dir).length;
    assert.ok(segments > 5);

    const made = archiveAll(dir, cipher);
    assert.equal(made, segments - 1, "every segment but the one being written");
    const files = listSegments(dir);
    assert.ok(files.slice(0, -1).every((s) => s.archived) && !files.at(-1)!.archived);
    assert.equal(fs.readdirSync(dir).filter((n) => n.endsWith(".jsonl")).length, 1, "the archived segments are gone");

    assert.deepEqual(readChainedLines(dir, cipher), before, "line for line, as they were");
    assert.equal(verifyJsonlSink(dir, cipher).ok, true);
    const archived = bytesOf(dir, ".arch") + bytesOf(dir, ".jsonl");
    assert.ok(archived * 4 < liveBytes, `${liveBytes} bytes became ${archived}`);
    log.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("every way the log is read reads through an archive as through the segment it was", () => {
  const { dir, log, all, cipher } = written(9000);
  try {
    archiveAll(dir, cipher);
    for (const before of [9000, 8999, 6000, 4097, 4096, 4095, 1234, 1, 0]) {
      for (const scan of [1, 7, 300, 5000]) {
        assert.deepEqual(log.back(before, scan), all.back(before, scan), `back from ${before}, ${scan}`);
      }
    }
    for (const from of [0, 1, 4095, 4096, 7777, 8999]) {
      const read = [...iterChainedLines(dir, cipher, from)].map((l) => l.seq);
      assert.deepEqual(read, Array.from({ length: 9000 - from }, (_, i) => from + i), `forward from ${from}`);
    }
    for (const seq of [0, 4095, 4096, 8999]) assert.equal(log.hashAt(seq), chainHashAt(dir, seq, cipher));
    assert.deepEqual([...log.forward()], [...all.forward()]);
    assert.deepEqual(readLogRecords(dir, cipher), [...all.all()]);
    // The writer goes on after them, into the live segment.
    const more = recordEmission("cycle-9000", 9000, 8, { kind: "respond" }, 9000);
    log.append(more);
    all.append(more);
    log.sync();
    assert.equal(verifyJsonlSink(dir, cipher).ok, true);
    log.close();
    const reopened = createDurableEventLog(dir, { maxSegmentBytes: 400_000, cipher });
    assert.equal(reopened.size(), 9001);
    reopened.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("an archive is sealed: without the key it is closed, and a block altered does not open", () => {
  const { dir, log, cipher } = written(6000);
  try {
    archiveAll(dir, cipher);
    log.close();
    const arch = listSegments(dir).find((s) => s.archived)!.file;
    assert.equal(fs.readFileSync(arch).includes("respond"), false, "nothing of what it holds shows");
    assert.throws(() => readChainedLines(dir), StoreClosedError);
    const index = readArchiveIndex(arch);
    assert.ok(index.blocks.every((b) => b.count <= ARCHIVE_BLOCK_LINES));
    const bytes = fs.readFileSync(arch);
    bytes[index.blocks[0]!.offset + 20]! ^= 1;
    fs.writeFileSync(arch, bytes);
    assert.throws(() => readChainedLines(dir, cipher), /does not open under this key, or was altered/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a segment whose chain does not hold is not archived", () => {
  const cipher = undefined;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-archive-clear-"));
  try {
    const log = createDurableEventLog(dir, { maxSegmentBytes: 200_000 });
    for (let i = 0; i < 3000; i++) log.append(recordEmission(`cycle-${i}`, i, 8, { n: i, pad: "y".repeat(100) }, i));
    log.close();
    const first = listSegments(dir)[0]!.file;
    fs.writeFileSync(first, fs.readFileSync(first, "utf8").replace('"n":5,', '"n":6,'));
    assert.throws(() => createArchiver(dir, cipher).step(10), /does not hold in the chain: the segment is not archived/);
    assert.equal(fs.readdirSync(dir).some((n) => n.includes(".arch")), false, "nothing half made is left");
    assert.ok(fs.existsSync(first));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a stop half way leaves nothing to read wrong: a start removes what was half made, and completes what was made", () => {
  const { dir, log, cipher } = written(6000);
  try {
    log.close();
    const before = readChainedLines(dir, cipher);
    // Half made: a temporary file, and the segment still there.
    const a = createArchiver(dir, cipher);
    assert.equal(a.step(1), null);
    assert.ok(fs.readdirSync(dir).some((n) => n.endsWith(".arch.tmp")));
    assert.deepEqual(readChainedLines(dir, cipher), before, "the segment is what is read");
    assert.deepEqual(createArchiver(dir, cipher).recover(), []);
    assert.equal(fs.readdirSync(dir).some((n) => n.endsWith(".tmp")), false);

    // Made, and its segment not yet removed: both there; the segment is read, and the start finds it to complete.
    const b = createArchiver(dir, cipher);
    let done = null;
    while (done === null) done = b.step(1);
    assert.ok(fs.existsSync(path.join(dir, done.segment)) && fs.existsSync(path.join(dir, done.archive)));
    assert.deepEqual(readChainedLines(dir, cipher), before);
    const found = createArchiver(dir, cipher).recover();
    assert.deepEqual(found.map((d) => d.archive), [done.archive]);
    createArchiver(dir, cipher).retire(found[0]!);
    assert.deepEqual(readChainedLines(dir, cipher), before, "and after, the archive is");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("what a commit ships is served from the lines just written, and is the log as it lies on disk", () => {
  const { dir, log, cipher } = written(3000);
  try {
    for (const from of [2999, 2500, 0]) {
      assert.deepEqual([...log.linesFrom(from)], [...iterChainedLines(dir, cipher, from)], `from ${from}`);
    }
    log.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
