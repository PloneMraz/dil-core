/**
 * `[data]` under a seal (protocol v0.4.0 §9, "Notice and hold").
 *
 * "From the moment of the hold the store is sealed: nothing in `[data]` as it
 * stood is altered, by the agent or by anyone … The loop runs on and the agent
 * keeps its channels: what arrives and what it does is recorded in the `[event]`
 * log, as always, and stays there alone. If the order is carried out, `[data]`
 * is read back as at the restore point; if it is withdrawn, `[data]` is brought
 * up to what the log recorded during the hold."
 *
 * So while it is sealed the store beneath is not written. What the loop puts is
 * held over it, in memory, where the loop reads it back as if it were there —
 * the loop runs on — and where a recovery, which restarts the daemon, leaves it
 * behind. Lifted, what was held over is put beneath: exactly what the log
 * recorded in the meantime.
 */

import type { DataStore } from "./data-store.js";
import type { TaggedDatum } from "./tags.js";

export interface SealableDataStore extends DataStore {
  /** Seal `[data]` as it stands. */
  seal(): void;
  /** Lift the seal, bringing `[data]` up to what was put while it was sealed. */
  lift(): void;
  isSealed(): boolean;
  /** While sealed: put straight over what is beneath, without writing it (a start that finds a hold standing). */
  over(id: string, datum: TaggedDatum): void;
}

const GONE = Symbol("gone");

export function sealable(under: DataStore): SealableDataStore {
  let sealed = false;
  /** What was put while sealed, in the order first put; GONE for what was deleted. */
  let held = new Map<string, TaggedDatum | typeof GONE>();
  let cleared = false;
  const lift = (): void => {
    if (cleared) under.clear();
    for (const [id, d] of held) {
      if (d === GONE) under.delete(id);
      else under.put(id, d);
    }
    held = new Map();
    cleared = false;
    sealed = false;
  };
  const beneath = (id: string): TaggedDatum | undefined => (cleared ? undefined : under.get(id));
  return {
    seal: () => void (sealed = true),
    lift,
    isSealed: () => sealed,
    over: (id, datum) => void held.set(id, datum),
    put(id, datum) {
      if (sealed) held.set(id, datum);
      else under.put(id, datum);
    },
    get(id) {
      const d = held.get(id);
      return d === undefined ? beneath(id) : d === GONE ? undefined : d;
    },
    has(id) {
      const d = held.get(id);
      return d === undefined ? beneath(id) !== undefined : d !== GONE;
    },
    delete(id) {
      if (!sealed) return under.delete(id);
      const was = this.has(id);
      held.set(id, GONE);
      return was;
    },
    clear() {
      if (!sealed) return under.clear();
      held = new Map();
      cleared = true;
    },
    size() {
      return this.entries().length;
    },
    entries() {
      if (held.size === 0 && !cleared) return under.entries();
      const out = new Map<string, TaggedDatum>(cleared ? [] : under.entries());
      for (const [id, d] of held) {
        if (d === GONE) out.delete(id);
        else out.set(id, d);
      }
      return [...out.entries()];
    },
  };
}
