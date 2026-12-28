/**
 * How the mind finds what to guess (protocol v0.4.1 §6.6, "The mind learns
 * and reasons"; Plone, 2026-12-23): what repeats in what happened, what tells the
 * times a thing came from the times it did not, and what can stand for what. It is done
 * by the part of the mind that stays, the same whatever model it reasons by.
 *
 * IT BEGINS WITH THE SIMPLEST and adds a condition only where the guess collided
 * with something that happened, one at a time, the one that parts the times it
 * held from the times it failed best. A guess with nothing against it gets none.
 *
 * WHAT IT ASKS OF A GUESS (`FINDING_LAW`). That it held twice, since what happened
 * once has not repeated; and that what happened speaks for it more than it costs
 * (evidence.ts). Among what happened there is always something, far enough back or
 * with conditions enough, that went before a thing by chance. So a guess is set
 * against how often it would be right by chance alone, and each step further, and
 * each condition, has to be paid for by what it explains.
 *
 * WHAT COULD NOT BE PAID FOR IS NOT TRIED. Of the times a guess speaks, a condition
 * leaves in some. The most that any of them could say for it is known beforehand
 * (`mostFor`), and a condition that costs more than that is passed over: with it, and
 * with whatever is added after it, the guess would not be taken.
 *
 * NAMES CARRY NOTHING. Two things are the same or not, a number is more or less,
 * a return is before or after: nothing here looks at what a word says. Where two
 * guesses are as good, the one about the thing itself, and about what was
 * nearest, goes first; never one by its name.
 */

import { MIND_FITS_LATELY, MIND_LIKENESS_SHARED, MIND_TALLY_LATELY } from "./decisions.js";
import { chancesOf, costOf, evidence, mostFor } from "./evidence.js";
import { inPlace, same, type Alike, type Back, type Condition, type Guess, type Happening, type Then } from "./guess.js";

/** A guess and how it fares on what happened. */
interface Fit {
  readonly held: number;
  readonly failed: number;
  readonly rate: number;
  /** By how much what happened speaks for it, over what it costs. */
  readonly worth: number;
  /** Whether it held in more than half of the latest times it would have spoken. */
  readonly fitsNow: boolean;
}
interface Found extends Fit {
  readonly guess: Guess;
  readonly reach: number;
}
/** A condition that holds now, and at which of the times. */
interface Held {
  readonly condition: Condition;
  readonly reach: number;
  readonly at: () => readonly boolean[];
  /** Of how many values the one it names was chosen: 1 where there was no choice. */
  readonly among: number;
}
/** What a guess says at each of the times: whether it was right, and null where it says nothing. */
type Right = readonly (boolean | null)[];

/** So that what is as dear as it may be is not passed over for the last digit of a sum. */
const ROUNDING = 1e-9;

const key = (value: unknown): string => JSON.stringify(value) ?? "undefined";
/** Worked out when it is first asked for, and kept. */
function once<T>(make: () => T): () => T {
  let made: { readonly value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}

/** How a guess fares at the times it speaks (and where a condition holds, where one is given), set against how often it is right by chance and what it costs. */
function fitOf(right: Right, speaks: readonly boolean[], where: readonly boolean[] | null, chance: number, cost: number): Fit {
  let [held, failed, lately, now] = [0, 0, 0, 0];
  for (let i = right.length - 1; i >= 0; i--) {
    if (!speaks[i] || (where !== null && !where[i])) continue;
    if (right[i] === true) {
      if (held + failed < MIND_FITS_LATELY) now += 1;
      if (held + failed < MIND_TALLY_LATELY) lately += 1;
      held += 1;
    } else failed += 1;
  }
  const spoken = held + failed;
  return {
    held,
    failed,
    rate: (lately + 1) / (Math.min(spoken, MIND_TALLY_LATELY) + 2),
    worth: evidence(held, failed, chance) - cost,
    fitsNow: now * 2 > Math.min(spoken, MIND_FITS_LATELY),
  };
}
/** Whether it is one the mind takes. */
const taken = (fit: Fit): boolean => fit.held >= 2 && fit.worth >= 0 && fit.fitsNow;

/** Whether one is better than another: more speaks for it; as much, it holds at a higher rate; as high, it reaches less far; as far, it held more often. */
const better = (a: Fit & { readonly reach: number }, b: Fit & { readonly reach: number }): boolean =>
  a.worth !== b.worth ? a.worth > b.worth : a.rate !== b.rate ? a.rate > b.rate : a.reach !== b.reach ? a.reach < b.reach : a.held > b.held;

/** What happened, laid out so that any return can be read from any of the times the last thing came, at once. */
function layOut(happened: readonly Happening[], of: string) {
  const places = new Map<string, number[]>();
  happened.forEach((h, i) => void (places.get(h.of)?.push(i) ?? places.set(h.of, [i])));
  const times = places.get(of)!;
  /** Of each thing, how many of its returns lie before each of the times. */
  const before = new Map<string, number[]>();
  for (const [thing, list] of places) {
    let n = 0;
    before.set(thing, times.map((time) => {
      while (n < list.length && list[n]! < time) n += 1;
      return n;
    }));
  }
  // Two values are the same where their numbers are.
  const names = happened.map((h) => key(h.value));
  const numbers = new Map<string, number>();
  const keys = names.map((name) => numbers.get(name) ?? (numbers.set(name, numbers.size), numbers.size - 1));
  /** The place of the return a term names, seen from one of the times; undefined where there is none. */
  const place = (term: Back, time: number): number | undefined => places.get(term.of)?.[before.get(term.of)![time]! - term.back];
  return { places, times, names, keys, place };
}

/**
 * The guesses that would have foreseen the last of what happened, the best first.
 * What came last is not known to them: each is judged by every time it would have
 * spoken, that one among them.
 */
export function find(happened: readonly Happening[]): readonly Guess[] {
  const came = happened.at(-1);
  if (came === undefined) return [];
  const { of } = came;
  const { places, times, names, keys, place } = layOut(happened, of);
  if (times.length < 2) return [];
  const last = happened.length - 1;
  const now = times.length - 1;
  const every = times.map(() => true);
  // The thing itself first, and the others by how lately they returned.
  const things = [of, ...[...places.keys()].filter((x) => x !== of).sort((a, b) => place({ of: b, back: 1 }, now)! - place({ of: a, back: 1 }, now)!)];

  /** A condition that holds now, at each of the times: false where it fails or cannot be read. */
  const held = (condition: Condition, reach: number, test: (left: number, right: number) => boolean, among = 1): Held => ({
    condition,
    reach,
    among,
    at: once(() => times.map((_, time) => {
      const left = place(condition, time);
      const right = "value" in condition.to ? -1 : place(condition.to, time);
      return left !== undefined && right !== undefined && left !== right && test(left, right);
    })),
  });
  const number = (at: number): number | undefined => ((v) => (typeof v === "number" ? v : undefined))(happened[at]!.value);

  /** How two returns stand to each other now, and whether they stood so at each time. */
  function between(a: Back, b: Back): Held[] {
    const [i, j] = [place(a, now), place(b, now)];
    if (i === undefined || j === undefined) return [];
    const reach = a.back + b.back;
    const equal = keys[i] === keys[j];
    const out = [held({ ...a, is: equal ? "same" : "different", to: b }, reach, (l, r) => (keys[l] === keys[r]) === equal)];
    const [x, y] = [number(i), number(j)];
    if (x !== undefined && y !== undefined && x !== y) {
      out.push(held({ ...a, is: x > y ? "more" : "less", to: b }, reach, (l, r) => ((p, q) => p !== undefined && q !== undefined && (x > y ? p > q : p < q))(number(l), number(r))));
    }
    if (a.of !== b.of) out.push(held({ ...a, is: i < j ? "before" : "after", to: b }, reach, (l, r) => l < r === i < j));
    return out;
  }
  const standing = [...between({ of, back: 1 }, { of, back: 2 }), ...things.flatMap((a, i) => things.slice(i + 1).flatMap((b) => between({ of: a, back: 1 }, { of: b, back: 1 })))];
  /** Each return that can be named from now, where it is, what the same words name at each time, and that it was then as it is now. */
  const terms: { readonly term: Back; readonly at: number; readonly seen: () => readonly (number | undefined)[]; readonly alike: Held }[] = [];
  for (let back = 1; back <= times.length; back++) {
    for (const thing of things) {
      const term = { of: thing, back };
      const at = place(term, now);
      if (at === undefined) continue;
      terms.push({ term, at, seen: once(() => times.map((_, time) => place(term, time))), alike: held({ ...term, is: "same", to: { value: happened[at]!.value } }, back, (l) => keys[l] === keys[at]) });
    }
  }

  /** Conditions that hold now and leave out some of the times a guess failed: a value it had then, and has not now. */
  function apart(wrong: readonly number[], from: typeof terms): Held[] {
    const out: Held[] = [];
    for (const { term, at, seen } of from) {
      const was = seen();
      const then = wrong.map((i) => was[i]).filter((p): p is number => p !== undefined && keys[p] !== keys[at]);
      if (then.length === 0) continue;
      const often = new Map<number, number>();
      for (const p of then) often.set(keys[p]!, (often.get(keys[p]!) ?? 0) + 1);
      const most = then.reduce((a, b) => (often.get(keys[b]!)! > often.get(keys[a]!)! ? b : a));
      // Any other value it ever had could have been the one named.
      const others = new Set<number>();
      for (const p of was) if (p !== undefined && keys[p] !== keys[at]) others.add(keys[p]!);
      out.push(held({ ...term, is: "different", to: { value: happened[most]!.value } }, term.back, (l) => keys[l] !== keys[most], others.size));
      const value = number(at);
      if (value === undefined) continue;
      const numbers = then.map(number).filter((x): x is number => x !== undefined);
      const [below, above] = [numbers.filter((x) => x < value), numbers.filter((x) => x > value)];
      if (below.length > 0) ((m) => out.push(held({ ...term, is: "more", to: { value: m } }, term.back, (l) => (number(l) ?? -Infinity) > m)))(Math.max(...below));
      if (above.length > 0) ((m) => out.push(held({ ...term, is: "less", to: { value: m } }, term.back, (l) => (number(l) ?? Infinity) < m)))(Math.min(...above));
    }
    return out;
  }

  const chances = chancesOf(times.map((t) => names[t]!));
  /** How often a guess that says this is right by chance: with no condition, and with some. */
  function chanceOf(then: Then): { readonly plain: number; readonly conditioned: number } {
    if (!("as" in then)) return { plain: chances.any, conditioned: chances.value(key(then.value)) };
    const { plus } = then;
    const chance = plus === undefined ? chances.as : chances.sum(times.flatMap((t) => ((v) => (v === undefined ? [] : [key(v + plus)]))(number(t))));
    return { plain: chance, conditioned: chance };
  }
  /** What a guess that says this costs, with so many conditions, reaching so far, the values they name chosen out of so many in all. */
  const costs = (then: Then, conditions: number, reach: number, among = 1): number => costOf(reach, conditions + ("as" in then ? 1 : 0), things.length, among);

  /** The best guess that says this: with no condition, and one more for as long as one more makes it hold better. */
  function sharpen(then: Then, reach: number, right: Right): Found | null {
    const chance = chanceOf(then);
    let conditions: readonly Condition[] = [];
    let reached = reach;
    let among = 1;
    let speaks: readonly boolean[] = right.map((x) => x !== null);
    const plain = fitOf(right, speaks, null, chance.plain, costs(then, 0, reach));
    let best: Found | null = taken(plain) ? { guess: { when: [], then }, reach, ...plain } : null;
    for (;;) {
      const wrong = times.flatMap((_, i) => (speaks[i] && right[i] === false ? [i] : []));
      if (wrong.length === 0) return best;
      // What one more condition may cost, and the guess still be taken: at least a doubling, for a step back.
      const holds = right.filter((x, i) => speaks[i] && x === true).length;
      const left = mostFor(holds, wrong.length - 1, chance.conditioned) - costs(then, conditions.length + 1, reached, among) + ROUNDING;
      if (left < 1) return best;
      const near = terms.filter((t) => t.term.back <= left);
      let next: (Fit & { readonly reach: number; readonly chosen: Held }) | null = null;
      for (const c of [...near.map((t) => t.alike), ...standing, ...apart(wrong, near)]) {
        if (costOf(c.reach, 0, 1, c.among) > left) continue;
        const at = c.at();
        if (!wrong.some((i) => !at[i])) continue;
        const far = reached + c.reach;
        // Not yet to be taken, perhaps: one more condition may make it so.
        const fit = { ...fitOf(right, speaks, at, chance.conditioned, costs(then, conditions.length + 1, far, among * c.among)), reach: far };
        if (fit.held >= 2 && (next === null || better(fit, next))) next = { ...fit, chosen: c };
      }
      if (next === null) return best;
      const { chosen, ...fit } = next;
      const at = chosen.at();
      conditions = [...conditions, chosen.condition];
      among *= chosen.among;
      reached = fit.reach;
      speaks = speaks.map((x, i) => x && at[i]!);
      if (taken(fit) && (best === null || better(fit, best))) best = { guess: { when: conditions, then }, ...fit };
    }
  }

  const found: Found[] = [];
  const keep = (f: Found | null): void => void (f !== null && found.push(f));
  const value = keys[last]!;
  keep(sharpen({ of, value: came.value }, 0, times.map((t) => keys[t] === value)));
  // As something was: with no condition, wherever it was; the nearest that would have been right, with what it takes.
  let nearest = true;
  for (const { term, at, seen } of terms) {
    if (keys[at] !== value) continue;
    const was = seen();
    const right = times.map((t, i) => (was[i] === undefined ? null : keys[was[i]!] === keys[t]));
    const then = { of, as: term };
    if (nearest) keep(sharpen(then, term.back, right));
    else ((fit) => keep(taken(fit) ? { guess: { when: [], then }, reach: term.back, ...fit } : null))(fitOf(right, every, right.map((x) => x !== null), chances.as, costs(then, 0, term.back)));
    nearest = false;
  }
  // As something was, and a number more.
  for (const { term, at, seen } of terms.filter((x) => x.term.back === 1)) {
    const [before, next] = [number(at), number(last)];
    if (before === undefined || next === undefined || before === next) continue;
    const plus = next - before;
    const was = seen().map((p) => (p === undefined ? undefined : number(p)));
    keep(sharpen({ of, as: term, plus }, 2, times.map((t, i) => (was[i] === undefined ? null : was[i]! + plus === happened[t]!.value))));
  }
  return found.map((f, i) => ({ f, i })).sort((a, b) => (better(a.f, b.f) ? -1 : better(b.f, a.f) ? 1 : a.i - b.i)).map(({ f }) => f.guess);
}

/**
 * What can stand for what: two entities, or two values, of which the mind guesses
 * the same, so many times over (`MIND_LIKENESS_SHARED`), the one put in the
 * other's place.
 */
export function findAlike(guesses: readonly Guess[]): readonly Alike[] {
  const shared = new Map<string, { readonly alike: Alike; count: number }>();
  const conditioned = guesses.filter((g) => g.when.length > 0);
  const forms = new Set(conditioned.map(key));
  const pair = (things: Alike["things"], a: unknown, b: unknown): void => {
    const [k, reversed] = [key([things, a, b]), key([things, b, a])];
    if (shared.has(k) || shared.has(reversed)) return;
    const count = conditioned.filter((g) => ((moved) => !same(moved, g) && forms.has(key(moved)))(inPlace(g, things, a, b))).length;
    shared.set(k, { alike: { things, alike: [a, b] }, count });
  };
  const entities = [...new Set(conditioned.map((g) => g.then.of))];
  entities.forEach((a, i) => entities.slice(i + 1).forEach((b) => pair("entities", a, b)));
  // Values that stand in the same place of two guesses otherwise the same: no other two could be alike.
  const slots = new Map<string, unknown[]>();
  for (const g of conditioned) {
    g.when.forEach((c, i) => {
      if (!("value" in c.to)) return;
      const slot = key([g.when.map((x, j) => (j === i ? { ...x, to: null } : x)), g.then]);
      slots.set(slot, [...(slots.get(slot) ?? []), c.to.value]);
    });
  }
  for (const values of slots.values()) values.forEach((a, i) => values.slice(i + 1).forEach((b) => pair("values", a, b)));
  return [...shared.values()].filter((x) => x.count >= MIND_LIKENESS_SHARED).map((x) => x.alike);
}
