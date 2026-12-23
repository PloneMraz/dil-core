/**
 * How the agent learns (protocol v0.4.1 §6.6, "Learning is the mind's"; Plone,
 * 2026-12-22, 2026-12-23). The mind guesses what will come from what it has met, is
 * told by the region's return whether the guess held, and guesses anew where it did
 * not. All of it is done here and in finding.ts, the same whatever model stands in
 * the model's place, and where none does.
 *
 * THE MODEL REASONS, and only that (model.ts, reasoning.ts). Where nothing learned says by itself
 * what will come, or what was learned says different things, it is asked what
 * follows from what was learned. What it answers is a conclusion: it names the
 * guesses it rests on, says nothing they do not bear, and is expected by, never
 * written down as learned. The region's return tells the guesses, as it always does.
 *
 * NOTHING HERE IS A REWARD. A guess is told as held or failed so that the mind
 * knows which to expect by, and for nothing else. The model is shown how often each
 * guess held, since a conclusion is as good as what it rests on; it is told nothing
 * of how its conclusions fare, and the mind chooses no action by a tally (INV-8). An
 * agent that sought to be right would go where nothing contradicts it. (A model that
 * proposes an action can read the store, tallies among it: who chooses an action is
 * not settled.)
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
import { find, findAlike } from "./finding.js";
import { alikeDefect, apply, guessDefect, inPlace, same, tryOn, type Alike, type Guess, type Happening, type Trial } from "./guess.js";
import type { Conclusion, Learned, Likeness, Model, Question } from "./model.js";
import type { Waiting, Waits } from "./waiting.js";
import { createReasoning } from "./reasoning.js";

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

/** The views of the store the mind learns through, in one cycle. */
export interface Views {
  readonly cycle: number;
  readonly memory: StoreView;
  readonly history: RecordView;
  readonly write: WriteFn;
}

export interface Learning {
  /**
   * What will come of this entity, from what was met before: what was learned says
   * by itself (`learned`), and what the model concluded from it where it was asked;
   * null: nothing. `reason`: whether the model may be asked. Whether to look for
   * another guess is told by the first alone, so that no model changes what is learned.
   */
  expect(entityId: string, views: Views, reason: boolean): { readonly learned: Foreseen | null; readonly concluded: Foreseen | null };
  /** What came, and the datum it is. Every guess that spoke of it is told. A return the host kept out of the store teaches nothing, and is none. */
  met(entityId: string, value: unknown, unit: InfoUnit, views: Views): string | undefined;
  /** Look for what would have foreseen this return, and take what fits. */
  think(views: Views, id: string): void;
  /** Whether a return is among the latest, which the mind keeps at hand. */
  atHand(waits: Waits): boolean;
  /** And whether its thing had returned before it there: of what came once there is nothing to find yet. */
  cameBefore(waits: Waits): boolean;
  /** A cycle in which only the agent's own writes came back: the mind ran. */
  ran(cycle: number): void;
  report(): { readonly taken: number; readonly concluded: number; readonly refused: number };
}

const LEARNED = "what it has learned";
const LATELY = "what returned lately";

/** What a return says of its entity: its value, where it names one. */
export function saidOf(payload: unknown): unknown {
  return payload !== null && typeof payload === "object" && "value" in payload ? (payload as { value: unknown }).value : payload;
}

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

export function createLearning(model: Model, tell: () => void, waiting: Waiting): Learning {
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
  let taken = 0;
  const reasoning = createReasoning(model, tell);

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
        waiting.replay(record.activity);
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
  function take(kind: Kind, about: string, form: Guess | Alike, trials: readonly Trial[], heldAs: (id: string) => (Guess | Alike) | undefined, v: Views): boolean {
    const tally = tallyOf(trials);
    if (count(tally.lately).held <= count(tally.lately).failed) return false;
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

  const trusts = (t: Tally): boolean => count(t.lately).held > count(t.lately).failed;

  /** What the model is asked from: what happened, and what is expected by. */
  function question(entityId: string, v: Views): Question {
    const learned = ids("guess", false).flatMap((id): Learned[] => ((g) => (g !== undefined && trusts(g) ? [{ ...g, id }] : []))(guessAt(id, v)));
    const likenesses = ids("alike", false).flatMap((id): Likeness[] => ((a) => (a !== undefined && trusts(a) ? [{ ...a, id }] : []))(alikeAt(id, v)));
    return { of: entityId, happened: recent.map(({ of, value, cycle }) => ({ of, value, cycle })), learned, likenesses };
  }

  return {
    expect(entityId, v, reason) {
      wake(v);
      const own = ids("guess", false, entityId);
      const direct: Spoke[] = [];
      for (const id of own) {
        const g = guessAt(id, v);
        const said = g === undefined ? null : apply(formOf(g), recent);
        if (said !== null) direct.push({ value: said.value, tally: g!, tells: id, ids: [id] });
      }
      const trusted = direct.filter((x) => trusts(x.tally));
      const likely = trusted.length > 0 ? trusted : byLikeness(entityId, own, v);
      const best = likely.reduce<Spoke | null>((b, x) => {
        if (b === null) return x;
        const [r, s] = [rateOf(x.tally), rateOf(b.tally)];
        return r > s || (r === s && count(x.tally.lately).held > count(b.tally.lately).held) ? x : b;
      }, null);
      // Where nothing says, or what was learned says different things, the model is asked what follows.
      let concluded: Conclusion | null = null;
      if (reason && best === null && index.size > 0 && reasoning.follows) concluded = reasoning.conclude(question(entityId, v));
      if (reason && best !== null && reasoning.weighs && likely.some((x) => !same(x.value, best.value))) {
        const said = likely.filter((x, i) => likely.findIndex((y) => same(x.value, y.value)) === i).map(({ value }) => ({ value, from: [...new Set(likely.filter((x) => same(x.value, value)).flatMap((x) => x.ids))] }));
        concluded = reasoning.weigh({ ...question(entityId, v), said });
      }
      // Told of the return: each guess of the entity's own that spoke; of the likenesses, those it is expected by.
      const agreeing = best === null ? [] : likely.filter((x) => same(x.value, best.value));
      spoke = trusted.length > 0 ? direct : [...direct, ...agreeing.filter((x, i) => agreeing.findIndex((y) => y.tells === x.tells) === i)];
      return { learned: best === null ? null : { value: best.value, heldBy: [...new Set(agreeing.flatMap((x) => x.ids))] }, concluded: concluded === null ? null : { value: concluded.value, heldBy: concluded.from } };
    },
    met(entityId, value, unit, v) {
      const id = v.memory.idOf(unit);
      if (id === undefined) return undefined;
      for (const s of spoke) told(s.tells, read<Tally>(s.tells, v)!, same(s.value, value), id, v);
      recent = [...recent, { of: entityId, value, cycle: v.cycle, id }].slice(-MIND_SHOWN);
      return id;
    },
    atHand: ({ id }) => recent.some((h) => h.id === id),
    cameBefore: ({ of, id }) => recent.slice(0, Math.max(0, recent.findIndex((h) => h.id === id))).some((h) => h.of === of),
    think(v, id) {
      // As things stood when it came; what is found is then tried on all that came since, too.
      const then = recent.slice(0, recent.findIndex((h) => h.id === id) + 1);
      let room = MIND_TAKEN_PER_THOUGHT;
      for (const g of find(then).slice(0, MIND_TAKEN_PER_THOUGHT)) {
        if (take("guess", g.then.of, g, tryOn(g, recent), (id) => ((h) => h && formOf(h))(guessAt(id, v)), v)) taken += 1;
      }
      const guesses = ids("guess", false).flatMap((id) => ((g) => (g === undefined ? [] : [formOf(g)]))(guessAt(id, v)));
      for (const a of findAlike(guesses)) {
        if (room === 0) break;
        // A likeness fits where a guess held with the one put in the other's place.
        const moved = guesses.flatMap((g) => a.alike.flatMap((p) => a.alike.filter((q) => !same(p, q)).map((q) => inPlace(g, a.things, p, q))).filter((m) => !same(m, g)));
        if (take("alike", a.things, a, moved.flatMap((m) => tryOn(m, recent)), (id) => ((h) => h && { things: h.things, alike: h.alike })(alikeAt(id, v)), v)) {
          taken += 1;
          room -= 1;
        }
      }
    },
    ran(cycle) {
      if (cycle === last + 1 && !stale) {
        last = cycle;
        revised = new Map();
        anew = [];
      }
    },
    report: () => ({ taken, ...reasoning.report() }),
  };
}
