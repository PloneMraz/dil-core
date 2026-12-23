/**
 * What memory is found by (protocol v0.4.1 §9, "Reading memory"; Plone, 2026-12-23): by
 * as many tags as are named and by when, from the log first and then in `[data]`. The
 * index is made from the log and changes no answer: found by it or by looking through
 * all of `[data]`, it is the same.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createDaemon } from "../runtime/daemon.js";
import { fixtureBackup } from "../runtime/fixture-backup.js";
import { openHostStore } from "../runtime/host-store.js";
import { scriptedSource } from "../runtime/host-source.js";
import type { HostDeclaration } from "../host/declaration.js";
import { fixtureHeld } from "../mind/fixture-held.js";
import { createDataStore, toRunning } from "../store/data-store.js";
import { createEventLog } from "../store/event-log.js";
import { FIXTURE_KEY } from "../store/fixture-key.js";
import { rebuildData } from "../store/rebuild.js";
import { recordEntry, recordProvenance, recordRecovery, recordRevision, type ReadActivity } from "../store/resist-event.js";
import { openTagIndex, type Cycles, type TagIndex } from "../store/tag-index.js";
import type { TaggedDatum } from "../store/tags.js";
import { createGlobMod } from "./glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "./layers/index.js";
import type { PredictRule, StoreView } from "./layers/t5.js";
import { carrying, holdsOf } from "./store-query.js";

const SECRET = Buffer.alloc(32, 7);
const inRam = (): TagIndex => openTagIndex(":memory:", SECRET, () => undefined);
/** The same numbers at every run. */
function dice(seed: number): (n: number) => number {
  let x = seed;
  return (n) => (x = (x * 48271) % 2147483647) % n;
}
const idsBy = (...a: Parameters<typeof carrying>): string[] => [...carrying(...a)].map((f) => f.id);

test("by the index or through the whole of [data], what is found is the same: tags added, changed and taken off, data undone by a recovery", () => {
  for (let seed = 1; seed <= 8; seed++) {
    const roll = dice(seed * 7919);
    const data = createDataStore();
    const events = createEventLog();
    const index = inRam();
    const append = (r: Parameters<typeof events.append>[0]): void => {
      events.append(r);
      index.take(index.size(), r);
    };
    const things = ["lamp", "door", "bell"];
    // One long enough that a change in it is recorded as the part that changed.
    const rooms = ["hall", "attic", `${"a long way down the corridor, past the stairs and the clock, ".repeat(2)}${roll(3)}`];
    const some = (xs: readonly string[]): string => xs[roll(xs.length)]!;
    let cycle = 0;
    let points: { readonly place: number; readonly cycle: number }[] = [];
    for (let i = 0; i < 150; i++) {
      const at = data.entries();
      const [id, held] = at.length > 0 ? at[roll(at.length)]! : ["", undefined];
      const what = roll(10);
      if (what < 5 || held === undefined) {
        const prior = roll(4) === 0;
        const name = `d-${cycle}-${i}`;
        const datum: TaggedDatum = {
          payload: roll(2) === 0 ? { entity: some(things), value: roll(3) } : "no thing named",
          fixed: { timestamp: i, cycleMark: prior ? null : cycle, provenance: prior ? "prior" : "running", floorTag: 1 },
          open: { domain: "region", room: some(rooms), ...(roll(2) === 0 ? { about: some(things) } : {}) },
        };
        data.put(name, datum);
        append(recordEntry(name, datum, i));
      } else if (what < 8) {
        const { room: _, ...bare } = held.open;
        const now: TaggedDatum = {
          ...held,
          payload: roll(3) === 0 ? { entity: some(things) } : held.payload,
          open: roll(4) === 0 ? bare : { ...bare, room: held.open.room !== undefined && held.open.room.length > 64 ? `${held.open.room.slice(0, -1)}${roll(3)}` : some(rooms) },
        };
        data.put(id, now);
        append(recordRevision(id, cycle, 5, i, held, now));
      } else if (held.fixed.provenance === "prior") {
        data.put(id, toRunning(held, cycle));
        append(recordProvenance(id, cycle, "prior", "running", i));
      }
      if (roll(3) === 0) cycle += 1;
      if (roll(20) === 0) points.push({ place: events.size(), cycle });
      if (roll(40) === 0 && points.length > 0) {
        const to = points[roll(points.length)]!;
        append(recordRecovery("a point", to.place, to.cycle, i));
        data.clear();
        for (const [k, v] of rebuildData(events.forward())) data.put(k, v);
        cycle = to.cycle;
        points = points.filter((p) => p.place <= to.place);
      }
      if (i % 15 !== 0) continue;
      const again = inRam();
      events.all().forEach((r, seq) => void again.take(seq, r));
      const from = roll(cycle + 1);
      for (const cycles of [undefined, { from }, { to: from }, { from, to: from + roll(4) }] as (Cycles | undefined)[]) {
        for (const cue of [{}, { room: some(rooms) }, { room: some(rooms), about: some(things) }, { domain: "region", provenance: "running" }, { about: "no such thing" }] as Record<string, string>[]) {
          const whole = idsBy(data, undefined, cue, cycles);
          assert.deepEqual(idsBy(data, index, cue, cycles), whole, `${JSON.stringify([seed, i, cue, cycles])}`);
          assert.deepEqual([...index.carrying(cue, cycles)], [...again.carrying(cue, cycles)], "made again from the log, it is the one in use");
        }
      }
      for (const thing of [...things, id, "no such thing"]) {
        for (const besides of [new Set<string>(), new Set(data.entries().slice(-3).map(([k]) => k))]) {
          assert.equal(holdsOf(data, index, thing, besides), holdsOf(data, undefined, thing, besides));
        }
      }
    }
  }
});

const hostAt = (root: string): HostDeclaration => ({
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root) },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
});

/** A life of so many cycles, ended by a stop or by the power going: then nothing is closed. */
function life(root: string, cycles: number, looking: (...a: Parameters<PredictRule>) => void = () => undefined, things: readonly string[] = ["lamp", "door"]): void {
  const daemon = createDaemon({
    host: hostAt(root),
    source: scriptedSource(Array.from({ length: cycles }, (_, i) => ({ signals: things.map((entity) => ({ source_id: "ch", raw_payload: { entity, value: i % 3 === 0 ? "lit-tonight" : "dark" }, t: 1 })), changes: [] }))),
    layers: {
      t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
      t5: createT5({ predict: fixtureHeld(((...a) => (looking(...a), { unforeseen: true })) as PredictRule) }), t6: createT6(), t7: createT7(), t8: createT8(),
    },
    glob: createGlobMod({ appraisalGain: 1 }, 0),
    initialEmission: { action: "boot" },
  });
  assert.equal(daemon.start().outcome, "qualify");
  daemon.run();
  daemon.stop();
}

test("on disk: it goes on from where it was, is made again where it is lost or of another log, and holds no tag in the clear", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-tag-index-"));
  life(root, 6);
  life(root, 5);
  const file = path.join(root, "store", "memory", "index.sqlite");
  const onDisk = Buffer.concat(fs.readdirSync(path.dirname(file)).filter((f) => f.startsWith("index.sqlite")).map((f) => fs.readFileSync(path.join(path.dirname(file), f))));
  assert.ok(onDisk.includes("signal-3-0"), "the ids are there to be seen, as [data] shows them");
  for (const tag of ["lamp", "lit-tonight", "region"]) assert.equal(onDisk.includes(tag), false, tag);

  const cues: readonly Record<string, string>[] = [{ about: "lamp" }, { about: "lamp", says: "lit-tonight" }, { domain: "cycle" }];
  const look = (): readonly string[][] => {
    const store = openHostStore(hostAt(root));
    try {
      assert.equal(store.index.size(), store.events.size());
      return cues.map((cue) => {
        const found = idsBy(store.data, store.index, cue);
        assert.deepEqual(found, idsBy(store.data, undefined, cue));
        return found;
      });
    } finally {
      store.close();
    }
  };
  const was = look();
  assert.deepEqual(was.map((x) => x.length), [11, 4, 11]);
  // Lost; not to be read; and of another log.
  fs.rmSync(file);
  assert.deepEqual(look(), was);
  fs.writeFileSync(file, "no database at all, and long enough to be taken for a broken one".repeat(40));
  assert.deepEqual(look(), was);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "dil-tag-index-"));
  life(other, 3, undefined, ["bell", "door"]);
  openHostStore(hostAt(other)).close();
  fs.copyFileSync(path.join(other, "store", "memory", "index.sqlite"), file);
  assert.deepEqual(look(), was);
});

test("the mind finds by several tags and by when, and the log says what it looked for, found or not", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-tag-index-"));
  const found: unknown[] = [];
  let asked = 0;
  life(root, 8, (...a) => {
    const memory = a.find((x): x is StoreView => x !== null && typeof x === "object" && "idOf" in x)!;
    if (++asked !== 15) return;
    found.push(memory.find({ about: "lamp", says: "lit-tonight" }, "when it was lit").map((f) => f.id));
    found.push(memory.find({ about: "lamp" }, "lately", 2, { from: 2, to: 5 }).map((f) => f.id));
    found.push(memory.find({ about: "bell" }, "a bell").length);
  });
  assert.deepEqual(found, [["signal-3-0", "signal-0-0"], ["signal-5-0", "signal-4-0"], 0], "and what arrived in the cycle that looks is met in it, not remembered");
  const store = openHostStore(hostAt(root));
  const reads = store.events.all().filter((r): r is ReadActivity => r.kind === "activity" && r.activityKind === "read");
  store.close();
  assert.deepEqual(reads.map((r) => [r.cycleMark, r.purpose, r.read.length, r.sought]), [
    [6, "when it was lit", 2, [{ tags: { about: "lamp", says: "lit-tonight" } }]],
    [6, "lately", 2, [{ tags: { about: "lamp" }, cycles: { from: 2, to: 5 } }]],
    [6, "a bell", 0, [{ tags: { about: "bell" } }]],
  ]);
});
