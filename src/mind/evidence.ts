/**
 * Whether what happened speaks for a guess, or could as well be chance (protocol
 * v0.4.1 §6.6, "The mind learns and reasons"; Plone, 2026-12-23).
 *
 * WHY IT IS ASKED. The mind looks among very many guesses, and is shown few
 * returns. Some of so many fit by luck, and one chosen because it fits looks right
 * on the very returns it was chosen from. On a coin, guesses that had held six to
 * eight times in ten held five in ten from then on, and the mind took another at
 * nearly every toss.
 *
 * HOW IT IS TOLD. Two accounts of the same returns are set side by side: that the
 * guess is a rule, which mostly holds and may at times fail; and that it is none,
 * and was right as often as the value comes anyway. How much better the first
 * tells what happened, in doublings, is the evidence. From it is taken what the
 * guess cost to find: how many others as simple there were to try.
 *
 * WHAT HOLDS NO OFTENER THAN CHANCE HAS NOTHING SPEAKING FOR IT (Plone, 2026-12-31). The two accounts
 * tell apart as well a guess that matches less often than by chance: that is no luck either. "The train
 * comes or not as a leaf fell or not" held 41 times of 63, where two such things agree 57 times
 * by both being away; that it did so much worse was counted for it, and it stood in the way of
 * the train's own round.
 *
 * It is counted from what returned and from nothing else (INV-8), and it chooses
 * what is taken for a guess, never an action.
 */

import { MIND_RULE_BEFORE } from "./decisions.js";

const sums: number[] = [0];
/** log2 of n!, each worked out once. */
function factorial(n: number): number {
  for (let i = sums.length; i <= n; i++) sums.push(sums[i - 1]! + Math.log2(i));
  return sums[n]!;
}
/** log2 of the Beta function, at whole numbers from one. */
const beta = (a: number, b: number): number => factorial(a - 1) + factorial(b - 1) - factorial(a + b - 1);

/**
 * How many times over (log2) a rule tells these returns better than matching by chance does; nothing speaks for one that matched no oftener than that.
 * `expected`: how often it would have matched by chance. `told`: how well that tells what happened, in doublings.
 */
export function evidence(held: number, failed: number, expected: number, told: number): number {
  if (held <= expected) return -Infinity;
  const rule = beta(MIND_RULE_BEFORE.held + held, MIND_RULE_BEFORE.failed + failed) - beta(MIND_RULE_BEFORE.held, MIND_RULE_BEFORE.failed);
  return rule - told;
}

/**
 * The most that could speak for a guess that matched and did not at these times, whichever of them a condition leaves in, but for one at least of those it did not match.
 * The failures count too: where nearly everything comes by chance, a guess that fails now and then is told better as a rule than as chance.
 */
export function mostFor(right: readonly number[], wrong: readonly number[], chance: readonly number[]): number {
  // Those go first that were the least likely by chance: of so many, no others say more.
  const [odd, missed] = [right.map((i) => chance[i]!).sort((a, b) => a - b), wrong.map((i) => chance[i]!).sort((a, b) => b - a)];
  let most = -Infinity;
  let [told, expected] = [0, 0];
  for (let held = 1; held <= odd.length; held++) {
    told += Math.log2(odd[held - 1]!);
    expected += odd[held - 1]!;
    if (held < 2) continue;
    let [more, least] = [told, expected];
    for (let failed = 0; failed < wrong.length; failed++) {
      if (failed > 0) {
        more += Math.log2(1 - missed[failed - 1]!);
        least += missed[missed.length - failed]!;
      }
      most = Math.max(most, evidence(held, failed, least, more));
    }
  }
  return most;
}

/** What a guess costs: a doubling for each step it reaches back, and for each thing it had to choose, as many as there were things to choose from; and for the values it names, as many as they were chosen out of. */
export const costOf = (reach: number, chosen: number, things: number, among = 1): number => reach + chosen * Math.log2(things) + Math.log2(among);

/** How often each kind of guess is right of a thing by chance alone, by what the thing returned. */
export interface Chances {
  /** That it returns this value, whatever happened before: as if each it is known to return came as often, and never less than two. */
  readonly any: number;
  /** That it returns this value just where some condition holds, or what was read from another return: as often as the value comes. */
  value(value: string): number;
}

export function chancesOf(returned: readonly string[]): Chances {
  const n = returned.length;
  const times = new Map<string, number>();
  for (const v of returned) times.set(v, (times.get(v) ?? 0) + 1);
  // Never none and never always: so few returns could not have told.
  const within = (q: number): number => Math.min(n / (n + 1), Math.max(1 / (n + 1), q));
  const often = (v: string): number => (times.get(v) ?? 0) / n;
  return {
    any: within(1 / Math.max(2, times.size)),
    value: (v) => within(often(v)),
  };
}
