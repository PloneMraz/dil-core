/**
 * The store is closed (protocol v0.4.0 §9): "It is encrypted where it rests,
 * and the key that decrypts it is the agent's and does not leave the host."
 */

import { fixtureBackup } from "./fixture-backup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon } from "./daemon.js";
import { RequisitionError } from "./requisition.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords, verifyJsonlSink } from "../store/event-sink.js";
import { createSqliteDataStore } from "../store/sqlite-data-store.js";
import { StoreClosedError } from "../store/cipher.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { fileKey, HostKeyError } from "../host/key.js";
import { run as cli } from "../cli-run.js";
import type { HostDeclaration } from "../host/declaration.js";

const SECRET = "the-combination-is-4-8-15-16";

function hostAt(root: string, key: (() => Uint8Array) | undefined): HostDeclaration {
  return {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: {
      persistsAcrossCycles: true,
      root,
      ...(key ? { key } : {}),
      backup: fixtureBackup(root),
      preexisting: { scan: () => [{ id: "seed", payload: { note: SECRET }, open: { domain: "note", kind: "text", source: "host" } }] },
    },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
  };
}

function daemonAt(root: string, key: (() => Uint8Array) | undefined, cycles = 6) {
  return createDaemon({
    host: hostAt(root, key),
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({
      signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? `${SECRET}-rain` : `${SECRET}-sun` }, t: i }],
      changes: [],
    }))),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
    commitEvery: 2,
  });
}

/** Every file under a directory, with what it holds. */
function everyFile(dir: string): { file: string; bytes: Buffer }[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? everyFile(p) : [{ file: p, bytes: fs.readFileSync(p) }];
  });
}

test("nothing the store holds can be read from its files: the log, [data] and the restore points are sealed", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-closed-"));
  try {
    const d = daemonAt(root, FIXTURE_KEY);
    assert.equal(d.start().outcome, "qualify");
    d.run();
    d.close();

    const files = everyFile(path.join(root, "store"));
    assert.ok(files.some((f) => f.file.includes("event-log")) && files.some((f) => f.file.endsWith("data.sqlite")) && files.some((f) => f.file.endsWith("rights.sealed")));
    // And the backup, outside the store: its parts show nothing either.
    const parts = everyFile(path.join(root, "backup"));
    assert.ok(parts.some((f) => f.file.includes("-log-")) && parts.some((f) => f.file.includes("-point-")));
    for (const f of parts) {
      for (const word of [SECRET, "weather", "expectation", "cycle-seal", "fieldState"]) {
        assert.equal(f.bytes.includes(word), false, `${path.relative(root, f.file)} shows "${word}"`);
      }
    }
    for (const f of files) {
      for (const word of [SECRET, "weather", "expectation", "cycle-seal", "fieldState"]) {
        assert.equal(f.bytes.includes(word), false, `${path.relative(root, f.file)} shows "${word}"`);
      }
    }
    // What stays in the clear is the place of each record, not what it holds.
    const line = fs.readFileSync(files.find((f) => f.file.endsWith(".jsonl"))!.file, "utf8").split("\n")[0]!;
    assert.deepEqual(Object.keys(JSON.parse(line)), ["seq", "enc"]);

    // With the key, it is all there, and the chain verifies.
    const cipher = fixtureCipher(root);
    const layout = layoutFor(root);
    assert.equal(verifyJsonlSink(layout.eventLog, cipher).ok, true);
    assert.ok(JSON.stringify(readLogRecords(layout.eventLog, cipher)).includes(SECRET));
    const data = createSqliteDataStore(path.join(layout.memory, "data.sqlite"), cipher);
    assert.deepEqual((data.get("seed")!.payload as { note: string }).note, SECRET);
    data.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("without the key the store is closed to every reader of its files", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-closed-"));
  try {
    const d = daemonAt(root, FIXTURE_KEY);
    d.start();
    d.run();
    d.close();
    const layout = layoutFor(root);
    assert.throws(() => readLogRecords(layout.eventLog), StoreClosedError);
    assert.throws(() => verifyJsonlSink(layout.eventLog), /its log is encrypted, and no key was given/);
    const data = createSqliteDataStore(path.join(layout.memory, "data.sqlite"));
    assert.throws(() => data.get("seed"), StoreClosedError);
    assert.throws(() => data.entries(), StoreClosedError);
    data.close();

    // The audit tool is a reader like any other: closed without the key. And the
    // host's key reads nothing through it: the store's files are read from outside
    // the loop by the guardian alone, with its own copy (keeper-run.test.ts).
    const out = { s: "", write(x: string) { this.s += x; } };
    const err = { s: "", write(x: string) { this.s += x; } };
    assert.equal(cli(["verify", root], out, err), 2);
    assert.match(err.s, /the store is closed: its log is encrypted, and no key was given \(--guardian-keys <file>, for its guardian, while the loop is not running\)/);
    const keyFile = path.join(root, "host.key");
    fs.writeFileSync(keyFile, Buffer.from(FIXTURE_KEY()).toString("hex") + "\n");
    const no = { s: "", write(x: string) { this.s += x; } };
    assert.equal(cli(["verify", root, "--key", keyFile], out, no), 1);
    assert.match(no.s, /there is no --key/);
    assert.equal(out.s, "", "nothing of the store was read");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a host that declares a substrate and no key does not get a store in the clear", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-closed-"));
  try {
    assert.throws(() => daemonAt(root, undefined).start(), RequisitionError);
    assert.equal(fs.existsSync(path.join(root, "store", "event-log")), false, "nothing was written");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("another key is not this store's key: the host that comes back with it is refused", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-closed-"));
  try {
    const d = daemonAt(root, FIXTURE_KEY);
    d.start();
    d.run();
    d.close();
    assert.throws(() => daemonAt(root, () => Buffer.alloc(32, 1)).start(), /the key given is not this store's key/);
    assert.throws(() => daemonAt(root, () => Buffer.alloc(16, 1)).start(), /16 bytes; it is 32/);
    // The same key again: the store opens, and goes on.
    const again = daemonAt(root, FIXTURE_KEY, 2);
    assert.equal(again.start().outcome, "qualify");
    again.run();
    again.close();
    assert.equal(verifyJsonlSink(layoutFor(root).eventLog, fixtureCipher(root)).ok, true, "one chain, across the restart");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the reference key file is made readable by its owner alone, and refused once others can read it", { skip: process.platform === "win32" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-key-"));
  try {
    const file = path.join(dir, "keys", "store.key");
    const key = fileKey(file);
    const first = key();
    assert.equal(first.length, 32);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.deepEqual(key(), first, "the same key each time it is asked");
    fs.chmodSync(file, 0o644);
    assert.throws(() => key(), HostKeyError);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
