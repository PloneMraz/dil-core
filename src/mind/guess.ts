/**
 * What the agent has learned, in the form its mind keeps it in: a guess, "when
 * these things hold, this is expected of this entity" (protocol v0.4.1 §6.6,
 * "The mind learns and reasons"; Plone, 2026-12-22).
 *
 * The form belongs to the part of the mind that stays when its model is changed. So a
 * guess is read, applied and set beside what returned without any model, and a new
 * one finds everything the agent learned in a form it can work from.
 *
 * WHAT A GUESS CAN SAY is bounded by the comparisons below: same, different,
 * more, less, of values; before, after, of returns. They say how two things met
 * stand to each other, and nothing of what either thing is. What cannot be said
 * by them cannot be learned here, and a change of this form touches everything
 * an agent has learned: it is declared (`GUESS_FORM`), and not to be changed lightly.
 */

import { isScene, markDefect, markKey, marksOf, pieceAfter, type Mark } from "./scene.js";

/** One thing that returned, or that the agent did (`actAs`), as the mind learns from it: of what, what value, in which cycle. */
export interface Happening {
  readonly of: string;
  readonly value: unknown;
  readonly cycle: number;
}

/** Under what name the mind learns from what it did. Nothing that returns is learned from under it (learning.ts): what the agent did is told by its own record alone (INV-6). */
const OWN_ACT = "own act";
export const isOwnAct = (of: string): boolean => of === OWN_ACT || of.startsWith(`${OWN_ACT}:`);
/** An act as something that happened: of the effector it names (`by`), what it did (`do`); of one that names none, the act whole. */
export function actAs(act: unknown): Omit<Happening, "cycle"> {
  return isRecord(act) && typeof act.by === "string" && "do" in act ? { of: `${OWN_ACT}:${act.by}`, value: act.do } : { of: OWN_ACT, value: act };
}
/** That nothing was done by an effector, as something that happened. */
export const actedNot = (by: string): Omit<Happening, "cycle"> => ({ of: `${OWN_ACT}:${by}`, value: null });
/**
 * That it is not known whether anything was done by it. It keeps its place among what
 * happened: left out, "the last act but one" would be another act than it is.
 */
export const actNotKnown = (by: string): Omit<Happening, "cycle"> => ({ of: `${OWN_ACT}:${by}`, value: { known: false } });

/** A return, by what it was of and how far back: 1 is the last of that entity before the one expected. */
export interface Back {
  readonly of: string;
  readonly back: number;
}

export const VALUE_COMPARISONS = ["same", "different", "more", "less"] as const;
export const ORDER_COMPARISONS = ["before", "after"] as const;
/** Of a return that is a scene (scene.ts): that something can be said of it, or cannot. */
export const SCENE_COMPARISONS = ["has", "lacks"] as const;

/** One thing that must hold: a return's value beside a value or another's, or its place beside another's. */
export type Condition =
  | (Back & { readonly is: (typeof VALUE_COMPARISONS)[number]; readonly to: { readonly value: unknown } | Back })
  | (Back & { readonly is: (typeof ORDER_COMPARISONS)[number]; readonly to: Back })
  | (Back & { readonly is: (typeof SCENE_COMPARISONS)[number]; readonly to: Mark });

/** What is then expected of an entity: a value; or what a return had, or that and a number more; or the piece of it that stood right after another. */
export type Then = { readonly of: string; readonly value: unknown } | { readonly of: string; readonly as: Back; readonly plus?: number; readonly after?: { readonly piece: unknown } };

export interface Guess {
  readonly when: readonly Condition[];
  readonly then: Then;
}

/** Things that can stand for each other: entities, or values. */
export interface Alike {
  readonly things: "entities" | "values";
  readonly alike: readonly unknown[];
}

/** Whether two values are the same: written out, they are. Two words, or two truths, are compared as they stand. */
export const same = (a: unknown, b: unknown): boolean =>
  a === b || (typeof a === "string" || typeof a === "boolean" ? typeof b === "object" && JSON.stringify(a) === JSON.stringify(b) : JSON.stringify(a) === JSON.stringify(b));

const isRecord = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
const isBack = (x: unknown): x is Back =>
  isRecord(x) && typeof x.of === "string" && x.of.length > 0 && Number.isInteger(x.back) && (x.back as number) >= 1;
const among = (list: readonly string[], x: unknown): boolean => typeof x === "string" && list.includes(x);
const only = (x: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(x).every((k) => keys.includes(k));

/** What is wrong with the form of a guess; null: nothing. */
export function guessDefect(x: unknown): string | null {
  if (!isRecord(x) || !Array.isArray(x.when) || !isRecord(x.then) || !only(x, ["when", "then"])) return "a guess says when, a list, and then, and nothing more";
  for (const c of x.when as unknown[]) {
    if (!isBack(c)) return "a condition names a return, by the entity it was of and how far back (1 or more)";
    const { is, to } = c as unknown as { readonly is: unknown; readonly to: unknown };
    if (!only(c as unknown as Record<string, unknown>, ["of", "back", "is", "to"])) return "a condition says of, back, is and to, and nothing more";
    if (among(ORDER_COMPARISONS, is)) {
      if (!isBack(to)) return `a return is ${String(is)} another return`;
    } else if (among(SCENE_COMPARISONS, is)) {
      const defect = markDefect(to);
      if (defect !== null) return defect;
    } else if (!among(VALUE_COMPARISONS, is)) return `"${String(is)}" is none of the comparisons: ${[...VALUE_COMPARISONS, ...ORDER_COMPARISONS, ...SCENE_COMPARISONS].join(", ")}`;
    else if (!isBack(to) && !(isRecord(to) && "value" in to && only(to, ["value"]))) return "a value is compared with a value, or with another return's";
  }
  const then = x.then;
  if (typeof then.of !== "string" || then.of.length === 0) return "what is expected is expected of an entity";
  if ("value" in then ? !only(then, ["of", "value"]) : !isBack(then.as) || !only(then, ["of", "as", "plus", "after"])) return "what is expected is a value, or what a return had";
  if (then.after !== undefined && (then.plus !== undefined || !isRecord(then.after) || !("piece" in then.after) || !only(then.after, ["piece"]))) return "a piece is named by the one it stood right after";
  if (then.plus !== undefined && !(typeof then.plus === "number" && Number.isFinite(then.plus))) return "what is added is a number";
  return null;
}

/** What is wrong with the form of a likeness; null: nothing. */
export function alikeDefect(x: unknown): string | null {
  if (!isRecord(x) || !only(x, ["things", "alike"]) || (x.things !== "entities" && x.things !== "values")) return "things alike are entities, or values";
  if (!Array.isArray(x.alike) || x.alike.length < 2) return "two things at least are alike";
  if (x.things === "entities" && !x.alike.every((e) => typeof e === "string" && e.length > 0)) return "an entity is named by a word";
  if (new Set(x.alike.map((v) => JSON.stringify(v))).size !== x.alike.length) return "a thing is named twice";
  return null;
}

/** The place in what happened before `end` of the return a term names; -1 where there is none. */
function placeOf(before: readonly Happening[], term: Back, end: number): number {
  let left = term.back;
  for (let i = end - 1; i >= 0; i--) if (before[i]!.of === term.of && --left === 0) return i;
  return -1;
}

/** What a guess comes to on what happened before; and the places it was read from. */
export interface Said {
  readonly value: unknown;
  readonly from: readonly number[];
}

/** What a guess says will come, from what happened before it, or before `end` in it; null where it says nothing: a condition fails, or cannot be read. */
export function apply(guess: Guess, before: readonly Happening[], end = before.length): Said | null {
  const from: number[] = [];
  const at = (term: Back): Happening | null => {
    const i = placeOf(before, term, end);
    if (i < 0) return null;
    if (!from.includes(i)) from.push(i);
    return before[i]!;
  };
  for (const c of guess.when) {
    const left = at(c);
    if (left === null) return null;
    if (c.is === "before" || c.is === "after") {
      const right = at(c.to);
      if (right === null || left === right) return null;
      if ((before.indexOf(left) < before.indexOf(right)) !== (c.is === "before")) return null;
      continue;
    }
    if (c.is === "has" || c.is === "lacks") {
      if (!isScene(left.value) || marksOf(left.value).has(markKey(c.to)) !== (c.is === "has")) return null;
      continue;
    }
    let to: unknown;
    if ("value" in c.to) to = c.to.value;
    else {
      const right = at(c.to as Back);
      if (right === null) return null;
      to = right.value;
    }
    if (c.is === "same" || c.is === "different") {
      if (same(left.value, to) !== (c.is === "same")) return null;
    } else {
      // Only numbers are more or less than one another here.
      if (typeof left.value !== "number" || typeof to !== "number") return null;
      if (c.is === "more" ? !(left.value > to) : !(left.value < to)) return null;
    }
  }
  if ("value" in guess.then) return { value: guess.then.value, from };
  const as = at(guess.then.as);
  if (as === null) return null;
  if (guess.then.after !== undefined) {
    const piece = isScene(as.value) ? pieceAfter(as.value, guess.then.after.piece) : undefined;
    return piece === undefined ? null : { value: piece.is, from };
  }
  if (guess.then.plus === undefined) return { value: as.value, from };
  return typeof as.value === "number" ? { value: as.value + guess.then.plus, from } : null;
}

/** One time a guess spoke, of what happened: whether it held. */
export interface Trial {
  /** The place of the return it spoke of. */
  readonly at: number;
  readonly held: boolean;
  /** What it said would come. */
  readonly said: unknown;
  /** The places it was read from. */
  readonly from: readonly number[];
}

/** Every time a guess would have spoken in what happened, oldest first. */
export function tryOn(guess: Guess, happened: readonly Happening[]): readonly Trial[] {
  const out: Trial[] = [];
  happened.forEach((h, at) => {
    if (h.of !== guess.then.of) return;
    const said = apply(guess, happened, at);
    if (said !== null) out.push({ at, held: same(said.value, h.value), said: said.value, from: said.from });
  });
  return out;
}

/** Of the latest times a guess would have spoken in what happened, so many, latest first: whether it was right, and the place of the return it spoke of. */
export function tryLately(guess: Guess, happened: readonly Happening[], limit: number): readonly { readonly at: number; readonly held: boolean }[] {
  const out: { readonly at: number; readonly held: boolean }[] = [];
  for (let at = happened.length - 1; at >= 0 && out.length < limit; at--) {
    if (happened[at]!.of !== guess.then.of) continue;
    const said = apply(guess, happened, at);
    if (said !== null) out.push({ at, held: same(said.value, happened[at]!.value) });
  }
  return out;
}

const swapBack = <T extends Back>(b: T, a: string, by: string): T => (b.of === a ? { ...b, of: by } : b);

/** A guess with one thing alike put in another's place: an entity wherever it is named, a value wherever a condition asks for it. */
export function inPlace(guess: Guess, things: Alike["things"], a: unknown, by: unknown): Guess {
  if (things === "values") {
    return { ...guess, when: guess.when.map((c) => ("value" in c.to && same(c.to.value, a) ? ({ ...c, to: { value: by } } as Condition) : c)) };
  }
  const [x, y] = [a as string, by as string];
  return {
    when: guess.when.map((c) => ({ ...swapBack(c, x, y), to: "back" in c.to ? swapBack(c.to, x, y) : c.to }) as Condition),
    then: { ...guess.then, of: guess.then.of === x ? y : guess.then.of, ...("as" in guess.then ? { as: swapBack(guess.then.as, x, y) } : {}) } as Then,
  };
}

/**
 * What guesses say of an entity by one likeness: its own, with a value put in
 * another's place, or those of another entity, with it put in that one's place.
 */
export function saidByLikeness<G extends Guess>(of: string, happened: readonly Happening[], guesses: readonly G[], { things, alike }: Alike): readonly { readonly value: unknown; readonly by: G }[] {
  return guesses.flatMap((g) =>
    alike.flatMap((a) =>
      alike.flatMap((by) => {
        if (same(a, by) || (things === "values" ? g.then.of !== of : g.then.of !== a || by !== of)) return [];
        const plain: Guess = { when: g.when, then: g.then };
        const moved = inPlace(plain, things, a, by);
        const said = same(moved, plain) ? null : apply(moved, happened);
        return said === null ? [] : [{ value: said.value, by: g }];
      }),
    ),
  );
}

/** Everything a guess names that must have been met: the entities, and the values. */
export function namedIn(guess: Guess): { readonly entities: readonly string[]; readonly values: readonly unknown[] } {
  const entities = [guess.then.of, ...("as" in guess.then ? [guess.then.as.of] : [])];
  const values: unknown[] = "value" in guess.then ? [guess.then.value] : [];
  for (const c of guess.when) {
    entities.push(c.of);
    if ("value" in c.to) values.push(c.to.value);
    else if ("back" in c.to) entities.push(c.to.of);
  }
  return { entities, values };
}
