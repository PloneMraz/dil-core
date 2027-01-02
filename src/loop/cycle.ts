/**
 * The cycle driver (protocol §6; stage 4e + multi-stream).
 *
 * Runs ONE pass of the loop per cycle, in one of two flow modes:
 *   - Cycle-0 — SINGLE-THREADED: a direct hand-off pipeline T1→T8, because
 *     multi-stream flow presupposes a self for the streams to coordinate
 *     around, and at cycle-0 it does not yet exist.
 *   - Cycle-1 onward — MULTI-STREAM (the self crystallized at T2 of cycle-0,
 *     §7): every layer is an active site; each publishes its output on the
 *     meaning-channel and each consumer READS its declared dependency set from
 *     it — consumption, not dispatch, INV-3 guarded per read; fan-out is real
 *     (T5's one published output is read by both T6 and T7, T6 reads T2's
 *     output itself). The schedule is declared in decisions.ts
 *     (MULTI_STREAM_SCHEDULE): one topological activation pass, cycle-time not
 *     wall-clock — no OS concurrency claimed.
 *
 * Either way the cycle datum threads T1→T8, its floor-tag updating to the
 * current layer and each layer-exit recorded as a lean line in the `[event]` log
 * (the path lives there, never in a running-type field — v0.3.2 §6.1); the mode
 * is recorded as the open tag `flow` — trace-visible to an auditor (§13.3). The
 * rest is unchanged: the
 * appraisal step (INV-8) under the cycle's GLOB-MOD context, a response that
 * feeds back as the next cycle's emission (INV-1), held collisions recorded as
 * scars in the append-only [event] log, GLOB-MOD advanced to N+1. This module
 * runs one cycle correctly; it makes no self-continuity claim.
 */

import { admitArrival, admitNascent, TaggingGateError, type HostDatum } from "../store/tagging-gate.js";
import { invalidOpenTagReason } from "../store/tags.js";
import { stampLayer, toRunning, toScar, toSimulated, toProjected } from "../store/data-store.js";
import {
  recordScar,
  recordActivity,
  recordLayerExit,
  recordProvenance,
  recordEmission,
  recordCast,
  recordReaction,
  recordEntry,
  recordRecording,
  recordConversion,
  recordExchange,
  recordCrystallization,
  recordExpectation,
  recordResistanceReading,
  recordRevision,
  recordRead,
  recordReadRecord,
} from "../store/resist-event.js";
import { CONTEXT_ANCHOR_DEPTH, FIT_FLOOR, FIT_FLOOR_PARAM, H_COUNT } from "../store/decisions.js";
import { DELEGATE_WAIT_MS, EXPECTATION_WAIT_CYCLES, OWN_CHANNEL, REQUEST_WAIT_MS, ownActionOf } from "./decisions.js";
import { EXPLORATION, NEUTRAL, axis, rising, shiftedCount } from "./field.js";
import type { DataStore } from "../store/data-store.js";
import type { EventLog } from "../store/event-log.js";
import type { ContextAnchor, EffectorDeclared, RecalledTags, Sought, WrittenTags } from "../store/resist-event.js";
import type { TaggedDatum } from "../store/tags.js";
import type { TagIndex } from "../store/tag-index.js";

import { holdsUnits, runLayer, type LayerContribution, type LayerEmission, type LayerSpec } from "./layer.js";
import { appraise } from "./appraisal.js";
import { actsDefect, admitReport, answered, commandedUnit, effectorOf, isBody, ofAct, reportOf, reportSignal } from "./acts.js";
import { testedAct } from "./layers/t5.js";
import { formatOf, takenApart, takenDefect, toldOf } from "./taken-in.js";
import { createMeaningChannel } from "./meaning-channel.js";
import {
  actsReported,
  demandedOf,
  ofOthers,
  gatherT2,
  gatherT3,
  gatherT4,
  gatherT5,
  gatherT6,
  gatherT7,
  gatherT8,
} from "./gathers.js";
import type { GlobMod } from "./glob-mod.js";
import type { Appraisal, Signal, PredErr, ModField, LayerIndex, Directive, InfoUnit, StandingExpectation } from "./types.js";
import type { ActivityEnvironment } from "./types.js";
import type { Emission, ObservedChange, T2Input, T2Output } from "./layers/t2.js";
import { isStoreQuery, storeQuery, STORE_CHANNEL, type T3Input, type T3Output } from "./layers/t3.js";
import { answerQuery, carrying, holdsOf, type StoreReturn } from "./store-query.js";
import type { T4Input, T4Output } from "./layers/t4.js";
import type { Found, RecordView, StoreView, T5Input, T5Output, T5Result } from "./layers/t5.js";
import type { TrialAnswer, TrialViews } from "./layers/trial.js";
import { createRecordView, recordSeq } from "./record-view.js";
import type { T6Input, T6Output } from "./layers/t6.js";
import type { AbsenceReading, T7Input, T7Output } from "./layers/t7.js";
import { SILENCE_PURPOSE, type Silence } from "./layers/silence.js";
import type { T8Input, T8Output } from "./layers/t8.js";

/** The eight layer specs the driver runs (created once; they accrue state). */
export interface Layers {
  readonly t1: LayerSpec<readonly Signal[], ActivityEnvironment>;
  readonly t2: LayerSpec<T2Input, T2Output>;
  readonly t3: LayerSpec<T3Input, T3Output>;
  readonly t4: LayerSpec<T4Input, T4Output>;
  readonly t5: LayerSpec<T5Input, T5Output>;
  readonly t6: LayerSpec<T6Input, T6Output>;
  readonly t7: LayerSpec<T7Input, T7Output>;
  readonly t8: LayerSpec<T8Input, T8Output>;
}

export interface CycleDeps {
  readonly layers: Layers;
  readonly glob: GlobMod;
  readonly data: DataStore;
  readonly events: EventLog;
  /** The host's bootstrap first emission for cycle-0 (P(a)). */
  readonly initialEmission: Emission;
  /**
   * The host's server clock — epoch milliseconds (the host's own; the wall-clock
   * where the host operates). Stamps `[event]` timestamps so an auditor can
   * compare and sync a datum's diary. Defaults to `Date.now()` for the minimal
   * host. The `cycleMark` (which cycle) is recorded separately from this.
   */
  readonly now?: () => number;
  /** RECOVERY-ONLY: resume the driver from a §9 snapshot instead of cycle-0. */
  readonly resume?: DriverState;
  /**
   * How a return from the region enters `[data]`: its payload and open tags,
   * or null to keep that one out (§10: selective-write is `DECIDE@IMPL`).
   * Defaults to `admitReturn`, which keeps every one. See `AdmitPolicy`.
   */
  readonly admit?: AdmitPolicy;
  /**
   * Which of the mind and the effector run, asked as each cycle begins (v0.4.0
   * §6.5). The loop runs whichever is stopped; absent, both run. Sensing is the
   * host's: with it stopped no signal of the region reaches the driver, and a
   * cycle that runs all the same (on a signal at the keeper's door) says so in
   * its seal.
   */
  readonly parts?: () => { readonly sensing?: boolean; readonly mind: boolean; readonly effector: boolean };
  /**
   * The outward channel the host declared for the region (v0.4.0 §4, §9): the
   * one an emission for the region leaves by, and its record names. Absent on a
   * fixture with no host.
   */
  readonly regionChannel?: string;
  /**
   * Who provides for the agent now (v0.4.0 §9): who owes the word that what it
   * asked for was provided, and so the source of the scar where none comes.
   * Absent on a fixture with no keeper.
   */
  readonly provider?: () => string | undefined;
  /**
   * What the substrate does of itself, as the host declared it (v0.4.0 §6.5):
   * each faculty by its name, with the outward channel it leaves by, where it
   * leaves the host at all. A reaction the host reports under a name it did not
   * declare is recorded as not declared.
   */
  readonly reactions?: ReadonlyMap<string, { readonly via?: string }>;
  /**
   * The converters the host declared (v0.4.1 §4), each by its name. A conversion
   * the host reports by one it did not declare is recorded as not declared.
   */
  readonly converters?: ReadonlySet<string>;
  /** The effectors the host declared, and what each can do (v0.4.1 §4): the mind is told, each cycle. Absent: the host says of none. */
  readonly effectors?: readonly EffectorDeclared[];
  /** How long the agent waits for that word, in time the loop ran. Defaults to REQUEST_WAIT_MS. */
  readonly requestWait?: number;
  /** How long the agent waits for the one it named a delegate to answer, in time the loop ran. Defaults to DELEGATE_WAIT_MS. */
  readonly delegateWait?: number;
  /**
   * The channels the host declared as returning of themselves (v0.4.0 §6.5):
   * what they bring is still owed while the effector is stopped. Absent: none.
   */
  readonly selfSending?: ReadonlySet<string>;
  /** The index of `events` by tags, which data are found by (§9, "Reading memory"). Absent on a fixture: `data` is looked through whole. */
  readonly index?: TagIndex;
  /** The stretches of the log a recovery abandoned, for the record's view to mark (v0.4.0 §9). */
  readonly abandoned?: () => readonly (readonly [number, number])[];
}

/**
 * What the region returns is data. An expectation is compared against it, and a
 * `scar` is the datum that "collided with resistance and held" (§3, §9): if the
 * return is not a datum, there is nothing for the tag to be on, and the mismatch
 * does not say what it was a mismatch with. So each return enters `[data]`
 * through the tagging-gate like any host data (§9: T1 ingests "`Signal[]` from
 * the host's existing data"), runs as `running`, leaves a line at every layer it
 * exits, and — when the expectation about it fails — is itself the datum that
 * moves to `scar`, the scar record naming it.
 *
 * The policy says which open tags a return carries (§12 tag F: the vocabulary is
 * the host's), or returns null to keep one out. What an organ recorded and what
 * was made of it (`Signal.taken`) it describes and cannot keep out (v0.4.1 §4).
 */
export type AdmitPolicy = (signal: Signal) => HostDatum | null;

/**
 * The reference admission: every return, described by what the driver can see
 * of it without interpreting it — that it came from the region, by which
 * channel, in what form, and, where it names them, of what thing it is and what it
 * says (`toldOf`). A host with a vocabulary of its own declares its own.
 */
export const admitReturn = (signal: Signal): HostDatum => ({
  payload: signal.raw_payload,
  admittingLayer: 1,
  open: { domain: "region", source: signal.source_id, format: formatOf(signal.raw_payload), ...toldOf(signal.raw_payload) },
});

/** The cycle driver's own accrued state (part of the §9 snapshot). */
export interface DriverState {
  readonly cycle: number;
  /** Null when the last cycle's emission did not reach the region, or there was none. */
  readonly lastEmission: Emission | null;
  /**
   * Store query-returns answered at the close of the last cycle and not yet
   * ingested (§6.4 T3 query). They arrive at T1 of the next cycle.
   */
  readonly pendingReturns?: readonly Signal[];
  /** Every datum ever recalled from the store — they return only when asked. */
  readonly recalled?: readonly string[];
  /** The expectations that stand, waiting for their return (v0.4.0 §6.4). */
  readonly standing?: readonly StandingExpectation[];
  /** What was found silent and has not been told to the mind yet (§6.4, layers/silence.ts). */
  readonly silences?: readonly Silence[];
  /**
   * The held data T7's standing demand on each entity is, by id (§9, `held_by`):
   * those of the last expectation built of it. An entity with none is not named.
   */
  readonly demandedBy?: readonly (readonly [string, readonly string[]])[];
  /**
   * Which datum each unit kept from one cycle to the next came from, by who
   * keeps it (`t5:<entity>`, `t7:<entity>`, `standing`, `silences`), in its
   * order; null for a unit that came from none. Without it the units come back
   * from a snapshot and their data do not: what is expected from one, and what
   * is written from one, could not say which datum it was (§9). Absent in a
   * snapshot taken before it was kept.
   */
  readonly unitData?: readonly (readonly [string, readonly (string | null)[]])[];
  /** Actions layers emitted laterally last cycle, for T2 to read (§6.4). */
  readonly lastLateral?: readonly unknown[];
  /** What the rule wrote last cycle, arriving at T1 now (v0.3.3). */
  readonly pendingWrites?: readonly PendingWrite[];
}

/** What was read of `[data]` in a cycle, by purpose: which data, and what was looked for by. */
type Reads = Map<string, { readonly ids: Set<string>; readonly sought: Map<string, Sought> }>;

/** What T2 reads as the agent's act when a datum it wrote arrives (v0.3.3). */
export interface WriteAction {
  readonly kind: "write";
  readonly datum: string;
}

/** A datum the rule wrote, on its way to T1 at the next cycle. */
export interface PendingWrite {
  readonly signal: Signal;
  readonly action: WriteAction;
}

/** What the host supplies for one cycle. */
export interface HostCycleInput {
  readonly signals: readonly Signal[];
  /** Observed changes after the emission; `id` is treated as the entity id. */
  readonly changes: readonly ObservedChange[];
  readonly interactions?: T8Input["interactions"];
  /**
   * Entity ids the region reports PRESENT this cycle — able to return if they
   * are going to. T7 registers an absence only against these.
   *
   * Silence presupposes the chance to speak: an entity the region itself says is
   * not there is not silent, it is simply not there. Omitting it keeps the
   * original behaviour exactly.
   */
  readonly present?: ReadonlySet<string>;
  /**
   * What the substrate did of itself since the last cycle (v0.4.0 §6.5): the
   * host was acted upon and reacted, as a body does, the mind commanding
   * nothing. `faculty` names the reaction the host declared. Each is recorded,
   * and a change it brought about is tagged HOST_REACTED at T2.
   */
  readonly reactions?: readonly { readonly faculty: string; readonly action: unknown }[];
  /**
   * What the body did by the effectors the host declared, since the last cycle
   * (v0.4.1 §4; loop/acts.ts): each act as it was done, in the form a command has,
   * `{ by, do }`. The host MUST report every one, and answer every command: where nothing
   * was done, by `{ by, do: null }`. A command it leaves unanswered is a silence, and
   * what was done of it is not known. Each is a datum that runs every layer,
   * and T2 tells whose act it was; what T2 tells to be its own is what the mind learns
   * from as done (§6.6).
   */
  readonly acts?: readonly unknown[];
}

/** The flow mode a cycle ran in (protocol §6, §13.3). */
export type FlowMode = "single-threaded" | "multi-stream";

export interface CycleResult {
  readonly cycle: number;
  /** The flow mode this cycle ran in (also recorded as the `flow` open tag). */
  readonly flow: FlowMode;
  readonly appraisal: Appraisal;
  /**
   * The action emitted — the next cycle's emission (feedback, INV-1). Null when
   * the mind was stopped: nothing commanded one (v0.4.0 §6.5).
   */
  readonly response: Emission | null;
  /** True when the response did not reach the region: the effector was stopped. */
  readonly withheld: boolean;
  /**
   * What the agent addressed to its own keeper this cycle (v0.4.0 §9): to open
   * its store to a reader, to name a delegate or take one back, to hold a
   * recovery. Each was recorded as the emission it is; the daemon carries it out.
   */
  readonly own: readonly ({ readonly kind: string } & Record<string, unknown>)[];
  /** Collisions recorded as scars in [event] this cycle. */
  readonly scars: number;
  readonly absences: number;
  /** Distinct sources whose return resisted this cycle (for diversity monitoring): not those only met for the first time. */
  readonly collisionSources: readonly string[];
  /**
   * The actions T5 pushed to the region as tests this cycle (§6.4), in order.
   * dil-core has no effectors to carry them out; a host that has them does: the
   * daemon hands them to it (`HostSource.deliver`).
   */
  readonly tests: readonly unknown[];
  /** What a model on trial beside the one in place answered this cycle, and what it read (v0.4.1 §9); the daemon records it. */
  readonly tried?: { readonly answers: readonly TrialAnswer[]; readonly read: readonly string[]; readonly records: readonly number[] };
}

export interface Cycle {
  run(host: HostCycleInput): CycleResult;
  cycleCount(): number;
  /** The driver's accrued state, for the §9 commit snapshot. */
  snapshot(): DriverState;
  /** The expectations that stand, waiting for their return (v0.4.0 §6.4). */
  standing(): readonly StandingExpectation[];
  /**
   * Whether an expectation that waits in time would have waited its whole wait
   * were a cycle to run at `at`: silence turns no cycle of itself, so the host
   * asks, and runs one for the absence to be met.
   */
  due(at: number): boolean;
}

/** Identifier of the agent's editable state, for the INV-8 appraisal check. */
const EDITED_STATE_ID = "agent-state";

/** What a layer pass hands to the cycle tail (appraisal, scars, feedback). */
interface LayerPass {
  readonly datum: TaggedDatum;
  readonly t5: T5Output;
  readonly t7: T7Output;
  /** T2 first drew the self/environment distinction this pass (§7 crystallization). */
  readonly crystallized: boolean;
  /** What T2 made of each change (INV-6). */
  readonly tagged: T2Output["tagged"];
  /** Lateral emissions raised by any layer during this pass (§6.4), each bound to its issuer. */
  readonly emissions: readonly LayerEmission[];
  /** Field contributions declared by any layer during this pass (INV-7), each bound to its issuer. */
  readonly contributions: readonly LayerContribution[];
  /** T3's units, one per signal in the signals' order: how a T5 observation finds its datum. */
  readonly units: readonly InfoUnit[];
}

export function createCycle(deps: CycleDeps): Cycle {
  const { layers, glob, data, events } = deps;
  const channel = createMeaningChannel();
  const now = deps.now ?? ((): number => Date.now());
  let cycle = deps.resume?.cycle ?? 0;
  let lastEmission: Emission | null = deps.resume !== undefined ? deps.resume.lastEmission : deps.initialEmission;
  /** This cycle: the mind is stopped; and no return is owed (see `run`). */
  let mindStopped = false;
  let noReturnOwed = false;
  /** This cycle: the senses are stopped, and the body reported nothing: what it did is not known. */
  let unheard = false;
  /** While no return is owed: the channels that still owe theirs (none while the mind is stopped). */
  let ofItself: ReadonlySet<string> | undefined;
  /** Store query-returns awaiting ingestion at the next cycle's T1 (§6.4). */
  let pending: Signal[] = [...(deps.resume?.pendingReturns ?? [])];
  /** What layers emitted laterally last cycle — readable by T2 now (§6.4 rule 3). */
  let lastLateral: readonly unknown[] = deps.resume?.lastLateral ?? [];
  /** What the rule wrote last cycle, arriving at T1 this cycle (v0.3.3). */
  let pendingWrites: PendingWrite[] = [...(deps.resume?.pendingWrites ?? [])];
  /** Every datum ever recalled; each returns only on a cycle it was asked for. */
  const recalled = new Set<string>(deps.resume?.recalled ?? []);
  /** Recalled data not arriving this cycle — no absence is owed by them (T7). */
  let unasked: ReadonlySet<string> = new Set();
  /**
   * The expectations that stand, waiting for their return (v0.4.0 §6.4): cast
   * by the mind, or the least one an action carries. One for an entity, and one
   * for a way, at a time.
   */
  let standing: StandingExpectation[] = [...(deps.resume?.standing ?? [])];
  /** What the last cycle found silent, for the mind to hear in this one; and what this one hands it. */
  let silences: Silence[] = [...(deps.resume?.silences ?? [])];
  let silencesNow: readonly Silence[] = [];
  /** The held data the last expectation of each entity was: what fails when T7 finds that entity silent. */
  const demandedBy = new Map<string, readonly string[]>(deps.resume?.demandedBy ?? []);
  /** When the last cycle of this run began: the time between two cycles is time the loop ran. A stop is not. */
  let lastRunAt: number | null = null;
  /** This cycle: what T5 compares a return with, and what T7 finds its wait has passed for. */
  let standingNow: readonly StandingExpectation[] = [];
  let dueNow: readonly (StandingExpectation & { readonly returned: boolean })[] = [];
  /** This cycle: the place in the log of each emission, by its action. */
  let emittedAt = new Map<unknown, number>();
  /**
   * Whose silence an absence is: the one the cast named as owing the return; the
   * keeper, for an action addressed to it that it did not answer; else the region.
   */
  const absenceSource = (a: { readonly entity_id: string; readonly source?: string }): string =>
    a.source ?? (a.entity_id === "way:keeper" ? "keeper" : "region");
  /** The entities a cast stands for this cycle. */
  const awaitedNow = (): ReadonlySet<string> => new Set(standingNow.flatMap((s) => ("entity" in s.of ? [s.of.entity] : [])));
  const waited = (s: StandingExpectation): boolean =>
    s.wait.ms !== undefined ? s.ranMs >= s.wait.ms : s.ranCycles >= (s.wait.cycles ?? EXPECTATION_WAIT_CYCLES);
  /**
   * Wall-clock (host server clock, epoch-ms) at which the cycle currently running
   * began: the cycle datum's timestamp and the seal's `t`. Every record takes the
   * clock at the moment it is appended instead (§9: "records each transition as
   * it occurs") — a cycle whose thinking takes minutes shows where they went.
   */
  let cycleT = 0;

  /** The id the cycle datum takes in `[data]`; also its key in the `[event]` path. */
  const datumId = (): string => `cycle-${cycle}`;
  /**
   * Data recalled from the store that run this cycle. They pass the layers with
   * the cycle datum, so each exit is theirs too: "every layer a datum exits
   * MUST be recorded" (§9), and there are no pass-through layers.
   */
  let runningRecalled: readonly string[] = [];
  /** The region's returns admitted this cycle; they pass the layers with the cycle datum too. */
  let runningAdmitted: readonly string[] = [];
  /** Data the rule wrote last cycle, running now: their exits are theirs too. */
  let runningWritten: readonly string[] = [];
  /**
   * The datum each observation unit came from, for as long as anything holds the
   * unit — T5 keeps a window of them per entity — so that what a written datum
   * was built from can be recorded by id (v0.3.4 §9).
   */
  const unitDatum = new WeakMap<InfoUnit, string>();
  const idOf = (unit: InfoUnit): string | undefined => unitDatum.get(unit);
  /** The units kept from one cycle to the next, by who keeps them. */
  const unitsKept = function* (): Iterable<readonly [string, readonly InfoUnit[]]> {
    for (const [key, spec] of Object.entries(layers)) {
      if (holdsUnits(spec)) for (const [name, units] of spec.heldUnits()) yield [`${key}:${name}`, units];
    }
    yield ["standing", standing.flatMap((s) => (typeof s.predicted === "string" ? [] : [s.predicted]))];
    yield ["silences", silences.flatMap((s) => (s.predicted === undefined ? [] : [s.predicted]))];
  };
  if (deps.resume?.unitData !== undefined) {
    // The layers were restored before the driver: what they keep are the units
    // of the snapshot, and each takes up the datum it came from again.
    const kept = new Map(deps.resume.unitData);
    for (const [name, units] of unitsKept()) {
      const ids = kept.get(name);
      if (ids?.length !== units.length) continue;
      units.forEach((u, i) => {
        const id = ids[i];
        if (typeof id === "string") unitDatum.set(u, id);
      });
    }
  }
  /**
   * The cycle's view of `[data]` for T5, and what it read, by purpose (v0.3.7
   * §9, "Reading memory"). Open for the pass only.
   */
  let view: StoreView | undefined;
  let reads: Reads | null = null;
  /**
   * The cycle's view of `[event]` for T5, and what it read, by purpose (v0.3.9
   * §9, "Reading the record"). An open link: built every cycle, never declared
   * or switched off; open for the pass only.
   */
  let record: RecordView | undefined;
  let recordReads: Map<string, number[]> | null = null;
  /** The same two for a model on trial (v0.4.1 §9), its reads kept apart from the mind's. Open for the pass only. */
  let trial: TrialViews | null = null;
  /**
   * The cycle's read-only view of `[event]`, for T5: what the log held before
   * the cycle (`before`, its size when the cycle began). Each read is kept, by
   * purpose, for the cycle's `read-record` lines.
   */
  function recordView(before: number, mine: Map<string, number[]>, isOpen: () => boolean): RecordView {
    const inner = createRecordView(events, before, (purpose, seqs) => {
      const kept = mine.get(purpose) ?? [];
      for (const s of seqs) if (!kept.includes(s)) kept.push(s);
      mine.set(purpose, kept);
    }, undefined, deps.abandoned);
    const open = (): void => {
      if (!isOpen()) throw new Error("the record's view is read within its cycle only");
    };
    return {
      before: inner.before,
      scan: inner.scan,
      recent: (purpose, limit, from) => (open(), inner.recent(purpose, limit, from)),
      about: (datumId, purpose, limit, from) => (open(), inner.about(datumId, purpose, limit, from)),
      scars: (sourceId, purpose, limit, from) => (open(), inner.scars(sourceId, purpose, limit, from)),
      cycles: (purpose, limit, from) => (open(), inner.cycles(purpose, limit, from)),
    };
  }
  /**
   * The cycle's read-only view of `[data]`, for T5. Memory alone: what was
   * admitted this cycle is met in it, not recalled, and is not returned; what is
   * written this cycle is taken after the pass. Each read is kept, by purpose,
   * for the cycle's `read` lines.
   */
  function storeView(admittedNow: ReadonlySet<string>, mine: Reads, isOpen: () => boolean): StoreView {
    const open = (): void => {
      if (!isOpen()) throw new Error("the store's view is read within its cycle only");
    };
    const readFor = (purpose: string): { readonly ids: Set<string>; readonly sought: Map<string, Sought> } => {
      const of = mine.get(purpose) ?? { ids: new Set(), sought: new Map() };
      mine.set(purpose, of);
      return of;
    };
    return {
      read(id: string, purpose: string): TaggedDatum | undefined {
        open();
        if (admittedNow.has(id)) return undefined;
        const held = data.get(id);
        if (held !== undefined) readFor(purpose).ids.add(id);
        return held;
      },
      find(cue, purpose, limit = Infinity, cycles) {
        open();
        const { ids, sought } = readFor(purpose);
        const what: Sought = { tags: { ...cue }, ...(cycles !== undefined ? { cycles: { ...cycles } } : {}) };
        sought.set(JSON.stringify(what), what);
        const found: Found[] = [];
        if (limit <= 0) return found;
        for (const f of carrying(data, deps.index, cue, cycles)) {
          if (admittedNow.has(f.id)) continue;
          found.push(f);
          ids.add(f.id);
          if (found.length >= limit) break;
        }
        return found;
      },
      idOf: (unit: InfoUnit) => unitDatum.get(unit),
    };
  }
  /** Whether the store held anything of an entity before this cycle (`NEVER_MET_LAW`): what entered in it is met in it. */
  let admittedNow: ReadonlySet<string> = new Set();
  function holds(entity: string): boolean {
    return holdsOf(data, deps.index, entity, admittedNow);
  }
  const admit = deps.admit ?? admitReturn;
  /** Log one `layer-exit` line per datum as it leaves a layer (§9: path in [event]). */
  function logExit(layer: LayerIndex): void {
    const at = now();
    events.append(recordLayerExit(datumId(), cycle, layer, at));
    for (const id of [...runningRecalled, ...runningAdmitted, ...runningWritten]) {
      events.append(recordLayerExit(id, cycle, layer, at));
    }
  }
  /**
   * Emission — link 5 as a lateral capability (§6.4). The one sink through which
   * every emission is recorded: it writes exactly one activity record naming the
   * issuing layer (register ↔, never =). There is NO internal arbiter — a conflict
   * among emissions is collided against the region, not adjudicated. Two callers
   * reach it: any layer, via the bound `emit` handed to its `process` (drained
   * from the pass, each carrying its own issuing layer, §6.4); and the driver, for
   * the appraisal-driven terminal response at the close of the meaning-channel
   * (issuing layer T8). Returns the action so a caller can also feed it forward.
   */
  function emit(issuingLayer: LayerIndex, raised: unknown, withheld = false): unknown {
    const action = saidToKeeper(raised);
    // An emission to the agent's own store, or to its own keeper (to open the
    // store, to name a delegate), leaves nothing; any other is for the region,
    // and leaves by the channel the host declared for it.
    const via = isStoreQuery(action) || ownActionOf(action) !== undefined ? undefined : deps.regionChannel;
    if (raised !== null && typeof raised === "object") emittedAt.set(raised, events.size());
    events.append(recordEmission(datumId(), cycle, issuingLayer, action, now(), withheld, via));
    return action;
  }

  /**
   * An action addressed to the agent's own keeper that says what it was built from
   * (v0.4.1 §9) may name it as a write does, by the units the mind was handed: the
   * log and the keeper are told their ids. A unit of no datum stays unnamed (null),
   * and the keeper refuses the action.
   */
  function saidToKeeper(action: unknown): unknown {
    const own = ownActionOf(action);
    if (own === undefined || !Array.isArray(own.builtFrom)) return action;
    const from = own.builtFrom as readonly unknown[];
    if (!from.some((x) => x !== null && typeof x === "object")) return action;
    const named = { ...own, builtFrom: from.map((x) => (x !== null && typeof x === "object" ? (unitDatum.get(x as InfoUnit) ?? null) : x)) };
    return own === action ? named : { ...(action as object), action: named };
  }

  /** The place among the cycle's signals of each return admitted, and its datum. */
  let arrivedAt: ReadonlyMap<number, string> = new Map();
  /**
   * Which datum each observation is, as soon as T3 has made the units: signal i is
   * T3's unit i. So the mind can tell, of a return it has been shown, whether the
   * host kept it (`StoreView.idOf`); nothing may be built from one it did not.
   */
  function nameUnits(units: readonly InfoUnit[]): void {
    for (const [i, id] of arrivedAt) {
      const unit = units[i];
      if (unit !== undefined) unitDatum.set(unit, id);
    }
  }

  /** Cycle-0: direct hand-off — one thread of flow, the driver dispatches. */
  function passSingleThreaded(
    host: HostCycleInput,
    field: ModField,
    datum0: TaggedDatum,
  ): LayerPass {
    let datum = datum0;
    const t1 = runLayer(layers.t1, host.signals, field, datum);
    datum = t1.datum;
    logExit(1);
    const t2 = runLayer(
      layers.t2,
      { env: t1.output, emitted: lastEmission, changes: host.changes, lateral: lastLateral, ...(host.reactions ? { reactions: host.reactions.map((r) => r.action) } : {}) },
      field,
      datum,
    );
    datum = t2.datum;
    logExit(2);
    const envPushed = new Set(
      t2.output.tagged.filter((t) => t.agency === "ENV_PUSHED").map((t) => t.change.id),
    );
    const t3 = runLayer(layers.t3, { signals: host.signals }, field, datum);
    datum = t3.datum;
    nameUnits(t3.output.units);
    logExit(3);
    const t4 = runLayer(layers.t4, { units: t3.output.units }, field, datum);
    datum = t4.datum;
    logExit(4);
    const t5 = runLayer(layers.t5, { bound: t4.output.bound, idOf, ...(unheard ? {} : { acts: actsReported(t2.output) }), holds, ...(trial !== null ? { trial } : {}), ...(view ? { view } : {}), ...(record ? { record } : {}), ...(mindStopped ? { mindStopped } : {}), standing: standingNow, silences: silencesNow, ...(host.present !== undefined ? { present: host.present } : {}), ...(deps.effectors !== undefined ? { effectors: deps.effectors } : {}) }, field, datum);
    datum = t5.datum;
    logExit(5);
    const t6 = runLayer(layers.t6, { results: ofOthers(t5.output.results), envPushed }, field, datum);
    datum = t6.datum;
    logExit(6);
    const t7 = runLayer(
      layers.t7,
      {
        expectations: demandedOf(t5.output.results),
        ...(t5.output.missing !== undefined ? { missing: t5.output.missing } : {}),
        observed: new Set(t5.output.results.map((r) => r.entity_id)),
        unasked,
        ...(noReturnOwed ? { noReturnOwed } : {}),
        ...(noReturnOwed && ofItself !== undefined ? { ofItself } : {}),
        due: dueNow,
        awaited: awaitedNow(),
        ...(t5.output.met !== undefined ? { met: t5.output.met } : {}),
      },
      field,
      datum,
    );
    datum = t7.datum;
    logExit(7);
    const t8 = runLayer(
      layers.t8,
      { others: t6.output.others, interactions: host.interactions },
      field,
      datum,
    );
    datum = t8.datum;
    logExit(8);
    const emissions = [t1, t2, t3, t4, t5, t6, t7, t8].flatMap((r) => r.emissions);
    const contributions = [t1, t2, t3, t4, t5, t6, t7, t8].flatMap((r) => r.contributions);
    return {
      datum,
      t5: t5.output,
      t7: t7.output,
      crystallized: t2.output.crystallized,
      tagged: t2.output.tagged,
      emissions,
      contributions,
      units: t3.output.units,
    };
  }

  /**
   * Cycle-1+: multi-stream — each layer publishes; each consumer gathers its
   * declared dependency set from the channel (consumption, not dispatch).
   */
  function passMultiStream(
    host: HostCycleInput,
    field: ModField,
    datum0: TaggedDatum,
  ): LayerPass {
    let datum = datum0;
    channel.clear();
    const t1 = runLayer(layers.t1, host.signals, field, datum);
    datum = t1.datum;
    logExit(1);
    channel.publish(1, t1.output);
    const t2 = runLayer(layers.t2, { ...gatherT2(channel, host, lastEmission, lastLateral), ...(host.reactions ? { reactions: host.reactions.map((r) => r.action) } : {}) }, field, datum);
    datum = t2.datum;
    logExit(2);
    channel.publish(2, t2.output);
    const t3 = runLayer(layers.t3, gatherT3(host), field, datum);
    datum = t3.datum;
    nameUnits(t3.output.units);
    logExit(3);
    channel.publish(3, t3.output);
    const t4 = runLayer(layers.t4, gatherT4(channel), field, datum);
    datum = t4.datum;
    logExit(4);
    channel.publish(4, t4.output);
    const t5 = runLayer(layers.t5, { ...gatherT5(channel, mindStopped, unheard), idOf, holds, ...(trial !== null ? { trial } : {}), ...(view ? { view } : {}), ...(record ? { record } : {}), standing: standingNow, silences: silencesNow, ...(host.present !== undefined ? { present: host.present } : {}), ...(deps.effectors !== undefined ? { effectors: deps.effectors } : {}) }, field, datum);
    datum = t5.datum;
    logExit(5);
    channel.publish(5, t5.output);
    // Fan-out: T6 and T7 both read T5's one published output; T6 also reads T2.
    const t6 = runLayer(layers.t6, gatherT6(channel), field, datum);
    datum = t6.datum;
    logExit(6);
    channel.publish(6, t6.output);
    const t7 = runLayer(layers.t7, { ...gatherT7(channel, host, unasked, noReturnOwed, ofItself), due: dueNow, awaited: awaitedNow(), ...(t5.output.met !== undefined ? { met: t5.output.met } : {}) }, field, datum);
    datum = t7.datum;
    logExit(7);
    channel.publish(7, t7.output);
    const t8 = runLayer(layers.t8, gatherT8(channel, host), field, datum);
    datum = t8.datum;
    logExit(8);
    channel.publish(8, t8.output);
    const emissions = [t1, t2, t3, t4, t5, t6, t7, t8].flatMap((r) => r.emissions);
    const contributions = [t1, t2, t3, t4, t5, t6, t7, t8].flatMap((r) => r.contributions);
    return {
      datum,
      t5: t5.output,
      t7: t7.output,
      crystallized: t2.output.crystallized,
      tagged: t2.output.tagged,
      emissions,
      contributions,
      units: t3.output.units,
    };
  }

  return {
    cycleCount: () => cycle,
    standing: () => standing.slice(),
    due: (at) => {
      // With the mind stopped nothing waits; with the senses stopped, only what looks to the keeper does.
      const parts = deps.parts?.() ?? { sensing: true, mind: true, effector: true };
      if (!parts.mind) return false;
      const more = lastRunAt === null ? 0 : Math.max(0, at - lastRunAt);
      return standing.some((s) => s.wait.ms !== undefined && (s.keeper || parts.sensing !== false) && s.ranMs + more >= s.wait.ms);
    },
    snapshot: () => ({
      cycle,
      unitData: [...unitsKept()]
        .map(([name, units]) => [name, units.map((u) => unitDatum.get(u) ?? null)] as const)
        .filter(([, ids]) => ids.some((id) => id !== null)),
      standing: standing.slice(),
      ...(silences.length > 0 ? { silences: silences.slice() } : {}),
      ...(demandedBy.size > 0 ? { demandedBy: [...demandedBy] } : {}),
      lastEmission,
      pendingReturns: [...pending],
      recalled: [...recalled],
      lastLateral: [...lastLateral],
      pendingWrites: [...pendingWrites],
    }),
    run(given): CycleResult {
      const unsound = actsDefect(given.acts);
      if (unsound !== null) throw new TaggingGateError(unsound);
      // What the body did comes in as what the region returned does: a signal that
      // enters as a datum, and a change for T2 to tell whose it is.
      const acts = (given.acts ?? []).map((act, k) => ({ act, datum: `act-${cycle}-${k}` }));
      const regionInput: HostCycleInput = acts.length === 0 ? given : {
        ...given,
        signals: [...given.signals, ...acts.map(({ act }) => reportSignal(act, now()))],
        changes: [...given.changes, ...acts.map(({ act, datum }) => ({ id: reportOf(act).entity, value: act, datum }))],
      };
      // A signal whose taking in is not soundly said is refused before the cycle
      // begins, as the gate refuses a datum with no tags: nothing half-recorded.
      for (const s of regionInput.signals) {
        const defect = takenDefect(s);
        if (defect !== null) throw new TaggingGateError(defect);
      }
      // Which parts run (v0.4.0 §6.5). With the mind stopped nothing expects and
      // nothing commands; with the effector stopped what is emitted does not
      // reach the region. And where the emission before this cycle did not
      // reach it — or nothing expects now — no return is owed: "a return that
      // could not come is not an absence".
      const parts = deps.parts?.() ?? { sensing: true, mind: true, effector: true };
      const sensingStopped = parts.sensing === false;
      mindStopped = !parts.mind;
      const effectorStopped = !parts.effector;
      unheard = sensingStopped && acts.length === 0;
      noReturnOwed = mindStopped || (lastEmission === null && cycle > 0);
      // With the mind stopped nothing expects at all. With only the hand held, a
      // channel that returns of itself still owes its return.
      ofItself = mindStopped ? undefined : deps.selfSending;
      // ── The expectations that stand have waited one cycle more (§6.4) ──
      // Counted only while the loop runs and its senses are open: the time
      // between two cycles of one run, never a stop; and with the senses
      // stopped, not for what looks to them. With the mind stopped nothing
      // expects, and nothing waits.
      {
        const at = now();
        const ran = lastRunAt === null ? 0 : Math.max(0, at - lastRunAt);
        lastRunAt = at;
        const outside = given.signals.some((s) => s.source_id !== OWN_CHANNEL);
        const fromKeeper = regionInput.signals.some((s) => s.source_id === OWN_CHANNEL);
        emittedAt = new Map();
        if (mindStopped) {
          standingNow = [];
          dueNow = [];
        } else {
          standing = standing.map((s) => (sensingStopped && !s.keeper ? s : { ...s, ranCycles: s.ranCycles + 1, ranMs: s.ranMs + ran }));
          const came = (s: StandingExpectation): boolean => ("way" in s.of ? (s.of.way === "keeper" ? fromKeeper : outside) : false);
          // That something returns, and something did: met, silently.
          standing = standing.filter((s) => !("way" in s.of && came(s) && s.predicted === "any"));
          standingNow = standing.filter((s) => "entity" in s.of);
          dueNow = standing.filter(waited).filter((s) => !(sensingStopped && !s.keeper)).map((s) => ({ ...s, returned: came(s) }));
        }
      }
      // What the last cycle found silent is told to the mind now; with the mind
      // stopped it waits until the mind runs again.
      silencesNow = mindStopped ? [] : silences;
      if (!mindStopped) silences = [];
      const field = glob.current();
      // What the log held when the cycle began: the record T5 may read (v0.3.9).
      const before = events.size();

      // ── Query-returns join what the region returned (§6, link 1) ──
      // "Input channels: query returns, messages from an Other, event streams,
      // the result of a prior action." What T3 asked the store for last cycle
      // arrives now, at T1, and runs every layer like anything else that
      // arrives. A return is present on the cycle it arrives, and only then: a
      // memory that was not recalled is not silent, it was not asked.
      const returned = pending;
      pending = [];
      // What the rule wrote last cycle arrives now too, and runs every layer;
      // its change is the agent's own write, which T2 matches to the write it
      // made (v0.3.3 §9: SELF_WRITTEN at the next cycle).
      const writtenBack = pendingWrites.filter((w) => data.has(w.action.datum));
      pendingWrites = [];
      const arriving = new Set([
        ...returned.map((s) => (s.raw_payload as StoreReturn).entity),
        ...writtenBack.map((w) => w.action.datum),
      ]);
      // Like a recalled datum, a written one returns only when it is written:
      // not arriving later is no absence.
      for (const id of arriving) recalled.add(id);
      unasked = new Set([...recalled].filter((id) => !arriving.has(id)));
      // Each return is also a change the agent's own query produced: its value
      // is the query that asked, so T2 matches it to that emission and tags it
      // SELF_WRITTEN — §6.4's closure, "emit → region returns → T1 ingests → T2
      // matches". The datum's CONTENT is still not the agent's own; agency and
      // provenance are two different questions.
      const host: HostCycleInput =
        returned.length === 0 && writtenBack.length === 0
          ? regionInput
          : {
              ...regionInput,
              signals: [...regionInput.signals, ...returned, ...writtenBack.map((w) => w.signal)],
              changes: [
                ...regionInput.changes,
                ...returned.map((s) => {
                  const r = s.raw_payload as StoreReturn;
                  return { id: r.entity, value: storeQuery(r.cue) };
                }),
                ...writtenBack.map((w) => ({ id: w.action.datum, value: w.action })),
              ],
            };
      const flow: FlowMode = cycle === 0 ? "single-threaded" : "multi-stream";
      cycleT = now(); // the host server clock as this cycle begins (epoch-ms)

      // The cycle datum, threaded T1→T8 so it accrues a floor-tag at each
      // layer; the flow mode rides along as an open tag (trace-visible, §13.3).
      // It is the loop's own, in use the moment it exists, so it passes the
      // tagging-gate at `running` (v0.3.3 §9); its entry is the cycle seal that
      // embeds it with its tags.
      const admitted: TaggedDatum = admitArrival(
        {
          payload: { signals: host.signals.length, cycle },
          admittingLayer: 1,
          open: { domain: "cycle", phase: "loop", source: "driver", flow },
        },
        cycleT, // timestamp = wall-clock; the cycle number is the separate cycle-mark
        cycle,
      );

      // prior → running, for each recalled datum that had not run before (§9):
      // "Host data, once admitted and once it has run, bears a cycle-mark." It
      // runs now, so it takes this cycle's mark, and the move is recorded as it
      // occurs. `prior` is a one-way entry: a datum already in circulation is
      // returned as it is, and no edge is recorded for being read.
      for (const s of returned) {
        const id = (s.raw_payload as StoreReturn).entity;
        const held = data.get(id);
        if (held !== undefined && held.fixed.provenance === "prior") {
          data.put(id, toRunning(held, cycle));
          events.append(recordProvenance(id, cycle, "prior", "running", now()));
        }
      }
      runningRecalled = returned
        .map((s) => (s.raw_payload as StoreReturn).entity)
        .filter((id) => data.has(id));

      // ── What the substrate did of itself (§6.5) ──
      // No emission, and no expectation born with it: the mind commanded
      // nothing. It is the agent's own all the same, and recorded as it is
      // reported: the faculty the host declared, and the channel declared for it.
      for (const r of regionInput.reactions ?? []) {
        const known = deps.reactions?.get(r.faculty);
        events.append(recordReaction(datumId(), cycle, r.faculty, r.action, now(), known !== undefined, known?.via));
      }

      // nascent → running, for each datum the rule wrote anew last cycle: it
      // runs now, keeping the mark of the cycle that wrote it (v0.3.3 §9). A
      // revised datum arrives too, its provenance untouched.
      for (const w of writtenBack) {
        const id = w.action.datum;
        const held = data.get(id)!;
        if (held.fixed.provenance === "nascent") {
          data.put(id, toRunning(held, cycle));
          events.append(recordProvenance(id, cycle, "nascent", "running", now()));
        }
      }
      runningWritten = [...new Set(writtenBack.map((w) => w.action.datum))];

      // Each return from the region enters through the tagging-gate at
      // `running` (see `AdmitPolicy`, v0.3.3 §9): in use the moment it arrives,
      // it takes this cycle's mark, and its entry is its tag set in this
      // cycle's record. The region's signals come first in `host.signals`, so
      // signal i is T3's unit i.
      const admittedAt = new Map<number, string>();
      /** Everything that entered this cycle, what does not run the layers with it: none of it is memory yet. */
      const enteredNow = new Set<string>();
      admittedNow = enteredNow;
      const enter = (id: string, declared: HostDatum): void => {
        const arrived = admitArrival(declared, now(), cycle);
        data.put(id, arrived);
        // Its entry, as it entered, content and all (v0.4.0 §9).
        events.append(recordEntry(id, arrived, now()));
        enteredNow.add(id);
      };
      regionInput.signals.forEach((signal, i) => {
        const report = acts[i - given.signals.length];
        if (report !== undefined) {
          enter(report.datum, admitReport(signal));
          admittedAt.set(i, report.datum);
          return;
        }
        const declared = admit(signal);
        const id = `signal-${cycle}-${i}`;
        if (signal.taken !== undefined) {
          // What the organ recorded and what was made of it, recorded apart (v0.4.1
          // §4). Of these no policy keeps one out: each MUST be recorded.
          for (const part of takenApart(signal, declared ?? admitReturn(signal), id, `${cycle}-${i}`)) {
            enter(part.id, part.datum);
            const said = part.said;
            if (said.kind === "recording") {
              events.append(recordRecording(part.id, cycle, said.organ, said.takenAt, said.digest, now()));
            } else {
              events.append(recordConversion(part.id, cycle, said.from, said.converter, now(), deps.converters?.has(said.converter) === true));
            }
          }
        } else if (declared !== null) {
          enter(id, declared);
        } else {
          return;
        }
        admittedAt.set(i, id);
      });
      runningAdmitted = [...admittedAt.values()];
      arrivedAt = admittedAt;
      const mineRead: Reads = new Map();
      const mineRecords = new Map<string, number[]>();
      reads = mineRead;
      recordReads = mineRecords;
      view = storeView(admittedNow, mineRead, () => reads === mineRead);
      record = recordView(before, mineRecords, () => recordReads === mineRecords);
      const triedRead: Reads = new Map();
      const triedRecords = new Map<string, number[]>();
      const views: TrialViews = {
        view: storeView(admittedNow, triedRead, () => trial === views),
        record: recordView(before, triedRecords, () => trial === views),
      };
      trial = views;

      const pass =
        flow === "single-threaded"
          ? passSingleThreaded(host, field, admitted)
          : passMultiStream(host, field, admitted);
      let datum = pass.datum;

      // Each recalled datum left T8 with the cycle datum: its floor-tag names the
      // layer it just exited (§9 fixed layer). Its tag set — never its content —
      // goes into this cycle's activity record, so the trace shows what class of
      // data entered and that it came through the gate (§9 open layer, §13.6).
      const recalledTags: RecalledTags[] = [];
      for (const id of runningRecalled) {
        const ran = stampLayer(data.get(id)!, 8);
        data.put(id, ran);
        recalledTags.push({ datumId: id, fixed: ran.fixed, open: ran.open });
      }
      runningRecalled = [];

      // The same for each return admitted this cycle: it left T8 with the cycle
      // datum, and its tag set — never its content — goes into the record.
      const admittedTags: RecalledTags[] = [];
      for (const id of runningAdmitted) {
        const ran = stampLayer(data.get(id)!, 8);
        data.put(id, ran);
        admittedTags.push({ datumId: id, fixed: ran.fixed, open: ran.open });
      }
      runningAdmitted = [];
      // And each datum the rule wrote, running now.
      for (const id of runningWritten) data.put(id, stampLayer(data.get(id)!, 8));
      runningWritten = [];
      // Which admitted datum each observation came from, by the unit itself:
      // T4 and T5 carry T3's units through unchanged.
      const datumOf = new Map<InfoUnit, string>();
      for (const [i, id] of admittedAt) {
        const unit = pass.units[i];
        if (unit !== undefined) datumOf.set(unit, id);
      }
      // What came back from the store, recalled or written, is a datum too. What a
      // query brought back is a datum held, recalled: an expectation that fails on
      // it fails on that datum, which holds the scar (as a recalled scar is the
      // datum its record names). A write coming back is the agent's own act.
      const recalledOf = new Map<InfoUnit, string>();
      for (let i = regionInput.signals.length; i < host.signals.length; i++) {
        const unit = pass.units[i];
        const entity = (host.signals[i]!.raw_payload as { entity?: unknown }).entity;
        if (unit !== undefined && typeof entity === "string") {
          unitDatum.set(unit, entity);
          if (i < regionInput.signals.length + returned.length) recalledOf.set(unit, entity);
        }
      }

      // ── §7 crystallization: T2 drew the self/environment distinction ──
      // The one-time act where the from-within standpoint begins (T2 of cycle-0).
      // Recorded as a lean trace line — the ACT of distinguishing self from
      // environment, never a persistent/continuing self (the §7 forbidden claim).
      // A resumed line has already crystallized; T2 does not re-signal.
      if (pass.crystallized) {
        events.append(recordCrystallization(datumId(), cycle, now()));
      }

      // ── Lateral emissions raised during the pass (§6.4) ──
      // Any layer MAY have pushed a committed action to the region during its
      // work (a T2 probe, T3 query, T5 test, T6 independence-test); each is recorded as
      // one activity record naming its issuing layer (§9), register ↔. Under the
      // minimal scripted host no layer emits (no live region to push to) — the
      // capability is afforded, not fabricated; the buffer is then empty.
      // A lateral emission to the agent's own store (a query, §6.4) never leaves
      // it; any other is for the region, and with the effector stopped is withheld.
      const heldBack = (action: unknown): boolean =>
        effectorStopped && !isStoreQuery(action) && ownActionOf(action) === undefined;
      for (const e of pass.emissions) emit(e.issuingLayer, e.action, heldBack(e.action));

      // ── What T5 read of `[data]` (v0.3.7 §9, "Reading memory") ──
      // One line for each purpose, naming the data read, in the order first read, and
      // what was looked for by, whether anything carried it or not. The view closes with the pass: a read after it is no read of this cycle.
      const cycleReads = reads;
      reads = null;
      view = undefined;
      trial = null;
      for (const [purpose, { ids, sought }] of cycleReads ?? []) {
        events.append(recordRead(datumId(), cycle, 5, purpose, [...ids], now(), [...sought.values()]));
      }

      // ── What T5 read of `[event]` (v0.3.9 §9, "Reading the record") ──
      // One line for each purpose, naming the records read by their place in the
      // chain, in the order first read. Closed with the pass, as the store's is.
      // A silence it was told of is a record it read (layers/silence.ts).
      const cycleRecordReads: Map<string, number[]> | null = recordReads;
      if (pass.t5.heard !== undefined && pass.t5.heard.length > 0) {
        cycleRecordReads?.set(SILENCE_PURPOSE, [...new Set([...(cycleRecordReads.get(SILENCE_PURPOSE) ?? []), ...pass.t5.heard])]);
      }
      recordReads = null;
      record = undefined;
      for (const [purpose, seqs] of cycleRecordReads ?? []) {
        events.append(recordReadRecord(datumId(), cycle, 5, purpose, seqs, now()));
      }

      // ── What the mind sent its model, and what came back (v0.4.0 §9) ──
      // Exactly as sent and as returned, one line for each: so that what a model made of what it
      // was told can be read beside what it was told.
      for (const x of pass.t5.exchanges ?? []) {
        events.append(recordExchange(datumId(), cycle, 5, x, now()));
      }

      // ── The store answers the queries raised this cycle (§6.4, §9 open layer) ──
      // Answered now, ingested at T1 next cycle. Answering changes nothing in
      // `[data]`; the datum moves only when it runs. Memory is what the store
      // held before the cycle that asks: what arrived this cycle is already
      // running in it, and answering with it would recall what is being seen.
      for (const e of pass.emissions) {
        if (!isStoreQuery(e.action)) continue;
        for (const s of answerQuery(data, e.action.cue, now(), deps.index)) {
          const id = (s.raw_payload as StoreReturn).entity;
          if (admittedNow.has(id)) continue;
          if (!pending.some((p) => (p.raw_payload as StoreReturn).entity === id)) pending.push(s);
        }
      }

      // ── What the rule wrote (v0.3.3 §9) ──
      // A datum written anew enters through the tagging-gate at `nascent`,
      // bearing this cycle's mark. A revision rewrites a datum already held: its
      // content changes, its provenance does not, and a bare `revision` line is
      // recorded. Either way the datum's tags go into this cycle's record, and it
      // arrives at T1 next cycle, where T2 reads the write as the agent's own.
      // Taken after the store has answered: what is written now is not memory yet.
      const writtenTags: WrittenTags[] = [];
      const writeActions: WriteAction[] = [];
      let anew = 0;
      for (const w of pass.t5.writes ?? []) {
        // What it was built from, by id: every unit must be one that came from a
        // datum, every id a datum the store holds.
        if (!Array.isArray(w.builtFrom)) {
          throw new Error("write: a datum written must say what it was built from (builtFrom; [] for nothing held)");
        }
        const builtFrom: string[] = [];
        for (const source of w.builtFrom) {
          // A record of the history, read: `event:<seq>`, one the log held
          // before this cycle (v0.3.9).
          const seqOf = typeof source === "string" ? recordSeq(source) : undefined;
          if (seqOf !== undefined) {
            if (seqOf >= before) {
              throw new Error(`write: builtFrom names "${source as string}", which the log did not hold before this cycle`);
            }
            if (!builtFrom.includes(source as string)) builtFrom.push(source as string);
            continue;
          }
          const sourceId = typeof source === "string" ? source : unitDatum.get(source);
          if (sourceId === undefined || !data.has(sourceId)) {
            throw new Error(
              `write: builtFrom names ${typeof source === "string" ? `"${source}", which is no datum` : "a unit that came from no datum"}`,
            );
          }
          if (!builtFrom.includes(sourceId)) builtFrom.push(sourceId);
        }
        let id: string;
        if (w.datumId !== undefined) {
          const held = data.get(w.datumId);
          if (held === undefined) {
            throw new Error(`write: there is no datum "${w.datumId}" to revise; a datum written anew carries no datumId`);
          }
          if (w.open !== undefined) {
            const bad = invalidOpenTagReason(w.open);
            if (bad !== null) throw new TaggingGateError(bad);
          }
          id = w.datumId;
          const revised = { ...held, payload: w.payload, open: w.open ?? held.open };
          data.put(id, revised);
          // What was revised, part by part, and the digest after (v0.4.0 §9).
          events.append(recordRevision(id, cycle, 5, now(), held, revised));
        } else {
          if (w.open === undefined) {
            throw new TaggingGateError("a datum written anew must carry its open tags");
          }
          id = `written-${cycle}-${anew++}`;
          const anewDatum = admitNascent({ payload: w.payload, admittingLayer: 5, open: w.open }, now(), cycle);
          data.put(id, anewDatum);
          events.append(recordEntry(id, anewDatum, now()));
        }
        const d = data.get(id)!;
        const action: WriteAction = { kind: "write", datum: id };
        const idx = writtenTags.findIndex((t) => t.datumId === id);
        if (idx >= 0) writtenTags.splice(idx, 1);
        writtenTags.push({ datumId: id, fixed: d.fixed, open: d.open, builtFrom });
        if (!writeActions.some((a) => a.datum === id)) writeActions.push(action);
        pendingWrites = pendingWrites.filter((p) => p.action.datum !== id);
        pendingWrites.push({
          signal: { source_id: STORE_CHANNEL, raw_payload: { entity: id, payload: d.payload, fixed: d.fixed, open: d.open }, t: now() },
          action,
        });
      }

      // ── Expectation readings: the observable signature of accumulation (INV-5) ──
      // One lean line per observed entity: its prediction confidence and the
      // recurrence that drove it. A third party reads these back grouped by entity
      // and measures the ramp (§13.4) — an accruing self makes confidence and
      // recurrence climb together; a reloading impostor cannot.
      // ── What each expectation is (v0.3.5 §9, `held_by`) ──
      // The held data an expectation is, by id: named by the rule, or the datum a
      // unit it took from its window came from. A name the rule gave that is no
      // datum is refused, as a `builtFrom` would be; a unit the rule returned
      // that came from no datum (the observation itself, for a fresh entity) is
      // simply nothing held.
      const heldIds = (heldBy: readonly (InfoUnit | string)[], declared: boolean): string[] => {
        const ids: string[] = [];
        for (const h of heldBy) {
          const id = typeof h === "string" ? (data.has(h) ? h : undefined) : unitDatum.get(h);
          if (id === undefined) {
            if (declared) {
              throw new Error(
                `expectation: held_by names ${typeof h === "string" ? `"${h}", which is no datum` : "a unit that came from no datum"}`,
              );
            }
            continue;
          }
          if (!ids.includes(id)) ids.push(id);
        }
        return ids;
      };
      const heldOf = new Map<T5Result, string[]>();
      for (const r of pass.t5.results) {
        const ids = heldIds(r.expectation.held_by, r.expectation.held_by_declared);
        heldOf.set(r, ids);
        // T7 goes on demanding what was expected here: the same data are that
        // demand, but where they said it would not come. What returns only when asked is never demanded.
        if (ids.length > 0 && r.silence !== true && !recalled.has(r.entity_id)) demandedBy.set(r.entity_id, ids);
        else demandedBy.delete(r.entity_id);
      }
      // An expectation built that a datum is, is that datum in use: a scar used
      // again returns to `running` (§9 `scar → running`), once, before it is
      // compared — so a program that keeps failing circulates between the two.
      const putToUse = (id: string): void => {
        const held = data.get(id);
        if (held !== undefined && (held.fixed.provenance === "scar" || held.fixed.provenance === "prior")) {
          data.put(id, toRunning(held, cycle));
          events.append(recordProvenance(id, cycle, held.fixed.provenance, "running", now()));
        }
      };
      // And what an absence fails (T7): a cast whose wait has passed is compared
      // now, as with a return. What T7 demands from memory is no new expectation
      // but the last one, still failing: its data are not taken up again, and
      // bear the scar of the first silence through the rest of it.
      // Where the rule says what it expected of what did not come, that is an
      // expectation of this cycle, and its data are taken up for it.
      const missed = (id: string) => pass.t5.missing?.find((m) => m.of === id);
      const expectedOf = (id: string): string[] => ((m) => (m !== undefined && "heldBy" in m ? heldIds(m.heldBy, true) : []))(missed(id));
      const heldOfAbsence = new Map<AbsenceReading, readonly string[]>();
      for (const a of pass.t7.absences) {
        const ids = a.cast !== undefined ? dueNow.find((d) => d.id === a.cast)?.heldBy : pass.t5.missing !== undefined ? expectedOf(a.entity_id) : demandedBy.get(a.entity_id);
        heldOfAbsence.set(a, (ids ?? []).filter((id) => data.has(id)));
      }
      // And the silences that were no mismatch (§6.4): foreseen, by a cast whose wait has
      // passed or by what the rule said this cycle, or of what nothing was expected. That
      // nothing at all came was foreseen by all that said so of each thing.
      const foreseen = (pass.t7.foreseen ?? []).map(({ entity_id, cast }) => ({
        entity_id, cast, unforeseen: false,
        heldBy: cast === undefined ? expectedOf(entity_id) : (dueNow.find((d) => d.id === cast)?.heldBy ?? []).filter((id) => data.has(id)),
      }));
      const quiet = [
        ...foreseen.map((f) => (f.entity_id.startsWith("way:") ? { ...f, heldBy: [...new Set(foreseen.flatMap((x) => x.heldBy))] } : f)),
        ...(pass.t7.unforeseen ?? []).map((entity_id) => ({ entity_id, cast: undefined, unforeseen: true, heldBy: [] })),
        ...(pass.t7.awaited ?? []).map((entity_id) => ({ entity_id, cast: undefined, unforeseen: false, awaited: true, heldBy: expectedOf(entity_id) })),
      ];
      const compared = [...heldOf.values(), ...quiet.map((m) => m.heldBy), ...pass.t7.absences.filter((a) => a.cast !== undefined || pass.t5.missing !== undefined).map((a) => heldOfAbsence.get(a)!)];
      for (const id of new Set(compared.flat())) putToUse(id);
      for (const r of pass.t5.results) {
        // `source === entity_id`: for a value-mismatch, the entity IS the resistance
        // source (the scar's source_id, cycle.ts collisions) — recorded explicitly.
        events.append(
          recordExpectation(datumId(), cycle, r.entity_id, r.entity_id, r.expectation.confidence, r.expectation.recurrence, r.predErr.delta, now(), heldOf.get(r) ?? [], r.cast, r.unforeseen === true, r.unconcluded),
        );
      }
      // A silence that was foreseen held, as a return does that was, and one of
      // which nothing was expected is like a return of which nothing was: the same
      // lines, and no scar. It happened all the same, and the mind is told of it.
      for (const q of quiet) {
        const m = q.cast === undefined ? missed(q.entity_id) : undefined;
        silences.push({ entity_id: q.entity_id, cycle, scar: events.size(), ...(q.unforeseen ? { unforeseen: true } : "awaited" in q ? { awaited: true } : { foreseen: true }), ...(q.cast !== undefined ? { cast: q.cast } : {}) });
        events.append(recordExpectation(datumId(), cycle, q.entity_id, q.entity_id, m?.confidence ?? 0, m?.recurrence ?? 0, 0, now(), q.heldBy, q.cast, q.unforeseen, m !== undefined && "unforeseen" in m ? m.unconcluded : [], true, "awaited" in q));
      }
      // ── Resistance readings for absences (§8, T7) ──
      // The expectation line covers value-mismatch sources; a region that withholds
      // an expected return resists by absence. Record that per-source too (source
      // `region`, matching the absence scar's source_id), so no resistance source
      // is left un-measurable in the trace (§8.3 absorption covers absences too).
      for (const a of pass.t7.absences) {
        events.append(
          recordResistanceReading(datumId(), cycle, absenceSource(a), a.entity_id, "absence", a.recurrence, a.delta, "-", now(), a.channel, a.cast, heldOfAbsence.get(a)),
        );
      }

      // ── Forward-building (§6.2): build situations, cast outcomes ──
      // The datum takes the running→simulated→projected road WHEN the store
      // affords material — an entity whose expectation has accrued confidence.
      // No material (cold start) → it stays running and, on collision, reflexes
      // straight to scar (§5/§8.7). This is a CONDITION on the road, not a
      // scheduled step; which road the datum takes depends on the situation.
      // Attention over situations (INV-7): the field raises the floor a
      // situation's fit must clear before the loop builds from it. The default
      // floor is 0, which is what the loop always did. Nothing here skips an
      // expectation or alters a recorded confidence — see FIT_FLOOR for why
      // both of those are unsafe.
      // Leaning to consolidate (exploration below NEUTRAL) raises the floor
      // toward full confidence, never to it — a floor no confidence can clear
      // would end building from the store, not bias it — and exploring builds
      // more situations; at NEUTRAL both are the declared ones.
      const exploration = axis(field, EXPLORATION);
      const floorBase = field.params[FIT_FLOOR_PARAM] ?? FIT_FLOOR;
      const fitFloor = floorBase + (1 - floorBase) * Math.max(0, NEUTRAL - exploration);
      const situationsNow = shiftedCount(H_COUNT, rising(exploration));
      const material = pass.t5.results.filter((r) => r.expectation.confidence > fitFloor && r.unforeseen !== true);
      let forwardBuilt = false;
      let projectedUnits: readonly InfoUnit[] = [];
      /** The entities whose outcome the cycle datum cast: what it carries into collision. */
      let cast: ReadonlySet<string> = new Set();
      if (material.length > 0) {
        // running → simulated: the loop takes the datum up into building situations
        datum = toSimulated(datum);
        events.append(recordProvenance(datumId(), cycle, "running", "simulated", now()));
        // Build up to H_COUNT situations (a ceiling, not a quota). Fit = the store's
        // support for the situation (accrued confidence); the closer-fitting
        // outcomes carry, blended by fit (INV-7), never a hard scored winner.
        const situations = [...material]
          .sort((a, b) => b.expectation.confidence - a.expectation.confidence)
          .slice(0, situationsNow);
        // simulated → projected: each situation yields the outcome cast from it
        datum = toProjected(datum);
        events.append(recordProvenance(datumId(), cycle, "simulated", "projected", now()));
        projectedUnits = situations.map((r) => r.expectation.predicted);
        cast = new Set(situations.map((r) => r.entity_id));
        forwardBuilt = true;
      }

      // ── Appraisal step (INV-8), under the cycle's field context (§8.5) ──
      const predErrs: PredErr[] = [
        // What was not foreseen was not compared: it is no resistance, and none withheld.
        ...pass.t5.results.filter((r) => r.unforeseen !== true).map((r) => r.predErr),
        ...pass.t7.absences,
      ];
      const appraisal = appraise({
        infoRef: `cycle-${cycle}`,
        predErrs,
        field,
        editedState: EDITED_STATE_ID,
        projected: projectedUnits, // not-yet-collided outcomes (§6.4)
      });

      // ── Respond (link 5, §6.4): the cycle's committed action, register ↔ ──
      // The one real emission per cycle under the minimal host; issued at the
      // close of the meaning-channel after appraisal, so its issuing layer is T8.
      // The mind commands (CONTEXT §5a). Stopped, it commands nothing, and the
      // cycle emits nothing (v0.4.0 §6.5).
      const directive: Directive | null = mindStopped
        ? null
        : {
            committed_action: { kind: "respond", cycle, valence: appraisal.valence },
            register: "↔",
            issuing_layer: 8,
            built_from: [appraisal],
            t: now(),
          };
      const response: Emission | null = directive ? { action: directive.committed_action } : null;

      // ── Collisions that hold → scars in [event] ──
      // Each collision is sourced: a value-mismatch by the entity that resisted,
      // an absence by the region. The source set drives diversity monitoring.
      const collisions: { source_id: string; e: PredErr; held: readonly string[]; silent?: AbsenceReading; first?: boolean }[] = [
        ...pass.t5.results
          .filter((r) => r.predErr.delta > 0)
          // The expecting side is scarred only against what the region returned:
          // an arrival from the store — the agent's own revision coming back —
          // is not the region resisting, and scarring the datum the agent
          // revised would make its own act a collision (INV-6).
          .map((r) => ({
            source_id: r.entity_id,
            e: r.predErr,
            first: r.neverMet === true,
            held: r.predErr.observed !== null && datumOf.has(r.predErr.observed) ? heldOf.get(r) ?? [] : [],
          })),
        ...pass.t7.absences.map((e) => ({ source_id: absenceSource(e), e, held: heldOfAbsence.get(e) ?? [], silent: e })),
      ];
      const anchor: ContextAnchor = {
        depth: CONTEXT_ANCHOR_DEPTH,
        cycle,
        fieldState: field.params,
      };
      let scars = 0;
      const collisionSources = new Set<string>();
      // The cycle datum collides only when what it carries does (§9): an outcome
      // it cast — `projected → scar`, "the emission was made, the region
      // returned, and the datum collided and held" — or a collision that has no
      // return of its own to hold the scar (an absence, where nothing returned;
      // a return the host kept out; the agent's own write coming back), for which
      // it stands. Otherwise the datum that came back is the one that collided —
      // the region's return, or what a query recalled — and a cast that did not
      // collide returns to use: `projected → running`.
      const returnOf = (e: PredErr): string | undefined =>
        e.observed !== null ? (datumOf.get(e.observed) ?? recalledOf.get(e.observed)) : undefined;
      const cycleCollides = collisions.some(
        ({ source_id, e }) => returnOf(e) === undefined || (forwardBuilt && cast.has(source_id)),
      );
      if (collisions.length > 0) {
        let scarDatum: TaggedDatum | undefined;
        if (cycleCollides) {
          scarDatum = toScar(datum, true);
          // → scar: from `projected` if a cast preceded the collision, else a
          // direct `running → scar` (reflex, §5/§8.7).
          events.append(
            recordProvenance(datumId(), cycle, forwardBuilt ? "projected" : "running", "scar", now()),
          );
        }
        for (const { source_id, e, held: heldIds, silent, first } of collisions) {
          // What collided is the return the expectation was compared against:
          // that datum moves to `scar` (§9 `running → scar`), and the record
          // embeds and names it. Where there is no such return, the cycle
          // datum stands for the collision.
          const collidedId = returnOf(e);
          let collided = scarDatum!;
          if (collidedId !== undefined) {
            const held = data.get(collidedId)!;
            collided = toScar(held, true);
            data.put(collidedId, collided);
            events.append(recordProvenance(collidedId, cycle, held.fixed.provenance, "scar", now()));
          }
          if (silent !== undefined) {
            silences.push({
              entity_id: silent.entity_id, cycle, scar: events.size(),
              ...(silent.any ? {} : { predicted: silent.predicted }),
              ...(silent.cast !== undefined ? { cast: silent.cast } : {}),
            });
          }
          events.append(
            recordScar(
              collided,
              {
                source_id,
                expected: e.predicted.content,
                received: e.observed?.content ?? null,
                mismatch_kind: e.observed === null ? "absence" : "value-mismatch",
                t: now(),
              },
              anchor,
              collidedId,
            ),
          );
          // A thing that came for the first time has not shown that it can contradict;
          // and what the agent's own hand resists is Mode-A's, no source outside (§8.2).
          if (first !== true && !isBody(source_id)) collisionSources.add(source_id);
          scars += 1;
          // The expecting side met the mismatch too (v0.3.5 §9): each datum the
          // expectation is moves to `scar` with its own record, carrying the same
          // ResistEvent. The rest of the window, evidence only, met nothing.
          for (const id of heldIds) {
            if (id === collidedId) continue;
            const held = data.get(id);
            if (held === undefined || !["running", "simulated", "projected"].includes(held.fixed.provenance)) continue;
            const scarred = toScar(held, true);
            data.put(id, scarred);
            events.append(recordProvenance(id, cycle, held.fixed.provenance, "scar", now()));
            events.append(
              recordScar(
                scarred,
                {
                  source_id,
                  expected: e.predicted.content,
                  received: e.observed?.content ?? null,
                  mismatch_kind: e.observed === null ? "absence" : "value-mismatch",
                  t: now(),
                },
                anchor,
                id,
              ),
            );
            scars += 1;
          }
        }
      }
      if (cycleCollides) {
        datum = toScar(datum, true);
      } else if (forwardBuilt) {
        // projected → running: the cast produced no scar; the datum returns to use
        // (a datum is never a conclusion at rest — §9).
        datum = toRunning(datum, cycle);
        events.append(recordProvenance(datumId(), cycle, "projected", "running", now()));
      }

      // ── Emit the cycle's committed action (link 5, §6.4) ──
      // Records one emission line naming the issuing layer (T8); register ↔.
      if (directive) emit(directive.issuing_layer, directive.committed_action, effectorStopped);

      const word = answered(actsReported(pass), standing);
      // ── The expectations that stand (§6.4) ──
      // What returned was compared (T5) and what waited its whole wait is done
      // with (T7): neither stands any longer. Then what the mind cast this
      // cycle takes its place among them, each with its record; and an action
      // that went out with no expectation named carries the least one, that
      // something returns by the way it went. With the mind stopped none is cast.
      {
        // What the body answered is answered, the mind running or not.
        const gone = new Set<number>([...(pass.t5.met ?? []), ...(pass.t7.lapsed ?? []), ...[...word.by.values()].map((s) => s.id)]);
        standing = standing.filter((s) => !gone.has(s.id));
        const sameOf = (a: StandingExpectation["of"], b: StandingExpectation["of"]): boolean =>
          "entity" in a ? "entity" in b && a.entity === b.entity : "way" in b && a.way === b.way;
        const stand = (
          of: StandingExpectation["of"],
          predicted: StandingExpectation["predicted"],
          wait: StandingExpectation["wait"],
          more: { emission?: number; heldBy?: readonly string[]; builtFrom?: readonly string[]; keeper?: boolean; source?: string },
        ): void => {
          const before = standing.find((s) => sameOf(s.of, of));
          // An expectation built that a datum is, is that datum in use (§9),
          // from when it is cast: silence may be all it meets, or what it said.
          for (const held of more.heldBy ?? []) putToUse(held);
          const id = events.size();
          events.append(
            recordCast(
              datumId(),
              cycle,
              {
                of: "entity" in of ? of.entity : `way:${of.way}`,
                predicted: typeof predicted === "string" ? predicted : predicted.content,
                ...(more.emission !== undefined ? { emission: more.emission } : {}),
                ...(more.builtFrom !== undefined ? { builtFrom: more.builtFrom } : {}),
                wait,
                ...(more.source !== undefined ? { source: more.source } : {}),
                ...(before !== undefined ? { revises: before.id } : {}),
              },
              now(),
            ),
          );
          standing = [
            ...standing.filter((s) => s !== before),
            {
              id, of, predicted, wait, heldBy: more.heldBy ?? [], keeper: more.keeper ?? false, ranCycles: 0, ranMs: 0,
              ...(more.emission !== undefined ? { emission: more.emission } : {}),
              ...(more.source !== undefined ? { source: more.source } : {}),
            },
          ];
        };
        const ids = (xs: readonly (InfoUnit | string)[] | undefined): string[] =>
          (xs ?? []).map((x) => (typeof x === "string" ? (data.has(x) ? x : undefined) : unitDatum.get(x))).filter((x): x is string => x !== undefined);
        // What the mind named: an action born with a cast carries that one, and no least one beside it.
        const named = new Set<unknown>();
        if (!mindStopped) {
          for (const c of pass.t5.casts ?? []) {
            if (c.emitted !== undefined) {
              named.add(c.emitted);
              // Its action did not reach the region: "the expectation born with it MUST NOT stand".
              if (heldBack(c.emitted)) continue;
            }
            const own = c.emitted !== undefined && ownActionOf(c.emitted) !== undefined;
            stand({ entity: c.of }, c.predicted, c.wait ?? { cycles: EXPECTATION_WAIT_CYCLES }, {
              ...(c.emitted !== undefined && emittedAt.has(c.emitted) ? { emission: emittedAt.get(c.emitted)! } : {}),
              heldBy: ids(c.heldBy),
              builtFrom: ids(c.builtFrom),
              keeper: own,
            });
          }
          // To command a hand is to expect that it does just that (loop/acts.ts): of every
          // command by an effector the host declared, whatever else was expected of it.
          for (const e of pass.emissions) {
            const act = e.issuingLayer === 5 && !heldBack(e.action) && ownActionOf(e.action) === undefined ? testedAct(e.action) : undefined;
            const effector = deps.effectors?.find((x) => x.id === effectorOf(act));
            const at = emittedAt.get(e.action);
            if (effector === undefined || at === undefined || reportOf(act).value === null) continue;
            stand({ entity: ofAct(at) }, commandedUnit(act, now()), effector.within ?? { cycles: EXPECTATION_WAIT_CYCLES }, { emission: at, source: reportOf(act).entity });
          }
          // The least expectation of what went out with none named.
          let outward: number | undefined;
          let toKeeper: number | undefined;
          for (const e of pass.emissions) {
            if (named.has(e.action) || isStoreQuery(e.action) || heldBack(e.action)) continue;
            const own = ownActionOf(e.action);
            const at = emittedAt.get(e.action);
            if (own === undefined) outward = at ?? outward;
            else if (own.kind === "request" && typeof own.what === "string" && own.what.length > 0) {
              // What it asked to be provided with: the return is word from whoever provides, not the keeper's answer.
              const source = deps.provider?.();
              stand({ entity: `provision:${own.what}` }, "any", { ms: deps.requestWait ?? REQUEST_WAIT_MS }, {
                ...(at !== undefined ? { emission: at } : {}),
                keeper: true,
                ...(source !== undefined ? { source } : {}),
              });
            } else if (own.kind === "delegate" && typeof own.name === "string" && own.name.length > 0) {
              // Whom it named: the return is that one's answer, to confirm or to decline (Plone, 2026-11-19), not the keeper's word.
              stand({ entity: `delegation:${own.name}` }, "any", { ms: deps.delegateWait ?? DELEGATE_WAIT_MS }, {
                ...(at !== undefined ? { emission: at } : {}),
                keeper: true,
                source: own.name,
              });
            } else toKeeper = at ?? toKeeper;
          }
          if (directive && !effectorStopped) outward = emittedAt.get(directive.committed_action) ?? outward;
          if (outward !== undefined) stand({ way: "outside" }, "any", { cycles: EXPECTATION_WAIT_CYCLES }, { emission: outward });
          if (toKeeper !== undefined) stand({ way: "keeper" }, "any", { cycles: EXPECTATION_WAIT_CYCLES }, { emission: toKeeper, keeper: true });
        }
      }

      // What the mind was told of and did not think on, each by the datum that
      // came or the record of the silence; and what it had left before and thought on now.
      const passedOver = (pass.t5.passedOver ?? []).map((p) => {
        const of = p.scar !== undefined ? `event:${p.scar}` : p.unit !== undefined ? unitDatum.get(p.unit) : undefined;
        return { entity: p.entity_id, ...(of !== undefined ? { of } : {}), why: p.why, ...(p.unforeseen === true ? { unforeseen: true as const } : {}) };
      });
      const silentNow = silences.filter((s) => s.cycle === cycle).map((s) => ({ entity: s.entity_id, ...(s.foreseen === true ? { foreseen: s.scar } : s.unforeseen === true ? { unforeseen: s.scar } : s.awaited === true ? { awaited: s.scar } : { scar: s.scar }) }));
      const takenUp = (pass.t5.takenUp ?? []).map((x) => ({ entity: x.entity_id, of: x.datum, ...(x.unforeseen === true ? { unforeseen: true as const } : {}) }));

      // ── Activity record: the cycle's trace, sealing the cycle (§9) ──
      // Trace, not experience: it never becomes a scar. It keeps the audit
      // trail complete across quiet stretches (E4) — one record per cycle.
      events.append(
        recordActivity(
          datumId(),
          datum,
          {
            cycle,
            flow,
            emitted: response?.action ?? null,
            observed: pass.t5.results.map((r) => r.entity_id),
            scars,
            ...(passedOver.length > 0 ? { passedOver } : {}),
            ...(takenUp.length > 0 ? { takenUp } : {}),
            ...(pass.t5.steep !== undefined ? { steep: pass.t5.steep } : {}),
            ...(pass.tagged.length > 0 ? { changes: pass.tagged.map(({ change, agency }) => ({ id: change.id, value: change.value, agency, ...(change.datum !== undefined ? { datum: change.datum } : {}), ...(change.datum !== undefined && word.by.has(change.datum) ? { cast: word.by.get(change.datum)!.id } : {}) })) } : {}),
            ...(word.unsaid.length > 0 ? { unsaid: word.unsaid } : {}),
            ...(silentNow.length > 0 ? { silent: silentNow } : {}),
            ...(sensingStopped || mindStopped || effectorStopped
              ? {
                  stopped: [
                    ...(sensingStopped ? (["sensing"] as const) : []),
                    ...(mindStopped ? (["mind"] as const) : []),
                    ...(effectorStopped ? (["effector"] as const) : []),
                  ],
                }
              : {}),
            t: cycleT,
            closedAt: now(),
            ...(recalledTags.length > 0 ? { recalled: recalledTags } : {}),
            ...(admittedTags.length > 0 ? { admitted: admittedTags } : {}),
            ...(writtenTags.length > 0 ? { written: writtenTags } : {}),
          },
          anchor,
        ),
      );

      // Persist the cycle datum in [data] (mutable working memory).
      data.put(`cycle-${cycle}`, datum);

      // ── GLOB-MOD: the cycle's contributions blend, and take effect at N+1 ──
      // INV-7: "Every layer contributes to it as one competing parameter;
      // contributions blend, re-weighted each cycle, never last-write-wins."
      // Each layer's votes, bound to its index by `runLayer`. The driver adds
      // none: it is not a layer, and what it sees (the cycle's total
      // resistance) the layers that met it already voted on.
      for (const c of pass.contributions) glob.contribute(c.layer, c.params, c.weight);
      glob.advance(cycle + 1);

      // Feedback + accrual: the response becomes the next cycle's emission, and
      // every lateral emission of this cycle is readable by T2 next cycle too.
      // What did not reach the region is not "the action just emitted": T2 has
      // nothing of it to match a change to.
      lastEmission = effectorStopped ? null : response;
      lastLateral = [...pass.emissions.map((e) => saidToKeeper(e.action)).filter((a) => !heldBack(a)), ...writeActions];
      cycle += 1;

      return {
        cycle: cycle - 1,
        flow,
        appraisal,
        response,
        scars,
        absences: pass.t7.absences.length,
        collisionSources: [...collisionSources],
        withheld: response !== null && effectorStopped,
        tests: effectorStopped ? [] : (pass.t5.tests ?? []).filter((a) => ownActionOf(a) === undefined),
        own: pass.emissions.map((e) => ownActionOf(saidToKeeper(e.action))).filter((a) => a !== undefined),
        ...(pass.t5.tried !== undefined
          ? { tried: { answers: pass.t5.tried, read: [...new Set([...triedRead.values()].flatMap((x) => [...x.ids]))], records: [...new Set([...triedRecords.values()].flat())] } }
          : {}),
      };
    },
  };
}
