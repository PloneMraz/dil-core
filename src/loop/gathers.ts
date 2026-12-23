/**
 * Consumption-side input assembly for multi-stream flow (protocol §6; cycle-1+).
 *
 * "The mechanism is consumption, not dispatch: a layer makes its output
 * available, and each higher layer reads what falls within its dependency
 * set." Each gather builds one layer's input by READING the meaning-channel —
 * every read passes the INV-3 guard (a consumer may read only layers ≤ its own
 * index) — so the driver never hands an output to a consumer. Fan-out is real:
 * T5's single published output is read by both T6 and T7, and T6 reads T2's
 * output itself (its declared dependency) instead of a driver-smuggled digest.
 *
 * T1 and T3 ingest the HOST's input (signals) — external ingest, not a channel
 * read; T2 additionally takes the previous cycle's emission (the feedback of
 * INV-1) and the observed changes.
 */

import type { MeaningChannel } from "./meaning-channel.js";
import type { LayerIndex, ActivityEnvironment } from "./types.js";
import type { HostCycleInput } from "./cycle.js";
import { BODY_CHANNEL, type ReportedAct } from "./acts.js";
import type { Emission, T2Input, T2Output } from "./layers/t2.js";
import type { T3Input, T3Output } from "./layers/t3.js";
import type { T4Input, T4Output } from "./layers/t4.js";
import type { T5Input, T5Output } from "./layers/t5.js";
import type { T6Input, T6Output } from "./layers/t6.js";
import type { T7Input } from "./layers/t7.js";
import type { T8Input } from "./layers/t8.js";

/** A declared dependency was consumed before its producer published. */
export class MultiStreamError extends Error {
  constructor(detail: string) {
    super(`multi-stream: ${detail}`);
    this.name = "MultiStreamError";
    Object.setPrototypeOf(this, MultiStreamError.prototype);
  }
}

/** Read a dependency that MUST have been published (INV-3 guarded by the channel). */
function mustRead<T>(ch: MeaningChannel, consumer: LayerIndex, from: LayerIndex): T {
  const out = ch.read(consumer, from);
  if (out === undefined) {
    throw new MultiStreamError(
      `layer T${consumer} consumed T${from}, but T${from} has published nothing this cycle`,
    );
  }
  return out as T;
}

export function gatherT2(
  ch: MeaningChannel,
  host: HostCycleInput,
  emitted: Emission | null,
  lateral: readonly unknown[] = [],
): T2Input {
  return {
    env: mustRead<ActivityEnvironment>(ch, 2, 1),
    emitted,
    changes: host.changes,
    lateral,
  };
}

export function gatherT3(host: HostCycleInput): T3Input {
  return { signals: host.signals };
}

export function gatherT4(ch: MeaningChannel): T4Input {
  return { units: mustRead<T3Output>(ch, 4, 3).units };
}

export function gatherT5(ch: MeaningChannel, mindStopped = false, unheard = false): T5Input {
  return { bound: mustRead<T4Output>(ch, 5, 4).bound, ...(unheard ? {} : { acts: actsReported(mustRead<T2Output>(ch, 5, 2)) }), ...(mindStopped ? { mindStopped } : {}) };
}

/** What the body reported it did, with whose act T2 told each to be. */
export function actsReported(t2: T2Output): readonly ReportedAct[] {
  return t2.tagged.flatMap(({ change, agency }) => (change.datum !== undefined ? [{ datum: change.datum, act: change.value, agency }] : []));
}

/** What T6 may find another in: not the agent's own hand, which resists it as the region does and is no Other. */
export function ofOthers(results: T5Output["results"]): T5Output["results"] {
  const ofBody = (r: T5Output["results"][number]): boolean => (r.predErr.observed?.content as { readonly channel?: unknown } | null | undefined)?.channel === BODY_CHANNEL;
  return results.some(ofBody) ? results.filter((r) => !ofBody(r)) : results;
}

export function gatherT6(ch: MeaningChannel): T6Input {
  const t2 = mustRead<T2Output>(ch, 6, 2);
  const t5 = mustRead<T5Output>(ch, 6, 5);
  return {
    results: ofOthers(t5.results),
    envPushed: new Set(
      t2.tagged.filter((t) => t.agency === "ENV_PUSHED").map((t) => t.change.id),
    ),
  };
}

/** What each return leaves T7 to demand back: what was expected of it, or, where that was silence, what came. */
export function demandedOf(results: T5Output["results"]): T7Input["expectations"] {
  return results.map((r) => ({ entity_id: r.entity_id, predicted: r.silence === true && r.predErr.observed !== null ? r.predErr.observed : r.expectation.predicted, ...(r.unforeseen === true ? { unforeseen: true } : {}) }));
}

export function gatherT7(
  ch: MeaningChannel,
  host: HostCycleInput,
  unasked?: ReadonlySet<string>,
  noReturnOwed = false,
  ofItself?: ReadonlySet<string>,
): T7Input {
  const t5 = mustRead<T5Output>(ch, 7, 5);
  return {
    expectations: demandedOf(t5.results),
    ...(t5.missing !== undefined ? { missing: t5.missing } : {}),
    observed: new Set(t5.results.map((r) => r.entity_id)),
    // Host ingest, like T1's and T3's: which entities the region says are there
    // this cycle. Not a channel read, so INV-3 is not in play.
    present: host.present,
    // Driver-supplied: recalled data not asked for this cycle (§6.4 T3 query).
    unasked,
    // Driver-supplied: no return is owed this cycle (v0.4.0 §6.5).
    ...(noReturnOwed ? { noReturnOwed } : {}),
    ...(noReturnOwed && ofItself !== undefined ? { ofItself } : {}),
  };
}

export function gatherT8(ch: MeaningChannel, host: HostCycleInput): T8Input {
  return {
    others: mustRead<T6Output>(ch, 8, 6).others,
    interactions: host.interactions,
  };
}
