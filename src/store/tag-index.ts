/**
 * The index of the store by tags, made from the `[event]` log (protocol v0.4.1 §9,
 * "Reading memory"; Plone, 2026-12-23: what bears on a matter is found from the log
 * first, and then looked up in `[data]`).
 *
 * WHAT IT IS. For each tag, at which places of the log data came to carry it. Every
 * datum that enters, and every tag that is changed, leaves a line in the log, so the
 * index is read off the lines and off nothing else; it lies in the order things
 * happened, and is cut by cycles as easily as by tags.
 *
 * IT ONLY GROWS, as the log does. A tag taken off a datum, a datum undone by a
 * recovery: the index still names them, and `[data]` says what holds now. So it answers
 * with what MAY carry the tags, never missing one that does, and whoever finds by it
 * looks at the datum itself (loop/remember.ts). Nothing in it can be wrong in a way that
 * changes an answer.
 *
 * IT IS NOT A STORE. It can be thrown away and made again from the log, and is, where
 * it does not belong to the log it lies beside. What was not written to disk when the
 * host went down is read from the log again at the next start.
 *
 * NO TAG RESTS IN THE CLEAR (§9: the store is encrypted where it rests). A tag is kept
 * as a mark made with a secret of the store. Whoever holds the disk and no key sees that
 * two data share some tag, and not which; the ids and cycles of data they saw before.
 */

import { createHmac, createSecretKey } from "node:crypto";
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { TAG_INDEX_AT_HAND, TAG_INDEX_COUNTED, TAG_INDEX_MARK_BYTES, TAG_INDEX_PAGE, TAG_INDEX_VERSION } from "./decisions.js";
import type { LogRecord } from "./resist-event.js";
import type { TaggedDatum } from "./tags.js";

/** The cycles a datum bears the mark of: from one to another, both of them in. */
export interface Cycles {
  readonly from?: number;
  readonly to?: number;
}

export interface TagIndex {
  /** Read the record at a place of the log: the next one after the last it read. Whether it said anything of a tag. */
  take(seq: number, record: LogRecord): boolean;
  /** How many records of the log it has read. */
  size(): number;
  /** The data that may carry every one of these tags, of these cycles, the latest to enter first. */
  carrying(tags: Readonly<Record<string, string>>, cycles?: Cycles): Iterable<string>;
  /** The data that may be of an entity: named so in what they hold, or tagged as about it. */
  of(entity: string): Iterable<string>;
  /** Commit what was read, with the hash of the last record read. */
  write(head: string): void;
  close(): void;
}

/** What names the entity a datum is of, in what it holds: no tag, and no tag can have this key. */
const ENTITY = "\u0000entity";
/** On a datum one of whose tags was changed in part only, so that its line does not say what it is now: it may carry any. */
const ANY = "\u0000any";
const PROVENANCE = "provenance";
/** Where in the log a datum entered, and which it is. */
interface At {
  readonly place: number;
  readonly id: string;
}

const entityOf = (payload: unknown): string | undefined => {
  const entity = payload !== null && typeof payload === "object" ? (payload as { entity?: unknown }).entity : undefined;
  return typeof entity === "string" ? entity : undefined;
};

/** The index in a file, or in RAM for a fixture (`:memory:`). `hashAt`: the hash of the line at a place of the log it is of. */
export function openTagIndex(file: string, secret: Buffer, hashAt: (seq: number) => string | undefined): TagIndex {
  let db: DatabaseSync;
  const make = (): void => {
    db = new DatabaseSync(file);
    // A commit waits for no disk, and leaves a sound file whenever the power goes: at worst an older one.
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS entered (place INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, cycle INTEGER);
      CREATE INDEX IF NOT EXISTS by_cycle ON entered (cycle, place);
      CREATE TABLE IF NOT EXISTS tag (no INTEGER PRIMARY KEY, mark BLOB NOT NULL UNIQUE);
      CREATE TABLE IF NOT EXISTS carried (tag INTEGER NOT NULL, place INTEGER NOT NULL, PRIMARY KEY (tag, place)) WITHOUT ROWID;
    `);
  };
  const keptAt = (k: string): string | undefined => (db.prepare("SELECT v FROM kept WHERE k = ?").get(k) as { v: string } | undefined)?.v;
  /** Whether what the file holds is of this log, as far as it goes, and made as it is made now. */
  const isOfThisLog = (): boolean => {
    const read = Number(keptAt("read") ?? 0);
    const version = keptAt("version");
    return version === undefined ? read === 0 : version === String(TAG_INDEX_VERSION) && (read === 0 || hashAt(read - 1) === keptAt("head"));
  };
  let sound = false;
  try {
    make();
    sound = isOfThisLog();
  } catch {
    // Not to be read: it is made again from the log.
  }
  if (!sound) {
    try {
      db!.close();
    } catch {
      // It never opened.
    }
    if (file !== ":memory:") for (const end of ["", "-journal", "-wal", "-shm"]) fs.rmSync(file + end, { force: true });
    make();
  }

  const markKey = createSecretKey(secret);
  const mark = (tag: string): Buffer =>
    createHmac("sha256", markKey).update(tag).digest().subarray(0, TAG_INDEX_MARK_BYTES);

  const enter = db!.prepare("INSERT INTO entered (place, id, cycle) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET place = excluded.place, cycle = excluded.cycle");
  const carry = db!.prepare("INSERT OR IGNORE INTO carried (tag, place) VALUES (?, ?)");
  const newTag = db!.prepare("INSERT INTO tag (mark) VALUES (?)");
  const tagOf = db!.prepare("SELECT no FROM tag WHERE mark = ?");
  const placeOf = db!.prepare("SELECT place FROM entered WHERE id = ?");
  const ranFirst = db!.prepare("UPDATE entered SET cycle = ? WHERE place = ?");
  const often = db!.prepare("SELECT count(*) AS n FROM (SELECT 1 FROM carried WHERE tag = ? LIMIT ?)");
  const within = db!.prepare("SELECT count(*) AS n FROM (SELECT 1 FROM entered WHERE cycle BETWEEN ? AND ? LIMIT ?)");
  const keep = db!.prepare("INSERT INTO kept (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v");

  let read = Number(keptAt("read") ?? 0);
  let open = false;
  const begin = (): void => {
    if (!open) db.exec("BEGIN");
    open = true;
  };

  /** The numbers of the tags met last, a bounded number of them: the same few are on every datum. */
  const met = new Map<string, number>();
  /** The number a tag goes by in the file; undefined where nothing ever carried it, unless it is to be given one. */
  function numberOf(key: string, value: string, give = false): number | undefined {
    const tag = JSON.stringify([key, value]);
    const known = met.get(tag);
    if (known !== undefined) return known;
    const m = mark(tag);
    const no = (tagOf.get(m) as { no: number } | undefined)?.no ?? (give ? Number(newTag.run(m).lastInsertRowid) : undefined);
    if (no === undefined) return undefined;
    if (met.size >= TAG_INDEX_AT_HAND) met.delete(met.keys().next().value as string);
    met.set(tag, no);
    return no;
  }
  const put = (place: number, key: string, value: string): void => void carry.run(numberOf(key, value, true)!, place);
  function entered(place: number, id: string, cycle: number | null, datum: TaggedDatum): void {
    begin();
    enter.run(place, id, cycle);
    for (const [key, value] of Object.entries(datum.open)) put(place, key, value);
    put(place, PROVENANCE, datum.fixed.provenance);
    const entity = entityOf(datum.payload);
    if (entity !== undefined) put(place, ENTITY, entity);
  }

  /** How many a question of how many comes to, as far as it is counted. */
  const counted = (row: unknown): number => Number((row as { n: number | bigint }).n);
  /** Places of the log at which something entered that bears all these tags, the latest first. */
  function* places(tags: readonly (number | undefined)[], cycles: Cycles | undefined): Generator<At> {
    const { from = 0, to = Number.MAX_SAFE_INTEGER } = cycles ?? {};
    const known = tags.filter((t): t is number => t !== undefined);
    if (known.length < tags.length) return;
    // From the rarest: the tag fewest data carry, or the cycles, where fewer fall in them.
    const order = known.map((no) => ({ no, n: counted(often.get(no, TAG_INDEX_COUNTED)) })).sort((a, b) => a.n - b.n);
    const byCycle = cycles !== undefined && counted(within.get(from, to, TAG_INDEX_COUNTED)) < (order[0]?.n ?? Infinity);
    const first = byCycle ? undefined : order[0]?.no;
    const rest = (byCycle ? order : order.slice(1)).map(({ no }) => no);
    const page = db.prepare(
      `SELECT e.place, e.id FROM ${first === undefined ? "entered e WHERE" : "carried d CROSS JOIN entered e ON e.place = d.place WHERE d.tag = ? AND"} ${first === undefined ? "e" : "d"}.place < ?
       ${cycles === undefined ? "" : "AND e.cycle BETWEEN ? AND ?"} ${rest.map(() => "AND EXISTS (SELECT 1 FROM carried c WHERE c.tag = ? AND c.place = e.place)").join(" ")}
       ORDER BY ${first === undefined ? "e" : "d"}.place DESC LIMIT ?`,
    );
    // A page at a time: whoever reads stops when it has enough, and nothing is held open meanwhile.
    for (let before = Number.MAX_SAFE_INTEGER; ; ) {
      const rows = page.all(...(first === undefined ? [] : [first]), before, ...(cycles === undefined ? [] : [from, to]), ...rest, TAG_INDEX_PAGE) as unknown as At[];
      yield* rows;
      if (rows.length < TAG_INDEX_PAGE) return;
      before = rows.at(-1)!.place;
    }
  }
  /** Several such walks as one, each datum once, the latest first. */
  function* together(walks: readonly Generator<At>[]): Generator<string> {
    const at = walks.map((w) => w.next());
    for (let last = Infinity; ; ) {
      let next = -1;
      at.forEach((a, i) => {
        if (a.done !== true && (next < 0 || a.value.place > (at[next]!.value as At).place)) next = i;
      });
      if (next < 0) return;
      const { place, id } = at[next]!.value as At;
      if (place < last) yield id;
      last = place;
      at[next] = walks[next]!.next();
    }
  }

  return {
    take(seq, rec) {
      if (seq !== read) throw new Error(`the index has read ${read} records of the log, and is given the one at place ${seq}`);
      read += 1;
      if (rec.kind !== "activity") return false;
      switch (rec.activityKind) {
        case "entry":
          entered(seq, rec.datumId, rec.datum.fixed.cycleMark, rec.datum);
          return true;
        case "cycle-seal":
          // The loop's own datum enters by its seal, which embeds it.
          entered(seq, rec.datumId, rec.datum.fixed.cycleMark, rec.datum);
          return true;
        case "provenance": {
          const held = placeOf.get(rec.datumId) as { place: number } | undefined;
          if (held === undefined) return false;
          begin();
          put(held.place, PROVENANCE, rec.to);
          // Host data bears the mark of the cycle it first ran in; after a recovery to before that, of the one it runs in then.
          if (rec.from === "prior" && rec.to === "running") ranFirst.run(rec.cycleMark, held.place);
          return true;
        }
        case "revision": {
          const held = placeOf.get(rec.datumId) as { place: number } | undefined;
          if (held === undefined) return false;
          begin();
          for (const change of rec.changes ?? []) {
            const [root, key] = change.path;
            const tag = root === "open";
            if (!tag && (root !== undefined && (root !== "payload" || (key !== undefined && key !== "entity")))) continue;
            if ("at" in change || root === undefined) put(held.place, ANY, "");
            else if (tag && key === undefined) for (const [k, v] of Object.entries((change.after ?? {}) as Record<string, string>)) put(held.place, k, v);
            else if (tag) {
              if (typeof change.after === "string") put(held.place, String(key), change.after);
            } else {
              const entity = key === undefined ? entityOf(change.after) : change.after;
              if (typeof entity === "string") put(held.place, ENTITY, entity);
            }
          }
          return true;
        }
        default:
          return false;
      }
    },
    size: () => read,
    carrying: (tags, cycles) => together([places(Object.entries(tags).map(([k, v]) => numberOf(k, v)), cycles), places([numberOf(ANY, "")], cycles)]),
    of: (entity) => together([[ENTITY, entity], ["about", entity], [ANY, ""]].map(([k, v]) => places([numberOf(k!, v!)], undefined))),
    write(head) {
      begin();
      keep.run("version", String(TAG_INDEX_VERSION));
      keep.run("read", String(read));
      keep.run("head", head);
      db.exec("COMMIT");
      open = false;
    },
    close() {
      if (open) db.exec("ROLLBACK");
      // All of it in the one file, and nothing left beside it.
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      db.close();
    },
  };
}
