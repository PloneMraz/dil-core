/**
 * Smoke test — the genesis manifest (the run's DECIDE@IMPL constitution, §9, §8.5).
 *
 * Checks: the collector captures the declared constitution; the daemon writes the
 * manifest as the FIRST [event] record on a fresh log; a resumed (non-empty)
 * durable log gets no second manifest; and a manifest record does not break the
 * §13.6 store-well-formedness check.
 */

import { fixtureBackup } from "./fixture-backup.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon, type DaemonDeps } from "./daemon.js";
import { collectManifest } from "./manifest.js";
import * as loopDecisions from "../loop/decisions.js";
import * as mindDecisions from "../mind/decisions.js";
import * as preconditionDecisions from "../precondition/decisions.js";
import * as storeDecisions from "../store/decisions.js";
import * as runtimeDecisions from "./decisions.js";
import * as conformanceDecisions from "../conformance/decisions.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1 } from "../loop/layers/t1.js";
import { createT2 } from "../loop/layers/t2.js";
import { createT3 } from "../loop/layers/t3.js";
import { createT4 } from "../loop/layers/t4.js";
import { createT5, namedRule } from "../loop/layers/t5.js";
import { recollecting } from "../loop/recollection.js";
import { createMind } from "../mind/mind.js";
import { standingModel } from "../mind/models/standing.js";
import { createT6 } from "../loop/layers/t6.js";
import { createT7 } from "../loop/layers/t7.js";
import { createT8 } from "../loop/layers/t8.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import { readLogRecords } from "../store/event-sink.js";
import { layoutFor } from "../store/substrate.js";
import { checkConformance } from "../conformance/checker.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput } from "../loop/cycle.js";

const baseHost: HostDeclaration = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
};
const sig = (entity: string, value: unknown) => ({ source_id: "ch", raw_payload: { entity, value }, t: 1 });
const oneCycle: HostCycleInput[] = [{ signals: [sig("weather", "sun")], changes: [] }];
const layers = () => ({
  t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
  t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
});

test("collectManifest captures the declared DECIDE@IMPL constitution", () => {
  const m = collectManifest(1);
  assert.equal(m.kind, "manifest");
  assert.equal(m.protocol, "0.4.1");
  assert.equal(m.schemaVersion, 7);
  // a representative slice of the constitution — the values a third party needs
  // to re-appraise the trace under the very constants that governed it
  for (const key of ["tagB_thresholds", "tagC_appraisalAnchor", "tagD_modeBSource", "tagE_reflection", "tagH_forwardBuilding", "diversity"]) {
    assert.ok(key in m.decisions, `manifest carries ${key}`);
  }
  assert.deepEqual(
    (m.decisions as Record<string, unknown>).tagB_thresholds,
    { MATCHING_WINDOW: 8, STABILITY_THRESHOLD: 3, BASELINE_WINDOW: 16, SUFFICIENT_RECURRENCE: 3, RECORD_SCAN: 4096 },
  );
});

test("every choice a decisions file declares is in the manifest, by name and value (Plone, 2026-11-19)", () => {
  const decisions = collectManifest(1).decisions as Record<string, unknown>;
  // Where each declared name sits in the manifest: under its own name, at any depth…
  const byName = new Map<string, unknown>();
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return;
    for (const [k, x] of Object.entries(v)) {
      byName.set(k, x);
      walk(x);
    }
  };
  walk(decisions);
  // …or under a name of the manifest's own, said here once.
  const at = (path: string): unknown => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], decisions);
  const renamed: Record<string, string> = {
    APPRAISAL_ANCHOR_KIND: "tagC_appraisalAnchor.kind", APPRAISAL_ANCHOR_ID: "tagC_appraisalAnchor.id",
    MODE_B_SOURCE: "tagD_modeBSource", REFLECTION_MECHANISM: "tagE_reflection",
    STORE_REPRESENTATION: "tagF_storeRepresentation", ENTRY_CONTENT: "tagF_entryContent", RECORDING_KEPT: "tagF_recordingKept", STORE_ENCRYPTION: "tagF_storeEncryption",
    INDEX_KEYS: "tagF_index", STORE_SCOPE: "tagF_storeScope", CONTEXT_ANCHOR_DEPTH: "tagG_contextAnchorDepth",
    DIVERSITY_WINDOW: "diversity.window", MIN_DIVERSITY_SOURCES: "diversity.minSources",
    CONFORMANCE_DIVERSITY_WINDOW: "conformanceDiversity.window", CONFORMANCE_MIN_DISTINCT_SOURCES: "conformanceDiversity.minSources",
  };
  // What is not a choice: names and lists the protocol fixes, the keeper's door (every start records it
  // among its channels), the boundary of the versioned chain and the version itself (the manifest's own
  // `schemaVersion`), a probe marker's prefix.
  const notChoices = new Set(["OWN_CHANNEL", "OWN_ACTIONS", "MAX_RECOVER_DELEGATES", "SCHEMA_VERSIONED_SINCE", "SCHEMA_VERSION", "PROBE_NONCE_PREFIX"]);
  const missing: string[] = [];
  for (const [ring, mod] of Object.entries({ loopDecisions, mindDecisions, preconditionDecisions, storeDecisions, runtimeDecisions, conformanceDecisions })) {
    for (const [name, value] of Object.entries(mod)) {
      if (typeof value === "function" || notChoices.has(name)) continue;
      const where = renamed[name];
      if (where === undefined && !byName.has(name)) {
        missing.push(`${ring}.${name}`);
        continue;
      }
      assert.deepEqual(where !== undefined ? at(where) : byName.get(name), value, `${ring}.${name} as it is declared`);
    }
  }
  assert.deepEqual(missing, [], "every declared choice reaches the log's first record");
});

test("the daemon writes the manifest as the first [event] record on a fresh log", () => {
  const events = createEventLog();
  const deps: DaemonDeps = {
    host: baseHost,
    source: scriptedSource(oneCycle),
    layers: layers(),
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  };
  const daemon = createDaemon(deps);
  daemon.start();
  const recs = events.all();
  assert.equal(recs[0]!.kind, "manifest", "the constitution is the first line");
  assert.equal(recs.filter((r) => r.kind === "manifest").length, 1, "exactly one manifest");
});

test("a manifest record does not break §13.6 store well-formedness", () => {
  const events = createEventLog();
  const daemon = createDaemon({
    host: baseHost,
    source: scriptedSource([
      { signals: [sig("weather", "sun")], changes: [] },
      { signals: [sig("weather", "rain")], changes: [] },
    ]),
    layers: layers(),
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  const gate = daemon.start();
  daemon.run();
  const store = checkConformance(events, { gate }).results.find((r) => r.id === "6")!;
  assert.notEqual(store.verdict, "fail"); // the manifest is well-formed metadata
});

test("a resumed (non-empty) durable log gets no second manifest — genesis is once", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-manifest-"));
  try {
    const mk = () =>
      createDaemon({
        host: { ...baseHost, store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) } },
        source: scriptedSource(oneCycle),
        layers: layers(),
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
      });
    const d1 = mk(); d1.start(); d1.run(); d1.close();
    const d2 = mk(); d2.start(); d2.run(); d2.close(); // resume the same durable store

    const recs = readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
    assert.equal(recs.filter((r) => r.kind === "manifest").length, 1, "written once at genesis, never on resume");
    assert.equal(recs[0]!.kind, "manifest");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the log says the values the run was under where its builder set them otherwise: the manifest at genesis, each gap from its start (Plone, 2026-11-19)", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-in-effect-"));
  try {
    const mk = (commitEvery: number, window: number) =>
      createDaemon({
        host: { ...baseHost, store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) } },
        source: scriptedSource(oneCycle),
        layers: { ...layers(), t2: createT2({ window }) },
        glob: createGlobMod({ appraisalGain: 1 }, 0, 0.25),
        initialEmission: { action: "boot" },
        commitEvery,
        segments: { maxSegmentBytes: 1_000_000 },
      });
    const d1 = mk(7, 4); d1.start(); d1.run(); d1.close();
    const d2 = mk(11, 4); d2.start(); d2.run(); d2.close();

    const recs = readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
    const decisions = (recs[0] as { decisions: Record<string, Record<string, unknown>> }).decisions;
    assert.equal(decisions.tagB_thresholds!.MATCHING_WINDOW, 4, "the value in effect stands in its place");
    assert.equal(decisions.commit!.COMMIT_EVERY, 7);
    assert.equal(decisions.globMod!.FIELD_CARRY, 0.25);
    assert.equal(decisions.tagF_eventLog!.MAX_SEGMENT_BYTES, 1_000_000);
    assert.deepEqual(decisions.overridden, {
      MATCHING_WINDOW: { declared: 8, inEffect: 4 },
      FIELD_CARRY: { declared: 0, inEffect: 0.25 },
      COMMIT_EVERY: { declared: storeDecisions.COMMIT_EVERY, inEffect: 7 },
      MAX_SEGMENT_BYTES: { declared: 64 * 1024 * 1024, inEffect: 1_000_000 },
    }, "and each set otherwise is named, with what was declared");
    const gap = recs.find((r) => r.kind === "gap") as { inEffect?: Record<string, unknown> } | undefined;
    assert.equal(gap?.inEffect?.COMMIT_EVERY, 11, "a later start says what it runs under from there");
    assert.equal(gap?.inEffect?.MATCHING_WINDOW, 4);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a run under the declared values names none overridden", () => {
  const events = createEventLog();
  createDaemon({ host: baseHost, source: scriptedSource(oneCycle), layers: layers(), glob: createGlobMod({}, 0), data: createDataStore(), events, initialEmission: { action: "boot" } }).start();
  assert.equal("overridden" in (events.all()[0] as { decisions: object }).decisions, false);
});

test("the manifest holds in the log as it was made: nothing in it that JSON cannot carry (an Infinity would read back as null)", () => {
  const d = collectManifest(1).decisions;
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
});

test("the law the expectations were built by is the one the run was under, in words: a rule unnamed is said to be so (Plone, 2026-11-19)", () => {
  const lawIn = (t5: ReturnType<typeof createT5>, t7 = createT7()) => {
    const events = createEventLog();
    createDaemon({ host: baseHost, source: scriptedSource(oneCycle), layers: { ...layers(), t5, t7 }, glob: createGlobMod({}, 0), data: createDataStore(), events, initialEmission: { action: "boot" } }).start();
    return (events.all()[0] as { decisions: Record<string, Record<string, unknown>> }).decisions;
  };
  assert.equal(lawIn(createT5()).loopLaws!.EXPECTATION_UPDATE_LAW, loopDecisions.EXPECTATION_UPDATE_LAW, "the reference law, by its declaration");
  const unnamed = lawIn(createT5({ predict: (_e, w, o) => (w.length > 0 ? w[0]! : o) }));
  assert.match(String(unnamed.loopLaws!.EXPECTATION_UPDATE_LAW), /did not name/, "never the reference law's words for a rule that is not it");
  assert.deepEqual(Object.keys(unnamed.overridden ?? {}), ["EXPECTATION_UPDATE_LAW"]);
  assert.equal(lawIn(createT5({ predict: namedRule("the first value, for ever", (_e, w, o) => (w.length > 0 ? w[0]! : o)) })).loopLaws!.EXPECTATION_UPDATE_LAW, "the first value, for ever");
  assert.equal(lawIn(createT5({ predict: (_e, _w, o) => o, law: "said by its builder" })).loopLaws!.EXPECTATION_UPDATE_LAW, "said by its builder");
  assert.match(String(lawIn(createT5({ predict: recollecting() })).loopLaws!.EXPECTATION_UPDATE_LAW), /^recollection: .*else persistence/);
  assert.match(String(lawIn(createT5({ predict: createMind(standingModel).rule })).loopLaws!.EXPECTATION_UPDATE_LAW), /^the mind .*the standing model/);
  // T7's span, declared, and said in a word the log can hold.
  const spans = lawIn(createT5(), createT7({ attentionSpan: 5, minObservationsToExpect: 2 }));
  assert.deepEqual([spans.tagB_layers!.T7_ATTENTION_SPAN, spans.tagB_layers!.T7_MIN_SEEN], [5, 2]);
  assert.equal(lawIn(createT5()).tagB_layers!.T7_ATTENTION_SPAN, "unbounded");
});
