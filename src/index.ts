/**
 * dil-core — public API surface.
 *
 * Built inside-out (AGENTS.md "Build order").
 *   Stage 1: the precondition gate.
 *   Stage 2: the eight invariant guards.
 *   Stage 3: the experience store.
 *   Stage 4: the loop (T1–T8, GLOB-MOD, cycle driver).
 *   Stage 5: the runtime daemon (continuous run).
 *   Stage 6: the conformance checker.
 *
 * And the mind — the thinking, seated at T5's rule; the model is its engine
 * (CONTEXT.md §5a).
 */

export type {
  HostDeclaration,
  ChannelDeclaration,
  OutwardChannel,
  ReactionFaculty,
  ConverterFaculty,
  EffectorFaculty,
  StoreProbe,
  TraceProbe,
} from "./host/declaration.js";
export { isOutsideHost } from "./host/declaration.js";
export { fileKey, HostKeyError } from "./host/key.js";

export {
  checkPrecondition,
  type ConditionId,
  type ConditionBasis,
  type ConditionResult,
  type GateResult,
} from "./precondition/gate.js";

export {
  PROBEABLE_CONDITIONS,
  E3_PROBE_DESIGN,
  E4_PROBE_DESIGN,
  PROBE_NONCE_PREFIX,
} from "./precondition/decisions.js";

export * from "./invariants/index.js";

export * from "./store/index.js";

export * from "./loop/index.js";

export * from "./runtime/index.js";

export * from "./conformance/index.js";

export * from "./mind/index.js";

// For those who hold a key (v0.4.0 §9): what `dil-keeper` writes, read into a daemon's recovery.
export { loadRecovery, type HolderKeys } from "./keeper-run.js";
