/**
 * Replacing the model the agent thinks with (protocol v0.4.1 §9, "Replacing the
 * model"; Plone, 2026-12-22): reported broken with evidence, agreed to by the
 * agent and its guardian both, tried beside the one in place, agreed to again,
 * and made at a start after the term. The models here are small ones made for the
 * test: the one in place does what a signal from the region tells it to, which is
 * how the test speaks for the agent.
 */

import { after, test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon, type DaemonDeps, type HolderNotice } from "./daemon.js";
import { fixtureGuardian, FIXTURE_SHOWN } from "./fixture-guardian.js";
import { declareGuardian, evidenceDigest, newIdentity } from "./rights.js";
import { signModelAct, type ModelStep } from "./replacing.js";
import { MODEL_REPLACE_TERM_MS, MODEL_TRIAL_MS } from "./decisions.js";
import { dirBackupPlace, newBoxKey } from "./backup.js";
import { openBackup, signOrder, type RecoveryOrder } from "./recovery.js";
import { createMind } from "../mind/mind.js";
import { holdFiles, loadModel } from "../mind/load.js";
import { createGlobMod } from "../loop/glob-mod.js";
import type { HostCycleInput } from "../loop/cycle.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { inspectEventLog } from "../store/inspector.js";
import { createEventLog } from "../store/event-log.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { evidenceDefect } from "../store/model-line.js";
import type { GapRecord, LogRecord, ModelTriedRecord } from "../store/resist-event.js";
import { readNamedModels } from "../conformance/named-models.js";
import { checkConformance } from "../conformance/checker.js";
import { run as keeper, loadRecovery } from "../keeper-run.js";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "dil-replace-"));
after(() => fs.rmSync(base, { recursive: true, force: true }));
let n = 0;
const dir = (): string => {
  const d = path.join(base, String(n++));
  fs.mkdirSync(d);
  return d;
};
const file = (name: string, content: string, at = dir()): string => {
  const f = path.join(at, name);
  fs.writeFileSync(f, content);
  return f;
};

/** The one in place: it does what it is told, naming what it was told by. */
const OBEYS = (name: string): string => `export default () => ({
  name: ${JSON.stringify(name)},
  concludes: (q) => { const g = q.learned.find((x) => x.then.of === q.of && x.when.length === 0 && "value" in x.then); return g ? { value: g.then.value, from: [g.id] } : null; },
  propose: (c) => { const v = c.value?.value; return v?.do ? { action: { builtFrom: [c.unit], ...v.do } } : null; },
});`;
/** The one tried: it commands and reads at every arrival, and spoils what it is shown, and fails when it is told "fail". */
const EAGER = `export default () => ({
  name: "eager",
  concludes: (q) => (q.learned.length = 0, null),
  propose: (c) => { c.memory?.find({ domain: "region" }, "looking"); c.history?.recent("looking", 1); c.windowUnits.length = 0; if (c.value?.value === "fail") throw new Error("it broke"); return { action: "act on the region" }; },
});`;

const DAY = 24 * 60 * 60 * 1000;
const guardian = { ...newIdentity(), ...newBoxKey() };
const codeOne = file("one.js", OBEYS("one"));
const codeTwo = file("two.js", EAGER);
const ONE = holdFiles({ code: codeOne }).digest;
const TWO = holdFiles({ code: codeTwo }).digest;

/** An agent on a store, over as many lives as the test asks, on one clock. */
class Life {
  readonly root = dir();
  t = 1_000_000;
  readonly notices: HolderNotice[] = [];
  readonly delivered: unknown[] = [];
  private queue: HostCycleInput[] = [];
  d!: Daemon;
  agent = "";
  async up(code = codeOne, more: Partial<DaemonDeps> = {}, who = fixtureGuardian("the keeper", guardian)): Promise<Daemon> {
    this.d = createDaemon({
      host: {
        boundary: { present: true },
        channels: [{ id: "ch", canReturn: true }],
        store: { persistsAcrossCycles: true, root: this.root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(this.root, "backup")) },
        trace: { externallyReadable: true },
        emitter: { canEmitFirstAction: true },
        outward: [{ id: "out", kind: "region", to: "the region" }],
        resilience: { wipesStateOnMismatch: false },
        guardian: who,
      },
      source: { next: () => this.queue.shift() ?? null, deliver: (r, tests) => void this.delivered.push(r, ...(tests ?? [])) },
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: createMind(await loadModel({ code })).rule }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 1000,
      now: () => this.t,
      onHolderNotice: (x) => void this.notices.push(x),
      ...more,
    });
    this.d.start();
    return this.d;
  }
  /** Something returns, `after` ms later, and the loop runs until it is quiet. */
  meet(value: unknown = "sun", after = 1000): void {
    this.t += after;
    this.queue.push({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value }, t: this.t }], changes: [] });
    this.d.run(20);
  }
  /** The agent does this, on the word of the region. */
  does(action: Record<string, unknown>): void {
    this.meet({ do: action });
  }
  log(): LogRecord[] {
    return [...readLogRecords(layoutFor(this.root).eventLog, fixtureCipher(this.root))];
  }
  at(kind: LogRecord["kind"]): number {
    return this.log().map((r) => r.kind).lastIndexOf(kind);
  }
  signs(step: ModelStep, more: { readonly agent?: string; readonly key?: string; readonly shown?: { evidence: string } } = {}): void {
    this.agent ||= openBackup(dirBackupPlace(path.join(this.root, "backup")), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]).agent;
    this.d.stepOnModel(signModelAct({ by: "the keeper", agent: more.agent ?? this.agent, step, t: this.t }, more.key ?? guardian.privateKey), more.shown ?? FIXTURE_SHOWN);
    this.d.run(20);
  }
  /** What the agent was told, by the keeper, of this. */
  told(entity: string): boolean {
    return this.log().some((r) => r.kind === "activity" && r.activityKind === "entry" && JSON.stringify(r.datum.payload).includes(entity));
  }
  async tries(code = codeTwo): Promise<void> {
    this.d.tryModel(createMind(await loadModel({ code })).rule);
  }
  /** To where both have agreed that the model is broken, and a replacement stands proposed. */
  async proposed(): Promise<number> {
    await this.up();
    this.meet();
    this.does({ kind: "report-model", records: [0], says: "it answers the same to everything" });
    const report = this.at("model-report");
    this.signs({ step: "answer", to: report, model: ONE, agree: true });
    this.signs({ step: "propose", report, name: "two", model: TWO, training: "written by hand; trained on nothing" });
    return this.at("model-proposal");
  }
  /** To where both have agreed to the replacement. */
  async agreed(): Promise<number> {
    const proposal = await this.proposed();
    await this.tries();
    this.meet();
    this.meet("rain", MODEL_TRIAL_MS);
    this.signs({ step: "answer", to: proposal, model: TWO, agree: true });
    this.does({ kind: "answer-model", to: proposal, model: TWO, agree: true });
    return proposal;
  }
  /** Why a start with this model does not run. */
  async refused(code: string, more: Partial<DaemonDeps> = {}, who?: Parameters<Life["up"]>[2]): Promise<string> {
    try {
      await this.up(code, more, who);
    } catch (err) {
      return (err as Error).message;
    } finally {
      this.d.close();
    }
    return assert.fail("the loop ran");
  }
}
const kinds = (log: readonly LogRecord[]): string[] => log.filter((r) => r.kind.startsWith("model-") && r.kind !== "model-tried").map((r) => r.kind);
/** What the agent's keeper refused it, of this action. */
const refusals = (life: Life, kind: string): string[] =>
  life.log().flatMap((r) => (r.kind === "activity" && r.activityKind === "entry" ? [JSON.stringify(r.datum.payload)] : [])).filter((x) => x.includes(`refused:${kind}`));

test("a model is replaced where both agree that it is broken, and to the one tried in its place: at a start after the term, and the agent is told", async () => {
  const life = new Life();
  const proposal = await life.agreed();
  // Until the term has passed, the new one does not start; the one in place does.
  life.d.close();
  assert.match(await life.refused(codeTwo), /both agreed to it, and the term after their agreement has not passed/);
  await life.up();
  life.meet("sun", MODEL_REPLACE_TERM_MS - DAY / 2);
  assert.equal(life.at("model-due"), -1, "not yet");
  life.meet("sun", DAY / 2);
  const due = life.at("model-due");
  assert.equal(life.log()[due + 1]!.kind, "commit", "and a commit is made at once");
  assert.ok(life.told("model:due"));
  // The new one is loaded at a start; the old may still run until then.
  life.d.close();
  await life.up(codeOne);
  life.d.close();
  await life.up(codeTwo);
  const cycles = life.d.cyclesRun();
  life.meet();
  assert.ok(life.d.cyclesRun() > cycles);
  life.d.close();

  const log = life.log();
  assert.deepEqual(kinds(log), ["model-report", "model-answer", "model-proposal", "model-trial", "model-answer", "model-answer", "model-due", "model-replaced"]);
  const replaced = log.find((r) => r.kind === "model-replaced")!;
  assert.ok(replaced.kind === "model-replaced");
  const report = log.findIndex((r) => r.kind === "model-report");
  const answers = log.flatMap((r, i) => (r.kind === "model-answer" ? [i] : []));
  assert.deepEqual([replaced.from, replaced.to.digest, replaced.report, replaced.proposal, replaced.due], [ONE, TWO, report, proposal, due]);
  assert.deepEqual(replaced.agreed, { broken: { agent: report, guardian: answers[0] }, replace: { agent: answers[2], guardian: answers[1] } });
  const first = log.findIndex((r, i) => i > log.indexOf(replaced) && r.kind === "activity" && r.activityKind === "cycle-seal");
  assert.ok(log.slice(log.indexOf(replaced), first).some((r) => JSON.stringify(r).includes("model:replaced")), "told in its first cycle");
  assert.deepEqual(readNamedModels(log), { asked: true });
  const whole = createEventLog();
  for (const r of log) whole.append(r);
  const store = checkConformance(whole).results.find((r) => r.id === "6")!;
  assert.notEqual(store.verdict, "fail", store.detail);
  const seen = inspectEventLog(whole);
  for (const kind of [...kinds(log), "model-tried"]) assert.ok(seen.includes(`[${kind}]`), kind);
  // And the old one is no longer the one the log names.
  assert.match(await life.refused(codeOne), /the log names the model "eager".*another stands in its place, "one".*no replacement by it was agreed to/);
  // The guardian was told of each step it did not take itself.
  assert.deepEqual(life.notices.flatMap((x) => (x.kind === "model" ? [x.record.kind] : [])), ["model-report", "model-answer", "model-due", "model-replaced"]);
});

test("a report names evidence that can be looked at again; what one side said is none", async () => {
  const life = new Life();
  await life.up();
  life.meet();
  for (const [action, why] of [
    [{ kind: "report-model" }, /it names no evidence/],
    [{ kind: "report-model", records: [999_999] }, /which the log did not hold before it/],
    [{ kind: "report-model", runs: [{ run: "node ask.js", gives: "" }] }, /says how it is run, and what it gives/],
    [{ kind: "report-model", records: [0], builtFrom: [] }, /does not name the data it was built from/],
    [{ kind: "report-model", records: [0], builtFrom: ["nowhere"] }, /which is no datum of the store/],
    [{ kind: "report-model", records: [0], model: TWO }, /and not the one reported/],
  ] as const) {
    life.does(action);
    assert.match(refusals(life, "report-model").at(-1)!, why);
  }
  assert.equal(life.at("model-report"), -1);
  life.does({ kind: "report-model", runs: [{ run: "node ask.js", gives: "no answer" }] });
  const at = life.at("model-report");
  assert.ok(at > 0);
  assert.match(evidenceDefect({ records: [at] }, at + 1, (s) => life.log()[s]?.kind)!, /what one side said is no evidence/);
  const r = life.log()[at]!;
  assert.ok(r.kind === "model-report" && r.by.agent!.builtFrom.length === 1 && life.log().some((x) => x.kind === "activity" && x.activityKind === "entry" && x.datumId === r.by.agent!.builtFrom[0]), "it names the datum it was told by");
  life.d.close();
});

test("the guardian's steps are its own: signed, of this agent, by the person; and none is taken for the other", async () => {
  const life = new Life();
  await life.up();
  life.meet();
  const report: ModelStep = { step: "report", model: ONE, evidence: { records: [0] } };
  assert.throws(() => life.signs(report, { key: newIdentity().privateKey }), /not signed with the guardian's key/);
  assert.throws(() => life.signs(report, { agent: "0".repeat(64) }), /of another agent/);
  assert.throws(() => life.signs(report, { shown: { evidence: "another's" } }), /known by who it is/);
  assert.throws(() => life.signs({ ...report, evidence: { records: [] } }), /it names no evidence/);
  life.signs(report);
  const at = life.at("model-report");
  assert.ok(life.told("model:report"));
  // It reported, and so agrees; the agent has said nothing, and silence is not agreement.
  assert.throws(() => life.signs({ step: "propose", report: at, name: "two", model: TWO, training: "none" }), /once both have agreed/);
  assert.throws(() => life.signs({ step: "answer", to: at, model: ONE, agree: true }), /has agreed to #\d+ already/);
  // The agent does not agree: the model stays, and the case is closed.
  life.does({ kind: "answer-model", to: at, model: ONE, agree: false });
  assert.throws(() => life.signs({ step: "propose", report: at, name: "two", model: TWO, training: "none" }), /no report stands/);
  life.d.close();
  assert.match(await life.refused(codeTwo), /no replacement by it was agreed to/);
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});

test("the one tried is given what the one in place is given; what it answers goes into the log, and nowhere else", async () => {
  const life = new Life();
  const proposal = await life.proposed();
  await assert.rejects(life.tries(codeOne), /is not the one proposed/);
  assert.throws(() => life.d.tryModel(() => ({ content: 0, ref_frame: { boundLayer: 5, ref: "x" }, t: 0 })), /held to nothing/);
  // Before it is tried, no one agrees to it.
  assert.throws(() => life.signs({ step: "answer", to: proposal, model: TWO, agree: true }), /is to be tried for/);
  const before = life.log().length;
  life.delivered.length = 0;
  await life.tries();
  for (let i = 0; i < 5; i++) life.meet("fog");
  life.meet("fail");
  life.d.close();
  const since = life.log().slice(before);
  const tried = since.filter((r): r is ModelTriedRecord => r.kind === "model-tried");
  const of = (x: string) => tried.flatMap((r) => r.answers as { of: string; expects?: unknown; writes?: { payload: unknown; builtFrom: string[] }[]; tests?: unknown[]; failed?: string }[]).filter((a) => a.of === "weather" && (x !== "fog again" || (a.writes ?? []).length > 0)).at(x === "fail" ? -1 : 0)!;
  assert.deepEqual(of("fog").expects, { unforeseen: true }, "nothing the agent has learned says");
  assert.deepEqual(of("fog").tests, ["act on the region"]);
  assert.ok(of("fog again").writes!.length > 0 && of("fog again").writes![0]!.builtFrom.length > 0, "the mind it is tried in learns, as the one in place does, and none of that is written");
  assert.equal(of("fail").failed, "it broke");
  assert.ok(tried.some((r) => (r.records ?? []).length > 0), "what it read is said of it");
  const rest = JSON.stringify(since.filter((r) => r.kind !== "model-tried"));
  assert.ok(!rest.includes("act on the region") && !rest.includes("looking"), "nothing of it is the mind's");
  const guesses = new Set(since.flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.written ?? []).map((w) => w.datumId) : []))).size;
  assert.equal(guesses, 1, "one guess is in the store, that of the mind in place");
  assert.ok(!JSON.stringify(life.delivered).includes("act on the region"));
  // What it was handed was its own: emptying the window took nothing from the one in place.
  assert.ok(since.some((r) => r.kind === "scar" && JSON.stringify(r.event.expected).includes("fog")), "the mind goes on expecting by what it learned");
});

test("the time tried and the term are of the loop running, with the mind running", async () => {
  const life = new Life();
  const proposal = await life.proposed();
  await life.tries();
  life.meet();
  life.d.close();
  life.t += 10 * DAY;
  await life.up();
  life.meet("sun", DAY);
  assert.throws(() => life.signs({ step: "answer", to: proposal, model: TWO, agree: true }), /has been for 1000$/, "it was not on trial while it was not loaded");
  await life.tries();
  life.meet();
  life.meet("sun", MODEL_TRIAL_MS);
  life.signs({ step: "answer", to: proposal, model: TWO, agree: true });
  life.does({ kind: "answer-model", to: proposal, model: TWO, agree: true });
  life.d.setPart("mind", false);
  life.meet("sun", 10 * DAY);
  assert.equal(life.at("model-due"), -1, "an agent whose mind is stopped cannot take its agreement back");
  life.d.setPart("mind", true);
  life.d.close();
  life.t += 10 * DAY;
  await life.up();
  life.meet();
  assert.equal(life.at("model-due"), -1, "nor one that does not run");
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  assert.ok(life.at("model-due") > 0);
  life.d.close();
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});

test("either takes its agreement back until the replacement is made, after the term too; and what was agreed on it falls", async () => {
  for (const who of ["agent", "guardian"] as const) {
    const life = new Life();
    const proposal = await life.agreed();
    life.meet("sun", MODEL_REPLACE_TERM_MS);
    assert.ok(life.at("model-due") > 0);
    if (who === "agent") life.does({ kind: "answer-model", to: proposal, model: TWO, agree: false });
    else life.signs({ step: "answer", to: proposal, model: TWO, agree: false });
    life.d.close();
    assert.match(await life.refused(codeTwo), /no replacement by it was agreed to/, who);
    // The report still stands: another replacement may be proposed on it.
    await life.up();
    life.signs({ step: "propose", report: life.at("model-report"), name: "two again", model: TWO, training: "written by hand" });
    // And with the agreement to the report, everything on it.
    life.does({ kind: "answer-model", to: life.at("model-report"), model: ONE, agree: false });
    await assert.rejects(life.tries(), /no replacement is proposed/);
    life.d.close();
    assert.deepEqual(readNamedModels(life.log()), { asked: true });
  }
});

test("an agreement is of the person who gave it, and one the agent has refused does not agree", async () => {
  const life = new Life();
  await life.agreed();
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  life.d.close();
  const other = { ...newIdentity(), ...newBoxKey() };
  const another = declareGuardian({ name: "another", boxPublicKey: other.boxPublicKey, grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest("another person") } }, other);
  assert.match(await life.refused(codeTwo, {}, another), /another stands as guardian than the one who agreed/);
  await life.up(codeOne, {}, another);
  life.meet();
  const act = signModelAct({ by: "another", agent: life.agent, step: { step: "answer", to: life.at("model-report"), model: ONE, agree: true }, t: life.t }, other.privateKey);
  assert.throws(() => life.d.stepOnModel(act, { evidence: "another person" }), /newly in the position/);
  life.d.close();
  // The first one back: what it had agreed to fell when another stood in its place.
  assert.match(await life.refused(codeTwo), /no replacement by it was agreed to/);
  assert.deepEqual(readNamedModels(life.log()), { asked: true });

  const second = new Life();
  await second.agreed();
  second.does({ kind: "refuse-guardian" });
  second.meet("sun", MODEL_REPLACE_TERM_MS / 2);
  assert.throws(() => second.signs({ step: "report", model: ONE, evidence: { records: [0] } }), /the refusal waits to take effect/);
  second.meet("sun", MODEL_REPLACE_TERM_MS);
  assert.equal(second.at("model-due"), -1);
  second.d.close();
  assert.match(await second.refused(codeTwo), /another stands in its place/);
  assert.deepEqual(readNamedModels(second.log()), { asked: true });
});

/** A recovery ordered by the keeper to the last restore point at or before `place`. */
function recoveryTo(life: Life, place: number, into: "place" | "host" = "place") {
  const opened = openBackup(dirBackupPlace(path.join(life.root, "backup")), [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }]);
  const points = [...opened.points].map(([hash, p]) => ({ hash, p, at: (JSON.parse(p.marker) as { eventCount: number }).eventCount })).filter((x) => x.at <= place).sort((a, b) => b.at - a.at);
  const { hash, p } = points[0]!;
  const order: RecoveryOrder = { agent: opened.agent, restorePoint: hash, into, reason: "r", rests: [1], urgent: true, t: life.t };
  return { opened, order, recovery: { order: { order, signatures: [signOrder(order, "the keeper", guardian.privateKey)] }, point: p } };
}

test("a recovery brings the model of its place: it undoes a replacement, and makes none", async () => {
  const life = new Life();
  await life.up();
  life.meet();
  life.d.commit();
  const early = life.log().length;
  life.d.close();
  await life.agreed();
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  life.d.close();
  await life.up(codeTwo);
  life.meet();
  life.d.commit();
  life.d.close();
  const { recovery } = recoveryTo(life, early);
  assert.match(await life.refused(codeTwo, { recovery }), /the log names the model "one".*another stands in its place, "eager"/);
  await life.up(codeOne, { recovery });
  life.meet();
  life.d.close();
  assert.match(await life.refused(codeTwo), /no replacement by it was agreed to/, "what was agreed after that place fell with it");
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
  // And back again, to a place after the replacement: the new one, by the log alone.
  const after = life.log().findIndex((r) => r.kind === "model-replaced");
  const { recovery: forward } = recoveryTo(life, life.log().findIndex((r, i) => i > after && r.kind === "recovery"));
  assert.match(await life.refused(codeOne, { recovery: forward }), /the log names the model "eager"/);
  await life.up(codeTwo, { recovery: forward });
  life.meet();
  life.d.close();
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});

test("no step is taken while a recovery is announced, but an agreement is still taken back", async () => {
  const life = new Life();
  const proposal = await life.agreed();
  life.d.commit();
  const { order } = recoveryTo(life, Infinity);
  const calm: RecoveryOrder = { ...order, urgent: undefined } as unknown as RecoveryOrder;
  const { urgent: _u, ...plain } = calm;
  life.d.announceRecovery({ order: plain, signatures: [signOrder(plain, "the keeper", guardian.privateKey)] });
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  assert.equal(life.at("model-due"), -1);
  await assert.rejects(life.tries(), /a recovery is announced/);
  life.does({ kind: "hold" });
  life.does({ kind: "answer-model", to: proposal, model: TWO, agree: false });
  assert.equal(life.log().filter((r) => r.kind === "model-answer").length, 4);
  life.d.close();
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});

test("the backup holds every model the log names, for a new set of holders too, and in another host", async () => {
  const life = new Life();
  await life.agreed();
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  life.d.close();
  await life.up(codeTwo);
  life.meet();
  // The agent asks that one key open it, as before, by another set of holders: a delegate is named and confirms.
  const box = newBoxKey();
  const place = dirBackupPlace(path.join(life.root, "backup"));
  const holder = [{ name: "the keeper", boxPrivateKey: guardian.boxPrivateKey }];
  const digests = (): string[] => [...openBackup(place, holder).models.keys()].sort();
  assert.deepEqual(digests(), [ONE, TWO].sort());
  life.d.close();
  // The same person under a new key to the backup: another set, and the old model's file is on no disk of the host's but its own copy.
  await life.up(codeTwo, {}, fixtureGuardian("the keeper", { ...guardian, boxPublicKey: box.boxPublicKey }));
  life.meet();
  const point = life.d.commit()!;
  life.d.close();
  const opened = openBackup(place, [{ name: "the keeper", boxPrivateKey: box.boxPrivateKey }]);
  assert.deepEqual([[...opened.models.keys()].sort(), opened.missingModels], [[ONE, TWO].sort(), []]);

  // Written out by its holder, and brought into another host.
  const theirs = dir();
  const keys = file("keys.json", JSON.stringify({ ...guardian, ...box }), theirs);
  let said = "";
  const sink = { write: (s: string) => void (said += s) };
  assert.equal(keeper(["open-backup", path.join(life.root, "backup"), "--holder", `the keeper=${keys}`, "--out", path.join(theirs, "opened")], sink, sink), 0, said);
  assert.equal(keeper(["order", path.join(theirs, "order.json"), "--agent", opened.agent, "--point", point, "--into", "host", "--reason", "r", "--rests", "1", "--urgent", "--holder", `the keeper=${keys}`], sink, sink), 0, said);
  const there = new Life();
  there.t = life.t;
  const recovery = loadRecovery(path.join(theirs, "order.json"), path.join(theirs, "opened"));
  await there.up(codeTwo, { recovery });
  there.meet();
  assert.ok(!there.told("backup:model-missing"));
  there.d.close();
  assert.deepEqual([...openBackup(dirBackupPlace(path.join(there.root, "backup")), holder).models.keys()].sort(), [ONE, TWO].sort());
  assert.deepEqual(readNamedModels(there.log()), { asked: true });
});

test("the checker finds a replacement one of the two did not agree to, or not in time, or not tried, or on no evidence", async () => {
  const life = new Life();
  await life.agreed();
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  life.d.close();
  await life.up(codeTwo);
  life.meet();
  life.d.close();
  const log = life.log();
  const change = (kind: LogRecord["kind"], to: (r: never) => object, which = 0): string => {
    let k = 0;
    return readNamedModels(log.map((r) => (r.kind === kind && k++ === which ? ({ ...r, ...to(r as never) } as LogRecord) : r))).defect ?? "none";
  };
  assert.deepEqual(readNamedModels(log), { asked: true });
  assert.match(change("model-report", () => ({ evidence: { records: [] } })), /it names no evidence/);
  assert.match(change("model-report", () => ({ by: { agent: { cycle: 0, builtFrom: ["event:0"] } } })), /no emission of cycle 0/);
  assert.match(change("model-answer", (r: { by: { guardian: object } }) => ({ by: { guardian: { ...r.by.guardian, signed: 1 } } })), /not signed by the guardian/);
  assert.match(change("model-answer", (r: { by: { agent: object } }) => ({ by: { agent: { ...r.by.agent, builtFrom: [] } } }), 2), /names no data it was built from/);
  assert.match(change("model-answer", () => ({ agree: false }), 2), /not on trial/);
  assert.match(change("model-trial", () => ({ files: [] })), /does not stand for the files/);
  assert.match(change("model-due", () => ({ t: 1_000_000 })), /it may be made after/);
  assert.match(change("model-replaced", () => ({ from: TWO })), /does not name the model it replaced/);
  assert.match(change("model-replaced", (r: { agreed: { broken: object } }) => ({ agreed: { ...r.agreed, broken: { agent: 1, guardian: 2 } } })), /places of the report/);
  assert.match(change("model-replaced", () => ({ agreed: undefined })), /malformed/);
  const without = (keep: (r: LogRecord, i: number) => boolean): string => readNamedModels(log.filter(keep)).defect ?? "none";
  const due = log.findIndex((r) => r.kind === "model-due");
  assert.match(without((r) => r.kind !== "model-replaced"), /"eager".*stands where the log named "one".*no replacement is recorded/);
  assert.match(without((_r, i) => i !== due + 1), /no commit was made since/);
  const tried = log.map((r) => (r.kind === "model-tried" ? { ...r, t: 1_000_000 } : r));
  assert.match(readNamedModels(tried).defect!, /is to be tried for/);
  // The start that made it is under another guardian than the one who agreed.
  const last = log.map((r) => r.kind).lastIndexOf("gap");
  assert.match(readNamedModels(log.map((r, i) => (i === last ? ({ ...(r as GapRecord), guardian: undefined } as LogRecord) : r))).defect!, /no longer stood as guardian/);
});

test("the guardian's tool: the digest of a model without running it, and each step signed as the daemon takes it", async () => {
  const life = new Life();
  await life.up();
  life.meet();
  const theirs = dir();
  const keys = file("keys.json", JSON.stringify(guardian), theirs);
  const runs = (...args: string[]): string => {
    let out = "";
    let err = "";
    const code = keeper(args, { write: (s) => void (out += s) }, { write: (s) => void (err += s) });
    if (code !== 0) throw new Error(err);
    return out;
  };
  const harm = file("harm.js", "throw new Error('it ran');");
  assert.match((JSON.parse(runs("model-digest", harm, "--file", `weights=${codeOne}`)) as { digest: string }).digest, /^[0-9a-f]{64}$/);
  assert.equal((JSON.parse(runs("model-digest", codeTwo)) as { digest: string }).digest, TWO);
  assert.throws(() => runs("model-report", keys, "--name", "the keeper", "--agent", "a", "--model", ONE), /it names no evidence/);

  life.does({ kind: "report-model", records: [0] });
  const notice = life.notices.find((x) => x.kind === "model")!;
  const at = file("notice.json", JSON.stringify(notice), theirs);
  // The tool signs with the time of its own clock.
  const take = (text: string): void => {
    const act = JSON.parse(text) as Parameters<Daemon["stepOnModel"]>[0];
    const was = life.t;
    life.t = act.t;
    life.d.stepOnModel(act, FIXTURE_SHOWN);
    life.t = Math.max(was, act.t);
    life.d.run(20);
  };
  take(runs("model-answer", keys, "--name", "the keeper", "--notice", at, "--agree"));
  assert.ok(notice.kind === "model");
  take(runs("model-propose", keys, "--name", "the keeper", "--agent", notice.agent!, "--report", String(notice.at), "--model-name", "two", "--model", TWO, "--training", "none"));
  assert.ok(life.at("model-proposal") > 0);
  life.d.close();
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});

test("how far a replacement has come is the log's to say: without what was kept beside the store, a start reads it from there", async () => {
  const life = new Life();
  const proposal = await life.agreed();
  life.meet("sun", MODEL_REPLACE_TERM_MS);
  life.d.close();
  const rights = path.join(life.root, "store", "rights.sealed");
  const cipher = fixtureCipher(life.root);
  const kept = JSON.parse(cipher.openObject("rights", fs.readFileSync(rights, "utf8"))) as Record<string, unknown>;
  assert.equal((kept.model as { proposal: { seq: number } }).proposal.seq, proposal);
  delete kept.model;
  fs.writeFileSync(rights, cipher.sealObject("rights", JSON.stringify(kept)));
  await life.up(codeTwo);
  life.meet();
  life.d.close();
  assert.ok(life.at("model-replaced") > 0);
  assert.deepEqual(readNamedModels(life.log()), { asked: true });
});
