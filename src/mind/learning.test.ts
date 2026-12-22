/**
 * Learning is the mind's (protocol v0.4.1 §6.6; Plone, 2026-12-22): it guesses
 * from what it met, the region tells it whether the guess held, and it is the same
 * whatever model computes for it. What it learned is in the store, in a form read
 * without the model; no model puts there what the agent has not met; and nothing
 * in it is a reward.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkConformance } from "../conformance/checker.js";
import { measureAbsorption } from "../runtime/absorption.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { fixtureAgent } from "./fixture-agent.js";
import { fixtureModel } from "./fixture-model.js";
import type { Guess, Happening } from "./guess.js";
import { ModelAnswerError } from "./learning.js";
import type { Model } from "./model.js";

/** A model that has nothing to suggest: what it expects by was learned before it. */
const mute: Model = { name: "nothing to suggest", repeats: () => [] };
const count = (s: string, c: string): number => [...s].filter((x) => x === c).length;
const turns = (n: number, ...values: unknown[]): unknown[] => Array.from({ length: n }, (_, i) => values[i % values.length]);
const day = (kind: Guess["when"][number]["is"], value: unknown, then: unknown): Guess =>
  ({ when: [{ of: "sky", back: 1, is: kind, to: { value } } as Guess["when"][number]], then: { of: "sky", value: then } });

test("it learns what the standing expectation never does: what alternates is foreseen, and collides no more", () => {
  const learner = fixtureAgent(fixtureModel());
  const standing = fixtureAgent(undefined);
  for (const v of turns(20, "light", "dark")) {
    learner.step(["sky", v]);
    standing.step(["sky", v]);
  }
  assert.equal(count(standing.marks(), "x"), 20, "never met, and then as it returned last: wrong every time");
  const marks = learner.marks();
  assert.equal(marks.slice(0, 2), "x?", "never met: a mismatch; met, and nothing learned yet: it says so, and does not guess");
  assert.match(marks, /·{14}$/, marks);
  const learned = learner.guesses().filter((g) => !g.aside);
  assert.ok(learned.some((g) => JSON.stringify(g.when) === JSON.stringify(day("same", "light", "dark").when)), "when it was light, dark: readable as it stands");
  const c6 = checkConformance(learner.events).results.find((r) => r.id === "6")!;
  assert.notEqual(c6.verdict, "fail", c6.detail);
});

test("the names carry nothing: with every one changed for a sign, it does the same at every step", () => {
  const seen = [["mother", "near"], ["door", "open"], ["mother", "far"], ["door", "shut"]] as const;
  const run = (name: (x: string) => string) => {
    const a = fixtureAgent(fixtureModel());
    for (let i = 0; i < 24; i++) a.step([name(seen[i % 4]![0]), name(seen[i % 4]![1])]);
    return { marks: a.marks(), told: a.guesses().map((g) => [g.held, g.failed, g.aside]) };
  };
  const signs = new Map(["mother", "near", "door", "open", "far", "shut"].map((x, i) => [x, `x${i}`]));
  assert.deepEqual(run((x) => signs.get(x)!), run((x) => x));
});

test("it learns one thing from another, met in the same cycle or before, and a number from the one before it", () => {
  const a = fixtureAgent(fixtureModel());
  const on = [true, true, false, true, false, false, true, false, true, true, false, false];
  on.forEach((x, i) => a.step(["switch", x], ["lamp", x ? "lit" : "out"], ["count", i * 3]));
  assert.match(a.marks("lamp"), /·{6}$/, a.marks("lamp"));
  assert.match(a.marks("count"), /^x\?.*·{7}$/, a.marks("count"));
  assert.ok(a.guesses().some((g) => "as" in g.then && g.then.of === "count" && g.then.plus === 3 && !g.aside));
});

test("where what held holds no more, it learns again, and the old guess is set aside and not lost", () => {
  const a = fixtureAgent(fixtureModel());
  for (const v of turns(40, "light", "dark")) a.step(["sky", v]);
  for (const v of turns(24, "light", "grey")) a.step(["sky", v]);
  assert.match(a.marks(), /·{4}$/, a.marks());
  const old = a.guesses().find((g) => JSON.stringify({ when: g.when, then: g.then }) === JSON.stringify(day("same", "light", "dark")))!;
  assert.ok(old.aside && old.held > 10, "set aside, in the store, and what it held is still told");
  // The world turns back: it is taken up again, not written a second time.
  const n = a.guesses().length;
  for (const v of turns(40, "light", "dark")) a.step(["sky", v]);
  assert.match(a.marks(), /·{4}$/, a.marks());
  const forms = a.guesses().map((g) => JSON.stringify([g.when, g.then]));
  assert.equal(new Set(forms).size, forms.length, "no guess is in the store twice");
  assert.ok(a.guesses().length >= n);
});

test("another model in its place expects by all that was learned, and a failure scars the guess it was", () => {
  const a = fixtureAgent(fixtureModel());
  for (const v of turns(10, "light", "dark")) a.step(["sky", v]);
  a.use(mute);
  const before = a.marks().length;
  for (const v of turns(6, "light", "dark")) assert.equal(a.step(["sky", v]).scars, 0, "and the agent's own revisions coming back are no collision");
  assert.equal(a.marks().slice(before), "······", "from its first cycle: the latest returns are read back from the record");
  const failed = a.step(["sky", "grey"]);
  assert.ok(failed.scars > 0);
  const scarred = a.guesses().filter((g) => a.data.get(g.id)!.fixed.provenance === "scar");
  assert.ok(scarred.length > 0 && scarred.every((g) => g.failed > 0), "the guess that failed bears the scar, and is told");
  assert.equal(a.mind().report().taken, 0);
});

test("no model puts in the store what the agent has not met, nor what does not fit what it met", () => {
  const enemy: Guess = { when: [], then: { of: "mother", value: "enemy" } };
  const unmet: Guess = { when: [{ of: "father", back: 1, is: "same", to: { value: "near" } }], then: { of: "mother", value: "near" } };
  const wrong: Guess = { when: [{ of: "mother", back: 1, is: "same", to: { value: "near" } }], then: { of: "mother", value: "far" } };
  const a = fixtureAgent({ repeats: () => [enemy, unmet, wrong], alike: () => [{ things: "values", alike: ["near", "enemy"] }, { things: "entities", alike: ["mother", "door"] }] });
  for (let i = 0; i < 4; i++) a.step(["door", "near"], ["mother", "near"]);
  assert.deepEqual([a.guesses(), a.likenesses()], [[], []]);
  assert.ok(a.mind().report().refused > 0);
  assert.equal(count(a.marks(), "?"), 6, "after the first of each, and it goes on saying that it does not know");
});

test("an answer in another form stops the loop: it is not passed over", () => {
  const says = (repeats: unknown) => () => fixtureAgent({ repeats: () => [repeats as Guess] }).step(["sky", "light"]);
  for (const bad of [
    { then: { of: "sky", value: 1 } },
    { when: [{ of: "sky", back: 0, is: "same", to: { value: 1 } }], then: { of: "sky", value: 1 } },
    { when: [{ of: "sky", back: 1, is: "resembles", to: { value: 1 } }], then: { of: "sky", value: 1 } },
    { when: [{ of: "sky", back: 1, is: "after", to: { value: 1 } }], then: { of: "sky", value: 1 } },
    { when: [], then: { of: "sky", value: 1 }, because: "I know" },
  ]) assert.throws(says(bad), ModelAnswerError);
});

test("the model is shown what happened and not how its guesses fare; what it does with it reaches nothing", () => {
  const shown: unknown[][] = [];
  const spoils: Model = {
    ...fixtureModel(),
    repeats: (h) => {
      shown.push([structuredClone(h)]);
      const out = fixtureModel().repeats!(h);
      (h as Happening[]).length = 0;
      return out;
    },
    differs: (g, held, failed) => (shown.push([g, held, failed]), fixtureModel().differs!(g, held, failed)),
    alike: (h, g) => (shown.push([h, g]), []),
  };
  const a = fixtureAgent(spoils);
  for (const v of turns(12, "light", "dark", "dark")) a.step(["sky", v]);
  assert.ok(shown.some((x) => x.length === 3));
  assert.ok(!/"(held|failed|lately)"/.test(JSON.stringify(shown)), "no tally");
  const last = shown.filter((x) => x.length === 1).at(-1)![0] as Happening[];
  assert.ok(last.length > 1, "what the mind holds was not emptied");
});

test("a likeness lets what was learned of one be expected of the other, and is told apart from it", () => {
  const a = fixtureAgent(fixtureModel());
  const week = ["one", "two", "three", "four"];
  for (const v of turns(12, ...week)) a.step(["left", v]);
  // Of the other it has met three only; what follows them it never saw.
  for (const v of ["one", "two", "three"]) a.step(["right", v]);
  assert.deepEqual(a.likenesses().map((x) => x.alike), [["left", "right"]]);
  a.use(mute);
  a.step(["right", "four"]);
  assert.match(a.marks("right"), /·$/, a.marks("right"));
  const own = (): number[] => a.guesses().filter((g) => g.then.of === "left").map((g) => g.failed);
  const before = own();
  a.step(["right", "three"]);
  assert.match(a.marks("right"), /·x$/, "after four, one: so it was with the other");
  assert.ok(a.likenesses()[0]!.failed > 0);
  assert.deepEqual(own(), before, "that the one differs says nothing against what was learned of the other");
});

test("what the host keeps out of the store teaches nothing, and stops nothing", () => {
  const a = fixtureAgent(fixtureModel(), () => null);
  for (const v of turns(6, "light", "dark")) a.step(["sky", v]);
  assert.deepEqual(a.guesses(), []);
  assert.equal(a.marks(), "x?????");
});

test("a guess that speaks twice in a cycle is told twice, and what it was told is what the log shows", () => {
  const a = fixtureAgent(fixtureModel());
  for (let i = 0; i < 3; i++) a.step(["sky", "light"]);
  a.use(mute);
  a.step(["sky", "light"], ["sky", "light"], ["sky", "light"]);
  const g = a.guesses().find((x) => "as" in x.then)!;
  assert.deepEqual([g.held, g.failed, g.lately], [5, 0, [true, true, true, true, true]]);
});

test("a thing never met is a mismatch when it first comes; met and not foreseen, it is none, and the log says that nothing was expected", () => {
  const a = fixtureAgent(mute);
  assert.equal(a.step(["sky", "first"]).scars, 1);
  const scar = a.events.all().find((r) => r.kind === "scar")!;
  assert.ok(scar.kind === "scar" && scar.datumId === "signal-0-0" && (scar.event.expected as { expected: string }).expected === "silence", "that nothing arrives is what stood");
  for (let i = 0; i < 6; i++) assert.equal(a.step(["sky", i]).scars, 0);
  const lines = a.events.all().filter((r) => r.kind === "activity" && r.activityKind === "expectation" && r.cycleMark > 0);
  assert.equal(lines.length, 6);
  for (const r of lines) {
    assert.ok(r.kind === "activity" && r.activityKind === "expectation" && r.unforeseen === true && r.delta === 0 && r.heldBy === undefined);
    assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
  }
  assert.equal(measureAbsorption(a.events.all()).perSource.get("sky"), "insufficient", "but for the first, it was not probed");
  assert.equal(a.mind().report().unforeseen, 6);
  // A line that says both, that nothing was expected and that it failed, is no trace of either.
  assert.equal(checkConformance(a.events).results.filter((r) => r.verdict === "fail").length, 0);
  a.events.append({ ...lines[0]!, delta: 1 } as (typeof lines)[number]);
  assert.ok(checkConformance(a.events).results.some((r) => r.verdict === "fail" && r.detail.includes("not to have been foreseen")));
});
