/**
 * Requisition — DIL imposes its store law on the host's substrate at startup
 * (CONTEXT.md §1, §5, §6; the sovereign principle).
 *
 * This is "the king sits down": run once at startup (after the precondition gate
 * qualifies), it takes the host's raw durable substrate and imposes DIL's entire
 * store law on it. In order:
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
 * DIL does not import host content wholesale and does not conform to the host's
 * storage format — it requisitions raw physical memory and rules it.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { claimSubstrate, openStoreCipher, type StoreLayout } from "../store/substrate.js";
import type { StoreCipher } from "../store/cipher.js";
import { createSqliteDataStore, type SqliteDataStore } from "../store/sqlite-data-store.js";
import { createDurableEventLog, type DurableEventLog } from "../store/event-log.js";
import { createDirCommitStore, type CommitStore } from "../store/commit-store.js";
import { admitHostData } from "../store/tagging-gate.js";
import type { LayerIndex } from "../invariants/types.js";
import type { HostDeclaration } from "../host/declaration.js";
import type { TaggedDatum } from "../store/tags.js";

export class RequisitionError extends Error {
  constructor(detail: string) {
    super(`DIL cannot requisition the host: ${detail}`);
    this.name = "RequisitionError";
    Object.setPrototypeOf(this, RequisitionError.prototype);
  }
}

/** The durable stores DIL rules on the requisitioned substrate, plus the scan report. */
export interface Requisitioned {
  readonly layout: StoreLayout;
  readonly data: SqliteDataStore;
  readonly events: DurableEventLog;
  readonly commits: CommitStore;
  /** The store's cipher: what its files pass through. Held by the daemon, handed to no reader. */
  readonly cipher: StoreCipher;
  /** Pre-existing host items admitted as `prior` by this requisition. */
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
  readRights(): { readonly upTo: number; readonly delegates: readonly (readonly [string, unknown])[] } | null;
  writeRights(rights: { readonly upTo: number; readonly delegates: readonly (readonly [string, unknown])[] }): void;
  /** Release the durable handles (SQLite + [event] sink). */
  close(): void;
}

/**
 * Requisition the host's substrate and impose DIL's store law. Throws
 * RequisitionError if the host declares no substrate; SubstrateClaimError if the
 * substrate carries a foreign/incompatible claim (both surface as a clean
 * non-start at the daemon).
 */
export function requisition(host: HostDeclaration, now: number = Date.now()): Requisitioned {
  const root = host.store.root;
  if (root === undefined) {
    throw new RequisitionError(
      "host declares no durable substrate (store.root); DIL requisitions physical memory, it does not run its store in RAM",
    );
  }

  // A store does not rest on a disk in the clear (v0.4.0 §9): a host that
  // declares a substrate declares its key to it. Asked once, here.
  if (host.store.key === undefined) {
    throw new RequisitionError(
      "host declares a substrate and no key to it (store.key); the store is encrypted where it rests, and the key is the host's to hold",
    );
  }
  const layout = claimSubstrate(root);
  const cipher = openStoreCipher(layout, host.store.key());
  const data = createSqliteDataStore(path.join(layout.memory, "data.sqlite"), cipher);
  const events = createDurableEventLog(layout.eventLog, { cipher });
  const commits = createDirCommitStore(layout.commits, cipher);
  const rightsFile = path.join(path.dirname(layout.claimFile), "rights.sealed");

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
    commits,
    cipher,
    admitted,
    entered,
    rejected,
    readRights() {
      try {
        return JSON.parse(cipher.openObject("rights", fs.readFileSync(rightsFile, "utf8"))) as ReturnType<Requisitioned["readRights"]>;
      } catch {
        return null; // none yet, or not this store's: the log is read instead
      }
    },
    writeRights(rights) {
      fs.writeFileSync(rightsFile, cipher.sealObject("rights", JSON.stringify(rights)));
    },
    close() {
      data.close();
      events.close();
    },
  };
}
