/**
 * Which model the log names, and how far a replacement of it has come (protocol
 * v0.4.1 §9, "Replacing the model"; Plone, 2026-12-22): read from the records
 * alone, one at a time, so that the daemon that runs and a third party that reads
 * the log afterwards read the same thing.
 *
 * It reads and does not judge: whether a step was allowed is the daemon's to
 * weigh before it writes it (runtime/replacing.ts), and the checker's after
 * (conformance/named-models.ts).
 *
 * TWO CLOCKS run here, both of the loop running, and both read off the log: how
 * long a proposed model has been tried, from the records of what it answered; and
 * how long the term has run since both agreed. Neither counts while the loop is
 * stopped, nor while the mind is: an agent whose mind is stopped cannot take its
 * agreement back, and a term that ran then would be one it could not answer in.
 */

import type { BridgeDeclared, LogRecord, ModelDeclared } from "./resist-event.js";

/** The one whose agreement it is: a person, by the anchor of who it is, or by its key where the log holds no anchor. */
export interface Person {
  readonly publicKey: string;
  readonly identity?: string;
}
export const isPerson = (a: Person, b: { readonly publicKey: string; readonly identity?: { readonly digest: string } }): boolean =>
  a.identity !== undefined && b.identity !== undefined ? a.identity === b.identity.digest : a.publicKey === b.publicKey;

/** A report that stands: who agrees that the model is broken, each by the place of the record that says so. */
export interface StandingReport {
  readonly seq: number;
  readonly model: string;
  agent: number | null;
  guardian: (Person & { readonly seq: number }) | null;
}

/** A replacement proposed on it. */
export interface StandingProposal {
  readonly seq: number;
  readonly name: string;
  readonly model: string;
  agent: number | null;
  guardian: (Person & { readonly seq: number }) | null;
  /** The trial: how long it ran in the stretches that ended, and the stretch that runs. */
  trial: { ran: number; from: number | null; last: number } | null;
  /** The term since both agreed: how long it ran, and since when it runs now. */
  term: { ran: number; since: number | null } | null;
  /** The place of the record that the term has passed. */
  due: number | null;
  /** Whether a commit was made since. */
  committed: boolean;
}

export interface ModelState {
  /** What the log named, each from its place on: what fills thought's place, or that nothing does. */
  line: { readonly seq: number; readonly models: readonly ModelDeclared[] }[];
  /** Every model whose files the log names, a proposed one that was tried among them: what the backup holds. */
  named: string[];
  /** The bridge each channel was first named with (§6.6): it holds that place from there on. Absent where the state was kept before there were any. */
  bridges?: BridgeDeclared[];
  mindRuns: boolean;
  report: StandingReport | null;
  proposal: StandingProposal | null;
}

export const newModelState = (): ModelState => ({ line: [], named: [], mindRuns: true, report: null, proposal: null });

/** What the log names now; undefined where it has not said. */
export const modelsInForce = (s: ModelState): readonly ModelDeclared[] | undefined => s.line.at(-1)?.models;

/**
 * What the log named at a place: what a recovery to it brings back. Where the
 * place still stood empty then, the first model that filled it since.
 */
export function modelsAt(s: ModelState, place: number): readonly ModelDeclared[] | undefined {
  const then = s.line.filter((x) => x.seq < place).at(-1)?.models;
  return then !== undefined && then.length > 0 ? then : (s.line.find((x) => x.models.length > 0)?.models ?? then);
}

/** How long the proposed model has been tried. */
export const trialRan = (p: StandingProposal): number => (p.trial === null ? 0 : p.trial.ran + (p.trial.from !== null ? Math.max(0, p.trial.last - p.trial.from) : 0));
/** How long the term has run, at `now`. */
export const termRan = (p: StandingProposal, now: number): number => (p.term === null ? 0 : p.term.ran + (p.term.since !== null ? Math.max(0, now - p.term.since) : 0));

const agreedToReport = (r: StandingReport | null): boolean => r !== null && r.agent !== null && r.guardian !== null;
export const reportAgreed = (s: ModelState): boolean => agreedToReport(s.report);

const endStretch = (p: StandingProposal | null): void => {
  if (p?.trial == null) return;
  p.trial.ran = trialRan(p);
  p.trial.from = null;
};
const stopTerm = (p: StandingProposal | null, at: number): void => {
  if (p?.term == null) return;
  p.term.ran = termRan(p, at);
  p.term.since = null;
};
/** An agreement is of the person who gave it: where another stands, or none, the guardian's is gone, and what stood on it. */
const guardianGone = (s: ModelState): void => {
  if (s.report?.guardian != null) {
    s.report.guardian = null;
    s.proposal = null;
  }
};
/**
 * Why these bridges may not stand where the log named those (§9: what is said of a model holds for a bridge's), or null.
 * A channel the log showed with none may be given one, once. No replacement of a bridge is built, so none is open.
 */
export function bridgesChanged(s: ModelState, now: readonly BridgeDeclared[]): string | null {
  for (const was of s.bridges ?? []) {
    const here = now.find((b) => b.channel === was.channel);
    if (was.digest === undefined || here?.digest === was.digest) continue;
    return here === undefined
      ? `the log names a bridge at "${was.channel}" (${was.digest}), and none stands there`
      : `the log names the bridge at "${was.channel}" by ${was.digest}, and another stands there (${here.digest ?? "held to nothing"}): what was learned was learned of what that one made`;
  }
  return null;
}
const names = (s: ModelState, models: readonly Pick<ModelDeclared, "digest">[]): void => {
  for (const m of models) if (m.digest !== undefined && !s.named.includes(m.digest)) s.named.push(m.digest);
};

/** Read one record. */
export function readModelRecord(s: ModelState, seq: number, r: LogRecord): void {
  const p = s.proposal;
  switch (r.kind) {
    case "manifest":
    case "gap": {
      // A start says what runs. It changes what the log names only where nothing
      // stood there: another model comes by a replacement, or a recovery.
      if (r.models !== undefined) {
        const now = modelsInForce(s);
        if (now === undefined || (now.length === 0 && r.models.length > 0)) s.line.push({ seq, models: r.models });
        names(s, modelsInForce(s)!);
      }
      for (const b of r.bridges ?? []) if (!(s.bridges ??= []).some((x) => x.channel === b.channel)) s.bridges.push(b);
      names(s, s.bridges ?? []);
      if (r.kind === "gap") {
        endStretch(p);
        if (p?.term != null) {
          stopTerm(p, r.lastAt);
          if (s.mindRuns) p.term.since = r.startedAt;
        }
        const g = s.report?.guardian;
        if (g != null && (r.guardian === undefined || !isPerson(g, r.guardian))) guardianGone(s);
      }
      return;
    }
    case "taking-up":
    case "refused": {
      const g = s.report?.guardian;
      const same = g != null && (g.identity !== undefined && r.identity !== undefined ? g.identity === r.identity : g.publicKey === r.publicKey);
      if (g != null && same === (r.kind === "refused")) guardianGone(s);
      return;
    }
    case "part":
      if (r.part !== "mind" || r.running === s.mindRuns) return;
      s.mindRuns = r.running;
      if (r.running) {
        if (p?.term != null) p.term.since = r.t;
      } else {
        endStretch(p);
        stopTerm(p, r.t);
      }
      return;
    case "commit":
      if (p !== null && p.due !== null) p.committed = true;
      return;
    case "model-report":
      s.report = { seq, model: r.model, agent: r.by.agent !== undefined ? seq : null, guardian: r.by.guardian !== undefined ? { seq, publicKey: r.by.guardian.publicKey, identity: r.by.guardian.identity } : null };
      s.proposal = null;
      return;
    case "model-proposal":
      s.proposal = { seq, name: r.name, model: r.model, agent: null, guardian: null, trial: null, term: null, due: null, committed: false };
      return;
    case "model-answer": {
      const of = s.report?.seq === r.to ? s.report : p?.seq === r.to ? p : null;
      if (of === null) return;
      if (!r.agree) {
        // It closes what it is said to, and what stood on it.
        if (of === s.report) s.report = null;
        s.proposal = null;
        return;
      }
      if (r.by.agent !== undefined) of.agent = seq;
      if (r.by.guardian !== undefined) of.guardian = { seq, publicKey: r.by.guardian.publicKey, identity: r.by.guardian.identity };
      if (of === p && p.agent !== null && p.guardian !== null) p.term = { ran: 0, since: s.mindRuns ? r.t : null };
      return;
    }
    case "model-trial":
      if (p?.seq !== r.proposal) return;
      endStretch(p);
      p.trial = { ran: p.trial?.ran ?? 0, from: r.t, last: r.t };
      if (!s.named.includes(r.model)) s.named.push(r.model);
      return;
    case "model-tried":
      if (p?.seq !== r.proposal || p.trial === null) return;
      if (p.trial.from === null) p.trial.from = r.t;
      p.trial.last = r.t;
      return;
    case "model-due":
      if (p?.seq !== r.proposal) return;
      p.due = seq;
      p.committed = false;
      return;
    case "model-replaced":
      s.line.push({ seq, models: [r.to] });
      names(s, [r.to]);
      s.report = null;
      s.proposal = null;
      return;
    case "recovery": {
      // The model of that place; and of the steps that stand, only those the line gone
      // back to had taken. One that fell since stays fallen: whoever wants it takes it anew.
      const then = modelsAt(s, r.place);
      if (then !== undefined) s.line.push({ seq, models: then });
      if (s.report !== null && s.report.seq >= r.place) s.report = null;
      const rep = s.report;
      if (rep !== null) {
        if (rep.agent !== null && rep.agent >= r.place) rep.agent = null;
        if (rep.guardian !== null && rep.guardian.seq >= r.place) rep.guardian = null;
      }
      if (p !== null && (!agreedToReport(rep) || p.seq >= r.place)) s.proposal = null;
      else if (p !== null) {
        // Its trial and its term begin again: how long each had run by then is not carried over.
        if (p.agent !== null && p.agent >= r.place) p.agent = null;
        if (p.guardian !== null && p.guardian.seq >= r.place) p.guardian = null;
        const both = p.agent !== null && p.guardian !== null;
        if (!both) p.trial = null;
        p.term = both ? { ran: 0, since: s.mindRuns ? r.t : null } : null;
        p.due = null;
        p.committed = false;
      }
      return;
    }
    default:
      return;
  }
}

/** What every record of the procedure's own is called: none of them is evidence that a model is broken. */
const OWN = /^model-/;

/**
 * What is wanting in the evidence of a report, or null: at least one thing that
 * can be looked at again without the word of either side, a record the log held
 * before, or something anyone can run and find the same. What it shows is not
 * weighed here: no measure of it is laid down, and both must judge it.
 */
export function evidenceDefect(e: unknown, size: number, kindAt: (seq: number) => string | undefined): string | null {
  const x = e as { records?: unknown; runs?: unknown } | null | undefined;
  if (x === null || typeof x !== "object") return "a report names its evidence";
  const records = x.records ?? [];
  const runs = x.runs ?? [];
  if (!Array.isArray(records) || !Array.isArray(runs)) return "its evidence is no list of records, nor of what can be run again";
  if (records.length + runs.length === 0) return "it names no evidence: records of the log by their place, or something anyone can run again and find the same";
  for (const n of records) {
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) >= size) return `its evidence names #${String(n)}, which the log did not hold before it`;
    if (OWN.test(kindAt(n as number) ?? "")) return `its evidence names #${String(n)}, a step of this procedure: what one side said is no evidence of what it says`;
  }
  for (const r of runs as { run?: unknown; gives?: unknown }[]) {
    if (r === null || typeof r !== "object" || typeof r.run !== "string" || r.run.trim() === "" || typeof r.gives !== "string" || r.gives.trim() === "") {
      return "what can be run again says how it is run, and what it gives";
    }
  }
  return null;
}
