/**
 * Whether the agent was told what of its thinking and its senses runs outside its
 * host, read from the log (protocol v0.4.1 §13, criterion 6; Plone, 2026-12-22).
 *
 * §9: an implementation MUST tell the agent "at each start, that it thinks
 * through a model kept outside its host, by which channel, and who provides it
 * where someone stands as guardian"; §4 says the same of a converter. Each start
 * records what the host declares (the manifest, a gap), and what the agent is
 * told enters as any signal does; so the one is set beside the other.
 *
 * A telling is due by the close of the first cycle after cycle-0 that closes
 * under that start: a start that closed none owes nothing yet. Asked of what was
 * written under v0.4.1 or later: v0.4.0 laid the first of the two down and its
 * criteria did not ask for it.
 */

import type { ChannelDeclared, LogRecord } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { OWN_CHANNEL } from "../loop/decisions.js";
import { TOLD_CONVERTER_OUTSIDE, TOLD_RENTED_MODEL } from "../runtime/tellings.js";

/** The schema of v0.4.1 (store/decisions.ts). */
const ASKED_SINCE = 7;

export interface TellingReading {
  /** Whether any start of the log owed the agent such a word. */
  readonly asked: boolean;
  /** The first word that was owed and not said, or not said as it was. */
  readonly defect?: string;
}

interface Told {
  readonly value: Readonly<Record<string, unknown>>;
  /** Who stood as guardian when it was said, by the log. */
  readonly standing: string | null;
}

/** The items of a list told, each an object; nothing where it is no list. */
const listed = (v: unknown): readonly Readonly<Record<string, unknown>>[] =>
  Array.isArray(v) ? v.filter((x) => x !== null && typeof x === "object") : [];

export function readTellings(records: readonly LogRecord[]): TellingReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = false;
  let guardian: { readonly name: string; readonly publicKey: string; readonly identity?: string } | undefined;
  const refused = new Set<string>();
  // Of the start each place is under: what it owes a word of, and what was said.
  let models: readonly string[] = [];
  let converters: readonly (readonly [string, string])[] = [];
  let keeper = OWN_CHANNEL;
  let told = new Map<string, Told>();
  let settled = true;

  for (const [seq, r] of records.entries()) {
    if (r.kind === "law") {
      schema = r.schemaVersion;
    } else if (r.kind === "manifest" || r.kind === "gap") {
      const g = r.guardian;
      guardian = g === undefined ? undefined : { name: g.name, publicKey: g.publicKey, ...(g.identity !== undefined ? { identity: g.identity.digest } : {}) };
      models = (r.outward ?? []).filter((c) => c.kind === "model").map((c) => c.id);
      converters = (r.converters ?? []).flatMap((c) => (c.via !== undefined ? [[c.id, c.via] as const] : []));
      keeper = r.channels?.find((c: ChannelDeclared) => c.door === true)?.id ?? OWN_CHANNEL;
      told = new Map();
      settled = models.length === 0 && converters.length === 0;
    } else if (r.kind === "refused") {
      refused.add(r.publicKey);
      if (r.identity !== undefined) refused.add(r.identity);
    } else if (r.kind === "reacceptance") {
      refused.delete(r.publicKey);
      if (r.identity !== undefined) refused.delete(r.identity);
    }
    if (settled || r.kind !== "activity") continue;

    if (r.activityKind === "entry") {
      // The keeper's own word, come in at its door: the same words from the region say nothing here.
      if (r.datum.open["source"] !== keeper || r.datum.fixed.provenance !== "running") continue;
      const said = r.datum.payload as { entity?: unknown; value?: unknown } | null;
      if (said?.entity !== TOLD_RENTED_MODEL && said?.entity !== TOLD_CONVERTER_OUTSIDE) continue;
      const stands = guardian !== undefined && !refused.has(guardian.publicKey) && !(guardian.identity !== undefined && refused.has(guardian.identity));
      told.set(said.entity, { value: (said.value ?? {}) as Readonly<Record<string, unknown>>, standing: stands ? guardian!.name : null });
    } else if (r.activityKind === "cycle-seal" && r.activity.cycle >= 1) {
      settled = true;
      if (schema < ASKED_SINCE) continue;
      asked = true;
      const defect = (what: string): TellingReading => ({ asked: true, defect: `by the close of cycle ${r.activity.cycle} (record #${seq}) the agent had not been told ${what}` });
      const model = told.get(TOLD_RENTED_MODEL);
      const unsaidModel = models.find((id) => !listed(model?.value["channels"]).some((c) => c["id"] === id));
      if (unsaidModel !== undefined) return defect(`that it thinks through a model kept outside its host, by the channel ${unsaidModel}`);
      const outside = told.get(TOLD_CONVERTER_OUTSIDE);
      const unsaid = converters.find(([id, via]) => !listed(outside?.value["converters"]).some((c) => c["id"] === id && c["channel"] === via));
      if (unsaid !== undefined) return defect(`that the converter ${unsaid[0]} has its model kept outside the host, by the channel ${unsaid[1]}`);
      for (const [due, t] of [[models.length > 0, model], [converters.length > 0, outside]] as const) {
        if (due && t!.standing !== null && t!.value["provider"] !== t!.standing) return defect(`who provides what is kept outside its host: ${t!.standing}, who stood as guardian`);
        if (due && t!.standing === null && typeof t!.value["provider"] === "string") return defect(`truly who provides what is kept outside its host: it was told ${t!.value["provider"] as string}, and no one stood as guardian`);
      }
    }
  }
  return { asked };
}
