/**
 * Whether what an agent says it had foreseen to be silent was, read from the log
 * (protocol v0.4.1 §6.4: "unless silence is what was predicted; then silence matches").
 * A silence foreseen leaves no scar. So an agent that only said so, of what in truth
 * went against it, would show none where it failed; and that it said so stands in the
 * log to be held against what else stands there.
 *
 * - Such a line says that nothing failed, and in its cycle the thing neither returned nor
 *   is said to have been absent against expectation; where it names the cast that foresaw it, that one was
 *   cast of the thing, earlier, and predicted silence.
 * - What a seal says was found silent is there by its record: a scar of an absence, or
 *   such a line, of that thing and that cycle; and no such line is left out of its seal,
 *   for the mind learns from the seal what happened.
 *
 * That the data named as the expectation had entered is asked with every other's (C6).
 * Whether an agent foresees silence too readily, the log shows by the returns that
 * went against it: each is a mismatch.
 */

import type { LogRecord } from "../store/resist-event.js";

export interface ForeseenSilencesReading {
  /** Whether any silence is said to have been foreseen, or a seal says what was found silent. */
  readonly asked: boolean;
  /** The first thing that does not stand, with the record it was found at. */
  readonly defect?: string;
}

export function readForeseenSilences(records: readonly LogRecord[]): ForeseenSilencesReading {
  let asked = false;
  /** The lines of this cycle, by their place, and what is said in it to have been absent. */
  let lines = new Map<number, string>();
  let absent = new Set<string>();
  for (const [seq, r] of records.entries()) {
    const defect = (what: string): ForeseenSilencesReading => ({ asked: true, defect: `record #${seq}: ${what}` });
    if (r.kind === "gap" || r.kind === "recovery") [lines, absent] = [new Map(), new Set()];
    if (r.kind !== "activity") continue;
    if (r.activityKind === "resistance-reading" && r.mismatchKind === "absence") absent.add(r.entity);
    if (r.activityKind === "expectation" && r.silence === true) {
      asked = true;
      if (r.delta !== 0 || r.unforeseen === true) return defect(`the silence of ${r.entity} is said to have been foreseen, and the line says that it failed, or that nothing was expected`);
      if (r.cast !== undefined) {
        const c = r.cast < seq ? records[r.cast] : undefined;
        if (c?.kind !== "activity" || c.activityKind !== "cast" || c.of !== r.entity || c.predicted !== "none") return defect(`the silence of ${r.entity} is said to have been foreseen by #${r.cast}, which cast no such thing`);
      }
      lines.set(seq, r.entity);
    }
    if (r.activityKind !== "cycle-seal") continue;
    const { cycle, observed, silent = [] } = r.activity;
    for (const of of lines.values()) {
      if (observed.includes(of) || absent.has(of)) return defect(`at cycle ${cycle} the silence of ${of} is said to have been foreseen, and it ${observed.includes(of) ? "returned" : "is said to have been absent against what was expected"}`);
    }
    for (const s of silent) {
      asked = true;
      const scar = s.scar !== undefined ? records[s.scar] : undefined;
      const stands = s.foreseen !== undefined ? lines.delete(s.foreseen) && records[s.foreseen]!.kind === "activity" && (records[s.foreseen] as { readonly entity?: string }).entity === s.entity : scar?.kind === "scar" && scar.anchor.cycle === cycle && scar.event.mismatch_kind === "absence";
      if (!stands) return defect(`at cycle ${cycle} ${s.entity} is said to have been found silent, by #${s.scar ?? s.foreseen}, which is no record of it`);
    }
    const [left] = lines.values();
    if (left !== undefined) return defect(`at cycle ${cycle} the silence of ${left} is said to have been foreseen, and the cycle's seal does not name it among what it found silent`);
    [lines, absent] = [new Map(), new Set()];
  }
  return { asked };
}
