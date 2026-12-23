/**
 * Whether what a cycle's seal says the mind did, it did, read from the log
 * (protocol v0.4.1 §6.6, "What the agent did is among what it met"; Plone,
 * 2026-12-23). The mind learns from the seal, so an act named there that never
 * reached the region would teach it from what did not happen.
 *
 * Each act names its emission: of the same cycle, T5's, for the region, not
 * withheld, and the same act. That an act was left out of a seal is not asked
 * here: the emission is in the log all the same, and a log written before the
 * seals said this has none.
 */

import { isDeepStrictEqual } from "node:util";

import { ownActionOf } from "../loop/decisions.js";
import { testedAct } from "../loop/layers/t5.js";
import type { LogRecord } from "../store/resist-event.js";

/** The first thing that does not stand, with the record it was found at; null: nothing. `asked`: whether any seal says what was done. */
export function readOwnActs(records: readonly LogRecord[]): { readonly asked: boolean; readonly defect?: string } {
  let asked = false;
  for (const [seq, r] of records.entries()) {
    if (r.kind !== "activity" || r.activityKind !== "cycle-seal") continue;
    for (const { act, emission } of r.activity.did ?? []) {
      asked = true;
      const e = records[emission];
      const defect = (what: string) => ({ asked, defect: `record #${seq}: the seal of cycle ${r.activity.cycle} names an act of the mind's, ${what}` });
      if (e === undefined || emission >= seq || e.kind !== "activity" || e.activityKind !== "emission" || e.cycleMark !== r.activity.cycle || e.issuingLayer !== 5) return defect(`and #${emission} is no emission of the mind's in that cycle`);
      if (e.withheld === true || ownActionOf(e.action) !== undefined) return defect(`and the emission #${emission} did not reach the region`);
      if (!isDeepStrictEqual(testedAct(e.action), act)) return defect(`and the emission #${emission} is of another act`);
    }
  }
  return { asked };
}
