/**
 * The host's store, opened under the protocol's store law at startup
 * (CONTEXT.md §1, §5, §6).
 *
 * The host is a part of the agent this protocol defines. dil-core does not
 * build the host's storage; the law the store is kept by is here, whole. Run
 * once at startup (after the precondition gate qualifies), this lays that law
 * on the durable substrate the host declares. In order:
 *   1. claim the substrate + lay out store/{memory,event-log,commits} + DIL-CLAIM
 *      (refuse a foreign/incompatible claim);
 *   2. bind the durable stores DIL rules on it: `[data]` (SQLite under memory/),
 *      `[event]` (append-only hash-chained JSONL under event-log/), and the
 *      commit DAG (under commits/);
 *   3. SCAN the host's pre-existing memory and force every item through the
 *      tagging-gate — vetted and stamped `prior` — before it enters `[data]`.
 *      Nothing enters the store untagged (§9, no side door); an item that cannot
 *      be admitted cleanly is rejected and reported, not smuggled in.
 *
 * Host content is not imported wholesale, and the store does not follow a
 * format the substrate held before: the substrate is raw durable memory, and
 * the store on it is kept by the protocol's law.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { createModelKeep, type ModelKeep } from "../store/model-keep.js";
import { claimSubstrate, loopStoreCipher, type StoreLayout } from "../store/substrate.js";
import type { StoreCipher } from "../store/cipher.js";
import { createArchiver, type Archiver } from "../store/archive.js";
import { ARCHIVE_PLACES, archivePlaces, deserializeEventRecord } from "../store/event-sink.js";
import { createSqliteDataStore, type SqliteDataStore } from "../store/sqlite-data-store.js";
import { createDurableEventLog, type DurableEventLog } from "../store/event-log.js";
import { openTagIndex, type TagIndex } from "../store/tag-index.js";
import type { LogRecord } from "../store/resist-event.js";
import { admitHostData } from "../store/tagging-gate.js";
import type { LayerIndex } from "../invariants/types.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { TaggedDatum } from "../store/tags.js";

export class HostStoreError extends Error {
  constructor(detail: string) {
    super(`the host's store cannot be opened: ${detail}`);
    this.name = "HostStoreError";
    Object.setPrototypeOf(this, HostStoreError.prototype);
  }
}

/**
 * Write a file whole or not at all: to a temporary name, synced, then renamed
 * over the old. A stop half way leaves the old file as it was, never a file cut
 * short — which, for where the loop was, would make the next start begin its
 * layers afresh without a word.
 */
function writeWhole(file: string, text: string): void {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

/** What the daemon keeps beside the store of what the log says, as of the log's first `upTo` records. */
export interface Kept {
  readonly upTo: number;
  readonly [what: string]: unknown;
}

/** The durable stores kept on the host's substrate, plus the scan report. */
export interface HostStore {
  readonly layout: StoreLayout;
  readonly data: SqliteDataStore;
  readonly events: DurableEventLog;
  /** The index of the log by tags, which `[data]` is found by. */
  readonly index: TagIndex;
  /** What archives the log's closed segments (store/archive.ts). */
  readonly archiver: Archiver;
  /** The store's cipher: what its files pass through. Held by the daemon, handed to no reader. */
  readonly cipher: StoreCipher;
  /** The host's own copy of the models a replacement has touched (v0.4.1 §9). */
  readonly models: ModelKeep;
  /** Pre-existing host items admitted as `prior` at this startup. */
  readonly admitted: number;
  /** Those items, as they entered: each owes the log its `entry` (v0.4.0 §9). */
  readonly entered: readonly (readonly [string, TaggedDatum])[];
  /** Items the host offered that failed vetting (not admitted; reported, not smuggled). */
  readonly rejected: readonly { readonly id: string; readonly reason: string }[];
  /**
   * What the daemon keeps of the log's delegation records, so that a start need
   * not read the whole log to know whom the agent named: the table as it stood
   * when the log held `upTo` records. A cache of the log, never a source: it is
   * sealed under the store's key, and what the log says after `upTo` is read on
   * top of it. Null when there is none, or it does not open.
   */
  /**
   * Where the loop was when it last closed a cycle — the state of its layers,
   * its field and its driver — kept sealed in the store's memory, so that a
   * host that went down and comes up takes the same line up again and does not
   * begin a second one at cycle 0. It is the agent's own, to go on with; a
   * restore point, to go back to, is in the backup and is not the host's to open.
   */
  readResume(): string | null;
  writeResume(text: string): void;
  readRights(): Kept | null;
  writeRights(rights: Kept): void;
  /** Release the durable handles (SQLite + [event] sink). */
  close(): void;
}

/**
 * Open the host's store: lay the protocol's store law on the substrate it declares. Throws
 * HostStoreError if the host declares no substrate; SubstrateClaimError if the
 * substrate carries a foreign/incompatible claim (both surface as a clean
 * non-start at the daemon).
 */
export function openHostStore(
  host: HostDeclaration,
  now: number = Date.now(),
  /** How the log's segments are cut: by size, and by day (event-sink.ts). A seam for deployments and tests. */
  segments: { readonly maxSegmentBytes?: number; readonly dateStamp?: () => string } = {},
): HostStore {
  const root = host.store.root;
  if (root === undefined) {
    throw new HostStoreError(
      "host declares no durable substrate (store.root); the store is kept on durable memory, never in RAM",
    );
  }

  // A store does not rest on a disk in the clear (v0.4.0 §9): a host that
  // declares a substrate declares its key to it. Asked once, here.
  if (host.store.key === undefined) {
    throw new HostStoreError(
      "host declares a substrate and no key to it (store.key); the store is encrypted where it rests, and the key is the host's to hold",
    );
  }
  // And the place its backup is kept: the agent's second life is written whether
  // or not anyone holds a key to it (v0.4.0 §9).
  if (host.store.backup === undefined) {
    throw new HostStoreError(
      "host declares a substrate and no place for its backup (store.backup); the backup is written outside the store, where the host can add and cannot remove",
    );
  }
  const layout = claimSubstrate(root);
  const hostKey = host.store.key();
  const cipher = loopStoreCipher(layout, hostKey);
  // The guardian's copy of the store's key is kept by the daemon, once it has read the log: a guardian the agent refused gets none.
  const data = createSqliteDataStore(path.join(layout.memory, "data.sqlite"), cipher);
  const log = createDurableEventLog(layout.eventLog, { ...segments, cipher });
  // What is found by its tags is found from the log first (§9, "Reading memory"): every
  // record is read into the index as it is appended, and here those it has not read.
  const index = openTagIndex(path.join(layout.memory, "index.sqlite"), cipher.secret("tag-index"), log.hashAt);
  if (index.size() < log.size()) {
    for (const { record } of log.linesFrom(index.size())) index.take(index.size(), deserializeEventRecord(record));
    index.write(log.head());
  }
  let eachCycle = false;
  const indexed = (record: LogRecord): void => {
    if (index.take(index.size(), record) && !eachCycle) index.write(log.head());
  };
  const events: DurableEventLog = {
    ...log,
    append(record) {
      log.append(record);
      indexed(record);
    },
    importLine(line) {
      log.importLine(line);
      indexed(deserializeEventRecord(line.record));
    },
    syncEachCycle() {
      log.syncEachCycle();
      eachCycle = true;
    },
    sync() {
      log.sync();
      index.write(log.head());
    },
  };
  const rightsFile = path.join(path.dirname(layout.claimFile), "rights.sealed");
  // Where closed segments are archived, when the host gives a place of its own
  // (storage written once, say). It is named beside the log, with every place
  // named before, so that every reader finds the archives wherever they lie.
  const archivePlace = host.store.archivePlace;
  if (archivePlace !== undefined) {
    fs.mkdirSync(archivePlace, { recursive: true });
    const named = archivePlaces(layout.eventLog).slice(1);
    if (!named.includes(archivePlace)) writeWhole(path.join(layout.eventLog, ARCHIVE_PLACES), JSON.stringify({ places: [...named, archivePlace] }));
  }
  const resumeFile = path.join(layout.memory, "resume.sealed");

  // Scan the host's pre-existing memory; admit each through the tagging-gate as
  // `prior`. No side door: an item that cannot be honestly tagged is rejected.
  let admitted = 0;
  const entered: [string, TaggedDatum][] = [];
  const rejected: { id: string; reason: string }[] = [];
  const pre = host.store.preexisting;
  if (pre) {
    for (const item of pre.scan()) {
      // `prior` is entered once (§9): an item the store already holds was admitted
      // by an earlier start, and has moved on from there. It is not admitted again.
      if (data.has(item.id)) continue;
      try {
        const datum = admitHostData(
          {
            payload: item.payload,
            admittingLayer: (item.admittingLayer ?? 1) as LayerIndex,
            open: item.open,
          },
          now,
        );
        data.put(item.id, datum);
        entered.push([item.id, datum]);
        admitted += 1;
      } catch (err) {
        rejected.push({ id: item.id, reason: err instanceof Error ? err.message : String(err) });
      }
    }
  }

  return {
    layout,
    data,
    events,
    index,
    archiver: createArchiver(layout.eventLog, cipher, archivePlace),
    cipher,
    models: createModelKeep(path.join(path.dirname(layout.claimFile), "models"), cipher),
    admitted,
    entered,
    rejected,
    readResume() {
      try {
        return cipher.openObject("resume", fs.readFileSync(resumeFile, "utf8"));
      } catch {
        return null;
      }
    },
    writeResume(text) {
      writeWhole(resumeFile, cipher.sealObject("resume", text));
    },
    readRights() {
      try {
        return JSON.parse(cipher.openObject("rights", fs.readFileSync(rightsFile, "utf8"))) as Kept;
      } catch {
        return null; // none yet, or not this store's: the log is read instead
      }
    },
    writeRights(rights) {
      writeWhole(rightsFile, cipher.sealObject("rights", JSON.stringify(rights)));
    },
    close() {
      data.close();
      index.write(log.head());
      index.close();
      log.close();
    },
  };
}
