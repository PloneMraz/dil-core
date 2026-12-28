/** The form thought works on (scene.ts), where a bridge stands (bridges.ts), and learning by the pieces of what was said. */

import { test } from "node:test";
import assert from "node:assert/strict";

import { across, atT3 } from "./bridges.js";
import { fixtureBridge as words } from "./fixture-bridge.js";
import { find } from "./finding.js";
import { fixtureAgent } from "./fixture-agent.js";
import { apply, guessDefect, type Guess, type Happening } from "./guess.js";
import { marksOf, pieceAfter } from "./scene.js";

const bridges = { ui: words };

test("a bridge changes what its own channel says, and nothing else of it; with none, all stands as it came", () => {
  const said = { entity: "ui", value: "mẹ gọi" };
  assert.deepEqual(across({ ui: words }, "ui", said), { entity: "ui", value: { pieces: [{ is: "mẹ", at: 1 }, { is: "gọi", at: 2 }] } });
  assert.equal(across({ ui: words }, "ch", said), said);
  assert.equal(across({}, "ui", said), said);
  assert.equal(across({ ui: words }, "toString", said), said);
  assert.deepEqual(atT3({}), {});
});

test("where a bridge makes no scene of what it was given, or fails, it is said to be unread, and nothing is put in its place", () => {
  const unread = { entity: "ui", value: { pieces: [], unread: true } };
  const fails = (): never => { throw new Error("it cannot"); };
  for (const bridge of [words, fails, () => "a text", () => ({ pieces: [{ is: "no place" }] })]) assert.deepEqual(across({ ui: bridge as typeof words }, "ui", { entity: "ui", value: { a: 1 } }), unread);
  // What it was given it cannot alter, and what it gives beside the form is not taken.
  const raw = { entity: "ui", value: { list: [1] } };
  const alters = (x: unknown) => ((x as { list: number[] }).list.push(2), { pieces: [{ is: 1, at: 1, means: "one" }], kind: "list" });
  assert.deepEqual(across({ ui: alters }, "ui", raw), { entity: "ui", value: { pieces: [{ is: 1, at: 1 }] } });
  assert.deepEqual(raw.value, { list: [1] });
});

test("of a scene it can be said what is in it, what stands right before what, and what before what", () => {
  const s = words("mẹ gọi anh");
  assert.equal(marksOf(s).size, 3 + 2 + 3);
  assert.equal(pieceAfter(s, "gọi")?.is, "anh");
  assert.equal(pieceAfter(s, "anh"), undefined);
});

const said = (text: string, came: unknown, cycle: number): Happening[] => [{ of: "ui", value: words(text), cycle }, { of: "lamp", value: came, cycle }];
const ui = { of: "ui", back: 1 } as const;

test("a guess says something of a part of a scene, or that a piece of it will come", () => {
  const right: Guess = { when: [{ ...ui, is: "has", to: { piece: "không", next: "họp" } }], then: { of: "lamp", value: "off" } };
  assert.equal(guessDefect(right), null);
  assert.equal(apply(right, said("tôi không họp", "", 1).slice(0, 1))?.value, "off");
  assert.equal(apply(right, said("tôi không ăn mà họp", "", 1).slice(0, 1)), null);
  const lacks: Guess = { when: [{ ...ui, is: "lacks", to: { piece: "không", later: "họp" } }], then: { of: "lamp", value: "on" } };
  assert.equal(apply(lacks, said("họp mà không ăn", "", 1).slice(0, 1))?.value, "on");
  // Of what is no scene nothing is said, not even that it lacks something.
  assert.equal(apply(lacks, [{ of: "ui", value: "họp", cycle: 1 }]), null);
  const after: Guess = { when: [], then: { of: "lamp", as: ui, after: { piece: "gọi" } } };
  assert.equal(guessDefect(after), null);
  assert.equal(apply(after, said("mẹ gọi Lan", "", 1).slice(0, 1))?.value, "Lan");
  assert.equal(apply(after, said("mẹ ngủ", "", 1).slice(0, 1)), null);
  for (const bad of [{ ...right, when: [{ ...ui, is: "has", to: { value: "x" } }] }, { ...right, when: [{ ...ui, is: "has", to: { piece: "a", next: "b", later: "c" } }] }, { when: [], then: { of: "lamp", as: ui, plus: 1, after: { piece: "gọi" } } }]) assert.notEqual(guessDefect(bad), null);
});

test("what comes is found to be the piece after another, and so of a name never met", () => {
  const happened = [["mẹ gọi anh", "anh"], ["chị gọi tôi", "tôi"], ["anh gọi mẹ", "mẹ"], ["tôi gọi chị", "chị"]].flatMap(([s, c], i) => said(s!, c, i));
  const best = find(happened)[0]!;
  assert.deepEqual(best, { when: [], then: { of: "lamp", as: ui, after: { piece: "gọi" } } });
  assert.equal(apply(best, said("Lan gọi Minh", "", 9).slice(0, 1))?.value, "Minh");
});

test("an agent foresees by a sentence it never heard, and learns the same where its mind starts anew from the store", () => {
  const who = ["tôi", "mẹ", "anh", "chị", "Lan"], when = ["mai", "nay", "tối"], act = ["họp", "ăn", "đọc"];
  const [one, anew] = [fixtureAgent(undefined, undefined, false, { bridges }), fixtureAgent(undefined, undefined, false, { bridges })];
  // Without order: what comes round could be foreseen from what came before, and the sentence not heard.
  let n = 7;
  const pick = <T>(list: readonly T[]): T => list[(n = (n * 48271) % 2147483647) % list.length]!;
  for (let i = 0; i < 120; i++) {
    const [no, a] = [pick([true, false]), pick(act)];
    const s = `${pick(when)} ${pick(who)} ${no ? "không " : ""}${a}`;
    for (const x of [one, anew]) x.step(["ui", s], ["lamp", a === "họp" && !no ? "on" : "off"]);
    if (i % 20 === 19) anew.use(undefined);
  }
  assert.match(one.marks("lamp"), /·{30}$/, one.marks("lamp"));
  assert.equal(anew.marks("lamp"), one.marks("lamp"));
  assert.deepEqual(anew.guesses().map(({ id: _, ...g }) => g), one.guesses().map(({ id: _, ...g }) => g));
  for (const x of [one, anew]) x.step(["ui", "mốt Minh không họp"], ["lamp", "off"]), x.step(["ui", "mốt Minh họp"], ["lamp", "on"]);
  assert.match(one.marks("lamp"), /··$/);
  // The store holds what was said, as it was said.
  assert.ok(one.data.entries().some(([, d]) => JSON.stringify(d.payload) === JSON.stringify({ entity: "ui", value: "mốt Minh không họp" })));
});

/** Sentences of twenty words or so, nearly each of which is said but once, with these among them. */
function long(phrases: readonly string[], n: number): string {
  const others = Array.from({ length: 16 }, (_, i) => (i % 3 === 0 ? `hay${(n * 7 + i) % 5}` : `riêng${n}x${i}`));
  others.splice((n * 5) % 16, 0, ...phrases);
  return others.join(" ");
}

test("in long sentences it finds what takes two conditions, neither of which is enough", () => {
  // It comes on by "họp", but not by "không họp"; and "không" is said of other things.
  const kinds = [["họp"], ["không", "họp"], ["không", "đọc"], ["họp"], ["đọc"], ["không", "họp"]];
  let n = 11;
  const heard = Array.from({ length: 48 }, (_, i) => ({ i, kind: kinds[(n = (n * 48271) % 2147483647) % kinds.length]! }));
  const on = (kind: readonly string[]): boolean => kind.join(" ") === "họp";
  const happened = [...heard, { i: 48, kind: ["họp"] }].flatMap(({ i, kind }) => said(long(kind, i), on(kind) ? "on" : "off", i));
  const best = find(happened)[0]!;
  assert.equal(best.when.length, 2, JSON.stringify(best));
  for (const [i, kind] of kinds.entries()) assert.equal(apply(best, said(long(kind, 90 + i), "", 99).slice(0, 1))?.value, on(kind) ? "on" : undefined);
});

test("what was said of one sentence only is not taken for what brings a thing", () => {
  const happened = Array.from({ length: 24 }, (_, i) => said(long([], i), (i * i) % 7 < 3 ? "on" : "off", i)).flat();
  assert.ok(!JSON.stringify(find(happened)).includes("riêng"));
});
