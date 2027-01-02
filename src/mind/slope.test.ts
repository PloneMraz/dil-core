/**
 * Where thought goes (`SLOPE_LAW`; Plone, 2026-12-31): to what stands steepest. That the order in which a host
 * lists things decides nothing, and that nothing is forgotten, follows from it; and
 * the record says how steep each stands, so that a mind that starts again goes on in the same way.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import type { CycleSealActivity } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import { createTerrain } from "./slope.js";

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

test("it thinks until nothing stands steep, and of twelve dice none is forgotten", () => {
  const a = fixtureAgent(undefined);
  const r = chance(3);
  const since = new Map<string, number>();
  for (let i = 0; i < 60; i++) {
    a.step(...Array.from({ length: 12 }, (_, n): Returned => [`die-${n}`, r() % 6]));
    if (i > 0) for (const s of seals(a).at(-1)!.steep ?? []) assert.equal(s.slope, 0, `cycle ${i}: ${JSON.stringify(s)}`);
    for (const s of seals(a).at(-1)!.steep ?? []) if (s.slope === 0 && s.of === undefined && s.looked > 0) since.set(s.entity, i);
  }
  for (let n = 0; n < 12; n++) assert.ok((since.get(`die-${n}`) ?? -1) > 40, `die-${n} was last thought on in cycle ${since.get(`die-${n}`)}`);
});

test("started again at any point, it goes on in the same turn: the record says what waits", () => {
  const run = (stops: readonly number[]) => {
    const a = fixtureAgent(undefined);
    world(24).forEach((day, i) => {
      if (stops.includes(i)) a.use(undefined);
      a.step(...day);
    });
    return { marks: a.marks(), guesses: a.guesses(), turns: seals(a).map((s) => [s.passedOver, s.takenUp, s.steep]) };
  };
  const whole = run([]);
  assert.ok(whole.turns.some(([, , steep]) => steep !== undefined));
  for (const at of [2, 3, 5, 8, 13]) assert.deepEqual(run([at]), whole, `stopped before cycle ${at}`);
  assert.deepEqual(run([4, 5, 9]), whole);
});

test("what comes for the first time takes no turn from what waits: a stream of strangers holds nothing up", () => {
  const a = fixtureAgent(undefined);
  for (let i = 0; i < 40; i++) a.step([`stranger-${i}`, "here"], ["dust", chance(i + 1)()], ["sky", i % 2 === 0 ? "light" : "dark"]);
  assert.match(a.marks("sky"), /·{25}$/, a.marks("sky"));
});

const all = () => true;
test("of a thing never looked at all that came counts, and of one looked at only what is more than usual", () => {
  const t = createTerrain();
  const die = { bits: 2.6, usual: 2.6, told: "nothing" } as const;
  for (let i = 0; i < 4; i++) t.met({ of: "die", id: `d${i}` }, die);
  t.met({ of: "rooster", id: "silent" }, { bits: 5, usual: 0.3, told: "nothing" });
  assert.equal(t.steepest(all, all)!.entity, "die", "it has waited, and by that it stands steepest");
  t.looked("die", 4);
  assert.equal(t.steepest(all, all)!.entity, "rooster");
  t.looked("rooster", 4);
  for (let i = 0; i < 4; i++) t.met({ of: "die", id: `e${i}` }, die);
  t.met({ of: "rooster", id: "again" }, { bits: 5, usual: 0.3, told: "nothing" });
  assert.equal(t.steepest(all, all)!.entity, "rooster");
});

test("to be as usual again is not to be understood: only a thought makes it flat", () => {
  const t = createTerrain();
  for (let i = 0; i < 9; i++) t.met({ of: "rooster", id: `r${i}` }, { bits: 0.1, usual: 0.3, told: "foreseen" });
  t.looked("rooster", 9);
  t.met({ of: "rooster", id: "silent" }, { bits: 4, usual: 0.3, told: "nothing" });
  for (let i = 0; i < 50; i++) t.met({ of: "rooster", id: `s${i}` }, { bits: 0.1, usual: 0.3, told: "foreseen" });
  const stands = t.steepest(all, all)!;
  assert.equal(stands.of, "silent");
  assert.ok(stands.slope > 3.7);
  t.looked("rooster", 50);
  assert.equal(t.steepest(all, all), undefined);
});

test("what came once waits until it comes again, and what is no longer at hand is not there", () => {
  const t = createTerrain();
  t.met({ of: "a", id: "a1" }, { bits: 3, usual: 0, told: "nothing" });
  t.met({ of: "b", id: "b1" }, { bits: 1, usual: 0, told: "nothing" });
  assert.equal(t.steepest(all, (w) => w.of !== "a")!.entity, "b");
  assert.equal(t.steepest(all, all)!.entity, "a");
  assert.equal(t.steepest((w) => w.of !== "a", all)!.entity, "b");
  assert.equal(t.steepest(all, all)!.entity, "b");
});
