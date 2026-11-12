/**
 * Restore points and recovery (protocol v0.4.0 §9).
 *
 * A commit makes a restore point: "the state of the system that the log does
 * not itself hold — the loop configuration, the state of every stateful layer,
 * the field parameters, the driver — and the place in the log at which it was
 * taken. A restore point together with the log up to that place holds the
 * entire system: what `[data]` held there is read back from the log."
 *
 * So a restore point holds no copy of `[data]`. It holds the accrued state of
 * every layer that has any (T1–T8, by their Snapshottable surfaces), the
 * GLOB-MOD field, and the cycle driver; its marker names the place in the log
 * (commit-store.ts). Recovery re-instates that state — resuming the causal
 * line, never pre-loading fabricated history (INV-5) — and reads `[data]` back
 * from the log up to that place (store/rebuild.ts). It rewrites only
 * store/memory/: the `[event]` log and the markers are never touched.
 *
 * Until v0.4.0 a snapshot copied the whole of `[data]` at every commit, which
 * made what a commit cost grow with the store and the commits together with
 * its square; and it left T1, T3 and T4 out.
 */

import { isSnapshottable } from "../loop/layer.js";
import type { Layers, DriverState } from "../loop/cycle.js";
import type { GlobMod } from "../loop/glob-mod.js";
import type { DataStore } from "../store/data-store.js";
import type { TaggedDatum } from "../store/tags.js";

/** The state behind one restore point: what the log does not itself hold. */
export interface SystemSnapshot {
  readonly layers: Readonly<Record<string, unknown>>;
  readonly glob: { readonly params: Readonly<Record<string, number>>; readonly cycle: number };
  readonly driver: DriverState;
}

/** Every layer; each that accrues state says so by being Snapshottable. */
const LAYER_KEYS = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"] as const;

export function takeSnapshot(layers: Layers, glob: GlobMod, driver: DriverState): SystemSnapshot {
  const layerState: Record<string, unknown> = {};
  for (const key of LAYER_KEYS) {
    const spec = layers[key];
    if (isSnapshottable(spec)) layerState[key] = spec.snapshot();
  }
  return {
    layers: layerState,
    glob: { params: glob.current().params, cycle: glob.cycle() },
    driver,
  };
}

/**
 * Restore everything but the driver; returns the driver state to resume with.
 * `held` is `[data]` as the log gives it back at the restore point's place.
 */
export function restoreSnapshot(
  snap: SystemSnapshot,
  layers: Layers,
  glob: GlobMod,
  data: DataStore,
  held: ReadonlyMap<string, TaggedDatum>,
): DriverState {
  reinstate(snap, layers, glob);
  data.clear();
  for (const [k, v] of held) data.put(k, v);
  return snap.driver;
}

/**
 * Re-instate the state of the layers and the field, and return the driver's:
 * what a start takes up again when the host comes back after it went down. Not
 * a recovery — nothing is gone back to; `[data]` and the log are where they
 * were left, and this is the rest of where the loop was.
 */
export function reinstate(snap: SystemSnapshot, layers: Layers, glob: GlobMod): DriverState {
  for (const key of LAYER_KEYS) {
    const spec = layers[key];
    const state = snap.layers[key];
    if (state !== undefined && isSnapshottable(spec)) spec.restore(state);
  }
  glob.restore(snap.glob.params, snap.glob.cycle);
  return snap.driver;
}
