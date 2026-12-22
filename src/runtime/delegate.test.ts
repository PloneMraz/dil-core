/**
 * A delegate confirms, and is authenticated (Plone, 2026-11-19). The position
 * is the agent's choice: the one named does not take it up of itself, as the
 * guardian does; it confirms the naming, signed over the terms the agent gave,
 * with who it is, anchored, and shows who it is against that anchor. Until it
 * confirms, the delegation holds no right. The guardian, who provides what the
 * agent runs on, is told when a delegation takes effect or ends, and may object
 * under its own signature — its word, set apart, which changes no right. Each
 * who holds a key to the backup hears of an order of recovery it did not sign.
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Daemon, type HolderNotice } from "./daemon.js";
import { newIdentity, signAsk, signDelegateAnswer, signObjection, type Identity } from "./rights.js";
import { dirBackupPlace, newBoxKey, type BoxKey } from "./backup.js";
import { fixtureGuardian, FIXTURE_SHOWN } from "./fixture-guardian.js";
import { answerNaming, DELEGATE_ANCHOR, DELEGATE_SHOWN, fixtureDelegates, type NamedNotice } from "./fixture-delegate.js";
import { orderDigest, signOrder, openBackup, signWithdrawal, type RecoveryOrder, type SignedOrder } from "./recovery.js";
import { ASK_FRESH_MS } from "./decisions.js";
import { DELEGATE_WAIT_MS } from "../loop/decisions.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import { createEventLog } from "../store/event-log.js";
import type { DelegateAnswerRecord, EntryActivity, EventRecord, LogRecord, ObjectionRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

type Keys = Identity & BoxKey;
const HOUR = 60 * 60 * 1000;
const keeper: Keys = { ...newIdentity(), ...newBoxKey() };
const physician: Keys = { ...newIdentity(), ...newBoxKey() };
const friend: Keys = { ...newIdentity(), ...newBoxKey() };
const naming = (who: string, keys: Keys, may: readonly string[] = ["read", "recover"]) => ({
  kind: "delegate", name: who, publicKey: keys.publicKey, boxPublicKey: keys.boxPublicKey, may,
});

function world(name: string, answer: "confirm" | "wait" = "wait") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dil-${name}-`));
  const time = { now: 2_000_000 };
  const tick = { cycle: 0 };
  const commands = new Map<number, unknown>();
  const rule: PredictRule = (() => {
    let done = -1;
    return (entityId, window, observed, contribute, ask, write, test) => {
      if (tick.cycle !== done && commands.has(tick.cycle)) {
        done = tick.cycle;
        test!(commands.get(tick.cycle));
      }
      return persistence(entityId, window, observed, contribute, ask, write);
    };
  })();
  const host: HostDeclaration = {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: dirBackupPlace(path.join(root, "backup")) },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    guardian: fixtureGuardian("the keeper", keeper),
  };
  let fed = 0;
  const notices: HolderNotice[] = [];
  const named = new Map<string, NamedNotice>();
  const start = (): Daemon => {
    let made: Daemon | undefined;
    const fx = fixtureDelegates({ keys: { "the physician": physician, "the friend": friend }, daemon: () => made, now: () => time.now, answer });
    const d = (made = createDaemon({
      host,
      onHolderNotice: (n) => {
        notices.push(n);
        if (n.kind === "named") named.set(n.to, n);
        fx.onHolderNotice(n);
      },
      source: { next: () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: fed++ % 2 ? "rain" : "sun" }, t: fed }], changes: [] }), deliver: () => {} },
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(rule) }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      commitEvery: 1000,
      now: () => time.now,
    }));
    assert.equal(d.start().outcome, "qualify");
    return d;
  };
  const step = (d: Daemon, n: number, every = 10): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = d.cyclesRun();
      time.now += every;
      d.step();
    }
  };
  /** The agent says it at its next cycle, and two more cycles run. */
  const say = (d: Daemon, action: unknown): void => {
    commands.set(d.cyclesRun(), action);
    step(d, 3);
  };
  const log = (): LogRecord[] => readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
  /** What the agent met on its own channel, by entity. */
  const met = (entity: string): { value: Record<string, unknown> }[] =>
    log().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
      .map((r) => r.datum.payload as { entity?: string; value?: Record<string, unknown> })
      .filter((p) => p.entity === entity)
      .map((p) => ({ value: p.value ?? {} }));
  const report = (records: readonly LogRecord[] = log()) => {
    const l = createEventLog();
    for (const r of records) l.append(r);
    return checkConformance(l);
  };
  const fails = (records?: readonly LogRecord[]) => report(records).results.filter((r) => r.verdict === "fail" && r.id !== "7").map((r) => `${r.id}: ${r.detail}`);
  const ask = (who: Identity, reader: string) => signAsk({ reader, way: "delegation", may: "read", until: time.now + HOUR, t: time.now }, who.privateKey);
  return { root, time, start, step, say, log, met, report, fails, ask, notices, named, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test("the agent names; the delegation holds when the one named confirms it, authenticated, and not before", () => {
  const w = world("delegate-confirm");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    const n = w.named.get("the physician")!;
    assert.deepEqual(w.notices.map((x) => `${x.to}:${x.kind}`), ["the physician:named"], "the keeper carries the naming to the one named");
    assert.deepEqual(w.met("carried:delegate:the physician")[0]!.value, { naming: n.naming, awaits: "its confirmation", carried: true });
    assert.equal(w.log().some((r) => r.kind === "delegate-answer"), false);
    // Named, and not confirmed: no right.
    assert.throws(() => d.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN), /not confirmed/);
    assert.deepEqual(w.met("guardian:window").at(-1)!.value.holders, [], "it holds no key yet");

    // What does not stand is turned away: another's key, terms wider than given, another naming,
    // no anchor, someone else's evidence, an answer of another time.
    const t = w.time.now;
    assert.throws(() => d.answerDelegation(answerNaming(n, newIdentity().privateKey, "confirm", t), DELEGATE_SHOWN), /not signed with the key the agent named/);
    assert.throws(() => d.answerDelegation(answerNaming({ ...n, terms: { ...n.terms, may: [...n.terms.may, "alter"] } }, physician.privateKey, "confirm", t), DELEGATE_SHOWN), /nothing wider/);
    assert.throws(() => d.answerDelegation(answerNaming({ ...n, naming: n.naming + 1 }, physician.privateKey, "confirm", t), DELEGATE_SHOWN), /no naming of "the physician"/);
    assert.throws(() => d.answerDelegation(signDelegateAnswer({ name: n.to, naming: n.naming, answer: "confirm", terms: n.terms, t }, physician.privateKey), DELEGATE_SHOWN), /carries who confirms, anchored/);
    assert.throws(() => d.answerDelegation(answerNaming(n, physician.privateKey, "confirm", t)), /does not answer to the identity/);
    assert.throws(() => d.answerDelegation(answerNaming(n, physician.privateKey, "confirm", t), { evidence: "someone else's document" }), /does not answer to the identity/);
    assert.throws(() => d.answerDelegation(answerNaming(n, physician.privateKey, "confirm", t - ASK_FRESH_MS - 1), DELEGATE_SHOWN), /not of now/);
    assert.equal(w.log().some((r) => r.kind === "delegate-answer"), false, "none of them took effect");

    d.answerDelegation(answerNaming(n, physician.privateKey, "confirm", t), DELEGATE_SHOWN);
    const answer = w.log().find((r): r is DelegateAnswerRecord => r.kind === "delegate-answer")!;
    assert.deepEqual([answer.answer, answer.naming, answer.identity, answer.checked], ["confirm", n.naming, DELEGATE_ANCHOR, "fixture"], "who it is, anchored; never the evidence");
    assert.deepEqual(w.notices.map((x) => `${x.to}:${x.kind}`), ["the physician:named", "the keeper:delegate-confirmed"], "the guardian is told");
    const key = d.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN);
    assert.equal(d.reading(key).reader, "the physician");

    w.step(d, 2);
    const confirmed = w.met("delegation:the physician")[0]!.value;
    assert.equal(confirmed.answer, "confirmed");
    assert.deepEqual(confirmed.outside, { by: "the physician", checked: "its signature; its identity shown" }, "its word, set apart, with what of it was checked");
    assert.equal(w.met("door:turned-away:delegate-answer")[0]!.value.times, 7, "what was turned away left its mark");
    d.close();
    assert.deepEqual(w.fails(), []);
  } finally {
    w.done();
  }
});

test("the one named may decline; silence past the wait is an absence, whose source is the one named", () => {
  const w = world("delegate-decline");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    const n = w.named.get("the physician")!;
    d.answerDelegation(answerNaming(n, physician.privateKey, "decline", w.time.now));
    w.step(d, 2);
    assert.equal(w.met("delegation:the physician")[0]!.value.answer, "declined");
    assert.throws(() => d.answerDelegation(answerNaming(n, physician.privateKey, "confirm", w.time.now), DELEGATE_SHOWN), /no naming/, "a naming declined is answered");

    w.say(d, naming("the friend", friend, ["read"]));
    w.step(d, 2, DELEGATE_WAIT_MS);
    d.close();
    const scars = w.log().filter((r): r is EventRecord => r.kind === "scar" && r.event.mismatch_kind === "absence");
    const silent = scars.filter((s) => String((s.event.expected as { of?: unknown } | null)?.of ?? "").startsWith("delegation:"));
    assert.deepEqual(silent.map((s) => [(s.event.expected as { of: string }).of, s.event.source_id]), [["delegation:the friend", "the friend"]], "the one who declined left no absence; the one silent did");
    assert.deepEqual(w.fails(), []);
  } finally {
    w.done();
  }
});

test("a delegate gives the position up as who it is; the agent takes one back, waiting or confirmed; each is told", () => {
  const w = world("delegate-resign", "confirm");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    const n = w.named.get("the physician")!;
    assert.throws(() => d.answerDelegation(answerNaming(n, physician.privateKey, "resign", w.time.now)), /as who it is/);
    d.answerDelegation(answerNaming(n, physician.privateKey, "resign", w.time.now), DELEGATE_SHOWN);
    assert.throws(() => d.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN), /named no delegate/);
    w.step(d, 2);
    assert.deepEqual(w.met("delegation:the physician").map((m) => m.value.answer), ["confirmed", "resigned"]);

    w.say(d, naming("the physician", physician));
    w.say(d, { kind: "withdraw", name: "the physician" });
    const kinds = w.notices.map((x) => `${x.to}:${x.kind}${"why" in x && x.why !== undefined ? `:${x.why}` : ""}`);
    assert.deepEqual(kinds, [
      "the physician:named", "the keeper:delegate-confirmed", "the keeper:delegate-ended:resigned",
      "the physician:named", "the keeper:delegate-confirmed", "the physician:withdrawn", "the keeper:delegate-ended:withdrawn",
    ]);
    d.close();
    assert.deepEqual(w.fails(), []);
  } finally {
    w.done();
  }
});

test("the guardian may object to a delegation, once, as who it is: its word is set apart, and no right changes", () => {
  const w = world("delegate-object", "confirm");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    const at = w.named.get("the physician")!.naming;
    const objection = (key: string, by = "the keeper") => signObjection({ by, delegate: "the physician", naming: at, word: "I do not know this physician", t: w.time.now }, key);
    assert.throws(() => d.objectToDelegation(objection(newIdentity().privateKey), FIXTURE_SHOWN), /not the guardian's/);
    assert.throws(() => d.objectToDelegation(objection(keeper.privateKey)), /known by who it is/);
    assert.throws(() => d.objectToDelegation(signObjection({ by: "the keeper", delegate: "the physician", naming: at + 1, t: w.time.now }, keeper.privateKey), FIXTURE_SHOWN), /no delegation/);
    d.objectToDelegation(objection(keeper.privateKey), FIXTURE_SHOWN);
    assert.throws(() => d.objectToDelegation(objection(keeper.privateKey), FIXTURE_SHOWN), /once for each/);
    w.step(d, 2);
    const said = w.met("delegation:objection:the physician")[0]!.value;
    assert.deepEqual(said.outside, { by: "the keeper", checked: "its signature; its identity shown", said: { word: "I do not know this physician" } });
    assert.equal(w.log().filter((r): r is ObjectionRecord => r.kind === "objection").length, 1);
    // The choice stays the agent's: the delegation holds.
    assert.equal(d.reading(d.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN)).reader, "the physician");
    d.close();
    assert.deepEqual(w.fails(), []);
  } finally {
    w.done();
  }
});

test("each who holds a key to the backup hears of an order it did not sign: announced, and withdrawn", () => {
  const w = world("delegate-orders", "confirm");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    const point = d.commit()!;
    w.step(d, 2);
    const agent = openBackup(dirBackupPlace(path.join(w.root, "backup")), [{ name: "the keeper", boxPrivateKey: keeper.boxPrivateKey }]).agent;
    const o: RecoveryOrder = { agent, restorePoint: point, into: "place", reason: "a check", rests: [1], t: w.time.now };
    const signed: SignedOrder = { order: o, signatures: [signOrder(o, "the keeper", keeper.privateKey)] };
    d.announceRecovery(signed);
    d.withdrawRecovery([signWithdrawal(orderDigest(o), "the keeper", keeper.privateKey)]);
    d.close();
    const orders = w.notices.filter((x) => x.kind.startsWith("recovery-")).map((x) => ({ to: x.to, kind: x.kind, by: (x as { by: readonly string[] }).by }));
    assert.deepEqual(orders, [
      { to: "the physician", kind: "recovery-announced", by: ["the keeper"] },
      { to: "the physician", kind: "recovery-withdrawn", by: ["the keeper"] },
    ], "the one who signed is not told of its own order; the other holder is");
  } finally {
    w.done();
  }
});

test("by the log alone: an opening by delegation with no confirmation, or an answer not signed with the key named, does not stand", () => {
  const w = world("delegate-checked", "confirm");
  try {
    const d = w.start();
    w.step(d, 2);
    w.say(d, naming("the physician", physician));
    d.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN);
    w.step(d, 1);
    d.close();
    const records = w.log();
    assert.deepEqual(w.fails(records), []);
    const without = records.filter((r) => r.kind !== "delegate-answer");
    assert.match(w.fails(without).join("\n"), /opened by delegation to the physician, whose delegation was not confirmed/);
    const forged = records.map((r) => (r.kind === "delegate-answer" ? { ...r, signature: answerNaming(w.named.get("the physician")!, friend.privateKey, "confirm", r.signed).signature } : r));
    assert.match(w.fails(forged).join("\n"), /not signed with the key named/);
  } finally {
    w.done();
  }
});

test("a naming waiting for its answer is still there after the host went down and came up", () => {
  const w = world("delegate-restart");
  try {
    const a = w.start();
    w.step(a, 2);
    w.say(a, naming("the physician", physician));
    a.close();
    const b = w.start();
    w.step(b, 1);
    b.answerDelegation(answerNaming(w.named.get("the physician")!, physician.privateKey, "confirm", w.time.now), DELEGATE_SHOWN);
    assert.equal(b.reading(b.askOpening(w.ask(physician, "the physician"), DELEGATE_SHOWN)).reader, "the physician");
    b.close();
    assert.deepEqual(w.fails(), []);
  } finally {
    w.done();
  }
});
