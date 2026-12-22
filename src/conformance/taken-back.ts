/**
 * What was opened under a delegation ends when the agent takes the delegation
 * back, read from the log (protocol v0.4.1 §9 *Delegation*, §13 criterion 6;
 * Plone, 2026-12-22): the record of the taking back names every key issued
 * under it whose term had not passed, and none that it did not hold.
 */

import type { LogRecord, OpeningRecord } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";

/** The schema that carries v0.4.1's records (store/decisions.ts): what is asked of a stretch is what its own law asks. */
const ASKED_SINCE = 7;

export interface TakenBackReading {
  /** Whether a delegation was taken back under a law that asks this. */
  readonly asked: boolean;
  readonly defect?: string;
}

export function readTakenBack(records: readonly LogRecord[]): TakenBackReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = false;
  /** The last opening for each right, while nothing has ended it. */
  const standing = new Map<OpeningRecord["may"], OpeningRecord>();
  for (const [seq, r] of records.entries()) {
    if (r.kind === "law") schema = r.schemaVersion;
    else if (r.kind === "opening") standing.set(r.may, r);
    else if (r.kind === "delegation" && r.withdrawn) {
      const under = [...standing.values()].filter((o) => o.way === "delegation" && o.reader === r.name);
      for (const o of under) standing.delete(o.may);
      if (schema < ASKED_SINCE) continue;
      asked = true;
      const ends = r.ends ?? [];
      const left = under.find((o) => o.until > r.t && !ends.includes(o.key));
      if (left !== undefined) return { asked, defect: `record #${seq}: the delegation of ${r.name} was taken back while its key to ${left.may} was valid, and the record does not name it as ended` };
      if (ends.some((k) => !under.some((o) => o.key === k))) return { asked, defect: `record #${seq}: taking back the delegation of ${r.name} names as ended a key that did not stand under it` };
    }
  }
  return { asked };
}
