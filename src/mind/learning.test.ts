/**
 * The mind learns (protocol v0.4.1 §6.6; Plone, 2026-12-22, 2026-12-23): it finds what
 * repeats, guesses from it, is told by the region whether the guess held, and does it
 * the same whatever model it reasons by, and with none set up. What it learned is in
 * the store, in a form read without a model. What it concludes from that,
 * reasoning.test.ts; how a guess is found, finding.test.ts.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkConformance } from "../conformance/checker.js";
import { measureAbsorption } from "../runtime/absorption.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import { fixtureAgent } from "./fixture-agent.js";
import { fixtureModel } from "./fixture-model.js";
import { standingModel } from "./models/standing.js";
import type { Guess } from "./guess.js";

const turns = (n: number, ...values: unknown[]): unknown[] => Array.from({ length: n }, (_, i) => values[i % values.length]);
const day = (kind: Guess["when"][number]["is"], value: unknown, then: unknown): Guess =>
  ({ when: [{ of: "sky", back: 1, is: kind, to: { value } } as Guess["when"][number]], then: { of: "sky", value: then } });

test("with no model set up it learns, and expects by the standing one: what alternates is foreseen, and collides no more", () => {
  const learner = fixtureAgent(undefined);
  for (const v of turns(20, "light", "dark")) learner.step(["sky", v]);
  const marks = learner.marks();
  assert.equal(marks.slice(0, 3), "x??", "never met: a mismatch; met, and nothing has repeated yet: it says so, and does not guess");
  assert.match(marks, /·{14}$/, marks);
  assert.ok(learner.guesses().some((g) => !g.aside && JSON.stringify([g.when, g.then]) === JSON.stringify([day("same", "light", "dark").when, { of: "sky", value: "dark" }])), "when it was light, dark: readable as it stands");
  const c6 = checkConformance(learner.events).results.find((r) => r.id === "6")!;
  assert.notEqual(c6.verdict, "fail", c6.detail);
});

test("it learns the same whatever model it reasons by: a change of model changes nothing of how it learns", () => {
  const learned = (model: Parameters<typeof fixtureAgent>[0]) => {
    const a = fixtureAgent(model);
    for (const [i, v] of turns(40, "green", "green", "red", "green", "green", "red", "blue").entries()) a.step(["lamp", v], ["door", i % 3 === 0 ? "open" : "shut"]);
    return a.guesses();
  };
  const alone = learned(undefined);
  assert.ok(alone.length > 0);
  assert.deepEqual(learned(fixtureModel()), alone);
  assert.deepEqual(learned({ ...standingModel, name: "proposes as well", propose: () => null }), alone);
});

test("the names carry nothing: with every one changed for a sign, it does the same at every step", () => {
  const seen = [["mother", "near"], ["door", "open"], ["mother", "far"], ["door", "shut"]] as const;
  const run = (name: (x: string) => string) => {
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 24; i++) a.step([name(seen[i % 4]![0]), name(seen[i % 4]![1])]);
    return { marks: a.marks(), told: a.guesses().map((g) => [g.held, g.failed, g.aside]) };
  };
  const signs = new Map(["mother", "near", "door", "open", "far", "shut"].map((x, i) => [x, `x${i}`]));
  assert.deepEqual(run((x) => signs.get(x)!), run((x) => x));
});

test("it learns one thing from another, met in the same cycle or before, and a number from the one before it", () => {
  const a = fixtureAgent(undefined);
  const on = [true, true, false, true, false, false, true, false, true, true, false, false, true, false, true];
  on.forEach((x, i) => a.step(["switch", x], ["lamp", x ? "lit" : "out"], ["count", i * 3]));
  assert.match(a.marks("lamp"), /·{5}$/, a.marks("lamp"));
  assert.match(a.marks("count"), /·{5}$/, a.marks("count"));
  assert.ok(a.guesses().some((g) => "as" in g.then && g.then.of === "count" && g.then.plus === 3 && !g.aside));
});

test("where what held holds no more, it learns again, and what it learned before is not lost", () => {
  const a = fixtureAgent(undefined);
  const missed = (from: number): number => [...a.marks().slice(from)].filter((x) => x !== "·").length;
  for (const v of turns(40, "light", "dark")) a.step(["sky", v]);
  for (const v of turns(40, "light", "grey", "blue")) a.step(["sky", v]);
  assert.match(a.marks(), /·{12}$/, a.marks());
  const old = a.guesses().find((g) => JSON.stringify([g.when, g.then]) === JSON.stringify([day("same", "light", "dark").when, { of: "sky", value: "dark" }]))!;
  assert.ok(old.aside && old.held > 10, "set aside, in the store, and what it held is still told");
  const first = missed(40);
  // The world turns back, and it is sooner at home than when it changed.
  for (const v of turns(40, "light", "dark")) a.step(["sky", v]);
  assert.match(a.marks(), /·{12}$/, a.marks());
  assert.ok(missed(80) < first, a.marks());
});

test("a guess set aside and found again is taken up again, not written a second time", () => {
  const a = fixtureAgent(undefined);
  const aside = new Set<string>();
  let again = 0;
  // The world turns to and fro, each time for longer than what is kept at hand.
  for (let turn = 0; turn < 4; turn++) {
    for (const v of turn % 2 === 0 ? turns(80, "light", "light", "dark") : turns(80, "light", "dark", "dark")) {
      a.step(["sky", v]);
      for (const g of a.guesses()) if (g.aside) aside.add(g.id); else if (aside.delete(g.id)) again += 1;
    }
  }
  assert.ok(again > 0);
  const forms = a.guesses().map((g) => JSON.stringify([g.when, g.then]));
  assert.equal(new Set(forms).size, forms.length, "no guess is in the store twice");
});

test("another model in its place expects by all that was learned, and a failure scars the guess it was", () => {
  const a = fixtureAgent(fixtureModel());
  for (const v of turns(10, "light", "dark")) a.step(["sky", v]);
  a.use({ ...standingModel, name: "another" });
  const before = a.marks().length;
  for (const v of turns(6, "light", "dark")) assert.equal(a.step(["sky", v]).scars, 0, "and the agent's own revisions coming back are no collision");
  assert.equal(a.marks().slice(before), "······", "from its first cycle: the latest returns are read back from the record");
  const failed = a.step(["sky", "grey"]);
  assert.ok(failed.scars > 0);
  const scarred = a.guesses().filter((g) => a.data.get(g.id)!.fixed.provenance === "scar");
  assert.ok(scarred.length > 0 && scarred.every((g) => g.failed > 0), "the guess that failed bears the scar, and is told");
});

test("a likeness lets what was learned of one be expected of the other, and is told apart from it", () => {
  const a = fixtureAgent(undefined);
  const week = ["one", "two", "three", "four", "five", "six"];
  for (const v of turns(24, ...week)) a.step(["left", v]);
  // The other goes the same way as far as it was met; that two follows one it never saw.
  for (const v of ["two", "three", "four", "zero", "two", "three", "four", "five"]) a.step(["right", v]);
  assert.deepEqual(a.likenesses().filter((x) => x.things === "entities").map((x) => x.alike), [["left", "right"]]);
  a.step(["right", "one"]);
  a.step(["right", "two"]);
  assert.match(a.marks("right"), /·$/, a.marks("right"));
  a.step(["right", "one"]);
  const own = (): number[] => a.guesses().filter((g) => g.then.of === "left").map((g) => g.failed);
  const [before, told] = [own(), a.likenesses()[0]!.failed];
  a.step(["right", "three"]);
  assert.match(a.marks("right"), /x$/, "after one, two: so it was with the other");
  assert.ok(a.likenesses()[0]!.failed > told);
  assert.deepEqual(own(), before, "that the one differs says nothing against what was learned of the other");
});

test("what the host keeps out of the store teaches nothing, and stops nothing", () => {
  const a = fixtureAgent(undefined, () => null);
  for (const v of turns(6, "light", "dark")) a.step(["sky", v]);
  assert.deepEqual(a.guesses(), []);
  assert.equal(a.marks(), "x?????");
});

test("a guess that speaks twice in a cycle is told twice, and what it was told is what the log shows", () => {
  const a = fixtureAgent(undefined);
  for (let i = 0; i < 4; i++) a.step(["sky", "light"]);
  const at = (): readonly number[] => ((g) => [g.held, g.failed, g.lately.length])(a.guesses()[0]!);
  const before = at();
  a.step(["sky", "light"], ["sky", "light"], ["sky", "light"]);
  assert.deepEqual(at(), [before[0]! + 3, 0, before[2]! + 3]);
});

test("a thing never met is a mismatch when it first comes; met and not foreseen, it is none, and the log says that nothing was expected", () => {
  const a = fixtureAgent(undefined);
  assert.equal(a.step(["sky", "first"]).scars, 1);
  const scar = a.events.all().find((r) => r.kind === "scar")!;
  assert.ok(scar.kind === "scar" && scar.datumId === "signal-0-0" && (scar.event.expected as { expected: string }).expected === "silence", "that nothing arrives is what stood");
  for (const v of [5, 1, 4, 2, 9, 3]) assert.equal(a.step(["sky", v]).scars, 0);
  const lines = a.events.all().filter((r) => r.kind === "activity" && r.activityKind === "expectation" && r.cycleMark > 0 && r.entity === "sky");
  assert.equal(lines.length, 6);
  for (const r of lines) {
    assert.ok(r.kind === "activity" && r.activityKind === "expectation" && r.unforeseen === true && r.delta === 0 && r.heldBy === undefined);
    assert.deepEqual(deserializeEventRecord(serializeEventRecord(r)), r);
  }
  assert.equal(measureAbsorption(a.events.all()).perSource.get("sky"), "insufficient", "but for the first, it was not probed");
  assert.equal(a.mind().report().unforeseen, 6, "of what it says; that it comes is learned all the same");
  assert.deepEqual(a.guesses().map((g) => g.then), [{ of: "coming:sky", value: true }]);
  // A line that says both, that nothing was expected and that it failed, is no trace of either.
  assert.equal(checkConformance(a.events).results.filter((r) => r.verdict === "fail").length, 0);
  a.events.append({ ...lines[0]!, delta: 1 } as (typeof lines)[number]);
  assert.ok(checkConformance(a.events).results.some((r) => r.verdict === "fail" && r.detail.includes("not to have been foreseen")));
});
