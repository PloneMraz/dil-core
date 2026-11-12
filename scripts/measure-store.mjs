#!/usr/bin/env node
/**
 * Measure how a store grows with the cycles it runs.
 *
 * A daemon on a real substrate (SQLite `[data]`, the `[event]` log on disk, the
 * commit store), fed a scripted region: three signals a cycle over a set of
 * entities whose values keep changing, so nearly every cycle scars and commits
 * fire often. At each doubling of the cycle count it prints what each part of
 * the store weighs, and the ratio to the doubling before: 2 is linear growth,
 * 4 the square.
 *
 *   pnpm build && node scripts/measure-store.mjs [cycles=2000] [entities=20] [root]
 *
 * The store is written under `root` (a fresh directory in the system's temporary
 * folder by default) and removed at the end unless `root` was given.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const load = (rel) => import(pathToFileURL(path.join(dist, rel)).href);

const MAX = Number(process.argv[2] ?? 2000);
const ENTITIES = Number(process.argv[3] ?? 20);
const given = process.argv[4];
const root = given ?? fs.mkdtempSync(path.join(os.tmpdir(), "dil-measure-"));

const { createDaemon } = await load("runtime/daemon.js");
const { createGlobMod } = await load("loop/glob-mod.js");
const L = await load("loop/layers/index.js");
const { layoutFor } = await load("store/substrate.js");
const { fileKey } = await load("host/key.js");
const { dirBackupPlace } = await load("runtime/backup.js");

const host = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  // The host's key, kept outside the substrate the store is written to.
  store: { persistsAcrossCycles: true, root, key: fileKey(`${root}.key`), backup: dirBackupPlace(`${root}.backup`) },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }],
  resilience: { wipesStateOnMismatch: false },
};
let i = 0;
const source = {
  next: () =>
    i >= MAX
      ? null
      : {
          signals: [0, 1, 2].map((k) => ({
            source_id: "ch",
            raw_payload: { entity: `e${(i * 3 + k) % ENTITIES}`, value: (i * 7 + k) % 5 },
            t: i,
          })),
          changes: [],
        },
  deliver: () => void (i += 1),
};
const daemon = createDaemon({
  host,
  source,
  layers: {
    t1: L.createT1(), t2: L.createT2(), t3: L.createT3(), t4: L.createT4(),
    t5: L.createT5(), t6: L.createT6(), t7: L.createT7(), t8: L.createT8(),
  },
  glob: createGlobMod({ appraisalGain: 1 }, 0),
  initialEmission: { action: "boot" },
});
if (daemon.start().outcome !== "qualify") throw new Error("the host did not qualify");

const layout = layoutFor(root);
function weigh(dir) {
  let bytes = 0;
  let files = 0;
  if (!fs.existsSync(dir)) return [0, 0];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const [b, f] = weigh(p);
      bytes += b;
      files += f;
    } else {
      bytes += fs.statSync(p).size;
      files += 1;
    }
  }
  return [bytes, files];
}
const marks = new Set();
for (let m = 250; m <= MAX; m *= 2) marks.add(m);
marks.add(MAX);

const started = Date.now();
let before = null;
console.log(["cycles", "commits", "backup_B", "x", "event_log_B", "x", "data_B", "x", "B/cycle"].join("\t"));
while (daemon.step()) {
  const c = daemon.cyclesRun();
  if (!marks.has(c)) continue;
  // The backup: the log shipped a second time, and the restore points, in a place outside the store.
  const commits = fs.readdirSync(`${root}.backup`).filter((n) => n.includes("-point-")).length;
  const now = [weigh(`${root}.backup`)[0], weigh(layout.eventLog)[0], weigh(layout.memory)[0]];
  const ratio = (k) => (before ? (now[k] / before[k]).toFixed(2) : "-");
  console.log([c, commits, now[0], ratio(0), now[1], ratio(1), now[2], ratio(2), Math.round((now[0] + now[1] + now[2]) / c)].join("\t"));
  before = now;
}
daemon.close();
console.log(`# ${daemon.cyclesRun()} cycles in ${((Date.now() - started) / 1000).toFixed(1)} s; store at ${root}${given ? "" : " (removed)"}`);
if (!given) {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(`${root}.key`, { force: true });
  fs.rmSync(`${root}.backup`, { recursive: true, force: true });
}
