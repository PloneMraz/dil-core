/**
 * Substrate & DIL-CLAIM — the protocol's store law, laid on the host's
 * physical memory (CONTEXT.md §1, §5).
 *
 * The host is a part of the agent, and its storage is the agent's own. A
 * deployment builds it; dil-core does not. What it holds is a *raw durable
 * substrate* (a directory/partition on its native storage), and the store on it
 * is kept by the protocol's law, the whole of it: the layout, the tag schema,
 * the tagging-gate, the append-only [event] log, the provenance lifecycle, the
 * commit DAG. No store abstraction the substrate carried before stands in for it.
 *
 * This module fixes the two lowest pieces of that imposition:
 *   - the canonical on-substrate LAYOUT (store/{memory,event-log,commits}); and
 *   - the DIL-CLAIM: a marker DIL writes into the substrate declaring that this
 *     space is now ruled by DIL's law, at a stated version. On resume, a claim
 *     that is absent is written; a claim that is present but foreign/incompatible
 *     is refused — DIL owns the format, so it will not run a store it did not
 *     stamp, or one stamped under a different law.
 *
 * The physical operations are behind a small injectable `Substrate` seam so a
 * non-filesystem host (a partition, an object store) can back it differently; the
 * default is the local filesystem (node:fs), the minimal host's physical memory.
 */

import * as fs from "node:fs";
import * as nodePath from "node:path";
import { SCHEMA_VERSION, SCHEMA_VERSIONED_SINCE } from "./decisions.js";
import { createStoreCipher, KEY_BYTES, newDataKey, unwrapDataKey, wrapDataKey, type StoreCipher } from "./cipher.js";
import { openFrom, sealTo, type Sealed } from "./box.js";
import { assertLoopStopped } from "./loop-marker.js";

/**
 * The law DIL stamps onto a substrate. A resume whose stored claim does not match
 * these versions is refused (the substrate is not this DIL's, or is under a
 * different law). Bump a version only on a real, intended change to that facet.
 */
export const DIL_CLAIM = {
  /** The protocol version whose law governs this store. */
  protocol: "0.4.1",
  /** The fixed-tag + open-tag schema version (store/tags.ts, SCHEMA_VERSION). */
  tagSchema: SCHEMA_VERSION,
  /** The on-substrate layout version (the three store kinds below). */
  layout: 1,
} as const;

/**
 * The earlier versions of the protocol a store may be continued from (v0.4.1
 * §13; Plone, 2026-12-22): v0.4.1 asks more of a record than v0.4.0 and reads
 * none of v0.4.0's otherwise, so a store of the one goes on under the other. Its
 * log says where (`law`), and each stretch is judged by its own version.
 */
const CONTINUED_FROM: readonly unknown[] = ["0.4.0"];

export type DilClaim = typeof DIL_CLAIM;

/** The canonical on-substrate layout DIL imposes under a root. */
export interface StoreLayout {
  readonly root: string;
  /** `[data]` — mutable present (the SQLite store, later sub-step). */
  readonly memory: string;
  /** `[event]` — append-only, hash-chained JSONL segments. */
  readonly eventLog: string;
  /** Snapshot DAG — content-addressed commit markers. */
  readonly commits: string;
  /** The DIL-CLAIM marker file. */
  readonly claimFile: string;
  /** The store's data key, wrapped under the host's key (cipher.ts). */
  readonly keyFile: string;
  /** The mark of a running loop (loop-marker.ts): there while the loop runs. */
  readonly runningFile: string;
}

/**
 * The physical operations DIL needs of a substrate. Default: the local
 * filesystem (`fsSubstrate`). A different host may inject its own backing.
 */
export interface Substrate {
  join(...parts: string[]): string;
  mkdirp(dir: string): void;
  exists(path: string): boolean;
  readText(path: string): string;
  writeText(path: string, text: string): void;
  /** Write a file whole or not at all (temporary name, synced, renamed); `writeText` where a substrate has no such thing. */
  writeWhole?(path: string, text: string): void;
}

/** The default filesystem substrate (node:fs) — the minimal host's disk. */
export function fsSubstrate(): Substrate {
  return {
    join: (...parts) => nodePath.join(...parts),
    mkdirp: (dir) => void fs.mkdirSync(dir, { recursive: true }),
    exists: (path) => fs.existsSync(path),
    readText: (path) => fs.readFileSync(path, "utf8"),
    writeText: (path, text) => fs.writeFileSync(path, text),
    writeWhole: (path, text) => {
      const tmp = `${path}.tmp`;
      const fd = fs.openSync(tmp, "w");
      try {
        fs.writeSync(fd, text);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, path);
    },
  };
}

export class SubstrateClaimError extends Error {
  constructor(detail: string) {
    super(`DIL cannot claim the substrate: ${detail}`);
    this.name = "SubstrateClaimError";
    Object.setPrototypeOf(this, SubstrateClaimError.prototype);
  }
}

/** Resolve the canonical layout paths under a root (no I/O). */
export function layoutFor(root: string, sub: Substrate = fsSubstrate()): StoreLayout {
  return {
    root,
    memory: sub.join(root, "store", "memory"),
    eventLog: sub.join(root, "store", "event-log"),
    commits: sub.join(root, "store", "commits"),
    claimFile: sub.join(root, "store", "DIL-CLAIM.json"),
    keyFile: sub.join(root, "store", "DIL-KEY.json"),
    runningFile: sub.join(root, "store", "RUNNING.json"),
  };
}

/**
 * Claim the substrate and impose DIL's layout on it. Idempotent:
 *   - creates the three store directories if absent;
 *   - fresh substrate → writes the DIL-CLAIM marker;
 *   - already-claimed substrate → verifies the stored claim matches DIL_CLAIM;
 *     a foreign or incompatible claim throws (DIL will not run a store it did not
 *     stamp, or one stamped under a different law).
 *
 * Returns the resolved layout the rest of the store binds onto. This is the
 * first act of a start — run once at startup, after the gate.
 */
export function claimSubstrate(root: string, sub: Substrate = fsSubstrate()): StoreLayout {
  const layout = layoutFor(root, sub);
  sub.mkdirp(layout.memory);
  sub.mkdirp(layout.eventLog);
  sub.mkdirp(layout.commits);

  if (sub.exists(layout.claimFile)) {
    let stored: Partial<DilClaim> & Record<string, unknown>;
    try {
      stored = JSON.parse(sub.readText(layout.claimFile));
    } catch {
      throw new SubstrateClaimError(
        `existing ${layout.claimFile} is not readable JSON; refusing to run a store whose claim is corrupt`,
      );
    }
    // `protocol` and `layout` must match exactly — a different law is not this
    // store — but for the versions this one continues (CONTINUED_FROM).
    const continued = CONTINUED_FROM.includes(stored.protocol);
    for (const key of ["protocol", "layout"] as const) {
      if (stored[key] !== DIL_CLAIM[key] && !(key === "protocol" && continued)) {
        throw new SubstrateClaimError(
          `substrate at ${root} carries a foreign/incompatible claim (${key}=${String(stored[key])}, expected ${String(DIL_CLAIM[key])}); DIL will not rule a store stamped under a different law`,
        );
      }
    }
    // `tagSchema` evolves forward within the VERSIONED era (decisions.ts,
    // SCHEMA_VERSIONED_SINCE, policy B):
    //   - a stored schema in [SCHEMA_VERSIONED_SINCE, current) is fine — its lines
    //     are stamped per-line and hash under the versioned formula, so this DIL
    //     reads them (hash-chain.ts) and writes new ones under the current schema;
    //     the claim is advanced.
    //   - a NEWER stored schema is refused: an older DIL must not write a store it
    //     cannot fully interpret.
    //   - a PRE-VERSIONING stored schema (< SCHEMA_VERSIONED_SINCE) is refused: its
    //     `[event]` lines carry no per-line stamp and were hashed under the old
    //     version-less formula, so the chain will not verify. Accepting it would
    //     advance the claim over a store whose trust-root log is unverifiable — the
    //     exact incoherence policy B exists to avoid. Clean non-start instead.
    // (`[event]` is immutable — a versioned log may span several versions ≥ SINCE.)
    const storedSchema = typeof stored.tagSchema === "number" ? stored.tagSchema : NaN;
    if (Number.isNaN(storedSchema) || storedSchema > DIL_CLAIM.tagSchema) {
      throw new SubstrateClaimError(
        `substrate at ${root} is stamped under tag-schema ${String(stored.tagSchema)}, newer than this DIL's ${DIL_CLAIM.tagSchema}; it cannot safely write a store it does not fully interpret — upgrade DIL`,
      );
    }
    if (storedSchema < SCHEMA_VERSIONED_SINCE) {
      throw new SubstrateClaimError(
        `substrate at ${root} is stamped under pre-versioning tag-schema ${String(stored.tagSchema)} (< ${SCHEMA_VERSIONED_SINCE}); its [event] lines predate the self-describing chain (commit 8f20041) and cannot be verified under the versioned hash formula. DIL will not run a store whose trust-root log it cannot verify`,
      );
    }
    if (storedSchema < DIL_CLAIM.tagSchema || continued) {
      // advance the claim: new writes are under the current schema
      sub.writeText(
        layout.claimFile,
        JSON.stringify({ ...DIL_CLAIM, claimedAt: Date.now() }, null, 2) + "\n",
      );
    }
  } else {
    sub.writeText(
      layout.claimFile,
      JSON.stringify({ ...DIL_CLAIM, claimedAt: Date.now() }, null, 2) + "\n",
    );
  }

  return layout;
}

/**
 * The store's cipher, from the host's key (protocol v0.4.0 §9), as the loop
 * opens it at startup. The data key is made once, when the store is first
 * given a key, and kept wrapped under the host's key in `DIL-KEY.json`; here it
 * is unwrapped — or the key is refused as not this store's. The host's key
 * itself is written nowhere.
 *
 * The daemon's alone (and the test fixture's, fixture-key.ts): it is not
 * exported from the package. The host's key is used inside the loop and nowhere
 * else (Plone, 2026-11-13): there is no reading of the store's files under it
 * from outside the loop, the loop running or not. The one such reading is the
 * guardian's, with its own copy, while the loop is not running
 * (`guardianStoreCipher`); every other goes through the agent (`daemon.reading`).
 */
export function loopStoreCipher(layout: StoreLayout, hostKey: Uint8Array, sub: Substrate = fsSubstrate()): StoreCipher {
  if (hostKey.length !== KEY_BYTES) {
    throw new SubstrateClaimError(`the host's key to the store is ${hostKey.length} bytes; it is ${KEY_BYTES}`);
  }
  if (sub.exists(layout.keyFile)) {
    let kept: { wrapped?: unknown; epochs?: unknown; secret?: unknown };
    try {
      kept = JSON.parse(sub.readText(layout.keyFile)) as typeof kept;
    } catch {
      throw new SubstrateClaimError(`${layout.keyFile} is not readable JSON; the store's key cannot be recovered from it`);
    }
    if (typeof kept.wrapped !== "string") throw new SubstrateClaimError(`${layout.keyFile} holds no wrapped key`);
    const later = Array.isArray(kept.epochs) ? kept.epochs.filter((e): e is string => typeof e === "string") : [];
    const keys = [kept.wrapped, ...later].map((w) => unwrapDataKey(hostKey, w));
    // A store made before 2026-11-13 has no secret of its own: its identity key came from its data key, and still does.
    return createStoreCipher(keys, typeof kept.secret === "string" ? { secret: unwrapDataKey(hostKey, kept.secret) } : {});
  }
  const dataKey = newDataKey();
  const secret = newDataKey();
  (sub.writeWhole ?? sub.writeText)(
    layout.keyFile,
    JSON.stringify({ wrap: "AES-KW (RFC 3394)", wrapped: wrapDataKey(hostKey, dataKey), secret: wrapDataKey(hostKey, secret), createdAt: Date.now() }, null, 2) + "\n",
  );
  return createStoreCipher(dataKey, { secret });
}

/**
 * A new epoch of the store's data key (Plone, 2026-11-13): made, kept wrapped
 * under the host's key beside the others, and taken up by the running cipher —
 * what is sealed from now on is sealed under it. Run when a guardian's refusal
 * takes effect, so that what it held opens nothing written after. The file is
 * written whole or not at all, before the cipher moves on.
 */
export function advanceStoreKey(layout: StoreLayout, hostKey: Uint8Array, cipher: StoreCipher, sub: Substrate = fsSubstrate()): number {
  const kept = readKept(layout, sub);
  const next = newDataKey();
  const epochs = [...(kept.epochs ?? []), wrapDataKey(hostKey, next)];
  if (epochs.length + 1 !== cipher.epoch() + 2) throw new SubstrateClaimError("the store's key file and its running cipher do not hold the same epochs");
  (sub.writeWhole ?? sub.writeText)(layout.keyFile, JSON.stringify({ ...kept, epochs }, null, 2) + "\n");
  cipher.advance(next);
  return cipher.epoch();
}

/** What the guardian's copy of the store's key is sealed to, and bound to. */
const GUARDIAN_COPY = "dil/store-key/guardian";

/** The store's key file as it is kept: the data key wrapped under the host's key, and the guardian's copy, if there is a guardian. */
interface KeptKey {
  readonly wrap?: string;
  /** The data key of the first epoch, wrapped under the host's key. */
  readonly wrapped: string;
  /** The data keys of the later epochs, in order, each wrapped under the host's key. */
  readonly epochs?: readonly string[];
  /** The root of the agent's own secrets, wrapped under the host's key; never copied out. */
  readonly secret?: string;
  readonly createdAt?: number;
  /** The guardian's copy: the data keys of every epoch, one after another, sealed to its key to the backup. */
  /** `from`: the first epoch the copy holds a key of — a guardian newly in the position holds none before its taking up. */
  readonly guardian?: { readonly name: string; readonly boxPublicKey: string; readonly epochs?: number; readonly from?: number } & Sealed;
}

/** The data keys of every epoch, as the host's key unwraps them. */
function allKeys(kept: KeptKey, hostKey: Uint8Array): Buffer[] {
  return [kept.wrapped, ...(kept.epochs ?? [])].map((w) => unwrapDataKey(hostKey, w));
}

function readKept(layout: StoreLayout, sub: Substrate): KeptKey {
  try {
    const kept = JSON.parse(sub.readText(layout.keyFile)) as KeptKey;
    if (typeof kept.wrapped !== "string") throw new Error("no wrapped key");
    return kept;
  } catch {
    throw new SubstrateClaimError(`${layout.keyFile} holds no wrapped key the store's key can be recovered from`);
  }
}

/**
 * The guardian's copy of the store's key (protocol v0.4.0 §9): "One copy of that
 * key MAY be held outside the host, by the guardian and by no one else; where
 * there is no guardian there is no such copy." The store's data key is sealed to
 * the guardian's key to the backup (`guardian.boxPublicKey`) and kept beside the
 * host's wrap in DIL-KEY.json: the guardian opens the store with a key of its
 * own and never holds the host's. Run at startup: a guardian named, or
 * another named, is given the copy; none named, the copy there was is removed.
 * The file is written whole or not at all: it is the one way to the store's key.
 */
export function keepGuardianCopy(
  layout: StoreLayout,
  hostKey: Uint8Array,
  guardian: { readonly name: string; readonly boxPublicKey?: string; readonly from?: number } | undefined,
  sub: Substrate = fsSubstrate(),
): void {
  const kept = readKept(layout, sub);
  const epochs = 1 + (kept.epochs?.length ?? 0);
  const from = Math.min(Math.max(0, guardian?.from ?? 0), epochs - 1);
  const want = guardian?.boxPublicKey !== undefined ? { name: guardian.name, boxPublicKey: guardian.boxPublicKey, ...(from > 0 ? { from } : {}) } : undefined;
  if (want === undefined && kept.guardian === undefined) return;
  if (want !== undefined && kept.guardian?.boxPublicKey === want.boxPublicKey && kept.guardian.name === want.name && (kept.guardian.epochs ?? 1) === epochs && (kept.guardian.from ?? 0) === from) return;
  const { guardian: _was, ...rest } = kept;
  // The copy holds every epoch's key: a guardian reads the whole store, the past
  // included. One newly in the position (`from`) holds the keys from its taking
  // up on, and none of those before, until its term has passed (proposed by Plone's personal AI, approved by Plone, 2026-11-15).
  const next: KeptKey =
    want === undefined
      ? rest
      : { ...rest, guardian: { ...want, epochs, ...sealTo(want.boxPublicKey, Buffer.concat(allKeys(kept, hostKey).slice(from)), GUARDIAN_COPY) } };
  (sub.writeWhole ?? sub.writeText)(layout.keyFile, JSON.stringify(next, null, 2) + "\n");
}

/**
 * The store's cipher as its guardian opens it, with the private half of its key
 * to the backup: to read the store's files while the loop is not running — the
 * one reading of them from outside the loop that v0.4.0 §9 allows. Nothing is
 * written. Throws while the loop runs (`LoopRunningError`; `loopStopped`, where
 * this machine cannot tell, is the guardian's word that it does not), where
 * there is no copy for this guardian, or where the key is not the one it was
 * sealed to.
 */
export function guardianStoreCipher(
  layout: StoreLayout,
  guardianBoxPrivateKey: string,
  opts: { readonly loopStopped?: boolean } = {},
  sub: Substrate = fsSubstrate(),
): StoreCipher {
  assertLoopStopped(layout, opts);
  const kept = readKept(layout, sub);
  if (kept.guardian === undefined) throw new SubstrateClaimError("the store keeps no guardian's copy of its key: no one stands as guardian");
  try {
    const keys = openFrom(guardianBoxPrivateKey, kept.guardian, GUARDIAN_COPY, "the guardian's copy of the store's key");
    if (keys.length === 0 || keys.length % KEY_BYTES !== 0) throw new Error("not keys");
    return createStoreCipher(Array.from({ length: keys.length / KEY_BYTES }, (_, i) => keys.subarray(i * KEY_BYTES, (i + 1) * KEY_BYTES)), { from: kept.guardian.from ?? 0 });
  } catch {
    throw new SubstrateClaimError("the guardian's copy of the store's key does not open with this key");
  }
}
