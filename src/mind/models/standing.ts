/**
 * The standing model: what the mind reasons by until its guardian sets up
 * another (protocol v0.4.1 §6.6, §9; Plone, 2026-12-23).
 *
 * WHY THERE IS ONE. The mind reasons by its model and by nothing else. With none an
 * agent would learn and expect nothing by it, and nothing could fail what it
 * learned. So dil-core carries the least that can be reasoned by: a rule written by hand,
 * short enough to be read whole, with no weights and nothing learned beforehand.
 *
 * WHAT IT DOES (`STANDING_MODEL_LAW`). It takes the guesses that speak of the thing
 * by themselves, and of these goes by the one that lately held most often. Where
 * none speaks, it puts one thing in the place of another that was found like it. It
 * takes one step and no more: what follows from several guesses together, and what
 * must have been, it does not draw.
 *
 * It is not the first model of §9. It is part of the implementation, as the loop
 * is; the log says that no model was set up, and the place is still to be filled.
 */

import { apply, same, saidByLikeness } from "../guess.js";
import type { Conclusion, Model, Question } from "../model.js";

/** What a guess says of the thing asked about, how often what it goes by held lately, and what that is. */
interface Said {
  readonly value: unknown;
  readonly lately: readonly boolean[];
  readonly from: readonly string[];
}

const held = (s: Said): number => s.lately.filter((x) => x).length;
const rate = (s: Said): number => (held(s) + 1) / (s.lately.length + 2);

function concludes({ of, happened, learned, likenesses }: Question): Conclusion | null {
  const own = learned.flatMap((g): Said[] => {
    const said = g.then.of === of ? apply(g, happened, happened.length, g.before) : null;
    return said === null ? [] : [{ value: said.value, lately: g.lately, from: [g.id] }];
  });
  const all = own.length > 0 ? own : likenesses.flatMap((a) => saidByLikeness(of, happened, learned, a).map(({ value, by }): Said => ({ value, lately: a.lately, from: [by.id, a.id] })));
  if (all.length === 0) return null;
  const best = all.reduce((b, s) => (rate(s) > rate(b) || (rate(s) === rate(b) && held(s) > held(b)) ? s : b));
  // All that say so are what the expectation is.
  return { value: best.value, from: [...new Set(all.filter((s) => same(s.value, best.value)).flatMap((s) => s.from))] };
}

export const standingModel: Model = {
  name: "the standing model, which goes by the guess that lately held most often",
  concludes,
};
