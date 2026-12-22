/**
 * What is opened under a delegation lasts no longer than that delegation, read
 * from the log (protocol v0.4.1 §9 *Delegation*, §13 criterion 6; Plone,
 * 2026-12-22). A delegation ends when the agent takes it back, when the one
 * named gives it up, when the one named confirms another in its place, and when
 * its term passes. The record of each of the first three names every key issued
 * under the one that ended whose term had not passed, and none that did not stand
 * under it; and no opening is given a term beyond the delegation's own.
 */

import type { LogRecord, OpeningRecord } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";

/** The schema that carries v0.4.1's records (store/decisions.ts): what is asked of a stretch is what its own law asks. */
const ASKED_SINCE = 7;

export interface DelegatedOpenings {
  /** Whether a delegation held, or ended, under a law that asks this. */
  readonly asked: boolean;
  readonly defect?: string;
}

/** The record by which a delegation of this name ends, if this is one: how, in words, and at what time. */
function ending(r: LogRecord): { readonly name: string; readonly how: string; readonly ends: readonly string[]; readonly t: number } | undefined {
  if (r.kind === "delegation" && r.withdrawn) return { name: r.name, how: "was taken back", ends: r.ends ?? [], t: r.t };
  if (r.kind === "delegate-answer" && r.answer === "resign") return { name: r.name, how: "was given up", ends: r.ends ?? [], t: r.t };
  if (r.kind === "delegate-answer" && r.answer === "confirm") return { name: r.name, how: "gave way to another", ends: r.ends ?? [], t: r.t };
  return undefined;
}

export function readDelegatedOpenings(records: readonly LogRecord[]): DelegatedOpenings {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = false;
  /** The last opening for each right, while nothing has ended it. */
  const standing = new Map<OpeningRecord["may"], OpeningRecord>();
  /** When the delegation each holds ends of itself, where it was given a term. */
  const terms = new Map<string, number | undefined>();
  for (const [seq, r] of records.entries()) {
    const defect = (what: string): DelegatedOpenings => ({ asked: true, defect: `record #${seq}: ${what}` });
    if (r.kind === "law") schema = r.schemaVersion;
    if (r.kind === "opening") {
      standing.set(r.may, r);
      const term = r.way === "delegation" ? terms.get(r.reader) : undefined;
      if (schema >= ASKED_SINCE && term !== undefined && r.until > term) return defect(`the store was opened to ${r.reader} beyond the term of its delegation`);
    }
    const end = ending(r);
    if (end === undefined) continue;
    const under = [...standing.values()].filter((o) => o.way === "delegation" && o.reader === end.name);
    for (const o of under) standing.delete(o.may);
    if (r.kind === "delegate-answer" && r.answer === "confirm") {
      const of = records[r.naming];
      terms.set(r.name, of?.kind === "delegation" ? of.until : undefined);
    } else terms.delete(end.name);
    if (schema < ASKED_SINCE) continue;
    asked = true;
    const left = under.find((o) => o.until > end.t && !end.ends.includes(o.key));
    if (left !== undefined) return defect(`the delegation of ${end.name} ${end.how} while its key to ${left.may} was valid, and the record does not name it as ended`);
    if (end.ends.some((k) => !under.some((o) => o.key === k))) return defect(`where the delegation of ${end.name} ${end.how}, a key is named as ended that did not stand under it`);
  }
  return { asked };
}
