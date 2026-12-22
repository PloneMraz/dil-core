/**
 * After the host goes down and comes up, what the agent keeps of what it saw is
 * still the data it was (protocol §9): an expectation made of an observation of
 * before names its datum, which is scarred where it fails, and what is written
 * from such observations says so.
 */

import { fixtureBackup } from "./fixture-backup.js";
import { fixtureHeld } from "../mind/fixture-held.js";
import { FIXTURE_KEY } from "../store/fixture-key.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { openHostStore } from "./host-store.js";
import type { HostDeclaration } from "../host/declaration.js";
import { createCycle, type DriverState, type Layers } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import type { Silence } from "../loop/layers/silence.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import type { ExpectationActivity, LogRecord } from "../store/resist-event.js";
import { checkConformance } from "../conformance/checker.js";
import { fixtureModel } from "../mind/fixture-model.js";
import { createMind } from "../mind/mind.js";

const hostAt = (root: string): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
});

const layersWith = (predict: PredictRule): Layers => ({
  t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
  t5: createT5({ predict: fixtureHeld(predict) }), t6: createT6(), t7: createT7(), t8: createT8(),
});

const weather = (value: unknown) => ({ signals: [{ source_id: "ch", raw_payload: { entity: "weather", value }, t: 1 }], changes: [] });

/** One life of the host: up, some cycles, down. */
function life(root: string, predict: PredictRule, values: readonly unknown[]): void {
  const daemon = createDaemon({
    host: hostAt(root),
    source: scriptedSource(values.map(weather)),
    layers: layersWith(predict),
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  daemon.run();
  daemon.stop();
}

const weatherLines = (log: readonly LogRecord[]) =>
  log.filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.entity === "weather");

test("the host goes down and comes up: what was seen before is still the data it was", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-restart-units-"));
  // Built from everything it is shown, what it saw before among it.
  const model = (): PredictRule => (id, window, observed, contribute, ask, write) => {
    const last = window.at(-1) ?? observed;
    if (id === "weather" && JSON.stringify(last.content) !== JSON.stringify(observed.content)) {
      write({ payload: "it changed", open: { domain: "d", kind: "k", source: "s" }, builtFrom: [...window, observed] });
    }
    return persistence(id, window, observed, contribute, ask, write);
  };
  life(root, model(), ["sun", "sun"]);
  life(root, model(), ["rain"]); // the first return of the second life differs
  life(root, model(), ["sun"]); // and the first of a third

  const { events, close } = openHostStore(hostAt(root));
  const log = [...events.all()];
  const lines = weatherLines(log);
  assert.deepEqual(lines.map((l) => l.delta), [1, 0, 1, 1], "the first of all, never met; not the first of each life");
  assert.equal(lines[0]!.heldBy, undefined, "nothing was held of it");
  const before = lines.slice(1).map((l) => l.heldBy?.[0]);
  assert.ok(before.every((id) => id !== undefined), "each expectation names the observation it repeats");
  for (const l of lines.slice(2)) {
    assert.ok(log.some((r) => r.kind === "scar" && r.datumId === l.heldBy![0] && r.anchor.cycle === l.cycleMark), "and it bears the scar");
  }
  const written = log.flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.written ?? []) : []));
  assert.deepEqual(written.map((w) => w.builtFrom.length), [3, 4], "two observations of the life before, or three over two lives, and the one that differed");
  const c6 = checkConformance(events).results.find((r) => r.id === "6")!;
  assert.notEqual(c6.verdict, "fail", c6.detail);
  close();
  fs.rmSync(root, { recursive: true, force: true });
});

test("what the agent learned is there after its host was down, whatever model thinks then", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-restart-learned-"));
  life(root, createMind(fixtureModel()).rule, ["sun", "rain", "sun", "rain", "sun", "rain"]);
  // It came down after rain. This model suggests nothing: what is expected now is what was learned then.
  life(root, createMind({ repeats: () => [] }).rule, ["sun", "rain", "sun"]);
  const { events, close } = openHostStore(hostAt(root));
  const since = weatherLines([...events.all()]).slice(-3);
  assert.deepEqual(since.map((l) => [l.delta, l.unforeseen ?? false]), [[0, false], [0, false], [0, false]]);
  assert.ok(since.every((l) => l.heldBy!.length > 0), "by data of the life before");
  assert.equal(checkConformance(events).results.filter((r) => r.verdict === "fail").length, 0);
  close();
  fs.rmSync(root, { recursive: true, force: true });
});

test("what fell silent, and was not told before the host went down, is still the datum that was expected", () => {
  const data = createDataStore();
  const events = createEventLog();
  let t = 0;
  const cycle = (layers: Layers, resume?: DriverState) =>
    createCycle({ layers, glob: createGlobMod({}, 0), data, events, initialEmission: { action: "boot" }, now: () => ++t, ...(resume ? { resume } : {}) });
  const heard: Silence[] = [];
  const rule = (): PredictRule =>
    Object.assign(((...a) => persistence(...a)) as PredictRule, {
      onSilence: (silences, means) => {
        heard.push(...silences);
        means.write({ payload: "it is gone", open: { domain: "d", kind: "k", source: "s" }, builtFrom: silences.flatMap((s) => (s.entity_id === "weather" ? [s.predicted!] : [])) });
      },
    } satisfies Pick<PredictRule, "onSilence">);
  const first = layersWith(rule());
  const a = cycle(first);
  a.run(weather("sun"));
  a.run(weather("sun"));
  a.run({ signals: [], changes: [] }); // silent: to be told in the next cycle
  const kept = JSON.parse(JSON.stringify({ driver: a.snapshot(), t5: first.t5, t7: first.t7 }, (k, v: unknown) =>
    (k === "t5" || k === "t7") ? (v as { snapshot(): unknown }).snapshot() : v)) as { driver: DriverState; t5: unknown; t7: unknown };

  const second = layersWith(rule());
  for (const k of ["t5", "t7"] as const) (second[k] as unknown as { restore(s: unknown): void }).restore(kept[k]);
  const b = cycle(second, kept.driver);
  const at = b.cycleCount();
  b.run({ signals: [], changes: [] });
  assert.ok(heard.some((s) => s.entity_id === "weather"));
  const seal = events.all().find((r) => r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.cycle === at)!;
  assert.ok(seal.kind === "activity" && seal.activityKind === "cycle-seal");
  assert.deepEqual(seal.activity.written?.map((w) => w.builtFrom), [["signal-0-0"]]);
});
