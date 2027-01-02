/**
 * Another model tried beside the one in place (protocol v0.4.1 §9, "Replacing
 * the model", step 3): "it is given what that one is given, what it answers is
 * recorded as a trial's, and nothing it answers is expected, written to `[data]`
 * or commanded. The mind goes on thinking with the model in place."
 *
 * It is asked after the one in place, of the same arrival, with copies of what
 * that one was handed: it can change nothing the other holds. The roads a rule
 * has outward are here only written down. So it is given what memory answers to
 * the model in place, and not what it would have asked itself; and what it asked
 * to be written it does not find in the store. Its views of the store are its
 * own, and what it reads is recorded as the trial's, not the mind's. Where it
 * fails, that is its answer, and the cycle goes on.
 *
 * WHAT THIS DOES NOT REACH. It runs in the same process, with the powers the
 * host has, from the first moment of its trial: code that means harm does not
 * wait to be agreed to. Whoever loads it to be tried sees to what it is.
 */

import type { InfoUnit, ModField, Predicted } from "../types.js";
import type { BodyWord } from "../acts.js";
import type { Missed, Silence, SilenceMeans } from "./silence.js";
import type { EffectorDeclared } from "../../store/resist-event.js";
import type { Cast, Exchange, PredictRule, RecordView, StoreView, WriteRequest } from "./t5.js";

/** What the model on trial answered, asked of one arrival, of what fell silent, or of what did not come. */
export interface TrialAnswer {
  /** The entity that returned; or those that did not. */
  readonly of: string | readonly string[];
  /** The place of the record of each silence, where it was of those. */
  readonly silences?: readonly number[];
  /** What it expected, as the content of the unit it gave; `none`, that it would not come; of several that did not come, one for each; `{ unforeseen: true }` where nothing it holds said what would come, or, with `unconcluded`, where something did and it came to no conclusion to expect by. */
  readonly expects?: unknown;
  /** What it asked of the store, and what it would have written, commanded and cast to wait. */
  readonly asks?: readonly unknown[];
  readonly writes?: readonly unknown[];
  readonly tests?: readonly unknown[];
  readonly casts?: readonly unknown[];
  /** What it sent another model inside the host, and what came back. */
  readonly exchanges?: readonly Exchange[];
  /** Why it gave no answer, where it failed. */
  readonly failed?: string;
}

/** The views of the store the driver opens for it, for the cycle. */
export interface TrialViews {
  readonly view?: StoreView;
  readonly record?: RecordView;
}

/** What the log can hold of a thing: itself, as JSON gives it back. */
const plain = (x: unknown): unknown => {
  try {
    const text = JSON.stringify(x);
    return text === undefined ? null : (JSON.parse(text) as unknown);
  } catch {
    return `not to be written down: ${String(x)}`;
  }
};

/** Ask it once. `ask` is handed the copies and the roads; what came down them is returned. */
function asked(
  of: Pick<TrialAnswer, "of" | "silences">,
  views: TrialViews,
  ask: (means: Means) => ReturnType<PredictRule> | readonly Missed[] | void,
): TrialAnswer {
  const asks: unknown[] = [];
  const writes: unknown[] = [];
  const tests: unknown[] = [];
  const casts: unknown[] = [];
  const exchanges: Exchange[] = [];
  // A copy of a unit stands for the unit it was made of, once in a call however often it is met.
  const copies = new Map<InfoUnit, InfoUnit>();
  const unitOf = new Map<InfoUnit, InfoUnit>();
  const copy = (u: InfoUnit): InfoUnit => {
    let c = copies.get(u);
    if (c === undefined) {
      c = structuredClone(u);
      copies.set(u, c);
      unitOf.set(c, u);
    }
    return c;
  };
  const { view, record } = views;
  const idOf = (u: InfoUnit): string | undefined => view?.idOf(unitOf.get(u) ?? u);
  const ids = (xs: readonly (InfoUnit | string)[] | undefined): readonly string[] | undefined =>
    Array.isArray(xs) ? (xs as readonly (InfoUnit | string)[]).map((x) => (typeof x === "string" ? x : (idOf(x) ?? "a unit of no datum"))) : undefined;
  const means: Means = {
    copy,
    contribute: () => undefined,
    ask: (cue) => void asks.push(plain(cue)),
    write: (w: WriteRequest) => void writes.push(plain({ ...w, builtFrom: ids(w.builtFrom) })),
    test: (action) => void tests.push(plain(action)),
    said: (e) => void exchanges.push(plain(e) as Exchange),
    expect: (c: Cast) =>
      void casts.push(plain({ ...c, predicted: contentOf(c.predicted), heldBy: ids(c.heldBy), builtFrom: ids(c.builtFrom) })),
    passOver: () => undefined,
    takeUp: () => undefined,
    ...(view !== undefined
      ? {
          read: {
            read: (id, purpose) => structuredClone(view.read(id, purpose)),
            find: (...a) => structuredClone(view.find(...a)),
            idOf,
          },
        }
      : {}),
    ...(record !== undefined
      ? {
          record: {
            before: record.before,
            scan: record.scan,
            recent: (...a) => structuredClone(record.recent(...a)),
            about: (...a) => structuredClone(record.about(...a)),
            scars: (...a) => structuredClone(record.scars(...a)),
            cycles: (...a) => structuredClone(record.cycles(...a)),
          },
        }
      : {}),
  };
  const answer = (more: Partial<TrialAnswer>): TrialAnswer => ({
    ...of,
    ...more,
    ...(asks.length > 0 ? { asks } : {}),
    ...(writes.length > 0 ? { writes } : {}),
    ...(tests.length > 0 ? { tests } : {}),
    ...(casts.length > 0 ? { casts } : {}),
    ...(exchanges.length > 0 ? { exchanges } : {}),
  });
  try {
    const out = ask(means);
    if (out === undefined) return answer({});
    if (Array.isArray(out)) return answer({ expects: (out as readonly Missed[]).map(saidOf) });
    return answer({ expects: saidOf(out as Exclude<typeof out, readonly Missed[]>) });
  } catch (err) {
    return answer({ failed: err instanceof Error ? err.message : String(err) });
  }
}

type RuleArgs = Parameters<PredictRule>;
interface Means {
  readonly copy: (u: InfoUnit) => InfoUnit;
  readonly contribute: RuleArgs[3];
  readonly ask: RuleArgs[4];
  readonly write: RuleArgs[5];
  readonly test: NonNullable<RuleArgs[6]>;
  readonly read?: StoreView;
  readonly record?: RecordView;
  readonly said: NonNullable<RuleArgs[10]>;
  readonly expect: NonNullable<RuleArgs[11]>;
  readonly passOver: NonNullable<RuleArgs[13]>;
  readonly takeUp: NonNullable<RuleArgs[14]>;
}

const contentOf = (p: Predicted): unknown => (typeof p === "string" ? p : p.content);
/** What it said it expected, as the log holds it. */
const saidOf = (out: ReturnType<PredictRule> | Missed): unknown =>
  "unforeseen" in out ? { unforeseen: true, ...(out.unconcluded !== undefined ? { unconcluded: [...out.unconcluded] } : {}) } : "awaited" in out && out.awaited === true ? { awaited: true } : plain(contentOf("predicted" in out ? out.predicted : out));

/** Ask it of an arrival, as T5 asked the rule in place. */
export function tryArrival(
  rule: PredictRule,
  entityId: string,
  window: readonly InfoUnit[],
  observed: InfoUnit,
  field: ModField,
  stood: Predicted | undefined,
  views: TrialViews,
  effectors?: readonly EffectorDeclared[],
  body?: BodyWord,
): TrialAnswer {
  return asked({ of: entityId }, views, (m) =>
    rule(
      entityId, window.map(m.copy), m.copy(observed), m.contribute, m.ask, m.write, m.test, structuredClone(field), m.read, m.record, m.said, m.expect,
      typeof stood === "object" ? m.copy(stood) : stood, m.passOver, m.takeUp, structuredClone(effectors), structuredClone(body),
    ),
  );
}

/** The roads of one that is told of silence, and of what it is asked at the end of a cycle's arrivals. */
function silenceMeans(m: Means, window: (entityId: string) => readonly InfoUnit[], field: ModField, effectors: readonly EffectorDeclared[] | undefined, body: BodyWord | undefined): SilenceMeans {
  return {
    contribute: m.contribute, ask: m.ask, write: m.write, test: m.test, field: structuredClone(field), said: m.said, expect: m.expect, passOver: m.passOver, takeUp: m.takeUp,
    ...(effectors !== undefined ? { effectors: structuredClone(effectors) } : {}),
    ...(body !== undefined ? { body: structuredClone(body) } : {}),
    ...(m.read !== undefined ? { read: m.read } : {}),
    ...(m.record !== undefined ? { record: m.record } : {}),
    window: (entityId) => window(entityId).map(m.copy),
  };
}

/** Ask it what it expected of each thing that did not come; null: there is none, or it does not say. */
export function tryMissing(
  rule: PredictRule,
  missing: ReadonlySet<string>,
  window: (entityId: string) => readonly InfoUnit[],
  field: ModField,
  views: TrialViews,
  effectors?: readonly EffectorDeclared[],
  body?: BodyWord,
): TrialAnswer | null {
  const says = rule.ofMissing;
  if (says === undefined || missing.size === 0) return null;
  const of = [...missing];
  return asked({ of }, views, (m) => {
    const told = says(new Set(missing), silenceMeans(m, window, field, effectors, body));
    return told && of.map((x): Missed => told.find((t) => t.of === x) ?? { of: x, unforeseen: true });
  });
}

/** Let it think when the cycle's arrivals are over, as the rule in place does (`onClose`); null: it does not, or did nothing by it. */
export function tryClosing(
  rule: PredictRule,
  window: (entityId: string) => readonly InfoUnit[],
  field: ModField,
  views: TrialViews,
  effectors?: readonly EffectorDeclared[],
  body?: BodyWord,
): TrialAnswer | null {
  const close = rule.onClose;
  if (close === undefined) return null;
  const answer = asked({ of: [] }, views, (m) => void close(silenceMeans(m, window, field, effectors, body)));
  return Object.keys(answer).length > 1 ? answer : null;
}

/** Tell it what the cycle before found silent, where it hears silences. */
export function trySilences(
  rule: PredictRule,
  silences: readonly Silence[],
  window: (entityId: string) => readonly InfoUnit[],
  field: ModField,
  views: TrialViews,
  effectors?: readonly EffectorDeclared[],
  body?: BodyWord,
): TrialAnswer | null {
  const hear = rule.onSilence;
  if (hear === undefined || silences.length === 0) return null;
  return asked({ of: silences.map((s) => s.entity_id), silences: silences.map((s) => s.scar) }, views, (m) =>
    hear(
      silences.map((s) => (s.predicted !== undefined ? { ...s, predicted: m.copy(s.predicted) } : { ...s })),
      silenceMeans(m, window, field, effectors, body),
    ),
  );
}
