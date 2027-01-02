/**
 * What does not come is learned from (protocol §6.4, §6.6; mind/coming.ts): whether a thing
 * comes, apart from what it says when it does.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { readForeseenSilences } from "../conformance/foreseen-silences.js";
import { OWN_CHANNEL } from "../loop/decisions.js";
import { silentAt, type ExpectationActivity } from "../store/resist-event.js";
import { fixtureAgent } from "./fixture-agent.js";
import { isOwnAct, type Happening } from "./guess.js";
import { loadModel } from "./load.js";
import type { Model, Question } from "./model.js";
import { standingModel } from "./models/standing.js";

const geera = await loadModel({ code: fileURLToPath(import.meta.resolve("dil-core/models/geera-2.js")) });
const EFFECTORS = ["on", "off"].map((id) => ({ id, does: ["press"] }));

/** An agent before a lamp and something that is always there; it presses what it is told to, and what the mind last reasoned from is kept. */
function before(model: Model = geera) {
  let press: string | null = null;
  let asked: Question | undefined;
  const watched = (m: Model): Model => ({
    ...m,
    concludes: (q) => (q.of === "still" && (asked = structuredClone(q)), m.concludes(q)),
    propose: (c) => (c.entityId === "still" && press !== null ? { action: { by: press, do: "press" } } : null),
  });
  const agent = fixtureAgent(watched(model), undefined, true, { effectors: EFFECTORS });
  return {
    agent,
    renew: () => agent.use(watched(model)),
    asked: () => asked!,
    step(does: string | null, lamp?: string) {
      press = does;
      agent.step(["still", "here"], ...(lamp !== undefined ? [["lamp", lamp] as const] : []));
    },
    /** What the mind would conclude, were these done one after the other from where it stands: of each, whether the lamp then comes, and what it says. */
    were(...acts: readonly (string | null)[]) {
      const { learned, likenesses, happened } = asked!;
      const now = Math.max(...happened.map((h) => h.cycle));
      let so: Happening[] = happened.filter((h) => !(isOwnAct(h.of) && h.cycle === now)).slice();
      return acts.map((act, i) => {
        so = [...so, ...EFFECTORS.map(({ id }) => ({ of: `own act:${id}`, value: id === act ? "press" : null, cycle: now + i }))];
        const of = (thing: string): unknown => model.concludes({ of: thing, happened: so, learned, likenesses })?.value;
        const comes = of("coming:lamp");
        so = [...so, ...(comes !== undefined ? [{ of: "coming:lamp", value: comes, cycle: now + i + 1 }] : [])];
        if (comes === false) return "nothing";
        const says = of("lamp");
        so = [...so, { of: "lamp", value: says, cycle: now + i + 1 }];
        return says;
      });
    },
  };
}

/** What is pressed in a cycle: on for the first thirty now and then, and after that off too. */
const plan = (k: number): string | null => (k < 30 ? (k % 3 === 0 ? "on" : null) : k % 13 === 4 ? "off" : k % 3 === 0 ? "on" : null);

/** The lamp stays as it was put. `kills`: once put off it returns nothing, and is mended after so many cycles. */
function live(w: ReturnType<typeof before>, cycles: number, kills: number | null, each: (k: number, dead: boolean) => void = () => undefined): void {
  let lit = false;
  let mended = -1;
  let did: string | null = null;
  for (let k = 0; k < cycles; k++) {
    if (did === "off") {
      lit = false;
      if (kills !== null && k >= mended) mended = k + kills;
    } else if (did === "on" && k >= mended) lit = true;
    did = plan(k);
    w.step(did, k < mended ? undefined : lit ? "lit" : "dark");
    each(k, k < mended);
  }
}

test("what can be put on again and what cannot are told apart by what was met, with nothing said of either", () => {
  const back = before();
  live(back, 200, null);
  assert.deepEqual(back.were("off", "on"), ["dark", "lit"], "off, and on again");

  const gone = before();
  live(gone, 200, Infinity);
  assert.deepEqual(gone.were("on"), ["nothing"], "it comes no more, whatever is pressed");

  // Mended by someone soon after and put out again, often enough: then it is known, before it is done, what it brings.
  const mended = before();
  const told: unknown[] = [];
  live(mended, 260, 7, (k, dead) => void (k > 200 && !dead && told.push(mended.were("off")[0])));
  assert.ok(told.length > 10 && told.every((x) => x === "nothing"), "seen from where it still comes");
});

test("a thing that is gone is known to be within a few cycles", () => {
  const w = before();
  let died = -1;
  let known = -1;
  live(w, 120, Infinity, (k, dead) => {
    if (dead && died < 0) died = k;
    if (dead && known < 0 && w.were("on")[0] === "nothing") known = k;
  });
  assert.ok(died > 0 && known > died && known - died <= 6, `gone at ${died}, known at ${known}`);
});

test("what a thing says when it comes is learned as if it had never been silent", () => {
  // Its words go round, and it comes in some cycles and not in others.
  const comes = (k: number): boolean => ((k * 2654435761) >>> 7) % 100 < 50;
  const agent = fixtureAgent(geera, undefined, true);
  let n = 0;
  for (let k = 0; k < 160; k++) agent.step(["still", "here"], ...(comes(k) ? [["who", ["red", "blue", "green"][n++ % 3]!] as const] : []));
  // What it says is never missed: what goes against the mind is that it came, where it was not expected to.
  const failed = agent.events.all().filter((r) => r.kind === "scar" && r.anchor.cycle > 30 && r.event.source_id === "who");
  assert.ok(failed.every((r) => r.kind === "scar" && (r.event.expected as { readonly expected?: unknown }).expected === "silence"));
  assert.ok(!agent.marks("who").slice(-40).includes("?"));
});

const absences = (w: ReturnType<typeof before>): number[] =>
  w.agent.events.all().flatMap((r) => (r.kind === "scar" && r.event.mismatch_kind === "absence" && r.datumId === undefined ? [r.anchor.cycle] : []));

test("a silence the mind foresees is no mismatch: what is gone for good fails it a few times, and no more", () => {
  const w = before();
  live(w, 200, Infinity);
  const gone = w.agent.events.all().filter((r) => r.kind === "activity" && r.activityKind === "expectation" && r.silence === true);
  assert.ok(absences(w).length <= 6 && gone.length > 150, `${absences(w).length} failed, ${gone.length} foreseen`);
  assert.equal(readForeseenSilences(w.agent.events.all()).defect, undefined);
  // Mended when no one looks for it any more: that it comes is what goes against the mind, and what had said it would not is scarred.
  const at = w.agent.events.size();
  w.step(null, "dark");
  const back = w.agent.events.all().slice(at).filter((r) => r.kind === "scar");
  assert.ok(back.length >= 2 && back.every((r) => r.kind === "scar" && (r.event.expected as { expected: unknown }).expected === "silence"));
  assert.ok(back.some((r) => r.kind === "scar" && (r.scar.payload as { then?: { of: string } }).then?.of === "coming:lamp"));
});

const quiet = (w: ReturnType<typeof before>) =>
  w.agent.events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.silence === true);

test("a mind that concludes nothing expects nothing, and no silence is a mismatch: the log says so, and what had spoken", () => {
  const w = before({ ...standingModel, concludes: () => null });
  live(w, 60, Infinity);
  assert.deepEqual(absences(w), []);
  assert.ok(quiet(w).length > 20 && quiet(w).every((r) => r.unforeseen === true && r.heldBy === undefined));
  assert.ok(quiet(w).some((r) => r.unconcluded !== undefined), "what it had learned spoke, and it concluded nothing by it");
  // Nothing went against it, so there is nothing to say it had learned already.
  assert.ok(w.agent.events.all().every((r) => !(r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.passedOver?.some((p) => p.entity === "coming:lamp" && p.why === "learned-already"))));
  assert.equal(readForeseenSilences(w.agent.events.all()).defect, undefined);
});

test("what always came is expected, and its first silence is a mismatch; what came but once is not", () => {
  const always = fixtureAgent(geera, undefined, true);
  for (let k = 0; k < 10; k++) always.step(["still", "here"], ["lamp", "lit"]);
  for (let k = 0; k < 12; k++) always.step(["still", "here"]);
  const failed = (a: typeof always) => a.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.silent ?? []).flatMap((s) => (s.scar === undefined ? [] : [a.events.all()[s.scar]!])) : []));
  // One silence does not undo what so many returns taught; a few do, and then silence is what is expected.
  assert.deepEqual(failed(always).map((r) => r.kind === "scar" && r.anchor.cycle), [10, 11, 12, 13]);
  assert.ok(failed(always).every((r) => r.kind === "scar" && JSON.stringify(r.event.expected).includes("lit")), "and what was expected is what it would have said");
  const first = always.events.all().find((r) => r.kind === "activity" && r.activityKind === "expectation" && r.silence === true);
  assert.ok(first?.kind === "activity" && first.activityKind === "expectation" && first.cycleMark === 14 && first.unforeseen === undefined);

  const once = fixtureAgent(geera, undefined, true);
  once.step(["still", "here"], ["lamp", "lit"]);
  for (let k = 0; k < 8; k++) once.step(["still", "here"]);
  assert.deepEqual(failed(once), []);
});

/** A thing that is there in each of so many cycles and says what no one could tell, and what is asked of it. */
function die(cycles: number, model: Model = geera) {
  const agent = fixtureAgent(model, undefined, true);
  for (let k = 0; k < cycles; k++) agent.step(["still", "here"], ["die", ((k * 2654435761) >>> 9) % 6]);
  return { agent, coming: () => agent.guesses().filter((g) => g.then.of === "coming:die") };
}

test("what is always there is expected though no one can tell what it will say", () => {
  for (const cycles of [5, 20, 60, 100]) {
    const { agent, coming } = die(cycles);
    const [comes] = coming();
    agent.step(["still", "here"]);
    const at = agent.events.all().find((r) => r.kind === "activity" && r.activityKind === "resistance-reading" && r.entity === "die");
    assert.ok(at?.kind === "activity" && at.activityKind === "resistance-reading" && at.cycleMark === cycles && at.heldBy!.includes(comes!.id), `after ${cycles} cycles`);
  }
});

test("that a thing comes is written once, and told at its first silence of every return at hand", () => {
  const { agent, coming } = die(30);
  assert.deepEqual(coming().map(({ when, then, failed }) => ({ when, then, failed })), [{ when: [], then: { of: "coming:die", value: true }, failed: 0 }]);
  assert.ok(coming()[0]!.held < 10, "as it was when it was taken");
  const { id } = coming()[0]!;
  const revisions = () => agent.events.all().filter((r) => r.kind === "activity" && r.activityKind === "revision" && r.datumId === id);
  assert.equal(revisions().length, 0);
  agent.step(["still", "here"]);
  agent.step(["still", "here"]);
  const [g] = coming();
  assert.deepEqual([g!.held, g!.failed, g!.lately.length], [30, 1, 16]);
  assert.equal(revisions().length, 1);
  const seal = agent.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.cycle === 31 ? [r.activity] : []))[0]!;
  const from = seal.written!.find((x) => x.datumId === id)!.builtFrom;
  assert.ok(from.length === 31 && from.filter((x) => x.startsWith("signal-")).length === 30 && from.at(-1)!.startsWith("event:"), "each return it rests on, and the silence");
  // One that has failed is told at every return, and goes on being when its silence is no more at hand.
  for (let k = 0; k < 90; k++) agent.step(["still", "here"], ["die", k % 5]);
  assert.ok(coming()[0]!.held >= 30 + 85, `${coming()[0]!.held}`);
});

test("the model is asked whether a thing comes in the same words whether it has or not", () => {
  const asked: Question[][] = [[], []];
  for (const [i, there] of [true, false].entries()) {
    const { agent } = die(20, { ...geera, concludes: (q) => (q.of === "coming:die" && asked[i]!.push(structuredClone(q)), geera.concludes(q)) });
    agent.step(["still", "here"], ...(there ? [["die", 1] as const] : []));
  }
  assert.equal(asked[0]!.length, asked[1]!.length);
  assert.deepEqual(asked[0]!.at(-1), asked[1]!.at(-1));
});

test("that a thing never silent comes is no part of what anything else is reasoned from", () => {
  const seen: Question[] = [];
  die(40, { ...geera, concludes: (q) => (seen.push(structuredClone(q)), geera.concludes(q)) });
  const others = seen.filter((q) => !q.of.startsWith("coming:"));
  assert.ok(others.length > 0 && others.every((q) => !JSON.stringify([q.happened, q.learned]).includes("coming:")));
  assert.ok(seen.filter((q) => q.of.startsWith("coming:")).every((q) => q.happened.every((h) => h.of === q.of || !h.of.startsWith("coming:"))));
});

test("of what the keeper sends, that it comes is not learned: its not coming is no silence", () => {
  const agent = fixtureAgent(geera, undefined, true);
  const sent = (from: string, entity: string) => ({ source_id: from, raw_payload: { entity, value: "word" }, t: 0 });
  for (let k = 0; k < 10; k++) agent.run({ signals: [sent(OWN_CHANNEL, "keeper"), sent("ch", "still")], changes: [] });
  assert.deepEqual(agent.guesses().map((g) => g.then.of).filter((of) => of.startsWith("coming:")), ["coming:still"]);
});

test("a mind that starts anew before the first silence learns from it the same", () => {
  const [a, b] = [die(40), die(40)];
  b.agent.use(geera);
  for (const x of [a, b]) for (let k = 0; k < 6; k++) x.agent.step(["still", "here"]);
  assert.deepEqual(a.agent.guesses(), b.agent.guesses());
  assert.ok(a.coming().some((g) => g.failed > 0));
});

test("a silence where it was concluded that the thing comes goes against what said so, and what said with what", () => {
  const agent = fixtureAgent(geera, undefined, true);
  // Twice there and once not, over and over; and then not there when it was to be.
  for (let k = 0; k < 60; k++) agent.step(["still", "here"], ...(k % 3 !== 2 ? [["who", "red"] as const] : []));
  agent.step(["still", "here"]);
  const reading = agent.events.all().find((r) => r.kind === "activity" && r.activityKind === "resistance-reading" && r.cycleMark === 60 && r.entity === "who");
  assert.ok(reading?.kind === "activity" && reading.activityKind === "resistance-reading");
  const said = new Set(agent.guesses().filter((g) => reading.heldBy!.includes(g.id)).map((g) => g.then.of));
  assert.deepEqual([...said].sort(), ["coming:who", "who"]);
});

test("where all is known to be silent, that nothing comes of what is done is no mismatch", () => {
  const agent = fixtureAgent(geera, undefined, true);
  for (let k = 0; k < 10; k++) agent.step(["still", "here"], ["lamp", "lit"]);
  for (let k = 0; k < 40; k++) agent.step();
  const failed = agent.events.all().flatMap((r) => (r.kind === "scar" && r.anchor.cycle > 20 ? [r.event.source_id] : []));
  assert.deepEqual(failed, []);
  assert.equal(readForeseenSilences(agent.events.all()).defect, undefined);
});

test("what goes against what was concluded, and not against what was learned, is said to be so, of whether it came and not of what it says", () => {
  const model: Model = { ...geera, concludes: (q) => {
    const of = q.learned.filter((g) => g.then.of === q.of);
    return q.of === "coming:who" && of.length > 0 ? { value: false, from: [of[0]!.id] } : geera.concludes(q);
  } };
  const agent = fixtureAgent(model, undefined, true);
  // It comes twice and then not, over and over.
  for (let k = 0; k < 90; k++) agent.step(["still", "here"], ...(k % 3 !== 2 ? [["who", "red"] as const] : []));
  const over = agent.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" && r.activity.cycle > 60 ? [(r.activity.passedOver ?? []).map((p) => [p.entity, p.why, p.of?.split("-")[0]])] : []));
  assert.equal(over.length, 29);
  for (const [i, of] of over.entries()) assert.deepEqual(of, (61 + i) % 3 !== 2 ? [["coming:who", "learned-already", "signal"]] : [], `cycle ${61 + i}`);
});

test("what the model sends another when it is asked at the end of the arrivals is recorded in that cycle, though nothing came", () => {
  let sent: { to: string; sent: unknown; returned: unknown }[] = [];
  const w = before({ ...geera, concludes: (q) => (q.of.startsWith("coming:") && sent.push({ to: "local", sent: q.of, returned: null }), geera.concludes(q)), exchanged: () => sent.splice(0) });
  live(w, 60, Infinity);
  w.agent.step();
  const cycles = w.agent.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "exchange" ? [r.cycleMark] : []));
  assert.equal(cycles.at(-1), 60);
});

test("what the model proposes on a silence, it is asked of those that failed it only", () => {
  const told: string[] = [];
  const w = before({ ...geera, proposeOnSilence: (s) => (told.push(s.record), null) });
  live(w, 120, 7);
  const log = w.agent.events.all();
  assert.ok(told.length > 0 && told.every((x) => log[Number(x.slice(6))]!.kind === "scar"));
});

test("it is learned the same whatever the model, one that hears no silence among them", () => {
  const lives = [geera, standingModel, { ...standingModel, proposeOnSilence: () => null }].map((m) => {
    const w = before(m);
    live(w, 120, 7);
    return w.agent.guesses();
  });
  assert.ok(lives[0]!.some((g) => g.then.of === "coming:lamp"));
  assert.deepEqual(lives[1], lives[0]);
  assert.deepEqual(lives[2], lives[0]);
});

test("of several that fall silent together the same is learned, whichever of them were foreseen", () => {
  const comes = (k: number, i: number): boolean => k < 3 || (k + i) % (i + 2) === 0;
  const run = (model: Model) => {
    const a = fixtureAgent(model, undefined, true);
    for (let k = 0; k < 60; k++) a.step(["still", "here"], ...["d", "a", "c", "b"].flatMap((of, i) => (comes(k, i) ? [[of, "x"] as const] : [])));
    return a.guesses().map(({ when, then, held, failed, lately }) => JSON.stringify({ when, then, held, failed, lately })).sort();
  };
  const some = run({ ...geera, concludes: (q) => (q.of === "coming:b" ? null : geera.concludes(q)) });
  assert.deepEqual(some, run(geera));
});

test("a mind that starts anew has from the store what it was told of silence, and learns on as if it had not stopped", () => {
  const lives = [false, true].map((renewed) => {
    const w = before();
    live(w, 150, 7, (k) => void (renewed && k % 10 === 9 && w.renew()));
    return { happened: w.asked().happened, guesses: w.agent.guesses(), marks: w.agent.marks() };
  });
  assert.deepEqual(lives[1], lives[0]);
});

test("each silence waits its turn like a return, and a mind that starts anew keeps the turns", () => {
  const comes = (k: number, i: number): boolean => (((k + 1) * (i + 3) * 2654435761) >>> 9) % 100 < 60;
  const run = (stops: readonly number[]) => {
    const a = fixtureAgent(geera, undefined, true);
    for (let k = 0; k < 40; k++) {
      if (stops.includes(k)) a.use(geera);
      a.step(["still", "here"], ...["a", "b", "c", "d"].flatMap((of, i) => (k < 2 || comes(k, i) ? [[of, "x"] as const] : [])));
    }
    const log = a.events.all();
    // A start leaves records of its own, so a silence is named here by the cycle that found it.
    const named = (xs: readonly { readonly entity: string; readonly of?: string }[] = []) =>
      xs.map(({ entity, of = "" }) => [entity, of.startsWith("event:") ? ((r) => (r.kind === "scar" ? `silent in ${r.anchor.cycle}` : r.kind === "activity" && r.activityKind === "expectation" ? `silent in ${r.cycleMark}` : of))(log[Number(of.slice(6))]!) : of]);
    return { guesses: a.guesses(), turns: log.flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? [[named(r.activity.passedOver), named(r.activity.takenUp), named(r.activity.steep)]] : [])) };
  };
  const whole = run([]);
  assert.ok(whole.turns.some(([left]) => left!.some(([entity, of]) => entity!.startsWith("coming:") && of!.startsWith("silent in "))), "met once, it waits");
  for (const at of [4, 5, 7, 11, 19, 30]) assert.deepEqual(run([at]), whole, `stopped before cycle ${at}`);
});

test("what fell silent before the mind was stopped is told when it runs again, and stands where it happened", () => {
  let mind = true;
  let asked: Question | undefined;
  let press = false;
  const agent = fixtureAgent(
    { ...geera, concludes: (q) => (q.of === "still" && (asked = structuredClone(q)), geera.concludes(q)), propose: (c) => (press && c.entityId === "still" ? { action: { by: "on", do: "press" }, expects: { of: "lamp" } } : null) },
    undefined, false, { effectors: EFFECTORS, parts: () => ({ sensing: true, mind, effector: true }) },
  );
  for (let k = 0; k < 12; k++) {
    press = k === 5;
    mind = k !== 7 && k !== 8 && k !== 9;
    agent.step(["still", "here"], ...(k < 6 ? [["lamp", "dark"] as const] : []));
  }
  const silent = agent.events.all().flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.silent ?? []).map((s) => [s.entity, r.activity.cycle]) : [])).filter(([of]) => of === "lamp");
  assert.deepEqual(silent, [["lamp", 6]]);
  const { happened } = asked!;
  const at = happened.findIndex((h) => h.of === "coming:lamp" && h.value === false);
  assert.equal(happened[at]?.cycle, 6);
  assert.ok(happened.slice(0, at).every((h) => h.cycle <= 6 && !(isOwnAct(h.of) && h.cycle === 6)));
  assert.ok(happened.slice(at + 1).every((h) => h.cycle > 6 || isOwnAct(h.of)));
});

test("the cycle's record names what fell silent, and each guess of it what it was found from", () => {
  const w = before();
  live(w, 120, 7);
  const log = w.agent.events.all();
  const silent = log.flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.silent ?? []).map((s) => ({ ...s, cycle: r.activity.cycle })) : []));
  assert.ok(silent.length > 0);
  for (const { cycle, ...s } of silent) {
    const r = log[silentAt(s)]!;
    if (s.scar !== undefined) assert.ok(r.kind === "scar" && r.event.mismatch_kind === "absence" && r.anchor.cycle === cycle);
    else assert.ok(r.kind === "activity" && r.activityKind === "expectation" && r.silence === true && r.delta === 0 && (r.heldBy === undefined) === (s.unforeseen !== undefined) && r.cycleMark === cycle);
  }
  const written = log.flatMap((r) => (r.kind === "activity" && r.activityKind === "cycle-seal" ? (r.activity.written ?? []) : [])).filter((x) => x.open.about === "coming:lamp");
  assert.ok(written.length > 0 && written.every((x) => x.builtFrom.length > 0));
  assert.ok(written.some((x) => x.builtFrom.some((from) => silent.some((s) => `event:${silentAt(s)}` === from))));
});

test("what returns under the name the mind keeps for it is not learned from", () => {
  const agent = fixtureAgent(geera, undefined, true);
  for (let k = 0; k < 20; k++) agent.step(["coming:lamp", k % 2 === 0], ["still", "here"]);
  assert.ok(!agent.guesses().some((g) => JSON.stringify(g).includes("coming:lamp")));
  assert.ok(agent.guesses().some((g) => g.then.of === "coming:still"), "as is learned of what came by its own name");
});

test("the hand's missing word is no silence of a thing: that it is not known what was done says it already", () => {
  let asked: Question | undefined;
  const agent = fixtureAgent(
    { ...geera, concludes: (q) => ((asked = structuredClone(q)), geera.concludes(q)), propose: (c) => (c.entityId === "still" ? { action: { by: "on", do: "press" } } : null) },
    undefined, true, { effectors: EFFECTORS, hand: () => [] },
  );
  for (let k = 0; k < 20; k++) agent.step(["still", "here"]);
  const names = new Set(asked!.happened.map((h) => h.of));
  assert.deepEqual([...names].sort(), ["own act:off", "own act:on", "still"]);
});

test("a guess is weighed by the times it spoke, however long ago, and not by those only that are at hand", () => {
  // It comes once in twelve hours, and is silent the eleven others.
  const asked: Question["learned"][] = [];
  const watching: Model = { ...standingModel, concludes: (q) => (q.of === "coming:who" && asked.push(q.learned), standingModel.concludes(q)) };
  const a = fixtureAgent(watching, undefined, true);
  for (let h = 0; h < 30 * 12; h++) a.step(["clock", h % 12], ...(h % 12 === 0 ? [["who", "hi"] as const] : []));
  const its = asked.at(-1)!.find((g) => g.then.of === "coming:who" && "value" in g.then && g.then.value === true && g.when.some((c) => c.of === "clock"));
  assert.ok(its !== undefined);
  assert.equal(its.lately.length, 16, "of 64 returns and silences at hand six are of this hour");
  assert.ok(its.lately.every((held) => held));
});

test("what stands beside a time is not taken for how it held: that is looked up where it is, in what came and in the record of what did not", () => {
  const weighed = ["as it was", "counts that lie", "times that never were"].map((how) => {
    let asked: Question["learned"] = [];
    const watching: Model = { ...standingModel, concludes: (q) => (q.of === "coming:who" && (asked = q.learned), standingModel.concludes(q)) };
    const a = fixtureAgent(watching, undefined, true);
    const hours = (from: number, to: number): void => {
      for (let h = from; h < to; h++) a.step(["clock", h % 12], ...(h % 12 === 0 && h !== 180 ? [["who", "hi"] as const] : []));
    };
    hours(0, 300);
    for (const [id, d] of a.data.entries()) {
      const p = d.payload as { times?: readonly (readonly [number, string])[] };
      if (how === "as it was" || d.open.domain !== "mind" || p.times === undefined) continue;
      // The place of a record that is of something else, and of one that is not yet; a datum of another thing; and what is no time.
      const never = ["event:0", "event:1", "event:999999", "event:x", "signal-1-0", "signal-2-0", "nothing"].map((came, i) => [1000 + i, came]);
      const lies = how === "counts that lie" ? {} : { times: [...p.times, ...never, ["1", "event:0"], 7] };
      a.data.put(id, { ...d, payload: { ...(d.payload as object), held: 0, failed: 99, lately: [false, false], ...lies } });
    }
    a.use(watching);
    hours(300, 301);
    return asked.filter((g) => g.then.of === "coming:who").map(({ when, then, lately }) => ({ when, then, lately }));
  });
  assert.ok(weighed[0]!.some((g) => g.when.length > 0 && g.lately.includes(false) && g.lately.length === 16), "the day it did not come is beyond what is at hand, and is weighed");
  assert.deepEqual(weighed[1], weighed[0]);
  assert.deepEqual(weighed[2], weighed[0]);
});
