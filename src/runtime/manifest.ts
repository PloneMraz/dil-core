/**
 * Collect the run's DECIDE@IMPL constitution into a genesis manifest (§9, §8.5).
 *
 * The runtime ring is the one place that can see every ring's declared choices, so
 * it gathers them here — reading the ACTUAL declared constants (never re-stating
 * values, so the manifest cannot drift from the decisions files) — and builds the
 * one-time manifest record the daemon writes as the first `[event]` line. A third
 * party then reads the law the run operated under from the trusted log alone.
 *
 * Tag A (Signal / InfoUnit / RefFrame representation) is a TYPE-level choice: it is
 * described, and the shapes its declarations name are captured as they are written.
 * Every other declared choice that governs behavior is captured verbatim from its
 * declaration (Plone, 2026-11-19: all of them, the terms and waits of tag B among
 * them). Left out are what is not a choice: the names and lists the protocol fixes
 * (`OWN_ACTIONS`, `MAX_RECOVER_DELEGATES`), the keeper's door (`OWN_CHANNEL`, which
 * every start records among its channels), the boundary of the versioned chain
 * (`SCHEMA_VERSIONED_SINCE`; the manifest carries `schemaVersion`), and the prefix
 * of a probe's marker.
 */

import { recordManifest, type ChannelDeclared, type GuardianDeclared, type ManifestRecord, type OutwardDeclared, type ReactionDeclared, type ConverterDeclared, type EffectorDeclared, type ModelDeclared, type BridgeDeclared } from "../store/resist-event.js";
import { DIL_CLAIM } from "../store/substrate.js";
import {
  SCHEMA_VERSION,
  STORE_REPRESENTATION,
  ENTRY_CONTENT,
  RECORDING_KEPT,
  STORE_ENCRYPTION,
  ARCHIVE,
  ARCHIVE_BLOCK_LINES,
  ARCHIVE_QUALITY,
  ARCHIVE_BLOCKS_PER_CYCLE,
  CONTEXT_ANCHOR_DEPTH,
  H_COUNT,
  FIT_MEASURE,
  COMMIT_EVERY,
  SPLICE_MIN,
  DATA_OPENED_AT_HAND,
  RECENT_LINES,
  LINES_DEFLATED,
  INDEX_KEYS,
  TAG_INDEX,
  TAG_INDEX_VERSION,
  TAG_INDEX_MARK_BYTES,
  TAG_INDEX_PAGE,
  TAG_INDEX_COUNTED,
  TAG_INDEX_AT_HAND,
  EVENT_DURABILITY,
  EVENT_WRITE_POLICY,
  OPEN_TAG_REGISTRY,
  OPEN_TAG_DEFINITIONS,
  STORE_SCOPE,
  MAX_SEGMENT_BYTES,
  EVENT_LOG_SEGMENTATION,
  EVENT_SYNC_POLICY,
  SYNC_CADENCE,
  EVENT_TAMPER_EVIDENCE,
  DATA_COPY_EVERY,
  SNAPSHOTS_RETAINED,
  MIN_SNAPSHOTS_RETAINED,
  COMMIT_CADENCE,
  FIT_FLOOR,
  FIT_FLOOR_PARAM,
} from "../store/decisions.js";
import {
  AGENCY_MATCH,
  SAYS_LONGEST,
  MATCHING_WINDOW,
  STABILITY_THRESHOLD,
  BASELINE_WINDOW,
  SUFFICIENT_RECURRENCE,
  RECORD_SCAN,
  APPRAISAL_ANCHOR_KIND,
  APPRAISAL_ANCHOR_ID,
  SIGNAL_PAYLOAD_REPR,
  INFOUNIT_CONTENT_REPR,
  REF_FRAME_REPR,
  EXPECTATION_UPDATE_LAW,
  NEVER_MET_LAW,
  MULTI_STREAM_SCHEDULE,
  GLOB_MOD_REPRESENTATION,
  GLOB_MOD_UPDATE_LAW,
  FIELD_CARRY,
  GLOB_MOD_AXES,
  FIELD_READING_LAW,
  FIELD_WIRING,
  T1_GRACE_MAX,
  T7_MIN_SEEN,
  T7_ATTENTION_SPAN,
  T3_REASK_AFTER,
  T4_RECOGNITION,
  T8_COMPARISON,
  EXPECTATION_WAIT_CYCLES,
  REQUEST_WAIT_MS,
  DELEGATE_WAIT_MS,
} from "../loop/decisions.js";
import { MIND_THOUGHTS_PER_CYCLE, SLOPE_LAW, QUESTION_LAW, MIND_ODD, MIND_CLEAR, MIND_SEAT, GUESS_FORM, LEARNING_LAW, OWN_ACT_LAW, COMING_LAW, FINDING_LAW, REASONING_LAW, STANDING_MODEL_LAW, THOUGHT_FORM_LAW, MIND_RULE_BEFORE, MIND_TALLY_LATELY, MIND_FITS_LATELY, MIND_SHOWN, MIND_AT_HAND, MIND_SEALS_AT_ONCE, MIND_TAKEN_PER_THOUGHT, MIND_LIKENESS_SHARED, MIND_WEIGHED_KEPT } from "../mind/decisions.js";
import { PROBEABLE_CONDITIONS, E3_PROBE_DESIGN, E4_PROBE_DESIGN } from "../precondition/decisions.js";
import {
  MODE_B_SOURCE, REFLECTION_MECHANISM, DIVERSITY_WINDOW, MIN_DIVERSITY_SOURCES, OPENING_MAX_TERM_MS, ASK_FRESH_MS, HOLD_TERM_MS,
  OBJECTION_WORD_MAX, BACKUP_PART_RECORDS, BACKUP_MODEL_PIECE, REFUSAL_TERM_MS, NEWCOMER_TERM_MS, MODEL_TRIAL_MS, MODEL_REPLACE_TERM_MS, MODEL_WORD_MAX,
} from "./decisions.js";
import { CONFORMANCE_DIVERSITY_WINDOW, CONFORMANCE_MIN_DISTINCT_SOURCES } from "../conformance/decisions.js";

/** Build the genesis manifest from the declared DECIDE@IMPL choices, stamped at `t`. */
export function collectManifest(
  t: number,
  outward?: readonly OutwardDeclared[],
  channels?: readonly ChannelDeclared[],
  guardian?: GuardianDeclared,
  identity?: string,
  reactions?: readonly ReactionDeclared[],
  /** The declared values the run starts under where its builder set them otherwise (`DaemonDeps`, the layers, the field, the monitor). */
  inEffect?: Readonly<Record<string, number | string>>,
  converters?: readonly ConverterDeclared[],
  models?: readonly ModelDeclared[],
  effectors?: readonly EffectorDeclared[],
  bridges?: readonly BridgeDeclared[],
): ManifestRecord {
  const decisions: Record<string, Record<string, unknown> | unknown> = {
    tagA_representation: "Signal/InfoUnit/RefFrame shapes — a type-level choice (loop/decisions.ts), not a runtime value",
    tagA_shapes: { SIGNAL_PAYLOAD_REPR, INFOUNIT_CONTENT_REPR, REF_FRAME_REPR },
    tagB_thresholds: { MATCHING_WINDOW, STABILITY_THRESHOLD, BASELINE_WINDOW, SUFFICIENT_RECURRENCE, RECORD_SCAN },
    tagB_layers: { AGENCY_MATCH, T1_GRACE_MAX, T3_REASK_AFTER, T4_RECOGNITION, T7_MIN_SEEN, T7_ATTENTION_SPAN, MIND_THOUGHTS_PER_CYCLE },
    tagB_termsAndWaits: { HOLD_TERM_MS, REFUSAL_TERM_MS, NEWCOMER_TERM_MS, MODEL_TRIAL_MS, MODEL_REPLACE_TERM_MS, EXPECTATION_WAIT_CYCLES, REQUEST_WAIT_MS, DELEGATE_WAIT_MS },
    tagC_appraisalAnchor: { kind: APPRAISAL_ANCHOR_KIND, id: APPRAISAL_ANCHOR_ID },
    tagD_modeBSource: MODE_B_SOURCE,
    tagE_reflection: REFLECTION_MECHANISM,
    tagF_storeRepresentation: STORE_REPRESENTATION,
    tagF_entryContent: ENTRY_CONTENT,
    tagF_recordingKept: RECORDING_KEPT,
    tagF_storeEncryption: STORE_ENCRYPTION,
    tagF_archive: { ARCHIVE, ARCHIVE_BLOCK_LINES, ARCHIVE_QUALITY, ARCHIVE_BLOCKS_PER_CYCLE },
    tagF_index: INDEX_KEYS,
    tagF_tagIndex: { TAG_INDEX, TAG_INDEX_VERSION, TAG_INDEX_MARK_BYTES, TAG_INDEX_PAGE, TAG_INDEX_COUNTED, TAG_INDEX_AT_HAND },
    tagF_storeScope: STORE_SCOPE,
    tagF_openTags: { OPEN_TAG_REGISTRY, OPEN_TAG_DEFINITIONS, SAYS_LONGEST },
    tagF_data: { SPLICE_MIN, DATA_OPENED_AT_HAND },
    tagF_eventLog: {
      EVENT_DURABILITY, EVENT_WRITE_POLICY, MAX_SEGMENT_BYTES, EVENT_LOG_SEGMENTATION, EVENT_SYNC_POLICY, SYNC_CADENCE,
      EVENT_TAMPER_EVIDENCE, RECENT_LINES, LINES_DEFLATED,
    },
    tagG_contextAnchorDepth: CONTEXT_ANCHOR_DEPTH,
    tagH_forwardBuilding: { H_COUNT, FIT_MEASURE, FIT_FLOOR, FIT_FLOOR_PARAM },
    loopLaws: { EXPECTATION_UPDATE_LAW, NEVER_MET_LAW, MULTI_STREAM_SCHEDULE, T8_COMPARISON },
    globMod: { GLOB_MOD_REPRESENTATION, GLOB_MOD_UPDATE_LAW, GLOB_MOD_AXES, FIELD_CARRY, FIELD_READING_LAW, FIELD_WIRING },
    tagI_reasoning: { STANDING_MODEL_LAW, THOUGHT_FORM_LAW },
    tagJ_learning: { GUESS_FORM, LEARNING_LAW, OWN_ACT_LAW, COMING_LAW, FINDING_LAW, REASONING_LAW, MIND_RULE_BEFORE, MIND_TALLY_LATELY, MIND_FITS_LATELY, MIND_SHOWN, MIND_AT_HAND, MIND_SEALS_AT_ONCE, MIND_TAKEN_PER_THOUGHT, MIND_LIKENESS_SHARED, MIND_WEIGHED_KEPT },
    mind: { MIND_SEAT, SLOPE_LAW, QUESTION_LAW, MIND_ODD, MIND_CLEAR },
    precondition: { PROBEABLE_CONDITIONS, E3_PROBE_DESIGN, E4_PROBE_DESIGN },
    diversity: { window: DIVERSITY_WINDOW, minSources: MIN_DIVERSITY_SOURCES },
    conformanceDiversity: { window: CONFORMANCE_DIVERSITY_WINDOW, minSources: CONFORMANCE_MIN_DISTINCT_SOURCES },
    commit: { COMMIT_EVERY, COMMIT_CADENCE, DATA_COPY_EVERY, SNAPSHOTS_RETAINED, MIN_SNAPSHOTS_RETAINED },
    opening: { OPENING_MAX_TERM_MS, ASK_FRESH_MS },
    delegation: { OBJECTION_WORD_MAX },
    replacingTheModel: { MODEL_WORD_MAX },
    backup: { BACKUP_PART_RECORDS, BACKUP_MODEL_PIECE },
    recovery: { HOLD_TERM_MS },
  };
  // What governed the run, and not only what the decisions files would have
  // (Plone, 2026-11-19): a value set otherwise stands in its place, and
  // `overridden` names each one with what was declared beside it.
  if (inEffect !== undefined) {
    const overridden: Record<string, { declared: unknown; inEffect: number | string }> = {};
    for (const [name, value] of Object.entries(inEffect)) {
      const place = IN_EFFECT_PLACE[name];
      const holder = place !== undefined ? (decisions[place[0]] as Record<string, unknown>) : undefined;
      const declared = holder !== undefined ? holder[place![1]] : null;
      if (holder !== undefined) decisions[place![0]] = { ...holder, [place![1]]: value };
      if (declared !== value) overridden[name] = { declared, inEffect: value };
    }
    if (Object.keys(overridden).length > 0) decisions.overridden = overridden;
  }
  return recordManifest(DIL_CLAIM.protocol, SCHEMA_VERSION, decisions, t, outward, channels, guardian, identity, reactions, converters, models, effectors, bridges);
}

/** Where in the manifest each value a builder may set otherwise is declared. */
const IN_EFFECT_PLACE: Readonly<Record<string, readonly [string, string]>> = {
  AGENCY_MATCH: ["tagB_layers", "AGENCY_MATCH"],
  MATCHING_WINDOW: ["tagB_thresholds", "MATCHING_WINDOW"],
  STABILITY_THRESHOLD: ["tagB_thresholds", "STABILITY_THRESHOLD"],
  BASELINE_WINDOW: ["tagB_thresholds", "BASELINE_WINDOW"],
  SUFFICIENT_RECURRENCE: ["tagB_thresholds", "SUFFICIENT_RECURRENCE"],
  FIELD_CARRY: ["globMod", "FIELD_CARRY"],
  T7_MIN_SEEN: ["tagB_layers", "T7_MIN_SEEN"],
  T7_ATTENTION_SPAN: ["tagB_layers", "T7_ATTENTION_SPAN"],
  EXPECTATION_UPDATE_LAW: ["loopLaws", "EXPECTATION_UPDATE_LAW"],
  DIVERSITY_WINDOW: ["diversity", "window"],
  MIN_DIVERSITY_SOURCES: ["diversity", "minSources"],
  MODEL_TRIAL_MS: ["tagB_termsAndWaits", "MODEL_TRIAL_MS"],
  MODEL_REPLACE_TERM_MS: ["tagB_termsAndWaits", "MODEL_REPLACE_TERM_MS"],
  COMMIT_EVERY: ["commit", "COMMIT_EVERY"],
  SYNC_CADENCE: ["tagF_eventLog", "SYNC_CADENCE"],
  MAX_SEGMENT_BYTES: ["tagF_eventLog", "MAX_SEGMENT_BYTES"],
};
