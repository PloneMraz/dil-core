/**
 * For tests: a small model, a few fixed rules, that answers the three things a
 * mind asks (model.ts). It is no model that thinks, and no deployment uses it:
 * the place of one stays empty. It names no thing and no value of its own.
 */

import { inPlace, same, type Back, type Guess, type Happening } from "./guess.js";
import type { Model } from "./model.js";

const lastOf = (list: readonly Happening[], of: string): Happening | undefined => list.filter((h) => h.of === of).at(-1);

export const fixtureModel = (more: Partial<Model> = {}): Model => ({
  name: "a few fixed rules, for tests",
  repeats(happened) {
    const came = happened.at(-1);
    if (came === undefined) return [];
    const before = happened.slice(0, -1);
    const { of, value } = came;
    const back: Back = { of, back: 1 };
    const out: Guess[] = [];
    const was = lastOf(before, of);
    if (was !== undefined) {
      out.push({ when: [], then: { of, as: back } });
      if (typeof was.value === "number" && typeof value === "number" && value !== was.value) out.push({ when: [], then: { of, as: back, plus: value - was.value } });
    }
    for (const other of new Set(before.map((h) => h.of))) {
      out.push({ when: [{ of: other, back: 1, is: "same", to: { value: lastOf(before, other)!.value } }], then: { of, value } });
    }
    return out;
  },
  differs(guess, held, failed) {
    // What was last there each time it failed and never when it held: without it, the guess; with it, what came.
    const out: Guess[] = [];
    for (const of of new Set(failed.flatMap((f) => f.before.map((h) => h.of)))) {
      const there = lastOf(failed.at(-1)!.before, of);
      if (there === undefined || held.some((x) => same(lastOf(x.before, of)?.value, there.value))) continue;
      out.push({ when: [...guess.when, { of, back: 1, is: "different", to: { value: there.value } }], then: guess.then });
      out.push({ when: [{ of, back: 1, is: "same", to: { value: there.value } }], then: { of: guess.then.of, value: failed.at(-1)!.came.value } });
    }
    return out;
  },
  alike(happened, guesses) {
    const things = [...new Set(happened.map((h) => h.of))];
    return things.flatMap((a, i) =>
      things.slice(i + 1).filter((b) => guesses.some((g) => g.then.of === a && g.when.length > 0 && guesses.some((h) => same(inPlace(g, "entities", a, b), h)))).map((b) => ({ things: "entities" as const, alike: [a, b] })),
    );
  },
  ...more,
});
