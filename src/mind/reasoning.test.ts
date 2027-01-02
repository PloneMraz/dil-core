/**
 * The mind reasons by its model, and by nothing else (protocol v0.4.1 §6.6; Plone,
 * 2026-12-23): from what it learned it concludes what will come. It expects by a
 * conclusion that rests on what was learned, and by nothing beside it; writes none down;
 * says where none was reached though a guess had spoken; and the region tells whether
 * it held.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkConformance } from "../conformance/checker.js";
import { deserializeEventRecord, serializeEventRecord } from "../store/event-sink.js";
import type { ExpectationActivity } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import { fixtureModel } from "./fixture-model.js";
import type { Conclusion, Model, Question } from "./model.js";
import { standingModel } from "./models/standing.js";
import { ModelAnswerError } from "./reasoning.js";

type Agent = ReturnType<typeof fixtureAgent>;
const last = (a: Agent, entity: string): ExpectationActivity =>
  a.events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.entity === entity).at(-1)!;
const forms = (a: Agent, ids: readonly string[]) => ids.map((id) => a.guesses().find((g) => g.id === id)!).map((g) => [g.when[0]?.to, g.then]);

/** Rain always follows sun, and nothing else is regular in the sky; the street is wet when it rained last. */
function streets(): Agent {
  const a = fixtureAgent(undefined);
  const sky = ["sun", "rain", "cloud", "sun", "rain", "sun", "rain", "cloud", "cloud", "sun", "rain", "fog", "sun", "rain", "sun", "rain", "fog", "cloud"];
  sky.forEach((v, i) => a.step(["street", i > 0 && sky[i - 1] === "rain" ? "wet" : `dry-${i}`], ["sky", v]));
  return a;
}

test("forward: what no guess says by itself follows from two, and each is named by the expectation it is", () => {
  // The sky is not seen the second day.
  const learned = (model?: Model) => {
    const a = streets();
    if (model !== undefined) a.use(model);
    a.step(["sky", "sun"]);
    a.step(["street", "wet"]);
    return a;
  };
  assert.equal(last(learned(), "street").unforeseen, true, "the standing model takes one step and no more");
  const a = learned(fixtureModel());
  const e = last(a, "street");
  assert.deepEqual([e.unforeseen, e.delta], [undefined, 0]);
  const [sky, street] = forms(a, e.heldBy!) as [unknown[], unknown[]];
  assert.equal(e.heldBy!.length, 2);
  assert.equal((sky[1] as { of: string }).of, "sky", "that it rained, though no one saw it");
  assert.deepEqual(street, [{ value: "rain" }, { of: "street", value: "wet" }]);
  assert.equal(a.mind().report().concluded, 3, "and of each of the two that came, that it would");
  // Criterion 7 is left out: it asks for several sources of resistance, and here only the sky fails what was learned.
  assert.equal(checkConformance(a.events).results.filter((r) => r.verdict === "fail" && r.id !== "7").length, 0);
});

test("backward: what must have been, for what happened to have happened, is expected of it", () => {
  const learned = (model?: Model) => {
    const a = fixtureAgent(undefined);
    const rained = [0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0];
    rained.forEach((r, i) => {
      a.step(["sky", r === 1 ? "rain" : `clear-${i}`]);
      a.step(["street", r === 1 ? "wet" : `dry-${i}`]);
    });
    if (model !== undefined) a.use(model);
    a.step(["sky", "clear-20"]);
    // It was clear when the sky was last seen, and the street is wet.
    a.step(["street", "wet"]);
    a.step(["sky", "rain"]);
    return a;
  };
  assert.equal(last(learned(), "sky").unforeseen, true);
  const a = learned(fixtureModel());
  assert.deepEqual([last(a, "sky").unforeseen, last(a, "sky").delta], [undefined, 0]);
  assert.deepEqual(forms(a, last(a, "sky").heldBy!), [[{ value: "rain" }, { of: "street", value: "wet" }]]);
});

test("a conclusion that fails scars what it rested on, and is written nowhere as learned", () => {
  const a = streets();
  a.use(fixtureModel());
  a.step(["sky", "sun"]);
  const before = a.guesses().map((g) => [g.id, g.held, g.failed]);
  a.step(["street", "dry"]);
  const e = last(a, "street");
  assert.ok(e.delta > 0);
  assert.ok(e.heldBy!.length === 2 && e.heldBy!.every((id) => a.data.get(id)!.fixed.provenance === "scar"));
  assert.deepEqual(a.guesses().map((g) => [g.id, g.held, g.failed]), before, "neither guess spoke by itself, so neither is told that it failed");
});

test("the mind reasons by its model alone: what is concluded is what is expected, and the learning is the same with another", () => {
  /** It goes by whichever of the guesses that speak it was shown last. */
  let ofComing = 0;
  const last: Model = { name: "the last", concludes: (q) => (q.of === "coming:sky" && (ofComing += 1), q.learned.flatMap((g) => ((c) => (c === null ? [] : [c]))(standingModel.concludes({ ...q, learned: [g], likenesses: [] }))).at(-1) ?? null) };
  const run = (model: Model | undefined) => {
    const a = fixtureAgent(model);
    // The order changes half way, and for a while what was learned before and since say different things.
    for (let i = 0; i < 80; i++) a.step(["sky", (i < 40 ? ["sun", "rain", "snow"] : ["sun", "snow", "rain"])[i % 3]]);
    return a;
  };
  const [a, b] = [run(last), run(undefined)];
  assert.notEqual(a.marks(), b.marks());
  assert.deepEqual(a.guesses(), b.guesses());
  const { concluded, expectations, unconcluded } = a.mind().report();
  // Whether it comes was concluded each time too. Beside what was concluded of what it says there is one expectation, and it is no conclusion: that what was never met does not come.
  assert.deepEqual([expectations, unconcluded], [concluded - ofComing + 1, 0]);
});

test("where a guess had spoken and no conclusion is reached, the log says so, and what had spoken", () => {
  for (const [answer, refused] of [[(): null => null, false], [(): Conclusion => ({ value: "sun", from: ["nothing it was shown"] }), true]] as const) {
    const a = fixtureAgent({ name: "concludes nothing", concludes: answer });
    for (let i = 0; i < 14; i++) a.step(["sky", i % 2 === 0 ? "sun" : "rain"]);
    const e = last(a, "sky");
    assert.deepEqual([e.unforeseen, e.delta, e.heldBy], [true, 0, undefined], "the gap is not filled in another way");
    assert.ok(e.unconcluded!.length > 0 && e.unconcluded!.every((id) => a.guesses().some((g) => g.id === id && g.then.of === "sky" && !g.aside)));
    assert.deepEqual(deserializeEventRecord(serializeEventRecord(e)), e);
    const r = a.mind().report();
    assert.deepEqual([r.unconcluded > 0, r.refused > 0], [true, refused]);
    assert.equal(checkConformance(a.events).results.filter((x) => x.verdict === "fail" && x.id !== "7").length, 0);
    a.events.append({ ...e, unforeseen: undefined } as unknown as ExpectationActivity);
    assert.ok(checkConformance(a.events).results.some((x) => x.verdict === "fail" && x.detail.includes("no conclusion")));
  }
  // Where nothing learned speaks, there is nothing to conclude from.
  const none = fixtureAgent({ name: "says nothing", concludes: () => null });
  for (let i = 0; i < 8; i++) none.step(["dice", `n-${i}`]);
  assert.equal(none.mind().report().unconcluded, 0);
});

test("it is shown what happened and what was learned, never what is arriving; and what it does with it reaches nothing", () => {
  const asked: Question[] = [];
  const spoils: Model = {
    concludes: (q) => {
      asked.push(structuredClone(q));
      const c = standingModel.concludes(q);
      (q.happened as unknown[]).length = 0;
      for (const g of q.learned) (g.when as unknown[]).length = 0;
      return c;
    },
  };
  const a = fixtureAgent(spoils);
  const alone = fixtureAgent(undefined);
  for (let i = 0; i < 20; i++) for (const x of [a, alone]) x.step(["sky", i % 2 === 0 ? "sun" : "rain"], ["dice", `secret-${i}`]);
  assert.ok(asked.length > 0);
  for (const q of asked) {
    const n = q.happened.filter((h) => h.of === "dice").length;
    assert.ok(!JSON.stringify(q).includes(`secret-${n}"`), "what is now to come is not there");
    assert.ok(q.learned.every((g) => g.held > g.failed));
  }
  assert.deepEqual(a.guesses(), alone.guesses());
  assert.equal(a.marks(), alone.marks());
});

test("no conclusion brings in what the agent has not met, nor rests on nothing", () => {
  const says = (c: (q: Question) => Conclusion) => {
    const door = (q: Question): Conclusion | null => (q.of === "door" ? c(q) : null);
    const a = fixtureAgent({ concludes: door });
    for (let i = 0; i < 12; i++) a.step(["mother", i % 2 === 0 ? "near" : "far"], ["door", `x-${i}`]);
    return a;
  };
  const guess = (q: Question) => q.learned.map((g) => g.id);
  for (const c of [
    (q: Question): Conclusion => ({ value: "enemy", from: guess(q) }),
    (): Conclusion => ({ value: "near", from: ["written-99-0"] }),
    // It names a guess, and one that says nothing of the door.
    (q: Question): Conclusion => ({ value: "near", from: guess(q).slice(0, 1) }),
  ]) {
    const a = says(c);
    assert.ok(a.mind().report().refused > 0);
    assert.equal(a.mind().report().concluded, 0);
    assert.match(a.marks("door"), /^x\?+$/, "and it goes on saying that it does not know");
  }
});

test("an answer in another form stops the loop: it is not passed over", () => {
  for (const bad of ["near", { value: "near" }, { from: ["written-1-0"] }, { value: "near", from: [] }, { value: "near", from: [3] }]) {
    const a = fixtureAgent({ concludes: () => bad as unknown as Conclusion });
    assert.throws(() => {
      for (let i = 0; i < 12; i++) a.step(["mother", i % 2 === 0 ? "near" : "far"], ["door", `x-${i}`]);
    }, ModelAnswerError);
  }
});

test("where an expectation was cast earlier for the return, the model is not asked for another", () => {
  const asked: number[] = [];
  const a = fixtureAgent({
    concludes: (q) => (q.of === "dice" && asked.push(q.happened.at(-1)!.cycle), null),
    propose: (c) => (c.cycle === 10 && c.entityId === "sky" ? { action: { throw: "dice" }, expects: { of: "dice" } } : null),
  });
  for (let i = 0; i < 14; i++) a.step(["sky", i % 2 === 0 ? "sun" : "rain"], ["dice", `n-${i}`]);
  assert.deepEqual(asked.slice(-3), [10, 12, 13], "at 11 what the throw was to bring back came");
});
