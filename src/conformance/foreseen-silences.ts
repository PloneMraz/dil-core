/**
 * Whether the silences an agent says went against nothing did not, read from the log
 * (protocol v0.4.1 §6.4: a silence is a mismatch where a return was expected, matches where
 * silence was, and is neither where nothing was). One foreseen, or unforeseen, leaves no
 * scar. So an agent that only said so, of what in truth went against it, would show none where
 * it failed; and that it said so stands in the log to be held against what else stands there.
 *
 * - Such a line says that nothing failed, and in its cycle the thing neither returned nor
 *   is said to have been absent against expectation; where it names the cast that foresaw it, that one was
 *   cast of the thing, earlier, and predicted silence. Of an action's least expectation, that something
 *   returns, it may be said only where silence was foreseen of something in that cycle, and of
 *   nothing that was silent anything else.
 * - What a seal says was found silent is there by its record: a scar of an absence, or
 *   such a line, of that thing and that cycle; and no such line is left out of its seal,
 *   for the mind learns from the seal what happened.
 *
 * One still waited for (`awaited`) was expected to come, and has not failed, since what that was concluded from still stands;
 * it names the data it rests on. An agent that said so of everything would show no absence, and that it goes on saying so, by which data, is what the log shows of it.
 *
 * That the data named as the expectation had entered is asked with every other's (C6).
 * Whether an agent foresees silence too readily, the log shows by the returns that
 * went against it: each is a mismatch. Whether it expects nothing where it had learned what
 * to expect, the line shows by naming what had spoken (`unconcluded`).
 */

import { silentAt, type ExpectationActivity, type LogRecord } from "../store/resist-event.js";

export interface ForeseenSilencesReading {
  /** Whether any silence is said to have been no mismatch, or a seal says what was found silent. */
  readonly asked: boolean;
  /** The first thing that does not stand, with the record it was found at. */
  readonly defect?: string;
}

const isWay = (l: ExpectationActivity): boolean => l.entity.startsWith("way:");
const kindOf = (l: ExpectationActivity): string => (l.unforeseen === true ? "unforeseen" : l.awaited === true ? "awaited" : "foreseen");

export function readForeseenSilences(records: readonly LogRecord[]): ForeseenSilencesReading {
  let asked = false;
  /** The lines of this cycle, by their place, and what is said in it to have been absent. */
  let lines = new Map<number, ExpectationActivity>();
  let absent = new Set<string>();
  for (const [seq, r] of records.entries()) {
    const defect = (what: string): ForeseenSilencesReading => ({ asked: true, defect: `record #${seq}: ${what}` });
    if (r.kind === "gap" || r.kind === "recovery") [lines, absent] = [new Map(), new Set()];
    if (r.kind !== "activity") continue;
    if (r.activityKind === "resistance-reading" && r.mismatchKind === "absence") absent.add(r.entity);
    if (r.activityKind === "expectation" && r.silence === true) {
      asked = true;
      if (r.delta !== 0) return defect(`the silence of ${r.entity} is said to have been ${kindOf(r)}, and the line says that it failed`);
      if (r.cast !== undefined) {
        const c = r.cast < seq ? records[r.cast] : undefined;
        if (c?.kind !== "activity" || c.activityKind !== "cast" || c.of !== r.entity || c.predicted !== (isWay(r) ? "any" : "none")) return defect(`the silence of ${r.entity} is said to have been foreseen by #${r.cast}, which cast no such thing`);
      }
      if (isWay(r) && r.cast === undefined) return defect(`the silence of ${r.entity} is said to have been ${kindOf(r)}, by no cast`);
      lines.set(seq, r);
    }
    if (r.activityKind !== "cycle-seal") continue;
    const { cycle, observed, silent = [] } = r.activity;
    const things = [...lines.values()].filter((l) => !isWay(l));
    if (things.length < lines.size && ([...absent].some((of) => !of.startsWith("way:")) || things.length === 0 || things.some((l) => kindOf(l) !== "foreseen"))) {
      return defect(`at cycle ${cycle} it is said to have been foreseen that nothing at all would come, and of what was silent not all was`);
    }
    for (const l of lines.values()) {
      const of = l.entity;
      if (observed.includes(of) || absent.has(of)) return defect(`at cycle ${cycle} the silence of ${of} is said to have been ${kindOf(l)}, and it ${observed.includes(of) ? "returned" : "is said to have been absent against what was expected"}`);
    }
    for (const s of silent) {
      asked = true;
      const at = silentAt(s);
      const scar = records[at];
      const l = lines.get(at);
      const stands = s.scar !== undefined ? scar?.kind === "scar" && scar.anchor.cycle === cycle && scar.event.mismatch_kind === "absence" : l?.entity === s.entity && kindOf(l) === (s.unforeseen !== undefined ? "unforeseen" : s.awaited !== undefined ? "awaited" : "foreseen");
      if (!stands) return defect(`at cycle ${cycle} ${s.entity} is said to have been found silent, by #${at}, which is no record of it`);
      lines.delete(at);
    }
    const [left] = lines.values();
    if (left !== undefined) return defect(`at cycle ${cycle} the silence of ${left.entity} is said to have been ${kindOf(left)}, and the cycle's seal does not name it among what it found silent`);
    [lines, absent] = [new Map(), new Set()];
  }
  return { asked };
}
