/**
 * Whether the model the mind thinks with is the one the log names, read from the
 * log (protocol v0.4.1 §9, "Replacing the model"; Plone, 2026-12-22).
 *
 * Each start names what stands in thought's place: nothing, or a model by its
 * name, the digest of its files, and those files. The first start under v0.4.1
 * must say; a place shown empty may be filled once; and from then on every start
 * names the same digest, since no replacement is on record: the steps by which
 * the agent and its guardian agree to one are not built, so a log of this
 * codebase shows none.
 *
 * What the log cannot show: that the digest was computed from what ran. That is
 * the implementation's word, as the whole log is.
 */

import type { LogRecord, ModelDeclared } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { modelDigest } from "../store/held-model.js";

/** The schema of v0.4.1 (store/decisions.ts). */
const NAMED_SINCE = 7;

export interface NamedModelReading {
  /** Whether any of the log was written under a law that asks this. */
  readonly asked: boolean;
  readonly defect?: string;
}

export function readNamedModels(records: readonly LogRecord[]): NamedModelReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = false;
  const filled = new Map<string, ModelDeclared>();
  // One that continues a log of v0.4.0 writes its gap before it says the law has changed.
  let start: { readonly seq: number; readonly models: readonly ModelDeclared[] | undefined } | undefined;
  for (const [seq, r] of records.entries()) {
    const begins = r.kind === "manifest" || r.kind === "gap";
    if (begins) start = { seq, models: r.models };
    if (r.kind === "law") schema = r.schemaVersion;
    if (schema < NAMED_SINCE || start === undefined || !(begins || r.kind === "law")) continue;
    asked = true;
    const at = start.seq;
    const defect = (what: string): NamedModelReading => ({ asked: true, defect: `record #${at}: ${what}` });
    if (start.models === undefined) return defect("the start does not say what the mind thinks with, nor that nothing does");
    const places = new Set<string>();
    for (const m of start.models) {
      if (places.has(m.place)) return defect(`two models stand in one place (${m.place})`);
      places.add(m.place);
      if (m.digest === undefined || m.files === undefined) return defect(`the model "${m.name}" is named by no digest`);
      if (modelDigest(m.files) !== m.digest) return defect(`the digest of the model "${m.name}" does not stand for the files it names`);
      const was = filled.get(m.place);
      if (was !== undefined && was.digest !== m.digest) return defect(`"${m.name}" (${m.digest}) stands where the log named "${was.name}" (${was.digest}), and no replacement is recorded`);
      filled.set(m.place, m);
    }
    for (const [place, was] of filled) if (!places.has(place)) return defect(`the log named "${was.name}" in ${place}'s place, and nothing stands there`);
  }
  return { asked };
}
