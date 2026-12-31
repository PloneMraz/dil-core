/**
 * Whether a thing comes, beside what it says when it does (protocol v0.4.1 §6.6;
 * Plone, 2026-12-23: what the agent tried many times without an answer is experience
 * like any other, and was kept in the log and never reached what it learns).
 *
 * A SILENCE HAPPENED TOO. Where something was expected of a thing and it did not come,
 * that stands among what happened, in its place: as `coming:<the thing>`, with false.
 * What there came of a thing that has been silent stands there with true, before
 * what it said. So the mind learns by the same guesses what a silence follows, a thing's
 * going for good among them: that the lamp comes no more after this act.
 *
 * THAT A THING COMES IS LEARNED FROM ITS COMING (Plone, same day), and not from its first silence: twice is
 * enough, as for anything that repeats. A die there in every one of 60 cycles fell silent with no
 * mismatch in 13 runs of 20, since what it would say could not be told, and nothing was known
 * of its coming. What was learned of it is told at the first silence of every return at
 * hand, all at once: told at each, as nothing goes against it, it filled the log by as much as four fifths again.
 *
 * WHY APART FROM WHAT THE THING SAYS. Put in the place of a value, a silence stood
 * between one return and the next, and what the thing says could not be told any more:
 * of one whose words go round, coming in half the cycles, 79 of 320 were
 * foreseen, and all 320 with the two apart (measured 2026-12-23).
 *
 * WHAT IS LEARNED OF IT IS EXPECTED BY (§6.4; Plone, same day). A lamp the mind knew to be out for
 * good was demanded back every cycle, and scarred it: 169 times in 169 cycles. The mind
 * now concludes whether a thing comes, like anything else by its model, and where it
 * concludes that it does not, silence is what is expected: a few scars, until that was
 * learned, and none after. What it is told of a silence, and learns, is the same either way.
 */

import { isBody, isOfAct } from "../loop/acts.js";
import { MIND_AT_HAND, MIND_SHOWN } from "./decisions.js";
import { isOwnAct, type Happening } from "./guess.js";

const COMING = "coming:";
export const comingOf = (thing: string): string => `${COMING}${thing}`;
export const isComing = (of: string): boolean => of.startsWith(COMING);
/** The thing whose coming this is. */
export const thingOf = (coming: string): string => coming.slice(COMING.length);
/** Names the mind keeps for what no return tells: nothing that returns under one is learned from. */
export const isTheMinds = (of: string): boolean => isOwnAct(of) || isComing(of);
/** Whether a silence is of a thing: not of a way an act went out by, nor of the body, whose missing word is told among the acts (`actNotKnown`). */
export const ofAThing = (entity: string): boolean => !entity.startsWith("way:") && !isBody(entity) && !isOfAct(entity) && !isTheMinds(entity);

/** Something that happened, and the datum or record it is. */
export type Kept = Happening & { readonly id: string };
/** Where it stands among what is at hand; -1: no longer there. That a thing came, and what it said, are one datum. */
export const placeIn = (kept: readonly Kept[], { of, id }: { readonly of: string; readonly id: string }): number =>
  kept.findIndex((h) => h.id === id && isComing(h.of) === isComing(of));

/**
 * What the mind keeps at hand, with what is told by it of the things that have been
 * silent: that they came, each time they did. Of a thing never silent it is
 * told only where that is what is `asked`: always the same, it would say nothing of anything
 * else, and stand in the way of what does.
 */
export function withComings(kept: readonly Kept[], asked?: string): readonly Kept[] {
  const silent = new Set<string>();
  for (const { of } of kept) if (isComing(of)) silent.add(of);
  if (asked !== undefined && isComing(asked)) silent.add(asked);
  if (silent.size === 0) return kept;
  const out: Kept[] = [];
  for (const h of kept) {
    const coming = comingOf(h.of);
    if (silent.has(coming)) out.push({ of: coming, value: true, cycle: h.cycle, id: h.id });
    out.push(h);
  }
  return out;
}

/** Of what happened, what the mind keeps at hand: the latest of it, unbroken, whatever it is of. */
export const atHandOf = (happened: readonly Kept[]): readonly Kept[] => (happened.length > MIND_AT_HAND ? happened.slice(-MIND_AT_HAND) : happened);

/**
 * What is remembered of what is at hand to think of one thing (Plone, 2026-12-23: what
 * bears on the matter, and not what came last): the latest times it came, `MIND_SHOWN`
 * of them, and all that stood around each, from when it had come the time before. So
 * how far back the mind looks hangs on the thing thought of, and on nothing else that
 * happens to return: with seven things that never change beside a lamp, the mind had
 * eight cycles at hand and knew no better than chance what its button does.
 * Of `coming:<a thing>`, the times are those it came and those it was silent.
 */
export function rememberedOf(kept: readonly Kept[], of: string): readonly Kept[] {
  const thing = isComing(of) ? thingOf(of) : of;
  let left = MIND_SHOWN;
  let i = kept.length - 1;
  for (; i >= 0; i--) if ((kept[i]!.of === of || kept[i]!.of === thing) && left-- === 0) break;
  return withComings(i < 0 ? kept : kept.slice(i + 1), of);
}
