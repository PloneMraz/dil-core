/**
 * Declared DECIDE@IMPL choices for the runtime ring (protocol §12).
 *
 * This is the outermost ring — where DIL meets the host (CONTEXT.md §3, §5). It
 * declares the live Mode-B source (tag D), the reflection mechanism (tag E), and
 * the diversity-loss thresholds (§11, conformance criterion 7).
 */

/** DECIDE@IMPL tag D — the identity of the live Mode-B source (protocol §8.4). */
export const MODE_B_SOURCE = "host-source (live external input the agent does not control)" as const;
/**
 * Rationale: for the minimal host the live Mode-B source is the `HostSource` the
 * daemon takes — a user, another agent, or any region that returns and
 * can resist. This replaces the static appraisal anchor (loop tag C) as the real
 * brake: resistance enters from outside the loop, not self-generated. A
 * compliant source that never resists is useless however much it supplies (the
 * B-source rule, §8.4); the diversity monitor below flags its loss.
 */

/** DECIDE@IMPL tag E — the mechanism by which a third party's reading enters (§8.4). */
export const REFLECTION_MECHANISM: string =
  "trace-pointed reading (runtime/reflection.ts): a third party, from its own lens, points at a cycle the agent's [event] trace recorded (traceCycles/formReading) with its view of where the agent drifted, and returns it through a declared T3 channel (reflectionSignal + reflectionTransducer); the agency-gate classifies it ENV_PUSHED. The reading is the reader's view, not the agent's recorded collision retold";
/**
 * Rationale: the coordinate system is the agent's [event] trace — the one trace
 * a third party already reads (§13) — and a coordinate is a cycle it recorded.
 * formReading refuses a cycle the trace never recorded: a reader cannot point
 * at a place that is not there. The place need not hold a scar: a collision the
 * agent recorded is one it already authored, and a source relaying it back is
 * compliant and re-authorable (§8.3, §8.4); the drift a reader is for is the
 * kind the agent does not see (§8.2). When a reading collides, the mismatch is
 * between the agent and the reader. The reading carries no verdict (§9). WHO
 * reads (a user, another agent, a critic service, a piece of code judging the
 * agent's behaviour) and with what lens stays deliberately deployment-open,
 * like tag D. No internal self-reflection faculty exists, per §8.4 ("it cannot
 * self-reflect on call"). Typed `string` (not a literal) so the conformance
 * checker's "is it still DEFERRED?" comparison stays a genuine runtime read.
 */

/** DECIDE@IMPL — diversity-loss monitor window and minimum source count (§11). */
export const DIVERSITY_WINDOW = 8;
export const MIN_DIVERSITY_SOURCES = 2;
/**
 * Rationale (tunable, not derived): over the last DIVERSITY_WINDOW cycles, if the
 * resistance-source set holds fewer than MIN_DIVERSITY_SOURCES distinct sources,
 * the daemon emits the diversity-loss signal (conformance criterion 7). This
 * catches both single-source domination (a Sybil-ish flood, §11) and resistance
 * depletion (Mode-A collapse risk). The cure — admission control, source-diversity
 * enforcement — lives outside the loop; the protocol carries only the signal.
 */

/**
 * DECIDE@IMPL — the longest term an opening of the store may have (protocol
 * v0.4.0 §9: "It is for a term: it begins and it ends. Reading from outside is
 * occasional, for an incident or a periodic check, never standing").
 */
export const OPENING_MAX_TERM_MS = 24 * 60 * 60 * 1000;
/**
 * Rationale (tunable, NOT derived): a day covers an incident or a check, and is
 * short enough that a read key passed on or copied is soon worth nothing. Who
 * needs longer asks again, and each asking is a record.
 */

/** DECIDE@IMPL — how old, or how far ahead, a signed ask may be and still be taken. */
export const ASK_FRESH_MS = 5 * 60 * 1000;
/**
 * Rationale (tunable, NOT derived): an ask is signed over the time it was made,
 * so one that was overheard cannot be presented again later. Five minutes
 * allows for clocks that disagree.
 */

/** DECIDE@IMPL — how long the guardian's objection to a delegation may be, in characters (Plone, 2026-11-19). */
export const OBJECTION_WORD_MAX = 2000;
/**
 * Rationale (tunable, NOT derived): the objection is word from outside, and it
 * enters the store as a signal and is kept for ever; it says why, and does not
 * fill the store. Long enough for a reason, short enough that it cannot flood.
 */

/** DECIDE@IMPL — how many records of the log one part of the backup holds, at most. */
export const BACKUP_PART_RECORDS = 4096;
/**
 * Rationale (tunable, NOT derived): a part is sealed whole and opened whole, so
 * it is held in memory while it is made; about fifty cycles of the reference
 * loop's lines. A bound on one part, not on the backup.
 */

/** DECIDE@IMPL — how many bytes of a model's file one part of the backup holds, at most (v0.4.1 §9). */
export const BACKUP_MODEL_PIECE = 16 * 1024 * 1024;
/**
 * Rationale (tunable, NOT derived): as above, a part is held in memory while it
 * is made and opened, and a model's weights may be many times what one text can
 * hold. A bound on one part, not on the model.
 */

/** v0.4.0 §9: "At most three keys open it at any time: one the guardian's, and up to two held by delegates the agent named." */
export const MAX_RECOVER_DELEGATES = 2;

/** DECIDE@IMPL — the longest an agent may hold a recovery (protocol v0.4.0 §9: "once for each order and for no longer than a declared term"). */
export const HOLD_TERM_MS = 60 * 60 * 1000;
/**
 * Rationale (tunable, NOT derived): long enough for the agent to answer and for
 * those it named to be reached; short enough that a hold is a delay and never a
 * refusal. An order that cannot wait is marked urgent, and is not held.
 */

/**
 * DECIDE@IMPL — how long after the agent refuses its guardian the refusal takes
 * effect (Plone, 2026-11-13: "Hủy có hiệu lực sau thời hạn báo trước").
 * Rationale (tunable, NOT derived): long enough for the guardian to be told and
 * to act — to answer, or to order a recovery with its grounds if the refusal is
 * the act of an agent that was taken over — and short enough that an agent that
 * cannot trust its guardian is not left in its hands for long. A day.
 */
export const REFUSAL_TERM_MS = 24 * 60 * 60 * 1000;

/**
 * DECIDE@IMPL — how long a guardian newly in the position stands before the
 * agent's past is opened to it (proposed by Plone's personal AI, approved by Plone, 2026-11-15). Counted while the loop
 * runs, from the cycle that met the word of its taking up: a term that ran while
 * the loop was stopped would be one the agent could not answer in.
 * Rationale (tunable, NOT derived): the agent is given as long to refuse a
 * newcomer as a refusal takes to come into effect. A day of the loop running.
 */
export const NEWCOMER_TERM_MS = 24 * 60 * 60 * 1000;

/**
 * DECIDE@IMPL tag B — how long a model proposed in another's place is tried
 * beside it before either may agree to it (protocol v0.4.1 §9, "Replacing the
 * model"; approved by Plone, 2026-12-22). Counted from the records of what it
 * answered: the time the loop was stopped, or the mind was, is not of it.
 * Rationale (tunable, NOT derived): the terms of this protocol that wait on the
 * agent are a day, and a model tried for less has met less than a day of what
 * the one in place meets. A day of the loop running.
 */
export const MODEL_TRIAL_MS = 24 * 60 * 60 * 1000;

/**
 * DECIDE@IMPL tag B — how long after the second of the two agreed to a
 * replacement it may be made (the same section; approved by Plone, 2026-12-22).
 * Counted while the loop runs and its mind does: a term that ran while the agent
 * could not think would be one it could not take its agreement back in.
 * Rationale (tunable, NOT derived): as REFUSAL_TERM_MS. A day.
 */
export const MODEL_REPLACE_TERM_MS = 24 * 60 * 60 * 1000;

/** DECIDE@IMPL — how long each thing said in a step of a model's replacement may be, in characters: what a report says, a run and what it gives, what is known of the training data. */
export const MODEL_WORD_MAX = 2000;
/** Rationale (tunable, NOT derived): as OBJECTION_WORD_MAX: it enters the store and is kept for ever. */
