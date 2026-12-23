/**
 * Whether what the agent holds that it did, its body reported, read from the log
 * (protocol v0.4.1 §4, §6.6, "What the agent did is among what it met"; Plone,
 * 2026-12-23). The mind learns from these reports, so one that never came in as a
 * datum, or was not told whose act it was, would teach it from nothing.
 *
 * Every report a seal names entered in that cycle, on the body's channel, and holds
 * the act the seal says; every one that entered is in its cycle's seal, with whose act
 * T2 told it to be; and each names an effector the host had declared. Whether one said
 * to be the agent's own was commanded is asked in agency.ts. An act commanded and not
 * reported is no defect here: it was not done, or the host does not say so, and the
 * log cannot tell the two apart.
 */

import { BODY_CHANNEL, effectorOf, reportOf } from "../loop/acts.js";
import { jsonEqual } from "../loop/layers/t2.js";
import type { EffectorDeclared, LogRecord } from "../store/resist-event.js";

/** The first thing that does not stand, with the record it was found at. `asked`: whether the body reported anything. */
export function readOwnActs(records: readonly LogRecord[]): { readonly asked: boolean; readonly defect?: string } {
  let asked = false;
  /** What the host declared; undefined where no start is in the log to say. */
  let effectors: readonly EffectorDeclared[] | undefined;
  let entered = new Map<string, unknown>();
  for (const [seq, r] of records.entries()) {
    if (r.kind === "manifest" || r.kind === "gap") effectors = r.effectors ?? [];
    if (r.kind === "gap" || r.kind === "recovery") entered = new Map();
    if (r.kind !== "activity") continue;
    if (r.activityKind === "entry" && r.datum.open.source === BODY_CHANNEL && r.datum.open.domain === "body") entered.set(r.datumId, r.datum.payload);
    if (r.activityKind !== "cycle-seal") continue;
    const defect = (what: string) => ({ asked: true, defect: `record #${seq}: at cycle ${r.activity.cycle} ${what}` });
    for (const { value, datum } of r.activity.changes ?? []) {
      if (datum === undefined) continue;
      asked = true;
      const by = effectorOf(value);
      if (!entered.has(datum)) return defect(`an act is said to be reported by ${datum}, which did not enter in that cycle as a report of the body's`);
      if (!jsonEqual(entered.get(datum), reportOf(value))) return defect(`the report ${datum} is said to be of another act than it is`);
      if (effectors !== undefined && !effectors.some((e) => e.id === by)) return defect(`the body reports an act by ${by ?? "no effector"}, which the host had not declared`);
      entered.delete(datum);
    }
    const [untold] = entered.keys();
    if (untold !== undefined) return defect(`the body reported ${untold}, and whose act it was is not said`);
    entered = new Map();
  }
  return { asked };
}
