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
import { readLocalModels } from "../conformance/local-models.js";
import { checkConformance } from "../conformance/checker.js";
import { renderConformance } from "../conformance/render.js";
import { checkPrecondition } from "../precondition/gate.js";
import type { HostCycleInput } from "../loop/cycle.js";
import type { Signal } from "../loop/types.js";
import type { ConverterFaculty, HostDeclaration } from "../host/declaration.js";

const WIRE = { id: "wire", kind: "region", to: "the network" };
const FILTER: ConverterFaculty = { id: "filter", takes: "sound", gives: "sound", model: { name: "band-pass", version: "2" } };
const SCRIBE: ConverterFaculty = { id: "scribe", takes: "sound", gives: "text", model: { name: "a speech recognizer", weights: "a".repeat(64) } };
// Declared as a host might that keeps its converter's model elsewhere: the type has no place for it.
const RENTED = { id: "scribe", takes: "sound", gives: "text", model: { name: "a speech recognizer", rented: "stt-large" }, via: "hearing" } as unknown as ConverterFaculty;

const MODEL = { id: "model", kind: "model", to: "https://models.example/v1" };
const host = (converters?: readonly ConverterFaculty[], more: Partial<HostDeclaration> = {}): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ear", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [WIRE],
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
  start(events, [FILTER, SCRIBE], cycles(said(0))).run();
  assert.deepEqual((events.all()[0] as ManifestRecord).converters, [FILTER, SCRIBE]);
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
  refused([{ ...SCRIBE, model: { name: "m", version: "1", weights: "a".repeat(64) } }], /one of the two/);
  refused([{ ...SCRIBE, model: { name: "m", weights: "v3" } }], /sha256/);
  refused([RENTED], /has its model outside the host/);
  refused([{ ...SCRIBE, via: "hearing" }], /has its model outside the host/);
  refused([{ ...SCRIBE, model: { name: "m", rented: "x" } }], /has its model outside the host/);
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
  assert.deepEqual([made!.datumId, made!.from, made!.converter, made!.declared], ["signal-0-0", "recording-0-0", "scribe", true]);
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
  start(events, [FILTER, SCRIBE], cycles(said(2, taken))).run();
  assert.deepEqual(conversions(events).map((c) => [c.datumId, c.from, c.converter]), [
    ["conversion-0-0-0", "recording-0-0", "filter"],
    ["signal-0-0", "conversion-0-0-0", "scribe"],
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

test("a model outside the host, the mind's or a converter's, is caught from the log, whoever wrote it (§4, §9, §13)", () => {
  const whole = createEventLog();
  start(whole, [SCRIBE], cycles(said(0), said(1), said(2))).run();
  start(whole, [SCRIBE], cycles(said(3), said(4))).run();
  assert.deepEqual(readLocalModels(whole.all()), { asked: true });
  const claimed = checkConformance(whole).results.find((r) => r.id === "6")!.claims.find((c) => c.claim.includes("inside its host"))!;
  assert.equal(claimed.verdict, "pass");

  const starts = (r: LogRecord): boolean => r.kind === "manifest" || r.kind === "gap";
  const atSecond = (change: object) => altered(whole, (r) => (r.kind === "gap" ? ({ ...r, ...change } as LogRecord) : r));
  assert.match(readLocalModels(atSecond({ outward: [WIRE, MODEL] }).all()).defect!, /declares model, an outward channel to a model outside it/);
  assert.match(readLocalModels(atSecond({ converters: [RENTED] }).all()).defect!, /the converter scribe has its model outside the host/);
  const one = createEventLog();
  start(one, [SCRIBE], cycles(said(0), said(1))).run();
  const failed = store(altered(one, (r) => (r.kind === "manifest" ? { ...r, outward: [WIRE, MODEL] } : r)));
  assert.equal(failed.verdict, "fail");
  assert.match(failed.detail, /a model outside it/);

  // Under v0.4.0, which let a model be rented, it is not asked; where such a log is continued, it is asked from there on.
  const before = altered(whole, (r) => (r.kind === "manifest" ? { ...r, protocol: "0.4.0", schemaVersion: 6, outward: [WIRE, MODEL] } : starts(r) ? { ...r, outward: [WIRE, MODEL] } as LogRecord : r));
  assert.deepEqual(readLocalModels(before.all()), { asked: false });
  const manifest = whole.all()[0] as ManifestRecord;
  const gap = whole.all().find((r): r is GapRecord => r.kind === "gap")!;
  // The start that continues it writes its gap first, and then that the law has changed.
  const continued = (outward: GapRecord["outward"]) => [...before.all(), { ...gap, outward } as LogRecord, recordLaw("0.4.0", manifest.protocol, manifest.schemaVersion, manifest.decisions, 9)];
  assert.deepEqual(readLocalModels(continued([WIRE])), { asked: true }, "what v0.4.0 allowed stands");
  assert.match(readLocalModels(continued([WIRE, MODEL])).defect!, /declares model/);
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
