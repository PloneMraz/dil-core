/**
 * The mind — the thinking, seated at the loop's seams; the model is its engine
 * (CONTEXT.md §5a). Not the host, and not the loop's mechanism, which is what
 * the data runs by between the host and the mind. All three are parts of the
 * agent dil-core is the standard of.
 */
export { createMind, MIND_TAGS, type Mind, type MindReport } from "./mind.js";
export {
  standingModel,
  type Model,
  type Situation,
  type Expected,
  type Arrival,
  type Context,
  type Write,
  type Thinking,
  type Proposal,
  type Outcome,
  type Silent,
  type SilentContext,
  type SilentThinking,
} from "./model.js";
export { MIND_THOUGHTS_PER_CYCLE, MIND_SEAT } from "./decisions.js";
export {
  chat,
  DEFAULT_TIMEOUT_MS,
  type ModelEndpoint,
  type ChatMessage,
  type ChatResult,
  type ChatFn,
} from "./endpoint.js";
export {
  languageModel,
  parseAnswer,
  SYSTEM_PROMPT,
  type LanguageModel,
  type LanguageModelOptions,
} from "./language.js";
