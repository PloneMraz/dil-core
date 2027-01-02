/**
 * Where thought goes: to the steepest place there is (Plone, 2026-12-31; `SLOPE_LAW`).
 * Aviplestos §2.4: what thinks leans to the gap of the highest gradient at hand, and in what
 * works on what it is told that terrain is the one of what it did not foresee.
 *
 * HOW STEEP A THING IS: how much of what came of it is neither accounted for nor looked at yet. Two
 * things make it so.
 *   - What is ODD: by how many doublings what came was unlikely, by what was learned of the thing, less what such a
 *     thing is usually worth. A die is unlikely each time, and no more than usual. A
 *     rooster that crowed every morning, and today did not, is.
 *   - What was NOT LOOKED AT: of what nothing learned foresaw, all that it is usually worth where the
 *     thing was never thought on, and one part of n + 1 where that was done with n of its returns
 *     at hand. So what waits grows steep by waiting, and no law beside this one says that the longest left
 *     goes first: it does where nothing else differs. Nor does the order in which a host lists its signals
 *     say anything.
 *
 * ONLY A THOUGHT MAKES IT FLAT. That the rooster crows again the next day adds nothing, and
 * takes nothing from yesterday: to be as usual once more is not to be understood.
 *
 * It chooses what is thought on, and nothing else: no expectation goes by it, and no act.
 *
 * It is a working copy like the rest (learning.ts): each cycle's seal says how steep what came in it now
 * is (`steep`), and it is made again from that.
 */

import type { CycleSealActivity } from "../store/resist-event.js";
import type { Steep } from "../loop/layers/t5.js";
import { MIND_ODD, MIND_TALLY_LATELY } from "./decisions.js";

/** A return to be thought on: the thing, and the datum. Of a silence, `coming:<the thing>` and its record. */
export interface Waits {
  readonly of: string;
  readonly id: string;
}

/** By how many doublings a return was unlikely, and how many such a thing is usually worth. */
export interface Odd {
  readonly bits: number;
  readonly usual: number;
  /** Whether what was learned, the best of it, had said so, or another thing; or nothing. */
  readonly told: "foreseen" | "against" | "nothing";
}

export interface Terrain {
  /** It came, or was silent. */
  met(waits: Waits, odd: Odd): void;
  /** The steepest, of those there is something to find in; what is no longer at hand is not there. */
  steepest(atHand: (w: Waits) => boolean, ready: (w: Waits) => boolean): Steep | undefined;
  /** It was thought on, with so many of its returns at hand. */
  looked(of: string, returns: number): void;
  /** How steep that now is which came, or was thought on, since this was last asked. */
  told(): readonly Steep[];
  /** A cycle the mind that reads this did not live through, from its seal. */
  replay(seal: CycleSealActivity["activity"]): void;
}

/** As the seal holds it, so that the mind goes on from the record as it would have by itself. */
const rounded = (x: number): number => Math.round(x * 1000) / 1000;

export function createTerrain(): Terrain {
  const all = new Map<string, Steep>();
  const changed = new Set<string>();
  const put = (s: Steep): void => {
    all.set(s.entity, s);
    changed.add(s.entity);
  };
  const flat = (entity: string, looked: number): Steep => ({ entity, slope: 0, odd: 0, now: 0, unseen: 0, looked });
  return {
    met({ of, id }, { bits, usual, told }) {
      const foreseen = told === "foreseen";
      const was = all.get(of) ?? flat(of, 0);
      const now = rounded(Math.max(0, was.now + bits - usual));
      const odd = Math.max(was.odd, now);
      const unseen = foreseen ? was.unseen : rounded(was.unseen + usual / (was.looked + 1));
      if (foreseen && now === was.now && odd === was.odd) return;
      // To be thought on at the latest that was not foreseen: before it there is the most to go by.
      const at = foreseen ? was.of : id;
      const against = told === "against" && bits - usual >= MIND_ODD ? [...(was.against ?? []), id].slice(-MIND_TALLY_LATELY) : (was.against ?? []);
      put({ entity: of, ...(at !== undefined ? { of: at } : {}), slope: rounded(odd + unseen), odd, now, unseen, looked: was.looked, ...(against.length > 0 ? { against } : {}) });
    },
    steepest(atHand, ready) {
      let best: Steep | undefined;
      for (const s of [...all.values()]) {
        if (s.of === undefined || s.slope <= 0) continue;
        const waits = { of: s.entity, id: s.of };
        if (!atHand(waits)) put(flat(s.entity, s.looked));
        else if ((best === undefined || s.slope > best.slope) && ready(waits)) best = s;
      }
      return best;
    },
    looked: (of, returns) => put(flat(of, returns)),
    told() {
      const now = [...changed].map((of) => all.get(of)!);
      changed.clear();
      return now;
    },
    replay(seal) {
      for (const s of seal.steep ?? []) all.set(s.entity, s);
    },
  };
}
