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
import { isScene, marksOf, pieceAfter, type Mark, type Scene } from "./scene.js";
import { askedAt, inPlace, isComing, isOfItself, same, awaiting, waitsOn, type Alike, type Back, type Condition, type Guess, type Happening, type Then } from "./guess.js";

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

/** How a guess fares at the times it speaks (and where a condition holds, where one is given), set against how often what it says at each comes by chance, and what it costs. */
function fitOf(right: Right, speaks: readonly boolean[], where: readonly boolean[] | null, chance: readonly number[], cost: number): Fit {
  let [held, failed, lately, now, expected, told] = [0, 0, 0, 0, 0, 0];
  for (let i = right.length - 1; i >= 0; i--) {
    if (!speaks[i] || (where !== null && !where[i])) continue;
    expected += chance[i]!;
    told += Math.log2(right[i] === true ? chance[i]! : 1 - chance[i]!);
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
    worth: evidence(held, failed, expected, told) - cost,
    fitsNow: now * 2 > Math.min(spoken, MIND_FITS_LATELY),
  };
}
/** How far (log2) a condition parts the times a guess held from the times it failed: of so many of each, these are where it holds. */
function partedBy(right: number, wrong: number, where: { readonly held: number; readonly failed: number }): number {
  const mixed = (a: number, b: number): number => [a, b].reduce((sum, x) => (x === 0 ? sum : sum - x * Math.log2(x / (a + b))), 0);
  return mixed(right, wrong) - mixed(where.held, where.failed) - mixed(right - where.held, wrong - where.failed);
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
      const asked = askedAt(happened, time);
      while (n < list.length && list[n]! < asked) n += 1;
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
      const right = "back" in condition.to ? place(condition.to, time) : -1;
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
      if (sceneAt(at) !== undefined) continue;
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

  const sceneAt = (at: number | undefined): Scene | undefined => ((v) => (isScene(v) ? v : undefined))(at === undefined ? undefined : happened[at]!.value);
  /** What a scene can be told apart by, and of how many such things one is chosen. */
  interface Sayable {
    readonly each: readonly { readonly condition: Condition; readonly at: readonly boolean[] }[];
    readonly among: number;
  }
  const sayable = new Map<(typeof terms)[number], Sayable>();
  /** Of each thing, all that can be said of its scenes, and of which of them: gone through once, however far back it is asked for. */
  type Said = readonly { readonly k: string; readonly to: Mark; readonly of: readonly { readonly scene: number; readonly nth: number }[] }[];
  const said = new Map<string, { readonly all: Said; /** Of more than one scene. */ readonly again: Said }>();
  function saidOfAll(thing: string) {
    const known = said.get(thing);
    if (known !== undefined) return known;
    const each = new Map<string, { readonly k: string; readonly to: Mark; readonly of: { readonly scene: number; readonly nth: number }[] }>();
    for (const at of places.get(thing) ?? []) {
      const scene = sceneAt(at);
      if (scene === undefined) continue;
      let nth = 0;
      for (const [k, to] of marksOf(scene)) {
        const x = { scene: at, nth: nth++ };
        const had = each.get(k);
        if (had === undefined) each.set(k, { k, to, of: [x] });
        else had.of.push(x);
      }
    }
    const all = [...each.values()];
    const made = { all, again: all.filter((x) => x.of.length > 1) };
    said.set(thing, made);
    return made;
  }
  /**
   * What can be said of the scene a term names, that could be told twice. What was so of one scene only cannot have held twice, and what was so of all parts none:
   * no guess could be taken by it, so it is not tried, and is not counted among what was chosen from. What was so at the very same times is one choice, since nothing
   * that happened tells the one from the other; the first said stands for it. None of this looks at what came of it.
   */
  function sayableOf(t: (typeof terms)[number], scene: Scene): Sayable {
    const known = sayable.get(t);
    if (known !== undefined) return known;
    const was = t.seen();
    const seen = was.map((p) => sceneAt(p) !== undefined);
    const scenes = seen.filter((x) => x).length;
    /** At which of the times each scene was the one the term names. */
    const when = new Map<number, number[]>();
    was.forEach((p, i) => void (seen[i] && (when.get(p!)?.push(i) ?? when.set(p!, [i]))));
    const twice: { readonly k: string; readonly to: Mark; readonly at: readonly number[]; readonly nth: number }[] = [];
    const { all, again } = saidOfAll(t.term.of);
    // What was said of one scene only is told twice only where that scene is named at more than one time.
    for (const { k, to, of } of [...when.values()].some((x) => x.length > 1) ? all : again) {
      const at: number[] = [];
      let nth = -1;
      for (const x of of) {
        const those = when.get(x.scene);
        if (those === undefined) continue;
        if (nth < 0) nth = x.nth;
        for (const i of those) at.push(i);
      }
      if (at.length >= 2 && at.length < scenes) twice.push({ k, to, at, nth });
    }
    twice.sort((x, y) => x.at[0]! - y.at[0]! || x.nth - y.nth);
    const now = marksOf(scene);
    const told = new Map<string, Sayable["each"][number]>();
    for (const { k, to, at } of twice) {
      const times = at.join();
      if (told.has(times)) continue;
      const has = now.has(k);
      const holds = has ? was.map(() => false) : seen.slice();
      for (const i of at) holds[i] = has;
      told.set(times, { condition: { ...t.term, is: has ? "has" : "lacks", to }, at: holds });
    }
    // And that it is this very scene.
    const made = { each: [...told.values()], among: told.size + 1 };
    sayable.set(t, made);
    return made;
  }
  /**
   * Conditions on a scene that hold now and leave out some of the times a guess failed: what can be said of it now and could not then, or the other way; and that it is this very
   * scene. That is one more thing to say of it, and is paid for like the rest: cheaper, each sentence would be learned by heart before anything was learned of what is in it.
   */
  function within(wrong: readonly number[], from: typeof terms, left: number): Held[] {
    const out: Held[] = [];
    for (const t of from) {
      const scene = sceneAt(t.at);
      if (scene === undefined) continue;
      const { each, among } = sayableOf(t, scene);
      if (costOf(t.term.back, 0, 1, among) > left) continue;
      out.push({ ...t.alike, among });
      for (const { condition, at } of each) if (wrong.some((i) => !at[i])) out.push({ condition, reach: t.term.back, among, at: () => at });
    }
    return out;
  }

  const chances = chancesOf(times.map((t) => names[t]!));
  /** How often what is said at each of the times comes anyway (Plone, 2027-01-01): a guess that says what something else was says at one time what is common, and at another what is not. */
  const often = (says: readonly (string | undefined)[]): readonly number[] => says.map((v) => (v === undefined ? 1 / 2 : chances.value(v)));
  /** What a guess that says this costs, with so many conditions, reaching so far, the values they name chosen out of so many in all. */
  const costs = (then: Then, conditions: number, reach: number, among = 1): number => costOf(reach, conditions + ("as" in then ? 1 : 0), things.length, among);

  /** Which returns of other things a condition was read from, at each of the times. */
  const readAt = new Map<Condition, readonly string[]>();
  function readFrom(condition: Condition): readonly string[] {
    const made = readAt.get(condition) ?? times.map((_, time) => [condition, ...("back" in condition.to ? [condition.to] : [])].flatMap((term) => (isOfItself(term.of, of) ? [] : [place(term, time)])).join());
    readAt.set(condition, made);
    return made;
  }
  /**
   * What a guess that waits said (guess.ts): once for as long as the returns it was read from stood, and a match where the
   * thing came in that time; and how many times that was asked in the middle, since the longer it may take, the likelier it matches by chance.
   */
  function onceEach(right: Right, speaks: readonly boolean[], where: readonly boolean[] | null, conditions: readonly Condition[]): { readonly right: Right; readonly long: number } {
    const reads = conditions.map(readFrom);
    const stood = awaiting();
    const once: (boolean | null)[] = right.map(() => null);
    let [asked, stands, open, by]: [number, number, number, string] = [0, 0, -1, ""];
    /** Where the thing last came. */
    let came = -1;
    /** It passed, and the thing had not come. */
    const close = (): void => {
      if (open >= 0) once[open] = false;
      open = -1;
    };
    for (let i = 0; i < right.length; i++) {
      const last = came;
      if (right[i] === true) came = times[i]!;
      if (!speaks[i] || (where !== null && !where[i])) {
        close();
        stood.pass();
        by = "";
        continue;
      }
      const from = reads.map((x) => x[i]).join(";");
      if (from !== by) close();
      const fate = stood.asked(from, last > Math.max(...from.split(/[;,]/).map((x) => (x === "" ? -1 : Number(x)))), right[i] === true);
      if (fate === null) continue;
      asked += 1;
      if (from !== by) stands += 1;
      by = from;
      if (fate === "waits") open = i;
      else {
        once[i] = fate === "held";
        open = -1;
      }
    }
    // Of what is still waited for at the last of them nothing is known yet, but that it had not come.
    close();
    return { right: once, long: stands === 0 ? 1 : asked / stands };
  }
  /** How a guess with these conditions fares: at the times it speaks, and where the last of them holds, where that is given apart. */
  function faring(then: Then, conditions: readonly Condition[], right: Right, speaks: readonly boolean[], where: readonly boolean[] | null, chance: readonly number[], cost: number): { readonly fit: Fit; readonly right: Right } {
    if (!waitsOn(conditions, then)) return { fit: fitOf(right, speaks, where, chance, cost), right: right.map((x, i) => (speaks[i] && (where === null || where[i]) ? x : null)) };
    const { right: once, long } = onceEach(right, speaks, where, conditions);
    return { fit: fitOf(once, once.map((x) => x !== null), null, long === 1 ? chance : longer(chance, long), cost), right: once };
  }

  /** That it returns this, whatever happened before. */
  const anyway = times.map(() => chances.any);
  const longs = new Map<readonly number[], Map<number, readonly number[]>>();
  /** How often it comes in so many askings. */
  function longer(chance: readonly number[], long: number): readonly number[] {
    const its = longs.get(chance) ?? new Map<number, readonly number[]>();
    longs.set(chance, its);
    const made = its.get(long) ?? chance.map((c) => 1 - (1 - c) ** long);
    its.set(long, made);
    return made;
  }

  /** Whether there is a scene among what can be named: then there is much to say, and what helps by itself is not always what leads on. */
  const scenes = terms.some((t) => sceneAt(t.at) !== undefined);
  /** The best guess that says this, of the ways there are to look for it. */
  function sharpen(then: Then, reach: number, right: Right, says: readonly (string | undefined)[], chosen = 1): Found | null {
    const chance = often(says);
    const one = along(then, reach, right, chance, chosen, false);
    const other = scenes ? along(then, reach, right, chance, chosen, true) : null;
    return one === null || (other !== null && better(other, one)) ? other : one;
  }
  /**
   * With no condition, and one more for as long as one more makes it hold better. The next is the one with which the guess is best by itself; or (`parting`) the one that
   * parts the times it held from those it failed best, though it takes another beside it before the guess can be taken.
   */
  function along(then: Then, reach: number, right: Right, chance: readonly number[], chosen: number, parting: boolean): Found | null {
    let conditions: readonly Condition[] = [];
    let reached = reach;
    let among = chosen;
    let speaks: readonly boolean[] = right.map((x) => x !== null);
    /** Whether it matched each time it spoke, a guess that waits once for as long as it stood. */
    let was: Right = right;
    const plain = fitOf(right, speaks, null, "as" in then ? chance : anyway, costs(then, 0, reach, among));
    let best: Found | null = taken(plain) ? { guess: { when: [], then }, reach, ...plain } : null;
    for (;;) {
      const wrong = times.flatMap((_, i) => (was[i] === false ? [i] : []));
      if (wrong.length === 0) return best;
      // What one more condition may cost, and the guess still be taken: at least a doubling, for a step back.
      const held = times.flatMap((_, i) => (was[i] === true ? [i] : []));
      const holds = held.length;
      const left = mostFor(held, wrong, chance) - costs(then, conditions.length + 1, reached, among) + ROUNDING;
      if (left < 1) return best;
      const near = terms.filter((t) => t.term.back <= left);
      let next: (Fit & { readonly reach: number; readonly chosen: Held; readonly gain: number }) | null = null;
      for (const c of [...near.filter((t) => sceneAt(t.at) === undefined).map((t) => t.alike), ...standing, ...apart(wrong, near), ...within(wrong, near, left)]) {
        if (costOf(c.reach, 0, 1, c.among) > left) continue;
        const at = c.at();
        if (!wrong.some((i) => !at[i])) continue;
        const far = reached + c.reach;
        // Not yet to be taken, perhaps: one more condition may make it so.
        const fit = { ...faring(then, [...conditions, c.condition], right, speaks, at, chance, costs(then, conditions.length + 1, far, among * c.among)).fit, reach: far };
        if (fit.held < 2) continue;
        const gain = parting ? partedBy(holds, wrong.length, fit) - costOf(c.reach, 1, things.length, c.among) : 0;
        if (next === null || gain > next.gain || (gain === next.gain && better(fit, next))) next = { ...fit, chosen: c, gain };
      }
      if (next === null) return best;
      const { chosen, gain: _, ...fit } = next;
      const at = chosen.at();
      conditions = [...conditions, chosen.condition];
      among *= chosen.among;
      reached = fit.reach;
      speaks = speaks.map((x, i) => x && at[i]!);
      was = faring(then, conditions, right, speaks, null, chance, 0).right;
      if (taken(fit) && (best === null || better(fit, best))) best = { guess: { when: conditions, then }, ...fit };
    }
  }

  const found: Found[] = [];
  const keep = (f: Found | null): void => void (f !== null && found.push(f));
  const value = keys[last]!;
  keep(sharpen({ of, value: came.value }, 0, times.map((t) => keys[t] === value), times.map(() => names[last])));
  // As something was: with no condition, wherever it was; the nearest that would have been right, with what it takes.
  let nearest = true;
  for (const { term, at, seen } of terms) {
    if (keys[at] !== value) continue;
    const was = seen();
    const right = times.map((t, i) => (was[i] === undefined ? null : keys[was[i]!] === keys[t]));
    const then = { of, as: term };
    const says = was.map((p) => (p === undefined ? undefined : names[p]));
    if (nearest) keep(sharpen(then, term.back, right, says));
    else ((fit) => keep(taken(fit) ? { guess: { when: [], then }, reach: term.back, ...fit } : null))(fitOf(right, every, right.map((x) => x !== null), often(says), costs(then, 0, term.back)));
    nearest = false;
  }
  // That it comes so many askings after it last came: its own round, whatever else goes on. Not each step back is paid for, but which of so many it was.
  if (isComing(of) && came.value === true) {
    let back = 1;
    while (back < times.length && keys[times[now - back]!] !== value) back += 1;
    if (back > 1 && back < times.length) {
      const right = times.map((t) => keys[t] === value);
      const speaks = times.map((_, i) => i >= back && keys[times[i - back]!] === value);
      const fit = fitOf(right, speaks, null, often(times.map(() => names[last])), costOf(1, 0, 1, times.length));
      if (taken(fit)) found.push({ guess: { when: [{ of, back, is: "same", to: { value: true } }], then: { of, value: true } }, reach: back, ...fit });
    }
  }
  // As something was, and a number more.
  for (const { term, at, seen } of terms.filter((x) => x.term.back === 1)) {
    const [before, next] = [number(at), number(last)];
    if (before === undefined || next === undefined || before === next) continue;
    const plus = next - before;
    const was = seen().map((p) => (p === undefined ? undefined : number(p)));
    keep(sharpen({ of, as: term, plus }, 2, times.map((t, i) => (was[i] === undefined ? null : was[i]! + plus === happened[t]!.value)), was.map((v) => (v === undefined ? undefined : key(v + plus)))));
  }
  // As the piece was that stood right after another, in the latest scene of a thing.
  for (const { term, at, seen } of terms.filter((x) => x.term.back === 1)) {
    const scene = sceneAt(at);
    if (scene === undefined) continue;
    const firsts = new Map(scene.pieces.map((p) => [key(p.is), p.is]));
    const led = [...firsts.values()].map((piece) => ({ piece, next: pieceAfter(scene, piece) })).filter((x) => x.next !== undefined);
    for (const { piece } of led.filter((x) => key(x.next!.is) === names[last])) {
      const was = seen().map((p) => ((s) => (s === undefined ? undefined : pieceAfter(s, piece)))(sceneAt(p)));
      keep(sharpen({ of, as: term, after: { piece } }, term.back, times.map((t, i) => (was[i] === undefined ? null : key(was[i]!.is) === names[t])), was.map((p) => (p === undefined ? undefined : key(p.is))), led.length));
    }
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
