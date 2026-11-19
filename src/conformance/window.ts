/**
 * The guardian's window (protocol v0.4.0 §11, "The guardian";
 * proposed by Plone's personal AI, approved by Plone, 2026-11-15), read from the `[event]` log alone.
 *
 * The window is open while a guardian stands and its signature alone orders a
 * recovery: no delegate holds a key to the backup, or the agent has not
 * required that several open it together. In it nothing in the protocol
 * protects the agent from its guardian; what the protocol keeps is the record.
 * This reads how long the window stood, so that a third party can see it.
 *
 * It is described, not judged: the protocol does not require an agent to name a
 * delegate, so a long window is no breach, and no verdict hangs on it.
 *
 * Read along the log as it was written. A recovery returns the system to an
 * earlier place, and the rights the abandoned stretch gave are read here as
 * they were recorded: the figure is of the log, not of a line through it.
 */

import { ownActionOf } from "../loop/decisions.js";
import { recordTime, type LogRecord } from "../store/resist-event.js";

/** One stretch of the log in which the window stood open. */
export interface WindowStretch {
  /** The place of the record at which it opened. */
  readonly from: number;
  /** The place of the record at which it closed; null where the log ends with it open. */
  readonly to: number | null;
  /** Who stood as guardian when it opened. */
  readonly guardian: string;
  /** The cycles that closed within it. */
  readonly cycles: number;
  /** From the time of the record that opened it to the time of the one that closed it, or of the log's last. */
  readonly ms: number;
  /** The gaps within it: the loop did not run, and what was read from the disk then left no record (§9 *The gap*). */
  readonly gaps: number;
  /** The length of those gaps together. */
  readonly gapMs: number;
  /** What the agent asked to be provided with, within it (emissions of `request`). */
  readonly requests: number;
  /** Of those, the ones the host carried to no one: it had no way to carry a request. */
  readonly uncarried: number;
  /** The askings whose wait passed within it with no word that anything was provided: each an absence, and a scar (§6.4, §9). */
  readonly unanswered: number;
}

export interface GuardianWindowReport {
  readonly stretches: readonly WindowStretch[];
  /** Whether the log ends with the window open. */
  readonly open: boolean;
}

export function measureGuardianWindow(records: readonly LogRecord[]): GuardianWindowReport {
  const stretches: WindowStretch[] = [];
  let guardian: { name: string; publicKey: string; identity?: string } | undefined;
  const refused = new Set<string>();
  const delegates = new Map<string, { until?: number }>();
  let together = 1;
  let open: { from: number; guardian: string; t: number; cycles: number; gaps: number; gapMs: number; requests: number; uncarried: number; unanswered: number } | null = null;
  let lastT = 0;

  const standing = (): boolean =>
    guardian !== undefined && !refused.has(guardian.publicKey) && !(guardian.identity !== undefined && refused.has(guardian.identity));
  const isOpen = (t: number): boolean =>
    standing() && (together < 2 || ![...delegates.values()].some((d) => d.until === undefined || t < d.until));
  const close = (to: number | null, t: number): void => {
    if (open === null) return;
    const { from, guardian: g, t: since, ...rest } = open;
    stretches.push({ from, to, guardian: g, ms: Math.max(0, t - since), ...rest });
    open = null;
  };

  records.forEach((r, seq) => {
    const t = recordTime(r);
    lastT = t;
    // What happened within the window, before the record changes who stands.
    if (open !== null) {
      if (r.kind === "gap") {
        open.gaps += 1;
        open.gapMs += Math.max(0, r.startedAt - r.lastAt);
      } else if (r.kind === "activity" && r.activityKind === "cycle-seal") open.cycles += 1;
      else if (r.kind === "activity" && r.activityKind === "emission" && ownActionOf(r.action)?.kind === "request") open.requests += 1;
      else if (r.kind === "scar" && r.event.mismatch_kind === "absence" && String((r.event.expected as { of?: unknown } | null)?.of ?? "").startsWith("provision:")) open.unanswered += 1;
      else if (r.kind === "activity" && r.activityKind === "entry" && String((r.datum.payload as { entity?: unknown } | null)?.entity ?? "").startsWith("refused:request:")) open.uncarried += 1;
    }
    if (r.kind === "manifest" || r.kind === "gap") {
      const g = r.guardian;
      guardian = g !== undefined ? { name: g.name, publicKey: g.publicKey, ...(g.identity !== undefined ? { identity: g.identity.digest } : {}) } : undefined;
    } else if (r.kind === "refused") {
      refused.add(r.publicKey);
      if (r.identity !== undefined) refused.add(r.identity);
    } else if (r.kind === "reacceptance") {
      refused.delete(r.publicKey);
      if (r.identity !== undefined) refused.delete(r.identity);
    } else if (r.kind === "delegation") {
      // Named, it holds no key until it confirms (Plone, 2026-11-19).
      if (r.withdrawn) delegates.delete(r.name);
    } else if (r.kind === "delegate-answer") {
      const of = records[r.naming];
      if (r.answer === "confirm" && of?.kind === "delegation" && of.name === r.name) {
        if (!of.may.includes("recover") || of.boxPublicKey === undefined) delegates.delete(r.name);
        else delegates.set(r.name, of.until !== undefined ? { until: of.until } : {});
      } else if (r.answer === "resign") delegates.delete(r.name);
    } else if (r.kind === "together") together = r.count;

    const now = isOpen(t);
    // Another person in the position: one stretch ends and another begins.
    if (open !== null && (!now || open.guardian !== guardian!.name)) close(seq, t);
    if (open === null && now) open = { from: seq, guardian: guardian!.name, t, cycles: 0, gaps: 0, gapMs: 0, requests: 0, uncarried: 0, unanswered: 0 };
  });
  const stillOpen = open !== null;
  close(null, lastT);
  return { stretches, open: stillOpen };
}
