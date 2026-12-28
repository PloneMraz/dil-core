/**
 * How the agent learns (protocol v0.4.1 §6.6, "The mind learns and reasons";
 * Plone, 2026-12-22, 2026-12-23). The mind guesses what will come from what it has met, is
 * told by the region's return which guesses held, and guesses anew where none did.
 * All of it is done here and in finding.ts, the same whatever model the mind
 * reasons by.
 *
 * THE MIND REASONS BY ITS MODEL, and by nothing else (model.ts, reasoning.ts): from
 * what was learned to what will come. Nothing here chooses among the guesses, or
 * expects by one. Every guess is tried against what returns, which is not to reason
 * from it: it is how it is told. So it is known, too, where a guess had said what
 * would come and no conclusion was reached.
 *
 * NOTHING HERE IS A REWARD. A guess is told as held or failed so that the mind
 * knows which to reason from, and for nothing else. The model is shown how often each
 * guess held, since a conclusion is as good as what it rests on; it is told nothing
 * of how its conclusions fare, and the mind chooses no action by a tally (INV-8). An
 * agent that sought to be right would go where nothing contradicts it. (A model that
 * proposes an action can read the store, tallies among it. Choosing an action is to
 * pass to the part of the mind that stays; Plone, 2026-12-23, not built.)
 *
 * WHAT THE MIND DID IS AMONG WHAT HAPPENED (Plone, 2026-12-23). What comes may hang on
 * what the agent did, and on its having done nothing. The body reports each act with
 * the cycle after it, and T2 tells whether it was the mind's; so the mind learns from
 * what was done, and not from what it commanded or meant to do.
 *
 * WHAT DID NOT COME IS AMONG IT TOO (coming.ts). The loop finds that something it
 * expected fell silent, and the mind is told a cycle later. It learns from that whether
 * a thing comes, apart from what it says when it does; and what it concludes from that
 * is expected like any conclusion: that it will not come, too (§6.4). Where it concludes
 * neither, nothing was expected, and the silence is no mismatch.
 *
 * WHAT IS LEARNED IS IN THE STORE, and read there each time it is used: each
 * guess a datum, with its tally, built from the returns it was laid over. What is
 * kept here is a working copy (which data are guesses; the latest returns), made
 * again from the store at a start and wherever a cycle ran without the mind.
 */

import { effectorOf, isNoReturn, type BodyWord } from "../loop/acts.js";
import type { InfoUnit } from "../loop/types.js";
import type { RecordView, StoreView, WriteFn } from "../loop/layers/t5.js";
import { STRANGER } from "../loop/layers/t4.js";
import type { OpenTags } from "../store/tags.js";
import { MIND_AT_HAND, MIND_FITS_LATELY, MIND_SEALS_AT_ONCE, MIND_TAKEN_PER_THOUGHT, MIND_TALLY_LATELY } from "./decisions.js";
import { atHandOf, comingOf, isComing, isTheMinds, ofAThing, placeIn, rememberedOf, type Kept } from "./coming.js";
import { find, findAlike } from "./finding.js";
import { actAs, actedNot, actNotKnown, isOwnAct, alikeDefect, apply, guessDefect, inPlace, same, saidByLikeness, tryOn, type Alike, type Guess, type Trial } from "./guess.js";
import type { Conclusion, Learned, Likeness, Model, Question } from "./model.js";
import { silentAt, type CycleSealActivity, type EffectorDeclared } from "../store/resist-event.js";
import type { Waiting, Waits } from "./waiting.js";
import { bySilence, type Silence } from "../loop/layers/silence.js";
import { createReasoning } from "./reasoning.js";
import { across, type Bridges } from "./bridges.js";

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

/** What the mind concluded will come, and the data that is. */
export interface Foreseen {
  readonly value: unknown;
  readonly heldBy: readonly string[];
}

/** What the mind expected of a thing that did not come: that it would not; that it would, with this value where it was concluded; or nothing, and which guesses had spoken all the same. */
export type Expected =
  | { readonly of: string; readonly comes: false; readonly heldBy: readonly string[] }
  | { readonly of: string; readonly comes: true; readonly heldBy: readonly string[]; readonly says?: { readonly value: unknown } }
  | { readonly of: string; readonly comes: null; readonly unconcluded: readonly string[] };

/** What is known of a thing before it returns. */
export interface Before {
  /** What the guesses reasoned from say by themselves, or by a likeness: whether to look for another is told by these alone, so that no model changes what is learned. */
  readonly said: readonly unknown[];
  /** What was concluded; null: nothing the mind can expect by, or it did not reason. */
  readonly concluded: Foreseen | null;
  /** What says it would not come, where that was concluded: silence is then what is expected, and nothing of what it says (§6.4). */
  readonly silence: readonly string[] | null;
  /** The guesses of the thing itself that spoke, where the mind reasoned and came to nothing to expect by. */
  readonly unconcluded: readonly string[];
  /** What the guesses reasoned from said of whether it would come; absent where it has not come before in what is at hand, or its not coming would be no silence. */
  readonly coming?: readonly unknown[];
}

/** The views of the store the mind learns through, in one cycle. */
export interface Views {
  readonly cycle: number;
  readonly memory: StoreView;
  readonly history: RecordView;
  readonly write: WriteFn;
  /** What the host declared the agent can act by (§4): of each, that nothing was done is learned from too. */
  readonly effectors: readonly EffectorDeclared[];
  /** What the body reported it did since the cycle before, whose act each was, and which commands it has not answered (§4); undefined where no report was taken in. */
  readonly body: BodyWord | undefined;
}

export interface Learning {
  /** What will come of this entity, from what was met before. `reason`: whether the model is to be asked. `owed`: whether its not coming would be a silence, as of what the keeper or the body sends it is not. */
  expect(entityId: string, views: Views, reason: boolean, owed: boolean): Before;
  /** What came, and the datum it is. Every guess that spoke of it is told. A return the host kept out of the store teaches nothing, and is none. */
  met(entityId: string, value: unknown, unit: InfoUnit, views: Views): string | undefined;
  /** What did not come where it was expected to (§6.4): every guess that spoke of whether it would is told. What those reasoned from said; undefined where it is no longer at hand. */
  silent(silence: Silence, views: Views): readonly unknown[] | undefined;
  /** What the mind expected of each of these, none of which has come though all that came this cycle has. */
  ofMissing(missing: ReadonlySet<string>, views: Views): readonly Expected[];
  /** Look for what would have foreseen this, and take what fits. */
  think(views: Views, waits: Waits): void;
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
const DID = "what it did";

/** What a return says of its entity: its value, where it names one. */
export function saidOf(payload: unknown): unknown {
  return payload !== null && typeof payload === "object" && "value" in payload ? (payload as { value: unknown }).value : payload;
}

const count = (lately: readonly boolean[]): { readonly held: number; readonly failed: number } => {
  const held = lately.filter((x) => x).length;
  return { held, failed: lately.length - held };
};
/** One time a guess was tried: whether it held, and what it was read from and tried on, each with its place in what is at hand. */
interface Tried {
  readonly held: boolean;
  readonly by: readonly { readonly i: number; readonly id: string }[];
}
const tallyOf = (trials: readonly Pick<Trial, "held">[]): Tally => {
  const { held, failed } = count(trials.map((x) => x.held));
  return { held, failed, lately: trials.map((x) => x.held).slice(-MIND_FITS_LATELY) };
};
const formOf = ({ when, then }: Guess): Guess => ({ when, then });

type Seal = CycleSealActivity["activity"];

type Kind = "guess" | "alike";
const ASIDE = "-set-aside";
interface Held {
  readonly kind: Kind;
  readonly aside: boolean;
  readonly about: string;
}

/** What was said of what is to come, and by which guess or likeness. */
interface Spoke {
  readonly id: string;
  readonly value: unknown;
}

export function createLearning(model: Model, tell: () => void, waiting: Waiting, bridges: Bridges = {}): Learning {
  // The working copy: which data are guesses and likenesses, and what happened lately, with its data.
  let index = new Map<string, Held>();
  let recent: readonly Kept[] = [];
  let last = -1;
  // Something was written that the store will hold from the next cycle on.
  let stale = true;
  // What this cycle has revised, which the store's view does not show yet; and what it has written anew.
  let revised = new Map<string, unknown>();
  let anew: string[] = [];
  let spoke: readonly Spoke[] = [];
  /** And of whether it would come. */
  let spokeOfComing: readonly Spoke[] = [];
  // The last cycle of which it is at hand what the mind did.
  let known = -1;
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

  /**
   * What the mind did in a cycle, after all that returned in it, since it is of what
   * comes next; and by which effector it did nothing. The body says so, with the cycle
   * after, and T2 says whose act each was: one that is not the agent's own is a return,
   * and what is not decided yet, or not answered, is said to be not known. An act names the datum
   * its report is; that nothing was done, the seal of the cycle it was not done after.
   */
  function did(cycle: number, seal: number | undefined, body: BodyWord | undefined, effectors: readonly EffectorDeclared[]): Kept[] {
    const known = (body?.acts ?? []).filter(isNoReturn);
    const done = known.flatMap((a): Kept[] => (a.agency === "SELF_WRITTEN" ? [{ ...actAs(a.act), cycle, id: a.datum }] : []));
    if (seal === undefined) return done;
    for (const { id } of effectors) {
      const of = known.filter((a) => effectorOf(a.act) === id);
      if (of.some((a) => a.agency === "SELF_WRITTEN")) continue;
      const told = body !== undefined && of.length === 0 && !body.unsaid.includes(id);
      done.push({ ...(told ? actedNot(id) : actNotKnown(id)), cycle, id: `event:${seal}` });
    }
    return done;
  }
  /** What the body reported in a cycle, from its seal; undefined where the senses were stopped and nothing was taken in. */
  function reported({ changes = [], stopped = [], unsaid = [] }: Seal): BodyWord | undefined {
    const acts = changes.flatMap(({ value, agency, datum }) => (datum !== undefined ? [{ datum, act: value, agency }] : []));
    return acts.length === 0 && stopped.includes("sensing") ? undefined : { acts, unsaid };
  }

  /** That it did not come: after all that returned in the cycle that found it, and before what was done then. */
  function silence({ entity_id, cycle, scar }: Pick<Silence, "entity_id" | "cycle" | "scar">): void {
    const id = `event:${scar}`;
    if (!ofAThing(entity_id) || recent.some((h) => h.id === id)) return;
    const next = recent.findIndex((h) => h.cycle > cycle || (h.cycle === cycle && isOwnAct(h.of)));
    const at = next < 0 ? recent.length : next;
    recent = atHandOf([...recent.slice(0, at), { of: comingOf(entity_id), value: false, cycle, id }, ...recent.slice(at)]);
  }

  /** At the first call of a cycle: what the working copy lacks, from the store. */
  function wake(v: Views): void {
    const missed = v.cycle - last - 1;
    const undone = v.cycle - 1 - known;
    if (missed < 0 && undone <= 0) return;
    if (missed >= 0) {
      revised = new Map();
      anew = [];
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
    }
    // One cycle back, what the body did is at hand; that it did nothing is told of what the host declared, by that cycle's seal.
    if (missed > 0 || undone > 1 || (undone > 0 && v.effectors.length > 0)) recent = atHandOf([...recent, ...since(v, Math.max(missed, undone))]);
    else if (undone > 0) recent = atHandOf([...recent, ...did(v.cycle - 1, undefined, v.body, [])]);
    known = v.cycle - 1;
    last = v.cycle;
  }

  /** The seals of so many cycles before this one, the latest first. */
  function* sealsBack(v: Views, cycles: number, purpose: string): Generator<{ readonly seq: number; readonly seal: Seal }> {
    // One read goes back a bounded stretch of the log, and the next begins where it ended.
    for (let from = v.history.before, left = cycles; from > 0 && left > 0; ) {
      const limit = Math.min(left, MIND_SEALS_AT_ONCE);
      const read = v.history.cycles(purpose, limit, from);
      for (const { seq, record, abandoned } of read) {
        if (abandoned === true || record.kind !== "activity" || record.activityKind !== "cycle-seal") continue;
        left -= 1;
        yield { seq, seal: record.activity };
      }
      from = read.length === limit ? read.at(-1)!.seq : Math.max(0, from - v.history.scan);
    }
  }

  /** What happened in the cycles the working copy lacks, from the store: as much of it as is kept at hand. */
  function since(v: Views, cycles: number): readonly Kept[] {
    const purpose = v.cycle - 1 > last ? LATELY : DID;
    const back: (readonly Kept[])[] = [];
    const lived: Seal[] = [];
    let much = 0;
    let after: Seal | undefined;
    for (const { seq, seal } of sealsBack(v, cycles, purpose)) {
      const { cycle, admitted = [], silent = [] } = seal;
      if (after === undefined && cycle !== v.cycle - 1) back.push(did(v.cycle - 1, undefined, v.body, v.effectors));
      const happened: Kept[] = [];
      if (cycle > last) {
        const mine = new Set((reported(seal)?.acts ?? []).filter(isNoReturn).map((a) => a.datum));
        for (const { datumId } of admitted) {
          if (mine.has(datumId)) continue;
          const datum = v.memory.read(datumId, LATELY);
          if (datum?.payload === undefined) continue;
          // The store holds what was brought; what its bridge makes of it is made again.
          const payload = across(bridges, datum.open.source, datum.payload);
          const entity = (payload as { entity?: unknown } | null)?.entity;
          if (typeof entity === "string" && isTheMinds(entity)) continue;
          happened.push({ of: typeof entity === "string" && entity.length > 0 ? entity : STRANGER, value: saidOf(payload), cycle, id: datumId });
        }
        for (const s of silent.map((x) => ({ entity_id: x.entity, cycle, scar: silentAt(x) })).sort(bySilence)) {
          if (ofAThing(s.entity_id)) happened.push({ of: comingOf(s.entity_id), value: false, cycle, id: `event:${s.scar}` });
        }
        lived.push(seal);
      }
      if (cycle > known) {
        if (cycle === v.cycle - 1) happened.push(...did(cycle, seq, v.body, v.effectors));
        else if (after?.cycle === cycle + 1) happened.push(...did(cycle, seq, reported(after), v.effectors));
      }
      back.push(happened);
      after = seal;
      much += happened.length;
      if (much >= MIND_AT_HAND) break;
    }
    if (after === undefined) back.push(did(v.cycle - 1, undefined, v.body, v.effectors));
    for (const seal of lived.reverse()) waiting.replay(seal);
    return back.reverse().flat();
  }

  /** A datum told whether it held. */
  function told(id: string, was: Tally, held: boolean, by: readonly string[], v: Views): void {
    const lately = [...was.lately, held].slice(-MIND_TALLY_LATELY);
    keep(id, { ...was, held: was.held + (held ? 1 : 0), failed: was.failed + (held ? 0 : 1), lately }, by, v);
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

  /** A guess tried on what is remembered of what it speaks of: each time, and the data it was read from and tried on. */
  const triedOn = (g: Guess, shown: readonly Kept[], place: ReadonlyMap<string, number>): Tried[] =>
    tryOn(g, shown).map(({ at, held, from }) => ({ held, by: [...from, at].map((i) => ((id) => ({ i: place.get(id)!, id }))(shown[i]!.id)) }));
  /** Take a guess or a likeness that fits what was shown: written anew, or taken up again. */
  function take(kind: Kind, about: string, form: Guess | Alike, trials: readonly Tried[], heldAs: (id: string) => (Guess | Alike) | undefined, v: Views): boolean {
    const tally = tallyOf(trials);
    if (count(tally.lately).held <= count(tally.lately).failed) return false;
    const key = JSON.stringify([kind, form]);
    if (anew.includes(key)) return false;
    const from = [...new Set(trials.flatMap((x) => x.by).sort((a, b) => a.i - b.i).map((x) => x.id))];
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

  const trusts = (t: Tally): boolean => count(t.lately).held > count(t.lately).failed;

  /** What the mind reasons from: what was learned and lately held. */
  function trusted(v: Views): Pick<Question, "learned" | "likenesses"> {
    const learned = ids("guess", false).flatMap((id): Learned[] => ((g) => (g !== undefined && trusts(g) ? [{ ...g, id }] : []))(guessAt(id, v)));
    const likenesses = ids("alike", false).flatMap((id): Likeness[] => ((a) => (a !== undefined && trusts(a) ? [{ ...a, id }] : []))(alikeAt(id, v)));
    return { learned, likenesses };
  }

  /** What the guesses say of this, from what happened before it: each to be told; and what those reasoned from say. */
  function spoken(of: string, before: readonly Kept[], { learned, likenesses }: Pick<Question, "learned" | "likenesses">, v: Views): { readonly each: readonly Spoke[]; readonly handed: readonly Spoke[]; readonly said: readonly unknown[] } {
    // Each guess of the entity's own is tried, those that are handed on and those that are not.
    const own = ids("guess", false, of).flatMap((id): Spoke[] => {
      const g = guessAt(id, v);
      const said = g === undefined ? null : apply(g, before);
      return said === null ? [] : [{ id, value: said.value }];
    });
    const handed = own.filter((s) => learned.some((g) => g.id === s.id));
    // Where none of its own that is handed on speaks, what is said by a likeness: of each guess it carries over, as when it was taken.
    const like = handed.length > 0 ? [] : likenesses.flatMap((a) => saidByLikeness(of, before, learned, a).map(({ value }): Spoke => ({ id: a.id, value })));
    return { each: [...own, ...like], handed, said: [...handed, ...like].map((s) => s.value) };
  }
  const tellAll = (spoke: readonly Spoke[], value: unknown, by: string, v: Views): void => {
    for (const s of spoke) told(s.id, read<Tally>(s.id, v)!, same(s.value, value), [by], v);
  };

  /** What is remembered of a thing (coming.ts), gone through once for as long as nothing more has happened. */
  let gone: { readonly through: readonly Kept[]; readonly by: Map<string, readonly Kept[]> } = { through: [], by: new Map() };
  function remembered(of: string): readonly Kept[] {
    if (gone.through !== recent) gone = { through: recent, by: new Map() };
    const shown = gone.by.get(of) ?? rememberedOf(recent, of);
    gone.by.set(of, shown);
    return shown;
  }

  /** Whether it has been silent in what is at hand. */
  const beenSilent = (thing: string): boolean => recent.some((h) => h.of === comingOf(thing));
  /** What is told at a first silence: of a guess that never failed, how often it held in what is at hand, and then the silence. */
  function toldAll(id: string, past: readonly Kept[], held: boolean, by: string, v: Views): void {
    const was = read<Tally>(id, v)!;
    const g = was.failed > 0 ? undefined : guessAt(id, v);
    const trials = g === undefined ? [] : tryOn(formOf(g), past);
    if (trials.length <= was.held) return told(id, was, held, [by], v);
    told(id, { ...was, held: trials.length, lately: trials.map((x) => x.held).slice(-MIND_TALLY_LATELY) }, held, [...new Set([...trials.map((x) => past[x.at]!.id), by])], v);
  }

  type From = Pick<Question, "learned" | "likenesses">;
  /** What was learned of whether a thing comes, only beside what is told of it. */
  const inView = ({ learned, likenesses }: From, happened: readonly Kept[]): From => {
    const told = new Set(happened.map((h) => h.of));
    return { learned: learned.filter((g) => !isComing(g.then.of) || told.has(g.then.of)), likenesses };
  };
  const reasonTo = (of: string, happened: readonly Kept[], from: From): Conclusion | null =>
    reasoning.conclude({ of, happened, ...inView(from, happened) });
  /** Whether a thing comes now, reasoned by the model where something learned speaks of it; null: it is not concluded. */
  const whetherComes = (coming: string, happened: readonly Kept[], from: From): Conclusion | null =>
    from.learned.some((g) => g.then.of === coming) || from.likenesses.some((a) => a.alike.includes(coming)) ? reasonTo(coming, happened, from) : null;

  /** What is expected of a thing that has not come: that it comes, or that it does not, where that is concluded, and else nothing. */
  function expectedOf(thing: string, shown: readonly Kept[], from: From, v: Views): Expected {
    const coming = comingOf(thing);
    const been = shown.some((h) => h.of === coming);
    const asked = remembered(coming);
    const comes = whetherComes(coming, asked, from);
    if (comes === null) return { of: thing, comes: null, unconcluded: spoken(coming, asked, from, v).handed.map((s) => s.id) };
    if (comes.value === false) return { of: thing, comes: false, heldBy: comes.from };
    const before: readonly Kept[] = been ? [...shown, { of: coming, value: true, cycle: v.cycle, id: "" }] : shown;
    const says = reasonTo(thing, before, from);
    return { of: thing, comes: true, heldBy: [...new Set([...comes.from, ...(says?.from ?? [])])], ...(says !== null ? { says: { value: says.value } } : {}) };
  }

  return {
    expect(entityId, v, reason, owed) {
      wake(v);
      const from = trusted(v);
      const shown = remembered(entityId);
      const coming = comingOf(entityId);
      const been = shown.some((h) => h.of === coming);
      const asked = remembered(coming);
      const whether = owed && ofAThing(entityId) && asked.some((h) => h.of === coming) ? spoken(coming, asked, from, v) : null;
      spokeOfComing = whether?.each ?? [];
      const comes = reason && whether !== null ? whetherComes(coming, asked, from) : null;
      const silence = comes?.value === false ? comes.from : null;
      // It has come; what is asked is what it says.
      const before = !been ? shown : [...shown, { of: coming, value: true, cycle: v.cycle, id: "" }];
      const { each, handed, said } = spoken(entityId, before, from, v);
      spoke = each;
      const c = reason && silence === null ? reasonTo(entityId, before, from) : null;
      return {
        said,
        concluded: c === null ? null : { value: c.value, heldBy: c.from },
        silence,
        unconcluded: reason && silence === null && c === null ? handed.map((s) => s.id) : [],
        ...(whether !== null ? { coming: whether.said } : {}),
      };
    },
    met(entityId, value, unit, v) {
      const id = v.memory.idOf(unit);
      if (id === undefined || isTheMinds(entityId)) return undefined;
      // That it came, of a thing never silent in what is at hand, is told at its first silence, all at once: until then nothing goes against it. A guess that ever failed is told each time.
      const been = beenSilent(entityId);
      tellAll(spokeOfComing.filter((s) => been || read<Tally>(s.id, v)!.failed > 0), true, id, v);
      tellAll(spoke, value, id, v);
      recent = atHandOf([...recent, { of: entityId, value, cycle: v.cycle, id }]);
      return id;
    },
    silent(s, v) {
      wake(v);
      silence(s);
      const shown = remembered(comingOf(s.entity_id));
      const at = shown.findIndex((h) => h.id === `event:${s.scar}`);
      if (at < 0) return undefined;
      const past = shown.slice(0, at);
      const { each, said } = spoken(comingOf(s.entity_id), past, trusted(v), v);
      for (const x of each) toldAll(x.id, past, same(x.value, false), `event:${s.scar}`, v);
      return said;
    },
    ofMissing(missing, v) {
      wake(v);
      const from = trusted(v);
      return [...missing].filter(ofAThing).map((thing) => expectedOf(thing, remembered(thing), from, v));
    },
    atHand: (w) => placeIn(remembered(w.of), w) >= 0,
    cameBefore(w) {
      const shown = remembered(w.of);
      return shown.slice(0, Math.max(0, placeIn(shown, w))).some((h) => h.of === w.of);
    },
    think(v, waits) {
      // As things stood when it came; what is found is then tried on all that came since, too.
      const shown = remembered(waits.of);
      const place = new Map(recent.map((h, i) => [h.id, i]));
      const then = shown.slice(0, placeIn(shown, waits) + 1);
      let room = MIND_TAKEN_PER_THOUGHT;
      for (const g of find(then).slice(0, MIND_TAKEN_PER_THOUGHT)) {
        if (take("guess", g.then.of, g, triedOn(g, shown, place), (id) => ((h) => h && formOf(h))(guessAt(id, v)), v)) taken += 1;
      }
      const guesses = ids("guess", false).flatMap((id) => ((g) => (g === undefined ? [] : [formOf(g)]))(guessAt(id, v)));
      for (const a of findAlike(guesses)) {
        if (room === 0) break;
        // A likeness fits where a guess held with the one put in the other's place.
        const moved = guesses.flatMap((g) => a.alike.flatMap((p) => a.alike.filter((q) => !same(p, q)).map((q) => inPlace(g, a.things, p, q))).filter((m) => !same(m, g)));
        if (take("alike", a.things, a, moved.flatMap((m) => triedOn(m, m.then.of === waits.of ? shown : remembered(m.then.of), place)), (id) => ((h) => h && { things: h.things, alike: h.alike })(alikeAt(id, v)), v)) {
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
