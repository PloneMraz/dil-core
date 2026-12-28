/**
 * The keeper's part in replacing a model (protocol v0.4.1 §9, "Replacing the
 * model"; Plone, 2026-12-22): it holds what stands in thought's place to what the
 * log names, takes the steps of the agent and of its guardian, lets the model
 * proposed be tried beside the one in place, counts the term after both agreed,
 * and at a start after it puts the new one in the place of the old.
 *
 * It opens nothing of itself, and judges no evidence: `replacing.ts` says why a
 * step may not be taken, `store/model-line.ts` reads from the log how far the two
 * have come. What is here does what those allow, and says so to the agent, to the
 * guardian, and in the log.
 */

import type { CycleResult } from "../loop/cycle.js";
import { outsideWord } from "../loop/decisions.js";
import { thinkerOf, type PredictRule } from "../loop/layers/t5.js";
import { filesNamed, inPieces, isHeldModel, type BridgeStanding, type HeldModel, type ModelInPieces, type Thinker } from "../store/held-model.js";
import type { ModelKeep } from "../store/model-keep.js";
import { bridgesChanged, modelsAt, modelsInForce, newModelState, readModelRecord, termRan, type ModelState } from "../store/model-line.js";
import type { GuardianDeclared, LogRecord, ModelDeclared, ModelRecord, ModelReplacedRecord } from "../store/resist-event.js";
import { bridgesDeclared } from "./bridges-declared.js";
import { BACKUP_MODEL_PIECE, MODEL_REPLACE_TERM_MS, MODEL_TRIAL_MS } from "./decisions.js";
import { dueDefect, readStep, recordStep, replaceDefect, stepDefect, type ModelStep, type SignedModelAct, type StepsAt } from "./replacing.js";

export interface ModelDeskDeps {
  /** What stands in thought's place; null where nothing does. */
  readonly thinker: () => Thinker | null | undefined;
  /** The bridges of thought's that stand (§6.6). */
  readonly bridges: () => readonly BridgeStanding[];
  /** Let a rule stand beside it to be tried, or none; absent where the layer cannot. */
  readonly tryBeside: ((rule: PredictRule | null) => void) | undefined;
  /** Whether the host has a store, where what nothing fixes may not think. */
  readonly stored: boolean;
  /** The host's copy of the models a replacement touched. */
  readonly keep: () => ModelKeep | undefined;
  /** Append a record and read it into what the daemon holds; returns its place. */
  readonly append: (r: LogRecord) => number;
  readonly size: () => number;
  readonly kindAt: (seq: number) => string | undefined;
  readonly hasDatum: (id: string) => boolean;
  readonly now: () => number;
  /** The cycle last run. */
  readonly cycle: () => number;
  /** The guardian who stands with the position's privileges, and why it may not agree, if it may not. */
  readonly guardian: () => GuardianDeclared | undefined;
  readonly guardianCannot: () => string | undefined;
  readonly recovery: () => boolean;
  /** Tell the agent, by a signal on the keeper's channel. */
  readonly tell: (entity: string, value: Record<string, unknown>) => void;
  /** Tell the guardian who stands of a step it did not take itself. */
  readonly notify: (at: number, record: ModelRecord) => void;
}

/** A start's bearing on the model: why the loop may not run, or the replacement it makes. */
export type StartWith = { readonly defect: string } | { readonly defect: null; readonly replaces: ModelReplacedRecord | null };

export type ModelDesk = ReturnType<typeof createModelDesk>;

export function createModelDesk(deps: ModelDeskDeps) {
  let state: ModelState = newModelState();
  /** The place in the log it has read to. */
  let upTo = 0;
  /** The proposal whose model stands beside the one in place, in this run. */
  let trying: { readonly proposal: number; readonly held: HeldModel } | null = null;
  /** The models the log names that the host holds no copy of, once told. */
  const missingSaid = new Set<string>();

  const held = (): HeldModel | null => {
    const h = deps.thinker()?.held;
    return h !== undefined && isHeldModel(h) ? h : null;
  };
  /** What stands and is held: thought's model, and the bridges'. */
  const standing = (): HeldModel[] => [...(held() !== null ? [held()!] : []), ...deps.bridges().flatMap((b) => (b.held !== undefined ? [b.held] : []))];
  const at = (): StepsAt => {
    const g = deps.guardian();
    const cannot = deps.guardianCannot();
    return {
      recovery: deps.recovery(),
      ...(g !== undefined ? { guardian: { publicKey: g.publicKey, ...(g.identity !== undefined ? { identity: g.identity.digest } : {}) } } : {}),
      ...(cannot !== undefined ? { guardianCannot: cannot } : {}),
    };
  };
  const weigh = (step: ModelStep, side: "agent" | "guardian"): string | null =>
    stepDefect(state, step, side, at(), { size: deps.size(), kindAt: deps.kindAt }, MODEL_TRIAL_MS);
  const read = (seq: number, r: LogRecord): void => {
    if (seq < upTo) return;
    upTo = seq + 1;
    readModelRecord(state, seq, r);
    // What was proposed and fell is tried no longer.
    if (trying !== null && state.proposal?.seq !== trying.proposal) {
      trying = null;
      deps.tryBeside?.(null);
    }
  };

  return {
    read,
    /** What was kept of it beside the store, as of place `seq`. */
    load(kept: ModelState, seq: number): void {
      state = kept;
      upTo = seq;
    },
    state: (): ModelState => state,
    /** What stands in thought's place now, as the log names it. */
    now(): ModelDeclared[] {
      const thinker = deps.thinker();
      if (thinker === null) return [];
      const h = held();
      return [{
        place: "thought",
        name: thinker?.name ?? "a layer that does not say what it thinks with",
        ...(h !== null ? { digest: h.digest, files: filesNamed(h) } : {}),
      }];
    },
    /**
     * Whether the loop may run with what stands there now. "At every start the
     * implementation MUST compute the digest itself …, and MUST NOT run the loop
     * where it is not the one the log names." A place the log has shown only empty
     * may be filled: the first model is set up by the guardian. One that was filled
     * holds what filled it, until a replacement both agreed to. `place`: a recovery
     * goes back to there, and chooses no model: it brings the one the log names at
     * that place.
     */
    start(of: ModelState = state, place?: number): StartWith {
      const now = this.now()[0];
      if (deps.stored && now !== undefined && now.digest === undefined) {
        return { defect: `the mind thinks with "${now.name}", which nothing fixes: load it from its files (loadModel), so that the log can name it by their digest` };
      }
      const bridge = bridgesChanged(of, bridgesDeclared(deps.bridges()));
      if (bridge !== null) return { defect: bridge };
      const was = (place !== undefined ? modelsAt(of, place) : modelsInForce(of))?.[0];
      if (was?.digest === undefined || was.digest === now?.digest) return { defect: null, replaces: null };
      if (now === undefined) return { defect: `the log names a model, "${was.name}" (${was.digest}), and none stands in its place` };
      const another = `the log names the model "${was.name}" (${was.digest}), and another stands in its place, "${now.name}" (${now.digest ?? "held to nothing"})`;
      if (place !== undefined || now.digest === undefined) return { defect: another };
      const why = replaceDefect(of, now.digest, at());
      if (why !== null) return { defect: `${another}: ${why}` };
      const { report, proposal: p } = of;
      return {
        defect: null,
        replaces: {
          kind: "model-replaced", from: was.digest, to: now, report: report!.seq, proposal: p!.seq,
          agreed: { broken: { agent: report!.agent!, guardian: report!.guardian!.seq }, replace: { agent: p!.agent!, guardian: p!.guardian!.seq } },
          due: p!.due!, t: deps.now(),
        },
      };
    },
    /** The model that fills the place at this start, where the log has shown it only empty. */
    placesFirst(): ModelDeclared | undefined {
      return modelsInForce(state)?.length === 0 ? this.now()[0] : undefined;
    },
    /** The channels that are given a bridge at this start, where the log has shown them with none. */
    bridgesFirst: () => bridgesDeclared(deps.bridges()).filter((b) => !(state.bridges ?? []).some((x) => x.channel === b.channel)),
    /** The new model stands in the place of the old, from this start on; the agent is told in its first cycle. */
    replace(record: ModelReplacedRecord): void {
      const seq = deps.append(record);
      deps.tell("model:replaced", { at: seq, from: record.from, to: { name: record.to.name, digest: record.to.digest }, report: record.report, proposal: record.proposal });
      deps.notify(seq, record);
    },

    /** A step of the agent's, addressed to its keeper: returns why it is not taken, or null. */
    agentStep(a: Readonly<Record<string, unknown>> & { readonly kind: string }): string | null {
      const said = a.kind === "report-model"
        ? { step: "report", model: a.model ?? modelsInForce(state)?.[0]?.digest, evidence: { records: a.records, runs: a.runs }, says: a.says }
        : a.kind === "answer-model" ? { ...a, step: "answer" } : { ...a, step: "propose" };
      const step = readStep(said);
      if (typeof step === "string") return step;
      const from = a.builtFrom;
      if (!Array.isArray(from) || from.length === 0) return "it does not name the data it was built from (builtFrom): whoever reads the log could not see what led to it";
      const size = deps.size();
      const unknown = (from as unknown[]).find((x) => {
        const place = typeof x === "string" ? /^event:(\d+)$/.exec(x)?.[1] : undefined;
        return typeof x !== "string" || (place !== undefined ? Number(place) >= size : !deps.hasDatum(x));
      });
      if (unknown !== undefined) return `it was built from ${JSON.stringify(unknown)}, which is no datum of the store and no record of the log`;
      const why = weigh(step, "agent");
      if (why !== null) return why;
      const record = recordStep(step, { agent: { cycle: deps.cycle(), builtFrom: [...new Set(from as string[])] } }, deps.now());
      const seq = deps.append(record);
      deps.tell(`done:${a.kind}`, { at: seq });
      deps.notify(seq, record);
      return null;
    },
    /** A step of the guardian's, its signature and its identity checked already: returns why it is not taken, or null. */
    guardianStep(act: SignedModelAct, g: GuardianDeclared, checked: string): string | null {
      const step = readStep(act.step as unknown as Record<string, unknown>);
      if (typeof step === "string") return step;
      const why = weigh(step, "guardian");
      if (why !== null) return why;
      const record = recordStep(step, {
        guardian: { name: g.name, publicKey: g.publicKey, identity: g.identity!.digest, checked, agent: act.agent, signed: act.t, signature: act.signature },
      }, deps.now());
      const seq = deps.append(record);
      // What it said is set apart as its own word; what it did is the keeper's to tell.
      const { step: kind, ...word } = step;
      deps.tell(`model:${kind === "propose" ? "proposal" : kind}`, { at: seq, ...outsideWord(g.name, "its signature; its identity shown", word) });
      return null;
    },
    /** Let the model proposed stand beside the one in place, to be tried. Throws where it may not. */
    try(rule: PredictRule): void {
      const p = state.proposal;
      const h = thinkerOf(rule)?.held;
      if (p === null) throw new Error("no replacement is proposed: a model is tried on a proposal");
      if (h === undefined || !isHeldModel(h)) throw new Error("the model to be tried is held to nothing: load it from its files (loadModel, loadRule)");
      if (h.digest !== p.model) throw new Error(`the model to be tried (${h.digest}) is not the one proposed (${p.model})`);
      if (deps.recovery()) throw new Error("a recovery is announced: no step is taken while it stands");
      if (deps.tryBeside === undefined) throw new Error("the layer where the mind sits can try no model beside its own");
      if (trying?.proposal === p.seq) throw new Error("it is on trial already");
      // Both are kept from here on: whichever comes to stand in the place, the backup holds the two.
      const keep = deps.keep();
      const own = held();
      if (keep !== undefined) for (const m of own !== null ? [own, h] : [h]) keep.keep(inPieces(m, BACKUP_MODEL_PIECE));
      const seq = deps.append({ kind: "model-trial", proposal: p.seq, model: h.digest, files: filesNamed(h), t: deps.now() });
      trying = { proposal: p.seq, held: h };
      deps.tryBeside(rule);
      deps.tell("model:trial", { at: seq, proposal: p.seq, model: h.digest, for: MODEL_TRIAL_MS });
    },
    /** What the one on trial answered in the cycle just run goes into the log, and nowhere else. */
    tried(result: CycleResult): void {
      if (result.tried === undefined || trying === null) return;
      const { answers, read: data, records } = result.tried;
      deps.append({
        kind: "model-tried", proposal: trying.proposal, cycle: result.cycle, answers,
        ...(data.length > 0 ? { read: data } : {}), ...(records.length > 0 ? { records } : {}), t: deps.now(),
      });
    },
    /** The term after both agreed has passed: it is recorded, and a commit is owed. Returns whether it passed now. */
    passes(): boolean {
      const p = state.proposal;
      if (p === null || p.due !== null || p.term === null || !state.mindRuns) return false;
      const now = deps.now();
      if (dueDefect(state, at(), now, MODEL_REPLACE_TERM_MS) !== null) return false;
      const record: ModelRecord = { kind: "model-due", proposal: p.seq, ran: termRan(p, now), t: now };
      const seq = deps.append(record);
      deps.tell("model:due", { at: seq, proposal: p.seq, model: p.model, after: "it stands in the place of the present one at a start from here on; until then an agreement may be taken back" });
      deps.notify(seq, record);
      return true;
    },
    /** Every model the log names, for the backup. */
    forBackup(): ModelInPieces[] {
      const own = standing();
      const out: ModelInPieces[] = [];
      for (const digest of new Set([...own.map((m) => m.digest), ...state.named])) {
        const here = own.find((m) => m.digest === digest) ?? (trying?.held.digest === digest ? trying.held : undefined);
        const m = here !== undefined ? inPieces(here, BACKUP_MODEL_PIECE) : deps.keep()?.get(digest);
        if (m !== undefined) out.push(m);
        else if (!missingSaid.has(digest)) {
          missingSaid.add(digest);
          deps.tell("backup:model-missing", { model: digest, why: "the log names it, and the host holds no copy of it to write into the backup" });
        }
      }
      return out;
    },
    /** Those in place alone: for the parts written for a guardian in its term, to whom what came before is closed. */
    inPlace: (): ModelInPieces[] => [...new Map(standing().map((m) => [m.digest, m])).values()].map((m) => inPieces(m, BACKUP_MODEL_PIECE)),
  };
}
