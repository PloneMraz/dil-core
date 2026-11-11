/**
 * `[data]` read back from the `[event]` log (protocol v0.4.0 §9).
 *
 * "A restore point together with the log up to that place holds the entire
 * system: what `[data]` held there is read back from the log." Every way a
 * datum comes to be in `[data]`, and every way it changes there, leaves a line:
 * its `entry` (the datum as it entered), each `revision` (what changed, and the
 * digest after), each `provenance` move, each `layer-exit` (its floor-tag), and
 * for the loop's own per-cycle datum the `cycle-seal` that embeds it. Replayed
 * in order, the lines give back what `[data]` held when the last of them was
 * written — exactly, and checked: a revision whose changes do not fit what the
 * datum held, or whose digest does not match what they make, stops the reading.
 *
 * A `recovery` line returns `[data]` to what it was at the restore point's
 * place: the records between are the abandoned stretch, and what they did to
 * `[data]` was undone by the recovery, as the reading undoes it.
 *
 * It reads the log and writes nothing: neither the log nor `[data]`. The place
 * it reads to is a cycle boundary; inside a cycle the floor-tags in `[data]`
 * trail the lines, by design (data-store.ts, `stampLayer`).
 */

import type { LogRecord } from "./resist-event.js";
import type { TaggedDatum } from "./tags.js";
import { applyChanges, contentDigest, contentOf, digestOf, withContent } from "./content-diff.js";

export class RebuildError extends Error {
  constructor(detail: string) {
    super(`[data] does not read back from the log: ${detail}`);
    this.name = "RebuildError";
    Object.setPrototypeOf(this, RebuildError.prototype);
  }
}

/**
 * What `[data]` held after the given records, in the order data entered. `upTo`
 * is how many records to read (a place in the chain); all of them by default.
 * The records are read from the first each time they are read (an array, or a
 * log's `forward()`): a recovery is read by reading again, up to its place.
 */
export function rebuildData(records: Iterable<LogRecord>, upTo = Infinity): Map<string, TaggedDatum> {
  let held = new Map<string, TaggedDatum>();
  let seq = -1;
  for (const rec of records) {
    seq += 1;
    if (seq >= upTo) break;
    if (rec.kind === "recovery") {
      if (!Number.isInteger(rec.place) || rec.place < 0 || rec.place > seq) {
        throw new RebuildError(`record #${seq}: the recovery names a place the log did not hold before it`);
      }
      held = rebuildData(records, rec.place);
      continue;
    }
    if (rec.kind !== "activity") continue;
    switch (rec.activityKind) {
      case "entry": {
        if (held.has(rec.datumId)) throw new RebuildError(`record #${seq}: ${rec.datumId} enters a second time`);
        if (digestOf(rec.datum) !== rec.digest) {
          throw new RebuildError(`record #${seq}: the entry of ${rec.datumId} does not match its digest`);
        }
        held.set(rec.datumId, rec.datum);
        break;
      }
      case "cycle-seal":
        // The loop's own datum: its seal is its entry, and embeds it whole.
        held.set(rec.datumId, rec.datum);
        break;
      case "revision": {
        const was = held.get(rec.datumId);
        if (was === undefined) throw new RebuildError(`record #${seq}: ${rec.datumId} is revised with no entry before`);
        if (rec.changes === undefined || rec.digest === undefined) {
          throw new RebuildError(`record #${seq}: the revision of ${rec.datumId} is bare, written before v0.4.0`);
        }
        let now;
        try {
          now = applyChanges(contentOf(was), rec.changes);
        } catch (err) {
          throw new RebuildError(`record #${seq}: ${(err as Error).message}`);
        }
        if (contentDigest(now) !== rec.digest) {
          throw new RebuildError(`record #${seq}: the revision of ${rec.datumId} does not make the content its digest names`);
        }
        held.set(rec.datumId, withContent(was, now));
        break;
      }
      case "provenance": {
        const was = held.get(rec.datumId);
        // The cycle datum moves before its seal enters it; the seal carries where it ended.
        if (was === undefined) break;
        held.set(rec.datumId, {
          ...was,
          fixed: {
            ...was.fixed,
            provenance: rec.to,
            // The cycle-mark is set once, when a datum first runs (data-store.ts, `toRunning`).
            cycleMark: rec.to === "running" ? (was.fixed.cycleMark ?? rec.cycleMark) : was.fixed.cycleMark,
          },
        });
        break;
      }
      case "layer-exit": {
        const was = held.get(rec.datumId);
        if (was === undefined) break;
        if (was.fixed.floorTag !== rec.layer) held.set(rec.datumId, { ...was, fixed: { ...was.fixed, floorTag: rec.layer } });
        break;
      }
      default:
        break;
    }
  }
  return held;
}
