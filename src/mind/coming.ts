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
import { MIND_SHOWN } from "./decisions.js";
import { isOwnAct, type Happening } from "./guess.js";

const COMING = "coming:";
export const comingOf = (thing: string): string => `${COMING}${thing}`;
export const isComing = (of: string): boolean => of.startsWith(COMING);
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
 * silent: that they came, each time they did. Where as many silences are kept as may be,
 * those before are gone, and it is told only from there on. Of a thing never silent it is
 * told only where that is what is `asked`: always the same, it would say nothing of anything
 * else, and stand in the way of what does.
 */
export function withComings(kept: readonly Kept[], asked?: string): readonly Kept[] {
  const silences = kept.filter((h) => isComing(h.of));
  const silent = new Set(silences.map((h) => h.of));
  if (asked !== undefined && isComing(asked)) silent.add(asked);
  if (silent.size === 0) return kept;
  const from = silences.length >= MIND_SHOWN ? kept.indexOf(silences[0]!) : 0;
  return kept.flatMap((h, i): Kept[] => (i >= from && silent.has(comingOf(h.of)) ? [{ ...h, of: comingOf(h.of), value: true }, h] : [h]));
}
