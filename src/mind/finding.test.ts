/**
 * How the mind finds what to guess (finding.ts): the simplest that fits, a condition
 * more only where it collided, and nothing taken for a rule that happened once or
 * could as well be chance.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { fixtureAgent } from "./fixture-agent.js";
import { costOf, evidence, mostFor } from "./evidence.js";
import { find, findAlike } from "./finding.js";
import type { Guess, Happening } from "./guess.js";

const inTurn = (n: number, ...values: unknown[]): Happening[] => Array.from({ length: n }, (_, i) => ({ of: "x", value: values[i % values.length], cycle: i }));
const count = (s: string, c: string): number => [...s].filter((x) => x === c).length;
/** Chance, the same at every run. */
function chance(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("what happened once has not repeated, and what nothing speaks against gets no condition", () => {
  assert.deepEqual(find([]), []);
  assert.deepEqual(find(inTurn(1, "a")), []);
  assert.deepEqual(find(inTurn(2, "a", "b")), []);
  assert.deepEqual(find(inTurn(3, "a"))[0], { when: [], then: { of: "x", value: "a" } });
});

test("a chain that comes round is foreseen, however far back what settles it lies", () => {
  for (const chain of [["a", "b"], ["a", "b", "c"], ["a", "a", "b"], ["a", "b", "c", "b"], ["a", "a", "a", "b"], ["a", "a", "a", "a", "b", "b"]]) {
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 60; i++) a.step(["x", chain[i % chain.length]]);
    assert.match(a.marks(), /·{40}$/, `${chain.join("")}: ${a.marks()}`);
  }
});

test("a condition is added where a guess collided, and it is the one that parts the times", () => {
  // The door shuts when it rains, whatever the day.
  const days = [["dry", "open"], ["rain", "shut"], ["dry", "open"], ["dry", "open"], ["rain", "shut"], ["rain", "shut"], ["dry", "open"], ["dry", "open"], ["rain", "shut"]];
  const happened = days.flatMap(([w, d], i): Happening[] => [{ of: "sky", value: w, cycle: i }, { of: "door", value: d, cycle: i }]);
  assert.deepEqual(find(happened)[0], { when: [{ of: "sky", back: 1, is: "same", to: { value: "rain" } }], then: { of: "door", value: "shut" } });
});

test("a number is told by the one before it, and by more or less where no value comes twice", () => {
  assert.deepEqual(find([0, 3, 6].map((value, cycle) => ({ of: "x", value, cycle })))[0], { when: [], then: { of: "x", as: { of: "x", back: 1 }, plus: 3 } });
  const heat = [44, 19, 17, 32, 52, 12, 38];
  const happened = heat.flatMap((t, i): Happening[] => [{ of: "heat", value: t, cycle: i }, { of: "fan", value: t > 30 ? "on" : "off", cycle: i }]);
  assert.deepEqual(find(happened)[0], { when: [{ of: "heat", back: 1, is: "more", to: { value: 19 } }], then: { of: "fan", value: "on" } });
});

test("the further back, the more has to speak for it", () => {
  // One comes every so many times, and no other value comes twice.
  const every = (k: number, n: number): Happening[] => Array.from({ length: n }, (_, i) => ({ of: "x", value: i % k === 0 ? "one" : `other-${i}`, cycle: i }));
  const back = (k: number): Guess => ({ when: [{ of: "x", back: k, is: "same", to: { value: "one" } }], then: { of: "x", value: "one" } });
  const has = (k: number, held: number): boolean => find(every(k, k * held + 1)).some((g) => JSON.stringify(g) === JSON.stringify(back(k)));
  assert.deepEqual([2, 3].map((held) => has(3, held)), [false, true]);
  assert.deepEqual([3, 4].map((held) => has(8, held)), [false, true]);
});

/** What speaks for a guess that held and failed so often, each time as likely by chance as this. */
const speaking = (held: number, failed: number, chance: number): number => evidence(held, failed, chance * (held + failed), held * Math.log2(chance) + failed * Math.log2(1 - chance));
const most = (right: number, wrong: number, chance: number): number => ((all) => mostFor(all.slice(0, right), all.slice(right), all.map(() => chance)))(Array.from({ length: right + wrong }, (_, i) => i));

test("the most that could speak for a guess is known before a condition is tried", () => {
  // Whichever of the times a condition leaves in, but for one at least of those it did not match, no more speaks for the guess.
  for (const [right, wrong] of [[2, 1], [5, 3], [13, 1], [20, 44], [60, 4]] as const) {
    const chance = right / (right + wrong + 1);
    const each = Array.from({ length: right - 1 }, (_, h) => Array.from({ length: wrong }, (_, f) => speaking(h + 2, f, chance))).flat();
    assert.ok(Math.abs(most(right, wrong, chance) - Math.max(...each)) < 1e-9, `${right} ${wrong}`);
  }
  // Nor where what it says is at one time common, and at another not.
  const r = chance(5);
  const by = Array.from({ length: 9 }, () => 0.05 + 0.9 * r());
  const [held, failed] = [[0, 1, 2, 3, 4], [5, 6, 7, 8]];
  const bound = mostFor(held, failed, by);
  const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
  for (let set = 0; set < 1 << 9; set++) {
    const [h, f] = [held.filter((i) => set & (1 << i)), failed.filter((i) => set & (1 << i))];
    if (h.length < 2 || f.length === failed.length) continue;
    assert.ok(evidence(h.length, f.length, sum([...h, ...f].map((i) => by[i]!)), sum(h.map((i) => Math.log2(by[i]!))) + sum(f.map((i) => Math.log2(1 - by[i]!)))) <= bound + 1e-9);
  }
  // Nothing speaks for one that matches no oftener than by chance, however unlikely so many failures are: two such things agree by both being away.
  assert.equal(speaking(41, 22, 0.911), -Infinity);
  assert.ok(speaking(2, 1, 13 / 14) < 0 && most(13, 1, 13 / 14) < 0 && speaking(62, 2, 0.911) > 0);
});

test("a guess is set against how often it would be right by chance", () => {
  // Held six times in eight: of what comes half the time that is little, and of what comes one time in ten it is much.
  assert.ok(speaking(6, 2, 0.5) < 1 && speaking(6, 2, 0.1) > 10);
  assert.ok(speaking(4, 0, 0.5) > speaking(3, 0, 0.5) && speaking(4, 0, 0.5) > speaking(4, 1, 0.5));
  assert.ok(speaking(5, 5, 0.5) < 0, "matching as often as chance speaks against it");
  // A step back costs a doubling, and a condition as many as there are things it could have been about.
  assert.deepEqual([costOf(3, 0, 4), costOf(1, 1, 1), costOf(1, 1, 4)], [3, 1, 3]);
});

test("a guess that takes its value from another thing is set against how often what it says comes, and not any value of that thing", () => {
  // It goes by turns. "Where the die is four, it is three less than the die" says 1, which comes every other time, though one die in six is a four.
  const fours = (held: number): Happening[] => Array.from({ length: 2 * held + 7 }, (_, i): Happening[] => [{ of: "die", value: i % 2 === 0 && i >= 6 ? 4 : [0, 2, 5][i % 3]!, cycle: i }, { of: "turn", value: (i + 1) % 2, cycle: i }]).flat();
  const byDie = (gs: readonly Guess[]): number => gs.filter((g) => JSON.stringify(g).includes("die")).length;
  assert.equal(byDie(find(fours(4))), 0, "five times");
  assert.ok(byDie(find(fours(12))) > 0, "and thirteen");
  // So what goes by turns is known beside however many dice, and no die leads away from it again.
  for (const seed of [1, 3]) {
    const r = chance(seed);
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 24; i++) a.step(...Array.from({ length: 12 }, (_, d): [string, number] => [`die-${d}`, Math.floor(r() * 6)]), ["turn", i % 2]);
    assert.match(a.marks("turn"), /·{13}$/, a.marks("turn"));
  }
});

test("of a thing without order little is learned, and what is concluded of it is a bet that fails half the time", () => {
  let [guesses, unforeseen, failed] = [0, 0, 0];
  for (const seed of [1, 2, 3, 4]) {
    const r = chance(seed);
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 200; i++) a.step(["coin", r() < 0.5 ? "heads" : "tails"]);
    guesses += a.guesses().length;
    unforeseen += count(a.marks(), "?");
    failed += count(a.marks(), "x");
  }
  // Before a guess was set against chance: some 70 in 200 tosses, and nearly every toss expected.
  assert.ok(guesses / 4 < 15, `${guesses / 4} guesses in 200 tosses`);
  // All it learned is reasoned from, what lately failed too (Plone, 2026-12-28), and a model concludes even in doubt (Plone, 2026-12-23).
  assert.ok(failed / (800 - unforeseen) < 0.6, `${failed} failed of ${800 - unforeseen} expected`);
});

test("what a condition leaves out is paid for by as many values as it was chosen out of", () => {
  // A sky that rains two days in five and else says something new each day: nothing tells what it says next.
  let leavesOut = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = chance(seed);
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 150; i++) a.step(["sky", r() < 0.4 ? "rain" : `once-${i}`]);
    leavesOut += a.guesses().filter((g) => g.when.some((c) => c.is === "different")).length;
  }
  // Where the choice was free: 54, each "different from" one day or another.
  assert.ok(leavesOut < 15, `${leavesOut} guesses of eight lives`);
  // Of eight values three doublings; of one there is no choice.
  assert.deepEqual([costOf(3, 1, 2, 8), costOf(3, 1, 2, 1)], [7, costOf(3, 1, 2)]);
});

test("what comes by chance is not learned as if it had an order, and what holds nine times in ten is still expected", () => {
  let [failed, guesses] = [0, 0];
  for (const seed of [1, 2, 3]) {
    const r = chance(seed);
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 200; i++) a.step(["x", r() < 0.9 ? "sun" : "rain"]);
    failed += count(a.marks(), "x") + count(a.marks(), "?");
    guesses += a.guesses().length;
  }
  // The exceptions are one in ten: no rule does better than to miss those.
  assert.ok(failed / 600 < 0.2, `missed ${failed} of 600`);
  assert.ok(guesses / 3 < 10, `${guesses / 3} guesses in 200 returns`);
});

test("two things are alike where more than one guess is the same with the one in the other's place", () => {
  const after = (of: string, was: unknown, value: unknown): Guess => ({ when: [{ of, back: 1, is: "same", to: { value: was } }], then: { of, value } });
  const left = [after("left", 1, 2), after("left", 2, 3)];
  assert.deepEqual(findAlike([...left, after("right", 1, 2)]), []);
  assert.deepEqual(findAlike([...left, after("right", 1, 2), after("right", 2, 3)]), [{ things: "entities", alike: ["left", "right"] }]);
  const same = [after("x", "dusk", "dark"), after("x", "eve", "dark")];
  assert.deepEqual(findAlike(same), []);
  assert.deepEqual(findAlike([...same, { when: [], then: { of: "x", value: "z" } }, ...["dusk", "eve"].map((v): Guess => ({ when: [{ of: "x", back: 1, is: "same", to: { value: v } }], then: { of: "lamp", value: "lit" } }))]), [{ things: "values", alike: ["dusk", "eve"] }]);
});
