/**
 * The runtime ring — stage 5 of the build order.
 *
 * Wires the loop as a long-lived daemon over a declared host, with state
 * accruing across cycles. The self is what occurs while it runs.
 */

export {
  MODE_B_SOURCE,
  REFLECTION_MECHANISM,
  DIVERSITY_WINDOW,
  MIN_DIVERSITY_SOURCES,
} from "./decisions.js";

export { scriptedSource, type HostSource } from "./host-source.js";

export {
  createDiversityMonitor,
  type DiversityMonitor,
  type DiversityOptions,
} from "./diversity.js";

export {
  measureAbsorption,
  type AbsorptionReport,
  type SourceAbsorption,
} from "./absorption.js";

export { createDaemon, type Daemon, type DaemonDeps, type HolderNotice, type IdentityShown, type Opening, type Part, type StoreReading } from "./daemon.js";

// v0.4.0 §9: who may open the store, and how they show it.
export {
  askIsSignedBy,
  keyDigest,
  newIdentity,
  newReadKey,
  signAsk,
  declareGuardian,
  guardianDefect,
  evidenceDigest,
  isAnchor,
  delegateAnswerText,
  signDelegateAnswer,
  objectionText,
  signObjection,
  type DelegateAnswer,
  type DelegationTerms,
  type Objection,
  type SignedDelegateAnswer,
  type SignedObjection,
  type GuardianDeclaration,
  type Identity,
  type May,
  type OpeningAsk,
  type SignedAsk,
  type Way,
} from "./rights.js";

// v0.4.1 §9: the steps by which a model is replaced.
export { modelActText, signModelAct, type ModelAct, type ModelStep, type SignedModelAct } from "./replacing.js";

export { collectManifest } from "./manifest.js";

export {
  openHostStore,
  HostStoreError,
  type HostStore,
} from "./host-store.js";

export {
  formReading,
  reflectionSignal,
  reflectionTransducer,
  ReflectionError,
  traceCycles,
  type ReflectionReading,
  type TraceCoordinate,
} from "./reflection.js";

export { takeSnapshot, restoreSnapshot, type SystemSnapshot } from "./commit.js";

// v0.4.0 §9: the backup, and recovery by order.
export {
  agentIdentity,
  BackupError,
  dirBackupPlace,
  isSignedBy,
  joinSecret,
  makePart,
  newBoxKey,
  openPart,
  openPartBytes,
  partIsOf,
  partName,
  splitSecret,
  type BackupPlace,
  type BoxKey,
  type Holder,
  type Part as BackupPart,
  type PartHeader,
} from "./backup.js";
export {
  openBackup,
  orderDigest,
  orderText,
  signersOf,
  signOrder,
  wholeOf,
  type OpenedBackup,
  type OpenedModelFile,
  type OpenedPoint,
  type RecoveryOrder,
  type SignedOrder,
} from "./recovery.js";
export { fixtureBackup } from "./fixture-backup.js";
