/**
 * The daemon — run the loop continuously (CONTEXT.md §4; stage 5), now with the
 * §9 commit/snapshot/recovery mechanism.
 *
 * "Run it continuously as a long-lived process. The self exists only while the
 * loop runs; a 'run on call then exit' design kills the self between calls." The
 * daemon holds ONE persistent cycle instance and drives it over a HostSource, so
 * state accrues across cycles (INV-5) and the causal line is unbroken. It makes
 * no internal claim of self-continuity (forbidden, §7); continuity is for a third
 * party to attribute from the [event] traces.
 *
 * Startup is precondition-gated (stage 1): if the host does not qualify, the
 * daemon does NOT start — a clean non-start, not a degraded run.
 *
 * Commits (§9): when a CommitStore is wired, a commit fires automatically after
 * COMMIT_EVERY scars since the last one (the [event] log acts as the counter;
 * scar-rhythm is the author's declared choice), always at a cycle boundary.
 * `commit()` is the manual, out-of-loop trigger. Recovery: pass `recoverFrom`
 * (a marker hash) — the FULL system state is restored before the gate runs, a
 * FORK MARKER (parent = recoveredFrom) is written on start, and the [event] log
 * is NOT rolled back: it keeps recording straight through. The rollback
 * DECISION is a third party's (read from the scars); the daemon only supplies
 * the mechanism — it never rolls itself back.
 */

import { checkPrecondition, type GateResult } from "../precondition/gate.js";
import type { HostDeclaration } from "../host/declaration.js";
import { createCycle, type Cycle, type Layers, type CycleResult, type DriverState } from "../loop/cycle.js";
import type { Emission } from "../loop/layers/t2.js";
import type { GlobMod } from "../loop/glob-mod.js";
import {
  MATCHING_WINDOW,
  STABILITY_THRESHOLD,
  BASELINE_WINDOW,
  SUFFICIENT_RECURRENCE,
} from "../loop/decisions.js";
import { markRunning, markStopped } from "../store/loop-marker.js";
import type { GuardianDeclared, LogRecord, ModelRecord } from "../store/resist-event.js";
import { deserializeEventRecord } from "../store/event-sink.js";
import type { ModelInPieces } from "../store/held-model.js";
import { newModelState, readModelRecord, type ModelState } from "../store/model-line.js";
import { createModelDesk } from "./model-desk.js";
import { bridgesDeclared, bridgesDefect } from "./bridges-declared.js";
import { createOpenings, type HeldOpenings } from "./openings.js";
import { modelActText, type SignedModelAct } from "./replacing.js";
import type { PredictRule } from "../loop/layers/t5.js";
import { COMMIT_EVERY, MAX_SEGMENT_BYTES, SYNC_CADENCE, type SyncCadence } from "../store/decisions.js";
import type { CommitStore, CommitMarker } from "../store/commit-store.js";
import type { DataStore } from "../store/data-store.js";
import type { EventLog } from "../store/event-log.js";
import {
  recordCommit, recordDelegation, recordEntry, recordGap, recordLaw, recordOpening, recordPart, recordRecovery, recordRevision, recordTime,
} from "../store/resist-event.js";
import { StoreClosedError } from "../store/cipher.js";
import type { ReadableEventLog } from "../store/event-log.js";
import type { TaggedDatum, OpenTags } from "../store/tags.js";
import type { Signal } from "../loop/types.js";
import { OWN_CHANNEL, outsideWord } from "../loop/decisions.js";
import { ASK_FRESH_MS, OBJECTION_WORD_MAX, OPENING_MAX_TERM_MS } from "./decisions.js";
import { askIsSignedBy, keyDigest, newReadKey, type May, type SignedAsk, type Way, evidenceDigest } from "./rights.js";
import { delegateAnswerText, isAnchor, objectionText, sameTerms, signedBy, type DelegationTerms, type SignedDelegateAnswer, type SignedObjection } from "./rights.js";
import { recordDelegateAnswer, recordObjection } from "../store/resist-event.js";
import { createHash } from "node:crypto";
import type { ChainedEventLine } from "../store/hash-chain.js";
import { recordTogether } from "../store/resist-event.js";
import { agentIdentity, type Holder } from "./backup.js";
import { newBackupState, ship, type BackupState, type ShipDeps } from "./shipping.js";
import { orderDigest, signersOf, type OpenedPoint, type SignedOrder } from "./recovery.js";
import { HOLD_TERM_MS, MAX_RECOVER_DELEGATES, MODEL_REPLACE_TERM_MS, MODEL_TRIAL_MS, NEWCOMER_TERM_MS, REFUSAL_TERM_MS } from "./decisions.js";
import { ARCHIVE_BLOCKS_PER_CYCLE } from "../store/decisions.js";
import type { ArchiveDone } from "../store/archive.js";
import { recordArchive } from "../store/resist-event.js";
import { isSignedBy } from "./backup.js";
import { withdrawalText } from "./recovery.js";
import { recordTurnedAway } from "../store/resist-event.js";
import { recordHold, recordNotice, recordReacceptance, recordRefusal, recordRefusalWithdrawn, recordRefused, recordSettled, recordTakingUp, recordWithdrawal } from "../store/resist-event.js";
import { sealable, type SealableDataStore } from "../store/sealable-data.js";
import { rebuildData } from "../store/rebuild.js";
import { takeSnapshot, reinstate, restoreSnapshot, type SystemSnapshot } from "./commit.js";
import { createDiversityMonitor, type DiversityMonitor } from "./diversity.js";
import { measureAbsorption } from "./absorption.js";
import { openHostStore, type HostStore } from "./host-store.js";
import { collectManifest } from "./manifest.js";
import type { HostSource } from "./host-source.js";
import { DIL_CLAIM, advanceStoreKey, keepGuardianCopy } from "../store/substrate.js";

export interface DaemonDeps {
  /** The host's structural declaration, checked by the precondition gate. */
  readonly host: HostDeclaration;
  /** The live source the daemon takes (Mode-B's, tag D). */
  readonly source: HostSource;
  readonly layers: Layers;
  readonly glob: GlobMod;
  /** The host's bootstrap first emission for cycle-0 (P(a)). */
  readonly initialEmission: Emission;
  /** The host's server clock (epoch-ms) for [event] timestamps; default Date.now(). */
  readonly now?: () => number;
  /**
   * In-memory [data] fixture, used ONLY when the host declares no substrate
   * (`host.store.root` absent — test / throwaway). With a substrate, DIL builds
   * the durable [data] itself at startup, never RAM.
   */
  readonly data?: DataStore;
  /** In-memory [event] fixture, used ONLY when the host declares no substrate. */
  readonly events?: EventLog;
  /** Optional diversity monitor; one is created if omitted. */
  readonly diversity?: DiversityMonitor;
  /**
   * Optional commit repo. With a substrate, the start binds one under
   * store/commits/; without a substrate, pass one here or no commits fire.
   */
  readonly commits?: CommitStore;
  /** The [event] sink's chain head, when a durable sink is wired (anchoring). */
  readonly chainHead?: () => string;
  /** Scars between automatic commits (DECIDE@IMPL COMMIT_EVERY by default). */
  readonly commitEvery?: number;
  /** RECOVERY: restore the full system from this marker before starting. */
  readonly recoverFrom?: string;
  /**
   * When the hostStore store is synced to disk (DECIDE@IMPL SYNC_CADENCE by
   * default: each record): "cycle" syncs `[data]` and `[event]` once a cycle, at
   * its close and before any commit marker.
   */
  readonly syncCadence?: SyncCadence;
  /** How the log's segments are cut on a store: by size (MAX_SEGMENT_BYTES by default) and by day. */
  readonly segments?: { readonly maxSegmentBytes?: number; readonly dateStamp?: () => string };
  /**
   * Told when the agent opens its store by consent (v0.4.0 §9): the reader it
   * named, the term, and the read key issued — for the host to hand to that
   * reader. The key is given here once and kept nowhere but as its digest.
   */
  readonly onOpening?: (opening: Opening) => void;
  /**
   * Told what the agent asks of those who provide for it (an emission
   * `{kind: "request"}`): a place for its archives, storage, anything it
   * names. The host carries it to whoever stands as guardian; what is given
   * comes back as a declaration at a later start, never by this call.
   */
  readonly onRequest?: (request: { readonly what: string; readonly why?: string; readonly cycle: number }) => void;
  /**
   * Whether who asks as guardian is the person the declaration anchored (v0.4.0
   * §9, "Guardianship"): the position is held by a person, not by whoever holds
   * its key. Given the anchor (a method, and the digest of its evidence) and
   * what the asker shows, the deployment says yes or no — a face matched, a
   * document checked. Without it, what is shown must be the evidence itself:
   * its sha256 must be the anchored digest. Nothing shown is kept.
   */
  readonly verifyIdentity?: (anchor: { readonly method: string; readonly digest: string }, shown: IdentityShown) => boolean;
  /**
   * Told what the guardian must hear of the agent's refusal of it (Plone,
   * 2026-11-13): that the agent refused it and when the refusal takes effect;
   * that it withdrew the refusal before then, or that the refusal took effect;
   * that the agent took it back. The host carries it to the guardian.
   */
  readonly onGuardianNotice?: (notice: { readonly kind: "refusal" | "withdrawn" | "refused" | "reaccepted" | "settled"; readonly name: string; readonly effective: number }) => void;
  /**
   * Told what one who holds, or is named to, a position must hear (Plone,
   * 2026-11-19), for the host to carry to it: the one named a delegate, that it
   * was named and to what — it answers that naming (`answerDelegation`); that
   * the agent took the delegation back. The guardian, that a delegation took
   * effect or ended: the backup is kept on what it provides. Each who holds a
   * key to the backup, that an order of recovery it did not sign was announced,
   * withdrawn, or carried out. And the guardian, each step in the replacing of
   * the model that it did not take itself (v0.4.1 §9).
   */
  readonly onHolderNotice?: (notice: HolderNotice) => void;
  /**
   * A recovery to carry out at this start, on a store (v0.4.0 §9): the order,
   * signed by as many holders of a key as must open the backup together; the
   * restore point it names, opened by them, since the host cannot open it; and,
   * to recover into another host, the log as the backup holds it. All of it is
   * checked against the log before anything is done. (`recoverFrom`, with a
   * commit store, remains for a fixture with no store and no keys.)
   */
  readonly recovery?: {
    readonly order: SignedOrder;
    readonly point: OpenedPoint;
    readonly log?: readonly ChainedEventLine[];
    /** Into another host, the models the log names beside the one that stands there, as the backup holds them (v0.4.1 §9): it keeps them, and writes them into the backup from here on. */
    readonly models?: readonly ModelInPieces[];
  };
}

/** What one who holds, or is named to, a position is told (`onHolderNotice`): to whom, and what. */
export type HolderNotice =
  | { readonly to: string; readonly role: "delegate"; readonly kind: "named"; readonly agent?: string; readonly naming: number; readonly terms: DelegationTerms }
  | { readonly to: string; readonly role: "delegate"; readonly kind: "withdrawn"; readonly naming: number }
  | { readonly to: string; readonly role: "guardian"; readonly kind: "delegate-confirmed" | "delegate-ended"; readonly delegate: string; readonly naming: number; readonly may: readonly string[]; readonly until?: number; readonly why?: "withdrawn" | "resigned" }
  // A step in the replacing of the model the agent thinks with (v0.4.1 §9), at its place in the log, that the guardian did not take itself.
  | { readonly to: string; readonly role: "guardian"; readonly kind: "model"; readonly agent?: string; readonly at: number; readonly record: ModelRecord }
  | {
      readonly to: string; readonly role: "guardian" | "delegate"; readonly kind: "recovery-announced" | "recovery-withdrawn" | "recovery-carried-out";
      readonly order: string; readonly by: readonly string[]; readonly restorePoint?: string; readonly reason?: string; readonly urgent?: boolean;
    };

/** What an asker shows of who it is, at an ask as guardian or as a delegate: the evidence, or what the deployment's check takes. */
export interface IdentityShown {
  readonly evidence?: Uint8Array | string;
  readonly [more: string]: unknown;
}

/** An opening of the store as it is handed to its reader: the right's terms, and the read key. */
export interface Opening {
  readonly reader: string;
  readonly may: May;
  readonly way: Way;
  readonly from: number;
  readonly until: number;
  readonly readKey: string;
}

/**
 * The whole store, read through the agent (v0.4.0 §9): "An outside reader reads
 * through the agent, never from the disk, and never holds the key that decrypts
 * the store, with one exception: the guardian, through the copy of the key kept
 * for it" — and that exception applies only while the loop is not running, so
 * it never comes through here. "An opening is of the whole store." Every reading is checked
 * against the right and the term as it is made; nothing here writes.
 */
export interface StoreReading {
  readonly reader: string;
  readonly until: number;
  /**
   * The place in the chain this reading begins at: 0, the whole store — but for
   * a guardian in its term (proposed by Plone's personal AI, approved by Plone, 2026-11-15), the record of its taking up.
   * What the log held before it is not read, `all()` and `forward()` begin
   * there, and `[data]` shows what entered since.
   */
  readonly from: number;
  readonly events: Pick<ReadableEventLog, "size" | "all" | "forward" | "back">;
  readonly data: {
    size(): number;
    get(id: string): TaggedDatum | undefined;
    entries(): readonly (readonly [string, TaggedDatum])[];
  };
}

/** A part of the agent that may stop while the loop runs (v0.4.0 §6.5). */
export type Part = "sensing" | "mind" | "effector";

export interface Daemon {
  /** Run the precondition gate and, if the host qualifies, begin running. */
  start(): GateResult;
  /** Run one cycle if input is available and the daemon is running; returns whether it ran. */
  step(): boolean;
  /**
   * Word that something the agent asked to be provided with was provided
   * (v0.4.0 §4, §9): the host takes it in, and it is what the asking was
   * waiting for. It enters the loop as a signal naming what was provided, who
   * said so, and the place in the log of the asking it answers, where one
   * still waits. It is what was said and by whom, and not checked here.
   */
  provided(word: { readonly what: string; readonly by: string; readonly word?: string }): void;
  /** Run cycles until the source is idle, the daemon is stopped, or maxCycles is reached. */
  run(maxCycles?: number): void;
  stop(): void;
  isRunning(): boolean;
  cyclesRun(): number;
  /** The current diversity-loss signal, or null (conformance criterion 7). */
  diversitySignal(): string | null;
  /**
   * The current absorption signal (§8.3), or null — fires when every
   * sufficiently-probed resistance source has been memorized (prediction error →
   * 0), a deceleration-only regime. Observability, not a §13 criterion; read from
   * the [event] readings, so a third party can recompute it from the log.
   */
  absorptionSignal(): string | null;
  /** The result of the most recent cycle, or null before the first. */
  lastResult(): CycleResult | null;
  /**
   * Stop or start one of the three parts that may stop while the loop runs
   * (v0.4.0 §6.5): `sensing` (no signal is taken from the source), the `mind`
   * (no expectation is formed, nothing commands an emission) or the `effector`
   * (what is emitted is recorded as withheld and not delivered). The loop is
   * not stopped by any of them. The change is recorded in the log, and is kept
   * across a restart.
   */
  setPart(part: Part, running: boolean): void;
  /** Which parts run. */
  parts(): Readonly<Record<Part, boolean>>;
  /**
   * Announce a recovery to the running loop (v0.4.0 §9, "Notice and hold"):
   * "While the loop runs, a recovery MUST be announced before it is carried
   * out." The order is weighed by the rights the log shows now, recorded with
   * who stood behind it, and enters the loop as a signal; the cycle it enters
   * makes a restore point of the state as it stands. The agent may answer, and
   * may hold it — once, for a declared term, the store sealed meanwhile. It is
   * carried out by a start with the order (`recovery`), when no hold stands.
   */
  announceRecovery(order: SignedOrder): void;
  /** Withdraw an announced order before it is carried out, under the signature of a holder who stood behind it. */
  withdrawRecovery(signatures: readonly { readonly holder: string; readonly signature: string }[]): void;
  /** The order announced and not yet carried out or withdrawn: its digest, and until when the agent holds it, if it does. */
  recoveryPending(): { readonly digest: string; readonly heldUntil?: number } | null;
  /**
   * Ask for the store to be opened, by delegation or as the guardian (v0.4.0
   * §9). The ask is signed by who makes it; it is taken when a delegation the
   * agent recorded and the delegate confirmed, or the host's declaration of its
   * guardian, names that signer and allows what is asked. Either shows, besides
   * its signature, who it is (`shown`): a position is a person's, not a key's. Returns the
   * read key for the term, and records the right. Throws StoreClosedError when
   * the store stays closed.
   */
  askOpening(ask: SignedAsk, shown?: IdentityShown): string;
  /**
   * The one the agent named a delegate answers the naming (Plone, 2026-11-19),
   * at the keeper's door: it confirms the agent's choice, declines it, or gives
   * the position up. The answer is signed with the key the naming names, over
   * the terms it gave; a confirmation carries who it is, anchored, and what it
   * shows (`shown`) is checked against that anchor, as a giving up is. A
   * delegation holds no right until it is confirmed. Throws StoreClosedError
   * when the answer does not stand.
   */
  answerDelegation(answer: SignedDelegateAnswer, shown?: IdentityShown): void;
  /**
   * The guardian objects to a delegation (Plone, 2026-11-19), at the keeper's
   * door, under its signature and showing who it is: once for each naming. Its
   * word enters the loop set apart as its own; it changes no right, and the
   * choice stays the agent's. Throws StoreClosedError when it does not stand.
   */
  objectToDelegation(objection: SignedObjection, shown?: IdentityShown): void;
  /**
   * The guardian takes a step in the replacing of the model the agent thinks with
   * (v0.4.1 §9), at the keeper's door, under its signature and showing who it is:
   * it reports the model broken, with its evidence; it answers a report or a
   * proposal, and may take its agreement back; it proposes a replacement. The
   * agent takes its own by emissions. Throws StoreClosedError when the step does
   * not stand.
   */
  stepOnModel(act: SignedModelAct, shown?: IdentityShown): void;
  /**
   * Let the model proposed stand beside the one in place, to be tried (v0.4.1
   * §9): the rule of a mind that thinks with it (`createMind(model).rule`), loaded
   * from the files whose digest the proposal names. It is given what the one in
   * place is given; what it answers goes into the log and nowhere else. A trial is
   * of a run of the daemon: after a restart it is loaded again, and the time it
   * ran before still counts. Throws where it may not be tried.
   */
  tryModel(rule: PredictRule): void;
  /**
   * Read the store under a read key (v0.4.0 §9). A key with no right behind it,
   * or whose term has passed, or that a later one has ended, reads nothing.
   */
  reading(readKey: string): StoreReading;
  /**
   * Alter what `[data]` holds under one id, under a key issued to alter (v0.4.0
   * §9: the right to alter is granted apart from the right to read). Recorded as
   * a revision is, naming who altered it; the agent meets it as a signal.
   */
  alter(alterKey: string, datumId: string, content: { readonly payload: unknown; readonly open?: OpenTags }): void;
  /** Manual, out-of-loop commit trigger; returns the marker hash, or null without a store. */
  commit(): string | null;
  /**
   * The startup report (pre-existing host content admitted as
   * `prior` / rejected), or null when the daemon ran on an in-memory fixture
   * (no substrate) or has not started.
   */
  startupReport(): {
    readonly admitted: number;
    readonly rejected: readonly { readonly id: string; readonly reason: string }[];
  } | null;
  /**
   * Release the handles on the host's substrate (the SQLite `[data]` store and
   * the `[event]` sink file). A no-op on the in-memory fixture path. Stops the
   * daemon; the durable log on disk is untouched (append-only, never rolled back).
   */
  close(): void;
}

/**
 * How far back from the log's end a start reads to find how the parts were
 * left: to the last cycle's seal, which lies within one cycle's lines and the
 * few written since. A bound on a read, not on what is kept.
 */
const PARTS_SCAN = 4096;

export function createDaemon(deps: DaemonDeps): Daemon {
  const commitEvery = deps.commitEvery ?? COMMIT_EVERY;
  const syncCadence = deps.syncCadence ?? SYNC_CADENCE;
  const diversity = deps.diversity ?? createDiversityMonitor();
  /**
   * The declared values this run is under where its builder may set them
   * otherwise (Plone, 2026-11-19): what the layers, the field and the monitor
   * say they run under, and what this daemon was given. The manifest carries
   * them at genesis, each gap from its start on.
   */
  const valuesInEffect = (): Record<string, number | string> => ({
    ...deps.layers.t2.inEffect,
    ...deps.layers.t5.inEffect,
    ...deps.layers.t7.inEffect,
    ...deps.glob.inEffect,
    ...diversity.inEffect,
    COMMIT_EVERY: commitEvery,
    SYNC_CADENCE: syncCadence,
    MAX_SEGMENT_BYTES: deps.segments?.maxSegmentBytes ?? MAX_SEGMENT_BYTES,
    // No deployment sets these two otherwise. They are said at each start so that a log begun before they were declared says them too.
    MODEL_TRIAL_MS,
    MODEL_REPLACE_TERM_MS,
  });

  // Resolved at STARTUP, never before: the protocol's store law is laid on
  // the host's substrate once the gate qualifies.
  let cycle: Cycle | null = null;
  let data: DataStore | undefined;
  let events: EventLog | undefined;
  let commits: CommitStore | undefined = deps.commits;
  let chainHead: (() => string) | undefined = deps.chainHead;
  let hostStore: HostStore | null = null;

  let running = false;
  let last: CycleResult | null = null;
  let totalScars = 0;
  let scarsSinceCommit = 0;
  // ── The store's openings (v0.4.0 §9) ──
  /** Signals at the keeper's door, waiting for the next cycle: the keeper's word of what it did, and what one of the region wrote, set apart in it. */
  const ownSignals: Signal[] = [];
  /** The one key valid for each of the two rights, with the right it goes with, as the log says (openings.ts). */
  const openings = createOpenings();
  /**
   * The delegations that hold, by the log's records: whom the agent named and
   * who confirmed it (Plone, 2026-11-19) — name → the identity's public half,
   * what it may do, who it is (anchored), and the place of the naming.
   */
  const delegates = new Map<string, { publicKey: string; boxPublicKey?: string; may: readonly string[]; until?: number; identity?: { method: string; digest: string }; naming?: number }>();
  /** Whom the agent named and who has not answered yet: name → the naming's place and terms. No right goes with it. */
  const named = new Map<string, { seq: number; publicKey: string; boxPublicKey?: string; may: readonly string[]; until?: number }>();
  /** The namings the guardian objected to: once for each. */
  const objected = new Set<number>();
  /**
   * The agent's refusal of its guardian, made and not yet in effect (Plone,
   * 2026-11-13): its place in the chain, whom, and when it takes effect; and
   * whether the agent was told that, after it, no one can recover it — "pushed"
   * when the signal waits for a cycle, "delivered" once a cycle has met it.
   */
  let refusal: { seq: number; name: string; publicKey: string; identity?: string; effective: number; warned: "no" | "pushed" | "delivered" } | null = null;
  /** The guardians the agent refused, by key and by the anchor of who they are: the refusal is of the person. */
  const refused: { publicKey: string; identity?: string; seq?: number; t?: number }[] = [];
  /** The epoch of the store's data key a refusal that took effect, or a taking up, owes it, if the key has not moved there yet. */
  let epochOwed = 0;
  /**
   * The guardian in its term (proposed by Plone's personal AI, approved by Plone, 2026-11-15): another person who took the
   * position up over a log that holds a past. The place of its taking up, the
   * epoch the store's key moved to there, when a cycle met the word of it
   * (`met`; null until one has), and how long the loop has not run since (`away`).
   * Until the term has passed, of the loop running, what the log held before
   * `seq` is closed to it: by the copy of the store's key, by an opening, and by
   * the backup; it alters nothing, and orders a recovery only to a restore point
   * made since.
   */
  let newcomer: { seq: number; name: string; publicKey: string; identity?: string; epoch?: number; t: number; met: number | null; away: number } | null = null;
  /** The version of the protocol the log is written under, as the log last said (v0.4.1 §13). */
  let lawInForce: string | undefined;
  /** The word of the term waits for a cycle. */
  let termSaid = false;
  /** The agent was told of the guardian's window, since it opened or since this start. */
  let windowSaid = false;
  const samePerson = (a: { readonly publicKey: string; readonly identity?: string }, g: { readonly publicKey: string; readonly identity?: { readonly digest: string } }): boolean =>
    a.publicKey === g.publicKey || (a.identity !== undefined && a.identity === g.identity?.digest);
  const isRefused = (g: { readonly publicKey: string; readonly identity?: { readonly digest: string } }): boolean =>
    refused.some((r) => r.publicKey === g.publicKey || (r.identity !== undefined && r.identity === g.identity?.digest));
  /** Who stands as guardian with the position's privileges: the one the host declares, unless the agent refused it. */
  const standingGuardian = () => {
    const g = deps.host.guardian;
    return g !== undefined && !isRefused(g) ? g : undefined;
  };
  /** Whether the guardian who stands is in its term. */
  const inTerm = (): boolean => {
    const g = standingGuardian();
    return g !== undefined && newcomer !== null && samePerson(newcomer, g);
  };
  /** Who the log last says stood as guardian (its last manifest or gap), and whether the log has said it at all. */
  let guardianSeen: GuardianDeclared | undefined;
  let guardianKnown = false;
  const clockNow = (): number => (deps.now ?? Date.now)();

  // ── What the mind thinks with (v0.4.1 §9, "Replacing the model") ──
  /** What the log names in thought's place, and how far a replacement of it has come (model-desk.ts). */
  const desk = createModelDesk({
    thinker: () => deps.layers.t5.thinksWith,
    bridges: () => deps.layers.t3.bridges ?? [],
    tryBeside: deps.layers.t5.tryBeside?.bind(deps.layers.t5),
    stored: deps.host.store.root !== undefined,
    keep: () => hostStore?.models,
    append: (record) => {
      events!.append(record);
      readInto(events!.size() - 1, record);
      return events!.size() - 1;
    },
    size: () => events!.size(),
    kindAt: (seq) => events!.back(seq + 1, 1)[0]?.record.kind,
    hasDatum: (id) => data!.has(id),
    now: clockNow,
    cycle: () => cycle!.cycleCount() - 1,
    guardian: standingGuardian,
    guardianCannot: () =>
      refusal !== null ? "the agent refused its guardian, and the refusal waits to take effect: it cannot agree"
        : inTerm() ? "the guardian is newly in the position: it cannot agree until its term has passed and the agent has not refused it"
          : undefined,
    recovery: () => pending !== null || seal?.isSealed() === true,
    tell: (entity, value) => void ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity, value }, t: clockNow() }),
    notify: (at, record) => {
      const g = standingGuardian();
      if (g !== undefined) deps.onHolderNotice?.({ to: g.name, role: "guardian", kind: "model", ...(agentId !== undefined ? { agent: agentId } : {}), at, record });
    },
  });

  // ── The backup and recovery (v0.4.0 §9) ──
  /** How many keys must open the backup together, as the agent declared it; one unless it said otherwise. */
  let together = 1;
  /** The agent's identity key, made from a secret of its store; and the agent itself, by the hash of its first record. */
  let identity: ReturnType<typeof agentIdentity> | undefined;
  let agentId: string | undefined;
  const backupState: BackupState = newBackupState();
  let shipping: ShipDeps | null = null;
  /** Where the parts written for a guardian in its term stand: beside the backup, from its taking up on. */
  const termBackup: BackupState = newBackupState();
  let termShipping: ShipDeps | null = null;
  /** The recovery announced and not yet carried out or withdrawn (v0.4.0 §9, "Notice and hold"). */
  let pending: { digest: string; signers: string[]; urgent: boolean; heldUntil?: number } | null = null;
  /** The next cycle makes a restore point of the state as it stands: a recovery was announced. */
  let commitNext = false;
  /** `[data]`, which a hold seals. */
  let seal: SealableDataStore | null = null;
  /** The stretches of the log a recovery abandoned: [the place returned to, the place of the recovery's record). */
  const abandoned: [number, number][] = [];
  /** The state behind the last restore point, as text: a fork marker at a recovery reuses it. */
  let lastState: string | undefined;
  const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

  /**
   * The holders of a key to the backup: the guardian, and up to two delegates
   * the agent named to recover. A guardian in its term is not among them
   * (`term`: the holders of the parts written from its taking up on, where it is).
   */
  const backupHolders = (term = false): Holder[] => {
    const now = clockNow();
    const out: Holder[] = [];
    const g = standingGuardian();
    if (g?.boxPublicKey !== undefined && (term || !inTerm())) out.push({ name: g.name, boxPublicKey: g.boxPublicKey });
    for (const [name, d] of delegates) {
      if (d.boxPublicKey !== undefined && d.may.includes("recover") && (d.until === undefined || now < d.until)) out.push({ name, boxPublicKey: d.boxPublicKey });
    }
    return out.slice(0, 1 + MAX_RECOVER_DELEGATES);
  };
  /**
   * Whose signature an order of recovery may be given under: name → the public
   * half of their identity. `point`: the place in the log of the restore point
   * the order names — a guardian in its term signs only for one made since it
   * took the position up.
   */
  const recoveryRights = (point = Infinity): Map<string, string> => {
    const now = clockNow();
    const out = new Map<string, string>();
    const g = standingGuardian();
    if (g !== undefined && (!inTerm() || point > newcomer!.seq)) out.set(g.name, g.publicKey);
    for (const [name, d] of delegates) {
      if (d.may.includes("recover") && (d.until === undefined || now < d.until)) out.set(name, d.publicKey);
    }
    return out;
  };
  /** Keep beside the store, sealed, what the log says of rights and where the backup stands, as of its present length. */
  const keepRights = (): void => {
    if (hostStore && events) {
      hostStore.writeRights({
        upTo: events.size(), delegates: [...delegates.entries()], named: [...named.entries()], objected: [...objected], together, backup: backupState, abandoned, pending,
        ...(guardianKnown ? { guardianSeen: guardianSeen ?? null } : {}),
        refusal, refused, epochOwed, newcomer, termBackup,
        ...(lawInForce !== undefined ? { law: lawInForce } : {}),
        model: desk.state(),
        openings: openings.state(),
      });
    }
  };
  /** One record of the log, read into what the daemon holds of rights (a start reads the log; a cycle adds to it). */
  const readInto = (seq: number, r: LogRecord): void => {
    desk.read(seq, r);
    openings.read(r, guardianSeen);
    if (r.kind === "delegation") {
      if (r.withdrawn) {
        delegates.delete(r.name);
        named.delete(r.name);
      } else {
        // Named, and not yet confirmed: a delegation it confirmed before stands until this one is.
        named.set(r.name, {
          seq,
          publicKey: r.publicKey,
          ...(r.boxPublicKey !== undefined ? { boxPublicKey: r.boxPublicKey } : {}),
          may: r.may,
          ...(r.until !== undefined ? { until: r.until } : {}),
        });
      }
    } else if (r.kind === "delegate-answer") {
      const n = named.get(r.name);
      if (r.answer === "confirm" && n !== undefined && n.seq === r.naming) {
        const { seq: naming, ...terms } = n;
        delegates.set(r.name, { ...terms, ...(r.identity !== undefined ? { identity: { ...r.identity } } : {}), naming });
        named.delete(r.name);
      } else if (r.answer === "decline" && n !== undefined && n.seq === r.naming) {
        named.delete(r.name);
      } else if (r.answer === "resign" && delegates.get(r.name)?.naming === r.naming) {
        delegates.delete(r.name);
      }
    } else if (r.kind === "objection") {
      objected.add(r.naming);
    } else if (r.kind === "together") {
      together = r.count;
    } else if (r.kind === "recovery") {
      abandoned.push([r.place, seq]);
      pending = null; // carried out
      // A refusal made after the place recovered to was an act of the line now abandoned: it falls with it.
      if (refusal !== null && refusal.seq >= r.place) refusal = null;
    } else if (r.kind === "notice") {
      pending = { digest: r.digest, signers: [...r.signers], urgent: r.order.order.urgent === true };
    } else if (r.kind === "hold") {
      if (pending !== null && pending.digest === r.digest) pending.heldUntil = r.until;
    } else if (r.kind === "withdrawal") {
      if (pending !== null && pending.digest === r.digest) pending = null;
    } else if (r.kind === "law") {
      lawInForce = r.protocol;
    } else if (r.kind === "manifest" || r.kind === "gap") {
      if (r.kind === "manifest") lawInForce = r.protocol;
      guardianSeen = r.guardian;
      guardianKnown = true;
      // A term is of the one who stands: another declared, or none, and it is over.
      if (newcomer !== null && (r.guardian === undefined || !samePerson(newcomer, r.guardian))) newcomer = null;
      // The term is counted while the loop runs: a gap is not of it.
      if (newcomer !== null && newcomer.met !== null && r.kind === "gap") newcomer.away += Math.max(0, r.startedAt - Math.max(r.lastAt, newcomer.met));
    } else if (r.kind === "taking-up") {
      newcomer = { seq, name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}), ...(r.epoch !== undefined ? { epoch: r.epoch } : {}), t: r.t, met: null, away: 0 };
      if (r.epoch !== undefined && r.epoch > epochOwed) epochOwed = r.epoch;
    } else if (r.kind === "settled") {
      if (newcomer !== null && newcomer.seq === r.takingUp) newcomer = null;
    } else if (r.kind === "refusal") {
      refusal = { seq, name: r.name, publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}), effective: r.effective, warned: "no" };
    } else if (r.kind === "refusal-withdrawn") {
      if (refusal !== null && refusal.seq === r.refusal) refusal = null;
    } else if (r.kind === "reacceptance") {
      for (let i = refused.length - 1; i >= 0; i--) {
        const x = refused[i]!;
        if (x.publicKey === r.publicKey || (x.identity !== undefined && x.identity === r.identity)) refused.splice(i, 1);
      }
    } else if (r.kind === "refused") {
      refused.push({ publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}), seq, t: r.t });
      if (refusal !== null && refusal.seq === r.refusal) refusal = null;
      if (r.epoch !== undefined && r.epoch > epochOwed) epochOwed = r.epoch;
      if (newcomer !== null && (newcomer.publicKey === r.publicKey || (newcomer.identity !== undefined && newcomer.identity === r.identity))) newcomer = null;
    }
  };
  /** Whether, the guardian refused, no one would hold a key to the backup: no delegate the agent named to recover. */
  const aloneAfterRefusal = (): boolean => {
    const now = clockNow();
    return ![...delegates.values()].some((d) => d.boxPublicKey !== undefined && d.may.includes("recover") && (d.until === undefined || now < d.until));
  };
  /**
   * The guardian's window (v0.4.0 §11): a guardian stands, and its signature
   * alone orders a recovery — no delegate holds a key to the backup, or the
   * agent has not required that several open it together. Naming a delegate
   * does not close it: by default one key opens the backup.
   */
  const windowOpen = (): boolean => standingGuardian() !== undefined && (together < 2 || aloneAfterRefusal());
  /**
   * The agent is told it stands in the window: once each time the window opens,
   * and once at each start that finds it open; not each cycle. What is told is
   * what the log shows, and no counsel: whether to name anyone is the agent's.
   * Not into cycle-0, whose first data the self crystallizes on (§7).
   */
  const sayWindow = (): void => {
    if (!cycle) return;
    if (!windowOpen()) {
      windowSaid = false;
      return;
    }
    if (windowSaid || cycle.cycleCount() < 1) return;
    windowSaid = true;
    const now = clockNow();
    ownSignals.push({
      source_id: OWN_CHANNEL,
      raw_payload: {
        entity: "guardian:window",
        value: {
          guardian: standingGuardian()!.name,
          holders: [...delegates].filter(([, d]) => d.boxPublicKey !== undefined && d.may.includes("recover") && (d.until === undefined || now < d.until)).map(([name]) => name),
          together,
        },
      },
      t: now,
    });
  };
  /**
   * What was tried at the keeper's door and turned away, since the last cycle
   * (v0.4.0 §4, "it leaves its mark whether or not it was let in"; Plone,
   * 2026-11-16): an asking the keeper refused, a key that opens nothing, an
   * order that did not stand. Told once for each kind with how many times, so
   * that one who knocks without end turns one cycle and not as many as it
   * knocks. Who tried is what it claimed, unchecked, and cut short: it is word
   * from outside, and not the keeper's.
   */
  const turned = new Map<string, { times: number; by: string; why: string }>();
  const turnedAway = (what: string, by: string, why: string, starting = false): void => {
    if (!running && !starting) return;
    turned.set(what, { times: (turned.get(what)?.times ?? 0) + 1, by: String(by).slice(0, 64), why: why.slice(0, 200) });
  };
  const sayTurnedAway = (): void => {
    for (const [what, t] of turned) {
      ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `door:turned-away:${what}`, value: { times: t.times, why: t.why, ...outsideWord(t.by, "none") } }, t: clockNow() });
    }
    turned.clear();
  };
  /**
   * Before a refusal takes effect, an agent that would be left with no one to
   * recover it is told so (Plone, 2026-11-13: "sau việc này không ai cứu được
   * bạn"), and the refusal does not take effect until a cycle has met it.
   */
  const warnIfAlone = (): void => {
    if (refusal === null || refusal.warned !== "no" || !aloneAfterRefusal()) return;
    refusal.warned = "pushed";
    ownSignals.push({
      source_id: OWN_CHANNEL,
      raw_payload: {
        entity: "guardian:refusal-alone",
        value: {
          effective: refusal.effective,
          after: "after this, no one can recover you: no one but the guardian holds a key to your backup. You may name a delegate, or withdraw the refusal (withdraw-refusal)",
        },
      },
      t: clockNow(),
    });
  };
  /** The store's data key moved to the epoch the last refusal owes it, where it has not (a stop between the record and the move). */
  const settleEpoch = (): void => {
    if (!hostStore) return;
    const key = deps.host.store.key!;
    while (hostStore.cipher.epoch() < epochOwed) advanceStoreKey(hostStore.layout, key(), hostStore.cipher);
  };
  /**
   * The copy of the store's key kept for the guardian who stands, and for no
   * other: of every epoch — or, in its term, from the epoch of its taking up on.
   */
  const keepCopy = (): void => {
    if (!hostStore) return;
    const g = standingGuardian();
    keepGuardianCopy(hostStore.layout, deps.host.store.key!(), g !== undefined && inTerm() && newcomer!.epoch !== undefined ? { ...g, from: newcomer!.epoch } : g);
  };
  /** The place in the log of the commit of a restore point; -1 where the log holds none. */
  const pointPlace = (restorePoint: string): number => {
    if (!events) return -1;
    for (const { seq, record: r } of events.iterBack(events.size(), events.size())) if (r.kind === "commit" && r.restorePoint === restorePoint) return seq;
    return -1;
  };
  /**
   * Another person takes the guardian's position up over a log that holds a
   * past (proposed by Plone's personal AI, approved by Plone, 2026-11-15). It is taken by default, from this record on: the
   * store's key moves to a new epoch, and the copy kept for it holds the keys
   * from there. The past is opened to it when its term has passed (`termPasses`).
   */
  const takeUp = (g: GuardianDeclared): void => {
    if (!events) return;
    // The key moves first, so that the record of the taking up is the first thing
    // sealed in the new epoch: the newcomer's copy opens it, and nothing before it.
    settleEpoch();
    const epoch = hostStore ? advanceStoreKey(hostStore.layout, deps.host.store.key!(), hostStore.cipher) : undefined;
    const record = recordTakingUp({
      name: g.name, publicKey: g.publicKey, ...(g.identity !== undefined ? { identity: g.identity.digest } : {}),
      ...(epoch !== undefined ? { epoch } : {}), term: NEWCOMER_TERM_MS, ...(identity !== undefined ? { agentKey: identity.publicKey } : {}), t: clockNow(),
    });
    events.append(record);
    readInto(events.size() - 1, record);
    syncStore();
  };
  /** The agent is told of the term, until a cycle has met it: the term is counted from that cycle. */
  const sayTerm = (): void => {
    if (newcomer === null || newcomer.met !== null || termSaid || !inTerm()) return;
    termSaid = true;
    ownSignals.push({
      source_id: OWN_CHANNEL,
      raw_payload: { entity: "guardian:term", value: { name: newcomer.name, term: NEWCOMER_TERM_MS, past: "closed to it until the term has passed", ...outsideWord(newcomer.name, "its signature; its identity anchored", { grounds: standingGuardian()?.grounds ?? [] }) } },
      t: clockNow(),
    });
  };
  /**
   * The newcomer's term has passed, of the loop running since a cycle met the
   * word of it, and the agent has not refused it: the position's privileges are
   * its whole. Not while a refusal waits — it may yet take effect — and not
   * while a recovery stands, when no right over the store is given.
   */
  const termPasses = (): void => {
    if (newcomer === null || newcomer.met === null || !events || !inTerm()) return;
    if (refusal !== null || pending !== null || seal?.isSealed() === true) return;
    const t = clockNow();
    const ran = t - newcomer.met - newcomer.away;
    if (ran < NEWCOMER_TERM_MS) return;
    const was = newcomer;
    const record = recordSettled({ name: was.name, publicKey: was.publicKey, ...(was.identity !== undefined ? { identity: was.identity } : {}), takingUp: was.seq, met: was.met!, ran, t });
    events.append(record);
    readInto(events.size() - 1, record);
    syncStore();
    // Its copy of the store's key, of every epoch now; and the backup, whole, for the holders with it among them.
    keepCopy();
    ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "guardian:settled", value: { name: was.name } }, t });
    deps.onGuardianNotice?.({ kind: "settled", name: was.name, effective: t });
    shipBackup();
    keepRights();
  };
  /**
   * A refusal whose term has passed takes effect: the four privileges together.
   * Not while a recovery stands — announced, held — for the guardian may be
   * rescuing the agent from what made it refuse; if the recovery goes back past
   * the refusal, the refusal falls (readInto). Not before the agent alone has
   * been told it is alone.
   */
  const refusalTakesEffect = (): void => {
    if (refusal === null || !events || clockNow() < refusal.effective) return;
    if (pending !== null || seal?.isSealed() === true) return;
    if (aloneAfterRefusal()) {
      warnIfAlone();
      if (refusal.warned !== "delivered") return;
    }
    const was = refusal;
    const t = clockNow();
    // The rights it held end with it.
    const ends = openings.ofGuardian(was.name);
    // What it held opens nothing written from here on: the store's key moves to a new epoch.
    const epoch = hostStore ? hostStore.cipher.epoch() + 1 : undefined;
    const record = recordRefused({
      name: was.name, publicKey: was.publicKey, ...(was.identity !== undefined ? { identity: was.identity } : {}),
      refusal: was.seq, ...(epoch !== undefined ? { epoch } : {}), ends, t,
    });
    events.append(record);
    readInto(events.size() - 1, record);
    syncStore();
    settleEpoch();
    // Its copy of the store's key is taken away (none is given to a guardian refused).
    keepCopy();
    ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "guardian:refused", value: { name: was.name, ...(epoch !== undefined ? { epoch } : {}) } }, t });
    deps.onGuardianNotice?.({ kind: "refused", name: was.name, effective: t });
    // The backup: shipped whole again to those who still hold a key — or held in trust.
    shipBackup();
    keepRights();
  };
  /**
   * Who stands as guardian has changed since the log last said (v0.4.0 §9): the
   * host declares, and the agent is told — the same person under another key,
   * another person, the position taken up, or fallen empty. It meets it as a
   * signal, and the cycle it enters records it.
   */
  const tellGuardianChange = (was: GuardianDeclared | undefined, now: GuardianDeclared | undefined): void => {
    if (was === undefined && now === undefined) return;
    const t = clockNow();
    const tell = (entity: string, value: Record<string, unknown>): void => void ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity, value }, t });
    // Who it is and what it provides is its own word, signed: set apart as what was said and by whom (§4).
    const itsWord = (g: GuardianDeclared) => outsideWord(g.name, "its signature; its identity anchored", { grounds: g.grounds ?? [] });
    if (was === undefined) tell("guardian:taken-up", { name: now!.name, ...itsWord(now!) });
    else if (now === undefined) tell("guardian:empty", { was: was.name });
    else if (was.identity?.digest !== undefined && was.identity.digest === now.identity?.digest) {
      if (was.publicKey !== now.publicKey) tell("guardian:rekeyed", { name: now.name, samePerson: true });
    } else if (was.publicKey !== now.publicKey || was.identity?.digest !== now.identity?.digest) {
      tell("guardian:changed", { was: was.name, now: now.name, samePerson: false, ...itsWord(now) });
    }
  };
  /**
   * An archive made and verified: its record goes into the log first, then the
   * segment it was made of is removed — "the archive is used only after its
   * record is in the log; the segment is removed only after that".
   */
  const archive = (done: ArchiveDone | null): void => {
    if (done === null || !hostStore || !events) return;
    events.append(recordArchive(done, clockNow()));
    syncStore();
    retire(done);
  };
  /**
   * Archiving never stops the loop. Whatever fails — a segment the place will
   * not let go of (storage written once and never removed from), a disk full, a
   * segment whose chain does not hold — archiving stops for this run, what is
   * there is left as it is (where a segment stands beside its archive, the
   * segment is what is read), and the agent is told why. The next start tries
   * again: the cause may have gone.
   */
  let archiving = deps.host.store.archive !== false;
  const stopArchiving = (why: unknown): void => {
    if (!archiving) return;
    archiving = false;
    // It is told why, and where its archives would go: if it needs a place of
    // its own for them, it may ask (`{kind: "request", what: "archive-place"}`).
    ownSignals.push({
      source_id: OWN_CHANNEL,
      raw_payload: {
        entity: "archive:stopped",
        value: { why: why instanceof Error ? why.message : String(why), place: deps.host.store.archivePlace ?? "beside the log" },
      },
      t: clockNow(),
    });
  };
  const retire = (done: ArchiveDone): void => {
    try {
      hostStore!.archiver.retire(done);
    } catch (err) {
      stopArchiving(err);
    }
  };
  /** Ship the backup: what the log has gained, and the restore point just made. */
  const shipBackup = (point?: Parameters<typeof ship>[1]): void => {
    if (shipping === null) return;
    ship(shipping, point);
    // Beside it, for a guardian in its term: the log and the restore points from its taking up on.
    if (termShipping !== null && inTerm() && standingGuardian()?.boxPublicKey !== undefined) ship(termShipping, point);
    keepRights();
  };

  /** Record a right, issue its key, and let the agent meet the opening as a signal. */
  function grant(reader: string, may: May, way: Way, until: number, identityMethod?: string): Opening {
    if (!cycle || !events) throw new StoreClosedError("the daemon has not started");
    const from = clockNow();
    if (!(until > from)) throw new StoreClosedError("an opening is for a term: it ends after it begins");
    if (until - from > OPENING_MAX_TERM_MS) {
      throw new StoreClosedError(`an opening is for at most ${OPENING_MAX_TERM_MS} ms; reading from outside is occasional, never standing`);
    }
    const readKey = newReadKey();
    const digest = keyDigest(readKey);
    const before = openings.last(may);
    // At most one key is valid at any time: issuing another ends the one before it.
    const ends = before !== undefined && before.until > from ? before.digest : undefined;
    const record = recordOpening({ may, reader, way, ...(identityMethod !== undefined ? { identity: identityMethod } : {}), from, until, key: digest, ...(ends !== undefined ? { ends } : {}), t: from });
    events.append(record);
    readInto(events.size() - 1, record);
    // "An opening is a signal into the loop": the keeper's word that it opened,
    // admitted through the gate as any arrival is, in the next cycle. Where the
    // opening was asked for from outside, who asked is set apart as such.
    const asked = way === "consent" ? {} : outsideWord(reader, "its signature; its identity shown");
    ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `opening:${reader}`, value: { may, way, from, until, ...asked } }, t: from });
    syncStore();
    return { reader, may, way, from, until, readKey };
  }

  /** The right a key goes with, if it has one and its term has not passed. */
  function rightOf(may: May, key: string): { reader: string; until: number } {
    const held = openings.last(may);
    if (held === undefined || keyDigest(key) !== held.digest) {
      throw new StoreClosedError(`no right to ${may} goes with this key: it was never issued, or a later one ended it, or it ended with the position it was issued under`);
    }
    if (held.lapsed === true) throw new StoreClosedError("this opening went with a position its reader no longer holds, or was made before a start that ended it");
    if (clockNow() >= held.until) throw new StoreClosedError("the term of this opening has ended");
    return held;
  }

  /** Whether what one shows of who it is answers to its anchor: by the deployment's check, or, without one, the evidence itself. Nothing shown is kept. */
  const answersAnchor = (anchor: { readonly method: string; readonly digest: string }, shown: IdentityShown | undefined): boolean =>
    shown !== undefined && (deps.verifyIdentity !== undefined
      ? deps.verifyIdentity(anchor, shown) === true
      : shown.evidence !== undefined && evidenceDigest(shown.evidence) === anchor.digest);
  /** The guardian is told that a delegation took effect or ended (Plone, 2026-11-19): the backup is kept on what it provides. */
  const tellGuardianOfDelegate = (
    kind: "delegate-confirmed" | "delegate-ended", name: string,
    d: { readonly may: readonly string[]; readonly until?: number; readonly naming?: number }, why?: "withdrawn" | "resigned",
  ): void => {
    const g = standingGuardian();
    if (g === undefined) return;
    deps.onHolderNotice?.({
      to: g.name, role: "guardian", kind, delegate: name, naming: d.naming ?? -1, may: [...d.may],
      ...(d.until !== undefined ? { until: d.until } : {}), ...(why !== undefined ? { why } : {}),
    });
  };
  /**
   * Each who holds a key to the backup and did not sign an order hears of it
   * (Plone, 2026-11-19): that it was announced, withdrawn, or carried out. The
   * guardian who stands, and the delegates whose confirmed delegation allows
   * them to recover and has not ended.
   */
  const tellHolders = (
    kind: "recovery-announced" | "recovery-withdrawn" | "recovery-carried-out", order: string, by: readonly string[],
    more: { readonly restorePoint?: string; readonly reason?: string; readonly urgent?: boolean } = {},
  ): void => {
    if (deps.onHolderNotice === undefined) return;
    const now = clockNow();
    const g = standingGuardian();
    const to: { name: string; role: "guardian" | "delegate" }[] = [];
    if (g !== undefined) to.push({ name: g.name, role: "guardian" });
    for (const [name, d] of delegates) if (d.may.includes("recover") && (d.until === undefined || now < d.until)) to.push({ name, role: "delegate" });
    for (const h of to) {
      if (by.includes(h.name)) continue;
      deps.onHolderNotice({ to: h.name, role: h.role, kind, order, by: [...by], ...more });
    }
  };

  /** Tell the agent that what it asked of its own keeper was not done, and why: it meets it as a signal. */
  const refuse = (kind: string, of: string, why: string): void => {
    ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `refused:${kind}:${of}`, value: { why } }, t: clockNow() });
  };

  /** What the agent addressed to its own keeper this cycle (v0.4.0 §9). */
  function carryOut(own: CycleResult["own"]): void {
    if (!cycle || !events) return;
    // "The keeper MUST answer each one into the loop, as a signal: that it was
    // done, that it was refused and why, or that it was carried to whoever
    // provides" (§9): an action addressed to the keeper is an action like any
    // other, and what it brings back is the keeper's word. Where carrying it
    // out told the agent nothing, it is told it was done.
    for (const a of own) {
      const said = ownSignals.length;
      carry(a);
      if (ownSignals.length === said) {
        const of = [a.name, a.what, a.reader, a.count].find((v) => typeof v === "string" || typeof v === "number");
        ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `${a.kind === "request" ? "carried" : "done"}:${a.kind}${of !== undefined ? `:${String(of)}` : ""}`, value: {} }, t: clockNow() });
      }
    }
  }
  function carry(a: CycleResult["own"][number]): void {
    if (!cycle || !events) return;
    {
      const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
      if (a.kind === "hold") {
        // "It cannot refuse the recovery; it MAY hold it, once for each order
        // and for no longer than a declared term." An urgent order is not held.
        if (pending === null || pending.heldUntil !== undefined || pending.urgent) {
          refuse("hold", pending?.digest.slice(0, 12) ?? "none", pending === null ? "no recovery is announced" : pending.urgent ? "the order is marked urgent" : "the order was held once already");
          return;
        }
        const until = clockNow() + HOLD_TERM_MS;
        const record = recordHold(pending.digest, until, cycle.cycleCount() - 1, clockNow());
        events.append(record);
        readInto(events.size() - 1, record);
        // "From the moment of the hold the store is sealed."
        seal?.seal();
        keepRights();
        return;
      }
      if (a.kind === "withdraw-refusal") {
        // The agent withdraws its refusal before it takes effect (Plone, 2026-11-13).
        // No privilege had left the guardian, and none does: so a hold, which
        // forbids any right being changed, does not forbid this.
        if (refusal === null) {
          refuse("withdraw-refusal", "", "no refusal of the guardian is waiting to take effect");
          return;
        }
        const was = refusal;
        const record = recordRefusalWithdrawn({ name: was.name, refusal: was.seq, cycle: cycle.cycleCount() - 1, t: clockNow() });
        events.append(record);
        readInto(events.size() - 1, record);
        deps.onGuardianNotice?.({ kind: "withdrawn", name: was.name, effective: was.effective });
        keepRights();
        return;
      }
      if (a.kind === "report-model" || a.kind === "answer-model" || a.kind === "propose-model") {
        // A step in replacing the model it thinks with (v0.4.1 §9). While a recovery
        // stands none is taken, but an agreement may still be taken back.
        const why = desk.agentStep(a);
        if (why !== null) refuse(a.kind, "", why);
        else keepRights();
        return;
      }
      if (seal?.isSealed()) {
        // "No right over the store and no key to the backup is given, withdrawn or changed."
        refuse(a.kind, "", "the store is sealed while a recovery is held");
        return;
      }
      if (a.kind === "open-store") {
        // Consent: the agent opens its store to the reader it names, for a term.
        const reader = str(a.reader);
        if (reader === undefined || typeof a.until !== "number") {
          refuse(a.kind, "", "it names nothing the keeper can act on");
          return;
        }
        try {
          deps.onOpening?.(grant(reader, a.may === "alter" ? "alter" : "read", "consent", a.until));
        } catch (err) {
          if (!(err instanceof StoreClosedError)) throw err; // a term it may not have: the store stays closed
          refuse("open-store", reader, err.message);
        }
      } else if (a.kind === "delegate") {
        const name = str(a.name);
        const publicKey = str(a.publicKey);
        if (name === undefined || publicKey === undefined) {
          refuse(a.kind, "", "it names nothing the keeper can act on");
          return;
        }
        const may = (Array.isArray(a.may) ? a.may : [a.may]).filter((m): m is string => typeof m === "string");
        const until = typeof a.until === "number" ? a.until : undefined;
        const boxPublicKey = str(a.boxPublicKey);
        // The keeper's refusal is the answer the naming waited for: no one was named, so no one owes one.
        const turnedDown = (why: string): void =>
          void ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `delegation:${name}`, value: { answer: "refused by the keeper", why } }, t: clockNow() });
        // "At most three keys open it at any time: one the guardian's, and up
        // to two held by delegates the agent named." A third is not named, nor
        // one beyond what those named and not yet answered would make.
        const recovering = new Set([...delegates, ...named].filter(([n, d]) => n !== name && d.may.includes("recover")).map(([n]) => n)).size;
        if (may.includes("recover") && (boxPublicKey === undefined || recovering >= MAX_RECOVER_DELEGATES)) {
          turnedDown(boxPublicKey === undefined ? "a delegate who may recover is named by a key to the backup" : "two delegates hold, or are named to hold, a key to the backup already");
          return;
        }
        const record = recordDelegation({
          name, publicKey, ...(boxPublicKey !== undefined ? { boxPublicKey } : {}), may,
          ...(until !== undefined ? { until } : {}), cycle: cycle.cycleCount() - 1, t: clockNow(),
        });
        events.append(record);
        const seq = events.size() - 1;
        readInto(seq, record);
        // The choice is the agent's; the position holds when the one named
        // confirms it (Plone, 2026-11-19). The keeper carries the naming to it.
        const terms: DelegationTerms = { publicKey, ...(boxPublicKey !== undefined ? { boxPublicKey } : {}), may, ...(until !== undefined ? { until } : {}) };
        const carried = deps.onHolderNotice !== undefined;
        deps.onHolderNotice?.({ to: name, role: "delegate", kind: "named", ...(agentId !== undefined ? { agent: agentId } : {}), naming: seq, terms });
        ownSignals.push({
          source_id: OWN_CHANNEL,
          raw_payload: { entity: `${carried ? "carried" : "done"}:delegate:${name}`, value: { naming: seq, awaits: "its confirmation", carried } },
          t: clockNow(),
        });
        keepRights();
      } else if (a.kind === "withdraw") {
        const name = str(a.name);
        const held = name !== undefined ? delegates.get(name) : undefined;
        const waiting = name !== undefined ? named.get(name) : undefined;
        if (name === undefined || (held === undefined && waiting === undefined)) {
          refuse(a.kind, "", "it names nothing the keeper can act on");
          return;
        }
        // What was opened under it ends with it, and the record names what it ended (Plone, 2026-12-22).
        const t = clockNow();
        const record = recordDelegation({
          name, publicKey: (held ?? waiting)!.publicKey, may: [], withdrawn: true, ends: openings.ofDelegate(name, t), cycle: cycle.cycleCount() - 1, t,
        });
        events.append(record);
        readInto(events.size() - 1, record);
        const naming = held?.naming ?? waiting!.seq;
        deps.onHolderNotice?.({ to: name, role: "delegate", kind: "withdrawn", naming });
        if (held !== undefined) tellGuardianOfDelegate("delegate-ended", name, held, "withdrawn");
        shipBackup();
      } else if (a.kind === "request") {
        // The agent asks; providing is not its to do, nor DIL's.
        const what = str(a.what);
        if (what === undefined) {
          refuse(a.kind, "", "it names nothing the keeper can act on");
          return;
        }
        if (deps.onRequest === undefined) {
          refuse("request", what, "the host carries no requests: no one is there to provide");
          return;
        }
        deps.onRequest({ what, ...(str(a.why) !== undefined ? { why: str(a.why)! } : {}), cycle: cycle.cycleCount() - 1 });
      } else if (a.kind === "refuse-guardian") {
        // The agent refuses its guardian (Plone, 2026-11-13): the four privileges
        // together, a declared term from now. Not while a recovery stands.
        const g = standingGuardian();
        if (g === undefined) {
          refuse("refuse-guardian", "", "no one stands as guardian");
          return;
        }
        if (refusal !== null) {
          refuse("refuse-guardian", g.name, `it is refused already; the refusal takes effect at ${refusal.effective}`);
          return;
        }
        if (pending !== null) {
          refuse("refuse-guardian", g.name, "a recovery is announced: no right over the store is withdrawn while it stands");
          return;
        }
        const effective = clockNow() + REFUSAL_TERM_MS;
        const record = recordRefusal({ name: g.name, publicKey: g.publicKey, identity: g.identity.digest, effective, cycle: cycle.cycleCount() - 1, t: clockNow() });
        events.append(record);
        readInto(events.size() - 1, record);
        deps.onGuardianNotice?.({ kind: "refusal", name: g.name, effective });
        warnIfAlone();
        keepRights();
      } else if (a.kind === "accept-guardian") {
        // The agent takes back a guardian it refused (Plone, 2026-11-13): by its own
        // act, and only one who took the position up again after the refusal took
        // effect — the host declaring it again is not enough. Not while a recovery stands.
        const g = deps.host.guardian;
        const was = g !== undefined ? [...refused].reverse().find((x) => x.publicKey === g.publicKey || (x.identity !== undefined && x.identity === g.identity.digest)) : undefined;
        if (g === undefined || was === undefined) {
          refuse("accept-guardian", g?.name ?? "", g === undefined ? "the host declares no guardian" : "the guardian the host declares was not refused");
          return;
        }
        if (pending !== null) {
          refuse("accept-guardian", g.name, "a recovery is announced: no right over the store is given while it stands");
          return;
        }
        if (was.seq === undefined || was.t === undefined || !(g.accepted.t > was.t)) {
          refuse("accept-guardian", g.name, "its acceptance was signed before its refusal took effect: it must take the position up again");
          return;
        }
        const record = recordReacceptance({
          name: g.name, publicKey: g.publicKey, identity: g.identity.digest, refused: was.seq, accepted: g.accepted.t, cycle: cycle.cycleCount() - 1, t: clockNow(),
        });
        events.append(record);
        readInto(events.size() - 1, record);
        // Its privileges again: the copy of the store's key, of every epoch, the time it was refused included.
        keepCopy();
        ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "guardian:reaccepted", value: { name: g.name } }, t: clockNow() });
        deps.onGuardianNotice?.({ kind: "reaccepted", name: g.name, effective: clockNow() });
        shipBackup();
        keepRights();
      } else if (a.kind === "keys-together") {
        // "By default one key opens the backup; the agent MAY instead require
        // that several open it together, and MUST declare which."
        const count = a.count;
        const holders = recoveryRights().size;
        if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > Math.max(1, holders)) {
          refuse("keys-together", String(count), `it names ${String(count)} of ${holders} holder(s)`);
          return;
        }
        events.append(recordTogether(count, cycle.cycleCount() - 1, clockNow()));
        together = count;
        shipBackup();
      }
    }
  }

  /** Which of the three parts run (v0.4.0 §6.5). The loop runs whatever they do. */
  const partRuns: Record<Part, boolean> = { sensing: true, mind: true, effector: true };

  /** SYNC_CADENCE "cycle": sync the hostStore store to disk (a cycle's close). */
  function syncStore(): void {
    if (syncCadence === "cycle" && hostStore) {
      hostStore.data.sync();
      hostStore.events.sync();
    }
  }

  function writeMarker(extra: Partial<Pick<CommitMarker, "recoveredFrom" | "stateHash">> = {}): string {
    if (!cycle || !events || !data || (!commits && shipping === null)) {
      throw new Error("commit requires a started daemon with a commit store, or a store with its backup");
    }
    syncStore(); // a marker points at what is on disk
    // On a store, the restore point is kept in the backup alone, sealed for
    // those who hold a key to it: "the agent holds neither a key that signs an
    // order nor a key that opens a restore point" (v0.4.0 §9). Its state is one
    // text, and its address the hash of that text.
    const stateText = shipping !== null && extra.stateHash === undefined
      ? JSON.stringify(takeSnapshot(deps.layers, deps.glob, cycle.snapshot()))
      : lastState;
    const stateHash =
      extra.stateHash ??
      (shipping !== null ? sha256(stateText!) : commits!.putState(takeSnapshot(deps.layers, deps.glob, cycle.snapshot())));
    if (shipping !== null) lastState = stateText;
    const marker: CommitMarker = {
      // A fork marker branches FROM the restored point (git semantics: the new
      // line's parent is where you checked out, not the abandoned tip).
      parent: extra.recoveredFrom ?? (shipping !== null ? backupState.head : commits!.head()),
      ...(extra.recoveredFrom !== undefined ? { recoveredFrom: extra.recoveredFrom } : {}),
      chainHead: chainHead?.() ?? null,
      eventCount: events.size(),
      scarCount: totalScars,
      cycle: cycle.cycleCount(),
      at: Date.now(),
      stateHash,
      config: {
        MATCHING_WINDOW,
        STABILITY_THRESHOLD,
        BASELINE_WINDOW,
        SUFFICIENT_RECURRENCE,
        COMMIT_EVERY: commitEvery,
        SYNC_CADENCE: syncCadence,
      },
    };
    scarsSinceCommit = 0;
    const markerText = JSON.stringify(marker);
    const hash = shipping !== null ? sha256(markerText) : commits!.putMarker(marker);
    // v0.4.0 §9: every commit leaves a record carrying the address of its restore point.
    const made = recordCommit(hash, marker.eventCount, marker.cycle, marker.at);
    events.append(made);
    readInto(events.size() - 1, made);
    if (shipping !== null) {
      syncStore();
      shipBackup({ hash, marker: markerText, state: stateText!, place: marker.eventCount });
    }
    return hash;
  }

  function step(): boolean {
    if (!running || !cycle) return false;
    // Sensing stopped: the host takes in no signal. The loop is not stopped; its
    // next cycle has not yet occurred (INV-1).
    // What the daemon itself has to tell the loop — an opening of the store —
    // comes by a channel of its own, which "does not stop with" the senses: it
    // turns a cycle even when nothing else arrives.
    // A refusal whose term has passed takes effect between cycles; an agent left
    // alone by it hears so first. A delegate's term may lapse during the refusal's.
    warnIfAlone();
    refusalTakesEffect();
    sayTerm();
    termPasses();
    // The term after both agreed to another model has passed: the commit the replacement waits for is made at once.
    if (desk.passes()) {
      if (commits || shipping !== null) writeMarker();
      keepRights();
    }
    sayWindow();
    sayTurnedAway();
    const sensed = partRuns.sensing ? deps.source.next() : null;
    // Silence turns no cycle of itself. Where an expectation has waited its whole
    // wait for a return that did not come, a cycle runs for the absence to be met (§6.4).
    if (sensed === null && ownSignals.length === 0 && !cycle.due(clockNow())) return false;
    const warning = refusal?.warned === "pushed";
    const meeting = termSaid;
    const input = { ...(sensed ?? { changes: [] }), signals: [...(sensed?.signals ?? []), ...ownSignals.splice(0)] };
    const result = cycle.run(input);
    if (warning && refusal !== null) refusal.warned = "delivered";
    // The term of a guardian newly in the position is counted from the cycle that met the word of it.
    if (meeting) {
      termSaid = false;
      if (newcomer !== null && newcomer.met === null) {
        newcomer.met = clockNow();
        keepRights();
      }
    }
    desk.tried(result);
    carryOut(result.own);
    // A recovery was announced: "the cycle it enters records it and makes a restore point of the state as it stands".
    if (commitNext) {
      commitNext = false;
      if (commits || shipping !== null) writeMarker();
    }
    // What the mind did not command, or the effector could not carry, is not delivered.
    if (result.response !== null && !result.withheld) deps.source.deliver(result.response, result.tests);
    diversity.observe(result.collisionSources);
    last = result;
    totalScars += result.scars;
    scarsSinceCommit += result.scars;
    // Between cycles, a few blocks of a closed segment are archived (ARCHIVE):
    // spread, so the loop is never held up by it.
    if (hostStore && archiving) {
      try {
        archive(hostStore.archiver.step(ARCHIVE_BLOCKS_PER_CYCLE));
      } catch (err) {
        stopArchiving(err);
      }
    }
    // Where the loop now is, for a host that goes down to take up again.
    if (hostStore) {
      hostStore.writeResume(JSON.stringify({ state: takeSnapshot(deps.layers, deps.glob, cycle.snapshot()), totalScars, scarsSinceCommit }));
    }
    syncStore();
    // §9: the counter fires a commit after COMMIT_EVERY scars, at a cycle boundary.
    if ((commits || shipping !== null) && scarsSinceCommit >= commitEvery) {
      writeMarker();
    }
    return true;
  }

  const daemon: Daemon = {
    start(): GateResult {
      // Checked before the loop starts (protocol §4).
      const gate = checkPrecondition(deps.host);
      if (gate.outcome !== "qualify") return gate;
      windowSaid = false;

      // The host's store is opened: the protocol's store law, laid on the
      // substrate the host declares. Without a declared substrate, fall back to the in-memory fixtures —
      // a test / throwaway host; RAM is never a real deployment's store.
      if (deps.host.store.root !== undefined) {
        hostStore = openHostStore(deps.host, Date.now(), deps.segments ?? {});
        data = hostStore.data;
        events = hostStore.events;
        if (syncCadence === "cycle") {
          hostStore.data.syncEachCycle();
          hostStore.events.syncEachCycle();
        }
        if (chainHead === undefined) chainHead = hostStore.events.head;
      } else {
        if (!deps.data || !deps.events) {
          throw new Error(
            "daemon: host declares no substrate (store.root) and no in-memory data/events fixture was provided",
          );
        }
        data = deps.data;
        events = deps.events;
      }

      // Genesis: on a FRESH log, the first record is the constitution — the
      // DECIDE@IMPL configuration this run operates under (§9, §8.5), so a third
      // party reading only [event] knows the law it ran under. Hash-chained like
      // every line, it is tamper-evident and inseparable from the run. A resumed
      // (non-empty) log already carries its genesis manifest — never a second one.
      const clock = deps.now ?? Date.now;
      // What the host declares can leave it (v0.4.0 §4): recorded at each start,
      // so the log says under which declaration each stretch of it was written.
      const outward = deps.host.outward.map((c) => ({ id: c.id, kind: c.kind, to: c.to }));
      // And what its substrate does of itself (v0.4.0 §6.5): declared like its channels, and recorded with them.
      const reactions = (deps.host.reactions ?? []).map((r) => ({ id: r.id, to: r.to, ...(r.via !== undefined ? { via: r.via } : {}) }));
      // And what changes the form of what its organs take in, before the mind reads it (v0.4.1 §4).
      const converters = (deps.host.converters ?? []).map((c) => ({ id: c.id, takes: c.takes, gives: c.gives, model: { ...c.model } }));
      // And what the mind can act by, and what each can do: never what that brings (v0.4.1 §4).
      const effectors = (deps.host.effectors ?? []).map((e) => ({ id: e.id, ...(e.does !== undefined ? { does: structuredClone(e.does) } : {}), ...(e.within !== undefined ? { within: { ...e.within } } : {}) }));
      // And by what the mind changes what each channel brings into the form it thinks in (v0.4.1 §6.6).
      const unlike = bridgesDefect(deps.layers.t3.bridges ?? [], deps.layers.t5.bridges ?? [], deps.host.store.root !== undefined);
      if (unlike !== null) throw new Error(`the loop does not start: ${unlike}`);
      const bridges = bridgesDeclared(deps.layers.t3.bridges ?? []);
      // And which of its channels return of themselves (v0.4.0 §6.5): what they
      // bring is still owed while the effector is stopped.
      // The keeper's door is the host's too (§4): its way in that is not a sense, recorded with them.
      const channels = [
        ...deps.host.channels.map((c) => ({ id: c.id, returnsOfItself: c.returnsOfItself === true })),
        { id: OWN_CHANNEL, returnsOfItself: true, door: true as const },
      ];
      // A recovery into another host brings the log with it (v0.4.0 §9): the
      // store here is new and empty, and the log is taken line by line as the
      // backup held it — each the chain's next link, each under its own hash.
      const store: HostStore | null = hostStore;
      const recovery = store !== null ? deps.recovery : undefined;
      /** The place in the log a recovery goes back to, as the restore point handed over says it, checked below; undefined where this start recovers nothing. */
      const placeOfPoint = (): number | undefined => {
        if (recovery !== undefined) {
          try {
            const n = (JSON.parse(recovery.point.marker) as Partial<CommitMarker>).eventCount;
            return typeof n === "number" ? n : Infinity;
          } catch {
            return Infinity; // no restore point: the recovery is refused below
          }
        }
        return deps.recoverFrom !== undefined && store === null ? commits?.getMarker(deps.recoverFrom).eventCount : undefined;
      };
      if (deps.recovery !== undefined && store === null) throw new Error("a recovery by order is of a store; a fixture recovers with recoverFrom");
      if (store !== null && recovery?.log !== undefined) {
        if (events.size() !== 0) {
          const why = "recovery into another host: the store here already holds a log; the backup of one agent is never laid over another";
          events.append(recordTurnedAway("recovery", recovery.order.signatures.map((x) => x.holder).join(", ") || "no one who signed", why, clock()));
          syncStore();
          throw new Error(why);
        }
        // Before the log is taken in: a start that may not run leaves the new store empty, for the next to try again.
        const brought = newModelState();
        recovery.log.forEach((l, seq) => readModelRecord(brought, seq, deserializeEventRecord(l.record)));
        const { defect } = desk.start(brought, placeOfPoint());
        if (defect !== null) throw new Error(`the loop does not start: ${defect}`);
        for (const m of recovery.models ?? []) if (brought.named.includes(m.digest)) store.models.keep(m);
        for (const line of recovery.log) store.events.importLine(line);
        store.events.sync();
      }
      // The agent's identity key, made from a secret of this store (v0.4.0 §9):
      // its public half goes into the first record, "so that no two agents have
      // the same first record".
      if (store !== null) identity = agentIdentity(store.cipher.secret("identity"));
      const fresh = events.size() === 0;
      const models = desk.now();
      if (fresh) {
        const { defect } = desk.start();
        if (defect !== null) throw new Error(`the loop does not start: ${defect}`);
        const manifest = collectManifest(clock(), outward, channels, deps.host.guardian, identity?.publicKey, reactions, valuesInEffect(), converters, models, effectors, bridges);
        events.append(manifest);
        readInto(0, manifest);
      } else {
        // The parts stay as they were left: a part stopped before the host went
        // down is stopped when it comes up. Read from the log's end back to the
        // last cycle's seal — the changes recorded since it, then what it says.
        const found = new Set<Part>();
        for (const { record: r } of events.iterBack(events.size(), PARTS_SCAN)) {
          if (r.kind === "part" && !found.has(r.part)) {
            partRuns[r.part] = r.running;
            found.add(r.part);
          } else if (r.kind === "activity" && r.activityKind === "cycle-seal") {
            for (const p of ["sensing", "mind", "effector"] as const) {
              if (!found.has(p)) partRuns[p] = !(r.activity.stopped ?? []).includes(p);
            }
            break;
          }
        }
        // Whom the agent named, and has not taken back: from the log's delegation
        // records — what was kept of them at an earlier start, and what the log
        // says since.
        const kept = hostStore?.readRights() ?? null;
        const since = kept !== null && Number.isInteger(kept.upTo) && kept.upTo >= 0 && kept.upTo <= events.size() ? kept.upTo : 0;
        if (since > 0) {
          for (const [name, d] of kept!.delegates as [string, { publicKey: string; boxPublicKey?: string; may: readonly string[]; until?: number }][]) delegates.set(name, d);
          for (const [name, n] of (kept!.named ?? []) as [string, { seq: number; publicKey: string; boxPublicKey?: string; may: readonly string[]; until?: number }][]) named.set(name, n);
          for (const seq of (kept!.objected ?? []) as number[]) objected.add(seq);
          if (typeof kept!.together === "number") together = kept!.together;
          if (kept!.backup !== undefined) Object.assign(backupState, kept!.backup as BackupState);
          for (const range of (kept!.abandoned ?? []) as [number, number][]) abandoned.push(range);
          if (kept!.pending !== undefined && kept!.pending !== null) pending = kept!.pending as typeof pending;
          if (kept!.refusal !== undefined && kept!.refusal !== null) refusal = kept!.refusal as typeof refusal;
          for (const r of (kept!.refused ?? []) as { publicKey: string; identity?: string }[]) refused.push(r);
          if (typeof kept!.epochOwed === "number") epochOwed = kept!.epochOwed;
          if (kept!.newcomer !== undefined && kept!.newcomer !== null) newcomer = kept!.newcomer as typeof newcomer;
          if (kept!.termBackup !== undefined) Object.assign(termBackup, kept!.termBackup as BackupState);
          if (typeof kept!.law === "string") lawInForce = kept!.law;
          if (kept!.model !== undefined) desk.load(kept!.model as ModelState, since);
          else {
            // Kept before there was a replacement to keep: read from the log, whole, this once.
            let seq = 0;
            for (const r of events.forward()) desk.read(seq++, r);
          }
          // Kept before openings were: those whose term may not have passed, from the log.
          if (kept!.openings !== undefined) openings.load(kept!.openings as HeldOpenings);
          else {
            const past: LogRecord[] = [];
            for (const { record: r } of events.iterBack(since, since)) {
              if (recordTime(r) < clock() - OPENING_MAX_TERM_MS) break;
              past.unshift(r);
            }
            openings.loadPast(past);
          }
          if ("guardianSeen" in kept!) {
            guardianSeen = (kept!.guardianSeen ?? undefined) as GuardianDeclared | undefined;
            guardianKnown = true;
          }
        }
        // And how many keys must open the backup together, and what a recovery abandoned.
        for (const { seq, record: r } of [...events.iterBack(events.size(), events.size() - since)].reverse()) readInto(seq, r);
        // The model the log names, and no other (v0.4.1 §9). Turned away, it leaves
        // its mark, and is told to the agent at the next start that runs.
        const startsWith = desk.start(undefined, placeOfPoint());
        const { defect } = startsWith;
        if (defect !== null) {
          events.append(recordTurnedAway("model", "whoever set up this start", defect, clock()));
          syncStore();
          throw new Error(`the loop does not start: ${defect}`);
        }
        for (const b of desk.bridgesFirst()) {
          ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "bridge:placed", value: { channel: b.channel, ...(b.digest !== undefined ? { digest: b.digest } : {}) } }, t: clock() });
        }
        const placed = desk.placesFirst();
        if (placed !== undefined) {
          ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "model:placed", value: { name: placed.name, ...(placed.digest !== undefined ? { digest: placed.digest } : {}) } }, t: clock() });
        }
        // The gap (v0.4.0 §9): the log already holds records, so the loop was
        // stopped and starts again. From the last record to now it did not run,
        // and what happened to the store then left no record.
        const last = events.back(events.size(), 1)[0]!;
        const gap = recordGap(recordTime(last.record), clock(), outward, channels, deps.host.guardian, reactions, valuesInEffect(), converters, models, effectors, bridges);
        if (guardianKnown) tellGuardianChange(guardianSeen, deps.host.guardian);
        // Another person in the position — taken up where it was empty, or in
        // place of the one before — and not the same person under another key.
        const now = deps.host.guardian;
        const was = guardianSeen;
        const cameNew = guardianKnown && now !== undefined && (was === undefined
          || (!(was.identity?.digest !== undefined && was.identity.digest === now.identity?.digest)
            && (was.publicKey !== now.publicKey || was.identity?.digest !== now.identity?.digest)));
        // One newly in the position, over a log that holds a past (proposed by Plone's personal AI, approved by Plone, 2026-11-15):
        // it is taken from here on, and the past is closed to it for its term. Its
        // taking up is recorded before the gap that names it, and before anything
        // of this start gives it a privilege: a start cut short between the two
        // finds it new again at the next.
        if (cameNew && standingGuardian() !== undefined) takeUp(standingGuardian()!);
        // Another model, by the two's agreement (v0.4.1 §9): recorded before the gap that names it.
        if (startsWith.defect === null && startsWith.replaces !== null) desk.replace(startsWith.replaces);
        events.append(gap);
        readInto(events.size() - 1, gap);
        // The log was begun under an earlier version of the protocol (v0.4.1 §13):
        // it says that from here on it is judged by this one, and under which
        // choices. What the log itself says decides it, not the store's claim: a
        // start cut short before this line finds it still to be said, and so does
        // a log a recovery brought into a new store. What was kept beside the
        // store before v0.4.1 does not say it, and the log's first record does.
        if (lawInForce === undefined) {
          const first = events.back(1, 1)[0]?.record;
          if (first?.kind === "manifest") lawInForce = first.protocol;
        }
        if (lawInForce !== undefined && lawInForce !== DIL_CLAIM.protocol) {
          const current = collectManifest(clock());
          const law = recordLaw(lawInForce, current.protocol, current.schemaVersion, current.decisions, current.t);
          events.append(law);
          readInto(events.size() - 1, law);
        }
        // What was turned away at the door while no cycle ran — since the last
        // cycle's seal — is told now, as what is turned away while it runs is.
        const away: { what: string; by: string; why: string }[] = [];
        for (const { record: r } of events.iterBack(events.size(), PARTS_SCAN)) {
          if (r.kind === "activity" && r.activityKind === "cycle-seal") break;
          if (r.kind === "turned-away") away.unshift(r);
        }
        for (const r of away) turnedAway(r.what, r.by, r.why, true);
      }
      // The guardian's privileges as the log now says them (Plone, 2026-11-13): the
      // store's key at the epoch a refusal owes it; a refusal whose term passed
      // while the loop was down takes effect; the copy of the store's key kept for
      // the guardian who stands, and for no other — a guardian the agent refused
      // is given none, whatever the host declares.
      settleEpoch();
      warnIfAlone();
      refusalTakesEffect();
      sayTerm();
      termPasses();
      keepCopy();
      if (deps.host.guardian !== undefined && standingGuardian() === undefined) {
        ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "guardian:declared-refused", value: { name: deps.host.guardian.name } }, t: clock() });
      }
      // What a stop left of an archive half made, or made and not recorded: completed.
      if (store !== null && archiving) {
        try {
          const recorded = new Set<string>();
          const left = store.archiver.recover();
          if (left.length > 0) {
            for (const { record: r } of events.iterBack(events.size(), PARTS_SCAN)) if (r.kind === "archive") recorded.add(r.archive);
            for (const done of left) {
              if (recorded.has(done.archive)) retire(done);
              else archive(done);
            }
          }
        } catch (err) {
          stopArchiving(err);
        }
      }
      // The agent, by the hash of its first record; and its backup, shipped from here on.
      if (store !== null) {
        agentId = store.events.hashAt(0);
        const log = store.events;
        shipping = {
          place: deps.host.store.backup!,
          agent: () => agentId!,
          identity: identity!,
          lines: (from) => log.linesFrom(from),
          holders: () => ({ holders: backupHolders(), together }),
          state: backupState,
          models: desk.forBackup,
          // "The implementation MUST bring this to the agent as a signal into the loop, and record it."
          onVacancy: () => void ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: "backup:no-key", value: { since: clock() } }, t: clock() }),
        };
        termShipping = {
          ...shipping,
          holders: () => ({ holders: backupHolders(true), together }),
          state: termBackup,
          models: desk.inPlace,
          onVacancy: () => undefined,
          from: () => newcomer?.seq ?? 0,
          stream: "t",
        };
      }

      // Recovery (before the cycle runs): the state the restore point holds is
      // re-instated, and `[data]` is read back from the log as at its place
      // (v0.4.0 §9). The log is not rolled back: what came after that place
      // stays in it, and the recovery leaves a record of its own.
      let resume: DriverState | undefined;
      let recoveredFrom: { hash: string; marker: CommitMarker } | null = null;
      if (recovery !== undefined) {
        // By order (v0.4.0 §9). Everything is checked against the log before
        // anything is done; a recovery that fails any check is refused.
        const o = recovery.order.order;
        // Turned away, it leaves its mark all the same (§4): recorded before the
        // start ends, and told to the agent at the next start that runs.
        const refuseRecovery = (why: string): never => {
          events!.append(recordTurnedAway("recovery", recovery.order.signatures.map((s) => s.holder).join(", ") || "no one who signed", why, clock()));
          syncStore();
          throw new Error(`recovery refused: ${why}`);
        };
        if (o.agent !== agentId) refuseRecovery("the order is of another agent: the backup of one agent is never laid over another");
        if ((recovery.log !== undefined) !== (o.into === "host")) {
          refuseRecovery(o.into === "host" ? "the order recovers into another host, and no log came with it" : "the order recovers in place, and a log came with it");
        }
        const digest = orderDigest(o);
        // Was it announced? Then it is judged by the rights the log showed when
        // it entered — and may have been held, or withdrawn.
        let notice: import("../store/resist-event.js").NoticeRecord | undefined;
        let heldUntil: number | undefined;
        let withdrawn = false;
        for (const { record: r } of events.iterBack(events.size(), events.size())) {
          if (r.kind === "withdrawal" && r.digest === digest) withdrawn = true;
          if (r.kind === "hold" && r.digest === digest) heldUntil = r.until;
          if (r.kind === "notice" && r.digest === digest) {
            notice = r;
            break;
          }
        }
        if (withdrawn) refuseRecovery("the order was withdrawn");
        if (notice === undefined && o.urgent !== true) refuseRecovery("a recovery is announced before it is carried out, unless it is marked urgent");
        if (heldUntil !== undefined && clock() < heldUntil) refuseRecovery(`the agent holds it until ${heldUntil}`);
        // A guardian in its term signs only for a restore point made since it took the position up.
        const signers = notice !== undefined ? [...notice.signers] : signersOf(recovery.order, recoveryRights(pointPlace(o.restorePoint)));
        if (signers.length < together) {
          refuseRecovery(`it is given under ${signers.length} signature(s) the log shows a right for; ${together} must open together`);
        }
        // The restore point: what the holders opened is what the log named.
        if (sha256(recovery.point.marker) !== o.restorePoint) refuseRecovery("the restore point handed over is not the one the order names");
        const marker = JSON.parse(recovery.point.marker) as CommitMarker;
        if (sha256(recovery.point.state) !== marker.stateHash) refuseRecovery("the state handed over is not the one the restore point names");
        if (!Number.isInteger(marker.eventCount) || marker.eventCount < 1 || marker.eventCount >= events.size()) {
          refuseRecovery(`the restore point names place ${marker.eventCount}, which this log does not hold`);
        }
        const at = events.back(marker.eventCount + 1, 1)[0]?.record;
        if (at?.kind !== "commit" || at.restorePoint !== o.restorePoint) {
          refuseRecovery("the log holds no commit of this restore point at the place it names");
        }
        if (marker.chainHead !== null && store!.events.hashAt(marker.eventCount - 1) !== marker.chainHead) {
          refuseRecovery("the restore point was not taken on this log");
        }
        const snap = JSON.parse(recovery.point.state) as SystemSnapshot;
        resume = restoreSnapshot(snap, deps.layers, deps.glob, data, rebuildData(events.forward(), marker.eventCount));
        const record = recordRecovery(o.restorePoint, marker.eventCount, marker.cycle, clock(), {
          order: recovery.order,
          signers,
          // Into another host: "the record of the recovery … carries its public half".
          ...(recovery.log !== undefined ? { identity: identity!.publicKey } : {}),
        });
        events.append(record);
        readInto(events.size() - 1, record);
        tellHolders("recovery-carried-out", orderDigest(o), signers, { restorePoint: o.restorePoint, reason: o.reason, ...(o.urgent === true ? { urgent: true } : {}) });
        for (const [id, datum] of store?.entered ?? []) data.put(id, datum);
        recoveredFrom = { hash: o.restorePoint, marker };
        lastState = recovery.point.state;
        totalScars = marker.scarCount;
      } else if (store !== null && !fresh) {
        // The host went down and comes up: the loop takes up the line it was on
        // — the state of its layers, its field and its driver as the last cycle
        // left them — and never begins a second line at cycle 0 over the first.
        const kept = store.readResume();
        if (kept !== null) {
          const was = JSON.parse(kept) as { state: SystemSnapshot; totalScars: number; scarsSinceCommit: number };
          resume = reinstate(was.state, deps.layers, deps.glob);
          totalScars = was.totalScars;
          scarsSinceCommit = was.scarsSinceCommit;
        }
        // A cycle the log shows any line of is not run again under the same number.
        // What someone outside altered bears the number of the cycle to come, and is no line of it.
        let seen = -1;
        for (const { record: r } of events.iterBack(events.size(), PARTS_SCAN)) {
          if (r.kind === "activity" && r.activityKind === "revision" && r.by !== undefined) continue;
          const c = r.kind === "scar" ? r.anchor.cycle : r.kind === "activity" ? (r.activityKind === "cycle-seal" ? r.activity.cycle : r.cycleMark) : null;
          if (typeof c === "number" && c > seen) seen = c;
        }
        if (seen + 1 > (resume?.cycle ?? 0)) resume = { ...(resume ?? { lastEmission: null }), cycle: seen + 1 };
      } else if (deps.recoverFrom !== undefined) {
        if (hostStore) throw new Error("a store recovers by order (deps.recovery): its restore points are in the backup, sealed for those who hold a key");
        if (!commits) throw new Error("recoverFrom requires a commit store");
        const marker = commits.getMarker(deps.recoverFrom);
        // The place the restore point names is in this log.
        if (!Number.isInteger(marker.eventCount) || marker.eventCount < 1 || marker.eventCount > events.size()) {
          throw new Error(`recovery: restore point ${deps.recoverFrom} names place ${marker.eventCount}, which this log does not hold`);
        }
        const snap = commits.getState(marker.stateHash) as SystemSnapshot;
        resume = restoreSnapshot(snap, deps.layers, deps.glob, data, rebuildData(events.forward(), marker.eventCount));
        events.append(recordRecovery(deps.recoverFrom, marker.eventCount, marker.cycle, clock()));
        recoveredFrom = { hash: deps.recoverFrom, marker };
        totalScars = marker.scarCount;
      }

      // Host data existing before the loop ran entered through the gate as
      // `prior`; each owes the log its entry, the datum as it entered (v0.4.0
      // §9). On a fresh log that is everything `[data]` holds; on a resumed one,
      // what this start admitted (an item held already entered at an earlier one).
      for (const [id, datum] of fresh ? data.entries() : (hostStore?.entered ?? [])) {
        events.append(recordEntry(id, datum, clock()));
      }

      // `[data]`, under a seal that a hold lays on it. Where a hold was standing
      // when the host went down, it stands still: `[data]` beneath is as the hold
      // found it, and what the log recorded since is held over it again.
      seal = sealable(data);
      data = seal;
      if (pending?.heldUntil !== undefined) {
        seal.seal();
        for (const [id, datum] of rebuildData(events.forward())) {
          if (JSON.stringify(seal.get(id)) !== JSON.stringify(datum)) seal.over(id, datum);
        }
      }
      const regionChannel = deps.host.outward.find((c) => c.kind === "region")?.id;
      cycle = createCycle({
        layers: deps.layers,
        glob: deps.glob,
        data,
        events,
        ...(hostStore ? { index: hostStore.index } : {}),
        initialEmission: deps.initialEmission,
        ...(deps.now ? { now: deps.now } : {}),
        resume,
        parts: () => partRuns,
        ...(regionChannel !== undefined ? { regionChannel } : {}),
        selfSending: new Set(channels.filter((c) => c.returnsOfItself).map((c) => c.id)),
        abandoned: () => abandoned,
        // Who owes the word that what the agent asked for was provided: the
        // guardian who stands, or the position where no one does.
        provider: () => standingGuardian()?.name ?? "the guardian's position",
        reactions: new Map(reactions.map((r) => [r.id, r.via !== undefined ? { via: r.via } : {}])),
        converters: new Set(converters.map((c) => c.id)),
        effectors,
      });
      running = true;
      // The store is marked while its loop runs (v0.4.0 §9): no key reads its files
      // from outside then; every reading goes through the agent.
      if (hostStore) markRunning(hostStore.layout);

      // Recovery stamps the fork instantly: parent = the marker restored from.
      if ((commits || shipping !== null) && recoveredFrom) {
        writeMarker({
          recoveredFrom: recoveredFrom.hash,
          stateHash: recoveredFrom.marker.stateHash,
        });
      }
      // The backup follows the log from the first record on, and says at once if no one holds a key to it.
      shipBackup();
      return gate;
    },
    step,
    run(maxCycles = Infinity): void {
      let ran = 0;
      while (running && ran < maxCycles) {
        if (!step()) break; // source idle
        ran += 1;
      }
    },
    stop: () => {
      running = false;
      if (hostStore) markStopped(hostStore.layout);
    },
    isRunning: () => running,
    provided(word): void {
      if (!running || !cycle) throw new Error("word of provision is taken in by a running daemon");
      const asking = cycle.standing().find((s) => "entity" in s.of && s.of.entity === `provision:${word.what}`)?.emission;
      ownSignals.push({
        source_id: OWN_CHANNEL,
        raw_payload: { entity: `provision:${word.what}`, value: { ...(asking !== undefined ? { asking } : {}), ...outsideWord(word.by, "none", word.word !== undefined ? { word: word.word } : {}) } },
        t: clockNow(),
      });
    },
    cyclesRun: () => cycle?.cycleCount() ?? 0,
    diversitySignal: () => diversity.signal(),
    absorptionSignal: () => (events ? measureAbsorption(events.all()).signal : null),
    lastResult: () => last,
    setPart(part: Part, runs: boolean): void {
      if (!cycle || !events) throw new Error("a part is stopped or started on a daemon that has started");
      if (partRuns[part] === runs) return;
      partRuns[part] = runs;
      const record = recordPart(part, runs, cycle.cycleCount(), (deps.now ?? Date.now)());
      events.append(record);
      readInto(events.size() - 1, record);
      syncStore();
    },
    parts: () => ({ ...partRuns }),
    announceRecovery(signed: SignedOrder): void {
      if (!cycle || !events || shipping === null) throw new Error("a recovery is announced to a daemon that has started on a store");
      if (pending !== null) throw new Error("a recovery is announced already; it is carried out or withdrawn before another is");
      const o = signed.order;
      if (o.agent !== agentId) throw new Error("the order is of another agent");
      const signers = signersOf(signed, recoveryRights(pointPlace(o.restorePoint)));
      if (signers.length < together) {
        throw new Error(`the order is given under ${signers.length} signature(s) the log shows a right for; ${together} must open together`);
      }
      const digest = orderDigest(o);
      const record = recordNotice(digest, signed, signers, clockNow());
      events.append(record);
      readInto(events.size() - 1, record);
      // "The order enters the loop as a signal, naming the restore point, the reason, and the records of the log it rests on."
      ownSignals.push({
        source_id: OWN_CHANNEL,
        raw_payload: { entity: `recovery:${digest.slice(0, 12)}`, value: { order: digest, by: signers, ...outsideWord(signers.join(", "), "the signatures the log shows a right for", { restorePoint: o.restorePoint, reason: o.reason, rests: o.rests }) } },
        t: clockNow(),
      });
      commitNext = true;
      tellHolders("recovery-announced", digest, signers, { restorePoint: o.restorePoint, reason: o.reason, ...(o.urgent === true ? { urgent: true } : {}) });
      keepRights();
      syncStore();
    },
    withdrawRecovery(signatures): void {
      if (!events || pending === null) throw new Error("no recovery is announced");
      const rights = recoveryRights();
      const text = withdrawalText(pending.digest);
      const by = signatures.filter((s) => pending!.signers.includes(s.holder) && rights.has(s.holder) && isSignedBy(text, s.signature, rights.get(s.holder)!)).map((s) => s.holder);
      if (by.length === 0) throw new Error("an order is withdrawn under the signature of a holder who stood behind it");
      const digest = pending.digest;
      const record = recordWithdrawal(digest, by, clockNow());
      events.append(record);
      readInto(events.size() - 1, record);
      tellHolders("recovery-withdrawn", digest, by);
      // "If it is withdrawn, [data] is brought up to what the log recorded during the hold."
      seal?.lift();
      keepRights();
      syncStore();
    },
    recoveryPending: () => (pending === null ? null : { digest: pending.digest, ...(pending.heldUntil !== undefined ? { heldUntil: pending.heldUntil } : {}) }),
    askOpening(ask: SignedAsk, shown?: IdentityShown): string {
      if (seal?.isSealed()) throw new StoreClosedError("the store is sealed while a recovery is held: no right over it is given");
      const now = clockNow();
      if (Math.abs(now - ask.t) > ASK_FRESH_MS) throw new StoreClosedError("the ask is not of now: it is taken only near the time it was signed for");
      if (ask.way === "guardianship") {
        const guardian = standingGuardian();
        if (guardian === undefined) {
          throw new StoreClosedError(deps.host.guardian !== undefined ? "the agent refused its guardian: the position's privileges are withdrawn" : "no one stands as guardian: there is no such privilege");
        }
        if (ask.reader !== guardian.name || !askIsSignedBy(ask, guardian.publicKey)) {
          throw new StoreClosedError("the ask is not the guardian's: it is not signed with the guardian's key");
        }
        // The key is not the person: who asks shows who it is, against the anchor the declaration holds.
        const anchor = guardian.identity;
        if (!answersAnchor(anchor, shown)) {
          throw new StoreClosedError(`the guardian is known by who it is, not by its key alone: what was shown does not answer to its anchored identity (${anchor.method})`);
        }
        // In its term it alters nothing: what it would alter is the past's.
        if (ask.may === "alter" && inTerm()) {
          throw new StoreClosedError("the guardian is newly in the position: it alters nothing until its term has passed and the agent has not refused it");
        }
        return grant(ask.reader, ask.may, ask.way, ask.until, anchor.method).readKey;
      } else if (ask.way === "delegation") {
        const held = delegates.get(ask.reader);
        if (held === undefined) {
          throw new StoreClosedError(named.has(ask.reader) ? `the delegation to "${ask.reader}" is not confirmed: it holds no right until the one named confirms it` : `the agent has named no delegate "${ask.reader}"`);
        }
        if (held.until !== undefined && now >= held.until) throw new StoreClosedError(`the delegation to "${ask.reader}" has ended`);
        // Said, and not cut short in silence: the one asking is answered with a key alone.
        if (held.until !== undefined && ask.until > held.until) throw new StoreClosedError(`the delegation to "${ask.reader}" ends at ${held.until}: nothing is opened under it beyond that`);
        if (!held.may.includes(ask.may)) throw new StoreClosedError(`the delegation to "${ask.reader}" does not allow it to ${ask.may}`);
        if (!askIsSignedBy(ask, held.publicKey)) throw new StoreClosedError("the ask is not signed with the delegate's key");
        // A delegate too is known by who it is (Plone, 2026-11-19): what it shows answers to the anchor it confirmed under.
        if (held.identity === undefined || !answersAnchor(held.identity, shown)) {
          throw new StoreClosedError(`a delegate is known by who it is, not by its key alone: what was shown does not answer to its anchored identity${held.identity !== undefined ? ` (${held.identity.method})` : ""}`);
        }
        return grant(ask.reader, ask.may, ask.way, ask.until, held.identity.method).readKey;
      } else {
        throw new StoreClosedError("consent is the agent's to give, by an emission; it is not asked for");
      }
      return grant(ask.reader, ask.may, ask.way, ask.until).readKey;
    },
    answerDelegation(a: SignedDelegateAnswer, shown?: IdentityShown): void {
      if (!cycle || !events) throw new StoreClosedError("the daemon has not started");
      // "No right over the store and no key to the backup is given, withdrawn or changed" while a recovery is
      // held: no delegation takes effect or ends. A decline moves none, and is taken.
      if (seal?.isSealed() && a.answer !== "decline") throw new StoreClosedError("the store is sealed while a recovery is held: no delegation takes effect or ends");
      const now = clockNow();
      if (typeof a.t !== "number" || Math.abs(now - a.t) > ASK_FRESH_MS) throw new StoreClosedError("the answer is not of now: it is taken only near the time it was signed for");
      const text = delegateAnswerText(a);
      // Who it is goes with a confirmation, and only there: the log keeps the anchor once, where the position is confirmed.
      if (a.answer !== "confirm" && a.identity !== undefined) throw new StoreClosedError("only a confirmation carries who confirms; the anchor is the one it confirmed under");
      if (a.answer === "confirm" || a.answer === "decline") {
        const n = named.get(a.name);
        if (n === undefined || n.seq !== a.naming) throw new StoreClosedError(`no naming of "${a.name}" at ${a.naming} waits for an answer`);
        const { seq: _seq, ...given } = n;
        if (!sameTerms(a.terms, given)) throw new StoreClosedError("the answer is not to what the agent gave: it confirms the terms the naming records, and nothing wider");
        if (!signedBy(text, a.signature, n.publicKey)) throw new StoreClosedError("the answer is not signed with the key the agent named");
        if (a.answer === "decline") {
          const record = recordDelegateAnswer({ name: a.name, naming: a.naming, answer: "decline", signature: a.signature, signed: a.t, t: now });
          events.append(record);
          readInto(events.size() - 1, record);
          ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `delegation:${a.name}`, value: { answer: "declined", naming: a.naming, ...outsideWord(a.name, "its signature") } }, t: now });
          keepRights();
          syncStore();
          return;
        }
        // To confirm is also to be authenticated: who it is, anchored, and what it shows answering to that anchor.
        if (!isAnchor(a.identity)) throw new StoreClosedError("a confirmation carries who confirms, anchored: a method, and the sha256 of its evidence");
        if (!answersAnchor(a.identity, shown)) throw new StoreClosedError(`what was shown does not answer to the identity it confirms under (${a.identity.method})`);
        if (n.until !== undefined && now >= n.until) throw new StoreClosedError(`the delegation to "${a.name}" ended before it was confirmed`);
        const was = delegates.get(a.name);
        // The one that held before gives way to it, and what was opened under that one ends with it (Plone, 2026-12-22).
        const record = recordDelegateAnswer({ name: a.name, naming: a.naming, answer: "confirm", identity: a.identity, checked: a.identity.method, ends: openings.ofDelegate(a.name, now), signature: a.signature, signed: a.t, t: now });
        events.append(record);
        readInto(events.size() - 1, record);
        ownSignals.push({
          source_id: OWN_CHANNEL,
          raw_payload: { entity: `delegation:${a.name}`, value: { answer: "confirmed", naming: a.naming, may: [...n.may], ...(n.until !== undefined ? { until: n.until } : {}), ...outsideWord(a.name, "its signature; its identity shown") } },
          t: now,
        });
        if (was !== undefined) tellGuardianOfDelegate("delegate-ended", a.name, was);
        tellGuardianOfDelegate("delegate-confirmed", a.name, delegates.get(a.name)!);
        shipBackup(); // the set of holders may have changed: the backup follows it
        syncStore();
        return;
      }
      if (a.answer === "resign") {
        const d = delegates.get(a.name);
        if (d === undefined || d.naming !== a.naming) throw new StoreClosedError(`no delegation of "${a.name}" confirmed at ${a.naming} holds`);
        const { identity: _i, naming: _n, ...given } = d;
        if (!sameTerms(a.terms, given)) throw new StoreClosedError("the answer is not to what the agent gave: it names the terms the naming records");
        if (!signedBy(text, a.signature, d.publicKey)) throw new StoreClosedError("the answer is not signed with the delegate's key");
        if (d.identity === undefined || !answersAnchor(d.identity, shown)) throw new StoreClosedError("a delegate gives the position up as who it is: what was shown does not answer to its anchored identity");
        const record = recordDelegateAnswer({ name: a.name, naming: a.naming, answer: "resign", checked: d.identity.method, ends: openings.ofDelegate(a.name, now), signature: a.signature, signed: a.t, t: now });
        events.append(record);
        readInto(events.size() - 1, record);
        ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `delegation:${a.name}`, value: { answer: "resigned", naming: a.naming, ...outsideWord(a.name, "its signature; its identity shown") } }, t: now });
        tellGuardianOfDelegate("delegate-ended", a.name, d, "resigned");
        shipBackup();
        syncStore();
        return;
      }
      throw new StoreClosedError("an answer to a naming confirms, declines, or gives the position up");
    },
    objectToDelegation(o: SignedObjection, shown?: IdentityShown): void {
      if (!cycle || !events) throw new StoreClosedError("the daemon has not started");
      const g = standingGuardian();
      if (g === undefined) throw new StoreClosedError("no one stands as guardian with the position's privileges");
      const now = clockNow();
      if (typeof o.t !== "number" || Math.abs(now - o.t) > ASK_FRESH_MS) throw new StoreClosedError("the objection is not of now: it is taken only near the time it was signed for");
      if (o.by !== g.name || !signedBy(objectionText(o), o.signature, g.publicKey)) throw new StoreClosedError("the objection is not the guardian's: it is not signed with the guardian's key");
      if (!answersAnchor(g.identity, shown)) throw new StoreClosedError(`the guardian is known by who it is, not by its key alone: what was shown does not answer to its anchored identity (${g.identity.method})`);
      const of = named.get(o.delegate)?.seq === o.naming || delegates.get(o.delegate)?.naming === o.naming;
      if (!of) throw new StoreClosedError(`no delegation of "${o.delegate}" named at ${o.naming} stands`);
      if (objected.has(o.naming)) throw new StoreClosedError("the guardian objected to this naming already: once for each");
      if (o.word !== undefined && (typeof o.word !== "string" || o.word.length > OBJECTION_WORD_MAX)) throw new StoreClosedError(`an objection says what it says in at most ${OBJECTION_WORD_MAX} characters`);
      const record = recordObjection({ by: g.name, publicKey: g.publicKey, delegate: o.delegate, naming: o.naming, ...(o.word !== undefined ? { word: o.word } : {}), signature: o.signature, signed: o.t, t: now });
      events.append(record);
      readInto(events.size() - 1, record);
      // Its word, set apart as its own: it changes no right, and the choice stays the agent's.
      ownSignals.push({
        source_id: OWN_CHANNEL,
        raw_payload: { entity: `delegation:objection:${o.delegate}`, value: { naming: o.naming, ...outsideWord(g.name, "its signature; its identity shown", o.word !== undefined ? { word: o.word } : {}) } },
        t: now,
      });
      keepRights();
      syncStore();
    },
    stepOnModel(act: SignedModelAct, shown?: IdentityShown): void {
      if (!cycle || !events) throw new StoreClosedError("the daemon has not started");
      const g = standingGuardian();
      if (g === undefined) throw new StoreClosedError("no one stands as guardian with the position's privileges");
      const now = clockNow();
      if (typeof act.t !== "number" || Math.abs(now - act.t) > ASK_FRESH_MS) throw new StoreClosedError("the step is not of now: it is taken only near the time it was signed for");
      if (agentId === undefined || act.agent !== agentId) throw new StoreClosedError("the step is of another agent");
      if (act.by !== g.name || !signedBy(modelActText(act), act.signature, g.publicKey)) throw new StoreClosedError("the step is not the guardian's: it is not signed with the guardian's key");
      if (!answersAnchor(g.identity, shown)) throw new StoreClosedError(`the guardian is known by who it is, not by its key alone: what was shown does not answer to its anchored identity (${g.identity.method})`);
      const why = desk.guardianStep(act, g, g.identity.method);
      if (why !== null) throw new StoreClosedError(why);
      keepRights();
      syncStore();
    },
    tryModel(rule: PredictRule): void {
      if (!running || !cycle || !events) throw new Error("a model is tried beside the one of a running daemon");
      // What is tried reads the store by the bridges that stand, or it would be tried on something else.
      const unlike = bridgesDefect(deps.layers.t3.bridges ?? [], rule.bridges ?? [], deps.host.store.root !== undefined);
      if (unlike !== null) throw new Error(`the model is not tried: ${unlike}`);
      desk.try(rule);
      shipBackup();
      keepRights();
      syncStore();
    },
    reading(readKey: string): StoreReading {
      if (!events || !data) throw new StoreClosedError("the daemon has not started");
      const right = rightOf("read", readKey);
      const log = events;
      const held = data;
      const open = <T>(read: () => T): T => (rightOf("read", readKey), read());
      // A guardian in its term reads from its taking up on (proposed by Plone's personal AI, approved by Plone, 2026-11-15):
      // weighed at each reading, so that the past opens when the term has passed.
      const from = (): number => (openings.last("read")?.way === "guardianship" && inTerm() ? newcomer!.seq : 0);
      // What entered `[data]` since: a datum that entered before stays closed, though it was revised since.
      let since: { from: number; size: number; ids: Set<string> } | null = null;
      const entered = (f: number): Set<string> => {
        const size = log.size();
        if (since === null || since.from !== f || since.size !== size) {
          const ids = new Set<string>();
          for (const { record: r } of log.back(size, size - f)) {
            if (r.kind === "activity" && (r.activityKind === "entry" || r.activityKind === "cycle-seal")) ids.add(r.datumId);
          }
          since = { from: f, size, ids };
        }
        return since.ids;
      };
      return {
        reader: right.reader,
        until: right.until,
        get from() {
          return open(from);
        },
        events: {
          size: () => open(() => log.size()),
          all: () => open(() => (from() === 0 ? log.all() : log.all().slice(from()))),
          forward: () => open(() => {
            const f = from();
            if (f === 0) return log.forward();
            return { *[Symbol.iterator]() {
              let seq = 0;
              for (const r of log.forward()) if (seq++ >= f) yield r;
            } };
          }),
          back: (before, scan) => open(() => {
            const f = from();
            return f === 0 ? log.back(before, scan) : log.back(before, Math.min(scan, Math.max(0, before - f))).filter((x) => x.seq >= f);
          }),
        },
        data: {
          size: () => open(() => (from() === 0 ? held.size() : held.entries().filter(([id]) => entered(from()).has(id)).length)),
          get: (id) => open(() => (from() === 0 || entered(from()).has(id) ? held.get(id) : undefined)),
          entries: () => open(() => (from() === 0 ? held.entries() : held.entries().filter(([id]) => entered(from()).has(id)))),
        },
      };
    },
    alter(alterKey: string, datumId: string, content: { readonly payload: unknown; readonly open?: OpenTags }): void {
      if (!cycle || !events || !data) throw new StoreClosedError("the daemon has not started");
      if (seal?.isSealed()) throw new StoreClosedError("the store is sealed while a recovery is held: nothing in [data] is altered");
      const right = rightOf("alter", alterKey);
      const held = data.get(datumId);
      // What is altered is a datum the store holds: nothing enters by this door.
      if (held === undefined) throw new StoreClosedError(`there is no datum "${datumId}" to alter; nothing enters the store but through the gate`);
      const altered: TaggedDatum = { ...held, payload: content.payload, open: content.open ?? held.open };
      data.put(datumId, altered);
      events.append(recordRevision(datumId, cycle.cycleCount(), held.fixed.floorTag, clockNow(), held, altered, right.reader));
      ownSignals.push({ source_id: OWN_CHANNEL, raw_payload: { entity: `alteration:${datumId}`, value: { datum: datumId, ...outsideWord(right.reader, "the right the log shows") } }, t: clockNow() });
      syncStore();
    },
    commit: () => (running && (commits || shipping !== null) ? writeMarker() : null),
    startupReport: () =>
      hostStore
        ? { admitted: hostStore.admitted, rejected: hostStore.rejected }
        : null,
    close: () => {
      running = false;
      if (hostStore) {
        markStopped(hostStore.layout);
        hostStore.close();
      }
    },
  };
  // What is tried at the keeper's door and turned away leaves its mark as what
  // was let in does (§4): the one who tried still hears why, and the agent is told.
  const atDoor = <A extends unknown[], R>(what: string, act: (...args: A) => R, by: (...args: A) => string) =>
    (...args: A): R => {
      try {
        return act(...args);
      } catch (err) {
        if (err instanceof Error) turnedAway(what, by(...args), err.message);
        throw err;
      }
    };
  return {
    ...daemon,
    askOpening: atDoor("opening", daemon.askOpening, (ask) => ask.reader),
    answerDelegation: atDoor("delegate-answer", daemon.answerDelegation, (a) => a.name),
    objectToDelegation: atDoor("objection", daemon.objectToDelegation, (o) => o.by),
    stepOnModel: atDoor("model-step", daemon.stepOnModel, (act) => act.by),
    tryModel: atDoor("model-trial", daemon.tryModel, () => "whoever loaded it to be tried"),
    reading: atDoor("reading", daemon.reading, () => "one who holds no valid key"),
    alter: atDoor("alteration", daemon.alter, () => "one who holds no valid key"),
    announceRecovery: atDoor("recovery", daemon.announceRecovery, () => "one whose order did not stand"),
    withdrawRecovery: atDoor("withdrawal", daemon.withdrawRecovery, () => "one whose signature did not stand"),
  };
}
