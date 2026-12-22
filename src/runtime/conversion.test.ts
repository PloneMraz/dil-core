/**
 * What an organ recorded and what was made of it (protocol v0.4.1 §4; Plone,
 * 2026-12-22). A recording is one thing and its transcript another: the first
 * can be wrong by the organ, the second by the model that made it. The host
 * declares every converter; the two are recorded apart; and a log begun under
 * v0.4.0 goes on under v0.4.1, each stretch judged by its own version (§13).
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createDaemon, type Daemon } from "./daemon.js";
import { collectManifest } from "./manifest.js";
import { declareGuardian, evidenceDigest, newIdentity } from "./rights.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { createDataStore, type DataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { payloadDigest } from "../store/content-diff.js";
import { rebuildData } from "../store/rebuild.js";
import { recordLaw } from "../store/resist-event.js";
import type { ConversionActivity, EntryActivity, GapRecord, LogRecord, ManifestRecord, RecordingActivity } from "../store/resist-event.js";
import { readTellings } from "../conformance/tellings.js";
import { checkConformance } from "../conformance/checker.js";
import { renderConformance } from "../conformance/render.js";
import { checkPrecondition } from "../precondition/gate.js";
import type { HostCycleInput } from "../loop/cycle.js";
import type { Signal } from "../loop/types.js";
import type { ConverterFaculty, HostDeclaration } from "../host/declaration.js";

const WIRE = { id: "wire", kind: "region", to: "the network" };
const HEARING = { id: "hearing", kind: "converter", to: "https://speech.example/v1" };
const FILTER: ConverterFaculty = { id: "filter", takes: "sound", gives: "sound", model: { name: "band-pass", version: "2" } };
const SCRIBE: ConverterFaculty = { id: "scribe", takes: "sound", gives: "text", model: { name: "a speech recognizer", weights: "a".repeat(64) } };
const RENTED: ConverterFaculty = { id: "scribe", takes: "sound", gives: "text", model: { name: "a speech recognizer", rented: "stt-large" }, via: "hearing" };

const MODEL = { id: "model", kind: "model", to: "https://models.example/v1" };
const host = (converters?: readonly ConverterFaculty[], more: Partial<HostDeclaration> = {}): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ear", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [WIRE, HEARING],
  resilience: { wipesStateOnMismatch: false },
  ...(converters !== undefined ? { converters } : {}),
  ...more,
});

const said = (t: number, taken?: Signal["taken"], text = "good morning"): Signal => ({
  source_id: "ear", raw_payload: { entity: "speaker", value: text }, t, ...(taken !== undefined ? { taken } : {}),
});
const SOUND = "UklGRiQAAABXQVZF";
const CLEAN = "UklGRiQAAABjbGVhbg==";
const kept = (t: number): Signal["taken"] => ({ recording: { organ: "microphone", t, content: SOUND }, conversions: [{ by: "scribe" }] });

function start(events: EventLog, converters: readonly ConverterFaculty[] | undefined, inputs: HostCycleInput[], data: DataStore = createDataStore(), more: Partial<HostDeclaration> = {}): Daemon {
  const d = createDaemon({
    host: host(converters, more), source: scriptedSource(inputs),
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8() },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data, events, initialEmission: { action: "boot" },
  });
  assert.equal(d.start().outcome, "qualify");
  return d;
}
const cycles = (...signals: Signal[]): HostCycleInput[] => signals.map((s) => ({ signals: [s], changes: [] }));
const recordings = (events: EventLog) => events.all().filter((r): r is RecordingActivity => r.kind === "activity" && r.activityKind === "recording");
const conversions = (events: EventLog) => events.all().filter((r): r is ConversionActivity => r.kind === "activity" && r.activityKind === "conversion");
const entryOf = (events: EventLog, id: string) => events.all().find((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry" && r.datumId === id)!;
const store = (records: Pick<EventLog, "all">) => checkConformance(records).results.find((r) => r.id === "6")!;
/** The same log with one record altered, or taken out. */
const altered = (events: EventLog, change: (r: LogRecord) => LogRecord | null): EventLog => {
  const log = createEventLog();
  for (const r of events.all()) {
    const x = change(r);
    if (x !== null) log.append(x);
  }
  return log;
};

test("the host declares its converters, and each start records them; one that is not wholly declared does not start the loop", () => {
  const events = createEventLog();
  start(events, [FILTER, RENTED], cycles(said(0))).run();
  assert.deepEqual((events.all()[0] as ManifestRecord).converters, [FILTER, RENTED]);
  start(events, [SCRIBE], cycles(said(1))).run();
  assert.deepEqual(events.all().find((r): r is GapRecord => r.kind === "gap")!.converters, [SCRIBE]);

  const refused = (c: unknown, why: RegExp): void => {
    const g = checkPrecondition(host(c as ConverterFaculty[]));
    assert.equal(g.outcome, "non-start");
    assert.match(g.checks.find((x) => x.id === "OUT")!.detail, why);
  };
  refused([SCRIBE, SCRIBE], /two converters bear one name/);
  refused([{ ...SCRIBE, takes: "" }], /what form it takes/);
  refused([{ ...SCRIBE, model: { name: "m" } }], /what fixes its model/);
  refused([{ ...SCRIBE, model: { name: "m", version: "1", rented: "x" } }], /one of the three/);
  refused([{ ...SCRIBE, model: { name: "m", weights: "v3" } }], /sha256/);
  refused([{ ...RENTED, via: undefined }], /rents its model outside the host/);
  refused([{ ...SCRIBE, via: "side-door" }], /side-door, a channel the host does not declare/);
});

test("a recording and its transcript are two data, recorded apart, and the mind reads the transcript as a conversion", () => {
  const events = createEventLog();
  const data = createDataStore();
  start(events, [SCRIBE], cycles(said(5, kept(3))), data).run();

  const [rec] = recordings(events);
  assert.deepEqual([rec!.datumId, rec!.organ, rec!.takenAt, rec!.digest], ["recording-0-0", "microphone", 3, payloadDigest(SOUND)]);
  assert.equal(entryOf(events, "recording-0-0").datum.payload, SOUND);
  assert.equal(entryOf(events, "recording-0-0").datum.open["intake"], "recording");
  const [made] = conversions(events);
  assert.deepEqual([made!.datumId, made!.from, made!.converter, made!.declared, made!.via], ["signal-0-0", "recording-0-0", "scribe", true, undefined]);
  assert.equal(entryOf(events, "signal-0-0").datum.open["intake"], "conversion");

  // The recording is held and runs no layer; the transcript runs them all.
  assert.equal(data.get("recording-0-0")!.payload, SOUND);
  const exits = (id: string): number => events.all().filter((r) => r.kind === "activity" && r.activityKind === "layer-exit" && r.datumId === id).length;
  assert.equal(exits("recording-0-0"), 0);
  assert.equal(exits("signal-0-0"), 8);

  const t3 = createT3();
  const units = t3.process({ signals: [said(5, kept(3)), said(5)] }, createGlobMod({ appraisalGain: 1 }, 0).current(), () => {}, () => {}).units;
  assert.equal((units[0]!.content as { conversion?: true }).conversion, true);
  assert.equal("conversion" in (units[1]!.content as object), false);

  assert.equal(store(events).verdict, "pass");
  assert.deepEqual([...rebuildData(events.all()).keys()].filter((id) => /^(recording|signal)/.test(id)), ["recording-0-0", "signal-0-0"]);
  for (const r of events.all()) assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
});

test("a chain of converters: each step is recorded with what it was made from", () => {
  const events = createEventLog();
  const taken = { recording: { organ: "microphone", t: 1, content: SOUND }, conversions: [{ by: "filter", content: CLEAN }, { by: "scribe" }] };
  start(events, [FILTER, RENTED], cycles(said(2, taken))).run();
  assert.deepEqual(conversions(events).map((c) => [c.datumId, c.from, c.converter, c.via]), [
    ["conversion-0-0-0", "recording-0-0", "filter", undefined],
    ["signal-0-0", "conversion-0-0-0", "scribe", "hearing"],
  ]);
  assert.equal(entryOf(events, "conversion-0-0-0").datum.payload, CLEAN);
  assert.equal(store(events).verdict, "pass");
});

test("a recording not kept does not enter the store, and its first conversion says what it was and that it was not kept", () => {
  const events = createEventLog();
  const digest = "b".repeat(64);
  start(events, [SCRIBE], cycles(said(2, { recording: { organ: "microphone", t: 1, digest }, conversions: [{ by: "scribe" }] }))).run();
  assert.equal(recordings(events).length, 0);
  assert.deepEqual(conversions(events)[0]!.from, { organ: "microphone", takenAt: 1, digest, kept: false });
  assert.equal(store(events).verdict, "pass");
});

test("a recording no converter touched is what the mind reads, and is recorded as a recording", () => {
  const events = createEventLog();
  start(events, undefined, cycles(said(2, { recording: { organ: "thermometer", t: 1 }, conversions: [] }))).run();
  assert.equal(recordings(events)[0]!.datumId, "signal-0-0");
  assert.equal(conversions(events).length, 0);
  assert.equal(store(events).verdict, "pass");
});

test("a conversion by a converter the host did not declare is recorded as such, and the log does not pass", () => {
  const events = createEventLog();
  start(events, [FILTER], cycles(said(2, kept(1)))).run();
  assert.equal(conversions(events)[0]!.declared, undefined);
  assert.equal(store(events).verdict, "fail");
  assert.match(store(events).detail, /scribe, a converter the host had not declared/);
});

test("an agent whose converter's model is kept outside its host is told so at each start, and not otherwise (§4)", () => {
  const told = (events: EventLog) =>
    events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "entry" ? [r.datum.payload as { entity?: string; value?: unknown }] : []))
      .filter((p) => p.entity === "sense:converter-outside" || p.entity === "mind:rented-model");
  const inputs = () => cycles(said(0), said(1), said(2), said(3));
  const events = createEventLog();
  start(events, [FILTER, RENTED], inputs()).run();
  const word = {
    entity: "sense:converter-outside",
    value: { converters: [{ id: "scribe", takes: "sound", gives: "text", model: "stt-large", channel: "hearing", to: HEARING.to }], provider: null },
  };
  assert.deepEqual(told(events), [word], "once, of that converter alone, and not as a model the mind thinks with");
  start(events, [FILTER, RENTED], inputs()).run();
  assert.deepEqual(told(events), [word, word], "and again at the next start");
  const own = createEventLog();
  start(own, [FILTER, SCRIBE], inputs()).run();
  assert.deepEqual(told(own), []);
});

test("the checker asks whether the agent was told, at each start, of what is kept outside its host (§4, §9, §13)", () => {
  const guardian = { name: "Plone", publicKey: "key" };
  const inputs = () => cycles(said(0), said(1), said(2));
  const whole = createEventLog();
  start(whole, [RENTED], inputs()).run();
  start(whole, [RENTED], inputs()).run();
  const c6 = checkConformance(whole).results.find((r) => r.id === "6")!;
  assert.equal(c6.claims.find((c) => c.claim.includes("was told"))!.verdict, "pass");

  const isWord = (r: LogRecord, entity: string): boolean =>
    r.kind === "activity" && r.activityKind === "entry" && (r.datum.payload as { entity?: string }).entity === entity;
  const reads = (log: EventLog) => readTellings(log.all());
  const words = whole.all().filter((r) => isWord(r, "sense:converter-outside"));
  assert.equal(words.length, 2);
  // Not told at one of the two starts, the first or the second.
  for (const w of words) assert.match(reads(altered(whole, (r) => (r === w ? null : r))).defect!, /the converter scribe has its model kept outside the host, by the channel hearing/);
  // Told by one of the region in the same words, and not by the keeper.
  const forged = altered(whole, (r) => (r === words[0] ? { ...(r as EntryActivity), datum: { ...(r as EntryActivity).datum, open: { ...(r as EntryActivity).datum.open, source: "ear" } } } : r));
  assert.match(reads(forged).defect!, /had not been told that the converter/);
  // Told, but not who provides: someone stood as guardian.
  const guarded = altered(whole, (r) => (r.kind === "manifest" || r.kind === "gap" ? { ...r, guardian } : r));
  assert.match(reads(guarded).defect!, /who provides what is kept outside its host: Plone/);

  // A model the mind thinks with is asked for in the same way.
  const thinking = altered(whole, (r) => (r.kind === "manifest" || r.kind === "gap" ? { ...r, outward: [...r.outward!, MODEL] } : r));
  assert.match(reads(thinking).defect!, /thinks through a model kept outside its host, by the channel model/);
  // And with both kept outside and someone standing as guardian, what the daemon tells is what is asked.
  const provided = createEventLog();
  const who = declareGuardian({ name: "the provider", grounds: ["the machine"], identity: { method: "fixture", digest: evidenceDigest("a document") } }, newIdentity());
  start(provided, [RENTED], inputs(), createDataStore(), { outward: [WIRE, HEARING, MODEL], guardian: who }).run();
  assert.deepEqual(reads(provided), { asked: true });
  const unnamed = altered(provided, (r) => (r.kind === "manifest" ? { ...r, guardian: undefined } as unknown as LogRecord : r));
  assert.match(reads(unnamed).defect!, /it was told the provider, and no one stood as guardian/);
  // Under v0.4.0, whose criteria did not ask, neither is.
  assert.deepEqual(reads(altered(thinking, (r) => (r.kind === "manifest" ? { ...r, protocol: "0.4.0", schemaVersion: 6 } : r))), { asked: false });
});

test("a start that closed no cycle after cycle-0 owes no word yet, and one with nothing outside owes none", () => {
  const early = createEventLog();
  start(early, [RENTED], cycles(said(0), said(1))).step();
  assert.deepEqual(readTellings(early.all()), { asked: false });
  const own = createEventLog();
  start(own, [SCRIBE], cycles(said(0), said(1), said(2))).run();
  assert.deepEqual(readTellings(own.all()), { asked: false });
});

test("a taking in that is not soundly said is refused before the cycle begins, and nothing of it is recorded", () => {
  const bad = [
    { recording: { organ: "microphone", t: 1 }, conversions: [{ by: "scribe" }] },
    { recording: { organ: "microphone", t: 1, digest: "not one" }, conversions: [{ by: "scribe" }] },
    { recording: { organ: "microphone", t: 1, content: SOUND }, conversions: [{ by: "filter" }, { by: "scribe" }] },
    { recording: { organ: "", t: 1 }, conversions: [] },
  ];
  for (const taken of bad) {
    const events = createEventLog();
    const d = start(events, [FILTER, SCRIBE], cycles(said(2, taken)));
    const before = events.size();
    assert.throws(() => d.step(), /tagging-gate rejected admission/);
    assert.equal(events.size(), before);
  }
});

test("the checker finds what the log does not bear out", () => {
  const events = createEventLog();
  start(events, [SCRIBE], cycles(said(2, kept(1)))).run();
  const fails = (change: (r: LogRecord) => LogRecord | null, why: RegExp): void => {
    const c6 = store(altered(events, change));
    assert.equal(c6.verdict, "fail");
    assert.match(c6.detail, why);
  };
  const is = (r: LogRecord, kind: "recording" | "conversion"): boolean => r.kind === "activity" && r.activityKind === kind;
  fails((r) => (is(r, "conversion") ? null : r), /signal-0-0 entered as a conversion and no record says/);
  fails((r) => (is(r, "recording") ? null : r), /names recording-0-0 as what it was made from/);
  fails((r) => (is(r, "recording") ? { ...(r as RecordingActivity), digest: "c".repeat(64) } : r), /does not match its digest/);
  fails((r) => (is(r, "conversion") ? { ...(r as ConversionActivity), via: "hearing" } : r), /not the channel declared for it/);
  fails((r) => (is(r, "conversion") ? { ...(r as ConversionActivity), from: { organ: "microphone", takenAt: 1, digest: "short", kept: false as const } } : r), /does not give its organ, its time and its digest/);
});

/** A log whose first record declares v0.4.0, as that version wrote it. */
const begunUnder040 = (): EventLog => {
  const log = createEventLog();
  return { ...log, append: (r) => log.append(r.kind === "manifest" ? { ...r, protocol: "0.4.0", schemaVersion: 6 } : r) };
};
const lawsOf = (events: EventLog) => events.all().flatMap((r, seq) => (r.kind === "law" ? [{ seq, r }] : []));

test("a start on a log begun under v0.4.0 says in the log that from there on v0.4.1 holds, once, and under which choices", () => {
  const events = begunUnder040();
  start(events, undefined, cycles(said(0)));
  assert.equal(lawsOf(events).length, 0, "a fresh log declares its law in its first record");
  const old = events.size();
  start(events, [SCRIBE], cycles(said(2)));
  start(events, [SCRIBE], cycles(said(3)));
  const [law, ...more] = lawsOf(events);
  assert.equal(more.length, 0);
  assert.deepEqual([law!.r.from, law!.r.protocol, law!.r.schemaVersion], ["0.4.0", "0.4.1", 7]);
  assert.ok("tagF_recordingKept" in law!.r.decisions);
  assert.ok(events.all().slice(old, law!.seq).every((r) => r.kind === "gap"), "nothing but the gap is written before it");
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(law!.r)), law!.r);
});

test("each stretch of a log is judged by its own version: what v0.4.1 asks is not asked of what v0.4.0 wrote", () => {
  // The same fault, before the change of law or after it: a conversion with no record that says so.
  const run = (faulty: number): EventLog => {
    const events = begunUnder040();
    const silent: EventLog = { ...events, append: (r) => (r.kind === "activity" && r.activityKind === "conversion" && r.cycleMark === faulty ? undefined : events.append(r)) as never };
    const d = start(silent, [SCRIBE], cycles(said(1, kept(0)), said(3, kept(2))));
    d.step();
    const { protocol, schemaVersion, decisions } = collectManifest(2);
    assert.equal(store(events).claims.some((c) => c.claim.includes("v0.4.1")), false);
    events.append(recordLaw("0.4.0", protocol, schemaVersion, decisions, 2));
    d.step();
    return events;
  };
  const before = run(0);
  assert.notEqual(store(before).verdict, "fail", store(before).detail);
  assert.ok(store(before).claims.some((c) => c.claim.includes("v0.4.1")), "and it is asked of what came after");
  assert.match(store(run(1)).detail, /signal-1-0 entered as a conversion and no record says/);

  const report = checkConformance(before);
  assert.deepEqual(report.law, { protocol: "0.4.0", schemaVersion: 6, beforeContent: false, later: [{ protocol: "0.4.1", schemaVersion: 7, from: lawsOf(before)[0]!.seq }] });
  assert.match(renderConformance(report), /protocol 0\.4\.0, schema 6; and under protocol 0\.4\.1, schema 7, from record #\d+ on/);
});
