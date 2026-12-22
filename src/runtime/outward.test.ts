/**
 * What leaves the store (protocol v0.4.0 §4, §9): "The content of the store
 * leaves the agent by emission only, and every emission is recorded. The host
 * MUST declare every outward channel it has … An implementation MUST NOT send
 * content of the store out by a channel the host has not declared."
 */

import { test } from "node:test";
import { fixtureHeld } from "../mind/fixture-held.js";
import assert from "node:assert/strict";

import { createDaemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { recordEmission, type EmissionActivity, type GapRecord, type ManifestRecord } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import { isOutsideHost, type HostDeclaration } from "../host/declaration.js";

const REGION = { id: "wire", kind: "region", to: "the weather service" };
const ARCHIVE = { id: "archive", kind: "archive", to: "a place for closed stretches of the log" };
const MODEL = { id: "model", kind: "model", to: "https://models.example/v1" };

const host = (outward: HostDeclaration["outward"]): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward,
  resilience: { wipesStateOnMismatch: false },
});

/** A mind that asks its own store once: an emission that leaves nothing. */
const askingOnce = (): PredictRule => {
  let asked = false;
  return (entityId, window, observed, contribute, ask, write) => {
    if (!asked) {
      asked = true;
      ask({ kind: "text" });
    }
    return persistence(entityId, window, observed, contribute, ask, write);
  };
};

function run(events: EventLog, declared: HostDeclaration["outward"], cycles: number) {
  const daemon = createDaemon({
    host: host(declared),
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({
      signals: [{ source_id: "ch", raw_payload: { entity: "weather", value: i % 2 ? "rain" : "sun" }, t: i }],
      changes: [],
    }))),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: fixtureHeld(askingOnce()) }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  daemon.run();
}

const emissions = (events: EventLog) =>
  events.all().filter((r): r is EmissionActivity => r.kind === "activity" && r.activityKind === "emission");
const store6 = (events: EventLog) => checkConformance(events).results.find((r) => r.id === "6")!;

test("the log's first record says what the host declared can leave it, and each restart says it again", () => {
  const events = createEventLog();
  run(events, [REGION], 2);
  const manifest = events.all()[0] as ManifestRecord;
  assert.deepEqual(manifest.outward, [REGION]);

  run(events, [REGION, ARCHIVE], 2); // the host comes up again, with another way out
  const gap = events.all().find((r): r is GapRecord => r.kind === "gap")!;
  assert.deepEqual(gap.outward, [REGION, ARCHIVE], "the declaration that holds from this start");
});

test("an emission for the region names the channel it left by; one to the agent's own store names none", () => {
  const events = createEventLog();
  run(events, [REGION], 3);
  const out = emissions(events);
  const toStore = out.filter((e) => (e.action as { kind?: string }).kind === "query");
  assert.equal(toStore.length, 1, "the mind asked its store once");
  assert.equal(toStore[0]!.via, undefined, "what goes to the store leaves nothing");
  const toRegion = out.filter((e) => (e.action as { kind?: string }).kind !== "query");
  assert.ok(toRegion.length >= 3);
  assert.ok(toRegion.every((e) => e.via === "wire"));

  const c6 = store6(events);
  assert.notEqual(c6.verdict, "fail", c6.detail);
  assert.equal(c6.claims.find((c) => c.claim.includes("outward channel"))!.verdict, "pass");
});

test("an emission by a channel the host had not declared is caught from the trace", () => {
  const events = createEventLog();
  run(events, [REGION], 2);
  events.append(recordEmission("cycle-1", 1, 8, { kind: "respond" }, 1, false, "back-door"));
  const c6 = store6(events);
  assert.equal(c6.verdict, "fail");
  assert.match(c6.detail, /"back-door", a channel the host had not declared/);

  const unnamed = createEventLog();
  run(unnamed, [REGION], 2);
  unnamed.append(recordEmission("cycle-1", 1, 8, { kind: "respond" }, 1));
  assert.match(store6(unnamed).detail, /by no named channel/);
});

test("an address is inside the host only on the host itself", () => {
  assert.equal(isOutsideHost("http://127.0.0.1:8080/v1"), false);
  assert.equal(isOutsideHost("http://localhost:11434/v1"), false);
  assert.equal(isOutsideHost("http://[::1]:8080/v1"), false);
  assert.equal(isOutsideHost("https://models.example/v1"), true);
  assert.equal(isOutsideHost("http://192.168.1.20:8080/v1"), true, "another machine on the network is not the host");
  assert.equal(isOutsideHost("not an address"), true);
});

// ── No model outside the host (v0.4.1 §9) ──

import { checkPrecondition } from "../precondition/gate.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { recordExchange, type LogRecord } from "../store/resist-event.js";

const SENT = [{ role: "user", content: "what the store holds" }];
const sentTo = (to: string, via?: string) =>
  recordExchange("cycle-1", 1, 5, { to, model: "m", ...(via !== undefined ? { via } : {}), sent: SENT, returned: { ok: true } }, 1);

test("a host that declares a way out to a model does not start", () => {
  const g = checkPrecondition(host([REGION, MODEL]));
  assert.equal(g.outcome, "non-start");
  assert.match(g.checks.find((c) => c.id === "OUT")!.detail, /model leads to a model outside the host/);
});

test("what the mind sent a model outside the host is caught from the trace, by a named channel or none", () => {
  for (const line of [sentTo(MODEL.to, "model"), sentTo(MODEL.to), sentTo("http://192.168.1.20:8080/v1")]) {
    const events = createEventLog();
    run(events, [REGION], 2);
    events.append(line);
    assert.equal(store6(events).verdict, "fail");
    assert.match(checkConformance(events).results.find((r) => r.id === "6")!.claims.find((c) => c.claim.includes("inside its host"))!.verdict, /fail/);
  }
  const inside = createEventLog();
  run(inside, [REGION], 2);
  inside.append(sentTo("http://127.0.0.1:8080/v1"));
  assert.notEqual(store6(inside).verdict, "fail", "a model inside the host: nothing left it");
});

test("a log of v0.4.0, which let a model be rented, is still read and judged by its own law", () => {
  const under040 = (outward: HostDeclaration["outward"]): EventLog => {
    const whole = createEventLog();
    run(whole, [REGION], 2);
    const log = createEventLog();
    for (const r of whole.all()) log.append(r.kind === "manifest" ? ({ ...r, protocol: "0.4.0", schemaVersion: 6, outward } as LogRecord) : r);
    log.append(sentTo(MODEL.to, "model"));
    return log;
  };
  assert.notEqual(store6(under040([REGION, MODEL])).verdict, "fail", store6(under040([REGION, MODEL])).detail);
  assert.match(store6(under040([REGION])).detail, /something left by "model", a channel the host had not declared/);
  const line = sentTo(MODEL.to, "model");
  assert.deepEqual(deserializeEventRecord(serializeEventRecord(line)), line, "the channel it went by is kept");
});
