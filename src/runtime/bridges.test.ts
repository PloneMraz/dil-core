/** Thought's bridges in a running agent (protocol v0.4.1 §6.6): each start names them in the log by their digest, and the same ones stand at T3 and in the mind. */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import type { HostDeclaration } from "../host/declaration.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { recollecting } from "../loop/recollection.js";
import { atT3, type Bridges } from "../mind/bridges.js";
import { fixtureBridge } from "../mind/fixture-bridge.js";
import { loadBridge, ModelFileError } from "../mind/load.js";
import { createMind } from "../mind/mind.js";
import { readNamedModels } from "../conformance/named-models.js";
import { dirBackupPlace, newBoxKey } from "./backup.js";
import { fixtureGuardian } from "./fixture-guardian.js";
import { openBackup, wholeOf } from "./recovery.js";
import { newIdentity } from "./rights.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { modelDigest } from "../store/held-model.js";
import { inspectEventLog } from "../store/inspector.js";
import type { GapRecord, LogRecord, ManifestRecord } from "../store/resist-event.js";
import { bridgesDefect } from "./bridges-declared.js";
import { createDaemon } from "./daemon.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import { layoutFor } from "../store/substrate.js";
import { scriptedSource } from "./host-source.js";
import { readLogRecords } from "../store/event-sink.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-bridges-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const file = (content: string): string => {
  const f = path.join(dir, `bridge-${n++}.js`);
  fs.writeFileSync(f, content);
  return f;
};
const PARTS = (at: string): string => `export default () => (raw) => ({ pieces: String(raw).split(${at}).map((is, i) => ({ is, at: i + 1 })) });`;

const keys = { ...newIdentity(), ...newBoxKey() };
const SAID = ["mẹ gọi anh", "chị gọi tôi", "anh gọi mẹ", "tôi gọi chị", "mẹ gọi tôi", "anh gọi chị"];
/** One life over the store at `root`: hears these, each followed by the name that was called. */
function life(root: string, said: readonly string[], t3: Bridges, mind: Bridges = t3, wrap = <T>(x: T): T => x): LogRecord[] {
  const backup = `${root}-backup`;
  fs.mkdirSync(backup, { recursive: true });
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ui", canReturn: true }, { id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(backup) },
    trace: { externallyReadable: true }, emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }], resilience: { wipesStateOnMismatch: false },
    guardian: fixtureGuardian("the keeper", keys),
  };
  const d = createDaemon({
    host,
    source: scriptedSource(said.map((s, i) => ({ signals: [{ source_id: "ui", raw_payload: { entity: "ui", value: s }, t: 2 * i }, { source_id: "ch", raw_payload: { entity: "came", value: s.split(" ")[2] }, t: 2 * i + 1 }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(atT3(t3)), t4: createT4(), t5: createT5({ predict: wrap(createMind(undefined, mind).rule) }), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({}, 0), initialEmission: { action: "boot" },
  });
  try {
    assert.equal(d.start().outcome, "qualify");
    d.run();
  } finally {
    d.close();
  }
  return readLogOf(root);
}
const readLogOf = (root: string): LogRecord[] => [...readLogRecords(layoutFor(root).eventLog, fixtureCipher(root))];
const atOne = (ui: Bridges[string]) => createT3(atT3({ ui })).bridges!;
const starts = (log: readonly LogRecord[]) => log.filter((r): r is ManifestRecord | GapRecord => r.kind === "manifest" || r.kind === "gap");

test("each start names the bridges by the digest of their files, and from then on the loop starts with no other", async () => {
  const root = path.join(dir, "named");
  const [one, other] = [await loadBridge({ code: file(PARTS('" "')) }), await loadBridge({ code: file(PARTS("/ +/")) })];
  life(root, SAID, { ui: one });
  // The same file loaded again, from another place, is the same bridge.
  const log = life(root, SAID, { ui: await loadBridge({ code: file(PARTS('" "')) }) });
  const [first, second] = starts(log).map((r) => r.bridges!);
  assert.throws(() => life(root, SAID, { ui: other }), /the log names the bridge at "ui" by [0-9a-f]{64}, and another stands there/);
  assert.throws(() => life(root, SAID, {}), /the log names a bridge at "ui" \([0-9a-f]{64}\), and none stands there/);
  assert.deepEqual(readLogOf(root).slice(log.length).map((r) => r.kind), ["turned-away", "turned-away"], "no cycle ran, and each start turned away left its mark");
  assert.equal(first!.length, 1);
  assert.equal(first![0]!.channel, "ui");
  assert.equal(modelDigest(first![0]!.files!), first![0]!.digest, "whoever holds the log can compute it again");
  assert.deepEqual(second, first);
  assert.equal(readNamedModels(log).defect, undefined);
  // Whoever reads the log finds it where a loop ran with another all the same.
  const changed = log.map((r) => (r === starts(log)[1] ? { ...r, bridges: [{ channel: "ui", digest: modelDigest([{ name: "code", digest: "0".repeat(64), bytes: 1 }]), files: [{ name: "code", digest: "0".repeat(64), bytes: 1 }] }] } : r)) as LogRecord[];
  assert.match(readNamedModels(changed).defect!, /the log names the bridge at "ui" by .* another stands there/);
  const false_ = log.map((r) => (r === starts(log)[0] ? { ...r, bridges: [{ ...first![0]!, digest: "0".repeat(64) }] } : r)) as LogRecord[];
  assert.match(readNamedModels(false_).defect!, /does not stand for the files it names/);
  assert.match(inspectEventLog({ all: () => log }), new RegExp(`bridge at ui, sha256 ${first![0]!.digest!.slice(0, 12)}`));
  // The store holds what was brought, as it came.
  assert.ok(log.some((r) => JSON.stringify(r).includes('"value":"mẹ gọi anh"')));
});

test("a channel the log showed with no bridge may be given one, once, and the agent is told", async () => {
  const root = path.join(dir, "later");
  const ui = await loadBridge({ code: file(PARTS('" "')) });
  life(root, SAID, {});
  const log = life(root, SAID, { ui });
  assert.deepEqual(starts(log).map((r) => r.bridges?.length), [undefined, 1]);
  assert.ok(log.some((r) => JSON.stringify(r).includes('"entity":"bridge:placed"')));
  assert.throws(() => life(root, SAID, {}), /none stands there/);
});

test("the backup holds the files of a bridge, as a model's", async () => {
  const root = path.join(dir, "kept");
  const code = PARTS('" "');
  const log = life(root, SAID, { ui: await loadBridge({ code: file(code) }) });
  const [{ digest }] = starts(log)[0]!.bridges as unknown as [{ digest: string }];
  const opened = openBackup(dirBackupPlace(`${root}-backup`), [{ name: "the keeper", boxPrivateKey: keys.boxPrivateKey }]);
  assert.deepEqual(opened.missingModels, []);
  assert.equal(Buffer.from(wholeOf(opened.models.get(digest)![0]!)).toString("utf8"), code);
});

test("an agent with a bridge learns by the pieces of what was said, and goes on from its store after a stop", async () => {
  const root = path.join(dir, "learns");
  const ui = await loadBridge({ code: file(PARTS('" "')) });
  life(root, SAID.slice(0, 3), { ui });
  const log = life(root, [...SAID.slice(3), "Lan gọi Minh"], { ui });
  const last = log.filter((r) => r.kind === "activity" && r.activityKind === "expectation" && r.entity === "came").at(-1) as { delta: number; unforeseen?: true };
  assert.equal(last.unforeseen, undefined, "the name never met was foreseen");
  assert.equal(last.delta, 0);
});

test("the loop does not start where nothing fixes a bridge, or where T3 and the mind have not the same", async () => {
  const held = await loadBridge({ code: file(PARTS('" "')) }), again = await loadBridge({ code: file(PARTS('" "')) });
  let i = 0;
  const refused = (t3: Bridges, mind: Bridges, why: RegExp): void => {
    const root = path.join(dir, `refused-${i++}`);
    assert.throws(() => life(root, SAID, t3, mind), why);
    assert.deepEqual([...readLogRecords(layoutFor(root).eventLog, fixtureCipher(root))], [], "and nothing was written");
  };
  refused({ ui: fixtureBridge }, { ui: fixtureBridge }, /nothing fixes the bridge at "ui"/);
  refused({ ui: held }, {}, /the bridge at "ui" is not the same at T3 and in the mind/);
  refused({}, { ui: held }, /not the same at T3 and in the mind/);
  refused({ ui: held }, { ui: again }, /not the same at T3 and in the mind/);
  refused({ ui: held }, { ch: held }, /not the same at T3 and in the mind/);
});

test("a rule laid over the mind's still says which bridges the mind reads by", async () => {
  const ui = await loadBridge({ code: file(PARTS('" "')) });
  const log = life(path.join(dir, "laid-over"), SAID, { ui }, { ui }, ((rule: Parameters<typeof recollecting>[0]) => recollecting(rule)) as never);
  assert.equal(starts(log)[0]!.bridges!.length, 1);
});

test("a model is tried only where it reads by the bridges that stand", async () => {
  const ui = await loadBridge({ code: file(PARTS('" "')) });
  assert.equal(bridgesDefect(atOne(ui), atOne(ui), true), null);
  const d = createDaemon({
    host: { boundary: { present: true }, channels: [{ id: "ui", canReturn: true }], store: { persistsAcrossCycles: true }, trace: { externallyReadable: true }, emitter: { canEmitFirstAction: true }, outward: [{ id: "out", kind: "region", to: "the region" }], resilience: { wipesStateOnMismatch: false } },
    source: scriptedSource([]), data: createDataStore(), events: createEventLog(),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(atT3({ ui })), t4: createT4(), t5: createT5({ predict: createMind(undefined, { ui }).rule }), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({}, 0), initialEmission: { action: "boot" },
  });
  assert.equal(d.start().outcome, "qualify");
  assert.throws(() => d.tryModel(createMind().rule), /the model is not tried: the bridge at "ui" is not the same/);
  d.stop();
});

test("with no bridge the log names none", () => {
  assert.equal("bridges" in starts(life(path.join(dir, "none"), SAID, {}))[0]!, false);
});

test("what makes no function is no bridge", async () => {
  await assert.rejects(loadBridge({ code: file("export default () => ({ concludes: () => null });") }), ModelFileError);
});
