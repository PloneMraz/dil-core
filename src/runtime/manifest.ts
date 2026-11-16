/**
 * Collect the run's DECIDE@IMPL constitution into a genesis manifest (§9, §8.5).
 *
 * The runtime ring is the one place that can see every ring's declared choices, so
 * it gathers them here — reading the ACTUAL declared constants (never re-stating
 * values, so the manifest cannot drift from the decisions files) — and builds the
 * one-time manifest record the daemon writes as the first `[event]` line. A third
 * party then reads the law the run operated under from the trusted log alone.
 *
 * Tag A (Signal / InfoUnit / RefFrame representation) is a TYPE-level choice, not a
 * runtime value; it is described, not snapshotted. Every other declared choice that
 * governs behavior is captured verbatim from its declaration.
 */

import { recordManifest, type ChannelDeclared, type GuardianDeclared, type ManifestRecord, type OutwardDeclared, type ReactionDeclared } from "../store/resist-event.js";
import { DIL_CLAIM } from "../store/substrate.js";
import {
  SCHEMA_VERSION,
  STORE_REPRESENTATION,
  ENTRY_CONTENT,
  STORE_ENCRYPTION,
  ARCHIVE,
  ARCHIVE_BLOCK_LINES,
  ARCHIVE_QUALITY,
  ARCHIVE_BLOCKS_PER_CYCLE,
  CONTEXT_ANCHOR_DEPTH,
  H_COUNT,
  FIT_MEASURE,
  COMMIT_EVERY,
} from "../store/decisions.js";
import {
  MATCHING_WINDOW,
  STABILITY_THRESHOLD,
  BASELINE_WINDOW,
  SUFFICIENT_RECURRENCE,
  RECORD_SCAN,
  APPRAISAL_ANCHOR_KIND,
  APPRAISAL_ANCHOR_ID,
} from "../loop/decisions.js";
import {
  MODE_B_SOURCE, REFLECTION_MECHANISM, DIVERSITY_WINDOW, MIN_DIVERSITY_SOURCES, OPENING_MAX_TERM_MS, ASK_FRESH_MS, HOLD_TERM_MS,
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
): ManifestRecord {
  return recordManifest(DIL_CLAIM.protocol, SCHEMA_VERSION, {
    tagA_representation: "Signal/InfoUnit/RefFrame shapes — a type-level choice (loop/decisions.ts), not a runtime value",
    tagB_thresholds: { MATCHING_WINDOW, STABILITY_THRESHOLD, BASELINE_WINDOW, SUFFICIENT_RECURRENCE, RECORD_SCAN },
    tagC_appraisalAnchor: { kind: APPRAISAL_ANCHOR_KIND, id: APPRAISAL_ANCHOR_ID },
    tagD_modeBSource: MODE_B_SOURCE,
    tagE_reflection: REFLECTION_MECHANISM,
    tagF_storeRepresentation: STORE_REPRESENTATION,
    tagF_entryContent: ENTRY_CONTENT,
    tagF_storeEncryption: STORE_ENCRYPTION,
    tagF_archive: { ARCHIVE, ARCHIVE_BLOCK_LINES, ARCHIVE_QUALITY, ARCHIVE_BLOCKS_PER_CYCLE },
    tagG_contextAnchorDepth: CONTEXT_ANCHOR_DEPTH,
    tagH_forwardBuilding: { H_COUNT, FIT_MEASURE },
    diversity: { window: DIVERSITY_WINDOW, minSources: MIN_DIVERSITY_SOURCES },
    conformanceDiversity: { window: CONFORMANCE_DIVERSITY_WINDOW, minSources: CONFORMANCE_MIN_DISTINCT_SOURCES },
    commit: { COMMIT_EVERY },
    opening: { OPENING_MAX_TERM_MS, ASK_FRESH_MS },
    recovery: { HOLD_TERM_MS },
  }, t, outward, channels, guardian, identity, reactions);
}
