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
import { COMMIT_EVERY, SYNC_CADENCE, type SyncCadence } from "../store/decisions.js";
import type { CommitStore, CommitMarker } from "../store/commit-store.js";
import type { DataStore } from "../store/data-store.js";
import type { EventLog } from "../store/event-log.js";
import { recordCommit, recordEntry, recordGap, recordPart, recordRecovery, recordTime } from "../store/resist-event.js";
import { rebuildData } from "../store/rebuild.js";
import { takeSnapshot, restoreSnapshot, type SystemSnapshot } from "./commit.js";
import { createDiversityMonitor, type DiversityMonitor } from "./diversity.js";
import { measureAbsorption } from "./absorption.js";
import { requisition, type Requisitioned } from "./requisition.js";
import { collectManifest } from "./manifest.js";
import type { HostSource } from "./host-source.js";

export interface DaemonDeps {
  /** The host's structural declaration, checked by the precondition gate. */
  readonly host: HostDeclaration;
  /** The live source the daemon requisitions (the Mode-B Other, tag D). */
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
   * the durable [data] itself at startup (requisition), never RAM.
   */
  readonly data?: DataStore;
  /** In-memory [event] fixture, used ONLY when the host declares no substrate. */
  readonly events?: EventLog;
  /** Optional diversity monitor; one is created if omitted. */
  readonly diversity?: DiversityMonitor;
  /**
   * Optional commit repo. With a substrate, requisition binds one under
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
   * When the requisitioned store is synced to disk (DECIDE@IMPL SYNC_CADENCE by
   * default: each record): "cycle" syncs `[data]` and `[event]` once a cycle, at
   * its close and before any commit marker.
   */
  readonly syncCadence?: SyncCadence;
}

/** A part of the agent that may stop while the loop runs (v0.4.0 §6.5). */
export type Part = "sensing" | "mind" | "effector";

export interface Daemon {
  /** Run the precondition gate and, if the host qualifies, begin running. */
  start(): GateResult;
  /** Run one cycle if input is available and the daemon is running; returns whether it ran. */
  step(): boolean;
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
  /** Manual, out-of-loop commit trigger; returns the marker hash, or null without a store. */
  commit(): string | null;
  /**
   * The startup requisition report (pre-existing host content admitted as
   * `prior` / rejected), or null when the daemon ran on an in-memory fixture
   * (no substrate) or has not started.
   */
  requisitionReport(): {
    readonly admitted: number;
    readonly rejected: readonly { readonly id: string; readonly reason: string }[];
  } | null;
  /**
   * Release the requisitioned substrate handles (the SQLite `[data]` store and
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

  // Resolved at STARTUP (requisition), never before: DIL imposes its store law on
  // the host substrate when "the king sits", after the gate qualifies.
  let cycle: Cycle | null = null;
  let data: DataStore | undefined;
  let events: EventLog | undefined;
  let commits: CommitStore | undefined = deps.commits;
  let chainHead: (() => string) | undefined = deps.chainHead;
  let requisitioned: Requisitioned | null = null;

  let running = false;
  let last: CycleResult | null = null;
  let totalScars = 0;
  let scarsSinceCommit = 0;
  /** Which of the three parts run (v0.4.0 §6.5). The loop runs whatever they do. */
  const partRuns: Record<Part, boolean> = { sensing: true, mind: true, effector: true };

  /** SYNC_CADENCE "cycle": sync the requisitioned store to disk (a cycle's close). */
  function syncStore(): void {
    if (syncCadence === "cycle" && requisitioned) {
      requisitioned.data.sync();
      requisitioned.events.sync();
    }
  }

  function writeMarker(extra: Partial<Pick<CommitMarker, "recoveredFrom" | "stateHash">> = {}): string {
    if (!cycle || !events || !data || !commits) {
      throw new Error("commit requires a started daemon with a commit store");
    }
    syncStore(); // a marker points at what is on disk
    const stateHash =
      extra.stateHash ??
      commits.putState(takeSnapshot(deps.layers, deps.glob, cycle.snapshot()));
    const marker: CommitMarker = {
      // A fork marker branches FROM the restored point (git semantics: the new
      // line's parent is where you checked out, not the abandoned tip).
      parent: extra.recoveredFrom ?? commits.head(),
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
    const hash = commits.putMarker(marker);
    // v0.4.0 §9: every commit leaves a record carrying the address of its restore point.
    events.append(recordCommit(hash, marker.eventCount, marker.cycle, marker.at));
    return hash;
  }

  function step(): boolean {
    if (!running || !cycle) return false;
    // Sensing stopped: the host takes in no signal. The loop is not stopped; its
    // next cycle has not yet occurred (INV-1).
    if (!partRuns.sensing) return false;
    const input = deps.source.next();
    if (input === null) return false;
    const result = cycle.run(input);
    // What the mind did not command, or the effector could not carry, is not delivered.
    if (result.response !== null && !result.withheld) deps.source.deliver(result.response);
    diversity.observe(result.collisionSources);
    last = result;
    totalScars += result.scars;
    scarsSinceCommit += result.scars;
    syncStore();
    // §9: the counter fires a commit after COMMIT_EVERY scars, at a cycle boundary.
    if (commits && scarsSinceCommit >= commitEvery) {
      writeMarker();
    }
    return true;
  }

  return {
    start(): GateResult {
      // Check before the king sits down (protocol §4).
      const gate = checkPrecondition(deps.host);
      if (gate.outcome !== "qualify") return gate;

      // The king sits: requisition the host's substrate and impose DIL's store
      // law. Without a declared substrate, fall back to the in-memory fixtures —
      // a test / throwaway host; RAM is never a real deployment's store.
      if (deps.host.store.root !== undefined) {
        requisitioned = requisition(deps.host);
        data = requisitioned.data;
        events = requisitioned.events;
        commits = requisitioned.commits;
        if (syncCadence === "cycle") {
          requisitioned.data.syncEachCycle();
          requisitioned.events.syncEachCycle();
        }
        if (chainHead === undefined) chainHead = requisitioned.events.head;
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
      // And which of its channels return of themselves (v0.4.0 §6.5): what they
      // bring is still owed while the effector is stopped.
      const channels = deps.host.channels.map((c) => ({ id: c.id, returnsOfItself: c.returnsOfItself === true }));
      const fresh = events.size() === 0;
      if (fresh) {
        events.append(collectManifest(clock(), outward, channels));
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
        // The gap (v0.4.0 §9): the log already holds records, so the loop was
        // stopped and starts again. From the last record to now it did not run,
        // and what happened to the store then left no record.
        const last = events.back(events.size(), 1)[0]!;
        events.append(recordGap(recordTime(last.record), clock(), outward, channels));
      }

      // Recovery (before the cycle runs): the state the restore point holds is
      // re-instated, and `[data]` is read back from the log as at its place
      // (v0.4.0 §9). The log is not rolled back: what came after that place
      // stays in it, and the recovery leaves a record of its own.
      let resume: DriverState | undefined;
      let recoveredFrom: { hash: string; marker: CommitMarker } | null = null;
      if (deps.recoverFrom !== undefined) {
        if (!commits) throw new Error("recoverFrom requires a commit store");
        const marker = commits.getMarker(deps.recoverFrom);
        // The place the restore point names is in this log, under the head the
        // chain had when it was taken: a restore point of another log is refused.
        if (!Number.isInteger(marker.eventCount) || marker.eventCount < 1 || marker.eventCount > events.size()) {
          throw new Error(`recovery: restore point ${deps.recoverFrom} names place ${marker.eventCount}, which this log does not hold`);
        }
        if (requisitioned && marker.chainHead !== null && requisitioned.events.hashAt(marker.eventCount - 1) !== marker.chainHead) {
          throw new Error(`recovery: restore point ${deps.recoverFrom} was not taken on this log — the chain at place ${marker.eventCount} is not the one it names`);
        }
        const snap = commits.getState(marker.stateHash) as SystemSnapshot;
        resume = restoreSnapshot(snap, deps.layers, deps.glob, data, rebuildData(events.forward(), marker.eventCount));
        events.append(recordRecovery(deps.recoverFrom, marker.eventCount, marker.cycle, clock()));
        // Host data this very start admitted entered after that place: it is held still.
        for (const [id, datum] of requisitioned?.entered ?? []) data.put(id, datum);
        recoveredFrom = { hash: deps.recoverFrom, marker };
        totalScars = marker.scarCount;
      }

      // Host data existing before the loop ran entered through the gate as
      // `prior`; each owes the log its entry, the datum as it entered (v0.4.0
      // §9). On a fresh log that is everything `[data]` holds; on a resumed one,
      // what this start admitted (an item held already entered at an earlier one).
      for (const [id, datum] of fresh ? data.entries() : (requisitioned?.entered ?? [])) {
        events.append(recordEntry(id, datum, clock()));
      }

      const regionChannel = deps.host.outward.find((c) => c.kind === "region")?.id;
      cycle = createCycle({
        layers: deps.layers,
        glob: deps.glob,
        data,
        events,
        initialEmission: deps.initialEmission,
        ...(deps.now ? { now: deps.now } : {}),
        resume,
        parts: () => partRuns,
        ...(regionChannel !== undefined ? { regionChannel } : {}),
        selfSending: new Set(channels.filter((c) => c.returnsOfItself).map((c) => c.id)),
      });
      running = true;

      // Recovery stamps the fork instantly: parent = the marker restored from.
      if (commits && recoveredFrom) {
        writeMarker({
          recoveredFrom: recoveredFrom.hash,
          stateHash: recoveredFrom.marker.stateHash,
        });
      }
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
    stop: () => void (running = false),
    isRunning: () => running,
    cyclesRun: () => cycle?.cycleCount() ?? 0,
    diversitySignal: () => diversity.signal(),
    absorptionSignal: () => (events ? measureAbsorption(events.all()).signal : null),
    lastResult: () => last,
    setPart(part: Part, runs: boolean): void {
      if (!cycle || !events) throw new Error("a part is stopped or started on a daemon that has started");
      if (partRuns[part] === runs) return;
      partRuns[part] = runs;
      events.append(recordPart(part, runs, cycle.cycleCount(), (deps.now ?? Date.now)()));
      syncStore();
    },
    parts: () => ({ ...partRuns }),
    commit: () => (running && commits ? writeMarker() : null),
    requisitionReport: () =>
      requisitioned
        ? { admitted: requisitioned.admitted, rejected: requisitioned.rejected }
        : null,
    close: () => {
      if (requisitioned) requisitioned.close();
      running = false;
    },
  };
}
