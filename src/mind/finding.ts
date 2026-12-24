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
 * NAMES CARRY NOTHING. Two things are the same or not, a number is more or less,
 * a return is before or after: nothing here looks at what a word says. Where two
 * guesses are as good, the one about the thing itself, and about what was
 * nearest, goes first; never one by its name.
 */

import { MIND_FITS_LATELY, MIND_LIKENESS_SHARED, MIND_TALLY_LATELY } from "./decisions.js";
import { chancesOf, costOf, evidence } from "./evidence.js";
import { inPlace, same, type Alike, type Back, type Condition, type Guess, type Happening, type Then } from "./guess.js";

/** A guess and how it fares on what happened. */
interface Fit {
  readonly held: number;
  readonly failed: number;
  readonly rate: number;
  /** By how much what happened speaks for it, over what it costs. */
  readonly worth: number;
}
/** What a guess is set against: how often it is right by chance, and what it costs. */
interface Against {
  readonly chance: number;
  readonly cost: number;
}
interface Found extends Fit {
  readonly guess: Guess;
  readonly reach: number;
}
/** A condition that holds now, and at which of the times. */
interface Held {
  readonly condition: Condition;
  readonly reach: number;
  readonly at: readonly boolean[];
  /** Of how many values the one it names was chosen: 1 where there was no choice. */
  readonly among: number;
}

const key = (value: unknown): string => JSON.stringify(value) ?? "undefined";

/** How a guess fared at the times it would have spoken, oldest first. */
function fitOf(spoke: readonly boolean[], { chance, cost }: Against): Fit {
  const held = spoke.filter((x) => x).length;
  const failed = spoke.length - held;
  const lately = spoke.slice(-MIND_TALLY_LATELY);
  return { held, failed, rate: (lately.filter((x) => x).length + 1) / (lately.length + 2), worth: evidence(held, failed, chance) - cost };
}
/** The same, where it is one the mind takes; null: it is not. */
function takenOf(spoke: readonly boolean[], against: Against): Fit | null {
  const fit = fitOf(spoke, against);
  const now = spoke.slice(-MIND_FITS_LATELY);
  return fit.held < 2 || fit.worth < 0 || now.filter((x) => x).length * 2 <= now.length ? null : fit;
}

/** Whether one is better than another: more speaks for it; as much, it holds at a higher rate; as high, it reaches less far; as far, it held more often. */
const better = (a: Fit & { readonly reach: number }, b: Fit & { readonly reach: number }): boolean =>
  a.worth !== b.worth ? a.worth > b.worth : a.rate !== b.rate ? a.rate > b.rate : a.reach !== b.reach ? a.reach < b.reach : a.held > b.held;

/** What happened, laid out so that any return can be read from any time at once. */
function layOut(happened: readonly Happening[]) {
  const places = new Map<string, number[]>();
  happened.forEach((h, i) => places.set(h.of, [...(places.get(h.of) ?? []), i]));
  const keys = happened.map((h) => key(h.value));
  /** The place of the return a term names, seen from a time; undefined where there is none. */
  const place = (term: Back, time: number): number | undefined => {
    const list = places.get(term.of) ?? [];
    let before = list.length;
    while (before > 0 && list[before - 1]! >= time) before -= 1;
    return list[before - term.back];
  };
  return { places, keys, place };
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
  const { places, keys, place } = layOut(happened);
  const times = places.get(of)!;
  const now = happened.length - 1;
  if (times.length < 2) return [];
  // The thing itself first, and the others by how lately they returned.
  const things = [of, ...[...places.keys()].filter((x) => x !== of).sort((a, b) => place({ of: b, back: 1 }, now)! - place({ of: a, back: 1 }, now)!)];

  /** A condition that holds now, at each of the times: false where it fails or cannot be read. */
  const held = (condition: Condition, reach: number, test: (left: number, right: number) => boolean, among = 1): Held => ({
    condition,
    reach,
    among,
    at: times.map((time) => {
      const left = place(condition, time);
      const right = "value" in condition.to ? -1 : place(condition.to, time);
      return left !== undefined && right !== undefined && left !== right && test(left, right);
    }),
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
  const terms: { readonly term: Back; readonly at: number; readonly seen: readonly (number | undefined)[] }[] = [];
  for (let back = 1; back <= times.length; back++) {
    for (const thing of things) {
      const at = place({ of: thing, back }, now);
      if (at !== undefined) terms.push({ term: { of: thing, back }, at, seen: times.map((time) => place({ of: thing, back }, time)) });
    }
  }
  const alike = terms.map(({ term, at }) => held({ ...term, is: "same", to: { value: happened[at]!.value } }, term.back, (l) => keys[l] === keys[at]));

  /** Conditions that hold now and leave out some of the times a guess failed: a value it had then, and has not now. */
  function apart(wrong: readonly number[]): Held[] {
    const out: Held[] = [];
    for (const { term, at, seen } of terms) {
      const then = wrong.map((i) => seen[i]).filter((p): p is number => p !== undefined && keys[p] !== keys[at]);
      if (then.length === 0) continue;
      const often = new Map<string, number>();
      for (const p of then) often.set(keys[p]!, (often.get(keys[p]!) ?? 0) + 1);
      const most = then.reduce((a, b) => (often.get(keys[b]!)! > often.get(keys[a]!)! ? b : a));
      // Any other value it ever had could have been the one named.
      const others = new Set(seen.flatMap((p) => (p === undefined || keys[p] === keys[at] ? [] : [keys[p]!])));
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

  const chances = chancesOf(times.map((t) => keys[t]!));
  /** What a guess that says this is set against, with so many conditions, reaching so far, the values they name chosen out of so many in all. */
  function against(then: Then, conditions: number, reach: number, among = 1): Against {
    const cost = costOf(reach, conditions + ("as" in then ? 1 : 0), things.length, among);
    if (!("as" in then)) return { chance: conditions === 0 ? chances.any : chances.value(key(then.value)), cost };
    const { plus } = then;
    if (plus === undefined) return { chance: chances.as, cost };
    return { chance: chances.sum(times.flatMap((t) => ((v) => (v === undefined ? [] : [key(v + plus)]))(number(t)))), cost };
  }

  /** The best guess that says this: with no condition, and one more for as long as one more makes it hold better. */
  function sharpen(then: Then, reach: number, right: readonly (boolean | null)[]): Found | null {
    let best: Found | null = null;
    let conditions: readonly Condition[] = [];
    let reached = reach;
    let among = 1;
    let speaks = right.map((x) => x !== null);
    const spokeAt = (at: readonly boolean[]): boolean[] => right.filter((_, i) => at[i]).map((x) => x === true);
    const judge = (): Fit | null => takenOf(spokeAt(speaks), against(then, conditions.length, reached, among));
    const plain = judge();
    if (plain !== null) best = { guess: { when: [], then }, reach: reached, ...plain };
    for (;;) {
      const wrong = times.flatMap((_, i) => (speaks[i] && right[i] === false ? [i] : []));
      if (wrong.length === 0) return best;
      let next: (Fit & { readonly reach: number; readonly at: readonly boolean[]; readonly chosen: Held }) | null = null;
      for (const c of [...alike, ...standing, ...apart(wrong)]) {
        if (!wrong.some((i) => !c.at[i])) continue;
        const at = speaks.map((x, i) => x && c.at[i]!);
        const far = reached + c.reach;
        // Not yet to be taken, perhaps: one more condition may make it so.
        const fit = { ...fitOf(spokeAt(at), against(then, conditions.length + 1, far, among * c.among)), reach: far };
        if (fit.held < 2) continue;
        if (next === null || better(fit, next)) next = { ...fit, at, chosen: c };
      }
      if (next === null) return best;
      conditions = [...conditions, next.chosen.condition];
      among *= next.chosen.among;
      reached = next.reach;
      speaks = [...next.at];
      const fit = judge();
      if (fit !== null && (best === null || better({ ...fit, reach: reached }, best))) best = { guess: { when: conditions, then }, reach: reached, ...fit };
    }
  }

  const found: Found[] = [];
  const keep = (f: Found | null): void => void (f !== null && found.push(f));
  const value = keys[now]!;
  keep(sharpen({ of, value: came.value }, 0, times.map((t) => keys[t] === value)));
  // As something was: with no condition, wherever it was; the nearest that would have been right, with what it takes.
  let nearest = true;
  for (const { term, at, seen } of terms) {
    if (keys[at] !== value) continue;
    const right = times.map((t, i) => (seen[i] === undefined ? null : keys[seen[i]!] === keys[t]));
    if (nearest) keep(sharpen({ of, as: term }, term.back, right));
    else ((fit) => keep(fit === null ? null : { guess: { when: [], then: { of, as: term } }, reach: term.back, ...fit }))(takenOf(right.filter((x) => x !== null).map((x) => x === true), against({ of, as: term }, 0, term.back)));
    nearest = false;
  }
  // As something was, and a number more.
  for (const { term, at, seen } of terms.filter((x) => x.term.back === 1)) {
    const [last, next] = [number(at), number(now)];
    if (last === undefined || next === undefined || last === next) continue;
    const plus = next - last;
    keep(sharpen({ of, as: term, plus }, 2, times.map((t, i) => (seen[i] === undefined || number(seen[i]!) === undefined ? null : number(seen[i]!)! + plus === happened[t]!.value))));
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
