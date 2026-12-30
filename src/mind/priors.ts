/**
 * Knowledge at hand: what the store held before the loop ran (`prior`, protocol v0.4.1
 * §9), where it is in the form thought works on (Plone, 2026-12-28).
 *
 * IT IS NOT MET, AND NOT TRIED. A prior is no guess of the mind's: the mind found it in
 * nothing. It is what the agent was told, and it is used like any datum of `[data]`: looked
 * for by its tags, weighed for the matter at hand, reasoned from. Once an expectation rests on
 * it it is `running`, and where that fails it bears the scar; the loop does both.
 *
 * IT SAYS NOTHING OF ITSELF. Only its `when` and its `then` are read. A count written beside
 * them is no one's but the writer's, and is not heard (learning.ts weighs it by what is remembered).
 *
 * IT TEACHES NOTHING. Nothing here reaches what the mind learns from: two agents that lived the
 * same learn the same, whatever either was told.
 */

import type { StoreView } from "../loop/layers/t5.js";
import { guessDefect, same, type Guess, type Happening } from "./guess.js";

/** The open tag by which a prior in this form is found; `about` says of what it speaks. */
export const PRIOR_FORM = { form: "when-then" } as const;
const AT_HAND = "knowledge at hand";

export interface Prior {
  readonly id: string;
  readonly form: Guess;
}

/** What a guess names beside what it says will come: what it is read from. */
export const readFrom = ({ when, then }: Guess): readonly string[] => [
  ...when.flatMap((c) => ("of" in c.to ? [c.of, c.to.of] : [c.of])),
  ...("as" in then ? [then.as.of] : []),
];

export interface Priors {
  /** Those that bear on a thing: that speak of it, or of what it hangs on by these or by what was learned; and, of those read from it, what says a thing that came since it was last seen, since that tells what it must have been. */
  bearing(of: string, happened: readonly Happening[], learned: readonly Guess[], memory: StoreView): readonly Prior[];
}

export function createPriors(): Priors {
  // Which there are, by what each speaks of and by what it is read from: gone through once, since none enters once the loop runs.
  let speaking: Map<string, string[]> | undefined;
  const reading = new Map<string, string[]>();
  /** What each says will come, where it says a value: by this it is chosen what is read, and nothing is concluded from it. */
  const saying = new Map<string, Guess["then"]>();
  const put = (at: Map<string, string[]>, name: string, id: string): void => void at.set(name, [...(at.get(name) ?? []), id]);

  const formAt = (id: string, memory: StoreView): Guess | undefined => {
    const g = formOf(memory.read(id, AT_HAND)?.payload);
    return guessDefect(g) === null ? g : undefined;
  };

  return {
    bearing(of, happened, learned, memory) {
      if (speaking === undefined) {
        speaking = new Map();
        for (const { id, datum } of memory.find(PRIOR_FORM, AT_HAND).slice().reverse()) {
          const g = formOf(datum.payload);
          if (guessDefect(g) !== null) continue;
          put(speaking, g.then.of, id);
          saying.set(id, g.then);
          for (const name of new Set(readFrom(g))) put(reading, name, id);
        }
      }
      if (speaking.size === 0) return [];
      const found = new Map<string, Guess>();
      const take = (id: string): Guess | undefined => {
        const g = found.get(id) ?? formAt(id, memory);
        if (g !== undefined) found.set(id, g);
        return g;
      };
      const bearing = new Set([of]);
      for (const x of bearing) {
        for (const g of learned) if (g.then.of === x) for (const name of readFrom(g)) bearing.add(name);
        for (const id of speaking.get(x) ?? []) for (const name of ((g) => (g === undefined ? [] : readFrom(g)))(take(id))) bearing.add(name);
      }
      let last = happened.length - 1;
      while (last >= 0 && happened[last]!.of !== of) last--;
      const since = happened.slice(last + 1);
      for (const id of reading.get(of) ?? []) {
        const then = saying.get(id)!;
        if (since.some((h) => h.of === then.of && (!("value" in then) || same(h.value, then.value)))) take(id);
      }
      return [...found].map(([id, form]) => ({ id, form }));
    },
  };
}

/** Of what a datum holds, what is read: `when` and `then`, and nothing beside them. */
function formOf(payload: unknown): Guess {
  const { when, then } = (payload !== null && typeof payload === "object" ? payload : {}) as Guess;
  return { when, then };
}
