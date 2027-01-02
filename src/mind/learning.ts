/**
 * How the agent learns (protocol v0.4.1 §6.6, "The mind learns and reasons";
 * Plone, 2026-12-22, 2026-12-23). The mind guesses what will come from what it has met, is
 * told by the region's return which guesses held, and guesses anew where none did.
 * All of it is done here and in finding.ts, the same whatever model the mind
 * reasons by.
 *
 * THE MIND REASONS BY ITS MODEL, and by nothing else (model.ts, reasoning.ts): from
 * what was learned to what will come. Nothing here chooses among the guesses, or
 * expects by one: each is weighed anew for each use, by what is remembered and, where that
 * holds too few of the times it spoke, by those before them, looked up in the store (`heldAt`);
 * and all are handed on (Plone, 2026-12-28). Every guess is tried against what returns, which is not to reason
 * from it: it is how it is told. So it is known, too, where a guess had said what
 * would come and no conclusion was reached.
 *
 * NOTHING HERE IS A REWARD. A guess is told as held or failed for the
 * record, and so that it can be found again, and for nothing else. The model is shown how often each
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
import { MIND_TAGS, type OpenTags } from "../store/tags.js";
import { MIND_AT_HAND, MIND_FITS_LATELY, MIND_SEALS_AT_ONCE, MIND_TAKEN_PER_THOUGHT, MIND_TALLY_LATELY, MIND_WEIGHED_KEPT } from "./decisions.js";
import { atHandOf, comingOf, withComings, isComing, isTheMinds, ofAThing, placeIn, rememberedOf, type Kept, thingOf } from "./coming.js";
import { find, findAlike } from "./finding.js";
import { actAs, actedNot, actNotKnown, isOwnAct, alikeDefect, apply, askedAt, asOpened, guessDefect, inPlace, same, saidByLikeness, stillWaits, tryLately, tryOn, waitsOn, type Alike, type Answered, type Condition, type Guess, type Trial } from "./guess.js";
import type { Conclusion, Learned, Likeness, Model, Question } from "./model.js";
import { silentAt, type CycleSealActivity, type EffectorDeclared } from "../store/resist-event.js";
import type { Odd, Terrain, Waits } from "./slope.js";
import { bySilence, type Silence } from "../loop/layers/silence.js";
import { createReasoning } from "./reasoning.js";
import { across, type Bridges } from "./bridges.js";
import { createPriors } from "./priors.js";
import { besideIt, isClear, isQuestion, latest, momentsOf, type QuestionDatum, type QuestionTime } from "./questions.js";

/** The open tags every datum the mind writes carries. */
export { MIND_TAGS };

/** How often a guess, or a likeness, held: in all, and lately (oldest first). */
export interface Tally {
  readonly held: number;
  readonly failed: number;
  readonly lately: readonly boolean[];
}
/**
 * A time a guess spoke: which it was, counted from its first; what then came, by the datum or the record that is;
 * and what the guess had said, where it does not always say the same. Whether it held is not
 * written: that is seen by looking at what came (`heldAt`).
 */
export type Time = readonly [nth: number, came: string] | readonly [nth: number, came: string, said: unknown];
/** What the store holds of a guess, and of a likeness. `times`: the latest it spoke, in no order but their numbers', so that one more changes one place. */
export type GuessDatum = Guess & Tally & { readonly times?: readonly Time[] };
export type AlikeDatum = Alike & Tally;

/** What the mind concluded will come, and the data that is. */
export interface Foreseen {
  readonly value: unknown;
  readonly heldBy: readonly string[];
}

/** What the mind expected of a thing that did not come: that it would not; that it would, and what it goes by still stands, so that it is waited for (§6.4); that it would, with this value where it was concluded; or nothing, and which guesses had spoken all the same. */
export type Expected =
  | { readonly of: string; readonly comes: false; readonly heldBy: readonly string[] }
  | { readonly of: string; readonly comes: "awaited"; readonly heldBy: readonly string[] }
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
  /** Of what fell silent in one cycle, all of it: what is asked of one may rest on another, and none was silent before the other. Before any of it is told (`silent`). */
  fell(those: readonly Silence[], views: Views): void;
  /** What did not come where it was expected to (§6.4): every guess that spoke of whether it would is told, but what still waits. What those reasoned from said, and whether any of them still waits; undefined where it is no longer at hand. */
  silent(silence: Silence, views: Views): { readonly said: readonly unknown[]; readonly waits: boolean } | undefined;
  /** What the mind expected of each of these, none of which has come though all that came this cycle has. */
  ofMissing(missing: ReadonlySet<string>, views: Views): readonly Expected[];
  /** Look for what would have foreseen this, and take what fits; and where these came against what was learned and nothing does, keep that as a question. */
  think(views: Views, waits: Waits, against: readonly string[]): void;
  /** How often a thing came, or was silent, in what the mind remembers of it. */
  returnsAtHand(of: string): number;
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
/** How the mind names a silence it was told of: by the place of its record. */
const SILENT = "event:";
const DID = "what it did";

/** What a return says of its entity: its value, where it names one. */
export function saidOf(payload: unknown): unknown {
  return payload !== null && typeof payload === "object" && "value" in payload ? (payload as { value: unknown }).value : payload;
}

const count = (lately: readonly boolean[]): { readonly held: number; readonly failed: number } => {
  const held = lately.filter((x) => x).length;
  return { held, failed: lately.length - held };
};
/** How the question is named, that a thing was so. */
const aboutOf = (of: string, came: unknown): string => `${of}=${JSON.stringify(came)}`;
/** One time a guess was tried: whether it held, and what it was read from and tried on, each with its place in what is at hand. */
interface Tried {
  readonly held: boolean;
  readonly said: unknown;
  readonly by: readonly { readonly i: number; readonly id: string }[];
}
const tallyOf = (trials: readonly Pick<Trial, "held">[]): Tally => {
  const { held, failed } = count(trials.map((x) => x.held));
  return { held, failed, lately: trials.map((x) => x.held).slice(-MIND_FITS_LATELY) };
};
const formOf = ({ when, then }: Guess): Guess => ({ when, then });

const isTime = (x: unknown): x is Time => Array.isArray(x) && Number.isInteger(x[0]) && typeof x[1] === "string";
/** The latest times a guess spoke, by what stands in its datum, the oldest first. */
const timesOf = (g: { readonly times?: unknown }): readonly Time[] => (Array.isArray(g.times) ? g.times.filter(isTime).sort((a, b) => a[0] - b[0]) : []);
/** And with these after them, but those that are among them: each in the place of the oldest, once there are as many as a guess is weighed by. */
function andThen(g: Guess & { readonly times?: unknown }, more: readonly { readonly came: string; readonly said: unknown }[]): readonly Time[] {
  const times = Array.isArray(g.times) ? g.times.filter(isTime) : [];
  let nth = Math.max(0, ...times.map((t) => t[0]));
  for (const { came, said } of more) {
    if (times.some((t) => t[1] === came)) continue;
    const time: Time = "value" in g.then ? [++nth, came] : [++nth, came, said];
    if (times.length < MIND_TALLY_LATELY) times.push(time);
    else times[times.reduce((least, t, i) => (t[0] < times[least]![0] ? i : least), 0)] = time;
  }
  return times;
}

/** How a guess that waits was answered before what is at hand: each time whether it held, and how many of each. */
interface Earlier {
  readonly held: readonly boolean[];
  readonly times: Answered;
}

type Seal = CycleSealActivity["activity"];

type Kind = "guess" | "alike";
const ASIDE = "-set-aside";
const QUESTION = "question";
const ANSWERED = "-answered";
interface Held {
  readonly kind: Kind;
  readonly aside: boolean;
  readonly about: string;
}

/** What was said of what is to come, by which guess or likeness, and how often that held and failed as it is weighed now. */
interface Spoke {
  readonly id: string;
  readonly value: unknown;
  readonly by: Tally & { readonly when?: readonly Condition[] };
}

export function createLearning(model: Model, tell: () => void, terrain: Terrain, bridges: Bridges = {}): Learning {
  // The working copy: which data are guesses and likenesses, and what happened lately, with its data.
  let index = new Map<string, Held>();
  /** The question there is of each thing, and whether it is open, which says only whether the model is asked again (questions.ts). */
  let questions = new Map<string, { readonly id: string; readonly open: boolean }>();
  let recent: readonly Kept[] = [];
  let last = -1;
  // Something was written that the store will hold from the next cycle on.
  let stale = true;
  // What this cycle has revised, which the store's view does not show yet; and what it has written anew.
  let revised = new Map<string, unknown>();
  let anew: string[] = [];
  let spoke: readonly Spoke[] = [];
  /** How odd each thing it might say, or do, would be, as it was before it came (slope.ts): of what it says, and of its coming. */
  let oddly: { readonly says: ((value: unknown) => Odd) | null; readonly comes: ((value: unknown) => Odd) | null } = { says: null, comes: null };
  /** And of whether it would come. */
  let spokeOfComing: readonly Spoke[] = [];
  // The last cycle of which it is at hand what the mind did.
  let known = -1;
  let taken = 0;
  const reasoning = createReasoning(model, tell);
  const priors = createPriors();

  const read = <T>(id: string, v: Views): T | undefined => (revised.has(id) ? revised.get(id) : v.memory.read(id, LEARNED)?.payload) as T | undefined;
  /** What was read is looked over once for as long as it is the same that is read. */
  const looked = new WeakMap<object, boolean>();
  const guessAt = (id: string, v: Views): GuessDatum | undefined => {
    const g = read<GuessDatum>(id, v);
    if (g === undefined || g === null || typeof g !== "object") return undefined;
    const sound = looked.get(g) ?? (guessDefect(formOf(g)) === null && Array.isArray(g.lately));
    looked.set(g, sound);
    return sound ? g : undefined;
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
    const id = `${SILENT}${scar}`;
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
        questions = new Map();
        for (const { id, datum } of v.memory.find(MIND_TAGS, LEARNED).slice().reverse()) {
          const kind = datum.open.kind ?? "";
          if (kind === QUESTION || kind === `${QUESTION}${ANSWERED}`) questions.set(datum.open.about ?? "", { id, open: kind === QUESTION });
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
  function* sealsBack(v: Views, cycles: number, purpose: string, end = v.history.before): Generator<{ readonly seq: number; readonly seal: Seal }> {
    // One read goes back a bounded stretch of the log, and the next begins where it ended.
    for (let from = end, left = cycles; from > 0 && left > 0; ) {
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

  /** What returned in a cycle, and what did not, from its seal. */
  function cameIn(seal: Seal, v: Views): Kept[] {
    const { cycle, admitted = [], silent = [] } = seal;
    const happened: Kept[] = [];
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
      if (ofAThing(s.entity_id)) happened.push({ of: comingOf(s.entity_id), value: false, cycle, id: `${SILENT}${s.scar}` });
    }
    return happened;
  }

  /**
   * What happened in the cycles from one to another, that are at hand no more, from the log; looked up once, since what was does not change. `by`: a time among them, whose record says its place if it is a silence.
   * How many records a cycle takes is not told beforehand, so it is read from a little beyond, and again from further on where that fell short.
   */
  function happenedIn(from: number, to: number, [cycle, id]: QuestionTime, v: Views): readonly Kept[] {
    const key = `${from} ${to}`;
    const was = longAgo.get(key);
    if (was !== undefined) return was;
    const { before } = v.history;
    const each = Math.ceil(before / Math.max(1, v.cycle));
    const near = id.startsWith(SILENT) ? Number(id.slice(SILENT.length)) : cycle * each;
    for (let end = Math.min(before, near + (to - from + 2) * each); ; end = Math.min(before, end + (to - from + 2) * each)) {
      const found: { readonly seq: number; readonly seal: Seal }[] = [];
      for (const x of sealsBack(v, v.cycle, LATELY, end)) {
        // The seal of the one before the first is read too: what was done after a cycle is reported with the next.
        found.unshift(x);
        if (x.seal.cycle <= from) break;
      }
      if (end < before && (found.at(-1)?.seal.cycle ?? -1) <= to) continue;
      const happened = found.flatMap(({ seq, seal }, i) => {
        if (seal.cycle < from || seal.cycle > to) return [];
        const next = found[i + 1]?.seal;
        return [...cameIn(seal, v), ...(next?.cycle === seal.cycle + 1 ? did(seal.cycle, seq, reported(next), v.effectors) : [])];
      });
      if (longAgo.size >= MIND_WEIGHED_KEPT) longAgo.clear();
      longAgo.set(key, happened);
      return happened;
    }
  }
  const longAgo = new Map<string, readonly Kept[]>();
  /** So many times it was as it is in the cycles before this one, the latest of them, from the log; no further back than as many cycles as returns are kept at hand. */
  function besideBefore(q: QuestionDatum["question"], at: readonly QuestionTime[], many: number, cycle: number, v: Views): readonly QuestionTime[] {
    const found: QuestionTime[] = [];
    if (many <= 0) return found;
    for (const { seal } of sealsBack(v, v.cycle - cycle + MIND_AT_HAND, LATELY)) {
      if (seal.cycle > cycle) continue;
      found.unshift(...besideIt(q, at, withComings(cameIn(seal, v), q.of)));
      if (found.length >= many) break;
    }
    return found.slice(-many);
  }
  /** What happened in the cycles the working copy lacks, from the store: as much of it as is kept at hand. */
  function since(v: Views, cycles: number): readonly Kept[] {
    const purpose = v.cycle - 1 > last ? LATELY : DID;
    const back: (readonly Kept[])[] = [];
    const lived: Seal[] = [];
    let much = 0;
    let after: Seal | undefined;
    for (const { seq, seal } of sealsBack(v, cycles, purpose)) {
      const { cycle } = seal;
      if (after === undefined && cycle !== v.cycle - 1) back.push(did(v.cycle - 1, undefined, v.body, v.effectors));
      const happened: Kept[] = [];
      if (cycle > last) {
        happened.push(...cameIn(seal, v));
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
    for (const seal of lived.reverse()) terrain.replay(seal);
    return back.reverse().flat();
  }

  /** A datum told whether it held, by what came last of these; and of a guess, what it had said. */
  function told(id: string, was: Tally, held: boolean, by: readonly string[], v: Views, said: unknown): void {
    const lately = [...was.lately, held].slice(-MIND_TALLY_LATELY);
    const times = "then" in was ? { times: andThen(was as GuessDatum, [{ came: by.at(-1)!, said }]) } : {};
    keep(id, { ...was, ...times, held: was.held + (held ? 1 : 0), failed: was.failed + (held ? 0 : 1), lately }, by, v);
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
    tryOn(g, shown).map(({ at, held, said, from }) => ({ held, said, by: [...from, at].map((i) => ((id) => ({ i: place.get(id)!, id }))(shown[i]!.id)) }));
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
    const times = "then" in form ? { times: andThen(form, trials.slice(-MIND_TALLY_LATELY).map((x) => ({ came: x.by.at(-1)!.id, said: x.said }))) } : {};
    v.write({ payload: { ...form, ...tally, ...times }, open: tagsOf(kind, false, about), builtFrom: from });
    anew.push(key);
    stale = true;
    return true;
  }

  const trusts = (t: Tally): boolean => count(t.lately).held > count(t.lately).failed;

  /**
   * How a guess lately held of what is remembered now, the oldest first (§6.6, "Nothing is used
   * unweighed"). It is counted anew for each use, whoever's guess it is, and no count that
   * stands in a datum is heard. Gone through once for as long as its thing did not come again.
   */
  const weighings = new Map<string, { readonly at: string; readonly lately: readonly { readonly id: string; readonly held: boolean }[] }>();
  const keys = new WeakMap<object, string>();
  /** A guess written out: once for each datum it is read from. */
  function keyOf(form: Guess, from: object = form): string {
    const key = keys.get(from) ?? JSON.stringify([form.when, form.then]);
    keys.set(from, key);
    return key;
  }
  function latelyOf(form: Guess, from?: object, earlier?: Answered): readonly { readonly id: string; readonly held: boolean }[] {
    const key = keyOf(form, from);
    const shown = remembered(form.then.of);
    const at = earlier === undefined ? placed(form.then.of, shown) : `${placed(form.then.of, shown)} ${earlier.came} ${earlier.failed}`;
    const was = weighings.get(key);
    if (was?.at === at) return was.lately;
    const lately = tryLately(form, shown, MIND_TALLY_LATELY, earlier).map((t) => ({ id: shown[t.at]!.id, held: t.held })).reverse();
    if (weighings.size >= MIND_WEIGHED_KEPT) weighings.clear();
    weighings.set(key, { at, lately });
    return lately;
  }
  const tallied = (lately: readonly boolean[]): Tally => ({ ...count(lately), lately });
  const weighed = <T extends { readonly id: string; readonly form: Guess }>({ id, form }: T): Learned => ({ ...form, id, ...tallied(latelyOf(form).map((t) => t.held)) });

  /**
   * Whether a guess held at a time it spoke that has passed out of what is at hand (Plone,
   * 2026-12-31): what it said beside what came, which is looked up in the store. That such a time was is
   * all its datum is asked. Undefined: the store holds it no longer. Seen once, since what was does not change.
   */
  const seen = new Map<string, boolean>();
  function heldAt(id: string, { then }: Guess, [, came, ...said]: Time, v: Views): boolean | undefined {
    const key = `${id} ${came}`;
    const was = seen.get(key);
    if (was !== undefined) return was;
    const value = cameAs(then.of, came, v);
    if (value === undefined) return undefined;
    const held = same("value" in then ? then.value : said[0], value.is);
    if (seen.size >= MIND_WEIGHED_KEPT) seen.clear();
    seen.set(key, held);
    return held;
  }
  function cameAs(of: string, id: string, v: Views): { readonly is: unknown } | undefined {
    const thing = isComing(of) ? thingOf(of) : of;
    if (isComing(of) && id.startsWith(SILENT)) return silentIn(Number(id.slice(SILENT.length)), thing, v) ? { is: false } : undefined;
    const datum = v.memory.read(id, LATELY);
    if (datum?.payload === undefined) return undefined;
    const payload = across(bridges, datum.open.source, datum.payload);
    if (((payload as { entity?: unknown } | null)?.entity ?? STRANGER) !== thing) return undefined;
    return { is: isComing(of) ? true : saidOf(payload) };
  }
  /** Whether the record there is of this thing not coming, as the log holds it; one of a stretch a recovery abandoned tells nothing. */
  function silentIn(at: number, thing: string, v: Views): boolean {
    if (!Number.isInteger(at) || at < 0 || at >= v.history.before) return false;
    const [found] = v.history.recent(LATELY, 1, at + 1);
    if (found === undefined || found.seq !== at || found.abandoned === true) return false;
    const { record } = found;
    if (record.kind === "activity") return record.activityKind === "expectation" && record.silence === true && record.entity === thing;
    if (record.kind !== "scar" || record.event.mismatch_kind !== "absence") return false;
    const expected = (record.event.expected as { value?: unknown; content?: unknown } | null) ?? {};
    const named = (expected.value ?? expected.content ?? expected) as { entity?: unknown; of?: unknown };
    return (named.entity ?? named.of) === thing;
  }

  /**
   * All the mind has learned, each weighed, those that lately failed among them: what they are worth here is for its
   * reasoning to say. A guess is weighed by the latest times it spoke: those in what is remembered of its thing, and
   * where they are fewer than it is weighed by, those before them, however long ago. What comes once a day
   * was silent at every other hour, and of its latest 64 comings and silences the mind had three days.
   */
  const learnedNow = (v: Views, of?: string): readonly Learned[] =>
    [...index].flatMap(([id, h]): Learned[] => ((g) => (g === undefined || (of !== undefined && g.then.of !== of) ? [] : [learnedOf(id, g, v)]))(h.kind === "guess" ? guessAt(id, v) : undefined));
  /**
   * How a guess that waits was answered before what is looked at of its thing, as the store bears it out, the oldest first; undefined: it does not wait. By it is told
   * how likely the thing is to come at all (guess.ts, `awaiting`), whenever it is asked whether it still is waited for. It ends where what is
   * looked at begins (`from`), which may be later than what is remembered now: of a silence not told yet the log and the tally must say the same.
   */
  const earlierOnce = new Map<string, { readonly by: object; readonly since: Map<string, Earlier> }>();
  function earlierOf(id: string, g: GuessDatum, from: readonly Kept[], v: Views): Earlier | undefined {
    if (!waitsOn(g.when, g.then)) return undefined;
    const shown = remembered(g.then.of);
    const since = `${shown[0]?.id} ${from[0]?.id}`;
    const was = earlierOnce.get(id);
    const known = was?.by === g ? was.since : new Map<string, Earlier>();
    if (known.has(since)) return known.get(since);
    const times = timesOf(g);
    const within = new Set(times.length === 0 ? [] : [...from, ...shown.slice(Math.max(0, shown.findIndex((h) => h.id === from[0]?.id)))].map((h) => h.id));
    const held = times.flatMap((t) => ((h) => (h === undefined ? [] : [h]))(within.has(t[1]) ? undefined : heldAt(id, formOf(g), t, v)));
    const came = held.filter((h) => h).length;
    const is = { held, times: { came, failed: held.length - came } };
    // A few stretches are looked at in a cycle, and others in the next.
    if (known.size >= 8) known.clear();
    known.set(since, is);
    earlierOnce.set(id, { by: g, since: known });
    return is;
  }
  /** The same for as long as neither the guess nor what is remembered of its thing changes. */
  const weighedOnce = new Map<string, { readonly from: object; readonly by: object; readonly learned: Learned }>();
  function learnedOf(id: string, g: GuessDatum, v: Views): Learned {
    const earlier = earlierOf(id, g, remembered(g.then.of), v);
    const by = latelyOf(g, g, earlier?.times);
    const was = weighedOnce.get(id);
    if (was?.from === g && was.by === by) return was.learned;
    const form = formOf(g);
    // The latest, as many as it is weighed by.
    const before: boolean[] = earlier === undefined ? [] : earlier.held.slice(Math.max(0, by.length + earlier.held.length - MIND_TALLY_LATELY));
    if (earlier === undefined && by.length < MIND_TALLY_LATELY) {
      const at = new Set(by.map((t) => t.id));
      // The latest first, until there are enough: what the store does not bear out takes no place.
      for (const t of [...timesOf(g)].reverse()) {
        if (before.length + by.length >= MIND_TALLY_LATELY) break;
        const held = at.has(t[1]) ? undefined : heldAt(id, form, t, v);
        if (held !== undefined) before.unshift(held);
      }
    }
    const learned = { ...form, id, ...tallied([...before, ...by.map((t) => t.held)]) };
    weighedOnce.set(id, { from: g, by, learned });
    return learned;
  }
  function earlierById(id: string, from: readonly Kept[], v: Views): Answered | undefined {
    const g = index.get(id)?.kind === "guess" ? guessAt(id, v) : undefined;
    return g === undefined ? undefined : earlierOf(id, g, from, v)?.times;
  }
  /** What it takes to stand for this, or for a value in what speaks of it, weighed the same: by each guess it carries over. */
  function likenessesNow(of: string, learned: readonly Learned[], v: Views): readonly Likeness[] {
    const place = new Map(recent.map((h, i) => [h.id, i]));
    return [...index].flatMap(([id, h]): Likeness[] => {
      const a = h.kind === "alike" ? alikeAt(id, v) : undefined;
      if (a === undefined || (a.things === "entities" ? !a.alike.includes(of) : !learned.some((g) => g.then.of === of))) return [];
      const { things, alike } = a;
      const lately = learned
        .flatMap((l) => ((g) => alike.flatMap((p) => alike.filter((q) => !same(p, q)).map((q) => inPlace(g, things, p, q))).filter((m) => !same(m, g)))(formOf(l)))
        .flatMap((m) => latelyOf(m)).sort((x, y) => (place.get(x.id) ?? -1) - (place.get(y.id) ?? -1)).map((t) => t.held).slice(-MIND_TALLY_LATELY);
      return [{ id, things, alike, ...tallied(lately) }];
    });
  }

  /** What the guesses say of this, from what happened before it: each to be told; and what those say that lately held more often than they failed, by which alone it is told whether to look for another. */
  function spoken(of: string, before: readonly Kept[], all: readonly Learned[] | (() => readonly Learned[]), v: Views, its: readonly Learned[] = typeof all === "function" ? all() : all): { readonly each: readonly Spoke[]; readonly handed: readonly Spoke[]; readonly heard: readonly Spoke[]; readonly said: readonly unknown[] } {
    const own = its.flatMap((g): (Spoke & { readonly holds: boolean })[] => {
      const said = g.then.of === of ? apply(formOf(g), before, before.length, earlierById(g.id, before, v)) : null;
      return said === null ? [] : [{ id: g.id, value: said.value, by: g, holds: trusts(g) }];
    });
    const handed = own.filter((s) => s.holds);
    // Where none of its own that lately held speaks, what is said by a likeness: of each guess it carries over, as when it was taken.
    const known = handed.length > 0 ? [] : typeof all === "function" ? all() : all;
    const learned = known.filter(trusts);
    const like = handed.length > 0 ? [] : likenessesNow(of, known, v).filter(trusts).flatMap((a) => saidByLikeness(of, before, learned, a).map(({ value }): Spoke => ({ id: a.id, value, by: a })));
    const heard = [...handed, ...like];
    return { each: [...own, ...like], handed, heard, said: heard.map((s) => s.value) };
  }
  /**
   * By how many doublings a thing's saying this is unlikely, and how many it is usually worth (slope.ts): by the
   * guess that, weighed now, held at the highest rate of those that speak of it, but for one that another, with all its conditions and more, is an exception to; and where none does, by how
   * often it said each thing in what is remembered. It goes by what was learned, whatever the model concludes.
   */
  function oddOf(of: string, heard: readonly Spoke[], shown: readonly Kept[]): (value: unknown) => Odd {
    const bits = (p: number): number => -Math.log2(p);
    if (heard.length > 0) {
      const rate = ({ by }: Spoke): number => (by.held + 1) / (by.held + by.failed + 2);
      const exception = (a: Spoke, b: Spoke): boolean => !same(a.value, b.value) && a.by.when !== undefined && b.by.when !== undefined && b.by.when.length > a.by.when.length && a.by.when.every((c) => b.by.when!.some((d) => same(c, d)));
      const best = heard.filter((a) => !heard.some((b) => exception(a, b))).reduce((a, b) => (rate(b) > rate(a) ? b : a));
      const p = rate(best);
      const usual = p * bits(p) + (1 - p) * bits(1 - p);
      return (value) => ((as): Odd => ({ bits: bits(as ? p : 1 - p), usual, told: as ? "foreseen" : "against" }))(same(value, best.value));
    }
    const times = new Map<string, number>();
    let n = 0;
    for (const h of shown) if (h.of === of) void (n++, ((k) => times.set(k, (times.get(k) ?? 0) + 1))(JSON.stringify(h.value)));
    // How often it says something new, and how often each thing it said before: what always says something new does nothing odd by it.
    const q = times.size / (n + 1);
    const p = (t: number): number => (t === 0 ? q : ((1 - q) * t) / n);
    const usual = [0, ...times.values()].reduce((sum, t) => sum + p(t) * bits(p(t)), 0);
    return (value) => (n === 0 ? { bits: 0, usual: 0, told: "nothing" } : { bits: bits(p(times.get(JSON.stringify(value)) ?? 0)), usual, told: "nothing" });
  }
  const tellAll = (spoke: readonly Spoke[], value: unknown, by: string, v: Views): void => {
    for (const s of spoke) told(s.id, read<Tally>(s.id, v)!, same(s.value, value), [by], v, s.value);
  };

  /** Where the times end that are remembered of a thing: the same for as long as it has not come again, and none of them is forgotten. */
  function placed(of: string, shown: readonly Kept[]): string {
    if (gone.at.has(of)) return gone.at.get(of)!;
    // And how many stand before the last of them: that it has been silent puts its comings among them all at once.
    let end = shown.length - 1;
    while (end >= 0 && shown[end]!.of !== of) end--;
    const at = JSON.stringify([shown[0]?.id, end, shown[end]?.id]);
    gone.at.set(of, at);
    return at;
  }
  /** What is remembered of a thing (coming.ts), gone through once for as long as nothing more has happened. */
  let gone: { readonly through: readonly Kept[]; readonly by: Map<string, readonly Kept[]>; readonly at: Map<string, string> } = { through: [], by: new Map(), at: new Map() };
  function remembered(of: string): readonly Kept[] {
    if (gone.through !== recent) gone = { through: recent, by: new Map(), at: new Map() };
    const shown = gone.by.get(of) ?? rememberedOf(recent, of);
    gone.by.set(of, shown);
    return shown;
  }

  /** Whether it has been silent in what is at hand. */
  const beenSilent = (thing: string): boolean => recent.some((h) => h.of === comingOf(thing));
  /** What is told at a first silence: of a guess that never failed, how often it held in what is at hand, and then the silence. */
  function toldAll(id: string, past: readonly Kept[], held: boolean, by: string, v: Views, said: unknown): void {
    const was = read<Tally>(id, v)!;
    const g = was.failed > 0 ? undefined : guessAt(id, v);
    const trials = g === undefined ? [] : tryOn(formOf(g), past);
    if (trials.length <= was.held) return told(id, was, held, [by], v, said);
    const times = andThen(g!, trials.slice(-MIND_TALLY_LATELY).map((x) => ({ came: past[x.at]!.id, said: x.said })));
    const then = { ...was, times, held: trials.length, lately: trials.map((x) => x.held).slice(-MIND_TALLY_LATELY) };
    told(id, then, held, [...new Set([...trials.map((x) => past[x.at]!.id), by])], v, said);
  }

  /** What the mind reasons from: all it learned, and the priors that bear on this, each weighed. Of whether a thing comes, only beside what is told of it. */
  function asked(of: string, happened: readonly Kept[], own: readonly Learned[], v: Views): Pick<Question, "learned" | "likenesses"> {
    const told = new Set(happened.map((h) => h.of));
    const learned = [...own, ...priors.bearing(of, happened, own, v.memory).map(weighed)];
    // And of what waits, how it was answered before what is shown: or the model would give it up, or wait for it, where the mind does not.
    const withBefore = (g: Learned): Learned => ((before) => (before === undefined ? g : { ...g, before }))(earlierById(g.id, happened, v));
    return { learned: learned.filter((g) => !isComing(g.then.of) || told.has(g.then.of)).map(withBefore), likenesses: likenessesNow(of, own, v) };
  }
  const reasonTo = (of: string, happened: readonly Kept[], own: readonly Learned[], v: Views): Conclusion | null => reasoning.conclude({ of, happened, ...asked(of, happened, own, v) });
  /** Whether a thing comes now, reasoned by the model where something learned or given speaks of it; null: it is not concluded. */
  function whetherComes(coming: string, happened: readonly Kept[], own: readonly Learned[], v: Views): Conclusion | null {
    const from = asked(coming, happened, own, v);
    return from.learned.some((g) => g.then.of === coming) || from.likenesses.some((a) => a.alike.includes(coming)) ? reasoning.conclude({ of: coming, happened, ...from }) : null;
  }

  /** Whether what a guess said as the cycle opened still stands, by what had happened when it closed, or by now. */
  function waitsStill(id: string, opened: readonly Kept[], now: readonly Kept[], v: Views): boolean {
    const g = index.get(id)?.kind === "guess" ? guessAt(id, v) : undefined;
    const earlier = earlierById(id, opened, v);
    const said = g === undefined ? null : apply(formOf(g), opened, opened.length, earlier);
    return said !== null && stillWaits(formOf(g!), said, now, now.length, earlier);
  }

  /** What is expected of a thing that has not come: that it comes, or that it does not, where that is concluded, and else nothing. */
  function expectedOf(thing: string, shown: readonly Kept[], own: readonly Learned[], v: Views, closed: readonly Kept[]): Expected {
    const coming = comingOf(thing);
    const been = shown.some((h) => h.of === coming);
    // Looked at as it will be once its silence is told (`silent`): what is remembered then begins one time later, and the log and the tally must say the same.
    const then = rememberedOf(closed, coming);
    const past = asOpened(then, v.cycle);
    const comes = whetherComes(coming, past, own, v);
    if (comes === null) return { of: thing, comes: null, unconcluded: spoken(coming, past, own, v).handed.map((s) => s.id) };
    if (comes.value === false) return { of: thing, comes: false, heldBy: comes.from };
    // It has not come yet: that is no failure while something that says it comes still stands. What stands no more has failed, and is told so (`silent`); the thing is still looked for, by the rest.
    const its = own.filter((g) => comes.from.includes(g.id) && g.then.of === coming && "value" in g.then && g.then.value === true);
    const waits = new Set(its.filter((g) => waitsStill(g.id, past, then, v)).map((g) => g.id));
    if (waits.size > 0) return { of: thing, comes: "awaited", heldBy: comes.from.filter((id) => waits.has(id) || !its.some((g) => g.id === id)) };
    const before: readonly Kept[] = been ? [...shown, { of: coming, value: true, cycle: v.cycle, id: "" }] : shown;
    const says = reasonTo(thing, before, own, v);
    return { of: thing, comes: true, heldBy: [...new Set([...comes.from, ...(says?.from ?? [])])], ...(says !== null ? { says: { value: says.value } } : {}) };
  }

  /** Keep what came against what was learned as a question, where nothing was found that would have foreseen it; and think on those there are of this thing (questions.ts). */
  function wonder(v: Views, { of, id }: Waits, against: readonly string[], found: boolean): void {
    const shown = remembered(of);
    const at = new Map<string, { readonly came: unknown; readonly times: QuestionTime[] }>();
    for (const h of shown) if (h.of === of && against.includes(h.id)) ((k) => void (at.get(k)?.times.push([h.cycle, h.id]) ?? at.set(k, { came: h.value, times: [[h.cycle, h.id]] })))(aboutOf(of, h.value));
    for (const [about, { came, times }] of at) if (questions.has(about) || !found) ask(about, of, came, times, id, v);
    for (const [about, q] of questions) if (q.open && !at.has(about) && about.startsWith(`${of}=`)) ask(about, of, undefined, [], id, v);
  }
  function ask(about: string, of: string, came: unknown, more: readonly QuestionTime[], by: string, v: Views): void {
    const known = questions.get(about);
    const stored = known === undefined ? undefined : read<QuestionDatum>(known.id, v);
    if (known !== undefined && !isQuestion(stored)) return; // Written in this very cycle, or no question any more.
    const was = stored ?? { question: { of, came }, at: [], beside: [] };
    const lived = withComings(recent, of);
    const at = latest([...was.at, ...more]);
    const usual = besideIt(was.question, at, lived);
    // Asked for the first time, it looks back beyond what is at hand for the times it was as it is: among many things, what is at hand is few days.
    const earlier = stored === undefined ? besideBefore(was.question, at, MIND_TALLY_LATELY - usual.length, lived[0]?.cycle ?? v.cycle, v) : [];
    const now: QuestionDatum = { question: was.question, at, beside: latest([...was.beside, ...earlier, ...usual]) };
    const simulated = reasoning.accounts({ of, came: now.question.came, moments: momentsOf(now, lived, v.cycle, (from, to, by) => happenedIn(from, to, by, v)), learned: learnedNow(v) });
    const payload: QuestionDatum = { ...now, ...(simulated !== undefined ? { simulated } : {}) };
    if (known !== undefined && same(payload, stored)) return;
    const open = !isClear(simulated);
    const tags = { ...MIND_TAGS, kind: open ? QUESTION : `${QUESTION}${ANSWERED}`, about };
    if (known === undefined) {
      v.write({ payload, open: tags, builtFrom: now.at.map(([, x]) => x) });
      stale = true;
    } else {
      v.write({ datumId: known.id, payload, builtFrom: [...new Set([...now.at.map(([, x]) => x), by])], ...(open !== known.open ? { open: tags } : {}) });
      revised.set(known.id, payload);
      questions.set(about, { id: known.id, open });
    }
  }

  return {
    expect(entityId, v, reason, owed) {
      wake(v);
      const own = learnedNow(v);
      const shown = remembered(entityId);
      const coming = comingOf(entityId);
      const been = shown.some((h) => h.of === coming);
      const past = asOpened(remembered(coming), v.cycle);
      const whether = owed && ofAThing(entityId) && past.some((h) => h.of === coming) ? spoken(coming, past, own, v) : null;
      spokeOfComing = whether?.each ?? [];
      const comesOddly = whether === null ? null : oddOf(coming, whether.heard, past);
      const comes = reason && whether !== null ? whetherComes(coming, past, own, v) : null;
      const silence = comes?.value === false ? comes.from : null;
      // It has come; what is asked is what it says.
      const before = !been ? shown : [...shown, { of: coming, value: true, cycle: v.cycle, id: "" }];
      const { each, handed, heard, said } = spoken(entityId, before, own, v);
      spoke = each;
      oddly = { says: oddOf(entityId, heard, shown), comes: comesOddly };
      const c = reason && silence === null ? reasonTo(entityId, before, own, v) : null;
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
      if (oddly.says !== null) terrain.met({ of: entityId, id }, oddly.says(value));
      if (oddly.comes !== null) {
        // Where there is a question of why it did not come, each coming is something not looked at yet: whatever the model answered, or what is learned would hang on it (§6.6).
        const odd = oddly.comes(true);
        terrain.met({ of: comingOf(entityId), id }, odd.told === "foreseen" && questions.has(aboutOf(comingOf(entityId), false)) ? { ...odd, told: "nothing" } : odd);
      }
      oddly = { says: null, comes: null };
      return id;
    },
    fell(those, v) {
      wake(v);
      those.forEach(silence);
    },
    silent(s, v) {
      wake(v);
      silence(s);
      const shown = remembered(comingOf(s.entity_id));
      const at = shown.findIndex((h) => h.id === `${SILENT}${s.scar}`);
      if (at < 0) return undefined;
      const past = shown.slice(0, askedAt(shown, at));
      const closed = asOpened(shown, s.cycle + 1);
      const coming = comingOf(s.entity_id);
      const { each, handed, heard, said } = spoken(coming, past, () => learnedNow(v), v, learnedNow(v, coming));
      const waits = new Set(each.filter((x) => waitsStill(x.id, past, closed, v)).map((x) => x.id));
      for (const x of each) if (!waits.has(x.id)) toldAll(x.id, past, same(x.value, false), `${SILENT}${s.scar}`, v, x.value);
      const still = handed.some((x) => waits.has(x.id));
      // What is still waited for has not failed to come.
      if (!still) terrain.met({ of: coming, id: `${SILENT}${s.scar}` }, oddOf(coming, heard, past)(false));
      return { said, waits: still };
    },
    ofMissing(missing, v) {
      wake(v);
      const own = learnedNow(v);
      // That these have not come is not told yet, but is known: what rests on their having come last time stands no more. Of what the loop no longer attends to, nothing is told.
      const told = new Set(recent.flatMap((h) => (h.cycle >= v.cycle - 1 ? [isComing(h.of) ? thingOf(h.of) : h.of] : [])));
      const silences = [...missing].filter((x) => ofAThing(x) && told.has(x)).sort().map((x): Kept => ({ of: comingOf(x), value: false, cycle: v.cycle, id: "" }));
      const closed = [...recent, ...silences];
      return [...missing].filter(ofAThing).map((thing) => expectedOf(thing, remembered(thing), own, v, closed));
    },
    atHand: (w) => placeIn(remembered(w.of), w) >= 0,
    cameBefore(w) {
      const shown = remembered(w.of);
      return shown.slice(0, Math.max(0, placeIn(shown, w))).some((h) => h.of === w.of);
    },
    returnsAtHand: (of) => remembered(of).filter((h) => h.of === of).length,
    think(v, waits, against) {
      const had = taken;
      // As things stood when it came; what is found is then tried on all that came since, too.
      const shown = remembered(waits.of);
      const place = new Map(recent.map((h, i) => [h.id, i]));
      const then = shown.slice(0, placeIn(shown, waits) + 1);
      let room = MIND_TAKEN_PER_THOUGHT;
      for (const g of find(then).slice(0, MIND_TAKEN_PER_THOUGHT)) {
        if (take("guess", g.then.of, g, triedOn(g, shown, place), (id) => ((h) => h && formOf(h))(guessAt(id, v)), v)) taken += 1;
      }
      // What stands for what is looked for among those that hold, as they are weighed now.
      const guesses = learnedNow(v).filter(trusts).map(formOf);
      for (const a of findAlike(guesses)) {
        if (room === 0) break;
        // A likeness fits where a guess held with the one put in the other's place.
        const moved = guesses.flatMap((g) => a.alike.flatMap((p) => a.alike.filter((q) => !same(p, q)).map((q) => inPlace(g, a.things, p, q))).filter((m) => !same(m, g)));
        const before = anew.length;
        if (take("alike", a.things, a, moved.flatMap((m) => triedOn(m, m.then.of === waits.of ? shown : remembered(m.then.of), place)), (id) => ((h) => h && { things: h.things, alike: h.alike })(alikeAt(id, v)), v)) {
          taken += 1;
          room -= anew.length - before;
        }
      }
      wonder(v, waits, against, taken > had);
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
