/**
 * Whose turn it is to be thought on (`THOUGHT_ORDER_LAW`; Plone, 2026-12-23): what
 * was left without a thought waits, the next goes to what has waited longest, and
 * the record says both, so that a mind that starts again goes on in the same turn.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import type { CycleSealActivity } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import { createWaiting } from "./waiting.js";

type Returned = readonly [string, unknown];
/** Numbers with no order in them, the same each run. */
const chance = (seed: number) => (): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % 50;
/** Three things that turn at random, and after them one that goes round in three. */
const world = (n: number): Returned[][] => {
  const r = chance(7);
  return Array.from({ length: n }, (_, i) => [["dust", r()], ["leaf", r()], ["wave", r()], ["sky", ["sun", "cloud", "rain"][i % 3]]]);
};
const seals = (a: ReturnType<typeof fixtureAgent>) =>
  a.events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal").map((r) => r.activity);

test("what has order in it is learned, however many things without any the host lists before it", () => {
  const a = fixtureAgent(undefined);
  for (const day of world(40)) a.step(...day);
  assert.match(a.marks("sky"), /·{30}$/, a.marks("sky"));
});

test("the order in which the host lists its signals decides nothing for long", () => {
  const missed = (turned: (day: Returned[]) => Returned[]): number => {
    const a = fixtureAgent(undefined);
    for (const day of world(40)) a.step(...turned(day));
    return [...a.marks("sky")].filter((x) => x !== "·").length;
  };
  assert.ok(Math.abs(missed((d) => d) - missed((d) => [...d].reverse())) <= 4);
});

test("a cycle's thoughts are no more than declared, and each thing left has its turn within as many as wait", () => {
  const a = fixtureAgent(undefined);
  for (const day of world(30)) a.step(...day);
  const left = new Map<string, number>();
  for (const s of seals(a)) {
    for (const kind of [undefined, true] as const) assert.ok((s.takenUp ?? []).filter((x) => x.unforeseen === kind).length <= 1, `cycle ${s.cycle}`);
    for (const x of s.takenUp ?? []) if (x.unforeseen) left.delete(x.entity);
    for (const x of s.passedOver ?? []) if (x.unforeseen && !left.has(x.entity)) left.set(x.entity, s.cycle);
    for (const [of, since] of left) assert.ok(s.cycle - since <= 4, `${of} has waited since ${since}, at ${s.cycle}`);
  }
});

test("started again at any point, it goes on in the same turn: the record says what waits", () => {
  const run = (stops: readonly number[]) => {
    const a = fixtureAgent(undefined);
    world(24).forEach((day, i) => {
      if (stops.includes(i)) a.use(undefined);
      a.step(...day);
    });
    return { marks: a.marks(), guesses: a.guesses(), turns: seals(a).map((s) => [s.passedOver, s.takenUp]) };
  };
  const whole = run([]);
  assert.ok(whole.turns.some(([, taken]) => taken !== undefined));
  for (const at of [2, 3, 5, 8, 13]) assert.deepEqual(run([at]), whole, `stopped before cycle ${at}`);
  assert.deepEqual(run([4, 5, 9]), whole);
});

test("what comes for the first time takes no turn from what waits: a stream of strangers holds nothing up", () => {
  const a = fixtureAgent(undefined);
  for (let i = 0; i < 40; i++) a.step([`stranger-${i}`, "here"], ["dust", chance(i + 1)()], ["sky", i % 2 === 0 ? "light" : "dark"]);
  assert.match(a.marks("sky"), /·{25}$/, a.marks("sky"));
});

test("a thing keeps its place and waits with its latest return; what is no longer at hand waits no more", () => {
  const w = createWaiting();
  w.add("unforeseen", { of: "a", id: "a1" });
  w.add("unforeseen", { of: "b", id: "b1" });
  w.add("unforeseen", { of: "a", id: "a2" });
  assert.deepEqual(w.next("unforeseen", () => true, () => true), { of: "a", id: "a2" });
  assert.deepEqual(w.next("unforeseen", () => true, (x) => x.of !== "a"), { of: "b", id: "b1" });
  assert.equal(w.has("unforeseen", "a"), true, "not ready, and it still waits");
  assert.deepEqual(w.next("unforeseen", (x) => x.of !== "a", () => true), { of: "b", id: "b1" });
  assert.equal(w.has("unforeseen", "a"), false);
  assert.equal(w.next("failed", () => true, () => true), undefined, "each kind waits apart");
});
