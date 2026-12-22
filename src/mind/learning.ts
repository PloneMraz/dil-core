/**
 * How the agent learns (protocol v0.4.1 §6.6, "Learning is the mind's"; Plone,
 * 2026-12-22). The mind guesses what will come from what it has met, is told by
 * the region's return whether the guess held, and guesses anew where it did not.
 * It is the same whatever model stands in the model's place: the model is asked
 * what repeats, what differs and what is alike (model.ts), and everything else is
 * done here. It keeps no store, tells no guess right or wrong, and chooses none.
 *
 * NOTHING HERE IS A REWARD. A guess is told as held or failed so that the mind
 * knows which to expect by, and for nothing else: a model asked here is told no
 * tally, and the mind chooses no action by one (INV-8). An agent that sought to be
 * right would go where nothing contradicts it. (A model that proposes an action
 * can read the store, tallies among it: who chooses an action is not settled.)
 *
 * NOTHING IS TAKEN ON A MODEL'S WORD. A guess it suggests is laid over what it was
 * shown, and taken only where it lately held there more often than it failed; and
 * it may name no entity and no value that was not there. So a model has no way to put
 * into the store a thing the agent has not met.
 *
 * WHAT IS LEARNED IS IN THE STORE, and read there each time it is used: each
 * guess a datum, with its tally, built from the returns it was laid over. What is
 * kept here is a working copy (which data are guesses; the latest returns), made
 * again from the store at a start and wherever a cycle ran without the mind.
 */

import type { InfoUnit } from "../loop/types.js";
import type { RecordView, StoreView, WriteFn } from "../loop/layers/t5.js";
import { STRANGER } from "../loop/layers/t4.js";
import type { OpenTags } from "../store/tags.js";
import { MIND_FITS_LATELY, MIND_SHOWN, MIND_TAKEN_PER_THOUGHT, MIND_TALLY_LATELY } from "./decisions.js";
import { alikeDefect, apply, guessDefect, inPlace, namedIn, same, tryOn, type Alike, type Guess, type Happening, type Trial } from "./guess.js";
import type { Model, Time } from "./model.js";

/** The open tags every datum the mind writes carries. */
export const MIND_TAGS: OpenTags = { domain: "mind", source: "mind" };

/** How often a guess, or a likeness, held: in all, and lately (oldest first). */
export interface Tally {
  readonly held: number;
  readonly failed: number;
  readonly lately: readonly boolean[];
}
/** What the store holds of a guess, and of a likeness. */
export type GuessDatum = Guess & Tally;
export type AlikeDatum = Alike & Tally;

/** What the mind expects to come, and the data that is. */
export interface Foreseen {
  readonly value: unknown;
  readonly heldBy: readonly string[];
}

export class ModelAnswerError extends Error {
  constructor(detail: string) {
    super(`what the model suggested is not in the form the mind learns in: ${detail}`);
    this.name = "ModelAnswerError";
    Object.setPrototypeOf(this, ModelAnswerError.prototype);
  }
}

/** The views of the store the mind learns through, in one cycle. */
export interface Views {
  readonly cycle: number;
  readonly memory: StoreView;
  readonly history: RecordView;
  readonly write: WriteFn;
}

export interface Learning {
  /** What will come of this entity, from what was met before; null: nothing the agent has learned says. */
  expect(entityId: string, views: Views): Foreseen | null;
  /** What came. Every guess that spoke of it is told. A return the host kept out of the store teaches nothing. */
  met(entityId: string, value: unknown, unit: InfoUnit, views: Views): void;
  /** Ask the model, and take what fits. `failed`: what was expected did not hold; else nothing was. */
  think(failed: boolean, views: Views): void;
  /** A cycle in which only the agent's own writes came back: the mind ran. */
  ran(cycle: number): void;
  report(): { readonly taken: number; readonly refused: number };
}

const LEARNED = "what it has learned";
const LATELY = "what returned lately";

/** What a return says of its entity: its value, where it names one. */
export function saidOf(payload: unknown): unknown {
  return payload !== null && typeof payload === "object" && "value" in payload ? (payload as { value: unknown }).value : payload;
}

/** Whether a model says anything the mind could learn by. */
export const suggests = (model: Model): boolean => model.repeats !== undefined || model.differs !== undefined || model.alike !== undefined;

const count = (lately: readonly boolean[]): { readonly held: number; readonly failed: number } => {
  const held = lately.filter((x) => x).length;
  return { held, failed: lately.length - held };
};
const rateOf = (t: Tally): number => (count(t.lately).held + 1) / (t.lately.length + 2);
const tallyOf = (trials: readonly Trial[]): Tally => {
  const { held, failed } = count(trials.map((x) => x.held));
  return { held, failed, lately: trials.map((x) => x.held).slice(-MIND_FITS_LATELY) };
};
const formOf = ({ when, then }: Guess): Guess => ({ when, then });

type Kind = "guess" | "alike";
const ASIDE = "-set-aside";
interface Held {
  readonly kind: Kind;
  readonly aside: boolean;
  readonly about: string;
}

/** A guess that spoke of what is to come: what it said, whose tally it is, and the data the expectation would be. */
interface Spoke {
  readonly value: unknown;
  readonly tally: Tally;
  readonly tells: string;
  readonly ids: readonly string[];
}

export function createLearning(model: Model, tell: () => void): Learning {
  // The working copy: which data are guesses and likenesses, and the latest returns with their data.
  let index = new Map<string, Held>();
  let recent: (Happening & { readonly id: string })[] = [];
  let last = -1;
  // Something was written that the store will hold from the next cycle on.
  let stale = true;
  // What this cycle has revised, which the store's view does not show yet; and what it has written anew.
  let revised = new Map<string, unknown>();
  let anew: string[] = [];
  let spoke: readonly Spoke[] = [];
  let expected: Foreseen | null = null;
  let taken = 0;
  let refused = 0;

  const read = <T>(id: string, v: Views): T | undefined => (revised.has(id) ? revised.get(id) : v.memory.read(id, LEARNED)?.payload) as T | undefined;
  const guessAt = (id: string, v: Views): GuessDatum | undefined => {
    const g = read<GuessDatum>(id, v);
    return g !== undefined && guessDefect(formOf(g)) === null && Array.isArray(g.lately) ? g : undefined;
  };
  const alikeAt = (id: string, v: Views): AlikeDatum | undefined => {
    const a = read<AlikeDatum>(id, v);
    return a !== undefined && alikeDefect({ things: a.things, alike: a.alike }) === null && Array.isArray(a.lately) ? a : undefined;
  };
  const ids = (kind: Kind, aside: boolean, about?: string): string[] =>
    [...index].filter(([, h]) => h.kind === kind && h.aside === aside && (about === undefined || h.about === about)).map(([id]) => id);

  /** At the first call of a cycle: what the working copy lacks, from the store. */
  function wake(v: Views): void {
    if (v.cycle === last) return;
    revised = new Map();
    anew = [];
    const missed = v.cycle - last - 1;
    if (stale || missed > 0) {
      index = new Map();
      for (const { id, datum } of v.memory.find(MIND_TAGS, LEARNED).slice().reverse()) {
        const kind = datum.open.kind ?? "";
        const aside = kind.endsWith(ASIDE);
        const bare = aside ? kind.slice(0, -ASIDE.length) : kind;
        if (bare === "guess" || bare === "alike") index.set(id, { kind: bare, aside, about: datum.open.about ?? "" });
      }
      stale = false;
    }
    if (missed > 0) {
      const seals = v.history.cycles(LATELY, Math.min(missed, MIND_SHOWN)).slice().reverse();
      for (const { record, abandoned } of seals) {
        if (abandoned === true || record.kind !== "activity" || record.activityKind !== "cycle-seal") continue;
        for (const { datumId } of record.activity.admitted ?? []) {
          if (recent.some((h) => h.id === datumId)) continue;
          const payload = v.memory.read(datumId, LATELY)?.payload;
          if (payload === undefined) continue;
          const entity = (payload as { entity?: unknown } | null)?.entity;
          recent.push({ of: typeof entity === "string" && entity.length > 0 ? entity : STRANGER, value: saidOf(payload), cycle: record.activity.cycle, id: datumId });
        }
      }
      recent = recent.slice(-MIND_SHOWN);
    }
    last = v.cycle;
  }

  /** A datum told whether it held. */
  function told(id: string, was: Tally, held: boolean, by: string, v: Views): void {
    const lately = [...was.lately, held].slice(-MIND_TALLY_LATELY);
    keep(id, { ...was, held: was.held + (held ? 1 : 0), failed: was.failed + (held ? 0 : 1), lately }, [by], v);
  }
  /** Revise a guess or a likeness, set aside where it lately failed more often than it held. */
  function keep(id: string, payload: Tally, builtFrom: readonly string[], v: Views): void {
    const h = index.get(id)!;
    const now = count(payload.lately);
    const aside = now.failed > now.held;
    v.write({ datumId: id, payload, builtFrom, ...(aside !== h.aside ? { open: tagsOf(h.kind, aside, h.about) } : {}) });
    index.set(id, { ...h, aside });
    revised.set(id, payload);
  }
  const tagsOf = (kind: Kind, aside: boolean, about: string): OpenTags => ({ ...MIND_TAGS, kind: aside ? `${kind}${ASIDE}` : kind, about });

  /** Take a guess or a likeness that fits what was shown: written anew, or taken up again. */
  function take(kind: Kind, about: string, form: Guess | Alike, trials: readonly Trial[], heldAs: (id: string) => (Guess | Alike) | undefined): boolean {
    const v = asking!;
    const tally = tallyOf(trials);
    if (count(tally.lately).held <= count(tally.lately).failed) {
      refused += 1;
      return false;
    }
    const key = JSON.stringify([kind, form]);
    if (anew.includes(key)) return false;
    const from = [...new Set(trials.flatMap((x) => [...x.from, x.at]).sort((a, b) => a - b).map((i) => recent[i]!.id))];
    for (const aside of [false, true]) {
      for (const id of ids(kind, aside, about)) {
        const held = heldAs(id);
        if (held === undefined || !same(held, form)) continue;
        if (!aside) return false;
        const was = read<Tally>(id, v)!;
        keep(id, { ...was, lately: tally.lately }, from, v);
        return true;
      }
    }
    v.write({ payload: { ...form, ...tally }, open: tagsOf(kind, false, about), builtFrom: from });
    anew.push(key);
    stale = true;
    return true;
  }
  /** The views of the thought being thought. */
  let asking: Views | null = null;

  /** What guesses of other things, or of other values, say by a likeness: where none of the entity's own speaks. */
  function byLikeness(entityId: string, own: readonly string[], v: Views): Spoke[] {
    const out: Spoke[] = [];
    for (const id of ids("alike", false)) {
      const a = alikeAt(id, v);
      if (a === undefined) continue;
      const say = (guessId: string, x: unknown, by: unknown): void => {
        const g = guessAt(guessId, v);
        if (g === undefined || count(g.lately).held <= count(g.lately).failed) return;
        const moved = inPlace(formOf(g), a.things, x, by);
        const said = same(moved, formOf(g)) ? null : apply(moved, recent);
        if (said !== null) out.push({ value: said.value, tally: a, tells: id, ids: [guessId, id] });
      };
      if (a.things === "values") for (const g of own) for (const x of a.alike) for (const by of a.alike) if (!same(x, by)) say(g, x, by);
      if (a.things === "entities" && a.alike.includes(entityId)) for (const x of a.alike) if (x !== entityId) for (const g of ids("guess", false, x as string)) say(g, x, entityId);
    }
    return out;
  }

  return {
    expect(entityId, v) {
      wake(v);
      const own = ids("guess", false, entityId);
      const direct: Spoke[] = [];
      for (const id of own) {
        const g = guessAt(id, v);
        const said = g === undefined ? null : apply(formOf(g), recent);
        if (said !== null) direct.push({ value: said.value, tally: g!, tells: id, ids: [id] });
      }
      const trusted = direct.filter((x) => count(x.tally.lately).held > count(x.tally.lately).failed);
      const likely = trusted.length > 0 ? trusted : byLikeness(entityId, own, v);
      const best = likely.reduce<Spoke | null>((b, x) => {
        if (b === null) return x;
        const [r, s] = [rateOf(x.tally), rateOf(b.tally)];
        return r > s || (r === s && count(x.tally.lately).held > count(b.tally.lately).held) ? x : b;
      }, null);
      // Told of the return: each guess of the entity's own that spoke; of the likenesses, those it is expected by.
      const agreeing = best === null ? [] : likely.filter((x) => same(x.value, best.value));
      spoke = trusted.length > 0 ? direct : [...direct, ...agreeing.filter((x, i) => agreeing.findIndex((y) => y.tells === x.tells) === i)];
      expected = best === null ? null : { value: best.value, heldBy: [...new Set(agreeing.flatMap((x) => x.ids))] };
      return expected;
    },
    met(entityId, value, unit, v) {
      const id = v.memory.idOf(unit);
      if (id === undefined) return;
      for (const s of spoke) told(s.tells, read<Tally>(s.tells, v)!, same(s.value, value), id, v);
      recent = [...recent, { of: entityId, value, cycle: v.cycle, id }].slice(-MIND_SHOWN);
    },
    think(failed, v) {
      asking = v;
      // Copies: what the model does with what it is shown reaches nothing the mind holds.
      const happened = recent.map(({ of, value, cycle }): Happening => ({ of, value, cycle }));
      const shown = (): Happening[] => structuredClone(happened);
      let room = MIND_TAKEN_PER_THOUGHT;
      const met = { entities: new Set(happened.map((h) => h.of)), values: new Set(happened.map((h) => JSON.stringify(h.value))) };
      const guessed = (list: readonly Guess[] | undefined): void => {
        tell();
        for (const x of list ?? []) {
          const defect = guessDefect(x);
          if (defect !== null) throw new ModelAnswerError(defect);
          if (room === 0) return;
          const g = structuredClone(formOf(x));
          const named = namedIn(g);
          // What was not in what it was shown did not come from there.
          const foreign = named.entities.some((e) => !met.entities.has(e)) || named.values.some((y) => !met.values.has(JSON.stringify(y)));
          if (foreign) refused += 1;
          else if (take("guess", g.then.of, g, tryOn(g, happened), (id) => ((h) => h && formOf(h))(guessAt(id, v)))) {
            taken += 1;
            room -= 1;
          }
        }
      };
      if (failed && model.differs !== undefined) {
        for (const id of (expected?.heldBy ?? []).filter((x) => index.get(x)?.kind === "guess")) {
          const g = guessAt(id, v);
          if (g === undefined) continue;
          const trials = tryOn(formOf(g), happened);
          if (trials.every((x) => x.held)) continue;
          const times = (held: boolean): Time[] => trials.filter((x) => x.held === held).map((x) => structuredClone({ before: happened.slice(0, x.at), came: happened[x.at]! }));
          guessed(model.differs(structuredClone(formOf(g)), times(true), times(false)));
        }
      }
      if (model.repeats !== undefined) guessed(model.repeats(shown()));
      if (model.alike !== undefined) {
        const guesses = ids("guess", false).flatMap((id) => ((g) => (g === undefined ? [] : [formOf(g)]))(guessAt(id, v)));
        const answer = model.alike(shown(), structuredClone(guesses));
        tell();
        for (const x of answer ?? []) {
          const defect = alikeDefect(x);
          if (defect !== null) throw new ModelAnswerError(defect);
          if (room === 0) break;
          const a: Alike = structuredClone({ things: x.things, alike: x.alike });
          const known = a.alike.every((y) => (a.things === "entities" ? met.entities.has(y as string) : met.values.has(JSON.stringify(y))));
          // A likeness fits where a guess held with the one put in the other's place.
          const moved = guesses.flatMap((g) => a.alike.flatMap((p) => a.alike.filter((q) => !same(p, q)).map((q) => inPlace(g, a.things, p, q))).filter((m) => !same(m, g)));
          const trials = known ? moved.flatMap((m) => tryOn(m, happened)) : [];
          if (take("alike", a.things, a, trials, (id) => ((h) => h && { things: h.things, alike: h.alike })(alikeAt(id, v)))) {
            taken += 1;
            room -= 1;
          }
        }
      }
      asking = null;
    },
    ran(cycle) {
      if (cycle === last + 1 && !stale) {
        last = cycle;
        revised = new Map();
        anew = [];
      }
    },
    report: () => ({ taken, refused }),
  };
}
