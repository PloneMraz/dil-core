/**
 * SQLite-backed [data] store (DECIDE@IMPL tag F — store representation).
 *
 * `[data]` is the mutable present — the agent's memory, its content revised as
 * the loop runs (protocol §9). The durable representation DIL imposes on the host's substrate
 * is a SQLite table under `store/memory/`, using `node:sqlite` — SQLite built
 * into Node (synchronous, matching the DataStore interface; zero external
 * dependency, no native build). One row per key: the `TaggedDatum` serialized as
 * JSON. An upsert keeps each key's rowid stable, so `entries()` reads back in
 * insertion order.
 *
 * This is one concrete `DataStore` behind the interface; the in-memory Map
 * (`createDataStore`) stays a test fixture. RAM is never the store of record —
 * the store-of-record lives on the requisitioned substrate (CONTEXT §5).
 */

import { DatabaseSync } from "node:sqlite";
import type { TaggedDatum } from "./tags.js";
import type { DataStore } from "./data-store.js";
import { isSealed, StoreClosedError, type StoreCipher } from "./cipher.js";
import { DATA_OPENED_AT_HAND } from "./decisions.js";

export interface SqliteDataStore extends DataStore {
  /** Close the underlying database handle. */
  close(): void;
  /**
   * SYNC_CADENCE "cycle": from now on a cycle's writes go in one transaction,
   * committed on `sync()` (decisions.ts). Reads see every write either way.
   */
  syncEachCycle(): void;
  /** Commit the writes not yet committed. */
  sync(): void;
}

/**
 * Open (or create) a SQLite `[data]` store at `dbPath`. Pass a file path under
 * `store/memory/` for a durable store, or `":memory:"` for an ephemeral test
 * store (still SQLite, no file on disk).
 */
export function createSqliteDataStore(dbPath: string, cipher?: StoreCipher): SqliteDataStore {
  // With the store's cipher (v0.4.0 §9), what each datum holds is sealed under
  // its id before it is written; the id itself stays readable, and says only
  // what kind of datum it is and of which cycle. A value found sealed is not
  // read without the key.
  const down = (id: string, datum: TaggedDatum): string =>
    cipher === undefined ? JSON.stringify(datum) : cipher.sealValue(id, JSON.stringify(datum));
  // What was last opened is kept at hand, a bounded number of data
  // (DATA_OPENED_AT_HAND): the loop reads what it holds far more often than it
  // changes it, and to open a datum costs many times what reading it in the
  // clear did. Each is kept with the sealed text it came from, and is used only
  // while the store still holds that text — RAM is a cache, never the store.
  const opened = new Map<string, { sealed: string; datum: TaggedDatum }>();
  const up = (id: string, v: string): TaggedDatum => {
    if (!isSealed(v)) return JSON.parse(v) as TaggedDatum;
    if (cipher === undefined) throw new StoreClosedError("[data] is encrypted, and no key was given");
    const at = opened.get(id);
    if (at !== undefined && at.sealed === v) return at.datum;
    const datum = JSON.parse(cipher.openValue(id, v)) as TaggedDatum;
    if (opened.size >= DATA_OPENED_AT_HAND) opened.delete(opened.keys().next().value as string);
    opened.set(id, { sealed: v, datum });
    return datum;
  };
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE IF NOT EXISTS data (k TEXT PRIMARY KEY, v TEXT NOT NULL)");

  // Upsert preserves the row's rowid on update, so insertion order is stable.
  const putStmt = db.prepare(
    "INSERT INTO data(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
  );
  const getStmt = db.prepare("SELECT v FROM data WHERE k = ?");
  const hasStmt = db.prepare("SELECT 1 FROM data WHERE k = ?");
  const delStmt = db.prepare("DELETE FROM data WHERE k = ?");
  const clearStmt = db.prepare("DELETE FROM data");
  const sizeStmt = db.prepare("SELECT count(*) AS n FROM data");
  const allStmt = db.prepare("SELECT k, v FROM data ORDER BY rowid");

  // SYNC_CADENCE (decisions.ts): each write committed as it is made, unless the
  // host declares a cycle's writes in one transaction (`syncEachCycle`).
  let batching = false;
  let open = false;
  function writing(): void {
    if (batching && !open) {
      db.exec("BEGIN");
      open = true;
    }
  }
  function commit(): void {
    if (open) {
      db.exec("COMMIT");
      open = false;
    }
  }

  return {
    put(id: string, datum: TaggedDatum): void {
      writing();
      putStmt.run(id, down(id, datum));
    },
    get(id: string): TaggedDatum | undefined {
      const row = getStmt.get(id) as { v: string } | undefined;
      return row ? up(id, row.v) : undefined;
    },
    has(id: string): boolean {
      return hasStmt.get(id) !== undefined;
    },
    delete(id: string): boolean {
      writing();
      return Number(delStmt.run(id).changes) > 0;
    },
    clear(): void {
      writing();
      clearStmt.run();
    },
    size(): number {
      return Number((sizeStmt.get() as { n: number | bigint }).n);
    },
    entries(): readonly (readonly [string, TaggedDatum])[] {
      const rows = allStmt.all() as { k: string; v: string }[];
      return rows.map((r) => [r.k, up(r.k, r.v)] as const);
    },
    close(): void {
      commit();
      db.close();
    },
    syncEachCycle(): void {
      batching = true;
    },
    sync(): void {
      commit();
    },
  };
}
