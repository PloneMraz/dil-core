/**
 * What may stop while the loop runs (protocol v0.4.0 §6.5).
 *
 * "The loop runs for as long as the host has power. Three parts MAY each stop
 * without stopping it: sensing, the mind, and the effector."
 */

import { fixtureBackup } from "./fixture-backup.js";
import { FIXTURE_KEY } from "../store/fixture-key.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon } from "./daemon.js";
import { scriptedSource } from "./host-source.js";
import { createGlobMod } from "../loop/glob-mod.js";
import {
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
} from "../loop/layers/index.js";
import { persistence, type PredictRule } from "../loop/layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { checkConformance } from "../conformance/checker.js";
import type {
  CycleSealActivity, EmissionActivity, EntryActivity, EventRecord, ExpectationActivity, PartRecord,
} from "../store/resist-event.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { HostCycleInput } from "../loop/cycle.js";

const host: HostDeclaration = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
};

const sig = (entity: string, value: unknown) => ({ source_id: "ch", raw_payload: { entity, value }, t: 1 });

/** Weather every cycle, alternating; a tide that returns for the first four cycles and then falls silent. */
function region(cycles: number): HostCycleInput[] {
  return Array.from({ length: cycles }, (_, i) => ({
    signals: [sig("weather", i % 2 ? "rain" : "sun"), ...(i < 4 ? [sig("tide", "high")] : [])],
    changes: [],
  }));
}

function make(cycles: number, rule?: PredictRule) {
  const events = createEventLog();
  const source = scriptedSource(region(cycles));
  const daemon = createDaemon({
    host,
    source,
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5(rule ? { predict: rule } : {}), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  return { daemon, events, source };
}

const seals = (events: EventLog) =>
  events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal");
const emissionsAt = (events: EventLog, cycle: number) =>
  events.all().filter((r): r is EmissionActivity => r.kind === "activity" && r.activityKind === "emission" && r.cycleMark === cycle);
const absencesAt = (events: EventLog, cycle: number) =>
  events.all().filter((r): r is EventRecord => r.kind === "scar" && r.event.mismatch_kind === "absence" && r.anchor.cycle === cycle);
const loopVerdict = (events: EventLog) => checkConformance(events).results.find((r) => r.id === "3")!;

test("with everything running, the tide that falls silent is an absence, and scars", () => {
  const { daemon, events } = make(7);
  daemon.run();
  assert.ok(absencesAt(events, 4).length > 0, "the control: a return that could come and did not");
  assert.ok(seals(events).every((s) => s.activity.stopped === undefined), "no seal says a part was stopped");
  assert.ok(!loopVerdict(events).claims.some((c) => c.claim.includes("§6.5")), "and the checker has nothing to ask of it");
});

test("the effector stopped: the loop runs, what it emits is recorded as withheld and not delivered", () => {
  const { daemon, events, source } = make(7);
  daemon.run(3); // cycles 0–2, all parts running
  const deliveredBefore = source.delivered.length;
  daemon.setPart("effector", false);
  daemon.run(2); // cycles 3–4, the effector stopped
  assert.equal(daemon.cyclesRun(), 5, "the loop was not stopped");
  assert.equal(source.delivered.length, deliveredBefore, "nothing reached the region");
  for (const c of [3, 4]) {
    const out = emissionsAt(events, c);
    assert.ok(out.length > 0 && out.every((e) => e.withheld === true), `cycle ${c}: emitted, and recorded as withheld`);
    assert.deepEqual(seals(events)[c]!.activity.stopped, ["effector"]);
    assert.notEqual(seals(events)[c]!.activity.emitted, null, "the mind still commanded");
  }
  assert.equal(daemon.lastResult()!.withheld, true);

  // The tide falls silent at cycle 4 — the cycle after an emission that did not
  // go out. A return that could not come is not an absence: no scar is made of it.
  assert.equal(absencesAt(events, 4).length, 0);
  // What does arrive still collides: the weather changed, and that is a scar.
  assert.ok(events.all().some((r) => r.kind === "scar" && r.anchor.cycle === 4 && r.event.mismatch_kind === "value-mismatch"));

  daemon.setPart("effector", true);
  daemon.run(); // cycles 5–6
  assert.equal(absencesAt(events, 5).length, 0, "the cycle after the last withheld emission owes no return either");
  assert.ok(absencesAt(events, 6).length > 0, "from then on a silence is an absence again");
  assert.equal(emissionsAt(events, 5).some((e) => e.withheld), false);
  assert.ok(source.delivered.length > deliveredBefore);

  const parts = events.all().filter((r): r is PartRecord => r.kind === "part");
  assert.deepEqual(parts.map((p) => [p.part, p.running, p.cycle]), [["effector", false, 3], ["effector", true, 5]]);
  const c3 = loopVerdict(events);
  assert.notEqual(c3.verdict, "fail", c3.detail);
  assert.ok(c3.claims.filter((c) => c.claim.includes("§6.5")).every((c) => c.verdict === "pass"));
});

test("the mind stopped: what arrives is admitted and recorded; nothing expects, nothing is emitted", () => {
  let asked = 0;
  const rule: PredictRule = (...args) => {
    asked += 1;
    return persistence(...args);
  };
  const { daemon, events, source } = make(8, rule);
  daemon.run(2); // cycles 0–1
  const askedBefore = asked;
  const deliveredBefore = source.delivered.length;
  daemon.setPart("mind", false);
  daemon.run(3); // cycles 2–4
  assert.equal(daemon.cyclesRun(), 5, "the loop was not stopped");
  assert.equal(asked, askedBefore, "no rule was asked — not the mind's, and no other in its place");
  assert.equal(source.delivered.length, deliveredBefore);
  for (const c of [2, 3, 4]) {
    assert.deepEqual(seals(events)[c]!.activity.stopped, ["mind"]);
    assert.equal(seals(events)[c]!.activity.emitted, null, "nothing commanded an emission");
    assert.equal(emissionsAt(events, c).length, 0);
    assert.equal(events.all().filter((r) => r.kind === "activity" && r.activityKind === "expectation" && r.cycleMark === c).length, 0);
    assert.equal(events.all().filter((r) => r.kind === "scar" && r.anchor.cycle === c).length, 0, "no expectation, so no collision");
    // What arrived was still admitted through the gate, with its content, and ran every layer.
    const entered = events.all().filter((r): r is EntryActivity => r.kind === "activity" && r.activityKind === "entry" && r.cycleMark === c);
    assert.ok(entered.some((e) => (e.datum.payload as { entity?: string }).entity === "weather"));
  }
  assert.equal(daemon.lastResult()!.response, null);

  // The mind runs again: it finds what arrived while it was stopped accrued as
  // what arrived — the weather's recurrence went on counting.
  daemon.setPart("mind", true);
  daemon.run();
  assert.ok(asked > askedBefore);
  const weather = events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.entity === "weather");
  assert.deepEqual(weather.map((x) => [x.cycleMark, x.recurrence]), [[0, 0], [1, 1], [5, 5], [6, 6], [7, 7]]);
  assert.equal(absencesAt(events, 5).length, 0, "the first cycle after owes no return: nothing was emitted before it");

  const c3 = loopVerdict(events);
  assert.notEqual(c3.verdict, "fail", c3.detail);
  assert.ok(c3.claims.filter((c) => c.claim.includes("§6.5")).every((c) => c.verdict === "pass"));
});

test("sensing stopped: no signal is taken in; the loop waits, and is not stopped", () => {
  const { daemon, events } = make(6);
  daemon.run(2);
  daemon.setPart("sensing", false);
  assert.equal(daemon.step(), false, "the source has more, and none of it is taken");
  daemon.run();
  assert.equal(daemon.cyclesRun(), 2);
  assert.equal(daemon.isRunning(), true, "its next cycle has simply not yet occurred");
  daemon.setPart("sensing", true);
  daemon.run();
  assert.equal(daemon.cyclesRun(), 6);
  assert.deepEqual(
    events.all().filter((r): r is PartRecord => r.kind === "part").map((p) => [p.part, p.running]),
    [["sensing", false], ["sensing", true]],
  );
});

test("a part stopped before the host went down is stopped when it comes up", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-parts-"));
  try {
    const onDisk = (cycles: number) =>
      createDaemon({
        host: { ...host, store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) } },
        source: scriptedSource(region(cycles)),
        layers: {
          t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
          t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
        },
        glob: createGlobMod({ appraisalGain: 1 }, 0),
        initialEmission: { action: "boot" },
      });
    const a = onDisk(4);
    a.start();
    a.run(2);
    a.setPart("effector", false);
    a.run(1); // a cycle sealed with the effector stopped
    a.setPart("mind", false); // and a change after the last seal
    a.close();

    const b = onDisk(2);
    assert.deepEqual(b.parts(), { sensing: true, mind: true, effector: true }, "before it starts it knows nothing");
    b.start();
    assert.deepEqual(b.parts(), { sensing: true, mind: false, effector: false });
    b.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ── Which returns could not come is the host's to say, channel by channel (2026-11-11) ──

test("with the effector stopped, a channel that returns of itself still owes its return; one that answers does not", () => {
  const two: HostDeclaration = {
    ...host,
    channels: [
      { id: "feed", canReturn: true, returnsOfItself: true }, // a bulletin, sent whatever the agent does
      { id: "ask", canReturn: true }, // an answer, sent when the agent asks
    ],
  };
  const on = (channel: string, entity: string, value: unknown) => ({ source_id: channel, raw_payload: { entity, value }, t: 1 });
  // Both return for four cycles and then fall silent together; a clock keeps the cycles turning.
  const inputs: HostCycleInput[] = Array.from({ length: 7 }, (_, i) => ({
    signals: [on("feed", "clock", i), ...(i < 4 ? [on("feed", "bulletin", "fair"), on("ask", "answer", "yes")] : [])],
    changes: [],
  }));
  const events = createEventLog();
  const daemon = createDaemon({
    host: two,
    source: scriptedSource(inputs),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    data: createDataStore(),
    events,
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  daemon.run(3);
  daemon.setPart("effector", false);
  daemon.run(2); // cycles 3–4: at 4 both are silent, and no return is owed

  const readings = events.all().filter((r) => r.kind === "activity" && r.activityKind === "resistance-reading" && r.cycleMark === 4);
  assert.deepEqual(
    readings.map((r) => [(r as { entity: string }).entity, (r as { channel?: string }).channel]),
    [["bulletin", "feed"]],
    "the bulletin's silence is an absence; the answer's is the agent's own held hand",
  );
  assert.equal(absencesAt(events, 4).length, 2, "one absence: the cycle's scar, and that of the observation that was expected again");

  const c3 = loopVerdict(events);
  assert.notEqual(c3.verdict, "fail", c3.detail);

  // The checker reads the declaration from the log's first record: an absence on
  // the channel that answers, in that cycle, would be a scar made of nothing.
  const forged = createEventLog();
  for (const r of events.all()) {
    forged.append(r.kind === "activity" && r.activityKind === "resistance-reading" && r.cycleMark === 4 ? { ...r, entity: "answer", channel: "ask" } : r);
  }
  assert.equal(loopVerdict(forged).verdict, "fail");
  assert.match(loopVerdict(forged).detail, /absence of answer was made a scar though no return was owed/);
});
