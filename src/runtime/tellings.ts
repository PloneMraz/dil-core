/**
 * What the keeper tells the agent at each start of what is kept outside its host
 * (protocol v0.4.1 §4, §9): the entity each word is of. The daemon writes them
 * and the conformance checker looks for them; the names are said once, here.
 */

/** A model the mind thinks with, kept outside the host. */
export const TOLD_RENTED_MODEL = "mind:rented-model";
/** A converter whose model is kept outside the host. */
export const TOLD_CONVERTER_OUTSIDE = "sense:converter-outside";
