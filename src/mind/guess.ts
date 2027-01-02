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
/** Under what name the mind keeps whether a thing comes (coming.ts). */
export const COMING = "coming:";
export const isComing = (of: string): boolean => of.startsWith(COMING);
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

/** Everything the conditions of a guess are read from, by the entity it is of. */
const readsOf = (when: readonly Condition[]): string[] => when.flatMap((c) => ("back" in c.to ? [c.of, c.to.of] : [c.of]));
/**
 * Whether a guess that a thing comes waits (§6.4): it stands for as long as the returns it was read from stand,
 * is met once, by the thing's coming, and fails once, where they have passed and it has not come, or it is given up (`awaiting`). What is read of the thing
 * itself does not count among them: resting on that it would stand until it comes, and match whatever
 * happened. And what rests on what the agent did is of one cycle, since each cycle has its own acts.
 */
export function waitsOn(when: readonly Condition[], then: Then): boolean {
  if (!isComing(then.of) || !("value" in then) || then.value !== true) return false;
  const reads = readsOf(when);
  return !reads.some(isOwnAct) && reads.some((of) => !isOfItself(of, then.of));
}
/** Whether this is the thing itself, or its coming, of whose coming a guess speaks. */
export const isOfItself = (of: string, coming: string): boolean => of === coming || of === coming.slice(COMING.length);
/** The returns a guess that waits rests on, of those it was read from. */
const restsOn = ({ then }: Guess, { from }: Pick<Said, "from">, happened: readonly Happening[]): readonly number[] => from.filter((i) => !isOfItself(happened[i]!.of, then.of));
const waiting = new WeakMap<Guess, boolean>();
function waits(guess: Guess): boolean {
  let is = waiting.get(guess);
  if (is === undefined) waiting.set(guess, (is = waitsOn(guess.when, guess.then)));
  return is;
}

/**
 * From where in what happened it is asked: what a thing says, as it comes; whether it comes in a cycle,
 * as the cycle opens, before anything has come in it, alike of what came and of what did not (coming.ts).
 */
export function askedAt(happened: readonly Happening[], at: number): number {
  if (!isComing(happened[at]!.of)) return at;
  const { cycle } = happened[at]!;
  while (at > 0 && happened[at - 1]!.cycle === cycle) at--;
  return at;
}
/** What had happened when a cycle opened. */
export function asOpened<T extends Happening>(happened: readonly T[], cycle: number): readonly T[] {
  let end = happened.length;
  while (end > 0 && happened[end - 1]!.cycle >= cycle) end--;
  return end === happened.length ? happened : happened.slice(0, end);
}

/** How a guess that waits was answered before what is at hand: how often the thing came, and how often it did not. */
export interface Answered {
  readonly came: number;
  readonly failed: number;
}
const NONE: Answered = { came: 0, failed: 0 };

/**
 * How a guess that waits fares, asked cycle by cycle whether the thing comes: for as long as the returns it was read from stand
 * it speaks once, and holds where the thing comes. It fails where they have passed and it has not come. And it
 * fails where they still stand, but the thing has been silent so long that, by how long it took each time before, that it will not
 * come is likelier than that it is only late: there is no term set for it, and a clock that has died
 * leaves no one waiting. What held once and came at once is given up after two silences; what
 * may take long, later. Where it is given up and then comes while they still stand, it was late
 * and not absent: the guess has failed, and how long it took is learned, or the next time would be given up as soon.
 * How long it takes is told by what is at hand; that it comes at all, by what is remembered `before` that as well (Plone, 2027-01-01). Of what comes
 * once a day two or three days are at hand, and by those alone a thing that had come 20 times of 21 was as likely as one in four to stay away.
 */
export function awaiting(before: Answered = NONE) {
  let by: string | null = null;
  let state: "stands" | "met" | "lost" = "met";
  let silent = 0;
  let failed = 0;
  /** How many askings it took, each time it came. */
  const took: number[] = [];
  const pass = (): void => {
    if (by !== null && state === "stands") failed += 1;
    by = null;
  };
  /** Whether it would still speak, read from these returns, before it is known whether the thing comes. `since`: whether that has come since the latest of them. */
  const speaks = (from: string, since: boolean): boolean => !since && (from !== by || state === "stands");
  return {
    speaks,
    pass,
    /** What was asked and what came of it: null, it did not speak; or it held, or failed by this, or is still waited for. */
    asked(from: string, since: boolean, came: boolean): "held" | "lost" | "waits" | null {
      if (from !== by) {
        pass();
        [by, state, silent] = [from, since ? "met" : "stands", 0];
      }
      if (state === "lost") {
        silent += 1;
        if (came) {
          took.push(silent);
          failed -= 1;
          state = "met";
        }
      }
      if (state !== "stands") return null;
      silent += 1;
      if (came) {
        took.push(silent);
        state = "met";
        return "held";
      }
      if (!tooLate(took, failed, silent, before)) return "waits";
      state = "lost";
      failed += 1;
      return "lost";
    },
  };
}
/** Whether, silent so many times, a thing is likelier not to come than to be late: `took`, how many askings it took when it came; `failed`, how often it did not; and how often each was so `before`. Where nothing is at hand of how long it takes, it is as likely each time to come as not. */
export function tooLate(took: readonly number[], failed: number, silent: number, before: Answered = NONE): boolean {
  const n = took.length;
  const most = Math.max(0, ...took);
  const all = took.reduce((a, b) => a + b, 0);
  // Of the askings while it was waited for, in how many it had not come yet.
  const notYet = (all - n + 1) / (all + 2);
  const late = (took.filter((t) => t > silent).length + notYet ** Math.max(0, silent - most)) / (n + 1);
  return (before.failed + failed + 1) / (before.came + n + before.failed + failed + 2) > late;
}
/** The returns a guess that waits rests on, by which it is known whether it is still the same it stands by. */
const cameSince = (guess: Guess, said: Pick<Said, "from">, happened: readonly Happening[], end: number): boolean => {
  const latest = Math.max(...restsOn(guess, said, happened));
  for (let i = end - 1; i > latest; i--) if (happened[i]!.of === guess.then.of && happened[i]!.value === true) return true;
  return false;
};
const restKey = (guess: Guess, said: Pick<Said, "from">, happened: readonly Happening[]): string => restsOn(guess, said, happened).join();

/** Every asking of a guess that waits before `end` of what happened, in order. */
function gone(guess: Guess, happened: readonly Happening[], end: number, before: Answered, each?: (at: number, said: Said, fate: "held" | "lost" | "waits") => void): ReturnType<typeof awaiting> {
  const s = awaiting(before);
  for (let at = 0; at < end; at++) {
    if (happened[at]!.of !== guess.then.of) continue;
    const asked = askedAt(happened, at);
    const said = readFrom(guess, happened, asked);
    if (said === null) {
      s.pass();
      continue;
    }
    const fate = s.asked(restKey(guess, said, happened), cameSince(guess, said, happened, asked), happened[at]!.value === true);
    if (fate !== null) each?.(at, said, fate);
  }
  return s;
}

/** What a guess says will come, from what happened before it, or before `end` in it; null where it says nothing: a condition fails, or cannot be read; or it waited, and the thing has come, or is no longer waited for. `earlier`: how one that waits was answered before all this. */
export function apply(guess: Guess, before: readonly Happening[], end = before.length, earlier: Answered = NONE): Said | null {
  const said = readFrom(guess, before, end);
  if (said === null || !waits(guess)) return said;
  return gone(guess, before, end, earlier).speaks(restKey(guess, said, before), cameSince(guess, said, before, end)) ? said : null;
}
/** Whether what it said still stands: it waits, and is read from the very same returns now. */
export function stillWaits(guess: Guess, said: Said, now: readonly Happening[], end = now.length, earlier: Answered = NONE): boolean {
  if (!waits(guess)) return false;
  const a = apply(guess, now, end, earlier);
  return a !== null && restKey(guess, a, now) === restKey(guess, said, now);
}

function readFrom(guess: Guess, before: readonly Happening[], end: number): Said | null {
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

/** Every time a guess would have spoken in what happened, oldest first. One that waits spoke once for as long as it stood: where the thing came, or was given up, or the last time it did not come; and of what it says now, nothing is known until then. */
export function tryOn(guess: Guess, happened: readonly Happening[], earlier: Answered = NONE): readonly Trial[] {
  const out: Trial[] = [];
  if (!waits(guess)) {
    happened.forEach((h, at) => {
      if (h.of !== guess.then.of) return;
      const said = apply(guess, happened, askedAt(happened, at));
      if (said !== null) out.push({ at, held: same(said.value, h.value), said: said.value, from: said.from });
    });
    return out;
  }
  let open: Trial | null = null;
  let by = "";
  const close = (): void => {
    if (open !== null) out.push(open);
    open = null;
  };
  gone(guess, happened, happened.length, earlier, (at, said, fate) => {
    const key = restKey(guess, said, happened);
    if (key !== by) close();
    by = key;
    const trial: Trial = { at, held: fate === "held", said: said.value, from: said.from };
    if (fate === "waits") open = trial;
    else {
      open = null;
      out.push(trial);
    }
  });
  // As things stood when the last cycle it was asked in had closed, so that it is told the same however much has come since.
  const last = open as Trial | null;
  if (last !== null && !stillWaits(guess, { value: last.said, from: last.from }, happened, closedAt(happened, guess.then.of), earlier)) out.push(last);
  return out;
}

/** Where the cycle ends in which this last happened. */
function closedAt(happened: readonly Happening[], of: string): number {
  let at = happened.length - 1;
  while (at >= 0 && happened[at]!.of !== of) at--;
  const cycle = happened[at]?.cycle;
  while (at < happened.length && happened[at]?.cycle === cycle) at++;
  return at;
}

/** Of the latest times a guess would have spoken in what happened, so many, latest first: whether it was right, and the place of the return it spoke of. */
export function tryLately(guess: Guess, happened: readonly Happening[], limit: number, earlier: Answered = NONE): readonly { readonly at: number; readonly held: boolean }[] {
  if (waits(guess)) return tryOn(guess, happened, earlier).slice(-limit).reverse();
  const out: { readonly at: number; readonly held: boolean }[] = [];
  for (let at = happened.length - 1; at >= 0 && out.length < limit; at--) {
    if (happened[at]!.of !== guess.then.of) continue;
    const said = apply(guess, happened, askedAt(happened, at));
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
