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
import { checkPrecondition } from "../precondition/gate.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { createDataStore, type DataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import type { EntryActivity, OpeningRecord } from "../store/resist-event.js";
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

function make(host: HostDeclaration, opts: { events?: EventLog; data?: DataStore; verifyIdentity?: Parameters<typeof createDaemon>[0]["verifyIdentity"] } = {}) {
  const events = opts.events ?? createEventLog();
  const data = opts.data ?? createDataStore();
  const time = { now: 1_000_000 };
  const daemon = createDaemon({
    host,
    source: scriptedSource(Array.from({ length: 4 }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i }], changes: [] }))),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data,
    events,
    initialEmission: { action: "boot" },
    now: () => time.now,
    ...(opts.verifyIdentity !== undefined ? { verifyIdentity: opts.verifyIdentity } : {}),
  });
  assert.equal(daemon.start().outcome, "qualify");
  const ask = (who: Identity, reader = "the keeper") => signAsk({ reader, way: "guardianship", may: "read", until: time.now + HOUR, t: time.now }, who.privateKey);
  return { daemon, events, data, time, ask };
}

/** What the agent met on its own channel: the entities of the entries it admitted from it. */
const told = (events: EventLog): string[] =>
  events.all()
    .filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
    .map((r) => (r.datum.payload as { entity?: string }).entity ?? "")
    .filter((e) => e.startsWith("guardian:"));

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
  assert.deepEqual(told(events), ["guardian:rekeyed", "guardian:changed"]);

  // No one; and then someone again.
  run(undefined);
  run(fixtureGuardian("the keeper", keeper));
  assert.deepEqual(told(events), ["guardian:rekeyed", "guardian:changed", "guardian:empty", "guardian:taken-up"]);
});
