/**
 * The mind — the thinking, seated at the loop's seams; the model is its engine
 * (CONTEXT.md §5a). Not the host, and not the loop's mechanism, which is what
 * the data runs by between the host and the mind. All three are parts of the
 * agent dil-core is the standard of.
 */
export { createMind, type Mind, type MindReport } from "./mind.js";
export type {
  Model,
  Situation,
  Arrival,
  Context,
  Learned,
  Likeness,
  Question,
  Conclusion,
  Proposal,
  Outcome,
  Silent,
} from "./model.js";
// v0.4.1 §6.6: what reasons until another model is set up.
export { standingModel } from "./models/standing.js";
// v0.4.1 §6.6: learning is done by the part of the mind that stays when its model is changed, and the form of what is learned is that part's.
export { ModelAnswerError } from "./reasoning.js";
export { MIND_TAGS, type AlikeDatum, type GuessDatum, type Tally } from "./learning.js";
export { VALUE_COMPARISONS, ORDER_COMPARISONS, SCENE_COMPARISONS, type Alike, type Back, type Condition, type Guess, type Happening, type Then } from "./guess.js";
// v0.4.1 §6.6: the tag by which knowledge given beforehand is found, where thought can work on it.
export { PRIOR_FORM } from "./priors.js";
// v0.4.1 §6.6: the form thought works on, and where its bridges stand; none is carried here.
export { isScene, type Mark, type Piece, type Scene } from "./scene.js";
export { atT3, type Bridge, type Bridges } from "./bridges.js";
// v0.4.1 §9: a model held to the digest of its files.
export { holdFiles, loadBridge, loadModel, loadRule, ModelFileError, type ModelSource } from "./load.js";
export { MIND_THOUGHTS_PER_CYCLE, SLOPE_LAW, QUESTION_LAW, MIND_ODD, MIND_CLEAR, MIND_SEAT, GUESS_FORM, LEARNING_LAW, COMING_LAW, FINDING_LAW, REASONING_LAW, STANDING_MODEL_LAW, THOUGHT_FORM_LAW, MIND_RULE_BEFORE, MIND_LIKENESS_SHARED, MIND_TALLY_LATELY, MIND_FITS_LATELY, MIND_SHOWN, MIND_AT_HAND, MIND_SEALS_AT_ONCE, MIND_TAKEN_PER_THOUGHT, MIND_WEIGHED_KEPT } from "./decisions.js";
