/**
 * The model the mind thinks with, fixed in the log (protocol v0.4.1 §9,
 * "Replacing the model"; Plone, 2026-12-22): loaded from its files, named by
 * their digest in the first record, held to it at every start, and kept in the
 * backup with the rest.
 */

import { after, test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createHash } from "node:crypto";

import { createDaemon, type Daemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { fixtureGuardian } from "./fixture-guardian.js";
import { newIdentity } from "./rights.js";
import { dirBackupPlace, newBoxKey, partIsOf, type Part } from "./backup.js";
import { openBackup, signOrder, wholeOf, type RecoveryOrder } from "./recovery.js";
import { BACKUP_MODEL_PIECE } from "./decisions.js";
import { createMind } from "../mind/mind.js";
import { loadModel, loadRule } from "../mind/load.js";
import type { Context, Model } from "../mind/model.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import type { PredictRule } from "../loop/layers/t5.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { createEventLog } from "../store/event-log.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { recordLaw, type GapRecord, type LogRecord, type ManifestRecord, type ModelDeclared } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import { readNamedModels } from "../conformance/named-models.js";
import { checkConformance } from "../conformance/checker.js";
import { run as keeper } from "../keeper-run.js";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "dil-model-"));
after(() => fs.rmSync(base, { recursive: true, force: true }));
let n = 0;
const dir = (): string => {
  const d = path.join(base, String(n++));
  fs.mkdirSync(d);
  return d;
};
const file = (name: string, content: string | Uint8Array, at = dir()): string => {
  const f = path.join(at, name);
  fs.writeFileSync(f, content);
  return f;
};
const sha = (b: string | Uint8Array): string => createHash("sha256").update(b).digest("hex");

/** A model in one file: it proposes what its name says. */
const code = (name: string): string => `export default (files) => ({ name: ${JSON.stringify(name)}, concludes: () => null, propose: () => ({ action: files.weights ? files.weights[0] : ${JSON.stringify(name)} }) });\n`;
const guardian = { ...newIdentity(), ...newBoxKey() };

function hostAt(root: string, backup = path.join(root, "backup")): HostDeclaration {
  return {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(backup) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    guardian: fixtureGuardian("the keeper", guardian),
  };
}

function daemonAt(root: string, model: Model | PredictRule | null, cycles = 4, recovery?: Parameters<typeof createDaemon>[0]["recovery"]): Daemon {
  const predict = model === null ? undefined : typeof model === "function" ? model : createMind(model).rule;
  return createDaemon({
    host: hostAt(root),
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(predict !== undefined ? { predict } : {}), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
    commitEvery: 2,
    ...(recovery !== undefined ? { recovery } : {}),
  });
}
/** One life: up, some cycles, down; the restore point made at its end. */
function life(root: string, model: Model | PredictRule | null, cycles?: number): string {
  const d = daemonAt(root, model, cycles);
  try {
    assert.equal(d.start().outcome, "qualify");
    d.run();
    return d.commit()!;
  } finally {
    d.close();
  }
}
/** A start that must not run: why it did not. */
function refused(root: string, model: Model | null, recovery?: Parameters<typeof daemonAt>[3]): string {
  const d = daemonAt(root, model, 2, recovery);
  try {
    d.start();
  } catch (err) {
    assert.equal(d.isRunning(), false);
    return (err as Error).message;
  } finally {
    d.close();
  }
  return assert.fail("the loop ran");
}
const logOf = (root: string): LogRecord[] => [...readLogRecords(layoutFor(root).eventLog, fixtureCipher(root))];
const modelsOf = (r: LogRecord | undefined): readonly ModelDeclared[] | undefined => (r as ManifestRecord | GapRecord | undefined)?.models;
const starts = (r: LogRecord): r is ManifestRecord | GapRecord => r.kind === "manifest" || r.kind === "gap";

test("a model is held to the digest of its files: of what they hold and the names the host gives them, not of where they lie", async () => {
  const weights = new Uint8Array([7, 8, 9]);
  const one = createMind(await loadModel({ code: file("a.js", code("one")), files: { weights: file("w.bin", weights) } })).rule.thinksWith!;
  const moved = createMind(await loadModel({ code: file("b.js", code("one")), files: { weights: file("elsewhere.bin", weights) } })).rule.thinksWith!;
  assert.equal(one.name, "one");
  assert.equal(one.held!.digest, moved.held!.digest);
  assert.deepEqual(one.held!.files.map((f) => [f.name, f.digest]), [["code", sha(code("one"))], ["weights", sha(weights)]], "each file's own digest is plain sha256");
  const other = createMind(await loadModel({ code: file("a.js", code("one")), files: { weights: file("w.bin", new Uint8Array([7, 8, 8])) } })).rule.thinksWith!;
  assert.notEqual(other.held!.digest, one.held!.digest, "one byte of the weights");
});

test("what runs is the bytes that were digested: the file changed afterwards changes nothing, and the model cannot alter what is held", async () => {
  const w = file("w.bin", new Uint8Array([1]));
  const c = file("m.js", `let f; export default (files) => { f = files.weights; return { name: "m", concludes: () => null, propose: () => ({ action: f[0]++ }) }; };`);
  const model = await loadModel({ code: c, files: { weights: w } });
  fs.writeFileSync(w, new Uint8Array([9]));
  const said = (m: Model): unknown => m.propose!({} as Context)!.action;
  assert.deepEqual([said(model), said(model)], [1, 2], "as it was when it was loaded; its copy is its own");
  assert.deepEqual([...createMind(model).rule.thinksWith!.held!.files[1]!.content], [1]);
  assert.throws(() => Object.assign(model, { concludes: () => null }), TypeError, "no other function is put in its place");
  // Two agents in one process share nothing of it.
  const again = await loadModel({ code: c, files: { weights: w } });
  assert.equal(said(again), 9);
  assert.equal(said(model), 3);
});

test("a model is one module of its own, that makes a model", async () => {
  const at = dir();
  file("part.js", "export const x = 1;", at);
  await assert.rejects(loadModel({ code: file("m.js", `import { x } from "./part.js"; export default () => ({ concludes: () => x });`, at) }), /bundled into one first/);
  await assert.rejects(loadModel({ code: file("m.js", "export const model = 1;") }), /no default export/);
  await assert.rejects(loadModel({ code: file("m.js", "export default () => ({ name: 'x', propose: () => null });") }), /it has no "concludes"/);
  await assert.rejects(loadModel({ code: file("m.js", "export default () => ({ follows: () => null, weighs: () => null });") }), /"follows", "weighs" are asked no more/);
  await assert.rejects(loadModel({ code: file("m.js", "export default () => ({ concludes: () => null, repeats: () => [] });") }), /to expect and to learn are the mind's/);
  await assert.rejects(loadModel({ code: file("m.js", code("x")), files: { "../up": file("w", "") } }), /cannot name a file/);
  const rule = await loadRule({ code: file("r.js", "export default () => (_e, window, observed) => window.at(-1) ?? observed;") });
  assert.equal(typeof rule.thinksWith!.held!.digest, "string", "a rule for T5 is held the same way");
});

test("the first record names the model; the same files start again, another does not run, and the agent is told of the attempt", async () => {
  const root = dir();
  const files = { code: file("m.js", code("one")), files: { weights: file("w.bin", new Uint8Array([5])) } };
  life(root, await loadModel(files));
  const named = modelsOf(logOf(root)[0])![0]!;
  assert.deepEqual([named.place, named.name, named.files!.map((f) => [f.name, f.bytes])], ["thought", "one", [["code", code("one").length], ["weights", 1]]]);

  const cyclesBefore = logOf(root).filter((r) => r.kind === "activity" && r.activityKind === "cycle-seal").length;
  // Another that gives itself the same name; and none at all.
  const other = await loadModel({ code: files.code, files: { weights: file("w.bin", new Uint8Array([6])) } });
  assert.match(refused(root, other), /the log names the model "one" \([0-9a-f]{64}\), and another stands in its place/);
  assert.match(refused(root, null), /and none stands in its place/);
  const log = logOf(root);
  assert.deepEqual(log.slice(-2).map((r) => [r.kind, (r as { what?: string }).what]), [["turned-away", "model"], ["turned-away", "model"]], "each leaves its mark");
  assert.equal(log.filter((r) => r.kind === "activity" && r.activityKind === "cycle-seal").length, cyclesBefore, "and no cycle ran");

  life(root, await loadModel(files));
  const end = logOf(root);
  assert.equal(modelsOf(end.filter(starts).at(-1))![0]!.digest, named.digest);
  assert.ok(end.some((r) => r.kind === "activity" && JSON.stringify(r).includes("door:turned-away:model")), "the next start that runs tells the agent");
  assert.deepEqual(readNamedModels(end), { asked: true });
});

test("on a store, a model that nothing fixes does not run, and nothing is written", () => {
  const root = dir();
  assert.match(refused(root, { name: "a model written in place", concludes: () => null }), /"a model written in place", which nothing fixes: load it from its files/);
  assert.equal(logOf(root).length, 0);
});

test("a place shown empty is filled once: the agent is told, and a recovery to before it empties it for no other", async () => {
  const root = dir();
  const before = life(root, null);
  assert.deepEqual(modelsOf(logOf(root)[0]), [], "the first record says that nothing stands there");
  const first = await loadModel({ code: file("m.js", code("first")) });
  life(root, first);
  assert.ok(logOf(root).some((r) => r.kind === "activity" && JSON.stringify(r).includes("model:placed")));
  assert.deepEqual(readNamedModels(logOf(root)), { asked: true });

  const opened = openBackup(dirBackupPlace(path.join(root, "backup")), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]);
  const order: RecoveryOrder = { agent: opened.agent, restorePoint: before, into: "place", reason: "r", rests: [1], urgent: true, t: Date.now() };
  const recovery = { order: { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] }, point: opened.points.get(before)! };
  const second = await loadModel({ code: file("m.js", code("second")) });
  assert.match(refused(root, second, recovery), /another stands in its place, "second"/, "a recovery chooses no model");
  assert.match(refused(root, null, recovery), /none stands in its place/);
  const d = daemonAt(root, first, 2, recovery);
  d.start();
  d.close();
  assert.equal(logOf(root).filter((r) => r.kind === "recovery").length, 1);
  assert.match(refused(root, second), /another stands in its place/, "nor at a start after it");
});

test("the backup holds the model, in pieces, for each set of holders; the holder's tool writes it out, and the agent recovers with it into another host", async () => {
  const root = dir();
  const weights = Buffer.alloc(BACKUP_MODEL_PIECE + 5, 3);
  weights[BACKUP_MODEL_PIECE + 1] = 4;
  const model = await loadModel({ code: file("m.js", code("one")), files: { weights: file("w.bin", weights) } });
  const point = life(root, model);
  const backup = path.join(root, "backup");
  const parts = fs.readdirSync(backup).filter((x) => x.includes("-model-"));
  assert.equal(parts.length, 3, "the code, and the weights in two");
  const identity = (logOf(root)[0] as ManifestRecord).identity!;
  for (const p of parts) assert.ok(partIsOf(JSON.parse(fs.readFileSync(path.join(backup, p), "utf8")) as Part, identity), "signed by the agent");
  life(root, model);
  assert.equal(fs.readdirSync(backup).filter((x) => x.includes("-model-")).length, 3, "and not written again at each start");

  const digest = modelsOf(logOf(root)[0])![0]!.digest!;
  const opened = openBackup(dirBackupPlace(backup), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]);
  assert.deepEqual(opened.missingModels, []);
  assert.ok(Buffer.from(wholeOf(opened.models.get(digest)![1]!)).equals(weights));

  // On the holder's own machine.
  const theirs = dir();
  const keys = file("keys.json", JSON.stringify(guardian), theirs);
  let said = "";
  const sink = { write: (s: string) => void (said += s) };
  assert.equal(keeper(["open-backup", backup, "--holder", `the keeper=${keys}`, "--out", path.join(theirs, "opened")], sink, sink), 0, said);
  const out = (JSON.parse(said) as { models: { digest: string; dir: string; files: string[] }[] }).models;
  assert.deepEqual(out.map((m) => [m.digest, m.files]), [[digest, ["code", "weights"]]]);
  const brought = await loadModel({ code: path.join(out[0]!.dir, "code"), files: { weights: path.join(out[0]!.dir, "weights") } });

  // Into another host: another model is refused before the log is taken in, so the new store is still empty for the right one.
  const there = dir();
  const order: RecoveryOrder = { agent: opened.agent, restorePoint: point, into: "host", reason: "the machine was lost", rests: [1], urgent: true, t: Date.now() };
  const recovery = { order: { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] }, point: opened.points.get(point)!, log: opened.log };
  assert.match(refused(there, await loadModel({ code: file("m.js", code("one")) }), recovery), /another stands in its place/);
  assert.equal(logOf(there).length, 0);
  const d = daemonAt(there, brought, 2, recovery);
  assert.equal(d.start().outcome, "qualify");
  d.run();
  d.close();
  assert.deepEqual(readNamedModels(logOf(there)), { asked: true });

  // A piece missing, by a stop half way: said, and not passed off as the model.
  fs.rmSync(path.join(backup, parts.at(-1)!));
  const short = openBackup(dirBackupPlace(backup), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]);
  assert.deepEqual([[...short.models.keys()], short.missingModels], [[], [digest]]);
});

test("the checker finds, in any log, a start that names no model, one no digest fixes, and another in its place", async () => {
  const root = dir();
  const model = await loadModel({ code: file("m.js", code("one")) });
  life(root, model);
  life(root, model);
  const log = logOf(root);
  const named = modelsOf(log[0])![0]!;
  const atGap = (models: readonly ModelDeclared[] | undefined): LogRecord[] => log.map((r) => {
    if (r.kind !== "gap") return r;
    const { models: _m, ...rest } = r;
    return { ...rest, ...(models !== undefined ? { models } : {}) } as LogRecord;
  });
  assert.deepEqual(readNamedModels(log), { asked: true });
  assert.match(readNamedModels(atGap(undefined)).defect!, /does not say what the mind thinks with/);
  assert.match(readNamedModels(atGap([])).defect!, /nothing stands there/);
  assert.match(readNamedModels(atGap([{ place: "thought", name: "one" }])).defect!, /named by no digest/);
  assert.match(readNamedModels(atGap([{ ...named, digest: "0".repeat(64) }])).defect!, /does not stand for the files/);
  const other = modelsOf(await (async () => { const r = dir(); life(r, await loadModel({ code: file("m.js", code("two")) })); return logOf(r)[0]; })())![0]!;
  assert.match(readNamedModels(atGap([other])).defect!, /"two" .* stands where the log named "one" .* no replacement is recorded/);

  // And the criterion says it.
  const whole = createEventLog();
  for (const r of atGap([other])) whole.append(r);
  const store = checkConformance(whole).results.find((r) => r.id === "6")!;
  assert.equal(store.verdict, "fail");
  assert.match(store.detail, /no replacement is recorded/);

  // Under v0.4.0 it is not asked; a log continued from there names its model at the first start under v0.4.1.
  const manifest = log[0] as ManifestRecord;
  const { models: _m, ...old } = manifest;
  const before = [{ ...old, protocol: "0.4.0", schemaVersion: 6 } as LogRecord];
  assert.deepEqual(readNamedModels(before), { asked: false });
  const gap = log.find((r): r is GapRecord => r.kind === "gap")!;
  const law = recordLaw("0.4.0", manifest.protocol, manifest.schemaVersion, manifest.decisions, 9);
  assert.deepEqual(readNamedModels([...before, gap, law]), { asked: true });
  assert.match(readNamedModels([...before, atGap(undefined).find((r) => r.kind === "gap")!, law]).defect!, /does not say/);
});
