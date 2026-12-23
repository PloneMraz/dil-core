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
 */

import type { HostDatum } from "../store/tagging-gate.js";
import type { AgencyTag, Signal } from "./types.js";

/** The channel the body's reports come by. */
export const BODY_CHANNEL = "own-body";

/** One act as the body reported it, with the datum the report is and whose act T2 told it to be. */
export interface ReportedAct {
  readonly datum: string;
  readonly act: unknown;
  readonly agency: AgencyTag;
}

/** Whether a report is of what the mind did, or not yet known to be another's: no return, and nothing resisted in it. */
export const isNoReturn = ({ agency }: ReportedAct): boolean => agency === "SELF_WRITTEN" || agency === "UNDECIDED";

/** What a report is of: the effector the act names, and what was done by it; an act that names none, whole. */
export function reportOf(act: unknown): { readonly entity: string; readonly value: unknown } {
  const a = act as { readonly by?: unknown; readonly do?: unknown };
  return typeof a === "object" && typeof a.by === "string" && "do" in a ? { entity: `body:${a.by}`, value: a.do } : { entity: "body", value: act };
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

/** What a list of acts lacks, or null: that nothing was done is said by leaving it out, never by an act that is null. */
export function actsDefect(acts: unknown): string | null {
  if (acts === undefined) return null;
  if (!Array.isArray(acts)) return "the acts the body reports are not a list";
  for (const act of acts as readonly unknown[]) {
    const { value } = act === null || act === undefined ? { value: null } : reportOf(act);
    if (value === null || JSON.stringify(value) === undefined) return "the body reports as an act what cannot be written down, or null, which stands for doing nothing";
  }
  return null;
}
