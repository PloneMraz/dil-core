/**
 * Whose turn it is to be thought on (Plone, 2026-12-23; `THOUGHT_ORDER_LAW`). The
 * mind thinks a declared number of times a cycle, and more may come against it than
 * that. What gets no thought waits, and the next free one goes to what has waited
 * longest.
 *
 * WHY IT MAY NOT GO TO WHAT COMES FIRST. A thing with no order in it comes against
 * the mind at every return. Listed first by the host, it took the thought of every
 * cycle, and a perfectly regular thing listed after it was never thought on. The
 * order in which a host lists its signals says nothing of what can be learned.
 *
 * WHAT WAITS is a thing, with the latest of its returns that was left. Coming again
 * unforeseen, it keeps its place. Its turn comes when what came before it has had
 * one, so of so many things that wait, each is thought on once in so many turns. The
 * mind does not judge which is worth a thought: that would be to know what it has
 * not yet looked for.
 *
 * It is a working copy like the rest (learning.ts): each cycle's seal names what was
 * left (`passedOver`) and what had its turn (`takenUp`), and it is made again from them.
 */

import type { CycleSealActivity } from "../store/resist-event.js";
import { isComing } from "./coming.js";

/** What a thing waits for: it failed what was learned of it; nothing learned foresaw it; or nothing learned foresaw that it would come, or would not (coming.ts). Each has thoughts of its own. */
export type Matter = "failed" | "unforeseen" | "coming";
export const MATTERS: readonly Matter[] = ["failed", "unforeseen", "coming"];

/** A return that waits to be thought on: the thing, and the datum. Of a silence, `coming:<the thing>` and its record. */
export interface Waits {
  readonly of: string;
  readonly id: string;
}

export interface Waiting {
  /** It came, and is to be thought on: last in turn, or in the place it has. */
  add(matter: Matter, waits: Waits): void;
  /** What has waited longest, of those there is something to find in; what is no longer at hand waits no more. */
  next(matter: Matter, atHand: (w: Waits) => boolean, ready: (w: Waits) => boolean): Waits | undefined;
  /** It had its turn. */
  done(matter: Matter, of: string): void;
  has(matter: Matter, of: string): boolean;
  /** A cycle the mind that reads this did not live through, from its seal. */
  replay(seal: CycleSealActivity["activity"]): void;
}

export function createWaiting(): Waiting {
  // A Map keeps the order things were put in, and an entry changed keeps its place.
  const lines: Record<Matter, Map<string, string>> = { failed: new Map(), unforeseen: new Map(), coming: new Map() };
  const matterOf = (x: { readonly entity: string; readonly unforeseen?: true }): Matter => (isComing(x.entity) ? "coming" : x.unforeseen === true ? "unforeseen" : "failed");
  return {
    add: (matter, { of, id }) => void lines[matter].set(of, id),
    next(matter, atHand, ready) {
      for (const [of, id] of [...lines[matter]]) {
        if (!atHand({ of, id })) lines[matter].delete(of);
        else if (ready({ of, id })) return { of, id };
      }
      return undefined;
    },
    done: (matter, of) => void lines[matter].delete(of),
    has: (matter, of) => lines[matter].has(of),
    replay(seal) {
      // In a cycle what is left is left once the thoughts are spent: every turn came before it.
      for (const x of seal.takenUp ?? []) lines[matterOf(x)].delete(x.entity);
      for (const x of seal.passedOver ?? []) if (x.why === "allowance" && x.of !== undefined && (isComing(x.entity) || !x.of.startsWith("event:"))) lines[matterOf(x)].set(x.entity, x.of);
    },
  };
}
