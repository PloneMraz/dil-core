/**
 * Declared DECIDE@IMPL choices for the experience store (protocol §10, §12).
 *
 * The protocol leaves these open *on purpose*; a conforming implementation MUST
 * fill each and MUST declare the value it chose (protocol §12, AGENTS.md "Do NOT
 * invent the deferred constants"). This file is that declaration: every
 * representational/numeric choice the store makes is named here, with its
 * rationale, so nothing downstream is hardcoded silently.
 *
 * These choices are for the *minimal host you fully control* (build order step
 * 5). They are environment decisions, not protocol law; a different host may
 * declare differently without changing the protocol.
 */

/**
 * The store schema version — bumped whenever the meaning or domain of a fixed tag
 * changes. Provenance went from 3 values to 5 at v0.3.2 (prior/running/scar →
 * prior/running/simulated/projected/scar), the change that motivates this
 * versioning. Because `[event]` is immutable — a written record is never edited —
 * the log is **self-describing** from version 2 on: every persisted line is
 * stamped with the SCHEMA_VERSION it was written under (hash-chain.ts), so a
 * reader interprets each record by its own version, and the DIL-CLAIM records the
 * current one (substrate.ts).
 *   1 → the original 3-state provenance (prior/running/scar). PRE-VERSIONING: these
 *       lines carry NO per-line stamp and were hashed under the old, version-less
 *       formula (commit 8f20041 introduced both the stamp and the current formula
 *       together, landing straight at version 2). They are not part of the
 *       versioned chain — see SCHEMA_VERSIONED_SINCE.
 *   2 → v0.3.2's 5-state provenance graph (adds simulated, projected). First
 *       versioned schema: stamped per line, hashed with the version-inclusive
 *       formula.
 *   3 → v0.3.3's 6-state graph (adds `nascent`, a datum the agent writes anew),
 *       entries by origin (region returns and the cycle datum enter at
 *       `running`), and the `revision` record.
 *   4 → v0.3.7's `read` record: what T5 read of `[data]`, by id, for what
 *       (§9 "Reading memory").
 *   5 → v0.3.9's `read-record` record: what T5 read of `[event]`, by seq, for
 *       what (§9 "Reading the record").
 *   6 → v0.4.0: the `entry` record, carrying the datum as it entered, content and
 *       all; and the `revision` record carrying what changed and a digest of
 *       the content after (§9 "Tagging-gate", "Revision is not entry"). From
 *       here on what a datum held at any cycle reads back from the log alone.
 *   7 → v0.4.1: the `recording` and `conversion` records, what a sense organ
 *       took in and what a converter made of it, apart (§4); and the `law`
 *       record, from which on a log begun under an earlier version is judged by
 *       a later one (§13).
 */
export const SCHEMA_VERSION = 7;

/**
 * The first schema version under the self-describing, version-stamped chain — the
 * boundary of the versioned `[event]` chain. A line below it (a "pre-versioning"
 * line, carrying no schemaVersion and hashed under the old version-less formula)
 * is NOT verifiable by the current verifier and is refused, with an explicit
 * version reason, both by the chain walker (hash-chain.ts) and — before a store is
 * ever run — by the substrate claim check (substrate.ts refuses a store stamped
 * below this).
 *
 * DECIDE@IMPL policy, HONEST STATUS — not derivable from the protocol. §9 fixes
 * that `[event]` is immutable and the one trust root, but not how a verifier
 * treats logs written under an earlier, incompatible hash formula. Two policies
 * were weighed:
 *
 *   CHOSEN (B) — Draw a hard boundary. Pre-versioning logs are declared outside
 *     the versioned chain: the verifier rejects a pre-versioning line by version
 *     (not a vague "content break"), and the substrate refuses a store stamped
 *     below this boundary as a clean non-start, so the system never reaches the
 *     incoherent state of a claim advanced over a store whose chain will not
 *     verify. Rationale for dil-core at 0.1.0: there are no external users and
 *     pre-versioning stores are disposable development artifacts, so continuity
 *     with them is not worth a permanent dual-format branch in the trust-root
 *     verifier. The boundary is ONE-TIME: the hash formula is frozen from version
 *     2 on (the version slot is permanent), so 2→3→… bumps stay verifiable; only
 *     the pre-versioning era is cut off.
 *
 *   REJECTED (A) — A verifier branch that re-hashes pre-versioning lines under the
 *     old, version-less formula, keeping old logs readable. Its security cost is
 *     near-zero (a tamperer altering any line still must rewrite the whole tail,
 *     format notwithstanding), but it permanently forks the one trust-root verifier
 *     for a format that no live store meaningfully uses. If real users or durable
 *     stores existed, A would be the honest choice — revisit this before 1.0 if
 *     that changes.
 */
export const SCHEMA_VERSIONED_SINCE = 2;

/** DECIDE@IMPL tag F — store representation. */
export const STORE_REPRESENTATION =
  "[data] = SQLite (node:sqlite) under store/memory/; [event] = append-only hash-chained JSONL under store/event-log/; RAM holds only bounded caches, never the store of record" as const;
/**
 * Rationale (declared choice, not invented): the store-of-record lives on the
 * host's *durable substrate* (CONTEXT §5), never in RAM. `[data]` (mutable
 * present) is a SQLite table via `node:sqlite` — SQLite built into Node, so it is
 * synchronous (matching the DataStore interface) and needs no external dependency
 * or native build (sqlite-data-store.ts). `[event]` (append-only) stays JSONL +
 * sha256 hash chain, the tamper-evident audit artifact (event-sink.ts). RAM is a
 * bounded working cache only. The in-memory Map (`createDataStore`) and array
 * `[event]` log are demoted to TEST FIXTURES. A different host may back the
 * substrate differently (via the Substrate seam, substrate.ts) or choose another
 * durable engine (e.g. better-sqlite3) behind the same DataStore interface.
 *
 * File-backed layout (DECIDE@IMPL tag F — the directory boundary IS the
 * rollback boundary). One parent root, `store/`, named after the ring itself
 * (§3: "[data], [event] — the two store kinds"):
 *
 *   <deployment root>/store/
 *     memory/      — [data] and restorable working state: the ONLY location a
 *                    recovery/rollback rewrites (mutable by design)
 *     event-log/   — [event] segments: append-only, records read-only forever;
 *                    NEVER rolled back — it keeps recording through a rollback
 *     commits/     — content-addressed markers: append-only; a rollback ADDS a
 *                    fork marker, it never deletes one
 *
 * `event-log/` and `commits/` sit BESIDE memory/, not inside it: they are
 * outside the loop's mutable reach, which is what makes them trustworthy as
 * evidence about it. (The whole store is the agent's memory, v0.4.1 §9; the folder named memory/
 * holds the part of it that is revised, and what can be made again from the log,
 * the index by tags. The history beside it the agent reads and never alters.) Store-kind is
 * carried by *location*, not by a name prefix; an item's human-readable name is
 * the derived projection of its tags (display-name.ts), not a place tags live.
 */

/**
 * DECIDE@IMPL tag F — where the content a datum enters with is kept (v0.4.0 §9:
 * "held in the record, or held once under a content address the record names").
 */
export const ENTRY_CONTENT = "inline: the `entry` record carries the datum whole" as const;
/**
 * Rationale (declared, not derived): held in the record, the log stays one
 * artifact — one chain covers what happened and what it happened to, and a
 * reader needs nothing beside it. The cost is a content written again wherever
 * it enters again; a content address would hold it once, at the price of a
 * second thing to keep, verify, back up and encrypt as the log is. Revisit with
 * measurements if entering contents repeat heavily.
 */

/**
 * DECIDE@IMPL tag F — whether a recording is kept (v0.4.1 §4: it SHOULD be, "as
 * any datum's content is").
 */
export const RECORDING_KEPT =
  "kept where the host hands its content over: a datum of its own, whole in its `entry`; where the host hands over its digest alone, not kept, and its first conversion says so" as const;
/**
 * Rationale (declared, not derived): only the host knows whether it still holds
 * what the organ took in, and what keeping it costs. Without it an error of the
 * organ and an error of the converter can no longer be told apart; so the driver
 * keeps whatever it is given and drops nothing of its own accord.
 */

/**
 * DECIDE@IMPL — below this many characters, the two texts together, a revised
 * string is recorded whole (before and after); from it on, as the one place
 * that changed (content-diff.ts). A bound on bookkeeping, not on what is kept:
 * either form reads back exactly.
 */
export const SPLICE_MIN = 64;

/**
 * DECIDE@IMPL tag F — the cipher and format of the store's encryption (v0.4.0
 * §9: "It is encrypted where it rests, and the key that decrypts it is the
 * agent's and does not leave the host").
 */
export const STORE_ENCRYPTION =
  "AES-256-GCM, each record sealed on its own under a key derived (HKDF-SHA256) from the store's data key for its segment, its datum or its object; the data key kept wrapped (AES-KW, RFC 3394) under the host's key in store/DIL-KEY.json; the data key in epochs (at most 128), a new one when a guardian's refusal takes effect, each sealed thing naming its epoch; the agent's own secrets from a root of their own, wrapped under the host's key and never copied out" as const;
/**
 * Rationale (declared, not derived; cipher.ts):
 *   - TWO KEYS, as Cryptomator's published vault format keeps them. The host's
 *     key wraps the data key and seals nothing else, so who holds the host's
 *     key can change without the store being encrypted again. The host's key is
 *     asked once, at startup (`host.store.key`), and written nowhere.
 *   - EACH RECORD ON ITS OWN (Plone, 2026-11-11: this first, then measure). A
 *     line of the log stays a line, opening with its place in the chain in the
 *     clear, so a read may begin at any place without opening what lies before
 *     it — the agent's reach over the whole log (§9) costs what it scans. The
 *     price is compression: a record is deflated before it is sealed, alone,
 *     and what records share is not squeezed out. Sealing closed segments in
 *     blocks would win that back at the cost of opening a block to read a line.
 *   - A KEY FOR EACH segment, datum and object, derived from the data key, so
 *     that no key seals more than a bounded number of messages under random
 *     96-bit nonces.
 *   - WHAT STAYS IN THE CLEAR: the layout (file names, segment dates, sizes), a
 *     record's place in the chain, a datum's id in `[data]`, the names of the
 *     commit store's objects (hashes of what they hold), and DIL-CLAIM.json.
 *     None is content; a deployment that must hide them too puts the store on
 *     an encrypted volume as well.
 */

/**
 * DECIDE@IMPL — how many opened data the `[data]` store keeps at hand while the
 * store is encrypted (sqlite-data-store.ts). A bound on memory: the store of
 * record is the sealed row on disk, and a kept datum is used only while the row
 * still holds the text it was opened from.
 */
export const DATA_OPENED_AT_HAND = 4096;

/**
 * DECIDE@IMPL tag F — the archiving of closed segments of the `[event]` log
 * (Plone, 2026-11-12). A segment is closed when a later one exists; it is then
 * kept a second way, its lines unchanged, in blocks compressed and sealed
 * (archive-format.ts), and the segment it was made of is removed once the
 * archive is verified line for line and its `archive` record is in the log.
 */
export const ARCHIVE = "closed segments, in blocks of ARCHIVE_BLOCK_LINES lines, Brotli at ARCHIVE_QUALITY, sealed block by block; done a few blocks a cycle, between cycles" as const;
/** Lines in one block: what one read of an archived stretch opens. */
export const ARCHIVE_BLOCK_LINES = 4096;
/**
 * Brotli's quality. Measured on the reference loop's log (2026-11-12): quality 1
 * compresses a block 7.97 times in 4.5 ms, quality 9 8.04 times in 108 ms,
 * quality 11 9.9 times in 4 s. The first is chosen: nearly all the gain, at a
 * cost the loop does not feel.
 */
export const ARCHIVE_QUALITY = 1;
/** Blocks archived between two cycles, at most: archiving is spread, so the loop is never held up by it. */
export const ARCHIVE_BLOCKS_PER_CYCLE = 2;
/**
 * Rationale: ARCHIVE_BLOCK_LINES and ARCHIVE_BLOCKS_PER_CYCLE together bound
 * what a cycle pays and how fast a closed segment is archived: the reference
 * loop writes about ninety lines a cycle, so two blocks a cycle archive some
 * ninety times faster than lines are written. Measured over 4,000 cycles of
 * scripts/measure-store.mjs (2026-11-12): the log is 49 MB where it was 168 MB,
 * and the run 121 s where it was 100 s — reading a block from the segment,
 * checking its chain and sealing it, not only compressing it.
 */

/**
 * DECIDE@IMPL — how many of the lines last written the durable log keeps at hand,
 * as they were written: what a commit ships to the backup is read from them, not
 * from disk (event-log.ts). A bound on memory: between this and twice this many
 * lines, about one to two hundred cycles of the reference loop's. A shipment that
 * reaches further back reads from disk.
 */
export const RECENT_LINES = 8192;

/**
 * DECIDE@IMPL — whether a line of the log is deflated before it is sealed
 * (cipher.ts). It is not: a closed segment is archived, its lines compressed
 * together (ARCHIVE), and the archive's size does not depend on how the
 * segment's lines lay. What deflating each line bought was the live segment's
 * size alone. Measured over 4,000 cycles of scripts/measure-store.mjs
 * (2026-11-12): the lines of a live segment take 44% more room unsqueezed
 * (58.9 MB against 41.0 for the same lines), and the run is some 19% quicker.
 * A line deflated before still reads: the flag it is sealed with says so.
 * What `[data]` holds is still deflated: it is never archived.
 */
export const LINES_DEFLATED = false;

/** DECIDE@IMPL tag F — index keys. */
export const INDEX_KEYS = ["source_id", "provenance"] as const;
/**
 * Rationale: the two access paths the loop and an auditor actually need.
 *
 * `[data]` is also searched by its OPEN tags, when T3 queries the store
 * (§6.4): a datum answers a cue when its open tags carry every pair of it
 * (loop/store-query.ts). That is not a third key declared here but the open
 * layer used as §9 already requires it to be usable — each key denoting the same
 * dimension wherever it appears. Which keys a host describes its arrivals with is
 * the open-tag registry below.
 */

/** DECIDE@IMPL tag F — what `[data]` is found by its tags with, and of which cycles (Plone, 2026-12-23). */
export const TAG_INDEX =
  "an index of the [event] log beside [data] (memory/index.sqlite): for each tag, the places of the log at which data came to carry it, each tag kept as a mark (HMAC-SHA256 under a secret of the store, cut short); made from the log alone, only added to, thrown away and made again where it is not of the log it lies beside; what it names is looked up in [data] before it is an answer" as const;
/**
 * Rationale: from the log first, and then `[data]`, as Plone put it: the log lies in the
 * order things happened, so a time is found in it at once. Read line by line it is slow
 * where what is looked for is long past, since it holds some fifteen lines for each datum.
 * Measured on an encrypted store of 9,000 data and 134,000 records, for at most 64 data:
 * all of `[data]` opened, as before, 1,050 ms; the log read back, 70 ms where the time is
 * known and 3,000 where it is not; by the index, 1 ms or less.
 */
/** How it is made: an index made otherwise is made again. */
export const TAG_INDEX_VERSION = 1;
/** Of the digest of a tag, how many bytes are its mark. */
export const TAG_INDEX_MARK_BYTES = 16;
/** How many data it names at a time, to whoever is looking. */
export const TAG_INDEX_PAGE = 64;
/** How far it counts the data that carry a tag, to begin from the rarest of those looked for. */
export const TAG_INDEX_COUNTED = 4096;
/** Of how many of the tags met last it keeps the number at hand. */
export const TAG_INDEX_AT_HAND = 4096;
/**
 * Rationale: two tags of one mark would only cost a look at a datum that does not carry
 * the one looked for, and at 16 bytes none are expected to meet. It is committed when
 * the log is synced, without waiting for a disk (SQLite's write-ahead log): what is lost
 * with the power is read from the log again at the next start. Tunable, NOT derived.
 */

/** DECIDE@IMPL tag F — [event] durability. */
export const EVENT_DURABILITY =
  "in-memory by default; optional append-only JSONL file sink (event-sink.ts)" as const;
/**
 * Rationale: the in-memory [event] log is append-only with read-only records but
 * dies with the process, so on its own it is not audit-ready after the run. A
 * deployment that needs durability wires a JSONL file sink into `createEventLog`
 * (a durable daemon is configured by passing a sink-backed [event] log); each
 * appended record is mirrored to disk, fsynced, one immutable line per record,
 * with tags serialized in the fixed order. The default stays in-memory so tests
 * need no filesystem. This provides DURABILITY; tamper-evidence at rest is
 * provided by the hash chain (EVENT_TAMPER_EVIDENCE below).
 */

/** DECIDE@IMPL tag F — write policy for the [event] log. */
export const EVENT_WRITE_POLICY = "store-all" as const;
/**
 * Rationale: the [event] log is the audit trace (protocol §9, §13). A
 * selective-write policy could drop a record an auditor needs; the trusted
 * artifact must keep every record. Selectivity, if ever wanted, belongs to
 * [data], not [event].
 */

/**
 * DECIDE@IMPL tag F — the open-tag registry beyond `domain`.
 *
 * The protocol fixes no industry vocabulary of open-tag keys (protocol §9,
 * "Open-tag discipline"): which keys exist beyond the mandatory `domain`, and
 * what each means, is environment-specific and declared here. Protocol §9 does
 * set a floor of at least three open tags per datum (one being `domain`), each
 * describing a real dimension — a floor on honest description, not a quota to
 * pad; a tag invented merely to reach the count, that does not describe the
 * datum, fabricates data to fill a gap, which the loop forbids.
 *
 * For the minimal host we declare the registry FREE-FORM: only `domain` is
 * required (enforced at the tagging-gate); any other key is permitted so long as
 * it is not a verdict. An empty `OPEN_TAG_REGISTRY` means "no fixed vocabulary
 * declared". A real, industry-specific deployment replaces this with its own
 * keys and their definitions (e.g. platform, role, region, env) and MAY then
 * enforce them — that enforcement is intentionally not built here.
 */
export const OPEN_TAG_REGISTRY = "free-form" as const;
/**
 * Declared well-known keys: those the reference gives of itself, the first four by the
 * host for a return of the region (loop/cycle.ts, `admitReturn`), `form` by whoever gives
 * knowledge beforehand (mind/priors.ts), the last by the mind.
 * A deployment adds its own: key → human-readable definition. A tag is for finding a
 * datum again, and defines nothing (§9).
 */
export const OPEN_TAG_DEFINITIONS: Readonly<Record<string, string>> = Object.freeze({
  about: "the thing the datum is of",
  says: "what it says of that thing, where that is short enough to look for",
  source: "the channel it came by, or the part of the agent that made it",
  format: "the form its content has",
  form: "for knowledge given beforehand: when-then, where it is in the form thought works on",
  kind: "what it was taken to be when it was tagged: a guess, a likeness; with -set-aside, one that by its record lately failed more often than it held",
});

/** DECIDE@IMPL tag F — store scope. */
export const STORE_SCOPE = "private" as const;
/**
 * Rationale: the minimal host serves one agent. A private store MUST carry the
 * resistance-retrieval channel, otherwise drift is certain (protocol §10); that
 * channel is wired when the loop's Mode-B anchor lands (stage 4+). A shared
 * store is a later, multi-agent decision.
 */

/** DECIDE@IMPL tag G — depth of the per-[event] context anchor. */
export const CONTEXT_ANCHOR_DEPTH = "full-field-state" as const;
/**
 * Rationale: each [event] anchors the *full* field-state of its cycle (not a
 * minimal context-trace), so a third party can re-appraise an event under its
 * original context with maximum fidelity (protocol §8.5, §9). This trades
 * storage cost for audit fidelity — the chosen trade for this host.
 */

/** DECIDE@IMPL tag F — [event] log length policy and segmentation. */
export const MAX_SEGMENT_BYTES = 64 * 1024 * 1024;
export const EVENT_LOG_SEGMENTATION =
  "daily segments `event-log-yyyymmdd.jsonl`, overflowing to `-002`, `-003`… when a segment would exceed MAX_SEGMENT_BYTES; records never split across files; the hash chain continues across segments" as const;
/**
 * Rationale + law: the log itself has NO maximum length — records, once
 * written, are never altered or removed (§9), so any "full → truncate" policy
 * is flatly forbidden, and snapshots never license pruning pre-snapshot
 * records. What IS managed is the single-file size: MAX_SEGMENT_BYTES (64 MiB
 * — a tunable starting value, NOT derived; it bounds verify-time memory and
 * keeps segments tooling-friendly) rotates to a new file. A closed segment is
 * immutable and may be archived to cold storage (deployment-open, never
 * deleted). An append failure (e.g. disk full) throws and halts the loop —
 * a record is never dropped to keep running.
 */

/** DECIDE@IMPL tag F — durability sync policy of the persisted [event] log. */
export const EVENT_SYNC_POLICY =
  "fsync per record (write-through): each appended line is flushed to disk before the write returns, so every record is durable the instant it is appended" as const;
/**
 * Rationale (safe default, NOT derived): the sink fsyncs on every write
 * (event-sink.ts), so no appended record is ever lost to a crash — the
 * maximally-durable choice, and the reason the write-through default forfeits no
 * record. A high-throughput deployment MAY batch the sync to a cycle boundary
 * (durability becomes cycle-atomic rather than record-atomic, trading per-record
 * durability for fewer syncs under the dense activity journal): SYNC_CADENCE
 * below, which a host declares; the default stays the one that loses nothing.
 */

/** DECIDE@IMPL tag F — when the store is synced to disk. */
export type SyncCadence = "record" | "cycle";
/**
 * "record" (the default, EVENT_SYNC_POLICY): each `[event]` record is synced
 * before its write returns, and each `[data]` write is committed. "cycle", a
 * host's declaration: each record is still written to its file as it comes —
 * the log still append-only and hash-chained — and `[data]`'s writes go in one
 * transaction; both are synced once a cycle, at its close and before any commit
 * marker. What a crash of the machine could lose is the cycle running; recovery
 * is what the commits are for. Rationale (NOT derived): in dil-arc3, with every
 * change of what its mind learns written, the syncs of each were about 60% of a
 * run's time (Plone, 2026-10-04).
 */
export const SYNC_CADENCE: SyncCadence = "record";

/** DECIDE@IMPL tag F — tamper-evidence of the persisted [event] log. */
export const EVENT_TAMPER_EVIDENCE =
  "sha256 hash chain over the JSONL sink lines (hash-chain.ts): each line carries seq + prev + hash; verifyJsonlSink detects any altered, removed, inserted, or reordered line; the chain resumes across restarts" as const;
/**
 * Rationale + honest limits: sha256 via node:crypto (built-in, no dependency).
 * Detection is relative to a trusted head — a party with full write access can
 * rewrite the whole chain consistently, so a deployment anchors the sink's
 * head() outside its own write reach (publish to the user, an external log);
 * that anchoring is deployment-open, like tag D. In-process tampering is out of
 * scope by definition (the in-memory guard remains deep-freeze + no-mutation
 * API). This is NOT the §9 full-system commit/snapshot (COMMIT_CADENCE below).
 */

/**
 * DECIDE@IMPL — commit/snapshot cadence and retention (protocol §9: "the
 * [event] log acts as a counter: after a set volume, a commit fires,
 * snapshotting the entire system … into an immutable, content-addressed
 * marker. Recovery is full-system. DECIDE@IMPL: events between commits;
 * snapshots retained").
 */

/** A commit fires after this many SCARS since the last commit. */
export const COMMIT_EVERY = 9;
/**
 * Rationale (tunable, NOT derived): the cadence counts scars, not all records —
 * state changes most when collisions are digested (the author's chosen rhythm).
 * Since v0.4.0 `[data]` reads back from the log at any place, so a restore
 * point holds only what the log does not: the state of every stateful layer,
 * the field, the driver (runtime/commit.ts). That state is not replayed from
 * the log, so a marker is still a real restore point, not a mere accelerator —
 * hence a dense-ish cadence, which now costs little: a commit weighs what that
 * state weighs, not what the store does. Two declared valves: a quiet
 * stretch produces no automatic commit (an intended property of scar-rhythm;
 * crash during it falls back to the last marker), and the daemon exposes a
 * manual commit() for out-of-loop triggers (e.g. right before attaching an
 * untrusted source).
 */

/**
 * How often a full copy of `[data]` is kept beside a restore point (v0.4.0 §9:
 * "an implementation MAY also keep a full copy of `[data]` at some restore
 * points, so that reading back need not start from the first record").
 */
export const DATA_COPY_EVERY = "never (minimal host): [data] is read back from the first record" as const;
/**
 * Rationale (declared, not derived): reading back costs one pass over the log
 * up to the restore point, a record at a time, and is paid only at a recovery.
 * A deployment whose log is long enough for that to matter keeps a copy at
 * intervals and reads back from the nearest; none is kept here.
 */

/** How the marker/payload repo retains restore points. */
export const SNAPSHOTS_RETAINED = "all (minimal host: nothing is pruned)" as const;
/** If a deployment prunes payloads, it MUST keep at least this many newest restore points. */
export const MIN_SNAPSHOTS_RETAINED = 9;
/**
 * Rationale (tunable, NOT derived): MARKERS are never pruned by anyone — they
 * are the audit DAG (parent-linked; deleting one holes the fork history).
 * Retention governs snapshot PAYLOADS only: the minimal host keeps all; a
 * pruning deployment must keep ≥ MIN_SNAPSHOTS_RETAINED newest payloads so the
 * roll-back depth covers a reader's detection lag (≈ 9 commits × 9 scars of
 * lookback). A pruned payload's marker remains — auditable, just not
 * restorable. No pruning machinery is implemented here (keep-all).
 */
export const COMMIT_CADENCE =
  "every COMMIT_EVERY scars, at a cycle boundary; manual commit() and a fork marker at recovery" as const;

/**
 * DECIDE@IMPL tag H — the building of situations in `simulated` (§6.2, §9).
 *
 * The protocol fixes only that selection among situations is a comparison of FIT
 * against the store, never a scored standard (INV-8). It leaves open how many
 * situations are built per cycle and what "fit" concretely measures.
 */

/** How many situations the loop builds from the store per cycle when it forward-builds. */
export const H_COUNT = 3;

/**
 * The floor a situation's fit must clear before the loop builds from it — the
 * second half of attention (INV-7), over SITUATIONS rather than over entities.
 *
 * 0 by default, which is the behaviour the loop always had: anything the store
 * supports at all is material. The field's `fitFloor` raises it, and a raised
 * floor means the loop builds only from what it is strongly supported on.
 *
 * WHY THIS IS WHERE ATTENTION GOES AT T5, AND NOT AT THE EXPECTATION ITSELF.
 * Two more obvious readings are both unsafe, and measuring said so:
 *
 *   - Scaling `Expectation.confidence` by the field. That number is written into
 *     `[event]` and §13.4 reads it as the accumulation signature: the checker
 *     FAILS a run where "confidence did not rise though recurrence climbed",
 *     calling it the reloading signature (INV-5). A shrinking attention gain
 *     would therefore report a healthy accruing loop as a faked one.
 *   - Skipping low-confidence entities at T5 so no expectation is formed. Then
 *     no PredErr is formed either, and whatever resistance that return carried
 *     goes unregistered — which is §8.2's definition of pure Mode-A, the drift
 *     regime, installed on purpose.
 *
 * Neither touches this floor: every entity still gets its expectation, every
 * return still meets it, every mismatch is still registered, and `confidence`
 * stays a pure function of accrual. What the field shapes is only which of those
 * expectations the loop bothers to BUILD FORWARD from — the selection H_COUNT
 * was already making, now with a floor under it as well as a ceiling over it.
 */
export const FIT_FLOOR = 0;

/** The field parameter that raises the fit floor (INV-7, down-channel). */
export const FIT_FLOOR_PARAM = "fitFloor";
/**
 * Rationale (tunable, NOT derived): a small fixed starting value — enough for a
 * fit-comparison to have alternatives to weigh, not a derived optimum. The loop
 * builds situations only where there is store material to build from; H_COUNT is
 * a ceiling, not a quota (fewer are built when the store affords fewer).
 */

export const FIT_MEASURE =
  "consistency with [data]: a situation fits better when the store more strongly supports its cast outcome (accumulated recurrence/confidence for that entity)" as const;
/**
 * Rationale + INV-8 boundary: fit is measured AGAINST the store's own [data] (the
 * yardstick), never a foreign standard and never a good/bad verdict — it is
 * consistency, not scoring-for-truth. It selects WHICH situation carries, blended
 * and re-weighted each cycle like GLOB-MOD contributions (INV-7), never frozen
 * (INV-2). This selection is UPSTREAM of and separate from the appraisal step,
 * whose valence still comes from the modulatory field (INV-8), so measuring fit
 * against [data] does not make the appraisal self-scoring. A store that leans
 * makes situations lean the same way; the loop cannot detect its own lean — that
 * is Mode-B's job (§1.1, §8), not forward-building's.
 */
