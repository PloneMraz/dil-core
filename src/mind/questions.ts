/**
 * What stays open before the mind (Plone, 2026-12-31; `QUESTION_LAW`). To foresee is not to understand: by the third
 * morning on which the rooster does not crow the mind foresees that, and nothing collides any more. What was odd in it
 * is kept as a question, a datum like the rest, and is open until one account of it stands clearly above the others.
 *
 * WHAT IS LAID OUT for the model is the times the thing was as it is, and the times it was odd, and what
 * stood and came around each. So what is seen is compared with what is not: that the sky grew light on the
 * very morning the rooster was silent says that the one does not need the other, and no guess of "this, then that" can say it.
 * Only the times it was looked for count: at any other hour there is no rooster either. A question outlasts what is at hand, so
 * it names its times, the latest odd and the latest as usual, and what was around those that are at hand no more is read again from the log.
 *
 * WHAT THE MODEL MAKES OF IT IS IMAGINED (`simulated`). It is no guess, nothing is expected by it here, and it is never
 * evidence: what comes is. It is kept so that the next time begins where this one ended, and so that it can be read.
 */

import { isComing, isOwnAct, same } from "./guess.js";
import { thingOf, type Kept } from "./coming.js";
import { MIND_CLEAR, MIND_TALLY_LATELY } from "./decisions.js";
import type { Accounts, Moment } from "./model.js";

/** A time: its cycle, and its datum or record. */
export type QuestionTime = readonly [cycle: number, id: string];
/** A question as the store holds it: what of which thing was odd; the latest times it was (`at`), and the latest it was as it is (`beside`). */
export interface QuestionDatum {
  readonly question: { readonly of: string; readonly came: unknown };
  readonly at: readonly QuestionTime[];
  readonly beside: readonly QuestionTime[];
  /** The model's accounts of it, the last it was thought on. */
  readonly simulated?: Accounts;
}
export const isQuestion = (x: unknown): x is QuestionDatum =>
  x !== null && typeof x === "object" && "question" in x && Array.isArray((x as { at?: unknown }).at) && Array.isArray((x as { beside?: unknown }).beside) && typeof (x as QuestionDatum).question?.of === "string";

/** Whether one account stands clearly above all others, and is of something that was seen. */
export const isClear = (a: Accounts | undefined): boolean => a !== undefined && a.causes.some((c) => c.because !== "unseen" && c.likely >= MIND_CLEAR);

/** The latest of these times, each once, in their order. */
export const latest = (times: readonly QuestionTime[]): readonly QuestionTime[] =>
  [...new Map(times.map((t) => [t[1], t])).values()].sort((a, b) => a[0] - b[0]).slice(-MIND_TALLY_LATELY);
/** The times at hand that it was as it is. */
export const besideIt = ({ of, came }: QuestionDatum["question"], at: readonly QuestionTime[], happened: readonly Kept[]): readonly QuestionTime[] =>
  happened.flatMap((h): QuestionTime[] => (h.of !== of || at.some((t) => t[1] === h.id) || (isComing(of) ? h.value !== true : same(h.value, came)) ? [] : [[h.cycle, h.id]]));

/**
 * The times it was odd and the times it was as it is, each with what came around it, up to halfway to the next, and what every other thing had
 * said last by then. Neither looks further than such times mostly lie apart, so that it is the same whether it is at hand or read
 * from the log (`longAgo`, of the cycles from one to another).
 */
export function momentsOf({ question: { of }, at, beside }: QuestionDatum, happened: readonly Kept[], now: number, longAgo: (from: number, to: number, by: QuestionTime) => readonly Kept[]): readonly Moment[] {
  const itself = (x: string): boolean => x === of || (isComing(of) && x === thingOf(of));
  const others = (hs: readonly Kept[]): readonly Kept[] => hs.filter((h) => !itself(h.of) && !isComing(h.of) && !(isOwnAct(h.of) && h.value === null));
  const times = [...at.map((t) => ({ t, odd: true })), ...beside.map((t) => ({ t, odd: false }))].sort((a, b) => a.t[0] - b.t[0]);
  const gaps = times.slice(1).map(({ t }, i) => t[0] - times[i]!.t[0]).sort((a, b) => a - b);
  const apart = Math.max(2, gaps[gaps.length >> 1] ?? 0);
  // The oldest cycle at hand may be there in part.
  const since = (happened[0]?.cycle ?? now) + 1;
  const lived = others(happened);
  return times.map(({ t, odd }, n) => {
    const [cycle] = t;
    const half = (next: number | undefined): number => Math.min(next === undefined ? apart : Math.abs(next - cycle), apart) / 2;
    const from = cycle - half(times[n - 1]?.t[0]);
    const to = cycle + half(times[n + 1]?.t[0]);
    const back = Math.max(0, cycle - apart + 1);
    const its = back >= since ? lived.filter((h) => h.cycle >= back && h.cycle <= to) : others(longAgo(back, Math.floor(to), t));
    const stood = new Map<string, unknown>();
    const around: { of: string; value: unknown; after: number }[] = [];
    for (const h of its) {
      if (h.cycle <= cycle) stood.set(h.of, h.value);
      if (h.cycle > from) around.push({ of: h.of, value: h.value, after: h.cycle - cycle });
    }
    return { cycle, odd, known: Math.min(Math.floor(to), now - 1) - cycle, stood: [...stood].map(([x, value]) => ({ of: x, value })), around };
  });
}
