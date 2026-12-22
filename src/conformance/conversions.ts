/**
 * What an organ recorded and what was made of it, read from the log (protocol
 * v0.4.1 §13, criterion 6): "every conversion recorded as one, apart from its
 * recording, naming what it was made from and a converter the host had declared,
 * and, where the recording was not kept, the recording's organ, time and digest,
 * and that it was not kept".
 *
 * Asked of what was written under v0.4.1 or later, and of nothing before it. The
 * log shows what the host said of its own signals: a transcript the host passed
 * off as what its organ took in leaves nothing here to read.
 */

import type { LogRecord } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { payloadDigest } from "../store/content-diff.js";
import { INTAKE_TAG } from "../loop/taken-in.js";

/** The schema that carries v0.4.1's records (store/decisions.ts). */
const RECORDED_APART_SINCE = 7;

/** One stretch of a log under one version of the protocol, from the record `from` on. */
export interface LawStretch {
  readonly protocol: string;
  readonly schemaVersion: number;
  readonly from: number;
}

/** The later laws a log was continued under, in order (§13): empty for a log of one law. */
export function laterLaws(records: readonly LogRecord[]): readonly LawStretch[] {
  return records.flatMap((r, seq) => (r.kind === "law" ? [{ protocol: r.protocol, schemaVersion: r.schemaVersion, from: seq }] : []));
}

export interface ConversionReading {
  /** Whether any of the log was written under a law that asks this. */
  readonly asked: boolean;
  /** The first thing that does not stand, with the record it was found at. */
  readonly defect?: string;
}

export function readConversions(records: readonly LogRecord[]): ConversionReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = schema >= RECORDED_APART_SINCE;
  // What the host declares, from the last start before each place. Undefined on
  // a log with no declaration (a fixture): who declared what is then not asked.
  let converters: Map<string, string | undefined> | undefined;
  let outward = new Set<string>();
  /** Entered as one of the two, and not yet said to be so by a record of its own. */
  const awaiting = new Map<string, { readonly as: string; readonly payload: unknown; readonly cycle: number | null }>();
  /** What a conversion may name: recordings and conversions the log has said are such. */
  const known = new Set<string>();

  for (const [seq, r] of records.entries()) {
    const defect = (what: string): ConversionReading => ({ asked: true, defect: `record #${seq}: ${what}` });
    if (r.kind === "law") {
      schema = r.schemaVersion;
      asked ||= schema >= RECORDED_APART_SINCE;
      continue;
    }
    if (r.kind === "manifest" || r.kind === "gap") {
      converters = new Map((r.converters ?? []).map((c) => [c.id, c.via]));
      outward = new Set((r.outward ?? []).map((c) => c.id));
      continue;
    }
    if (schema < RECORDED_APART_SINCE || r.kind !== "activity") continue;

    if (r.activityKind === "entry") {
      const as = r.datum.open[INTAKE_TAG];
      // What the agent writes (`nascent`) or the host held before (`prior`) was taken in by no organ now.
      if (as !== undefined && r.datum.fixed.provenance === "running") awaiting.set(r.datumId, { as, payload: r.datum.payload, cycle: r.cycleMark });
    } else if (r.activityKind === "recording") {
      const entry = awaiting.get(r.datumId);
      if (entry?.as !== "recording") return defect(`${r.datumId} is recorded as what ${r.organ} took in, and did not enter as a recording just before`);
      if (typeof r.organ !== "string" || r.organ.length === 0 || typeof r.takenAt !== "number") return defect(`the recording ${r.datumId} does not say which organ took it in, or when`);
      if (payloadDigest(entry.payload) !== r.digest) return defect(`the recording ${r.datumId} does not match its digest`);
      awaiting.delete(r.datumId);
      known.add(r.datumId);
    } else if (r.activityKind === "conversion") {
      if (awaiting.get(r.datumId)?.as !== "conversion") return defect(`${r.datumId} is recorded as a conversion, and did not enter as one just before`);
      const from = r.from;
      if (typeof from === "string") {
        if (!known.has(from)) return defect(`the conversion ${r.datumId} names ${from} as what it was made from, which the log does not show as a recording or a conversion before it`);
      } else if (
        from === null || typeof from !== "object" || typeof from.organ !== "string" || from.organ.length === 0
        || typeof from.takenAt !== "number" || !/^[0-9a-f]{64}$/.test(from.digest) || from.kept !== false
      ) {
        return defect(`the conversion ${r.datumId} was made of a recording that was not kept, and does not give its organ, its time and its digest, and say it was not kept`);
      }
      if (converters !== undefined) {
        if (!converters.has(r.converter)) return defect(`the conversion ${r.datumId} was made by ${r.converter}, a converter the host had not declared`);
        if (converters.get(r.converter) !== r.via || (r.via !== undefined && !outward.has(r.via))) {
          return defect(`what ${r.converter} was sent for ${r.datumId} left by ${r.via ?? "no named channel"}, not the channel declared for it`);
        }
      }
      awaiting.delete(r.datumId);
      known.add(r.datumId);
    } else if (r.activityKind === "cycle-seal") {
      // The cycle is closed: whatever entered in it as one of the two has been said to be so.
      for (const [id, e] of awaiting) {
        if (e.cycle === r.activity.cycle) return defect(`${id} entered as a ${e.as} and no record says of what organ, or of what it was made and by which converter`);
      }
    }
  }
  return { asked };
}
