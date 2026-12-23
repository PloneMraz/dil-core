/**
 * T2 — Agency Differentiation (protocol §6.3, §7; stage 4d).
 *
 * Builds the self-written vs environment-pushed distinction by matching what the
 * agent just emitted against the observed change. This is where the self/
 * environment difference is FIRST drawn and the from-within standpoint begins —
 * the crystallization of §7. The self is the consequence of T2 running, not a
 * thing built here; this module makes no claim of self-continuity (forbidden).
 *
 * State accrues across cycles (INV-5): the matching window and the cycle counter
 * accumulate, they are never reloaded. Postcondition (INV-6): once sufficient
 * matching cycles have run (STABILITY_THRESHOLD), nothing leaves UNDECIDED —
 * enforced by assertAgencyClassified on the output.
 *
 * Thresholds MATCHING_WINDOW and STABILITY_THRESHOLD are DECIDE@IMPL tag B,
 * declared in decisions.ts.
 *
 * THE FIELD (INV-7). T2 reads `trust`: how far back an emission is still matched
 * as the cause of a change — the matching window, shifted by trust (the declared
 * window at NEUTRAL). It does not read the stability threshold: once T2 is
 * stable nothing may leave UNDECIDED again (INV-6), and a threshold the field
 * moved could put it back. It votes `alertness` from what only it sees: the share
 * of the changes it classified that the region pushed.
 */

import { assertAgencyClassified } from "../../invariants/guards.js";
import type { LayerSpec, Snapshottable } from "../layer.js";
import type { ActivityEnvironment, AgencyTag } from "../types.js";
import { AGENCY_MATCH, MATCHING_WINDOW, STABILITY_THRESHOLD } from "../decisions.js";
import { ALERTNESS, TRUST, axis, castVotes, rising, share, shiftedCount } from "../field.js";
import { STORE_CHANNEL } from "./t3.js";
import { testedAct } from "./t5.js";

/** What the agent emitted this cycle. */
export interface Emission {
  readonly action: unknown;
}

/** A change observed in the region after the emission. */
export interface ObservedChange {
  readonly id: string;
  readonly value: unknown;
  /** Where the change is an act the body reported (loop/acts.ts): the datum its report is. */
  readonly datum?: string;
}

/** A change with its agency classification. */
export interface TaggedChange {
  readonly change: ObservedChange;
  readonly agency: AgencyTag;
}

export interface T2Input {
  readonly env: ActivityEnvironment;
  /**
   * The action emitted last cycle; null when none reached the region — the
   * effector was stopped, or the mind was and nothing commanded one (v0.4.0
   * §6.5). There is then no action of the agent's own to match a change to.
   */
  readonly emitted: Emission | null;
  readonly changes: readonly ObservedChange[];
  /**
   * The actions layers emitted laterally last cycle (§6.4) — a T3 query, a T5
   * test. The contract says every emission "MUST be readable by T2 at the next
   * cycle as 'the action just emitted'", not only the cycle's committed
   * response; without these, what a query brought back could never be matched
   * to the query, and the agency-gate could not classify it (INV-6).
   */
  readonly lateral?: readonly unknown[];
  /**
   * What the substrate did of itself, as the host reports it this cycle
   * (v0.4.0 §6.5): a change that matches one came from the body — neither
   * the mind's command nor the region's push.
   */
  readonly reactions?: readonly unknown[];
}

export interface T2Output {
  readonly tagged: readonly TaggedChange[];
  /**
   * True on the ONE run where T2 first draws the self/environment distinction —
   * the crystallization of §7 (the from-within standpoint begins). It marks the
   * *act* of distinguishing, not the self's persistence; a resumed T2 (restored
   * with an accrued cyclesRun) has already crystallized and never re-signals.
   */
  readonly crystallized: boolean;
}

export interface T2Options {
  readonly window?: number;
  readonly stabilityThreshold?: number;
  /** How an emitted action is judged to match an observed change's value. */
  readonly matches?: (action: unknown, value: unknown) => boolean;
}

/** Default match: structural equality (`AGENCY_MATCH`, decisions.ts; overridable). */
export function jsonEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Whether a change is what an emission did. A test of T5's carries what the mind
 * commanded (§6.4), and what the host was handed, and reports, is the command:
 * either form is the agent's own act.
 */
export function isOfEmission(action: unknown, value: unknown, matches: (action: unknown, value: unknown) => boolean = jsonEqual): boolean {
  const act = testedAct(action);
  return matches(action, value) || (act !== undefined && matches(act, value));
}

/**
 * A change that is the echo of the agent's own store: a query to it answered
 * (its value the query, on the store's channel) or a datum the agent wrote coming
 * back (its value the write).
 */
export function isStoreEcho(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  const v = value as { kind?: unknown; channel?: unknown };
  return (v.kind === "query" && v.channel === STORE_CHANNEL) || v.kind === "write";
}

export function createT2(opts: T2Options = {}): LayerSpec<T2Input, T2Output> & Snapshottable {
  const window = opts.window ?? MATCHING_WINDOW;
  const stability = opts.stabilityThreshold ?? STABILITY_THRESHOLD;
  const matches = opts.matches ?? jsonEqual;

  // Accruing state (INV-5): accumulated, never reloaded.
  const recentEmissions: unknown[] = [];
  const recentReactions: unknown[] = [];
  let cyclesRun = 0;

  return {
    index: 2,
    consumes: [1],
    inEffect: { MATCHING_WINDOW: window, STABILITY_THRESHOLD: stability, AGENCY_MATCH: opts.matches === undefined ? AGENCY_MATCH : "the deployment's own" },
    // §9 snapshot surface (recovery-only restore; see Snapshottable).
    snapshot: () => ({ recentEmissions: [...recentEmissions], recentReactions: [...recentReactions], cyclesRun }),
    restore(state: unknown): void {
      const s = state as { recentEmissions: unknown[]; recentReactions?: unknown[]; cyclesRun: number };
      recentEmissions.length = 0;
      recentEmissions.push(...s.recentEmissions);
      recentReactions.length = 0;
      recentReactions.push(...(s.recentReactions ?? []));
      cyclesRun = s.cyclesRun;
    },
    process(input, field, _emit, contribute): T2Output {
      // The crystallization of §7: T2 first drawing the self/environment
      // distinction. `cyclesRun === 0` is true only on the very first run (and,
      // after recovery, false — a restored cyclesRun means the self already
      // crystallized in the line being resumed).
      const crystallized = cyclesRun === 0;

      // Accrue this cycle's emission into the bounded matching window. What is
      // accrued is kept whole; the field only shifts how far back it is read.
      // What the last cycle emitted is matched whatever its number: each MUST be
      // readable now (§6.4), and a mind that writes much would push its own act out
      // of the window. The window is for what lags, and an echo of the store never
      // does: it comes at the next cycle, so its emission takes no place there.
      const justEmitted = [...(input.emitted !== null ? [input.emitted.action] : []), ...(input.lateral ?? [])];
      for (const a of justEmitted) if (!isStoreEcho(a)) recentEmissions.push(a);
      while (recentEmissions.length > window * 2) recentEmissions.shift();
      const reach = shiftedCount(window, rising(axis(field, TRUST)));
      const matchable = [...recentEmissions.slice(-reach), ...justEmitted];
      // What the body did of itself is kept the same way, and read as far back.
      for (const a of input.reactions ?? []) recentReactions.push(a);
      while (recentReactions.length > window * 2) recentReactions.shift();
      const reacted = recentReactions.slice(-reach);
      cyclesRun += 1;

      const stable = cyclesRun >= stability;
      const tagged = input.changes.map((change): TaggedChange => {
        let agency: AgencyTag;
        if (!stable) {
          // The self/environment line is not yet trusted.
          agency = "UNDECIDED";
        } else {
          // The mind's command first; then what came from the body; what neither
          // accounts for, the region pushed.
          agency = matchable.some((a) => isOfEmission(a, change.value, matches))
            ? "SELF_WRITTEN"
            : reacted.some((a) => matches(a, change.value))
              ? "HOST_REACTED"
              : "ENV_PUSHED";
        }
        return { change, agency };
      });
      // Its vote: how much of what changed the region pushed. The echoes of the
      // agent's own store — its queries answered, its writes coming back — are
      // tagged SELF_WRITTEN as they should be, but they are no change the region
      // could have pushed, and counted they held the vote down (dil-arc3,
      // 2026-10-11). So with an act of its own the body reports.
      const own = (t: TaggedChange): boolean => isStoreEcho(t.change.value) || (t.change.datum !== undefined && t.agency === "SELF_WRITTEN");
      const classified = tagged.filter((t) => t.agency !== "UNDECIDED" && !own(t));
      const pushed = classified.filter((t) => t.agency === "ENV_PUSHED").length;
      castVotes(contribute, { [ALERTNESS]: share(pushed, classified.length) });
      return { tagged, crystallized };
    },
    post(output): void {
      // INV-6 postcondition: once stable, nothing leaves UNDECIDED.
      if (cyclesRun >= stability) {
        for (const t of output.tagged) {
          assertAgencyClassified({ agency: t.agency });
        }
      }
    },
  };
}
