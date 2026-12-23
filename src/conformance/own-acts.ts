/**
 * Whether what the agent holds that it did, its body reported, and whether every
 * command was answered or its silence met, read from the log (protocol v0.4.1 §4, §6.4,
 * §6.6; Plone, 2026-12-23). The mind learns from these reports, so one that never came
 * in as a datum, or was not told whose act it was, would teach it from nothing.
 *
 * - Every report a seal names entered in that cycle, on the body's channel, and holds
 *   the act the seal says; every one that entered is in its cycle's seal, with whose act
 *   T2 told it to be; and each names an effector the host had declared.
 * - Every command by such an effector that went out has its expectation, that the body
 *   reports just that act; and once its wait has passed, the log holds the report that
 *   answered it or the absence. So a hand that did nothing, and a body that says
 *   nothing, are told apart. A stretch in which a part was stopped, or the loop was, is
 *   not judged by the wait: it was not counted there.
 *
 * Whether an act said to be the agent's own was commanded is asked in agency.ts.
 */

import { BODY_CHANNEL, effectorOf, ofAct, reportOf } from "../loop/acts.js";
import { ownActionOf } from "../loop/decisions.js";
import { jsonEqual } from "../loop/layers/t2.js";
import { testedAct } from "../loop/layers/t5.js";
import type { EffectorDeclared, LogRecord } from "../store/resist-event.js";

export interface OwnActsReading {
  /** Whether the body reported anything, or was expected to. */
  readonly asked: boolean;
  /** The commands whose expectation the log holds, and those of them the body never answered. */
  readonly commands: number;
  readonly unanswered: number;
  /** The first thing that does not stand, with the record it was found at. */
  readonly defect?: string;
}

export function readOwnActs(records: readonly LogRecord[]): OwnActsReading {
  let asked = false;
  let commands = 0;
  let unanswered = 0;
  /** What the host declared; undefined where no start is in the log to say. */
  let effectors: readonly EffectorDeclared[] | undefined;
  let entered = new Map<string, unknown>();
  /** The commands of this cycle that owe an expectation, by the place of their emission. */
  let commanded = new Map<number, unknown>();
  /** The expectations of a report that stand, by the place of their cast: the act, and the cycle its wait has passed at where that can be told. */
  const waiting = new Map<number, { readonly act: unknown; readonly by?: number }>();
  /** Expectations with commands are held from the first of them on: a log written before has none. */
  let held = false;
  for (const [seq, r] of records.entries()) {
    const defect = (what: string): OwnActsReading => ({ asked: true, commands, unanswered, defect: `record #${seq}: ${what}` });
    if (r.kind === "manifest" || r.kind === "gap") effectors = r.effectors ?? [];
    if (r.kind === "gap" || r.kind === "recovery") {
      [entered, commanded] = [new Map(), new Map()];
      // What waited goes on waiting after a stop, and is not there after a recovery: neither is told by the cycles.
      for (const [cast, w] of waiting) waiting.set(cast, { act: w.act });
    }
    if (r.kind !== "activity") continue;
    if (r.activityKind === "entry" && r.datum.open.source === BODY_CHANNEL && r.datum.open.domain === "body") entered.set(r.datumId, r.datum.payload);
    else if (r.activityKind === "emission" && r.issuingLayer === 5 && r.withheld !== true && ownActionOf(r.action) === undefined) {
      const act = testedAct(r.action);
      if (effectors?.some((e) => e.id === effectorOf(act)) === true && reportOf(act).value !== null) commanded.set(seq, act);
    } else if (r.activityKind === "cast" && r.emission !== undefined && r.of === ofAct(r.emission)) {
      const e = records[r.emission];
      const act = e?.kind === "activity" && e.activityKind === "emission" && e.withheld !== true ? testedAct(e.action) : undefined;
      if (act === undefined || !jsonEqual((r.predicted as { readonly value?: unknown } | null)?.value, reportOf(act))) return defect(`the expectation of a report is not of the act #${r.emission} commanded`);
      [asked, held] = [true, true];
      commands += 1;
      commanded.delete(r.emission);
      waiting.set(seq, { act, ...(r.wait.cycles !== undefined ? { by: r.cycleMark + r.wait.cycles } : {}) });
    } else if (r.activityKind === "resistance-reading" && r.cast !== undefined && waiting.delete(r.cast)) unanswered += 1;
    if (r.activityKind !== "cycle-seal") continue;
    const at = `at cycle ${r.activity.cycle}`;
    for (const { value, datum, cast } of r.activity.changes ?? []) {
      if (datum === undefined) continue;
      asked = true;
      const by = effectorOf(value);
      if (!entered.has(datum)) return defect(`${at} an act is said to be reported by ${datum}, which did not enter in that cycle as a report of the body's`);
      if (!jsonEqual(entered.get(datum), reportOf(value))) return defect(`${at} the report ${datum} is said to be of another act than it is`);
      if (effectors !== undefined && !effectors.some((e) => e.id === by)) return defect(`${at} the body reports an act by ${by ?? "no effector"}, which the host had not declared`);
      entered.delete(datum);
      if (cast === undefined) continue;
      const w = waiting.get(cast);
      if (w === undefined || effectorOf(w.act) !== by) return defect(`${at} the report ${datum} is said to answer #${cast}, which is no command by that effector still waiting`);
      waiting.delete(cast);
    }
    const [untold] = entered.keys();
    if (untold !== undefined) return defect(`${at} the body reported ${untold}, and whose act it was is not said`);
    const [bare] = commanded.keys();
    if (held && bare !== undefined) return defect(`${at} the act #${bare} was commanded, and that the body reports it was not expected`);
    if ((r.activity.stopped ?? []).some((p) => p !== "effector")) for (const [cast, w] of waiting) waiting.set(cast, { act: w.act });
    const late = [...waiting].find(([, w]) => w.by !== undefined && r.activity.cycle >= w.by);
    if (late !== undefined) return defect(`${at} the command #${late[0]} had waited its whole wait, and the log holds neither the body's answer nor its silence`);
    [entered, commanded] = [new Map(), new Map()];
  }
  return { asked, commands, unanswered };
}
