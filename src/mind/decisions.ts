/**
 * What the mind declares (protocol §12: a constant a conforming implementation
 * fills MUST be declared, never invented silently).
 */

/** DECIDE@IMPL tag B — how many times a cycle the mind thinks on failed expectations, at NEUTRAL alertness. */
export const MIND_THOUGHTS_PER_CYCLE = 1;
/**
 * Rationale: a mind thinks on what comes back against it, not on every arrival,
 * and one thought a cycle is the least that lets every cycle's collision reach
 * it. The field's alertness shifts it (loop/decisions.ts FIELD_READING_LAW):
 * rounded, 1 at NEUTRAL and below, 2 at full alertness. Tunable, NOT derived.
 * What was not foreseen has as many of its own, and so have the silences of the
 * cycle before (mind/silences.ts), so that no kind takes another's.
 */

/** DECIDE@IMPL — where the mind sits. */
export const MIND_SEAT =
  "T5's rule (PredictRule): every arrival reaches it; it expects, looks, thinks, writes, and commands as T5's test" as const;
/**
 * Rationale: §6 leaves the update law to the implementation and §6.4 names the
 * emissions T5 presupposes (the query, the test). The mind sits where the
 * layers leave their thinking open; it is not a layer and adds none.
 */

/** DECIDE@IMPL tag J — the form what is learned is kept in (mind/guess.ts). */
export const GUESS_FORM =
  "when [conditions] then [an entity returns a value]: a condition sets a return, named by its entity and how many back, beside a value or another return (same, different, more, less) or its place beside another's (before, after); what is expected is a value, or what a return had, or that and a number more; beside it, a likeness: entities or values that can stand for each other" as const;
/**
 * Rationale (Plone, 2026-12-22): learning is the mind's, so its form is too, and
 * it is read without a model. The comparisons say how two things met stand to
 * each other and nothing of what either is: no notion is loaded by them (INV-5).
 * What cannot be said by them cannot be learned. A change of the form touches
 * everything an agent has learned.
 */

/** DECIDE@IMPL tag J — how the mind chooses what to expect by. */
export const LEARNING_LAW =
  "a guess is taken where, of the latest times it would have spoken in what the model was shown, it held more often than it failed, and names nothing that was not in it; each return it spoke of is told as held or failed; of the guesses that apply and held more often than they failed lately, the one that held at the highest rate, (held + 1) / (spoken + 2), is expected by; one that failed more often than it held lately is set aside, and taken up again where it is suggested again and fits; the tally chooses what is expected by, and never an action" as const;
/**
 * Rationale: §6.6, INV-8. The region's returns do the telling; the tally is fit
 * against them, no score against a standard, and no end: an agent that acted to
 * keep its guesses right would go where nothing contradicts it, which is the
 * inward collapse of §8. The rate and its estimate are dil-arc3's FIT_LAW.
 */

/** DECIDE@IMPL tag J — how many of its latest returns a guess is judged by. */
export const MIND_TALLY_LATELY = 16;
/**
 * Rationale: what held a thousand times and no longer does must not take five
 * hundred failures to give way. At 16, one that always held gives way to a new
 * one that fits within six. The whole tally is kept beside it.
 * BASELINE_WINDOW's length; tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — of how many of the latest times it would have spoken a suggested guess must hold in more than half, to be taken. */
export const MIND_FITS_LATELY = 4;
/**
 * Rationale: laid over everything shown, a guess of how things are now would be
 * refused for how they were, until the old had passed out of sight. At 4, one
 * that is new is taken once it has held three times against what held before it,
 * and at once where nothing speaks against it. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — how many of the latest returns the mind keeps at hand, and shows a model it asks. */
export const MIND_SHOWN = 64;
/**
 * Rationale: long enough for a regularity among a few things to come round some
 * times, short enough that a guess is tried on all of it at each thought. What
 * recurs only beyond it is not learned. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — how many guesses one act of thinking takes, in the order the model gave them. */
export const MIND_TAKEN_PER_THOUGHT = 8;
/**
 * Rationale: every guess taken is told at each return it speaks of, and is in
 * the store for good; a model that suggests without end must not fill it.
 */
