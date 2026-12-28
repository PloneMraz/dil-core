/**
 * Whether the model the mind thinks with is the one the log names, and every
 * replacement of it was agreed to, read from the log (protocol v0.4.1 §9,
 * "Replacing the model"; Plone, 2026-12-22).
 *
 * Each start names what stands in thought's place: nothing, or a model by its
 * name, the digest of its files, and those files. The first start under v0.4.1
 * must say; a place shown empty may be filled once; and from then on no cycle runs
 * with another, but where the log shows it replaced, or a recovery brought back
 * the one of its place.
 *
 * A replacement is weighed step by step as the daemon weighed it (runtime/
 * replacing.ts), from the records alone: the report and its evidence, the four
 * agreements, the trial and its length, the term, the commit; the guardian's under
 * its signature, the agent's naming the data they were built from.
 *
 * What the log cannot show: that a digest was computed from what ran, and that who
 * signed as guardian was who it says; that is the implementation's word, as the
 * whole log is. Nor whether the model was broken: the evidence is there for a third
 * party to look at, and this says nothing of what it shows.
 */

import type { BridgeDeclared, GuardianDeclared, LogRecord, ModelDeclared } from "../store/resist-event.js";
import { SCHEMA_VERSION } from "../store/decisions.js";
import { modelDigest } from "../store/held-model.js";
import { bridgesChanged, isPerson, modelsInForce, newModelState, readModelRecord, type Person } from "../store/model-line.js";
import { ownActionOf } from "../loop/decisions.js";
import { MODEL_REPLACE_TERM_MS, MODEL_TRIAL_MS } from "../runtime/decisions.js";
import { dueDefect, modelActText, readStep, replaceDefect, stepDefect, stepOf, type ModelStepRecord, type StepsAt } from "../runtime/replacing.js";
import { signedBy } from "../runtime/rights.js";

/** The schema of v0.4.1 (store/decisions.ts). */
const NAMED_SINCE = 7;

export interface NamedModelReading {
  /** Whether any of the log was written under a law that asks this. */
  readonly asked: boolean;
  readonly defect?: string;
}

/** Who stands as guardian by the log, and what keeps it from agreeing. */
function standing() {
  let declared: GuardianDeclared | undefined;
  let refusal: { readonly seq: number } | undefined;
  let newcomer: Person | undefined;
  let refused: Person[] = [];
  let recovery = false;
  const person = (r: { readonly publicKey: string; readonly identity?: string }): Person => ({ publicKey: r.publicKey, ...(r.identity !== undefined ? { identity: r.identity } : {}) });
  const same = (a: Person, b: Person): boolean => a.publicKey === b.publicKey || (a.identity !== undefined && a.identity === b.identity);
  return {
    read(seq: number, r: LogRecord): void {
      if (r.kind === "manifest" || r.kind === "gap") {
        declared = r.guardian;
        if (newcomer !== undefined && (declared === undefined || !isPerson(newcomer, declared))) newcomer = undefined;
      } else if (r.kind === "taking-up") newcomer = person(r);
      else if (r.kind === "settled") newcomer = undefined;
      else if (r.kind === "refusal") refusal = { seq };
      else if (r.kind === "refusal-withdrawn") refusal = undefined;
      else if (r.kind === "refused") {
        refusal = undefined;
        refused.push(person(r));
        if (newcomer !== undefined && same(newcomer, person(r))) newcomer = undefined;
      } else if (r.kind === "reacceptance") refused = refused.filter((x) => !same(x, person(r)));
      else if (r.kind === "notice") recovery = true;
      else if (r.kind === "withdrawal") recovery = false;
      else if (r.kind === "recovery") {
        recovery = false;
        if (refusal !== undefined && refusal.seq >= r.place) refusal = undefined;
      }
    },
    at(): StepsAt {
      const g = declared !== undefined ? person({ publicKey: declared.publicKey, identity: declared.identity?.digest }) : undefined;
      const stands = g !== undefined && !refused.some((x) => same(x, g));
      const cannot = refusal !== undefined ? "the agent had refused its guardian" : newcomer !== undefined ? "the guardian was newly in the position" : undefined;
      return { recovery, ...(stands ? { guardian: g } : {}), ...(cannot !== undefined ? { guardianCannot: cannot } : {}) };
    },
    declared: (): GuardianDeclared | undefined => declared,
  };
}

/** The two terms as the log last declared them; this codebase's where it did not. */
function declaredTerms(r: LogRecord, before: { readonly trial: number; readonly term: number }): { readonly trial: number; readonly term: number } {
  const said = r.kind === "gap" ? r.inEffect : r.kind === "manifest" || r.kind === "law" ? (r.decisions.tagB_termsAndWaits as Record<string, unknown> | undefined) : undefined;
  const of = (name: string, was: number): number => (typeof said?.[name] === "number" ? (said[name] as number) : was);
  return { trial: of("MODEL_TRIAL_MS", before.trial), term: of("MODEL_REPLACE_TERM_MS", before.term) };
}

const ACTION_OF = { "model-report": "report-model", "model-answer": "answer-model", "model-proposal": "propose-model" } as const;

export function readNamedModels(records: readonly LogRecord[]): NamedModelReading {
  const manifest = records.find((r) => r.kind === "manifest");
  let schema = manifest?.kind === "manifest" ? manifest.schemaVersion : SCHEMA_VERSION;
  let asked = false;
  const state = newModelState();
  const position = standing();
  let terms = { trial: MODEL_TRIAL_MS, term: MODEL_REPLACE_TERM_MS };
  let start: { readonly seq: number; readonly models: readonly ModelDeclared[] | undefined; readonly bridges: readonly BridgeDeclared[] } | undefined;
  /** The guardian who agreed to a replacement just made: the start that made it must name the same person. */
  let agreedWith: Person | undefined;
  /** The data the log has shown, and what the agent addressed to its keeper, by cycle: what its agreements name. */
  const shown = new Set<string>();
  const emitted = new Set<string>();
  /** The agent the guardian's steps were signed of: one, throughout. */
  let agent: string | undefined;

  /** Why a step by either of the two does not stand by the log before it, or null. */
  const badStep = (seq: number, r: ModelStepRecord): string | null => {
    const { agent: a, guardian: g } = r.by;
    if ((a === undefined) === (g === undefined)) return "it is a step of neither the agent nor its guardian, or of both at once";
    const step = readStep(stepOf(r) as unknown as Record<string, unknown>, Infinity);
    if (typeof step === "string") return step;
    if (a !== undefined) {
      if (!Array.isArray(a.builtFrom) || a.builtFrom.length === 0) return "the agent's step names no data it was built from";
      const unknown = a.builtFrom.find((id) => {
        const place = /^event:(\d+)$/.exec(id)?.[1];
        return place !== undefined ? Number(place) >= seq : !shown.has(id);
      });
      if (unknown !== undefined) return `the agent's step was built from ${unknown}, which the log did not hold before it`;
      if (!emitted.has(`${a.cycle}:${ACTION_OF[r.kind]}`)) return `no emission of cycle ${a.cycle} is this step of the agent's`;
    } else {
      const now = position.declared();
      if (now === undefined || now.publicKey !== g!.publicKey || now.identity?.digest !== g!.identity) return "it is not of the guardian the log shows";
      if (!signedBy(modelActText({ by: g!.name, agent: g!.agent, step: stepOf(r), t: g!.signed }), g!.signature, g!.publicKey)) return "it is not signed by the guardian the log shows";
      if (agent !== undefined && agent !== g!.agent) return "the guardian signed it of another agent";
      agent = g!.agent;
    }
    return stepDefect(state, step, a !== undefined ? "agent" : "guardian", position.at(), { size: seq, kindAt: (n) => records[n]?.kind }, terms.trial);
  };

  const badRecord = (seq: number, r: LogRecord): string | null => {
    switch (r.kind) {
      case "model-report":
      case "model-answer":
      case "model-proposal":
        return badStep(seq, r);
      case "model-trial":
        if (state.proposal?.seq !== r.proposal || state.proposal.model !== r.model) return "a model was tried that was not the one proposed";
        if (modelDigest(r.files) !== r.model) return "the digest of the model tried does not stand for the files it names";
        return position.at().recovery ? "a model was tried while a recovery was announced" : null;
      case "model-tried":
        return state.proposal?.seq !== r.proposal || state.proposal.trial === null ? "a model answered that was not on trial" : null;
      case "model-due": {
        if (state.proposal?.seq !== r.proposal || state.proposal.due !== null) return "a term is said to have passed of a replacement that was not waiting for it";
        const why = dueDefect(state, position.at(), r.t, terms.term);
        return why !== null ? `the term of a replacement is said to have passed: ${why}` : null;
      }
      case "model-replaced": {
        const why = replaceDefect(state, r.to.digest ?? "", position.at());
        if (why !== null) return `a model was replaced, and ${why}`;
        const { report, proposal: p } = state;
        if (r.to.files === undefined || modelDigest(r.to.files) !== r.to.digest) return "the digest of the new model does not stand for the files it names";
        if (r.from !== modelsInForce(state)?.[0]?.digest) return "it does not name the model it replaced";
        const { broken, replace } = r.agreed;
        if (
          r.report !== report!.seq || r.proposal !== p!.seq || r.due !== p!.due || broken.agent !== report!.agent || broken.guardian !== report!.guardian!.seq
          || replace.agent !== p!.agent || replace.guardian !== p!.guardian!.seq
        ) return "it does not name the places of the report and of the agreements it was made by";
        agreedWith = p!.guardian!;
        return null;
      }
      default:
        return null;
    }
  };

  for (const [seq, r] of records.entries()) {
    const begins = r.kind === "manifest" || r.kind === "gap";
    if (begins) start = { seq, models: r.models, bridges: r.bridges ?? [] };
    if (r.kind === "law") schema = r.schemaVersion;
    terms = declaredTerms(r, terms);
    if (schema >= NAMED_SINCE && start !== undefined) {
      const defect = (at: number, what: string): NamedModelReading => ({ asked: true, defect: `record #${at}: ${what}` });
      asked = true;
      // One that continues a log of v0.4.0 writes its gap before it says the law has changed.
      if (begins || r.kind === "law") {
        const at = start.seq;
        if (start.models === undefined) return defect(at, "the start does not say what the mind thinks with, nor that nothing does");
        const places = new Set<string>();
        for (const m of start.models) {
          if (places.has(m.place)) return defect(at, `two models stand in one place (${m.place})`);
          places.add(m.place);
          if (m.digest === undefined || m.files === undefined) return defect(at, `the model "${m.name}" is named by no digest`);
          if (modelDigest(m.files) !== m.digest) return defect(at, `the digest of the model "${m.name}" does not stand for the files it names`);
        }
        const channels = new Set<string>();
        for (const b of start.bridges) {
          if (channels.has(b.channel)) return defect(at, `two bridges stand at one channel (${b.channel})`);
          channels.add(b.channel);
          if (b.digest === undefined || b.files === undefined) return defect(at, `the bridge at "${b.channel}" is named by no digest`);
          if (modelDigest(b.files) !== b.digest) return defect(at, `the digest of the bridge at "${b.channel}" does not stand for the files it names`);
        }
      }
      if (begins && agreedWith !== undefined) {
        if (r.guardian === undefined || !isPerson(agreedWith, r.guardian)) return defect(seq, "a model was replaced by the agreement of one who no longer stood as guardian at that start");
        agreedWith = undefined;
      }
      // A cycle ran: with the model the log names, and no other.
      if (r.kind === "scar" || (r.kind === "activity" && r.activityKind !== "entry")) {
        const bridge = bridgesChanged(state, start.bridges);
        if (bridge !== null) return defect(start.seq, bridge);
        const named = modelsInForce(state)?.[0];
        const ran = start.models?.[0];
        if (named !== undefined && ran?.digest !== named.digest) {
          return defect(start.seq, ran === undefined
            ? `the log named "${named.name}" in ${named.place}'s place, and nothing stands there`
            : `"${ran.name}" (${ran.digest}) stands where the log named "${named.name}" (${named.digest}), and no replacement is recorded`);
        }
      }
      let bad: string | null;
      try {
        bad = badRecord(seq, r);
      } catch {
        bad = `a ${r.kind} record is malformed`;
      }
      if (bad !== null) return defect(seq, bad);
    }
    if (r.kind === "activity") {
      if (r.activityKind === "entry" || r.activityKind === "cycle-seal") shown.add(r.datumId);
      if (r.activityKind === "emission") {
        const own = ownActionOf(r.action);
        if (own !== undefined) emitted.add(`${r.cycleMark}:${own.kind}`);
      }
    }
    readModelRecord(state, seq, r);
    position.read(seq, r);
  }
  return { asked };
}
