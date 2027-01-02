/** What stays open before the mind (questions.ts). A rooster, the sky, the wind and the rain. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureAgent } from "./fixture-agent.js";
import { actAs, type Guess } from "./guess.js";
import { apply } from "./guess.js";
import type { Kept } from "./coming.js";
import { MIND_CLEAR, MIND_TALLY_LATELY } from "./decisions.js";
import type { Accounts, Model, Puzzle } from "./model.js";
import { besideIt, isClear, isQuestion, momentsOf, type QuestionDatum } from "./questions.js";

let n = 0;
const kept = (of: string, value: unknown, cycle: number): Kept => ({ of, value, cycle, id: `${of}@${cycle}#${n++}` });
const none: Accounts = { causes: [{ because: "unseen", likely: 1 }], links: [] };
/** Goes by the guess that lately held most often; of as good ones, by the one with more conditions. What it is asked of a question is kept in `asked`. */
const plain = (accounts?: Model["accounts"]): Model => ({
  concludes({ of, happened, learned }) {
    const said = learned.filter((g) => g.then.of === of).flatMap((g) => ((s) => (s === null ? [] : [{ g, value: s.value, rate: (g.held + 1) / (g.held + g.failed + 2) }]))(apply({ when: g.when, then: g.then } as Guess, happened)));
    const best = said.sort((a, b) => b.rate - a.rate || b.g.when.length - a.g.when.length)[0];
    return best === undefined ? null : { value: best.value, from: [best.g.id] };
  },
  ...(accounts !== undefined ? { accounts } : {}),
});
/** A day of eight strikes: the rooster at two unless it is still, the sky at three and at seven. */
function day(a: ReturnType<typeof fixtureAgent>, still = false, rain = false): void {
  for (let h = 0; h < 8; h++) a.step(["clock", h], ...(rain && h === 1 ? [["rain", "hard"] as const] : []), ...(h === 2 && !still ? [["rooster", "crows"] as const] : []), ...(h === 3 ? [["sky", "light"] as const] : h === 7 ? [["sky", "dark"] as const] : []));
}
const questions = (a: ReturnType<typeof fixtureAgent>) => a.data.entries().filter(([, d]) => d.open.domain === "mind" && isQuestion(d.payload)).map(([id, d]) => ({ id, kind: d.open.kind, ...(d.payload as QuestionDatum) }));
const ofRooster = (a: ReturnType<typeof fixtureAgent>) => questions(a).filter((q) => q.question.of === "coming:rooster" && q.question.came === false);

test("the times it was odd are laid beside the times it was as it is, and none at which it was not looked for", () => {
  const happened: Kept[] = [];
  for (let d = 0; d < 4; d++) {
    for (let h = 0; h < 4; h++) {
      const cycle = d * 4 + h;
      happened.push(kept("clock", h, cycle));
      if (h === 2 && d < 3) happened.push(kept("coming:rooster", true, cycle), kept("rooster", "crows", cycle));
      else happened.push(kept("coming:rooster", false, cycle));
      if (h === 3) happened.push(kept("sky", "light", cycle));
    }
  }
  happened.push({ ...actAs({ by: "hand", do: "press" }), cycle: 14, id: "act" } as Kept);
  const odd = happened.find((h) => h.of === "coming:rooster" && h.cycle === 14)!;
  const question = { of: "coming:rooster", came: false }, at = [[odd.cycle, odd.id]] as const;
  const beside = besideIt(question, at, happened);
  // The first cycle at hand may be there in part: what bears on the time nearest to it is read from the log.
  const read: number[] = [];
  const log = (from: number, to: number): readonly Kept[] => (read.push(from), happened.filter((h) => h.cycle >= from && h.cycle <= to));
  const moments = momentsOf({ question, at, beside }, happened, 20, log);
  assert.deepEqual(read, [0]);
  assert.deepEqual(moments.map((m) => m.known), [2, 2, 2, 2]);
  assert.equal(momentsOf({ question, at, beside }, happened, 15, log).at(-1)!.known, 0, "what may still come around the last has not all had its time");
  assert.deepEqual(moments.map((m) => [m.cycle, m.odd]), [[2, false], [6, false], [10, false], [14, true]], "of all the hours at which it did not crow, only the one");
  for (const m of moments) {
    assert.deepEqual(m.around.filter((x) => x.of === "sky"), [{ of: "sky", value: "light", after: 1 }], "the sky grew light with it and without it");
    assert.ok(![...m.stood, ...m.around].some((x) => x.of === "rooster" || x.of === "coming:rooster"), "nothing is set beside itself");
    assert.deepEqual(m.stood.find((x) => x.of === "clock"), { of: "clock", value: 2 });
  }
});

test("what goes against what was learned is kept as a question; and to foresee it is not to have answered it", () => {
  const a = fixtureAgent(plain(() => none), undefined, true);
  for (let d = 0; d < 12; d++) day(a);
  assert.deepEqual(ofRooster(a), []);
  day(a, true);
  const [q] = ofRooster(a);
  assert.ok(q !== undefined && q.kind === "question" && q.at.length === 1, JSON.stringify(questions(a)));
  for (let d = 0; d < 9; d++) day(a, true);
  const seals = a.events.all().filter((r) => r.kind === "activity" && r.activityKind === "cycle-seal").slice(-8);
  assert.ok(seals.every((r) => r.kind === "activity" && r.activityKind === "cycle-seal" && (r.activity.silent ?? []).every((s) => s.entity !== "rooster" || s.foreseen !== undefined)), "its silence is foreseen by now");
  assert.equal(ofRooster(a).length, 1, "and is one question still");
  assert.equal(ofRooster(a)[0]!.kind, "question", "that stands open");
  assert.ok(ofRooster(a)[0]!.at.length <= MIND_TALLY_LATELY);
});

test("the model makes of it several accounts, that are kept as imagined, are no evidence, and close it where one stands clearly above the others", () => {
  const asked: Puzzle[] = [];
  const rain: Accounts = { causes: [{ because: { of: "rain", value: "hard" }, likely: 0.97 }, { because: "unseen", likely: 0.03 }], links: [{ of: "sky", value: "light", needs: 0.1, anyway: 0.8, otherwise: 0.1, together: 0.5 }] };
  const a = fixtureAgent(plain((p) => (asked.push(p), p.of === "coming:rooster" ? rain : none)), undefined, true);
  const b = fixtureAgent(plain(), undefined, true);
  for (const x of [a, b]) {
    for (let d = 0; d < 12; d++) day(x);
    day(x, true, true);
    for (let d = 0; d < 3; d++) day(x);
  }
  const [q] = ofRooster(a);
  assert.deepEqual(q?.simulated, rain);
  assert.equal(q!.kind, "question-answered");
  assert.ok(asked.some((p) => p.of === "coming:rooster" && p.moments.some((m) => m.odd) && p.moments.some((m) => !m.odd) && p.learned.length > 0));
  // What the model answers decides neither what is learned nor where the mind looks.
  const learned = (x: typeof a): readonly unknown[] => x.guesses().map(({ id, times, ...g }) => g);
  const looked = (x: typeof a): readonly unknown[] => x.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? [(r.activity.steep ?? []).map(({ entity, slope, looked }) => [entity, slope, looked])] : []));
  assert.ok(looked(a).flat().length > 0);
  assert.deepEqual(learned(a), learned(b), "the same is learned, whether it was answered or not");
  assert.deepEqual(looked(a), looked(b), "and the mind looks where it would have");
  assert.equal(ofRooster(b)[0]!.simulated, undefined, "and of a model that gives no accounts, it stays a question without any");
  assert.equal(ofRooster(b)[0]!.kind, "question");
});

test("what is no account is not kept", () => {
  for (const bad of [null, {}, { causes: [], links: [{ of: "sky", needs: 2, anyway: 0, otherwise: 0, together: 0 }] }, { causes: [{ because: "unseen", likely: Number.NaN }], links: [] }]) {
    const a = fixtureAgent(plain(() => bad as Accounts), undefined, true);
    assert.throws(() => { for (let d = 0; d < 15; d++) day(a, d > 11); }, /what the model concluded is not in the form/, JSON.stringify(bad));
    assert.deepEqual(ofRooster(a).filter((q) => q.simulated !== undefined), []);
  }
});

test("clear is one that was seen, and not that a party was there which was not", () => {
  const with_ = (because: Accounts["causes"][number]["because"], likely: number): Accounts => ({ causes: [{ because, likely }], links: [] });
  assert.equal(isClear(undefined), false);
  assert.equal(isClear(with_("unseen", 1)), false);
  assert.equal(isClear(with_({ of: "rain", came: true }, MIND_CLEAR)), true);
  assert.equal(isClear(with_({ of: "rain", came: true }, MIND_CLEAR - 0.01)), false);
});

test("made anew from the store while a question is open, the mind goes on as if it had never stopped", () => {
  const model = plain(({ moments }) => ({ causes: [{ because: "unseen", likely: 1 / (1 + moments.length) }], links: [] }));
  const lives = [false, true].map((stops) => {
    const a = fixtureAgent(model, undefined, true);
    for (let d = 0; d < 12; d++) day(a);
    day(a, true, true);
    if (stops) a.use(model);
    for (let d = 0; d < 5; d++) day(a, d % 2 === 0, d === 0);
    return { marks: a.marks(), questions: questions(a).map(({ id, at, ...q }) => ({ ...q, times: at.length })), guesses: a.guesses().map(({ id, ...g }) => g) };
  });
  for (const what of ["marks", "questions", "guesses"] as const) assert.deepEqual(lives[1]![what], lives[0]![what], what);
});

test("a question outlasts what is at hand: what was around its times is read again from the log, and is the same as when it was", () => {
  const asked: Puzzle[] = [];
  const a = fixtureAgent(plain((p) => (p.of === "coming:rooster" && asked.push(p), none)), undefined, true);
  for (let d = 0; d < 12; d++) day(a);
  day(a, true, true);
  for (let d = 0; d < 3; d++) day(a);
  const before = asked.at(-1)!.moments.filter((m) => m.odd);
  assert.equal(before.length, 1);
  // Two thousand returns later nothing of that day is at hand.
  for (let i = 0; i < 90; i++) for (let j = 0; j < 8; j++) a.step(["clock", j], ["wind", (i + j) % 3], ["leaf", (i * j) % 5], ...(j === 2 ? [["rooster", "crows"] as const] : []));
  const after = asked.at(-1)!.moments.filter((m) => m.odd && m.cycle === before[0]!.cycle);
  assert.ok(asked.at(-1)!.moments.some((m) => m.cycle > 13 * 8 + 400), "asked again long after");
  assert.deepEqual(after, before);
});

test("among many things what is at hand is few days: a question asked for the first time looks further back for the times it was as usual", () => {
  const asked: Puzzle[] = [];
  const a = fixtureAgent(plain((p) => (p.of === "coming:rooster" && asked.push(p), none)), undefined, true);
  const crowded = (still: boolean): void => {
    for (let h = 0; h < 8; h++) a.step(["clock", h], ...Array.from({ length: 24 }, (_, i): [string, number] => ["leaf", i]), ...(h === 2 && !still ? [["rooster", "crows"] as const] : []));
  };
  for (let d = 0; d < 20; d++) crowded(false);
  crowded(true);
  crowded(false);
  const cycles = asked.at(-1)!.moments.filter((m) => !m.odd).map((m) => m.cycle);
  assert.equal(cycles.length, MIND_TALLY_LATELY);
  assert.ok(cycles.every((c, i) => c % 8 === 2 && (i === 0 || c > cycles[i - 1]!)), JSON.stringify(cycles));
});
