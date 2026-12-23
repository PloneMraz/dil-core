/**
 * What the mind remembers to think of a thing (protocol v0.4.1 §6.6; Plone, 2026-12-23:
 * by what bears on it, and not by what came last): the latest times that thing came, and
 * what stood around each, however much else there is; and it is the same made again from
 * the store.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

import { atHandOf, comingOf, rememberedOf, type Kept } from "./coming.js";
import { MIND_AT_HAND, MIND_SHOWN } from "./decisions.js";
import { fixtureAgent } from "./fixture-agent.js";
import type { Model, Question } from "./model.js";
import { standingModel } from "./models/standing.js";

const BUTTON = { id: "button", does: ["press"] };
/** Pressed so that what the lamp does cannot be told from when it is. */
const PRESSED = (cycle: number): boolean => (cycle * cycle + 3 * cycle) % 7 < 3;
const still = (n: number): (readonly [string, string])[] => Array.from({ length: n }, (_, i) => [`thing-${i}`, "here"] as const);

/** A lamp that is lit by the press before it, among things that never change. */
function lamp(others: number, cycles: number) {
  let press = false;
  const model: Model = { ...standingModel, name: "presses", propose: (c) => (c.entityId === "lamp" && press ? { action: { by: "button", do: "press" } } : null) };
  const a = fixtureAgent(model, undefined, false, { effectors: [BUTTON] });
  let pressed = false;
  for (let i = 0; i < cycles; i++) {
    press = PRESSED(i);
    a.step(...still(others), ["lamp", pressed ? "lit" : "dark"]);
    pressed = press;
  }
  return a;
}

test("what a button does is learned as soon among fifteen things that never change as with none", () => {
  for (const others of [0, 7, 15]) assert.match(lamp(others, 90).marks("lamp").slice(50), /^·+$/, `among ${others}`);
});

test("of a thing its latest returns are remembered, with all that stood around each, and no more", () => {
  const kept: Kept[] = [];
  for (let cycle = 0; cycle < 400; cycle++) {
    kept.push({ of: "clock", value: cycle, cycle, id: `clock-${cycle}` });
    if (cycle % 3 === 0) kept.push({ of: "lamp", value: "dark", cycle, id: `lamp-${cycle}` });
  }
  const count = (xs: readonly Kept[], of: string): number => xs.filter((h) => h.of === of).length;
  const [ofLamp, ofClock] = [rememberedOf(kept, "lamp"), rememberedOf(kept, "clock")];
  assert.deepEqual([count(ofLamp, "lamp"), count(ofLamp, "clock")], [MIND_SHOWN, 3 * MIND_SHOWN]);
  assert.deepEqual([count(ofClock, "clock"), ofClock.length < ofLamp.length], [MIND_SHOWN, true]);
  // Of whether it comes: each time it did, and each time it did not.
  const silent = [...kept, { of: comingOf("lamp"), value: false, cycle: 400, id: "event:9" }];
  assert.equal(count(rememberedOf(silent, comingOf("lamp")), comingOf("lamp")), MIND_SHOWN);
  assert.deepEqual(rememberedOf([], "lamp"), []);
  const many = Array.from({ length: MIND_AT_HAND + 5 }, (_, i): Kept => ({ of: "clock", value: i, cycle: i, id: `clock-${i}` }));
  assert.deepEqual([atHandOf(many).length, atHandOf(many)[0]!.value], [MIND_AT_HAND, 5]);
});

test("made again from the store it is what it was, in a life longer than what is kept at hand: the same is asked, and the same learned", () => {
  // One thing returns so often in each cycle that what is kept at hand is soon full.
  const [others, often] = [5, 50];
  const cycles = Math.ceil(MIND_AT_HAND / (others + often)) + 20;
  /** One life; at some cycles the mind is changed for another, that begins with nothing at hand. */
  function life(anew: readonly number[]) {
    let press = false;
    let asked: Question[] = [];
    const model: Model = {
      ...standingModel, name: "presses",
      // What it is shown is a copy of its own, and may be kept.
      concludes: (q) => (asked.push(q), standingModel.concludes(q)),
      propose: (c) => (c.entityId === "lamp" && press ? { action: { by: "button", do: "press" } } : null),
    };
    const a = fixtureAgent(model, undefined, true, { effectors: [BUTTON] });
    let pressed = false;
    const late: Question[] = [];
    for (let i = 0; i < cycles; i++) {
      if (anew.includes(i)) a.use(model);
      press = PRESSED(i);
      asked = [];
      // One is silent now and then, and one comes but rarely.
      a.step(...still(others).filter((_, k) => (k !== 2 || i % 5 !== 4) && (k !== 3 || i % 20 === 0)), ...Array.from({ length: often }, () => ["hum", "low"] as const), ["lamp", pressed ? "lit" : "dark"]);
      if (i >= cycles - 3) late.push(...asked);
      pressed = press;
    }
    return { late, guesses: a.guesses(), marks: a.marks("lamp") };
  }
  const [one, other] = [life([]), life([7, cycles - 15, cycles - 2])];
  assert.ok(one.late.length > 0 && one.late.some((q) => q.happened.some((h) => h.of === comingOf("thing-2"))));
  // Told only whether they are the same: `deepEqual` would lay out how two so large differ, and took 23 GB for it.
  assert.ok(isDeepStrictEqual(other.late, one.late), "asked the same, from the same");
  assert.deepEqual([other.marks, other.guesses], [one.marks, one.guesses]);
});
