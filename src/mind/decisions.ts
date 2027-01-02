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
 * It is now how many silences a cycle the model is asked of (mind/silences.ts); of the mind's own thoughts there is no set number, and no least steepness (SLOPE_LAW).
 */

/** DECIDE@IMPL tag J — what is thought on, how steep it is, and when thinking stops (mind/slope.ts; protocol §6.6 *It looks where what came is least accounted for*). */
export const SLOPE_LAW =
  "a thought goes to what stands steepest before the mind, whatever it is, when all that came in the cycle has, and another, until nothing stands steep at all; a thing is as steep as what came of it was odd at the most, and as what of it was not looked at, together: odd is by how many doublings its returns, and its silences where it is not still waited for, were unlikely, less what such a thing is usually worth, summed since it was last thought on and never less than nothing; not looked at is, of each that nothing learned foresaw, what it is usually worth, one part in n + 1 of that where the thing was last thought on with n of its returns at hand; how unlikely it was is told by the guess that, weighed then, held at the highest rate of those that spoke of it, and where none did by how often the thing said each value, and said a new one, in what is remembered; what comes as usual never makes a thing less steep, and only a thought makes it flat; a thing is thought on at the latest return that was not foreseen; one that has returned but once in what the mind keeps at hand has nothing to be found in it, and what is no longer at hand is not there" as const;
/**
 * Rationale (Plone, 2026-12-31; Aviplestos §2.4): until then a thought went to what had waited longest, so that a thing
 * that turns at random, listed first by the host, could not take every thought. But what waits long goes first only
 * because it stands steepest by then: the slope is the ground, and no order stands beside it.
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
  "when [conditions] then [an entity returns a value]: a condition sets a return, named by its entity and how many back, beside a value or another return (same, different, more, less) or its place beside another's (before, after), or says of a return that is a scene that something is so of it or is not (has, lacks: that a piece is in it, that one stands right before another, that one stands before another); what is expected is a value, or what a return had, or that and a number more, or the piece of a scene that stood right after another; beside it, a likeness: entities or values that can stand for each other" as const;
/**
 * Rationale (Plone, 2026-12-22): learning is done by the part of the mind that stays, so
 * its form is that part's too, and it is read without a model. The comparisons say
 * how two things met stand to each other and nothing of what either is: no notion is
 * loaded by them (INV-5). What cannot be said by them cannot be learned. A change of the form touches
 * everything an agent has learned.
 */

/** DECIDE@IMPL tag I — the form thought works on, which every bridge gives (mind/scene.ts, mind/bridges.ts). */
export const THOUGHT_FORM_LAW =
  "a return is a value, or a scene: pieces, each with what it is and where it stood in what was brought, a number; a piece is a sign, the same as another or not; nothing says which pieces go together, nor what any of them means; a bridge that gives no such form has made nothing of what it was given, and the scene is said to be unread; what was brought stays in the store as it came, and what a bridge makes of it is made again" as const;
/**
 * Rationale (Plone, 2026-12-28): as one value, a sentence is the same as another or not, and
 * teaches nothing of a sentence not heard before. Which pieces go together takes knowing the
 * language, so it is learned by thought from where they stand and from what repeats, and no
 * bridge says it. Which bridges there are is a deployment's: this codebase carries none.
 */

/** DECIDE@IMPL tag J — when the mind takes a guess, tells it, reasons from it, and looks for another. */
export const LEARNING_LAW =
  "a guess is taken where, of the latest times it would have spoken in what is remembered of the thing (MIND_SHOWN), it held more often than it failed; each return it spoke of is told as held or failed, and a likeness, where no guess of the thing's own that lately held more often than it failed speaks, of each guess it carries over; that tally is a record, and nothing is used by it: at each use every guess is weighed anew, by how it held the latest times it would have spoken in what is remembered (MIND_TALLY_LATELY), and where those are fewer, by the latest before them that it spoke, of which its datum says only which they were: what came at each is looked up in the store, in the datum or in the record of the silence, and compared anew, and a time the store does not bear out counts for nothing; and all of them are reasoned from, so weighed; one whose record says it lately failed more often than it held bears the tag of one set aside, for finding it, and is reasoned from all the same; another is looked for where none that, so weighed, held more often than it failed said by itself what came" as const;
/**
 * Rationale: §6.6, INV-8. The region's returns do the telling; the tally is fit
 * against them, no score against a standard, and no end: an agent that acted to
 * keep its guesses right would go where nothing contradicts it, which is the
 * inward collapse of §8. The rate and its estimate are dil-arc3's FIT_LAW.
 */

/** DECIDE@IMPL tag J — how what the agent did is among what the mind learns from (mind/learning.ts). */
export const OWN_ACT_LAW =
  "each act the body reports, and T2 tells to be the agent's own, is among what happened, after all that returned in the cycle before the report and before what returns with it, as something of the effector it names ({ by, do }) with what was done as its value, and an act that names none as a whole; an effector the host declared, of which no act is reported, is there with null; and with { known: false } while a command by it waits for the body's answer, or a report of it is not yet decided, or the senses were stopped and no report was taken in; a report T2 tells to be another's is a return; what returns under such a name is not learned from; no return is expected of it, and no guess says it will come" as const;
/**
 * Rationale (Plone, 2026-12-23; §6.6): what comes may hang on what the agent did. In a
 * world where a lamp is lit by its press, the mind that left its acts out foresaw 79
 * of 600 returns, and with them all 600. Where the lamp is lit a cycle later, acts
 * alone gave 210 and acts with the cycles of doing nothing all 600: with no trace of a
 * cycle without an act, "two back" is another time each time. The form of a guess
 * needed no change. From what was commanded alone the mind would learn of an act the
 * hand never did; so it learns from the body's report, and only from what T2 told to
 * be its own.
 */

/** DECIDE@IMPL tag J — how what did not come is among what the mind learns from (mind/coming.ts). */
export const COMING_LAW =
  "each silence of a thing that could have come, whatever was expected of it, is among what happened, as something of coming:<the thing> with false, after all that returned in the cycle that found it and before what was done then; and each return, there with true, before what it said, where the thing has been silent in what is remembered, and otherwise only where what is asked or looked for is whether that thing comes; that a thing never silent comes is told to a guess that never failed not at each return but at its first silence, of every return remembered, all at once; whether a thing comes is guessed of apart from what it says, by the same rules, and has thoughts of its own; the silence of a way an act went out by is of no thing, and the body's missing word is told among the acts; what returns under such a name is not learned from" as const;
/**
 * Rationale (Plone, 2026-12-23; §6.4, §6.6): a lamp that is out for good and returned nothing was
 * found silent every cycle, and after 170 of them the mind still concluded that a
 * press would light it: the scars stood in the log and nothing was learned from them.
 * A silence kept as a value of the thing would have undone what is learned of what
 * the thing says (79 of 320 foreseen, against all 320), so the two are apart.
 * That it comes was learned only once it had been silent, until the same day: a die there in
 * every one of 60 cycles fell silent for the first time with no mismatch in 13 runs of 20. Shown beside everything
 * else, that a thing always comes tells nothing of it, makes every condition
 * dearer (evidence.ts `costOf`), and led a model of several steps astray. Told at each return, it
 * made the log longer by 25 to 80 in a hundred; told once, by 4 at most.
 */

/** DECIDE@IMPL tag J — how the mind finds what to guess (mind/finding.ts). */
export const FINDING_LAW =
  "of what would have foreseen the last return: that it has this value; that it is as one of the latest returns was, or that and a number more; of whether a thing comes, that it does so many askings after it last did, at the cost of which of those remembered it was, and not of each step back; with no condition, and then one more at a time, each the one that best parts the times it held from the times it failed, for as long as any is left where it failed, but none that costs more than all the times it still speaks could say for it; a guess must have held twice, and what happened must speak for it at least as much as it costs: by how many doublings a rule that mostly holds (MIND_RULE_BEFORE) tells the times it held and failed better than chance does, at each of them as often as what it says then comes anyway, and nothing speaks for one that was right no oftener than that; against a doubling for each step it reaches back, and for each condition, and each other return it takes its value from, as many as tell apart the things at hand, and for each value a condition says something is different from, as many as tell apart the other values that thing had there, and for each thing it says of a scene, as many as tell apart what can be said of the scenes met there: that it is this very one, and what was so of two of them at least and not of all, what was so at the very same times being one; where there is a scene to say something of, the search is made a second way too, each condition the one that parts the times the guess held from those it failed best, whether or not it is enough by itself, and the better of the two is kept; the best is the one with the most left over, and of those as good the one that holds at the highest rate, (held + 1) / (spoken + 2), and then the one that reaches least; two entities, or two values, are alike where enough guesses are the same with the one put in the other's place" as const;
/**
 * Rationale (Plone, 2026-12-23): finding is part of learning, so it does not go
 * by the model: a change of model must not change what the agent is able to
 * learn. It begins with the simplest and adds a condition only on a collision. What
 * happened once has not repeated.
 * Until 2026-12-23 it asked for as many times held as steps back, and never how
 * often the guess would be right by chance; the mind took about 70 guesses of 200
 * tosses of a coin, each right half the time from then on. A thing without order
 * then scarred at every other return and taught nothing by it, which §6.6 rules out.
 * What this rule does not look for is not learned: two conditions of which neither
 * helps alone, for one, but where there is a scene (2026-12-28): of a sentence of twenty words there is so much
 * to say that a word met three times by luck went before the one that mattered, which needed another beside it. Nor is what cannot be told from chance in so few returns
 * (MIND_SHOWN): a rule that holds seven times in ten is often not found.
 * The value a thing is different from was not paid for until 2026-12-24: of a sky that said
 * something new on most days, "different from what it said on the 26th" was one condition as cheap as
 * another though it was chosen out of dozens, and with a longer memory the mind took such
 * for rules. That it is the same as something is no choice: it is what it says now.
 * Until 2027-01-01 what takes its value from another return was set against how often any two such would be the same, whatever it said. Beside a thing that goes 0 and 1 by
 * turns and twelve dice, "where that die is three, it is two less than the die" says 1 and nothing else, which comes every other time; it was held to come one time in six, and five times
 * were enough to believe it. In 40 such lives the mind was still misled after 20 cycles in 12, and since then after 10 in none.
 * A condition too dear to be paid for was tried like any other until 2026-12-28. No guess with it
 * was ever taken, but it could be chosen where none was worth its cost, and end the search there.
 */

/** DECIDE@IMPL tag J — what a rule is taken to be like before it is tried: as if it had held so often, and failed so often. */
export const MIND_RULE_BEFORE = { held: 4, failed: 1 } as const;
/**
 * Rationale: a rule mostly holds, and one failure must not end it. Tried at 2, 4
 * and 8 held to 1 failed (2026-12-23): 2 lost more of what holds only mostly, 8 took
 * more of what was chance. Tunable, NOT derived.
 */

/** DECIDE@IMPL — when the mind reasons by its model, and what is done with what it concludes. */
export const REASONING_LAW =
  "the mind reasons by its model to what will come at every return of a thing met before, but where an expectation cast earlier stands, and where there is nothing learned to reason from; the model is shown what happened, what was learned and what was told beforehand that bears on it (priors, mind/priors.ts), each with how often it held in what is remembered, none where it was never tried, and never the return; and what was learned of whether a thing comes only beside what is told of its coming; what says that a thing comes, by something else that came, speaks from then on until it comes, until that something has come anew, or until the thing has been silent so long that, by how many askings it took each time it came in what is looked at, and by how often it came and did not, what the guess remembers from before that counted in, that it will not come is likelier than that it is late (mind/guess.ts, `tooLate`), and then it has failed, once; a conclusion is expected by where it names guesses or priors that were shown, one at least, that say something of the entity or its like, and a value met or, resting on a guess that adds, a number; otherwise it is as if none was given, and nothing is expected; where there is none to expect by, and a guess of the thing that was shown said by itself what would come, the log says that nothing was concluded, and names what spoke; of a thing of whose coming something learned speaks, it reasons first to whether it comes, each cycle, in the same words whether it has or not, by what had happened when the cycle opened and by nothing that came in it; where that is no, silence is expected and nothing else of it; where it is yes, that it comes is expected, and with the value it is concluded to say where there is one, and while it still speaks the silence of the thing is awaited and goes against nothing; where it is neither, nothing is expected and its silence goes against nothing; a conclusion is held by the data it names, and is not written" as const;
/**
 * Rationale: §6.6 (Plone, 2026-12-23): the mind reasons by its model and by nothing
 * else. Until then a rule beside the model chose among the guesses, and the model was
 * used only where none spoke or several disagreed: a division carried over from
 * dil-arc3, where the model was a language model and dear to ask. Two places reasoned, and a better model bettered
 * only one. What is concluded is worth what it rests on, and only the region's
 * return says whether it held (INV-8), so it never enters the store as a thing
 * learned. An agent that concluded nothing wherever it doubted would be spared every
 * mismatch; each guess is tried anyway, so the log can say where that happened.
 * Until the same day what was last expected of a thing that did not come was demanded
 * back on the mind's behalf, so that a silence was a mismatch even where the mind had
 * concluded nothing: 332 of 382 such scars, of a thing that comes half the time.
 */

/** DECIDE@IMPL tag I — what the mind reasons by until a model is set up (mind/models/standing.ts). */
export const STANDING_MODEL_LAW =
  "of the guesses that say by themselves what will come, the one that lately held at the highest rate, (held + 1) / (spoken + 2), and of those as good the one that held more often; where none does, what they say with a thing or a value put in the place of its like, by the rate of the likeness; one step, and no conclusion from several together" as const;
/**
 * Rationale (Plone, 2026-12-23): an agent with nothing to reason by would learn and
 * expect nothing by it. This is the least that can be reasoned by, and it is the
 * rule the mind went by until then. It is no first model of §9: that place stays
 * open for the guardian to fill.
 */

/** DECIDE@IMPL tag J — how many of its latest returns a guess is judged by. */
export const MIND_TALLY_LATELY = 16;
/**
 * Rationale: what held a thousand times and no longer does must not take five
 * hundred failures to give way. At 16, one that always held gives way to a new
 * one that fits within six. The whole tally is kept beside it.
 * BASELINE_WINDOW's length; tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — of how many guesses the mind keeps at hand how they lately held, before it counts them anew. */
export const MIND_WEIGHED_KEPT = 16384;
/**
 * Rationale: a guess is weighed anew at each use (Plone, 2026-12-28), and the count is
 * the same for as long as its thing has not come again. RAM holds bounded caches (store
 * law): past this it is emptied, and filled again as it is asked for. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — in how many guesses two things must be interchangeable, for the mind to take them as alike. */
export const MIND_LIKENESS_SHARED = 2;
/**
 * Rationale: one guess the same of two things is met by chance everywhere; two is
 * the least that repeats. The likeness is then laid over what happened like any
 * guess, and told by what returns. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — of how many of the latest times it would have spoken a guess must hold in more than half, to be taken. */
export const MIND_FITS_LATELY = 4;
/**
 * Rationale: laid over everything shown, a guess of how things are now would be
 * refused for how they were, until the old had passed out of sight. At 4, one
 * that is new is taken once it has held three times against what held before it,
 * and at once where nothing speaks against it. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — of a thing thought of, how many of the latest times it came are remembered, with what stood around each. */
export const MIND_SHOWN = 64;
/**
 * Rationale: long enough for a regularity to come round some times, short enough that
 * a guess is tried on all of it at each thought. Until 2026-12-23 it was so many returns
 * of all things together: each thing beside the one thought of took from what was known
 * of it. Beside a lamp and its button, with 0, 3, 7 and 15 things that never change, the mind
 * then knew 100, 100, 39 and 49 in a hundred of what the lamp would do, and now all of it
 * each time; half of that is had by guessing. What recurs only beyond it is not learned. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — how much of what happened lately the mind keeps at hand to remember from, whatever it is of: returns, silences and acts. */
export const MIND_AT_HAND = 2048;
/**
 * Rationale: a copy of the store kept in RAM is bounded (store law). With sixteen things
 * that return each cycle it is some hundred and twenty cycles, twice what is remembered of any
 * of them; a thing that comes more rarely than one cycle in two is then remembered for
 * fewer times than MIND_SHOWN. To go further back is the store's to answer, by tags, and
 * is not built. Tunable, NOT derived.
 */
/** How many cycles' seals one read of the record asks for, where the mind makes again what it keeps at hand. */
export const MIND_SEALS_AT_ONCE = 64;

/** DECIDE@IMPL tag J — how many guesses, and how many likenesses, one act of thinking takes: the best first. */
export const MIND_TAKEN_PER_THOUGHT = 1;
/**
 * Rationale: every guess taken is told at each return it speaks of, and is in the
 * store for good. Tried at 1, 2, 3 and 8 on chains, a world that changes, noise and
 * chance (2026-12-23): 1 learned as soon as the others or within a few returns, and
 * took the fewest of what was only chance. What is passed over is found again at
 * the next collision, if it still fits. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag J — what is kept as a question, and when its account is clear (mind/questions.ts; protocol §6.6 *What is not understood stays open*). */
export const QUESTION_LAW =
  "what came against what was learned, and was odder than usual by MIND_ODD doublings or more, and is thought on with nothing found that would have foreseen it, is written as a question: of which thing, what came, and the record of each time; each further time it comes so against what was learned is added to it; it stays though what was odd has come to be foreseen, and from then on each coming of the thing is something not looked at yet, whatever the model answered; while it is open, each time it is thought on, the model is shown the times the thing was as it is and the times it was odd, with what stood and came around each, and what it makes of them is kept beside the question as simulated; it is closed where one account, of something that was seen, is as likely as MIND_CLEAR, and open again at the next time it is odd; nothing is expected by an account, and none is evidence" as const;
/**
 * Rationale (Plone, 2026-12-31): curiosity leans to what is not understood, and by habit a thing stops colliding long before it is. Tunable, NOT derived: how odd, and how clear.
 */
export const MIND_ODD = 1;
export const MIND_CLEAR = 0.9;
