/**
 * The steps by which a model is replaced (protocol v0.4.1 §9, "Replacing the
 * model"; Plone, 2026-12-22): what a step is, how the guardian signs one, and
 * why one may not be taken now.
 *
 * "From then on no one replaces it alone, not the guardian and not the agent."
 * The agent takes its steps by emissions to its own keeper, the guardian its own
 * at the keeper's door, under its signature. The same weighing is done by the
 * daemon before it records a step and by whoever reads the log afterwards
 * (conformance/named-models.ts), over the state read from the records alone
 * (store/model-line.ts).
 *
 * WHAT IS NOT WEIGHED: whether the model is broken. "An implementation MUST NOT
 * supply a measure by which a model is found broken, and MUST NOT open a
 * replacement of itself." Evidence is asked for, and that it can be looked at
 * again; what it shows is the two's to judge.
 *
 * WHOEVER REPORTS AGREES TO THE REPORT by reporting: it is not asked twice.
 * Whoever proposes has not agreed to the replacement: that is agreed to after
 * the trial, by both.
 */

import { createPrivateKey, sign } from "node:crypto";
import { canonical, type Json } from "../store/content-diff.js";
import type { ModelAnswerRecord, ModelEvidence, ModelProposalRecord, ModelReportRecord, ModelStepBy } from "../store/resist-event.js";
import { evidenceDefect, isPerson, modelsInForce, reportAgreed, termRan, trialRan, type ModelState, type Person } from "../store/model-line.js";
import { MODEL_WORD_MAX } from "./decisions.js";

/** A step either of the two takes: a report, an answer to a report or to a proposal, a proposal. */
export type ModelStep =
  | { readonly step: "report"; readonly model: string; readonly evidence: ModelEvidence; readonly says?: string }
  | { readonly step: "answer"; readonly to: number; readonly model: string; readonly agree: boolean }
  | { readonly step: "propose"; readonly report: number; readonly name: string; readonly model: string; readonly training: string };

/** A step as the guardian takes it: its name, the agent it is of (the hash of the first record of its log), and when it was signed. */
export interface ModelAct {
  readonly by: string;
  readonly agent: string;
  readonly step: ModelStep;
  readonly t: number;
}
export interface SignedModelAct extends ModelAct {
  readonly signature: string;
}

/** The text the guardian's step is signed over. A third party rebuilds it from the record. */
export function modelActText(a: ModelAct): Buffer {
  return Buffer.from(canonical({ "dil-model-step": 1, by: a.by, agent: a.agent, step: JSON.parse(JSON.stringify(a.step)) as Json, t: a.t } as unknown as Json), "utf8");
}

/** Sign a step with the private half of the guardian's identity. */
export function signModelAct(a: ModelAct, privateKey: string): SignedModelAct {
  const key = createPrivateKey({ key: Buffer.from(privateKey, "base64"), type: "pkcs8", format: "der" });
  return { ...a, signature: sign(null, modelActText(a), key).toString("base64") };
}

export type ModelStepRecord = ModelReportRecord | ModelAnswerRecord | ModelProposalRecord;

/** The record of a step. */
export function recordStep(s: ModelStep, by: ModelStepBy, t: number): ModelStepRecord {
  if (s.step === "report") {
    return { kind: "model-report", model: s.model, evidence: s.evidence, ...(s.says !== undefined ? { says: s.says } : {}), by, t };
  }
  if (s.step === "answer") return { kind: "model-answer", to: s.to, model: s.model, agree: s.agree, by, t };
  return { kind: "model-proposal", report: s.report, name: s.name, model: s.model, training: s.training, by, t };
}

/** The step a record is of. */
export function stepOf(r: ModelStepRecord): ModelStep {
  if (r.kind === "model-report") return { step: "report", model: r.model, evidence: r.evidence, ...(r.says !== undefined ? { says: r.says } : {}) };
  if (r.kind === "model-answer") return { step: "answer", to: r.to, model: r.model, agree: r.agree };
  return { step: "propose", report: r.report, name: r.name, model: r.model, training: r.training };
}

const said = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const isDigest = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

/** A step as it was said by the one who takes it, held to its form and nothing else kept of it; or what is wanting in it. */
export function readStep(x: Readonly<Record<string, unknown>>, longest = MODEL_WORD_MAX): ModelStep | string {
  const long = (...words: unknown[]): boolean => words.some((w) => typeof w === "string" && w.length > longest);
  const tooLong = `each thing a step says is of at most ${longest} characters`;
  if (x.step === "report") {
    if (!isDigest(x.model)) return "it names no model by its digest";
    const e = x.evidence as { records?: unknown; runs?: unknown } | undefined;
    // Its form, but for the places it names in the log, which only the log can show.
    const defect = evidenceDefect(e, Infinity, () => undefined);
    if (defect !== null) return defect;
    const runs = (e!.runs ?? []) as { run: string; gives: string }[];
    if (long(x.says, ...runs.flatMap((r) => [r.run, r.gives]))) return tooLong;
    return {
      step: "report", model: x.model,
      evidence: { records: [...((e!.records ?? []) as number[])], ...(runs.length > 0 ? { runs: runs.map((r) => ({ run: r.run, gives: r.gives })) } : {}) },
      ...(said(x.says) ? { says: x.says } : {}),
    };
  }
  if (x.step === "answer") {
    if (!Number.isInteger(x.to)) return "it answers nothing: a report or a proposal, by its place in the log";
    if (!isDigest(x.model)) return "it does not name the digest it answers of";
    if (typeof x.agree !== "boolean") return "it says neither that it agrees nor that it does not";
    return { step: "answer", to: x.to as number, model: x.model, agree: x.agree };
  }
  if (x.step === "propose") {
    if (!Number.isInteger(x.report)) return "a replacement is proposed on a report, by its place in the log";
    if (!isDigest(x.model) || !said(x.name)) return "the replacement is named by its name and its digest";
    if (!said(x.training)) return "it does not say what is known of the training data of the replacement";
    if (long(x.name, x.training)) return tooLong;
    return { step: "propose", report: x.report as number, name: x.name, model: x.model, training: x.training };
  }
  return "it is no step of a model's replacement";
}

/** What bears on a step beside the steps taken before it. */
export interface StepsAt {
  /** A recovery is announced or held. */
  readonly recovery: boolean;
  /** Who stands as guardian; undefined where no one does. */
  readonly guardian?: Person;
  /** Why the guardian who stands cannot agree: the agent's refusal of it waits to take effect, or it is newly in the position. */
  readonly guardianCannot?: string;
}

/** Why `side` may not take this step now, or null. `size` and `kindAt`: the log before it. */
export function stepDefect(
  s: ModelState,
  step: ModelStep,
  side: "agent" | "guardian",
  at: StepsAt,
  log: { readonly size: number; readonly kindAt: (seq: number) => string | undefined },
  trialMs: number,
): string | null {
  const { report, proposal } = s;
  const answered = step.step !== "answer" ? null : report?.seq === step.to ? report : proposal?.seq === step.to ? proposal : null;
  if (step.step === "answer") {
    if (answered === null) return `no report and no proposal stands at #${step.to}`;
    if (answered.model !== step.model) return `#${step.to} is of the model ${answered.model}, and not of the one named`;
    // An agreement taken back is always heard: nothing is changed by it but that nothing will be.
    if (!step.agree && answered[side] !== null) return null;
  }
  if (at.recovery) return "a recovery is announced: no step is taken while it stands";
  if (side === "guardian") {
    if (at.guardian === undefined) return "no one stands as guardian";
    if (at.guardianCannot !== undefined) return at.guardianCannot;
  }
  if (step.step === "report") {
    if (report !== null) return `a report stands already, at #${report.seq}: it is answered, or withdrawn, first`;
    const now = modelsInForce(s)?.[0];
    if (now === undefined) return "no model stands in thought's place";
    if (now.digest !== step.model) return `the model in place is "${now.name}" (${now.digest ?? "held to nothing"}), and not the one reported`;
    return evidenceDefect(step.evidence, log.size, log.kindAt);
  }
  if (step.step === "propose") {
    if (report === null || report.seq !== step.report) return `no report stands at #${step.report}`;
    if (!reportAgreed(s)) return "a replacement is proposed once both have agreed that the model is broken";
    if (proposal !== null) return `a proposal stands already, at #${proposal.seq}: it is answered first`;
    if (step.model === report.model) return "the replacement is the model that is reported broken";
    return null;
  }
  if (!step.agree) return null;
  if (answered![side] !== null) return `it has agreed to #${step.to} already`;
  if (answered === proposal && trialRan(proposal!) < trialMs) return `the model proposed is to be tried for ${trialMs} ms of the loop running before it is agreed to, and has been for ${trialRan(proposal!)}`;
  return null;
}

/** Why the guardian's part of the agreements is not that of the one who stands, or null. */
const notTheOne = (s: ModelState, at: StepsAt): string | null => {
  if (at.guardian === undefined) return "no one stands as guardian";
  if (at.guardianCannot !== undefined) return at.guardianCannot;
  for (const g of [s.report?.guardian, s.proposal?.guardian]) if (g != null && !isPerson(at.guardian, { publicKey: g.publicKey, ...(g.identity !== undefined ? { identity: { digest: g.identity } } : {}) })) return "another stands as guardian than the one who agreed";
  return null;
};

/** Why the term of the replacement agreed to has not passed at `now`, or null. */
export function dueDefect(s: ModelState, at: StepsAt, now: number, termMs: number): string | null {
  const p = s.proposal;
  if (p === null || p.term === null || p.agent === null || p.guardian === null || !reportAgreed(s)) return "both have not agreed to it";
  if (at.recovery) return "a recovery is announced: no step is taken while it stands";
  if (termRan(p, now) < termMs) return `it may be made after ${termMs} ms of the loop running since both agreed, and ${termRan(p, now)} have run`;
  return notTheOne(s, at);
}

/** Why the model of this digest may not stand in the place of the one the log names at this start, or null. */
export function replaceDefect(s: ModelState, digest: string, at: StepsAt): string | null {
  const p = s.proposal;
  if (p === null || p.model !== digest) return "no replacement by it was agreed to";
  if (p.agent === null || p.guardian === null || !reportAgreed(s)) return `it is proposed at #${p.seq}, and both have not agreed to it`;
  if (p.due === null) return `both agreed to it, and the term after their agreement has not passed`;
  if (!p.committed) return "no commit was made since the term passed";
  if (at.recovery) return "a recovery is announced: no step is taken while it stands";
  return notTheOne(s, at);
}
