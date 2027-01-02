/**
 * Waiting for what is to come (protocol §6.4, "An expectation waits, and silence is an answer too"): whether a thing comes is
 * asked as the cycle opens, and a guess that it does stands for as long as what it rests on stands. A clock, a train, a bell and a lamp.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkConformance } from "../conformance/checker.js";
import { readForeseenSilences } from "../conformance/foreseen-silences.js";
import type { CycleSealActivity, ExpectationActivity, LogRecord } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import { apply, askedAt, stillWaits, tooLate, tryLately, tryOn, waitsOn, type Condition, type Guess, type Happening } from "./guess.js";
import type { Model } from "./model.js";

const at = (of: string, value: unknown): Condition => ({ of, back: 1, is: "same", to: { value } });
const seven: Guess = { when: [at("clock", 7)], then: { of: "coming:train", value: true } };
/** Cycle by cycle: what came, in order; `!train` that it did not. */
const lived = (...cycles: readonly string[]): Happening[] =>
  cycles.flatMap((c, cycle) => c.split(" ").flatMap((x): Happening[] => {
    if (x.startsWith("!")) return [{ of: `coming:${x.slice(1)}`, value: false, cycle }];
    if (x === "train") return [{ of: "coming:train", value: true, cycle }, { of: "train", value: "in", cycle }];
    return /^\d+$/.test(x) ? [{ of: "clock", value: Number(x), cycle }] : [{ of: x, value: "it", cycle }];
  }));
const held = (g: Guess, h: readonly Happening[]): string => tryOn(g, h).map((t) => (t.held ? "·" : "x")).join("");

test("at seven the train comes: met once by its coming, however much came between, and failed once when seven has passed", () => {
  assert.equal(held(seven, lived("6 !train", "7 !train", "letter !train", "train", "letter !train", "8 !train")), "·");
  assert.equal(held(seven, lived("6 !train", "7 !train", "letter !train", "letter !train", "8 !train", "9 !train")), "x");
  assert.equal(held(seven, lived("7 !train", "train", "8 !train", "7 !train", "8 !train", "7 !train", "train")), "·x·");
  assert.deepEqual(tryLately(seven, lived("7 !train", "train", "8 !train", "7 !train", "8 !train"), 8).map((t) => t.held), [false, true]);
});

test("while it is still seven nothing is known of it yet", () => {
  assert.equal(held(seven, lived("6 !train", "7 !train")), "");
  assert.equal(held(seven, lived("6 !train", "7 !train", "letter !train")), "");
});

test("whether it comes is asked as the cycle opens, alike of what came and of what did not; what it says, as it comes", () => {
  const h = lived("6 !train", "7 train", "8 letter !train");
  const [came, says, not] = [h.findIndex((x) => x.of === "coming:train" && x.value === true), h.findIndex((x) => x.of === "train"), h.length - 1];
  assert.deepEqual([askedAt(h, came), askedAt(h, says), askedAt(h, not)], [2, says, 5]);
  assert.equal(apply(seven, h, askedAt(h, came)), null, "the clock struck seven in the very cycle it came");
});

test("a guess waits only for what rests on something else than the thing itself and what the agent did", () => {
  const its = (...when: Condition[]): boolean => waitsOn(when, { of: "coming:train", value: true });
  assert.equal(its(at("clock", 7)), true);
  assert.equal(its(at("clock", 7), at("train", "in")), true);
  assert.equal(its(), false, "that it comes, whatever happened, is asked every cycle");
  assert.equal(its(at("train", "in")), false, "it would stand until it comes, and match whatever happened");
  assert.equal(its(at("coming:train", false)), false);
  assert.equal(its(at("clock", 7), at("own act:hand", "press")), false, "an act is of its cycle");
  assert.equal(waitsOn([at("clock", 7)], { of: "coming:train", value: false }), false);
  assert.equal(waitsOn([at("clock", 7)], { of: "train", value: true }), false);
});

test("its own coming gives it no new time to stand", () => {
  const g: Guess = { when: [{ of: "train", back: 1, is: "different", to: { of: "clock", back: 1 } }], then: { of: "coming:train", value: true } };
  assert.equal(held(g, lived("7 train", "8 !train", "train", "letter !train", "letter !train", "9 !train")), "·");
  const h = lived("7 train", "8 !train"), said = apply(g, h)!;
  assert.equal(stillWaits(g, said, [...h, ...lived("letter").map((x) => ({ ...x, cycle: 2 }))]), true);
  assert.equal(stillWaits(g, said, [...h, { of: "clock", value: 9, cycle: 2 }]), false);
});

const silences = (events: { all(): readonly LogRecord[] }, thing: string): string[] =>
  events.all().filter((r): r is CycleSealActivity => r.kind === "activity" && r.activityKind === "cycle-seal")
    .flatMap((r) => (r.activity.silent ?? []).filter((s) => s.entity === thing).map((s) => (s.scar !== undefined ? "x" : s.awaited !== undefined ? "w" : s.foreseen !== undefined ? "·" : "?")));
/** Goes by the guess that lately held most often of those that say something; of as good ones, by the one with more conditions. */
const plain: Model = {
  concludes({ of, happened, learned }) {
    const said = learned.filter((g) => g.then.of === of).flatMap((g) => ((s) => (s === null ? [] : [{ g, value: s.value, rate: (g.held + 1) / (g.held + g.failed + 2) }]))(apply({ when: g.when, then: g.then }, happened)));
    const best = said.sort((a, b) => Number(b.g.when.length > 0 && b.rate > 0.6) - Number(a.g.when.length > 0 && a.rate > 0.6) || b.rate - a.rate)[0];
    return best === undefined ? null : { value: best.value, from: [best.g.id] };
  },
};
function days(a: ReturnType<typeof fixtureAgent>, n: number, late: (day: number) => number | null): void {
  for (let d = 0; d < n; d++) {
    for (let h = 0; h < 6; h++) {
      a.step(["clock", h]);
      if (h !== 3) continue;
      const l = late(d);
      for (let i = 0; i < (l ?? 2); i++) a.step(["letter", "it"]);
      if (l !== null) a.step(["train", "in"]);
    }
  }
}

test("in the log: while three stands the silence is still waited for, by which data; and once three has passed it is a mismatch, one for a day it did not come", () => {
  const a = fixtureAgent(plain, undefined, true);
  days(a, 14, () => 0);
  const before = silences(a.events, "train").length;
  days(a, 1, () => 2);
  const slow = silences(a.events, "train").slice(before).join("");
  assert.equal(slow, "····wx··", "at the stroke of three it is not looked for yet, as that was asked while it was two; it always came at once, so one letter is waited through and the second is too long; then it comes, late, and is not looked for again");
  const then = silences(a.events, "train").length;
  days(a, 1, () => null);
  assert.equal(silences(a.events, "train").slice(then).join(""), "····wwx·", "that it may be so late is learned: it is waited for as long, and is lost once three has passed");
  const lines = a.events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.awaited === true);
  assert.ok(lines.length > 0 && lines.every((l) => l.silence === true && l.delta === 0 && l.unforeseen === undefined && (l.heldBy ?? []).length > 0));
  assert.equal(readForeseenSilences(a.events.all()).defect, undefined);
  assert.deepEqual(checkConformance(a.events).results.filter((r) => r.verdict === "fail" && r.id !== "7"), []);
});

test("a guess is told as failed just as often as the log shows that it failed", () => {
  const a = fixtureAgent(plain, undefined, true);
  days(a, 24, (d) => (d % 5 === 4 ? null : d % 3));
  const failed = new Map<string, number>();
  for (const r of a.events.all()) if (r.kind === "activity" && r.activityKind === "resistance-reading" && r.entity === "train") for (const id of r.heldBy ?? []) failed.set(id, (failed.get(id) ?? 0) + 1);
  const g = a.guesses().find((x) => x.then.of === "coming:train" && x.when.length === 1 && "value" in x.when[0]!.to && x.when[0]!.to.value === 3)!;
  assert.ok(g.failed >= 3, `it failed ${g.failed} times`);
  // Found before the first day it failed on; a time before it was taken stands in its tally and in no scar.
  assert.ok((failed.get(g.id) ?? 0) >= g.failed - 1 && (failed.get(g.id) ?? 0) <= g.failed, `${failed.get(g.id)} in the log, ${g.failed} told`);
});

test("made anew from the store while the train is awaited, the mind goes on as if it had never stopped", () => {
  const [one, two] = [fixtureAgent(plain, undefined, true), fixtureAgent(plain, undefined, true)];
  for (const a of [one, two]) {
    days(a, 9, (d) => d % 3);
    for (let h = 0; h <= 3; h++) a.step(["clock", h]);
    a.step(["letter", "it"]);
    if (a === two) a.use(plain);
    a.step(["letter", "it"]);
    a.step(["clock", 4]);
    a.step(["clock", 5]);
    days(a, 3, (d) => (d === 1 ? null : 1));
  }
  assert.deepEqual(silences(two.events, "train"), silences(one.events, "train"));
  assert.deepEqual(two.marks(), one.marks());
  assert.deepEqual(two.guesses().map(({ when, then, held, failed }) => ({ when, then, held, failed })), one.guesses().map(({ when, then, held, failed }) => ({ when, then, held, failed })));
});

test("where one that says it comes has passed and another still stands, it is still waited for; the first alone is told that it failed, and it is a mismatch once none stands", () => {
  // Goes by every guess on a condition that says it comes, and else by what is said with none.
  const all: Model = {
    concludes({ of, happened, learned }) {
      const said = learned.filter((g) => g.then.of === of && g.held > g.failed).flatMap((g) => ((s) => (s === null ? [] : [{ g, value: s.value }]))(apply({ when: g.when, then: g.then }, happened)));
      const best = said.find((s) => s.value === true && s.g.when.length > 0) ?? said[0];
      return best === undefined ? null : { value: best.value, from: said.filter((s) => s.value === best.value).map((s) => s.g.id) };
    },
  };
  const a = fixtureAgent(all, undefined, true);
  /** A day of eight strikes: the train comes after three; on some a flag goes up, and it comes after that too; the flag goes down at six. */
  const day = (flag: number | null, comes = true): void => {
    for (let h = 0; h < 8; h++) {
      a.step(["clock", h]);
      if (h === flag) a.step(["flag", "up"]);
      if (comes && (h === 3 || h === flag)) a.step(["train", "in"]);
      if (!comes && h === 3) a.step(["letter", "it"]);
      if (flag !== null && h === 6) a.step(["flag", "down"]);
    }
  };
  for (let d = 0; d < 24; d++) day(d % 2 === 0 ? null : [0, 1, 4, 5][(d >> 1) % 4]!);
  const its = (thing: string) => a.guesses().find((g) => g.then.of === "coming:train" && "value" in g.then && g.then.value === true && g.when.length === 1 && g.when[0]!.of === thing && "value" in g.when[0]!.to)?.id;
  const [three, up] = [its("clock"), its("flag")];
  assert.ok(three !== undefined && up !== undefined, `it knows that the train comes at three, and that it comes once the flag is up: ${JSON.stringify(a.guesses().filter((g) => g.then.of === "coming:train").map((g) => [g.when, g.then, g.held, g.failed]))}`);
  const before = a.events.all().length;
  const failed = (id: string): number => a.guesses().find((g) => g.id === id)!.failed;
  const was = [failed(three), failed(up)];
  day(2, false);
  const lines = a.events.all().slice(before).flatMap((r) => (r.kind !== "activity" ? [] : r.activityKind === "expectation" && r.entity === "train" && r.awaited === true ? [`waits ${[three, up].map((id) => (r.heldBy ?? []).includes(id))}`] : r.activityKind === "resistance-reading" && r.entity === "train" ? [`lost ${[three, up].map((id) => (r.heldBy ?? []).includes(id))}`] : []));
  // The flag goes up at two, and it always came at once: that is given up while three stands, by which it is waited for still, until three has passed.
  assert.deepEqual([...new Set(lines)], ["waits false,true", "waits true,false", "lost true,false"], lines.join("; "));
  assert.deepEqual([failed(three), failed(up)], was.map((n) => n + 1));
});

test("no term is set for it: what always came at once is soon given up, what may take long is waited for longer, and each time it was late is learned, given up or not", () => {
  assert.equal(tooLate([1, 1, 1, 1, 1, 1, 1, 1], 0, 1), false);
  assert.equal(tooLate([1, 1, 1, 1, 1, 1, 1, 1], 0, 2), true);
  assert.equal(tooLate([1, 9, 3, 6, 2, 8, 4, 7], 0, 6), false);
  assert.equal(tooLate([1, 9, 3, 6, 2, 8, 4, 7], 0, 40), true);
  // The clock stands at seven and dies; the train came at once each time, and comes no more.
  const met = Array.from({ length: 10 }, () => ["6 !train", "7 !train", "train", "8 !train"]).flat();
  const dead = lived(...met, "7 !train", ...Array.from({ length: 6 }, () => "letter !train"));
  assert.equal(held(seven, dead), "··········x", "it fails once, and is not waited for ever");
  assert.equal(apply(seven, dead), null);
  // Late by three each time: given up at first, and never after it was learned.
  const late = lived(...Array.from({ length: 12 }, () => ["7 !train", "letter !train", "letter !train", "letter train", "8 !train"]).flat());
  assert.match(held(seven, late), /^x{1,2}·+$/);
});

test("in the log a dead clock leaves no one waiting: one mismatch, and then its silence is foreseen", () => {
  const a = fixtureAgent(plain, undefined, true);
  days(a, 14, () => 0);
  for (let h = 0; h <= 3; h++) a.step(["clock", h], ["wind", h % 2]);
  const before = silences(a.events, "train").length;
  for (let i = 0; i < 40; i++) a.step(["wind", i % 2]);
  assert.match(silences(a.events, "train").slice(before).join(""), /^w{1,3}x·+$/);
});

test("what fell silent together is all known before any of it is told: what the log says failed, the tally says too, whatever the names", () => {
  // Every eighth hour a bell, its stroke another each time; a lamp the hour after it, but not always, and at times by itself.
  for (const [bell, lamp] of [["a-bell", "z-lamp"], ["z-bell", "a-lamp"]] as const) {
    let told = 0;
    for (const seed of [19, 24, 26]) {
      const a = fixtureAgent(undefined, undefined, true);
      const failed = (id: string): number => (a.data.get(id)!.payload as { readonly failed: number }).failed;
      let x = seed * 7919 + 17;
      const chance = (): number => (x = (x * 48271) % 2147483647) / 2147483647;
      let read = 0;
      let owed: { readonly id: string; readonly was: number }[] = [];
      for (let k = 0; k < 200; k++) {
        const lit = k % 8 === 1 ? chance() >= 0.25 : chance() < 0.1;
        a.step(["still", "here"], ["hour", k % 8], ...(k % 8 === 0 ? [[bell, k] as const] : []), ...(lit ? [[lamp, "lit"] as const] : []));
        for (const { id, was } of owed) {
          assert.ok(failed(id) > was, `${lamp}, ${seed}: ${id} failed before cycle ${k}, and is not told so`);
          told += 1;
        }
        owed = [];
        const all = a.events.all();
        for (; read < all.length; read++) {
          const e = all[read]!;
          if (e.kind !== "activity" || e.activityKind !== "resistance-reading" || e.entity !== lamp) continue;
          for (const id of e.heldBy ?? []) if ((a.data.get(id)?.payload as { readonly then?: { readonly of: string } } | undefined)?.then?.of === `coming:${lamp}`) owed.push({ id, was: failed(id) });
        }
      }
    }
    assert.ok(told >= 10, `${lamp}: ${told}`);
  }
});

test("how long it takes is told by what is at hand, and that it comes at all by the times remembered before that as well", () => {
  const before = (came: number, failed: number) => ({ came, failed });
  assert.equal(tooLate([4, 4], 0, 5), true, "by two days alone it is as likely as one in four to stay away");
  assert.equal(tooLate([4, 4], 0, 5, before(17, 1)), false);
  assert.equal(tooLate([4, 4], 0, 20, before(17, 1)), true, "and is given up all the same");
  assert.equal(tooLate([4, 4], 0, 5, before(1, 9)), true);
  const two = lived("7 !train", "letter !train", "letter train", "8 !train", "7 !train", "letter !train", "letter train", "8 !train", "7 !train", "letter !train", "letter !train", "letter !train");
  assert.equal(apply(seven, two), null);
  assert.notEqual(apply(seven, two, two.length, before(17, 1)), null);
  assert.equal(held(seven, two), "··x");
  assert.equal(tryOn(seven, two, before(17, 1)).map((t) => t.held).join(), "true,true", "of the third nothing is known yet");
  assert.deepEqual(tryLately(seven, two, 8, before(17, 1)).map((t) => t.held), [true, true]);
});

test("so what came each day, and twice is later than any at hand, is not given up; and the model is handed what was before", () => {
  const handed: { readonly waits: boolean; readonly before: number; readonly earlier: number }[] = [];
  /** What it went by, and how that had fared, as the mind says. */
  let by: readonly boolean[] = [];
  /** Goes by what waits and says that it comes, and else by what is said with no condition. */
  const model: Model = {
    concludes({ of, happened, learned }) {
      for (const g of learned) {
        // Of the times in its datum, those that are of a cycle before what is shown.
        const first = happened.find((h) => h.of === g.then.of)?.cycle ?? Infinity;
        const times = (a.data.get(g.id)?.payload as { readonly times?: readonly (readonly [number, string])[] } | undefined)?.times ?? [];
        const earlier = times.filter(([, id]) => !(Number(/^signal-(\d+)-/.exec(id)?.[1] ?? -1) >= first)).length;
        handed.push({ waits: waitsOn(g.when, g.then), before: g.before === undefined ? -1 : g.before.came + g.before.failed, earlier });
      }
      const said = learned.filter((g) => g.then.of === of && g.held > g.failed).flatMap((g) => ((s) => (s === null ? [] : [{ g, value: s.value }]))(apply({ when: g.when, then: g.then }, happened, happened.length, g.before)));
      const best = said.find((s) => s.value === true && s.g.when.length > 0) ?? said[0];
      if (best !== undefined && best.g.before !== undefined) by = best.g.lately;
      return best === undefined ? null : { value: best.value, from: said.filter((s) => s.value === best.value).map((s) => s.g.id) };
    },
  };
  const a = fixtureAgent(model, undefined, true);
  /** Days of 28 cycles: a bell in the second, and a lamp so many after it. Of these days two and a half are at hand. */
  const day = (after: number): string => {
    const was = silences(a.events, "lamp").length;
    for (let i = 0; i < 28; i++) a.step(["still", "here"], ...(i === 1 ? [["bell", "rings"] as const] : []), ...(i === 1 + after ? [["lamp", "lit"] as const] : []));
    return silences(a.events, "lamp").slice(was).join("");
  };
  for (const n of [1, 2, 3, 1, 2, 3, 1, 2, 1, 3, 2, 1, 3, 2, 1, 3, 1, 1, 1]) day(n);
  assert.deepEqual([3, 5, 5].map((n) => day(n).slice(0, 8)), ["··ww····", "··wwww··", "··wwww··"]);
  assert.ok(handed.every((g) => (g.before >= 0) === g.waits), "of what waits, and of nothing else");
  assert.ok(Math.max(...handed.map((g) => g.before)) >= 8);
  assert.deepEqual(handed.filter((g) => g.before > g.earlier), [], "nothing that is shown is counted as before it too");
  assert.deepEqual(by.slice(-3), [true, true, true], "and it is told of each time by the same");
});
