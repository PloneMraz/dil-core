/**
 * The collisions in which a thing was met for the first time (protocol §5, §6.6;
 * loop/decisions.ts `NEVER_MET_LAW`). Each is a mismatch and a scar like any
 * other. But it is one the mere coming of a thing makes, once, and it shows
 * nothing of whether that thing will ever contradict the agent. So it is left out
 * where resistance is judged by how many sources it has (criteria 5 and 7): else
 * two things that came, and never resisted, would pass for two that resist.
 *
 * So is what the agent's own body resists (loop/acts.ts). It is resistance in full, and
 * Mode-A's (§8.2): it comes from within the agent, and those criteria ask whether
 * anything outside it still resists.
 */

import { isBody } from "../loop/acts.js";
import type { EventRecord, LogRecord } from "../store/resist-event.js";

const key = (cycle: number, entity: string): string => `${cycle}:${entity}`;

/** The scars that show a source outside the agent resisting: all but those of a first meeting, and those of its own body. */
export function resisting(records: readonly LogRecord[], scars: readonly EventRecord[]): readonly EventRecord[] {
  const first = new Set<string>();
  for (const r of records) {
    // Read from its line: the first of the entity, failed, by no cast and by nothing held.
    if (r.kind === "activity" && r.activityKind === "expectation" && r.delta > 0 && r.recurrence === 0 && r.cast === undefined && r.heldBy === undefined) {
      first.add(key(r.cycleMark, r.entity));
    }
  }
  return scars.filter((s) => !isBody(s.event.source_id) && (s.event.mismatch_kind !== "value-mismatch" || !first.has(key(s.anchor.cycle, s.event.source_id))));
}
