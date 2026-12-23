/**
 * Silence that was foreseen is no mismatch, and a return against it is (protocol §6.4,
 * "unless silence is what was predicted"): what the loop makes of it, whatever the rule.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type CycleDeps } from "./cycle.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./layers/index.js";
import type { PredictRule } from "./layers/t5.js";
import { checkConformance } from "../conformance/checker.js";
import { readForeseenSilences } from "../conformance/foreseen-silences.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog, type EventLog } from "../store/event-log.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import type { ExpectationActivity, LogRecord } from "../store/resist-event.js";

/** A rule that writes a thing it holds, and by that expects the tide not to come in these cycles. */
function region(quiet: readonly number[], more: Partial<CycleDeps> = {}, beside?: PredictRule) {
  const expects = (cycle: number): boolean => quiet.includes(cycle);
  const rule: PredictRule = Object.assign(
    ((entity, window, observed, _c, _a, write, _t, field) => {
      const cycle = field!.t;
      if (cycle === 0 && entity === "still") write({ payload: "the tide stays out", open: { domain: "d", kind: "k", source: "s" }, builtFrom: [] });
      if (entity === "tide" && expects(cycle)) return { predicted: "none", heldBy: ["written-0-0"] };
      return window.at(-1) ?? observed;
    }) as PredictRule,
    { notComing: ((_returned, { field }) => (expects(field.t) ? [{ of: "tide", heldBy: ["written-0-0"] }] : [])) as PredictRule["notComing"] },
  );
  const data = createDataStore();
  const events = createEventLog();
  let t = 0;
  const t5 = createT5({ predict: rule });
  if (beside !== undefined) t5.tryBeside!(beside);
  const cycle = createCycle({
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5, t6: createT6(), t7: createT7(), t8: createT8() },
    data, events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => ++t, ...more,
  });
  const step = (tide?: string) =>
    cycle.run({ signals: [["still", "here"], ...(tide !== undefined ? [["tide", tide]] : [])].map(([entity, value]) => ({ source_id: "ch", raw_payload: { entity, value }, t })), changes: [] });
  return { step, data, events };
}

const scars = (events: EventLog) => events.all().flatMap((r) => (r.kind === "scar" && r.anchor.cycle > 0 ? [[r.anchor.cycle, r.event.mismatch_kind, r.datumId ?? "the cycle's"]] : []));
const lines = (events: EventLog) => events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.silence === true);
const seals = (events: EventLog) => events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? [r.activity] : []));

test("a silence that was foreseen leaves no scar, and a line that says so and by what", () => {
  const { step, events, data } = region([2, 3]);
  step("in");
  step("in");
  step();
  const last = step();
  assert.deepEqual(scars(events), []);
  assert.equal(last.absences, 0);
  assert.deepEqual(lines(events).map((r) => [r.cycleMark, r.entity, r.delta, r.recurrence, r.heldBy]), [[2, "tide", 0, 2, ["written-0-0"]], [3, "tide", 0, 2, ["written-0-0"]]]);
  assert.equal(data.get("written-0-0")!.fixed.provenance, "running");
  const at = events.all().indexOf(lines(events)[0]!);
  assert.deepEqual(seals(events)[2]!.silent, [{ entity: "tide", foreseen: at }]);
});

test("its return is then the mismatch, held by what said it would not come; and what is demanded back after is what came", () => {
  const { step, events } = region([2]);
  step("in");
  step("in");
  step("in");
  assert.deepEqual(scars(events), [[2, "value-mismatch", "signal-2-1"], [2, "value-mismatch", "written-0-0"]]);
  const scar = events.all().find((r) => r.kind === "scar" && r.anchor.cycle === 2);
  assert.ok(scar?.kind === "scar" && (scar.event.expected as { expected: unknown }).expected === "silence");
  // Then it does not come, and nothing said so: an absence of what came, and no more the failing of what had said silence.
  step();
  const absence = events.all().find((r) => r.kind === "scar" && r.anchor.cycle === 3);
  assert.ok(absence?.kind === "scar" && absence.event.mismatch_kind === "absence" && JSON.stringify(absence.event.expected).includes('"in"'));
  const read = events.all().find((r) => r.kind === "activity" && r.activityKind === "resistance-reading" && r.cycleMark === 3);
  assert.ok(read?.kind === "activity" && read.activityKind === "resistance-reading" && read.heldBy === undefined);
});

test("what said it would not come, having failed, is in use again where it says so again and it does not", () => {
  const { step, data } = region([2, 3]);
  step("in");
  step("in");
  step("in");
  assert.equal(data.get("written-0-0")!.fixed.provenance, "scar");
  step();
  assert.equal(data.get("written-0-0")!.fixed.provenance, "running");
});

test("the loop's alertness is not raised by a silence it foresaw", () => {
  const alertness = (quiet: readonly number[]) => {
    const { step, events } = region(quiet);
    step("in");
    step("in");
    for (let i = 0; i < 4; i++) step();
    const last = events.all().at(-1)!;
    assert.ok(last.kind === "activity" && last.activityKind === "cycle-seal");
    return last.anchor.fieldState.alertness as number;
  };
  assert.ok(alertness([2, 3, 4, 5]) < alertness([]));
});

test("where no return is owed nothing is said to have been foreseen; with the mind stopped it is not asked", () => {
  for (const stopped of ["mind", "effector"] as const) {
    let runs = true;
    const { step, events } = region([3, 4], { parts: () => ({ sensing: true, mind: true, effector: true, [stopped]: runs }) });
    step("in");
    step("in");
    runs = false;
    step("in");
    step();
    assert.deepEqual(lines(events), [], stopped);
    assert.deepEqual(scars(events), [], stopped);
  }
});

test("a cast that predicted silence, and met it, leaves the line that names it", () => {
  const rule: PredictRule = (entity, window, observed, _c, _a, _w, _t, field, _r, _rec, _s, expect) => {
    if (entity === "still" && field!.t === 1) expect!({ of: "tide", predicted: "none" });
    return window.at(-1) ?? observed;
  };
  const events = createEventLog();
  const cycle = createCycle({
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: rule }), t6: createT6(), t7: createT7(), t8: createT8() },
    data: createDataStore(), events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => 0,
  });
  for (let i = 0; i < 3; i++) cycle.run({ signals: [{ source_id: "ch", raw_payload: { entity: "still", value: 1 }, t: 0 }], changes: [] });
  const cast = events.all().findIndex((r) => r.kind === "activity" && r.activityKind === "cast" && r.of === "tide");
  assert.deepEqual(lines(events).map((r) => [r.cycleMark, r.entity, r.cast]), [[2, "tide", cast]]);
  assert.equal(readForeseenSilences(events.all()).defect, undefined);
});

test("a rule on trial is asked the same, and what it says is only written down", () => {
  const tried: PredictRule = Object.assign(((_e, w, o) => w.at(-1) ?? o) as PredictRule, { notComing: () => [{ of: "tide", heldBy: [] }, { of: "still", heldBy: [] }] });
  const { step, events } = region([], {}, tried);
  step("in");
  step("in");
  assert.deepEqual(step().tried!.answers.at(-1), { of: ["tide"], expects: "none" }, "of what came it is not asked");
  assert.deepEqual(lines(events), []);
  assert.equal(scars(events).length, 2, "the rule in place foresaw nothing: the absence, and what had been expected");
});

test("the checker holds what is said to have been foreseen against the rest of the log", () => {
  const { step, events } = region([2, 3]);
  step("in");
  step("in");
  step();
  step();
  step();
  const c6 = (log: EventLog) => checkConformance(log).results.find((r) => r.id === "6")!;
  const honest = events.all();
  for (const r of honest) assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
  assert.equal(readForeseenSilences(honest).defect, undefined);
  assert.equal(c6(events).claims.find((c) => c.claim.startsWith("what a cycle found silent"))?.verdict, "pass");
  const forged = (change: (r: LogRecord) => LogRecord | null) => readForeseenSilences(honest.map((r) => change(r) ?? r)).defect ?? "";
  const line = (change: Partial<ExpectationActivity>) => forged((r) => (r.kind === "activity" && r.activityKind === "expectation" && r.silence === true ? { ...r, ...change } : null));
  const seal = (change: object) => forged((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.cycle === 2 ? { ...r, activity: { ...r.activity, ...change } } : null));
  assert.match(line({ delta: 1 }), /says that it failed/);
  assert.match(line({ cast: 0 }), /cast no such thing/);
  assert.match(line({ entity: "still" }), /it returned/);
  assert.match(seal({ observed: ["still", "tide"] }), /it returned/);
  assert.match(seal({ silent: [] }), /does not name it/);
  assert.match(seal({ silent: [{ entity: "tide", scar: 3 }] }), /no record of it/);
  // One that failed, dressed as foreseen.
  assert.match(forged((r) => (r.kind === "activity" && r.activityKind === "expectation" && r.cycleMark === 4 && r.entity === "still" ? { ...r, entity: "tide", silence: true } : null)), /said to have been absent|does not name it/);
});
