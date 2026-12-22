/**
 * The store is closed; it is opened by consent (protocol v0.4.0 §9).
 *
 * "An outside reader reads through the agent, never from the disk, and never
 * holds the key that decrypts the store, with one exception: the guardian,
 * through the copy of the key kept for it" (only while the loop is not running).
 * "An opening is of the whole store …
 * It is for a term … To read, a reader needs both a right and a read key."
 */

import { fixtureBackup } from "./fixture-backup.js";
import { fixtureHeld } from "../mind/fixture-held.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type Opening } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { declareGuardian, evidenceDigest, newIdentity, signAsk, keyDigest, type Identity, type May } from "./rights.js";
import { ASK_FRESH_MS, OPENING_MAX_TERM_MS, REFUSAL_TERM_MS } from "./decisions.js";
import { layoutFor } from "../store/substrate.js";
import { readLogRecords } from "../store/event-sink.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { createDataStore, type DataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { StoreClosedError } from "../store/cipher.js";
import { rebuildData } from "../store/rebuild.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { checkConformance } from "../conformance/checker.js";
import type {
  CycleSealActivity, DelegateAnswerRecord, DelegationRecord, EmissionActivity, EntryActivity, OpeningRecord, RevisionActivity,
} from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import { fixtureGuardian, FIXTURE_SHOWN } from "./fixture-guardian.js";
import { answerNaming, DELEGATE_SHOWN, fixtureDelegates, type NamedNotice } from "./fixture-delegate.js";

const HOUR = 60 * 60 * 1000;

function hostWith(extra: Partial<HostDeclaration> = {}): HostDeclaration {
  return {
    boundary: { present: true },
    channels: [{ id: "ch", canReturn: true }],
    store: { persistsAcrossCycles: true },
    trace: { externallyReadable: true },
    emitter: { canEmitFirstAction: true },
    outward: [{ id: "out", kind: "region", to: "the region" }],
    resilience: { wipesStateOnMismatch: false },
    ...extra,
  };
}

/** A rule that hands the loop one command at the cycle it names, and otherwise expects as the reference law does. */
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

function make(opts: { host?: HostDeclaration; rule?: PredictRule; cycles?: number; events?: EventLog; data?: DataStore; delegates?: Record<string, Identity> } = {}) {
  const events = opts.events ?? createEventLog();
  const data = opts.data ?? createDataStore();
  const time = { now: 1_000_000 };
  const tick = { cycle: 0 };
  const opened: Opening[] = [];
  const cycles = opts.cycles ?? 6;
  const source = scriptedSource(Array.from({ length: cycles }, (_, i) => ({
    signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i }],
    changes: [],
  })));
  let daemon: ReturnType<typeof createDaemon> | undefined;
  const named = fixtureDelegates({ keys: opts.delegates ?? {}, daemon: () => daemon, now: () => time.now });
  daemon = createDaemon({
    host: opts.host ?? hostWith(),
    source,
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: fixtureHeld(opts.rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data,
    events,
    initialEmission: { action: "boot" },
    now: () => time.now,
    onOpening: (o) => void opened.push(o),
    onHolderNotice: named.onHolderNotice,
  });
  assert.equal(daemon.start().outcome, "qualify");
  const step = (n = 1): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = daemon!.cyclesRun();
      daemon!.step();
    }
  };
  const ask = (who: Identity, reader: string, way: "delegation" | "guardianship", may: May = "read", term = HOUR) =>
    signAsk({ reader, way, may, until: time.now + term, t: time.now }, who.privateKey);
  return { daemon: daemon!, events, data, time, tick, opened, step, ask, source, notices: named.notices };
}

const openings = (events: EventLog) => events.all().filter((r): r is OpeningRecord => r.kind === "opening");
const store6 = (events: EventLog) => checkConformance(events).results.find((r) => r.id === "6")!;

test("the guardian, asking under its own signature, is given a read key and reads the whole store through the agent", () => {
  const guardian = newIdentity();
  const { daemon, events, data, step, ask, time } = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  step(3);
  const key = daemon.askOpening(ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN);

  const reading = daemon.reading(key);
  assert.equal(reading.reader, "the keeper");
  assert.equal(reading.events.size(), events.size());
  assert.deepEqual(reading.events.all(), events.all(), "the whole log");
  assert.deepEqual(reading.data.entries(), data.entries(), "and the whole of [data]");
  assert.deepEqual(reading.data.get("cycle-0"), data.get("cycle-0"));
  assert.equal("append" in reading.events, false, "an opening grants reading, and nothing more");

  // The right is a record in the log: who, by which way, from when to when — and the key's digest, never the key.
  const [right] = openings(events);
  assert.deepEqual(right, {
    kind: "opening", may: "read", reader: "the keeper", way: "guardianship", identity: "fixture",
    from: time.now, until: time.now + HOUR, key: keyDigest(key), t: time.now,
  });
  assert.equal(JSON.stringify(events.all()).includes(key), false, "the key is in no record");
  assert.notEqual(store6(events).verdict, "fail", store6(events).detail);
});

test("an opening is a signal into the loop: the agent meets it in its next cycle, even with its senses stopped", () => {
  const guardian = newIdentity();
  const { daemon, events, step, ask } = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }), cycles: 2 });
  step(2);
  daemon.setPart("sensing", false);
  assert.equal(daemon.step(), false, "nothing arrives, and no cycle turns");
  daemon.askOpening(ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN);
  assert.equal(daemon.step(), true, "the opening itself turns a cycle");
  assert.equal(daemon.cyclesRun(), 3);

  const met = events.all().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry" && r.cycleMark === 2);
  assert.equal(met.length, 1);
  const payload = met[0]!.datum.payload as { entity: string; value: { way: string; may: string } };
  assert.equal(payload.entity, "opening:the keeper");
  assert.deepEqual([payload.value.way, payload.value.may], ["guardianship", "read"]);
  assert.equal(met[0]!.datum.open.source, "dil", "at the keeper's door, through the gate as any arrival is");
  const seal = events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal").at(-1)!;
  assert.deepEqual(seal.activity.stopped, ["sensing"]);
  assert.equal(daemon.step(), false, "and it does not come again: its silence is no absence");
});

test("a read key with no right behind it, or past its term, reads nothing", () => {
  const guardian = newIdentity();
  const { daemon, step, ask, time } = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  step(2);
  assert.throws(() => daemon.reading("a key that was never issued"), /no right to read goes with this key/);

  const key = daemon.askOpening(ask(guardian, "the keeper", "guardianship", "read", HOUR), FIXTURE_SHOWN);
  const reading = daemon.reading(key);
  assert.ok(reading.events.size() > 0);
  time.now += HOUR; // the term ends
  assert.throws(() => daemon.reading(key), /the term of this opening has ended/);
  assert.throws(() => reading.events.all(), StoreClosedError, "what was opened before closes with the term");
  assert.throws(() => reading.data.entries(), StoreClosedError);
});

test("at most one read key is valid: issuing another ends the one before it, and the ending is recorded", () => {
  const guardian = newIdentity();
  const { daemon, events, step, ask } = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  step(2);
  const first = daemon.askOpening(ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN);
  const second = daemon.askOpening(ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN);
  assert.throws(() => daemon.reading(first), /a later one ended it/);
  assert.ok(daemon.reading(second).events.size() > 0);
  const [a, b] = openings(events);
  assert.equal(a!.ends, undefined);
  assert.equal(b!.ends, a!.key);
  assert.notEqual(store6(events).verdict, "fail", store6(events).detail);

  // Read from the trace: two keys valid at once, the later not naming the earlier, is caught.
  const forged = createEventLog();
  for (const r of events.all()) forged.append(r.kind === "opening" && r.ends !== undefined ? { ...r, ends: undefined } as OpeningRecord : r);
  assert.equal(store6(forged).verdict, "fail");
  assert.match(store6(forged).detail, /while another key to read was still valid/);
});

test("where none of the three ways applies, the store stays closed", () => {
  const guardian = newIdentity();
  const stranger = newIdentity();
  const none = make();
  none.step(2);
  assert.throws(() => none.daemon.askOpening(none.ask(stranger, "anyone", "guardianship")), /no one stands as guardian/);
  assert.throws(() => none.daemon.askOpening(none.ask(stranger, "anyone", "delegation")), /has named no delegate "anyone"/);

  const kept = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  kept.step(2);
  assert.throws(() => kept.daemon.askOpening(kept.ask(stranger, "the keeper", "guardianship")), /not signed with the guardian's key/);
  const good = kept.ask(guardian, "the keeper", "guardianship");
  assert.throws(() => kept.daemon.askOpening({ ...good, until: good.until + 1 }), /not signed with the guardian's key/, "an ask changed after it was signed");
  assert.throws(() => kept.daemon.askOpening(kept.ask(guardian, "the keeper", "guardianship", "read", OPENING_MAX_TERM_MS + 1), FIXTURE_SHOWN), /never standing/);
  assert.throws(() => kept.daemon.askOpening(kept.ask(guardian, "the keeper", "guardianship", "read", -1), FIXTURE_SHOWN), /ends after it begins/);
  const old = kept.ask(guardian, "the keeper", "guardianship");
  kept.time.now += ASK_FRESH_MS + 1;
  assert.throws(() => kept.daemon.askOpening(old), /not of now/, "an ask overheard is not presented again later");
  assert.equal(openings(kept.events).length, 0, "and nothing was opened");
});

test("delegation: while it can decide, the agent names who may open its store; the one named asks under its own key", () => {
  const delegate = newIdentity();
  const impostor = newIdentity();
  const tick = { cycle: 0 };
  const rule = commanding(new Map<number, unknown>([
    [1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read"] }],
    [4, { kind: "withdraw", name: "the physician" }],
  ]), tick);
  const m = make({ rule, delegates: { "the physician": delegate } });
  const step = (n: number) => { for (let i = 0; i < n; i++) { tick.cycle = m.daemon.cyclesRun(); m.daemon.step(); } };
  step(2);

  // The delegation is recorded: whom, by which key, to do what; and the one named confirmed it (Plone, 2026-11-19).
  const [named] = m.events.all().filter((r): r is DelegationRecord => r.kind === "delegation");
  assert.deepEqual([named!.name, named!.publicKey, named!.may, named!.cycle], ["the physician", delegate.publicKey, ["read"], 1]);
  // It was an emission of the agent's, addressed to its own keeper: by no outward channel.
  const said = m.events.all().find((r): r is EmissionActivity =>
    r.kind === "activity" && r.activityKind === "emission" && JSON.stringify(r.action).includes('"delegate"'))!;
  assert.equal(said.via, undefined);
  assert.equal(said.withheld, undefined);

  assert.ok(m.events.all().some((r) => r.kind === "delegate-answer" && r.answer === "confirm" && r.name === "the physician"));
  assert.throws(() => m.daemon.askOpening(m.ask(impostor, "the physician", "delegation"), DELEGATE_SHOWN), /not signed with the delegate's key/);
  assert.throws(() => m.daemon.askOpening(m.ask(delegate, "the physician", "delegation", "alter"), DELEGATE_SHOWN), /does not allow it to alter/);
  // Its key is not the person: it shows who it is, against the anchor it confirmed under.
  assert.throws(() => m.daemon.askOpening(m.ask(delegate, "the physician", "delegation")), /known by who it is/);
  assert.throws(() => m.daemon.askOpening(m.ask(delegate, "the physician", "delegation"), { evidence: "someone else's document" }), /known by who it is/);
  const key = m.daemon.askOpening(m.ask(delegate, "the physician", "delegation"), DELEGATE_SHOWN);
  assert.equal(m.daemon.reading(key).reader, "the physician");
  assert.equal(openings(m.events)[0]!.way, "delegation");

  step(3); // at cycle 4 the agent takes it back
  assert.equal(m.events.all().filter((r): r is DelegationRecord => r.kind === "delegation").at(-1)!.withdrawn, true);
  assert.throws(() => m.daemon.askOpening(m.ask(delegate, "the physician", "delegation"), DELEGATE_SHOWN), /has named no delegate/);
});

test("consent: the agent opens its store by an emission, and the host is handed the key for the reader it named", () => {
  const tick = { cycle: 0 };
  const rule = commanding(new Map<number, unknown>([[2, { kind: "open-store", reader: "the auditor", until: 1_000_000 + HOUR }]]), tick);
  const m = make({ rule });
  const step = (n: number) => { for (let i = 0; i < n; i++) { tick.cycle = m.daemon.cyclesRun(); m.daemon.step(); } };
  step(2);
  assert.equal(m.opened.length, 0);
  m.daemon.setPart("effector", false); // its hand is held: it can still open its own store
  step(1);
  assert.equal(m.opened.length, 1);
  const o = m.opened[0]!;
  assert.deepEqual([o.reader, o.may, o.way], ["the auditor", "read", "consent"]);
  assert.equal(m.daemon.reading(o.readKey).reader, "the auditor");
  assert.equal(openings(m.events)[0]!.way, "consent");
  const said = m.events.all().find((r): r is EmissionActivity =>
    r.kind === "activity" && r.activityKind === "emission" && JSON.stringify(r.action).includes('"open-store"'))!;
  assert.equal(said.withheld, undefined, "an emission to its own keeper is not withheld with the effector");
  assert.equal(m.daemon.lastResult()!.tests.length, 0, "and it is no test for the region");
});

test("with the mind stopped there is no consent to give: only the guardian, or a delegation already recorded, opens the store", () => {
  const guardian = newIdentity();
  const tick = { cycle: 0 };
  const rule = commanding(new Map<number, unknown>([[2, { kind: "open-store", reader: "the auditor", until: 1_000_000 + HOUR }]]), tick);
  const m = make({ rule, host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  const step = (n: number) => { for (let i = 0; i < n; i++) { tick.cycle = m.daemon.cyclesRun(); m.daemon.step(); } };
  step(2);
  m.daemon.setPart("mind", false);
  step(2);
  assert.equal(m.opened.length, 0, "nothing commanded the opening");
  assert.ok(m.daemon.reading(m.daemon.askOpening(m.ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN)).events.size() > 0);
});

test("the right to alter is granted apart from the right to read, and an alteration is recorded as a revision naming who made it", () => {
  const guardian = newIdentity();
  const m = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }) });
  m.step(3);
  const readKey = m.daemon.askOpening(m.ask(guardian, "the keeper", "guardianship", "read"), FIXTURE_SHOWN);
  assert.throws(() => m.daemon.alter(readKey, "signal-0-0", { payload: "forged" }), /no right to alter goes with this key/);

  const alterKey = m.daemon.askOpening(m.ask(guardian, "the keeper", "guardianship", "alter"), FIXTURE_SHOWN);
  assert.throws(() => m.daemon.reading(alterKey), /no right to read goes with this key/);
  assert.ok(m.daemon.reading(readKey).events.size() > 0, "the key to read is still valid: the two rights are apart");
  assert.throws(() => m.daemon.alter(alterKey, "no-such-datum", { payload: 1 }), /nothing enters the store but through the gate/);

  const before = m.data.get("signal-0-0")!;
  m.daemon.alter(alterKey, "signal-0-0", { payload: { entity: "weather", value: "sun, corrected" } });
  assert.deepEqual(m.data.get("signal-0-0")!.payload, { entity: "weather", value: "sun, corrected" });
  assert.deepEqual(m.data.get("signal-0-0")!.fixed, before.fixed, "its place is not the alterer's to move");
  const revision = m.events.all().filter((r): r is RevisionActivity => r.kind === "activity" && r.activityKind === "revision").at(-1)!;
  assert.equal(revision.by, "the keeper");
  assert.deepEqual(revision.changes, [{ path: ["payload", "value"], before: "sun", after: "sun, corrected" }]);

  // The agent meets the alteration as a signal, and the log still reads back to what [data] holds.
  m.step(1);
  assert.ok(m.events.all().some((r) => r.kind === "activity" && r.activityKind === "entry" && (r.datum.payload as { entity?: string }).entity === "alteration:signal-0-0"));
  assert.deepEqual([...rebuildData(m.events.all())], m.data.entries());
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);
});

/** An agent on disk, brought up again and again; whoever is declared guardian may differ from one start to the next. */
function onDisk(root: string) {
  const time = { now: 1_000_000 };
  const tick = { cycle: 0 };
  let fed = 0;
  const up = (guardian: HostDeclaration["guardian"], opts: { rule?: PredictRule; delegates?: Record<string, Identity> } = {}) => {
    let daemon: ReturnType<typeof createDaemon> | undefined;
    const named = fixtureDelegates({ keys: opts.delegates ?? {}, daemon: () => daemon, now: () => time.now });
    daemon = createDaemon({
      host: hostWith({ store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) }, ...(guardian !== undefined ? { guardian } : {}) }),
      source: { next: () => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: "sun" }, t: fed++ }], changes: [] }), deliver: () => undefined },
      layers: {
        t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
        t5: createT5({ predict: fixtureHeld(opts.rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8(),
      },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
      now: () => time.now,
      onHolderNotice: named.onHolderNotice,
    });
    assert.equal(daemon.start().outcome, "qualify");
    const step = (n: number): void => {
      for (let i = 0; i < n; i++) {
        tick.cycle = daemon!.cyclesRun();
        time.now += 10;
        daemon!.step();
      }
    };
    step(1);
    const ask = (who: Identity, reader: string, way: "guardianship" | "delegation" = "guardianship", may: May = "read", term = HOUR) =>
      signAsk({ reader, way, may, until: time.now + term, t: time.now }, who.privateKey);
    return { daemon, ask, step };
  };
  const log = (): EventLog => {
    const l = createEventLog();
    for (const r of readLogRecords(layoutFor(root).eventLog, fixtureCipher(root))) l.append(r);
    return l;
  };
  return { up, log, time, tick };
}

test("an opening stands for its term though the host went down in between, and one made after it names it as ended", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-opening-restart-"));
  try {
    const guardian = newIdentity();
    const keeper = fixtureGuardian("the keeper", guardian);
    const w = onDisk(root);
    const a = w.up(keeper);
    const first = a.daemon.askOpening(a.ask(guardian, "the keeper"), FIXTURE_SHOWN);
    const alter = a.daemon.askOpening(a.ask(guardian, "the keeper", "guardianship", "alter"), FIXTURE_SHOWN);
    a.daemon.close();

    // Twice down and up: what was kept beside the store says it, and the log since.
    w.up(keeper).daemon.close();
    const b = w.up(keeper);
    assert.ok(b.daemon.reading(first).events.size() > 0, "the right is in the log, and its term has not passed");
    // Altered between the last cycle and the stop: the next start runs the next cycle, and skips none.
    b.daemon.alter(alter, "signal-0-0", { payload: { entity: "weather", value: "fog" } });
    const second = b.daemon.askOpening(b.ask(guardian, "the keeper"), FIXTURE_SHOWN);
    assert.throws(() => b.daemon.reading(first), /a later one ended it/);
    b.daemon.close();

    const c = w.up(keeper);
    assert.throws(() => c.daemon.reading(first), /a later one ended it/, "ended is ended after a stop too");
    w.time.now += 2 * HOUR;
    assert.throws(() => c.daemon.reading(second), /the term of this opening has ended/);
    c.daemon.askOpening(c.ask(guardian, "the keeper"), FIXTURE_SHOWN);
    c.daemon.close();
    const read = openings(w.log()).filter((o) => o.may === "read");
    assert.deepEqual(read.map((o) => o.ends), [undefined, keyDigest(first), undefined], "the last ended none: the term had passed");
    assert.notEqual(store6(w.log()).verdict, "fail", store6(w.log()).detail);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a key by guardianship goes with the position: another person in it, or none, and it opens nothing, now or later", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-opening-position-"));
  try {
    const guardian = newIdentity();
    const other = newIdentity();
    const evidence = "the provider's document";
    const provider = declareGuardian({ name: "the keeper", grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest(evidence) } }, other);
    const w = onDisk(root);
    const a = w.up(fixtureGuardian("the keeper", guardian));
    const key = a.daemon.askOpening(a.ask(guardian, "the keeper"), FIXTURE_SHOWN);
    a.daemon.close();

    // The same person under another key is the same person.
    const rekeyed = w.up(fixtureGuardian("the keeper", newIdentity()));
    assert.ok(rekeyed.daemon.reading(key).events.size() > 0);
    rekeyed.daemon.close();
    // Another person, though it goes by the same name.
    const b = w.up(provider);
    assert.throws(() => b.daemon.reading(key), /a position its reader no longer holds/);
    b.daemon.askOpening(b.ask(other, "the keeper"), { evidence });
    b.daemon.close();
    assert.equal(openings(w.log()).at(-1)!.ends, keyDigest(key));
    // No one; and the first one back in the position is not given back what lapsed.
    w.up(undefined).daemon.close();
    const c = w.up(fixtureGuardian("the keeper", guardian));
    assert.throws(() => c.daemon.reading(key), StoreClosedError);
    c.daemon.close();
    assert.notEqual(store6(w.log()).verdict, "fail", store6(w.log()).detail);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("what a refusal ended is ended: a delegate's opening after it, within the term of the guardian's, has none to name", () => {
  const guardian = newIdentity();
  const delegate = newIdentity();
  const tick = { cycle: 0 };
  const m = make({
    host: hostWith({ guardian: fixtureGuardian("the keeper", guardian) }), cycles: 12, delegates: { "the physician": delegate },
    rule: commanding(new Map<number, unknown>([[1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read"] }], [3, { kind: "refuse-guardian" }]]), tick),
  });
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = m.daemon.cyclesRun();
      m.step();
    }
  };
  step(6);
  m.time.now += REFUSAL_TERM_MS - 1;
  m.daemon.askOpening(m.ask(guardian, "the keeper", "guardianship"), FIXTURE_SHOWN);
  m.time.now += 1;
  step(2);
  const refused = m.events.all().find((r) => r.kind === "refused")!;
  assert.ok(refused.kind === "refused" && refused.ends.length === 1);
  m.daemon.askOpening(m.ask(delegate, "the physician", "delegation"), DELEGATE_SHOWN);
  assert.equal(openings(m.events).at(-1)!.ends, undefined);
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);
});

test("taking a delegation back ends at once what was opened under it, to read and to alter, and the record names what it ended (v0.4.1 §9)", () => {
  const delegate = newIdentity();
  const tick = { cycle: 0 };
  const m = make({
    cycles: 12, delegates: { "the physician": delegate },
    rule: commanding(new Map<number, unknown>([
      [1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read", "alter"] }],
      [4, { kind: "withdraw", name: "the physician" }],
      [6, { kind: "open-store", reader: "the physician", until: 1_000_000 + HOUR }],
      [7, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read"] }],
      [9, { kind: "withdraw", name: "the physician" }],
    ]), tick),
  });
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = m.daemon.cyclesRun();
      m.step();
    }
  };
  const taken = () => m.events.all().filter((r): r is DelegationRecord => r.kind === "delegation" && r.withdrawn === true);
  step(3);
  const read = m.daemon.askOpening(m.ask(delegate, "the physician", "delegation"), DELEGATE_SHOWN);
  const alter = m.daemon.askOpening(m.ask(delegate, "the physician", "delegation", "alter"), DELEGATE_SHOWN);
  const reading = m.daemon.reading(read);
  assert.ok(reading.events.size() > 0);
  step(2); // at cycle 4 the agent takes it back
  assert.deepEqual(taken()[0]!.ends, [keyDigest(read), keyDigest(alter)]);
  assert.throws(() => m.daemon.reading(read), /ended with the position it was issued under/);
  assert.throws(() => reading.events.all(), StoreClosedError, "what was open already closes too");
  assert.throws(() => m.daemon.alter(alter, "signal-0-0", { payload: { entity: "weather", value: "fog" } }), StoreClosedError);

  // What the agent opened to the same reader by consent is another act of its own: taking a delegation back leaves it.
  step(5);
  assert.equal(m.opened.length, 1);
  assert.equal(openings(m.events).at(-1)!.ends, undefined, "the key it would have ended was ended already");
  assert.equal(taken().length, 2);
  assert.equal(taken()[1]!.ends, undefined);
  assert.ok(m.daemon.reading(m.opened[0]!.readKey).events.size() > 0);
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);

  // Read from the trace: a taking back that does not say what it ended, or names what did not stand under it, is caught.
  const forged = (ends: readonly string[] | undefined): EventLog => {
    const log = createEventLog();
    for (const r of m.events.all()) log.append(r === taken()[0] ? { ...taken()[0]!, ends } as DelegationRecord : r);
    return log;
  };
  assert.match(store6(forged(undefined)).detail, /its key to read was valid, and the record does not name it as ended/);
  assert.match(store6(forged([keyDigest(read), keyDigest(alter), keyDigest("another")])).detail, /did not stand under it/);
});

/** One delegate, "the physician", confirming each naming as it comes, while it answers. */
function delegated() {
  const delegate = newIdentity();
  const answering: Record<string, Identity> = { "the physician": delegate };
  const tick = { cycle: 0 };
  const name = (may: readonly string[], until?: number) =>
    ({ kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may, ...(until !== undefined ? { until } : {}) });
  const commands = new Map<number, unknown>();
  const m = make({ cycles: 12, delegates: answering, rule: commanding(commands, tick) });
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      tick.cycle = m.daemon.cyclesRun();
      m.step();
    }
  };
  /** The agent says it at its next cycle, and the cycle after has run too. */
  const say = (action: unknown): void => {
    commands.set(m.daemon.cyclesRun(), action);
    step(2);
  };
  const open = (may: May = "read", term = HOUR): string => m.daemon.askOpening(m.ask(delegate, "the physician", "delegation", may, term), DELEGATE_SHOWN);
  const answer = (how: "confirm" | "resign"): void => {
    const last = m.notices.filter((n): n is NamedNotice => n.kind === "named").at(-1)!;
    m.daemon.answerDelegation(answerNaming(last, delegate.privateKey, how, m.time.now), DELEGATE_SHOWN);
  };
  const answers = () => m.events.all().filter((r): r is DelegateAnswerRecord => r.kind === "delegate-answer");
  /** The log with one record altered. */
  const forged = (seq: number, change: object): EventLog => {
    const log = createEventLog();
    m.events.all().forEach((r, i) => log.append(i === seq ? { ...r, ...change } as typeof r : r));
    return log;
  };
  step(1);
  return { ...m, answering, name, step, say, open, answer, answers, forged };
}

test("a delegate that gives the position up holds no key from then on, and its answer's record names what ended", () => {
  const m = delegated();
  m.say(m.name(["read"]));
  const key = m.open();
  m.answer("resign");
  assert.throws(() => m.daemon.reading(key), /ended with the position it was issued under/);
  assert.deepEqual(m.answers().map((a) => [a.answer, a.ends]), [["confirm", undefined], ["resign", [keyDigest(key)]]]);
  m.step(1);
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);
  const seq = m.events.all().findIndex((r) => r.kind === "delegate-answer" && r.answer === "resign");
  assert.match(store6(m.forged(seq, { ends: undefined })).detail, /was given up while its key to read was valid/);
});

test("nothing is opened under a delegation beyond its own term", () => {
  const m = delegated();
  m.say(m.name(["read"], m.time.now + HOUR / 2));
  assert.throws(() => m.open("read", HOUR), /nothing is opened under it beyond that/);
  const key = m.open("read", HOUR / 2);
  assert.ok(m.daemon.reading(key).events.size() > 0);
  m.step(1);
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);
  const seq = m.events.all().findIndex((r) => r.kind === "opening");
  assert.match(store6(m.forged(seq, { until: m.time.now + HOUR })).detail, /beyond the term of its delegation/);
  m.time.now += HOUR / 2;
  assert.throws(() => m.daemon.reading(key), /the term of this opening has ended/);
});

test("a delegation confirmed in place of another ends what was opened under the one before, and not until it is confirmed", () => {
  const m = delegated();
  m.say(m.name(["read", "alter"]));
  const read = m.open();
  const alter = m.open("alter");
  // Named again, for less: until the one named confirms it, the delegation before stands with its keys.
  delete m.answering["the physician"];
  m.say(m.name(["read"]));
  assert.equal(m.answers().length, 1);
  assert.ok(m.daemon.reading(read).events.size() > 0);
  m.answer("confirm");
  assert.deepEqual(m.answers().map((a) => a.ends), [undefined, [keyDigest(read), keyDigest(alter)]]);
  assert.throws(() => m.daemon.alter(alter, "signal-0-0", { payload: { entity: "weather", value: "fog" } }), StoreClosedError);
  assert.throws(() => m.daemon.reading(read), StoreClosedError, "the new one is another delegation: it is asked under anew");
  assert.ok(m.daemon.reading(m.open()).events.size() > 0);
  m.step(1);
  assert.notEqual(store6(m.events).verdict, "fail", store6(m.events).detail);
  const seq = m.events.all().indexOf(m.answers().at(-1)!);
  assert.match(store6(m.forged(seq, { ends: [keyDigest(read)] })).detail, /gave way to another while its key to alter was valid/);
});

test("a delegation taken back ends a key issued before the host went down, and it stays ended after the next start", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-opening-taken-back-"));
  try {
    const delegate = newIdentity();
    const host = hostWith({ store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) } });
    const tick = { cycle: 0 };
    const time = { now: 1_000_000 };
    const up = (at: Map<number, unknown>) => {
      let daemon: ReturnType<typeof createDaemon> | undefined;
      const named = fixtureDelegates({ keys: { "the physician": delegate }, daemon: () => daemon, now: () => time.now });
      const d = (daemon = createDaemon({
        host, now: () => time.now, onHolderNotice: named.onHolderNotice,
        source: scriptedSource(Array.from({ length: 4 }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i }, t: i }], changes: [] }))),
        layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: fixtureHeld(commanding(at, tick)) }), t6: createT6(), t7: createT7(), t8: createT8() },
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
      }));
      assert.equal(d.start().outcome, "qualify");
      return { d, step: (n: number): void => { for (let i = 0; i < n; i++) { tick.cycle = d.cyclesRun(); time.now += 10; d.step(); } } };
    };
    const a = up(new Map<number, unknown>([[1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read"] }]]));
    a.step(3);
    const key = a.d.askOpening(signAsk({ reader: "the physician", way: "delegation", may: "read", until: time.now + HOUR, t: time.now }, delegate.privateKey), DELEGATE_SHOWN);
    a.d.close();
    const at = a.d.cyclesRun();

    const b = up(new Map<number, unknown>([[at + 1, { kind: "withdraw", name: "the physician" }]]));
    assert.ok(b.d.reading(key).events.size() > 0, "it stands across the stop");
    b.step(3);
    assert.throws(() => b.d.reading(key), StoreClosedError);
    b.d.close();
    const c = up(new Map());
    assert.throws(() => c.d.reading(key), StoreClosedError);
    c.d.close();
    const log = createEventLog();
    for (const r of readLogRecords(layoutFor(root).eventLog, fixtureCipher(root))) log.append(r);
    assert.deepEqual(log.all().filter((r): r is DelegationRecord => r.kind === "delegation").map((r) => r.ends), [undefined, [keyDigest(key)]]);
    assert.notEqual(store6(log).verdict, "fail", store6(log).detail);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a delegation the agent made is still there after the host went down and came up", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-rights-"));
  try {
    const delegate = newIdentity();
    const onDisk = hostWith({ store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) } });
    const tick = { cycle: 0 };
    const start = (rule?: PredictRule) => {
      let daemon: ReturnType<typeof createDaemon> | undefined;
      const named = fixtureDelegates({ keys: { "the physician": delegate }, daemon: () => daemon });
      daemon = createDaemon({
        host: onDisk,
        onHolderNotice: named.onHolderNotice,
        source: scriptedSource(Array.from({ length: 3 }, (_, i) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i }, t: i }], changes: [] }))),
        layers: {
          t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
          t5: createT5({ predict: fixtureHeld(rule ?? persistence) }), t6: createT6(), t7: createT7(), t8: createT8(),
        },
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
      });
      assert.equal(daemon.start().outcome, "qualify");
      return daemon;
    };
    const a = start(commanding(new Map<number, unknown>([[1, { kind: "delegate", name: "the physician", publicKey: delegate.publicKey, may: ["read"] }]]), tick));
    for (let i = 0; i < 3; i++) { tick.cycle = a.cyclesRun(); a.step(); }
    a.close();

    const b = start();
    const key = b.askOpening(signAsk({ reader: "the physician", way: "delegation", may: "read", until: Date.now() + HOUR, t: Date.now() }, delegate.privateKey), DELEGATE_SHOWN);
    const reading = b.reading(key);
    assert.ok(reading.events.all().some((r) => r.kind === "delegation"), "read through the agent: the store's files stay sealed");
    assert.ok(reading.events.all().some((r) => r.kind === "gap"));
    b.close();
    assert.ok(fs.existsSync(path.join(root, "store", "rights.sealed")));
    assert.equal(fs.readFileSync(path.join(root, "store", "rights.sealed")).includes("physician"), false, "what is kept of it beside the store is sealed too");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("what is tried at the keeper's door and turned away leaves its mark too: told once for each kind, with how many times, as word from outside (§4)", () => {
  const keeper = newIdentity();
  const stranger = newIdentity();
  const { daemon, events, step, ask } = make({ host: hostWith({ guardian: fixtureGuardian("the keeper", keeper) }) });
  step(2);
  for (let i = 0; i < 3; i++) assert.throws(() => daemon.askOpening(ask(stranger, "the keeper", "guardianship"), FIXTURE_SHOWN), StoreClosedError);
  assert.throws(() => daemon.reading("no such key"), StoreClosedError);
  const before = daemon.cyclesRun();
  step(1);
  const told = events.all()
    .filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
    .map((r) => r.datum.payload as { entity?: string; value?: { times?: number; why?: string; outside?: { by: string; checked: string } } })
    .filter((p) => String(p.entity).startsWith("door:turned-away:"));
  assert.deepEqual(told.map((p) => [p.entity, p.value!.times]), [["door:turned-away:opening", 3], ["door:turned-away:reading", 1]]);
  assert.deepEqual(told[0]!.value!.outside, { by: "the keeper", checked: "none" }, "who it claimed to be, and that nothing of it was checked");
  assert.match(told[0]!.value!.why!, /not signed with the guardian's key/);
  assert.equal(daemon.cyclesRun() - before, 1, "three knocks and one more turned one cycle");
  // What was let in is marked too: who asked is word from outside, checked by its signature.
  const key = daemon.askOpening(ask(keeper, "the keeper", "guardianship"), FIXTURE_SHOWN);
  assert.ok(key.length > 0);
  step(1);
  const opened = events.all()
    .filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry")
    .map((r) => r.datum.payload as { entity?: string; value?: { outside?: { by: string; checked: string } } })
    .find((p) => p.entity === "opening:the keeper")!;
  assert.equal(opened.value!.outside!.by, "the keeper");
  assert.match(opened.value!.outside!.checked, /signature/);
});
