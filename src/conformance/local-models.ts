/**
 * Whether every model the agent runs is inside its host, read from the log
 * (protocol v0.4.1 §4, §9, §13, criterion 6; Plone, 2026-12-22).
 *
 * §9: a model the mind thinks with "MUST run inside the host", and §4 says the
 * same of a converter's. The log shows two things of it: what the host declares
 * at each start, and where what the mind sent a model went. It does not show a
 * model the host kept outside and did not declare, nor what a model was trained
 * on: the first is the host's word, the second its deployment's.
 *
 * Asked of what was written under v0.4.1 or later: v0.4.0 let a model be rented.
 */

import type { LogRecord } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { isOutsideHost } from "../host/declaration.js";

/** The schema of v0.4.1 (store/decisions.ts). */
const LOCAL_SINCE = 7;

export interface LocalModelReading {
  /** Whether any of the log was written under a law that asks this. */
  readonly asked: boolean;
  /** The first model found outside the host, with the record that shows it. */
  readonly defect?: string;
}

export function readLocalModels(records: readonly LogRecord[]): LocalModelReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = schema >= LOCAL_SINCE;
  // The declaration of the start each place is under. One that continues a log of
  // v0.4.0 writes its gap before it says the law has changed: it is asked then.
  let start: { readonly seq: number; readonly r: Extract<LogRecord, { kind: "manifest" | "gap" }> } | undefined;
  for (const [seq, r] of records.entries()) {
    const defect = (what: string, at = seq): LocalModelReading => ({ asked: true, defect: `record #${at}: ${what}` });
    if (r.kind === "manifest" || r.kind === "gap") start = { seq, r };
    if (r.kind === "law") {
      schema = r.schemaVersion;
      asked ||= schema >= LOCAL_SINCE;
    }
    if (schema < LOCAL_SINCE) continue;
    if (start !== undefined && (r === start.r || r.kind === "law")) {
      const channel = start.r.outward?.find((c) => c.kind === "model");
      if (channel !== undefined) return defect(`the host declares ${channel.id}, an outward channel to a model outside it`, start.seq);
      // Another's log may say of a converter what this codebase has no field for.
      const converter = (start.r.converters as readonly { readonly id: string; readonly via?: unknown; readonly model?: { readonly rented?: unknown } }[] | undefined)
        ?.find((c) => c.via !== undefined || c.model?.rented !== undefined);
      if (converter !== undefined) return defect(`the converter ${converter.id} has its model outside the host`, start.seq);
    } else if (r.kind === "activity" && r.activityKind === "exchange" && (r.via !== undefined || isOutsideHost(r.to))) {
      return defect(`what the mind sent a model in cycle ${r.cycleMark} went to ${r.to}, outside the host`);
    } else if (r.kind === "model-tried") {
      // A model on trial (§9, "Replacing the model") is a model the agent runs.
      const out = (r.answers as readonly { readonly exchanges?: readonly { readonly to?: unknown }[] }[]).flatMap((a) => a?.exchanges ?? []).find((x) => typeof x.to !== "string" || isOutsideHost(x.to));
      if (out !== undefined) return defect(`what a model on trial sent another in cycle ${r.cycle} went to ${String(out.to)}, outside the host`);
    }
  }
  return { asked };
}
