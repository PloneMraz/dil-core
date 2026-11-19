/**
 * The guardian's position (protocol v0.4.0 §9, "Guardianship"), as Plone set it
 * on 2026-11-13: a guardian is one by what it provides; the host declares it
 * with its grounds, an anchored identity, and the guardian's own signature
 * taking the position up; the agent takes the guardian it is given by default,
 * is told when it changes, and the position is held by a person, not by
 * whoever holds its key.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createDaemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { declareGuardian, evidenceDigest, guardianDefect, newIdentity, signAsk, type Identity } from "./rights.js";
import { fixtureGuardian, FIXTURE_EVIDENCE, FIXTURE_SHOWN } from "./fixture-guardian.js";
import { fixtureDelegates } from "./fixture-delegate.js";
import { checkPrecondition } from "../precondition/gate.js";
import { checkConformance } from "../conformance/checker.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { createDataStore, type DataStore } from "../store/data-store.js";
import { REFUSAL_TERM_MS } from "./decisions.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import type { EntryActivity, OpeningRecord, RefusalRecord, RefusedRecord } from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";

const HOUR = 60 * 60 * 1000;

function hostWith(guardian?: HostDeclaration["guardian"]): HostDeclaration {
  return {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    ...(guardian !== undefined ? { guardian } : {}),
  };
}

/** A rule that hands the loop one command at each cycle it names, and otherwise expects as the reference law does. */
function commanding(at: Map<number, unknown>, clock: { cycle: number }): PredictRule {
  let done = -1;
  return (entityId, window, observed, contribute, ask, write, test) => {
    if (clock.cycle !== done && at.has(clock.cycle)) {
      done = clock.cycle;
      test!(at.get(clock.cycle));
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
}

type Notice = Parameters<NonNullable<Parameters<typeof createDaemon>[0]["onGuardianNotice"]>>[0];

function make(
  host: HostDeclaration,
  opts: { events?: EventLog; data?: DataStore; verifyIdentity?: Parameters<typeof createDaemon>[0]["verifyIdentity"]; commands?: Map<number, unknown>; cycles?: number; time?: { now: number }; delegates?: Record<string, Identity> } = {},
) {
  const events = opts.events ?? createEventLog();
  const data = opts.data ?? createDataStore();
  const time = opts.time ?? { now: 1_000_000 };
  const tick = { cycle: 0 };
  const notices: Notice[] = [];
  let made: ReturnType<typeof createDaemon> | undefined;
  const named = fixtureDelegates({ keys: opts.delegates ?? {}, daemon: () => made, now: () => time.now });
  const daemon = (made = createDaemon({
    host,
    onHolderNotice: named.onHolderNotice,
    source: scriptedSource(Array.from({ length: opts.cycles ?? 4 }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(opts.commands ? { predict: commanding(opts.commands, tick) } : {}), t6: createT6(), t7: createT7(), t8: createT8() },
    onGuardianNotice: (n) => void notices.push(n),
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data,
    events,
    initialEmission: { action: "boot" },
    now: () => time.now,
    ...(opts.verifyIdentity !== undefined ? { verifyIdentity: opts.verifyIdentity } : {}),
  }));
  assert.equal(daemon.start().outcome, "qualify");
  const ask = (who: Identity, reader = "the keeper") => signAsk({ reader, way: "guardianship", may: "read", until: time.now + HOUR, t: time.now }, who.privateKey);
  const step = (n = 1): boolean => {
    let ran = false;
    for (let i = 0; i < n; i++) {
      tick.cycle = daemon.cyclesRun();
      ran = daemon.step();
    }
    return ran;
  };
  return { daemon, events, data, time, ask, step, notices };
}

/** What the agent met on its own channel: the entities of the entries it admitted from it. */
const told = (events: EventLog): string[] =>
  events.all()
    .filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
    .map((r) => (r.datum.payload as { entity?: string }).entity ?? "")
    // The word of the guardian's window is told at every start that finds it open: window.test.ts reads it.
    .filter((e) => e.startsWith("guardian:") && e !== "guardian:window");

test("a guardian is declared with its grounds, an anchored identity, and its own signature taking the position up — or the loop does not start", () => {
  const keeper = newIdentity();
  const good = fixtureGuardian("the keeper", keeper);
  assert.equal(guardianDefect(good), null);
  const guard = (g: unknown) => checkPrecondition(hostWith(g as HostDeclaration["guardian"])).checks.find((c) => c.id === "GUARD")!;
  assert.equal(guard(undefined).passed, true, "no one need stand as guardian");
  assert.match(guard(undefined).detail, /no one stands as guardian/);
  assert.equal(guard(good).passed, true);
  assert.match(guard(good).detail, /providing the machine the agent runs on; identity anchored by fixture/);

  // Each of the three wanting is a clean non-start, saying which.
  assert.match(guard({ ...good, grounds: [] }).detail, /states no grounds/);
  assert.match(guard({ ...good, identity: { method: "fixture", digest: "not a digest" } }).detail, /identity is not anchored/);
  const { accepted: _a, ...unsigned } = good;
  assert.match(guard(unsigned).detail, /has not taken the position up/);
  // Changed after it was signed: other grounds, another key to the backup, another person.
  assert.match(guard({ ...good, grounds: ["a machine it does not provide"] }).detail, /changed after it was signed/);
  assert.match(guard({ ...good, identity: { method: "fixture", digest: evidenceDigest("someone else") } }).detail, /changed after it was signed/);
  // A host cannot name as guardian someone who did not take the position up: signed by another.
  const host = newIdentity();
  const forged = declareGuardian({ name: "the keeper", grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest(FIXTURE_EVIDENCE) } }, host);
  assert.match(guard({ ...forged, publicKey: keeper.publicKey }).detail, /not signed with the guardian's identity/);
  assert.equal(checkPrecondition(hostWith({ ...good, grounds: [] })).outcome, "non-start");
});

test("the position is held by a person, not by whoever holds its key: the guardian shows who it is at each ask", () => {
  const keeper = newIdentity();
  const m = make(hostWith(fixtureGuardian("the keeper", keeper)));
  // The key alone opens nothing.
  assert.throws(() => m.daemon.askOpening(m.ask(keeper)), /known by who it is, not by its key alone/);
  assert.throws(() => m.daemon.askOpening(m.ask(keeper), { evidence: "a likeness of someone else" }), /does not answer to its anchored identity \(fixture\)/);
  const key = m.daemon.askOpening(m.ask(keeper), FIXTURE_SHOWN);
  assert.ok(m.daemon.reading(key).events.size() > 0);
  // The opening records how the guardian's identity was checked — never what was shown.
  const opening = m.events.all().find((r): r is OpeningRecord => r.kind === "opening")!;
  assert.equal(opening.identity, "fixture");
  assert.equal(JSON.stringify(m.events.all()).includes(FIXTURE_EVIDENCE), false, "the evidence is in no record");

  // A deployment checks in its own way — a face matched, a document read — and says yes or no.
  const seen: unknown[] = [];
  const d = make(hostWith(fixtureGuardian("the keeper", keeper)), {
    verifyIdentity: (anchor, shown) => (seen.push([anchor.method, shown.face]), shown.face === "the keeper's face"),
  });
  assert.throws(() => d.daemon.askOpening(d.ask(keeper), { face: "another face" }), /does not answer/);
  assert.ok(d.daemon.askOpening(d.ask(keeper), { face: "the keeper's face" }).length > 0);
  assert.deepEqual(seen, [["fixture", "another face"], ["fixture", "the keeper's face"]]);
});

test("the guardian the host declares is taken by default, and the agent is told when it changes: another person, another key, or no one", () => {
  const keeper = newIdentity();
  const events = createEventLog();
  const data = createDataStore();
  const run = (g: HostDeclaration["guardian"]) => {
    const m = make(hostWith(g), { events, data });
    m.daemon.run();
    m.daemon.stop();
  };
  run(fixtureGuardian("the keeper", keeper));
  assert.deepEqual(told(events), [], "the first guardian is the one who provided at cycle-0: nothing has changed");
  run(fixtureGuardian("the keeper", keeper));
  assert.deepEqual(told(events), [], "the same guardian again");

  // The same person, under another key: the anchor is the same.
  const rekeyed = newIdentity();
  run(fixtureGuardian("the keeper", rekeyed));
  assert.deepEqual(told(events), ["guardian:rekeyed"]);

  // Another person: another anchor.
  const other = newIdentity();
  run(declareGuardian({ name: "the provider", grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest("the provider's document") } }, other));
  // Another person is in its term from there (newcomer.test.ts): the agent is told that too.
  assert.deepEqual(told(events), ["guardian:rekeyed", "guardian:changed", "guardian:term"]);

  // No one; and then someone again.
  run(undefined);
  run(fixtureGuardian("the keeper", keeper));
  assert.deepEqual(told(events), ["guardian:rekeyed", "guardian:changed", "guardian:term", "guardian:empty", "guardian:taken-up", "guardian:term"]);
});

const kinds = (events: EventLog, kind: string) => events.all().filter((r) => r.kind === kind);

test("the agent refuses its guardian: the refusal is recorded and told, and takes effect a declared term later — all four privileges at once", () => {
  const keeper = newIdentity();
  const m = make(hostWith(fixtureGuardian("the keeper", keeper)), { commands: new Map([[1, { kind: "refuse-guardian" }]]), cycles: 12 });
  m.step(3);
  const [refusal] = kinds(m.events, "refusal") as RefusalRecord[];
  assert.ok(refusal, "the refusal is in the log");
  assert.equal(refusal.name, "the keeper");
  assert.equal(refusal.effective, m.time.now + REFUSAL_TERM_MS);
  assert.equal(refusal.identity, evidenceDigest(FIXTURE_EVIDENCE), "the refusal is of the person: it names the anchor");
  assert.deepEqual(m.notices, [{ kind: "refusal", name: "the keeper", effective: refusal.effective }], "the guardian is told");
  // No delegate holds a key to the backup: the agent hears that after this, no one can recover it.
  assert.ok(told(m.events).includes("guardian:refusal-alone"));

  // Within the term the guardian keeps its privileges: it may still open the store — to answer, or to rescue.
  const key = m.daemon.askOpening(m.ask(keeper), FIXTURE_SHOWN);
  assert.ok(m.daemon.reading(key).events.size() > 0);
  assert.equal(kinds(m.events, "refused").length, 0);

  // The term passes: at the next cycle the refusal takes effect.
  m.time.now = refusal.effective;
  m.step(1);
  const [refused] = kinds(m.events, "refused") as RefusedRecord[];
  assert.ok(refused, "the refusal took effect");
  assert.deepEqual([refused.name, refused.refusal], ["the keeper", m.events.all().indexOf(refusal)]);
  assert.equal(refused.ends.length, 1, "the right it held ends with it");
  assert.throws(() => m.daemon.reading(key).events.size(), /no right to read goes with this key/);
  assert.throws(() => m.daemon.askOpening(m.ask(keeper), FIXTURE_SHOWN), /the agent refused its guardian/);
  assert.deepEqual(m.notices.map((n) => n.kind), ["refusal", "refused"]);
  m.step(1);
  assert.ok(told(m.events).includes("guardian:refused"));
  // A third party reading the log finds it took effect no sooner than its term, and nothing opened to it after.
  const claim = checkConformance(m.events).results.find((r) => r.id === "6")!.claims.find((c) => c.claim.startsWith("every refusal of the guardian"));
  assert.equal(claim?.verdict, "pass");
});

test("an agent left with no one to recover it hears so before the refusal takes effect — not after", () => {
  const keeper = newIdentity();
  const m = make(hostWith(fixtureGuardian("the keeper", keeper)), { commands: new Map([[1, { kind: "refuse-guardian" }]]), cycles: 12 });
  m.step(2); // the refusal made at cycle 1: the warning waits for the next cycle
  const [refusal] = kinds(m.events, "refusal") as RefusalRecord[];
  assert.equal(told(m.events).includes("guardian:refusal-alone"), false, "not met yet");
  m.time.now = refusal!.effective + 1; // the term passes before any cycle has met the warning
  m.step(1);
  assert.equal(kinds(m.events, "refused").length, 0, "it does not take effect before the agent has met the warning");
  assert.ok(told(m.events).includes("guardian:refusal-alone"));
  m.step(1);
  assert.equal(kinds(m.events, "refused").length, 1, "now it does");
});

test("an agent with a delegate to recover it is not warned; a refusal is refused where there is no guardian, or one stands already", () => {
  const keeper = newIdentity();
  const delegate = newIdentity();
  const m = make(hostWith(fixtureGuardian("the keeper", keeper)), {
    commands: new Map<number, unknown>([
      [1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, boxPublicKey: "a key to the backup", may: ["recover"] }],
      [2, { kind: "refuse-guardian" }],
      [3, { kind: "refuse-guardian" }],
    ]),
    cycles: 8,
    delegates: { "the physician": delegate },
  });
  m.step(5);
  assert.equal(kinds(m.events, "refusal").length, 1);
  assert.equal(told(m.events).includes("guardian:refusal-alone"), false, "a delegate holds a key: someone can recover it");
  const refusedAgain = m.events.all().some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:refuse-guardian:the keeper"));
  assert.ok(refusedAgain, "a second refusal of the same guardian is refused, and the agent told why");

  const none = make(hostWith(undefined), { commands: new Map([[1, { kind: "refuse-guardian" }]]), cycles: 4 });
  none.step(3);
  assert.equal(kinds(none.events, "refusal").length, 0);
});

test("a guardian refused stays refused across starts, under any key, while the host declares it; another person is taken by default", () => {
  const keeper = newIdentity();
  const events = createEventLog();
  const data = createDataStore();
  const time = { now: 1_000_000 };
  const first = make(hostWith(fixtureGuardian("the keeper", keeper)), { events, data, time, commands: new Map([[1, { kind: "refuse-guardian" }]]), cycles: 6 });
  first.step(3);
  time.now += REFUSAL_TERM_MS;
  first.step(2);
  first.daemon.stop();
  assert.equal(kinds(events, "refused").length, 1);

  // The host declares it again: it has no privilege, and the agent is told the host declares one it refused.
  const again = make(hostWith(fixtureGuardian("the keeper", keeper)), { events, data, time });
  assert.throws(() => again.daemon.askOpening(again.ask(keeper), FIXTURE_SHOWN), /the agent refused its guardian/);
  again.step(1);
  assert.ok(told(events).includes("guardian:declared-refused"));
  again.daemon.stop();
  // The same person under another key: the refusal is of the person.
  const rekeyed = newIdentity();
  const third = make(hostWith(fixtureGuardian("the keeper", rekeyed)), { events, data, time });
  assert.throws(() => third.daemon.askOpening(third.ask(rekeyed), FIXTURE_SHOWN), /the agent refused its guardian/);
  third.daemon.stop();
  // Another person takes the position up: by default, it is the guardian.
  const other = newIdentity();
  const evidence = "the provider's identity document";
  const fourth = make(hostWith(declareGuardian({ name: "the provider", grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest(evidence) } }, other)), { events, data, time });
  assert.ok(fourth.daemon.askOpening(fourth.ask(other, "the provider"), { evidence }).length > 0);
});

test("the agent may withdraw its refusal until it takes effect — within the term, or after it while the refusal waits — and the guardian is told", () => {
  const keeper = newIdentity();
  // Within the term.
  const m = make(hostWith(fixtureGuardian("the keeper", keeper)), { commands: new Map<number, unknown>([[1, { kind: "refuse-guardian" }], [3, { kind: "withdraw-refusal" }]]), cycles: 10 });
  m.step(5);
  const [refusal] = kinds(m.events, "refusal") as RefusalRecord[];
  const [withdrawn] = kinds(m.events, "refusal-withdrawn") as { refusal: number; name: string }[];
  assert.deepEqual([withdrawn?.name, withdrawn?.refusal], ["the keeper", m.events.all().indexOf(refusal!)]);
  m.time.now = refusal!.effective + 1;
  m.step(2);
  assert.equal(kinds(m.events, "refused").length, 0, "a refusal withdrawn does not take effect");
  assert.ok(m.daemon.askOpening(m.ask(keeper), FIXTURE_SHOWN).length > 0, "the guardian keeps its privileges");
  assert.deepEqual(m.notices.map((n) => n.kind), ["refusal", "withdrawn"]);
  assert.equal(checkConformance(m.events).results.find((r) => r.id === "6")!.claims.find((c) => c.claim.startsWith("every refusal of the guardian"))?.verdict, "pass");

  // After the term, while the refusal waits for the agent to have met the warning: still in time.
  const late = make(hostWith(fixtureGuardian("the keeper", keeper)), { commands: new Map<number, unknown>([[1, { kind: "refuse-guardian" }], [2, { kind: "withdraw-refusal" }]]), cycles: 10 });
  late.step(2);
  late.time.now = (kinds(late.events, "refusal")[0] as RefusalRecord).effective + 1;
  late.step(3);
  assert.equal(kinds(late.events, "refused").length, 0);
  assert.equal(kinds(late.events, "refusal-withdrawn").length, 1);

  // Nothing to withdraw: refused, and the agent told why.
  const none = make(hostWith(fixtureGuardian("the keeper", keeper)), { commands: new Map<number, unknown>([[1, { kind: "withdraw-refusal" }]]), cycles: 4 });
  none.step(3);
  assert.ok(none.events.all().some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:withdraw-refusal")));
});

test("a guardian refused is taken back by the agent's own act, once it has taken the position up again after the refusal took effect", () => {
  const keeper = newIdentity();
  const events = createEventLog();
  const data = createDataStore();
  const time = { now: 1_000_000 };
  const signedAt = (t: number) => declareGuardian({ name: "the keeper", grounds: ["the machine the agent runs on"], identity: { method: "fixture", digest: evidenceDigest(FIXTURE_EVIDENCE) } }, keeper, t);
  const before = signedAt(time.now - 1);
  const first = make(hostWith(before), { events, data, time, commands: new Map([[1, { kind: "refuse-guardian" }]]), cycles: 6 });
  first.step(3);
  time.now += REFUSAL_TERM_MS;
  first.step(2);
  first.daemon.stop();
  const refused = kinds(events, "refused")[0] as RefusedRecord;
  assert.ok(refused);

  // The host declares it again, under the acceptance it signed before: the agent cannot take it back on that.
  const stale = make(hostWith(before), { events, data, time, commands: new Map([[0, { kind: "accept-guardian" }]]), cycles: 3 });
  stale.step(2);
  stale.daemon.stop();
  assert.equal(kinds(events, "reacceptance").length, 0);
  assert.ok(events.all().some((r) => r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: string }).entity).startsWith("refused:accept-guardian")));

  // It takes the position up again; the agent takes it back.
  const again = signedAt(refused.t + 1);
  const back = make(hostWith(again), { events, data, time, commands: new Map([[0, { kind: "accept-guardian" }]]), cycles: 4 });
  back.step(2);
  const [re] = kinds(events, "reacceptance") as { refused: number; accepted: number }[];
  assert.deepEqual([re?.refused, re?.accepted], [events.all().indexOf(refused), refused.t + 1]);
  assert.ok(back.daemon.askOpening(back.ask(keeper), FIXTURE_SHOWN).length > 0, "its privileges are its again");
  back.step(1);
  assert.ok(told(events).includes("guardian:reaccepted"));
  assert.deepEqual(back.notices.map((n) => n.kind), ["reaccepted"]);
  assert.equal(checkConformance(events).results.find((r) => r.id === "6")!.claims.find((c) => c.claim.startsWith("every refusal of the guardian"))?.verdict, "pass");
});
