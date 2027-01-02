/**
 * For tests: a small model, a few fixed rules, that reasons in the ways the standing
 * one does not (model.ts): through more steps than one, back to what must have been,
 * and by all a guess was ever told, not lately only. No deployment uses it. It names no
 * thing and no value of its own.
 */

import { apply, same, type Happening } from "./guess.js";
import type { Conclusion, Learned, Model, Question } from "./model.js";
import { standingModel } from "./models/standing.js";

/** How many steps on it goes, at most. */
const STEPS = 8;
const plain = ({ when, then }: Learned) => ({ when, then });
const rate = (g: Learned): number => (g.held + 1) / (g.held + g.failed + 2);

/** What a guess of the thing says by itself: of several, the one that held most often of all the times it was told. */
function says({ of, happened, learned }: Question): Conclusion | null {
  const all = learned.filter((g) => g.then.of === of).flatMap((g) => ((said) => (said === null ? [] : [{ g, value: said.value }]))(apply(plain(g), happened, happened.length, g.before)));
  const best = all.sort((a, b) => rate(b.g) - rate(a.g))[0];
  return best === undefined ? null : { value: best.value, from: all.filter((x) => same(x.value, best.value)).map((x) => x.g.id) };
}

/** What was learned, applied to what it says itself: each other thing goes on as it is guessed to, until one speaks of what is asked. */
function follows({ of, happened, learned }: Question): Conclusion | null {
  let world: readonly Happening[] = happened;
  const from: string[] = [];
  for (let step = 0; step < STEPS; step++) {
    const next = learned.filter((g) => g.then.of !== of).map((g) => ({ g, said: apply(plain(g), world, world.length, g.before) })).filter((x) => x.said !== null).sort((a, b) => rate(b.g) - rate(a.g))[0];
    if (next === undefined) return null;
    world = [...world, { of: next.g.then.of, value: next.said!.value, cycle: world.at(-1)!.cycle }];
    from.push(next.g.id);
    for (const g of learned.filter((x) => x.then.of === of)) {
      const said = apply(plain(g), world, world.length, g.before);
      if (said !== null) return { value: said.value, from: [...from, g.id] };
    }
  }
  return null;
}

/** What would account for the last thing that came: the one condition of a guess that says it, where that is of what is asked. */
function ledTo({ of, happened, learned }: Question): Conclusion | null {
  const came = happened.at(-1)!;
  for (const g of learned) {
    const [c, ...more] = g.when;
    if (c === undefined || more.length > 0 || g.then.of !== came.of || !("value" in g.then) || !same(g.then.value, came.value)) continue;
    if (c.of === of && c.back === 1 && c.is === "same" && "value" in c.to) return { value: c.to.value, from: [g.id] };
  }
  return null;
}

export const fixtureModel = (more: Partial<Model> = {}): Model => ({
  name: "a few fixed rules, for tests",
  concludes: (q) => says(q) ?? standingModel.concludes(q) ?? follows(q) ?? ledTo(q),
  ...more,
});
