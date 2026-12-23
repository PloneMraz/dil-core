/**
 * Whether every change was told to be whose it is, read from the log (protocol
 * v0.4.1 §5 INV-6, §6.4 *Agency closure*; Plone, 2026-12-23). Each cycle's seal says
 * what T2 made of each change; the emissions and the body's reactions are records of
 * their own, so a third party can set the two side by side.
 *
 * - Once a change was decided, none is left UNDECIDED.
 * - A change that is what the agent emitted the cycle before is the agent's.
 * - One said to be the agent's was emitted, or written; one said to be the body's was
 *   reported as its reaction.
 *
 * The last two are asked only where the implementation matches by the law it declares
 * (`AGENCY_MATCH`): how a deployment that sets its own matches, the log does not show.
 * What was in flight across a stop or a recovery is not judged by the second. The
 * action the host began with is in no record, so the third is not asked while T2 may
 * still hold it: until twice the window has been emitted since, which is all T2 keeps.
 */

import { AGENCY_MATCH } from "../loop/decisions.js";
import { isOfEmission, isStoreEcho, jsonEqual } from "../loop/layers/t2.js";
import type { LogRecord } from "../store/resist-event.js";

const under = (x: unknown, ...path: readonly string[]): unknown => path.reduce<unknown>((o, k) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), x);

/** `asked`: whether any seal says what became of a change. */
export function readAgency(records: readonly LogRecord[]): { readonly asked: boolean; readonly defect?: string } {
  let asked = false;
  let decided = false;
  let declared = false;
  let window = 0;
  /** How many emissions T2 has kept since it may last have held one that no record shows. */
  let kept = 0;
  /** The same, as the cycle being read began: what a cycle emits, T2 reads at the next. */
  let keptBefore = 0;
  const emitted: unknown[] = [];
  const reacted: unknown[] = [];
  const written = new Set<string>();
  /** What the cycle before emitted; null where that is not known. */
  let before: readonly unknown[] | null = null;
  let now: unknown[] = [];

  for (const [seq, r] of records.entries()) {
    if (r.kind === "manifest" || r.kind === "law") {
      declared = under(r.decisions, "tagB_layers", "AGENCY_MATCH") === AGENCY_MATCH;
      window = Number(under(r.decisions, "tagB_thresholds", "MATCHING_WINDOW") ?? 0);
    }
    if (r.kind === "gap") {
      if (r.inEffect?.AGENCY_MATCH !== undefined) declared = r.inEffect.AGENCY_MATCH === AGENCY_MATCH;
      if (r.inEffect?.MATCHING_WINDOW !== undefined) window = Number(r.inEffect.MATCHING_WINDOW);
    }
    if (r.kind === "gap" || r.kind === "recovery") {
      [before, now, decided, kept, keptBefore] = [null, [], false, 0, 0];
      continue;
    }
    if (r.kind !== "activity") continue;
    if (r.activityKind === "emission" && r.withheld !== true) {
      emitted.push(r.action);
      now.push(r.action);
      if (!isStoreEcho(r.action)) kept += 1;
    } else if (r.activityKind === "reaction") reacted.push(r.action);
    else if (r.activityKind === "entry" || r.activityKind === "revision") written.add(r.datumId);
    else if (r.activityKind === "cycle-seal") {
      for (const { id, value, agency } of r.activity.changes ?? []) {
        asked = true;
        const defect = (what: string) => ({ asked, defect: `record #${seq}: the change of ${id} at cycle ${r.activity.cycle} ${what}` });
        if (agency === "UNDECIDED") {
          if (decided) return defect("was left UNDECIDED after others had been decided");
          continue;
        }
        decided = true;
        if (!declared) continue;
        const write = under(value, "kind") === "write" ? under(value, "datum") : undefined;
        const own = typeof write === "string" ? written.has(write) : emitted.some((a) => isOfEmission(a, value));
        if (agency !== "SELF_WRITTEN" && before?.some((a) => isOfEmission(a, value)) === true) return defect(`is what the agent emitted the cycle before, and is said to be ${agency}`);
        if (agency === "SELF_WRITTEN" && !own && keptBefore >= window * 2) return defect("is said to be the agent's own, and the log shows no emission or write it could be");
        if (agency === "HOST_REACTED" && !reacted.some((a) => jsonEqual(a, value))) return defect("is said to be the body's, and the log shows no reaction it could be");
      }
      [before, now, keptBefore] = [now, [], kept];
    }
  }
  return { asked };
}
