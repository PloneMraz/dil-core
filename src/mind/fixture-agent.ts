/** For tests: one loop over a store in RAM, whose mind may be changed for another over the same store. */

import { createCycle, type AdmitPolicy, type CycleDeps } from "../loop/cycle.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import type { PredictRule } from "../loop/layers/t5.js";
import { createDataStore } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import type { ExpectationActivity } from "../store/resist-event.js";
import { createMind, type Mind } from "./mind.js";
import { atT3, type Bridges } from "./bridges.js";
import type { Model } from "./model.js";
import type { AlikeDatum, GuessDatum } from "./learning.js";

export function fixtureAgent(first: Model | undefined, admit?: AdmitPolicy, silencesCount = false, { hand = (commands) => commands, bridges = {}, ...more }: Pick<CycleDeps, "effectors" | "parts"> & { /** A thing named as a channel here comes by that channel. */ readonly bridges?: Bridges; readonly hand?: (commands: readonly unknown[]) => readonly unknown[] } = {}) {
  let mind: Mind = createMind(first, bridges);
  const data = createDataStore();
  const events = createEventLog();
  let t = 0;
  // The rule of whatever mind is in place, and what it hears.
  const standsIn: PredictRule = Object.defineProperties(((...args) => mind.rule(...args)) as PredictRule, { onSilence: { get: () => mind.rule.onSilence }, ofMissing: { get: () => mind.rule.ofMissing }, onClose: { get: () => mind.rule.onClose } });
  const cycle = createCycle({
    layers: { t1: createT1(), t2: createT2(), t3: createT3(atT3(bridges)), t4: createT4(), t5: createT5({ predict: standsIn }), t6: createT6(), t7: createT7(), t8: createT8() },
    data, events, glob: createGlobMod({}, 0), initialEmission: { action: "boot" }, now: () => ++t,
    ...more,
    admit: admit ?? ((s) => ({
      payload: s.raw_payload, admittingLayer: 1,
      open: { domain: "region", source: s.source_id, about: (s.raw_payload as { entity: string }).entity },
    })),
  });
  /** What the mind commanded last: the hand does it, and reports it with the next cycle, unless it is told otherwise. */
  let commanded: readonly unknown[] = [];
  /** One cycle, in which these return in order; the rest are not there to, unless silences count. */
  const step = (...returns: readonly (readonly [string, unknown])[]) => {
    const did = hand(commanded);
    const result = cycle.run({ ...(did.length > 0 ? { acts: did } : {}), signals: returns.map(([entity, value]) => ({ source_id: Object.hasOwn(bridges, entity) ? entity : "ch", raw_payload: { entity, value }, t: ++t })), changes: [], ...(silencesCount ? {} : { present: new Set(returns.map(([e]) => e)) }) });
    commanded = result.tests;
    return result;
  };
  /** What was expected of the region's returns, in order: `·` held, `x` failed, `?` not foreseen. */
  const marks = (entity?: string): string =>
    events.all()
      .filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && !r.entity.startsWith("written-") && (entity === undefined || r.entity === entity))
      .map((r) => (r.unforeseen === true ? "?" : r.delta > 0 ? "x" : "·")).join("");
  const kept = <T>(kind: string): (T & { readonly id: string; readonly aside: boolean })[] =>
    data.entries().filter(([, d]) => d.open.domain === "mind" && (d.open.kind === kind || d.open.kind === `${kind}-set-aside`))
      .map(([id, d]) => {
        // By which returns it was told is of this one life; how many times, and which are kept, is not.
        const { times, ...payload } = d.payload as T & { readonly times?: readonly (readonly [number, ...unknown[]])[] };
        return { ...(payload as T), ...(times === undefined ? {} : { times: times.map((t) => t[0]).sort((a, b) => a - b) }), id, aside: d.open.kind !== kind };
      });
  return {
    step, run: cycle.run, data, events, marks,
    guesses: () => kept<GuessDatum>("guess"),
    likenesses: () => kept<AlikeDatum>("alike"),
    mind: () => mind,
    use: (next: Model | undefined) => void (mind = createMind(next, bridges)),
  };
}
