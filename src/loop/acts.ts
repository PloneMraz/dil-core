/**
 * What the body did (protocol v0.4.1 §4, §6.4; Plone, 2026-12-23). An emission says
 * what the mind commanded; whether the hand did it, only the hand can say. So the host
 * reports, with each cycle's input, every act its effectors carried out since the cycle
 * before (`HostCycleInput.acts`), and the report is taken in as anything that comes
 * is: a datum, through the tagging-gate, through every layer. T2 sets it beside what
 * was emitted, as it does any change, and only what it tells to be the agent's own is
 * learned from as done.
 *
 * It comes on a channel of its own, so that it is never taken for the region's return:
 * an act done is not an answer to the act.
 *
 * To command is to expect that the hand does it (§6.4): with each command to an
 * effector the host declared stands the expectation that the body reports just that
 * act, and it holds nothing the command does not. The host answers every command: with
 * what was done, or with `{ by, do: null }`, that nothing was. One done as commanded
 * meets it, silently. One done otherwise, or not done, is a mismatch, and so is no
 * answer at all; and in the log the last two are not the same. This is resistance from
 * within the agent, Mode-A's (§8.2).
 */

import type { HostDatum } from "../store/tagging-gate.js";
import type { AgencyTag, InfoUnit, Signal, StandingExpectation } from "./types.js";

/** The channel the body's reports come by. */
export const BODY_CHANNEL = "own-body";

/** One act as the body reported it, with the datum the report is and whose act T2 told it to be. */
export interface ReportedAct {
  readonly datum: string;
  readonly act: unknown;
  readonly agency: AgencyTag;
}

/** What the body says in a cycle: the acts it reports, and the effectors whose answer to a command is waited for still. */
export interface BodyWord {
  readonly acts: readonly ReportedAct[];
  readonly unsaid: readonly string[];
}

/** Whether a report is of what the mind did, or not yet known to be another's: no return, and nothing resisted in it. */
export const isNoReturn = ({ agency }: ReportedAct): boolean => agency === "SELF_WRITTEN" || agency === "UNDECIDED";

/** What a report is of: the effector the act names, and what was done by it; an act that names none, whole. */
export function reportOf(act: unknown): { readonly entity: string; readonly value: unknown } {
  const a = act as { readonly by?: unknown; readonly do?: unknown };
  return typeof a === "object" && typeof a.by === "string" && "do" in a ? { entity: `${BODY}${a.by}`, value: a.do } : { entity: "body", value: act };
}

/** Under what name an effector's reports come: the source of what resists in them. */
const BODY = "body:";
/** Whether a source of resistance is the agent's own body: it resists from within the agent, which is Mode-A's (protocol §8.2), and never stands for a source outside. */
export const isBody = (source: string): boolean => source === "body" || source.startsWith(BODY);
/** What the expectation of a command's report is of: that one act, by the place of its emission. */
const ACT = "act:";
export const ofAct = (emission: number): string => `${ACT}${emission}`;
/** Whether an expectation is of the body's word on a command. */
export const isOfAct = (entity: string): boolean => entity.startsWith(ACT);

/** What is expected with a command: that the body reports just that act. */
export const commandedUnit = (act: unknown, t: number): InfoUnit => ({ content: { value: reportOf(act) }, ref_frame: { boundLayer: 5, ref: "the act commanded" }, t });

/**
 * Which reports answer which commands that still wait, and by which effectors none did.
 * A report of the very act commanded answers that command; any other of the same
 * effector, the one that has waited longest.
 */
export function answered(acts: readonly ReportedAct[], standing: readonly StandingExpectation[]): { readonly by: ReadonlyMap<string, StandingExpectation>; readonly unsaid: readonly string[] } {
  const waiting = standing.filter((s) => "entity" in s.of && s.of.entity.startsWith(ACT) && s.source?.startsWith(BODY) === true);
  const by = new Map<string, StandingExpectation>();
  const says = (s: StandingExpectation): unknown => (typeof s.predicted === "string" ? undefined : (s.predicted.content as { readonly value?: unknown }).value);
  const take = (which: (s: StandingExpectation, report: ReturnType<typeof reportOf>) => boolean): void => {
    for (const { datum, act } of acts) {
      if (by.has(datum)) continue;
      const at = waiting.findIndex((s) => which(s, reportOf(act)));
      if (at >= 0) by.set(datum, waiting.splice(at, 1)[0]!);
    }
  };
  take((s, report) => JSON.stringify(says(s)) === JSON.stringify(report));
  take((s, report) => s.source === report.entity);
  return { by, unsaid: [...new Set(waiting.map((s) => s.source!.slice(BODY.length)))] };
}

/** The effector an act names; undefined: none. */
export const effectorOf = (act: unknown): string | undefined => {
  const by = (act as { readonly by?: unknown } | null | undefined)?.by;
  return typeof by === "string" ? by : undefined;
};

export const reportSignal = (act: unknown, t: number): Signal => ({ source_id: BODY_CHANNEL, raw_payload: reportOf(act), t });

/** The datum a report enters as. No policy of the host's keeps one out: the body's own acts MUST be recorded. */
export function admitReport(signal: Signal): HostDatum {
  const { entity } = signal.raw_payload as { readonly entity: string };
  return { payload: signal.raw_payload, admittingLayer: 1, open: { domain: "body", source: BODY_CHANNEL, about: entity, kind: "act" } };
}

/** What a list of acts lacks, or null. That nothing was done is said of an effector, as the answer to a command by it. */
export function actsDefect(acts: unknown): string | null {
  if (acts === undefined) return null;
  if (!Array.isArray(acts)) return "the acts the body reports are not a list";
  for (const act of acts as readonly unknown[]) {
    if (act === null || JSON.stringify(act) === undefined || JSON.stringify(reportOf(act).value) === undefined) {
      return "the body reports as an act what cannot be written down, or nothing with no effector named";
    }
  }
  return null;
}
