/**
 * A silence is a mismatch where a return was expected, matches where silence was, and is
 * neither where nothing was (protocol §6.4): what the loop makes of it, whatever the rule.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createCycle, type CycleDeps } from "./cycle.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./layers/index.js";
import type { Missed, MissingRule } from "./layers/silence.js";
import type { InfoUnit } from "./types.js";
import type { PredictRule } from "./layers/t5.js";
import type { T7Input } from "./layers/t7.js";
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
    { ofMissing: ((missing, { field, window }) => [...missing].map((of) => (of === "tide" && expects(field.t) ? { of, predicted: "none" as const, heldBy: ["written-0-0"] } : ((last) => ({ of, predicted: last, heldBy: [last] }))(window(of).at(-1)!)))) as MissingRule },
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
  assert.ok(read?.kind === "activity" && read.activityKind === "resistance-reading" && !read.heldBy!.includes("written-0-0"));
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

/** The tide comes twice; then nothing does but what is said to. The rule says this of all that has not come. */
function after(ofMissing: MissingRule | undefined, more: Partial<CycleDeps> = {}, returns: PredictRule = (_e, w, o) => w.at(-1) ?? o) {
  const events = createEventLog();
  const cycle = createCycle({
    layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: Object.assign(returns, ofMissing !== undefined ? { ofMissing } : {}) }), t6: createT6(), t7: createT7(), t8: createT8() },
    data: createDataStore(), events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => 0, ...more,
  });
  const step = (...es: string[]) => cycle.run({ signals: es.map((entity) => ({ source_id: "ch", raw_payload: { entity, value: "in" }, t: 0 })), changes: [] });
  step("tide", "still");
  step("tide", "still");
  return { step, events };
}
/** Each silence that was a mismatch: its cycle, what fell silent, and what was expected of it, where that is no value. */
const absent = (events: EventLog) =>
  seals(events).flatMap(({ cycle, silent = [] }) => silent.flatMap(({ entity, scar }) => {
    const r = scar === undefined ? undefined : events.all()[scar]!;
    return r === undefined ? [] : [[cycle, entity, r.kind === "scar" ? (r.event.expected as { expected?: unknown }).expected : "no scar"]];
  }));

test("where nothing was expected of a thing its silence is no mismatch, and a line says so and what had spoken", () => {
  const { step, events } = after((missing) => [...missing].map((of) => ({ of, unforeseen: true as const, unconcluded: ["guess-1"] })));
  assert.equal(step("still").absences, 0);
  assert.deepEqual(absent(events), []);
  assert.deepEqual(lines(events).map((r) => [r.cycleMark, r.entity, r.delta, r.unforeseen, r.unconcluded, r.heldBy]), [[2, "tide", 0, true, ["guess-1"], undefined]]);
  assert.deepEqual(seals(events)[2]!.silent, [{ entity: "tide", unforeseen: events.all().indexOf(lines(events)[0]!) }]);
  assert.equal(readForeseenSilences(events.all()).defect, undefined);
  for (const r of events.all()) assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
  // And of what the rule does not speak of, nothing was expected either.
  const left = after(() => []);
  left.step("still");
  assert.match(readForeseenSilences(left.events.all().map((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.cycle === 2 ? { ...r, activity: { ...r.activity, silent: r.activity.silent!.map((s) => ({ entity: s.entity, foreseen: s.unforeseen! })) } } : r))).defect ?? "", /no record of it/);
  assert.deepEqual([absent(left.events), lines(left.events).map((r) => r.unforeseen)], [[], [true]]);
});

test("whatever else was expected, silence is a mismatch: that it comes, or that it says this", () => {
  const any = after((missing) => [...missing].map((of) => ({ of, predicted: "any" as const, heldBy: [] })));
  any.step("still");
  assert.deepEqual(absent(any.events), [[2, "tide", "a return"]]);
  const value = after((missing, { window }) => [...missing].map((of) => ({ of, predicted: window(of).at(-1)!, heldBy: [] })));
  value.step("still");
  assert.deepEqual(absent(value.events).map(([c, of]) => [c, of]), [[2, "tide"]]);
  assert.deepEqual([lines(any.events), lines(value.events)], [[], []]);
});

test("what said that a thing would come is in use at each silence, and scarred by it", () => {
  const written: MissingRule = (missing) => [...missing].map((of) => ({ of, predicted: "any" as const, heldBy: ["written-0-0"] }));
  const held = after(written, {}, (e, w, o, _c, _a, write, _t, field) => {
    if (field!.t === 0 && e === "still") write({ payload: "the tide comes in", open: { domain: "d", kind: "k", source: "s" }, builtFrom: [] });
    return w.at(-1) ?? o;
  });
  held.step("still");
  held.step("still");
  const moved = (log: EventLog) => log.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "provenance" && r.datumId === "written-0-0" && r.cycleMark >= 2 ? [[r.cycleMark, r.to]] : []));
  assert.deepEqual(moved(held.events), [[2, "scar"], [3, "running"], [3, "scar"]], "written, it is in use already; scarred, it is taken up again");
});

test("T7 votes by what was expected: what nothing was expected of is no part of it; and of what was only to come, no value is told", () => {
  const unit = (id: string): InfoUnit => ({ content: { channel: "ch", value: id }, ref_frame: { boundLayer: 5, ref: "r" }, t: 0 });
  const t7 = createT7();
  const field = { params: {}, t: 0 };
  const votes: unknown[] = [];
  const vote = ((x: unknown) => void votes.push(x)) as Parameters<typeof t7.process>[3];
  const all = ["still", "tide", "moon"];
  t7.process({ expectations: all.map((e) => ({ entity_id: e, predicted: unit(e) })), observed: new Set(all) }, field, () => undefined, vote);
  const run = (missing: readonly Missed[]) => {
    votes.length = 0;
    const out = t7.process({ expectations: [], observed: new Set(["still"]), missing }, field, () => undefined, vote);
    return { out, votes: JSON.stringify(votes) };
  };
  const tide: Missed = { of: "tide", predicted: "any", heldBy: [] };
  const one = run([tide, { of: "moon", unforeseen: true }]);
  const both = run([tide, { of: "moon", predicted: "none", heldBy: [] }]);
  assert.deepEqual([one.out.absences.map((a) => [a.entity_id, a.any]), one.out.unforeseen, both.out.foreseen], [[["tide", true]], ["moon"], [{ entity_id: "moon" }]]);
  assert.match(one.votes, /0\.5/, "one of the two it expected something of");
  assert.match(both.votes, /0\.33/, "one of three");
  // An act that brought nothing back: no mismatch where silence was foreseen of all, and one while a cast still waits for something.
  const due = [{ id: 7, of: { way: "outside" as const }, predicted: "any" as const, wait: 1, heldBy: [], returned: false }];
  const quiet = ["still", "moon"].map((of): Missed => ({ of, predicted: "none", heldBy: [] }));
  const nothing = (awaited: ReadonlySet<string>, missing: readonly Missed[]) =>
    t7.process({ expectations: [], observed: new Set(), missing, awaited, due: due as unknown as T7Input["due"] }, field, () => undefined, vote).absences.map((a) => a.entity_id);
  assert.deepEqual(nothing(new Set(), [...quiet, { of: "tide", predicted: "none", heldBy: [] }]), []);
  assert.deepEqual(nothing(new Set(["tide"]), quiet), ["way:outside"]);
});

test("of a rule that does not say, what it last expected stands; and where that was nothing, nothing does", () => {
  for (const says of [undefined, () => undefined] as const) {
    const { step, events } = after(says);
    step("still");
    assert.deepEqual(absent(events).map(([c, of]) => [c, of]), [[2, "tide"]]);
  }
  const { step, events } = after(undefined, {}, (e, w, o) => (e === "tide" ? { unforeseen: true } : (w.at(-1) ?? o)));
  step("still");
  assert.deepEqual([absent(events), lines(events).map((r) => [r.entity, r.unforeseen])], [[], [["tide", true]]]);
});

test("that something returns is not expected of an act where it was foreseen of all that is known that nothing would come", () => {
  const says = (tide: "none" | "any" | null): MissingRule => (missing) => [...missing].map((of) => (of === "tide" && tide === null ? { of, unforeseen: true as const } : { of, predicted: of === "tide" ? tide! : "none", heldBy: ["signal-0-0"] }));
  const foreseen = after(says("none"));
  foreseen.step();
  assert.deepEqual(absent(foreseen.events), []);
  assert.deepEqual(lines(foreseen.events).map((r) => [r.entity, r.cast !== undefined, r.heldBy]), [["tide", false, ["signal-0-0"]], ["still", false, ["signal-0-0"]], ["way:outside", true, ["signal-0-0"]]]);
  assert.equal(readForeseenSilences(foreseen.events.all()).defect, undefined);
  // Of one it said nothing: an act that nothing answers goes against the act's own.
  const open = after(says(null));
  open.step();
  assert.deepEqual(absent(open.events), [[2, "way:outside", "a return"]]);
  // One was to come: that is what failed, and the least adds nothing.
  const failed = after(says("any"));
  failed.step();
  assert.deepEqual(absent(failed.events), [[2, "tide", "a return"]]);
  // And to say it of a cycle in which not all that was silent was foreseen is found.
  const log = foreseen.events.all().map((r) => (r.kind === "activity" && r.activityKind === "expectation" && r.silence === true && r.entity === "tide" ? { ...r, unforeseen: true as const } : r));
  assert.match(readForeseenSilences(log).defect ?? "", /nothing at all would come/);
  // Nor by no cast, nor where one thing is said to have been absent; what the keeper owed is another matter.
  const with_ = (absentOne: string) => {
    let done = false;
    return readForeseenSilences(foreseen.events.all().map((r) => {
      if (done || r.kind !== "activity" || r.activityKind === "expectation" || r.activityKind === "cycle-seal" || r.activityKind === "cast" || r.cycleMark !== 2) return r;
      done = true;
      return { kind: "activity", activityKind: "resistance-reading", mismatchKind: "absence", entity: absentOne, cycleMark: 2 } as unknown as LogRecord;
    })).defect ?? "";
  };
  assert.match(with_("moon"), /nothing at all would come/);
  assert.equal(with_("way:keeper"), "");
  const uncast = foreseen.events.all().map((r) => (r.kind === "activity" && r.activityKind === "expectation" && r.entity === "way:outside" ? (({ cast: _, ...rest }) => rest)(r) : r));
  assert.match(readForeseenSilences(uncast).defect ?? "", /by no cast/);
});

test("the rule is asked of what could have come and did not, and of nothing else", () => {
  const asked: string[][] = [];
  const rule: MissingRule = (missing) => (asked.push([...missing]), []);
  const { step, events } = after(rule);
  step("still");
  step("tide", "still");
  assert.deepEqual(asked, [["tide"]]);
  // What its own store sent back is owed by no one, whatever it is bound as.
  const own = after(rule, { admit: () => ({ payload: "kept", admittingLayer: 1, open: { domain: "d", kind: "k", source: "s" } }) });
  own.step("tide", "still");
  assert.deepEqual([absent(events), absent(own.events)], [[], []]);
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
  const tried: PredictRule = Object.assign(((_e, w, o) => w.at(-1) ?? o) as PredictRule, { ofMissing: () => [{ of: "tide", predicted: "none" as const, heldBy: [] }, { of: "still", predicted: "none" as const, heldBy: [] }] });
  const { step, events } = region([], {}, tried);
  step("in");
  step("in");
  assert.deepEqual(step().tried!.answers.at(-1), { of: ["tide"], expects: ["none"] }, "of what came it is not asked");
  assert.deepEqual(lines(events), []);
  const mute = region([], {}, Object.assign(((_e, w, o) => w.at(-1) ?? o) as PredictRule, { ofMissing: () => [] }));
  mute.step("in");
  mute.step("in");
  assert.deepEqual(mute.step().tried!.answers.at(-1), { of: ["tide"], expects: [{ unforeseen: true }] });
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
