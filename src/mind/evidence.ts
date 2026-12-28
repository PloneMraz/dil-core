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

/** How many times over (log2) a rule tells these returns better than being right by chance, this often, does. */
export function evidence(held: number, failed: number, chance: number): number {
  const rule = beta(MIND_RULE_BEFORE.held + held, MIND_RULE_BEFORE.failed + failed) - beta(MIND_RULE_BEFORE.held, MIND_RULE_BEFORE.failed);
  return rule - held * Math.log2(chance) - failed * Math.log2(1 - chance);
}

/**
 * The most that could speak for a guess that is right at so many times and wrong at so many, whichever of them a condition leaves in.
 * The failures count too: where nearly everything comes by chance, a guess that fails now and then is told better as a rule than as chance.
 */
export function mostFor(right: number, wrong: number, chance: number): number {
  let most = -Infinity;
  for (let held = 2; held <= right; held++) for (let failed = 0; failed <= wrong; failed++) most = Math.max(most, evidence(held, failed, chance));
  return most;
}

/** What a guess costs: a doubling for each step it reaches back, and for each thing it had to choose, as many as there were things to choose from; and for the values it names, as many as they were chosen out of. */
export const costOf = (reach: number, chosen: number, things: number, among = 1): number => reach + chosen * Math.log2(things) + Math.log2(among);

/** How often each kind of guess is right of a thing by chance alone, by what the thing returned. */
export interface Chances {
  /** That it returns this value, whatever happened before: as if each it is known to return came as often, and never less than two. */
  readonly any: number;
  /** That it returns this value just where some condition holds: as often as the value comes. */
  value(value: string): number;
  /** That it returns what another return had: as often as two of its returns are the same. */
  readonly as: number;
  /** That a sum is what it returns: as often as each sum that was said comes. */
  sum(said: readonly string[]): number;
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
    as: within([...times.values()].reduce((sum, t) => sum + (t / n) ** 2, 0)),
    sum: (said) => within(said.reduce((sum, v) => sum + often(v), 0) / n),
  };
}
