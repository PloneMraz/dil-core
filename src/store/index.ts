/**
 * Experience store — stage 3 of the build order (protocol §9, §10).
 *
 * The data layer the loop writes into: fixed/open tags, the tagging-gate,
 * the mutable [data] store, the append-only read-only [event] log, the
 * prior→running→scar lifecycle, the ResistEvent atomic unit, and the full
 * field-state context anchor. DECIDE@IMPL choices are declared in decisions.ts.
 */

export {
  SCHEMA_VERSION,
  STORE_REPRESENTATION,
  INDEX_KEYS,
  EVENT_WRITE_POLICY,
  EVENT_DURABILITY,
  EVENT_SYNC_POLICY,
  SYNC_CADENCE,
  type SyncCadence,
  EVENT_TAMPER_EVIDENCE,
  MAX_SEGMENT_BYTES,
  EVENT_LOG_SEGMENTATION,
  STORE_SCOPE,
  CONTEXT_ANCHOR_DEPTH,
  COMMIT_CADENCE,
  COMMIT_EVERY,
  SNAPSHOTS_RETAINED,
  MIN_SNAPSHOTS_RETAINED,
  OPEN_TAG_REGISTRY,
  OPEN_TAG_DEFINITIONS,
  H_COUNT,
  FIT_MEASURE,
} from "./decisions.js";

export type {
  Provenance,
  FixedTags,
  OpenTags,
  TaggedDatum,
} from "./tags.js";
export {
  invalidOpenTagReason,
  REQUIRED_OPEN_TAG_KEYS,
  MIN_OPEN_TAGS,
} from "./tags.js";

export type {
  MismatchKind,
  ResistEvent,
  ContextAnchor,
  EventRecord,
  ActivityEvent,
  ActivityRecord,
  CycleSealActivity,
  LayerExitActivity,
  ProvenanceActivity,
  EmissionActivity,
  CrystallizationActivity,
  ExpectationActivity,
  ResistanceReadingActivity,
  ReadActivity,
  RecordingActivity,
  ConversionActivity,
  UnkeptRecording,
  ConverterDeclared,
  ModelDeclared,
  BridgeDeclared,
  ModelRecord,
  LawRecord,
  ReadRecordActivity,
  ManifestRecord,
  LogRecord,
} from "./resist-event.js";
export {
  recordScar,
  recordActivity,
  recordLayerExit,
  recordProvenance,
  recordEmission,
  recordCrystallization,
  recordExpectation,
  recordResistanceReading,
  recordRead,
  recordReadRecord,
  recordManifest,
  EventRecordError,
} from "./resist-event.js";

export {
  TaggingGateError,
  admitHostData,
  type HostDatum,
} from "./tagging-gate.js";

export {
  createEventLog,
  createDurableEventLog,
  deepFreeze,
  recordSeq,
  type EventLog,
  type ReadableEventLog,
  type SeqRecord,
  type DurableEventLog,
} from "./event-log.js";

export {
  createJsonlFileSink,
  serializeEventRecord,
  deserializeEventRecord,
  readJsonlSink,
  readLogRecords,
  readChainedLines,
  verifyJsonlSink,
  listSegments,
  iterLogRecords,
  chainHashAt,
  type EventSink,
  type FileEventSink,
  type JsonlSinkOptions,
  type SerializedEventRecord,
} from "./event-sink.js";

export {
  CHAIN_GENESIS,
  chainNext,
  hashChainEntry,
  verifyChain,
  type ChainedEventLine,
  type ChainVerification,
} from "./hash-chain.js";

export { displayName, eventDisplayName } from "./display-name.js";

export { inspectData, inspectEventLog } from "./inspector.js";

export {
  LifecycleError,
  stampLayer,
  toRunning,
  toScar,
  toSimulated,
  toProjected,
  PROVENANCE_EDGES,
  isProvenanceEdge,
  assertProvenanceEdge,
  createDataStore,
  type DataStore,
} from "./data-store.js";

export {
  createSqliteDataStore,
  type SqliteDataStore,
} from "./sqlite-data-store.js";

export {
  createDirCommitStore,
  type CommitStore,
  type CommitMarker,
} from "./commit-store.js";

export {
  DIL_CLAIM,
  fsSubstrate,
  layoutFor,
  claimSubstrate,
  keepGuardianCopy,
  guardianStoreCipher,
  SubstrateClaimError,
  type DilClaim,
  type StoreLayout,
  type Substrate,
} from "./substrate.js";

// v0.4.0 §9: what a datum held and what a revision changed; `[data]` read back
// from the log; the store's lock.
export {
  applyChanges,
  canonical,
  contentDigest,
  contentOf,
  ContentDiffError,
  diffContent,
  digestOf,
  payloadDigest,
  revertChanges,
  type ContentChange,
  type ContentPath,
  type DatumContent,
  type PartChange,
  type SpliceChange,
} from "./content-diff.js";

export { rebuildData, RebuildError } from "./rebuild.js";

export {
  createStoreCipher,
  EpochNotHeldError,
  isSealed,
  newDataKey,
  StoreClosedError,
  unwrapDataKey,
  wrapDataKey,
  type StoreCipher,
} from "./cipher.js";

// The fixture key, for tests and examples; the cipher it opens is the daemon's way in, and is not exported (fixture-key.ts).
export { FIXTURE_KEY } from "./fixture-key.js";

export { assertLoopStopped, loopState, markRunning, markStopped, LoopRunningError, type LoopState, type RunningMark } from "./loop-marker.js";

// v0.4.1 §9, "Replacing the model": a model held to the digest of its files.
export { digestOfBytes, filesNamed, modelDigest, type BridgeStanding, type HeldFile, type HeldModel, type ModelFileNamed, type Thinker } from "./held-model.js";
