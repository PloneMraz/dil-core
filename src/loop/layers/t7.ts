/**
 * T7 — Absence Registration (protocol §6.3; stage 4d).
 *
 * Registers absence (ABS-INV), and sets it beside what was expected (§6.4). Where a
 * return was, and it is no longer awaited, it is a mismatch: a NEGATIVE PredErr (observed = null, signed = "-").
 * Where silence was, it matches. Where nothing was, it does neither (Plone, 2026-12-23: a
 * mismatch is an answer that differs from what was expected, and silence is no mismatch
 * of itself). A region that never returns anything is a void field, handled by the
 * precondition gate, not here.
 *
 * What was expected of a thing is the rule's to say (`T5Output.missing`), and T7 expects
 * nothing on its behalf. A rule that does not say has what it last expected of the thing
 * go on standing: T7 accrues that (INV-5), from the time the thing has been seen
 * `minObservationsToExpect` times.
 *
 * ATTENTION (INV-7), and why it belongs here first. Without it, expectation is
 * FLAT: every entity ever seen is expected back every cycle, for ever. With one
 * entity that is invisible; with N entities of which one returns per cycle it is
 * N−1 false absences per cycle. Measured on a real host: 444 of 481 scars were
 * absences of that kind. The loop could not tell "fell silent" from "not being
 * attended to", because it had no notion of attending.
 *
 * The field supplies that notion. INV-7 already reaches every layer as
 * background — "the same datum under a different field integrates, appraises and
 * responds differently" — and this is the first layer to draw on it: the field's
 * `attentionGain` scales how long an entity stays expected after it was last
 * seen. Same accrued state, different field, different set of things demanded
 * back.
 *
 * WHAT ATTENTION MUST NOT DO. §8.2 defines pure Mode-A as a loop where "returns
 * do arrive" but the agent "lets the external returns go unregistered", and §8.4
 * adds that "a return becomes a datum only if it is registered". An attention
 * gate that suppressed returns would BE that failure — the mechanism of drift,
 * installed deliberately. So this gate touches only what is DEMANDED BACK. Every
 * return still arrives through T3, is still bound at T4, still meets its
 * expectation at T5, and is still registered. Attention lowers expectation; it
 * never lowers registration. Nothing is lost when an entity stops being
 * attended, so nothing needs accounting for.
 */

import { T7_ATTENTION_SPAN, T7_MIN_SEEN } from "../decisions.js";
import type { HoldsUnits, LayerSpec, Snapshottable } from "../layer.js";
import type { InfoUnit, ModField, StandingExpectation } from "../types.js";
import type { Missed } from "./silence.js";
import { INWARD, predictedUnit } from "./t5.js";
import { ALERTNESS, axis, castVotes, rising, share } from "../field.js";

export interface T7Input {
  /** This cycle's expectations (entity → predicted), used to update memory. `unforeseen`: there was none, and none goes on standing. */
  readonly expectations: readonly { readonly entity_id: string; readonly predicted: InfoUnit; readonly unforeseen?: boolean }[];
  /** Entities that actually returned this cycle. */
  readonly observed: ReadonlySet<string>;
  /**
   * True when no return is owed this cycle (v0.4.0 §6.5): the emission before it
   * did not reach the region, or the mind is stopped and nothing expects. "A
   * return that could not come is not an absence, and no scar is made of it."
   */
  readonly noReturnOwed?: boolean;
  /**
   * The channels that return of themselves, as the host declared them: while no
   * return is owed, an entity on one of these is still expected, and its silence
   * is still an absence. Absent: none is (the mind is stopped, or no host said).
   */
  readonly ofItself?: ReadonlySet<string>;
  /**
   * Entities the region reports PRESENT this cycle — able to return if they are
   * going to. An absence is registered only against these.
   *
   * Silence presupposes the chance to speak: an entity the region itself says is
   * not there is not silent, it is simply not there. `undefined` means the host
   * does not report presence, and the original behaviour holds exactly.
   *
   * This is host ingest, like T1's and T3's — not a meaning-channel read, so
   * INV-3 is not in play.
   */
  readonly present?: ReadonlySet<string>;
  /**
   * Entities that return only when asked — data recalled from the agent's own
   * store (§6.4 T3 query) — and were not asked for this cycle. A memory that
   * was not recalled is not silent: nothing called it. Driver-supplied; absent
   * means there are none.
   */
  readonly unasked?: ReadonlySet<string>;
  /**
   * The expectations whose wait has passed by this cycle (v0.4.0 §6.4, "An
   * expectation waits, and silence is an answer too"), from the driver; `returned`
   * where what one looked to came this cycle by its way. One whose return did
   * not come is an absence, unless silence is what it predicted.
   */
  readonly due?: readonly (StandingExpectation & { readonly returned: boolean })[];
  /**
   * The entities an expectation cast to wait stands for this cycle (v0.4.0
   * §6.4). "At most one expectation stands for an entity at a time": the cast is
   * that one, and what T7 remembers of the entity demands nothing beside it.
   */
  readonly awaited?: ReadonlySet<string>;
  /** What T5's rule expected of each thing that did not come (§6.4). Absent: it does not say, and what was last expected stands. */
  readonly missing?: readonly Missed[];
  /** The casts T5 compared a return with this cycle: they are met, not due. */
  readonly met?: readonly number[];
}

/**
 * A registered absence — a signed-negative PredErr that additionally names WHICH
 * entity fell silent and how many times it had been expected (`recurrence`). It is
 * still a PredErr (assignable everywhere one is used), enriched so a third party
 * can read the absent source's resistance per-source in the trace (the source's
 * "resistance reading" for absence, §8, cycle driver).
 */
export interface AbsenceReading {
  readonly entity_id: string;
  /** The channel the entity returned on, when it did (T3 types it into the unit). */
  readonly channel: string;
  /** How many times this entity had been expected (T7's `seen`). */
  readonly recurrence: number;
  readonly observed: null;
  readonly predicted: InfoUnit;
  readonly delta: number;
  readonly signed: "-";
  /** The cast whose wait passed with no return, by the place of its record; absent on an absence of what had been seen. */
  readonly cast?: number;
  /** Who owed the return, where the cast said. */
  readonly source?: string;
  /** True where the cast expected only that something return. */
  readonly any?: true;
}

export interface T7Output {
  readonly absences: readonly AbsenceReading[];
  /** The casts whose wait passed this cycle and are done with: an absence, or the silence they predicted. */
  readonly lapsed?: readonly number[];
  /** What did not come, where silence was what was expected of it: by the cast whose wait passed, or by what T5's rule said this cycle. */
  readonly foreseen?: readonly { readonly entity_id: string; readonly cast?: number }[];
  /** What did not come, and nothing was expected of it: neither matched nor failed. */
  readonly unforeseen?: readonly string[];
  /** What did not come, and is still waited for: what its coming was concluded from still stands, as T5's rule said this cycle. */
  readonly awaited?: readonly string[];
}

export interface T7Options {
  /** Times an entity must be seen before its absence is registered (default T7_MIN_SEEN). */
  readonly minObservationsToExpect?: number;
  /**
   * How many cycles an entity stays expected after it was last seen
   * (DECIDE@IMPL). Scaled by the field's `attentionGain`.
   *
   * Defaults to T7_ATTENTION_SPAN, "unbounded" — attend to everything, for
   * ever — so a host that declares no span behaves exactly as the reference
   * always did.
   */
  readonly attentionSpan?: number;
}

/** The field parameter that scales the attention span (INV-7, down-channel). */
export const ATTENTION_GAIN = "attentionGain";

/**
 * How wide attention is, read off the field (INV-7, down-channel): `alertness`,
 * the loop's disposition toward mismatch. The more alert, the longer an entity
 * stays demanded back after it was last seen; at NEUTRAL, the declared span.
 *
 * It reads a disposition, not facts. An earlier version composed the width from
 * what other layers reported — how many Others the loop held, how much of what
 * arrived was strange — which put what is read into the field, where only how to
 * read belongs (DIL-en-v7 §2: "how to read, never what is read"). Those layers
 * now vote on the disposition itself (loop/decisions.ts FIELD_WIRING).
 */
export function attentionWidth(field: ModField | undefined): number {
  return rising(axis(field, ALERTNESS));
}

interface ExpectState {
  predicted: InfoUnit;
  seen: number;
  /** The tick this entity was last seen at — its recency, and its salience. */
  lastSeen: number;
  /** Nothing was expected of it when it was. */
  unforeseen?: boolean;
}

/** The physical channel a unit arrived on (T3 types it into the content); "" when it says none. */
function channelOf(unit: InfoUnit): string {
  const content = unit.content as { channel?: unknown } | null;
  return content !== null && typeof content === "object" && typeof content.channel === "string" ? content.channel : "";
}

export function createT7(opts: T7Options = {}): LayerSpec<T7Input, T7Output> & Snapshottable & HoldsUnits {
  const minSeen = opts.minObservationsToExpect ?? T7_MIN_SEEN;
  const baseSpan = opts.attentionSpan ?? (T7_ATTENTION_SPAN === "unbounded" ? Number.POSITIVE_INFINITY : T7_ATTENTION_SPAN);
  const expected = new Map<string, ExpectState>();
  // T7 runs once per cycle, so its own call count IS a cycle clock. Accrued,
  // never loaded (INV-5).
  let tick = 0;

  return {
    index: 7,
    consumes: [5],
    inEffect: { T7_MIN_SEEN: minSeen, T7_ATTENTION_SPAN: Number.isFinite(baseSpan) ? baseSpan : "unbounded" },
    // §9 snapshot surface (recovery-only restore; see Snapshottable).
    snapshot: () => ({ expected: [...expected.entries()], tick }),
    restore(state: unknown): void {
      // A snapshot taken before attention existed carries no lastSeen. It
      // restores to 0 alongside a tick of 0, so the entity reads as freshly seen
      // and stays expected: recovery must not silently NARROW what the loop
      // expects. Dropping out of attention is earned by cycles passing, never
      // handed out by a restore.
      const s = state as {
        expected: [string, Omit<ExpectState, "lastSeen"> & { lastSeen?: number }][];
        tick?: number;
      };
      expected.clear();
      for (const [k, v] of s.expected) expected.set(k, { ...v, lastSeen: v.lastSeen ?? 0 });
      tick = s.tick ?? 0;
    },
    heldUnits: () => [...expected].map(([id, st]) => [id, [st.predicted]] as const),
    process(input, field: ModField, _emit, contribute): T7Output {
      tick += 1;
      // Accrue this cycle's expectations into memory.
      for (const e of input.expectations) {
        const st = expected.get(e.entity_id) ?? { predicted: e.predicted, seen: 0, lastSeen: tick };
        st.predicted = e.predicted;
        st.seen += 1;
        st.lastSeen = tick;
        st.unforeseen = e.unforeseen === true;
        expected.set(e.entity_id, st);
      }

      // The attention span in force this cycle: the declared span under the
      // field's gain (INV-7, read as read-only background; T7 never reaches up
      // into the field).
      // Nothing is owed: the agent's own hand was held, or nothing expects. No
      // absence is registered, and no vote cast on what was not asked — except
      // of what returns of itself, which the held hand did not silence.
      // An expectation cast to wait stands on its own: it was cast when an
      // action went out, or from what was taken in, and its wait has passed.
      const lapsed: number[] = [];
      const foreseen: { readonly entity_id: string; readonly cast?: number }[] = [];
      const unforeseen: string[] = [];
      const awaited: string[] = [];
      const waited: AbsenceReading[] = [];
      // Of the entities a cast demanded of the region: how many were owed now, and how many fell silent.
      let owed = 0;
      let missed = 0;
      for (const d of input.due ?? []) {
        if (input.met?.includes(d.id) || d.returned) continue;
        lapsed.push(d.id);
        const demanded = "entity" in d.of && !d.keeper;
        if (demanded) owed += 1;
        if (d.predicted === "none") {
          // Silence is what it predicted: it matched.
          if ("entity" in d.of) foreseen.push({ entity_id: d.of.entity, cast: d.id });
          continue;
        }
        if (demanded) missed += 1;
        const of = "entity" in d.of ? d.of.entity : `way:${d.of.way}`;
        waited.push({
          entity_id: of,
          channel: "",
          recurrence: 0,
          observed: null,
          predicted: predictedUnit(of, d.predicted, { boundLayer: 5, ref: `cast:${d.id}` }, 0),
          delta: 1,
          signed: "-",
          cast: d.id,
          ...(d.source !== undefined ? { source: d.source } : {}),
          ...(d.predicted === "any" ? { any: true as const } : {}),
        });
      }
      const done = () => ({ ...(lapsed.length > 0 ? { lapsed } : {}), ...(foreseen.length > 0 ? { foreseen } : {}), ...(unforeseen.length > 0 ? { unforeseen } : {}), ...(awaited.length > 0 ? { awaited } : {}) });
      if (input.noReturnOwed && input.ofItself === undefined) return { absences: waited, ...done() };
      // The span in force this cycle: the declared span, narrowed or widened by
      // what the field holds, and finally scaled by any explicit gain a host has
      // set. INV-7 down-channel — read as background, never written.
      const span = baseSpan * attentionWidth(field) * (field?.params[ATTENTION_GAIN] ?? 1);
      // Register absence for expected entities that did not return, naming which
      // entity fell silent and how many times it had been expected (recurrence),
      // so the absent source's resistance is readable per-source in the trace.
      const absences: AbsenceReading[] = [];
      let attended = 0;
      let stillWaited = false;
      const told = input.missing === undefined ? undefined : new Map(input.missing.map((m) => [m.of, m]));
      for (const [id, st] of expected) {
        if (st.seen < minSeen) continue;
        // The region says it is not there: not silent, just absent from the
        // region. Silence presupposes the chance to speak.
        if (input.present !== undefined && !input.present.has(id)) continue;
        // Recalled from the store and not asked for again: it had no chance to
        // speak, so its not-returning is no mismatch.
        if (input.unasked?.has(id)) continue;
        // Out of attention: the loop is no longer demanding this one back, so
        // its not-returning is not a mismatch. The return itself, if it comes,
        // is registered as it always was.
        if (tick - st.lastSeen > span) continue;
        // What came at the keeper's door — an opening of the store — is not
        // a return owed again, nor what moved the agent's hand once, nor what
        // the agent's own store sent back, whatever name T4 bound it to.
        if (INWARD.has(channelOf(st.predicted))) continue;
        // Its channel answers the agent's emissions, and none went out: it owes nothing.
        if (input.noReturnOwed && !input.ofItself!.has(channelOf(st.predicted))) continue;
        // A cast stands for it and it did not return: the cast says what its
        // silence is — awaited still, predicted, or an absence already counted.
        if (input.awaited?.has(id) && !input.observed.has(id)) {
          stillWaited = true;
          continue;
        }
        if (input.observed.has(id)) {
          attended += 1;
          continue;
        }
        const says = told === undefined ? (st.unforeseen === true ? undefined : { predicted: st.predicted }) : told.get(id);
        if (says === undefined || "unforeseen" in says) {
          unforeseen.push(id);
          continue;
        }
        if ("awaited" in says && says.awaited === true) {
          awaited.push(id);
          continue;
        }
        attended += 1;
        if (says.predicted === "none") {
          foreseen.push({ entity_id: id });
          continue;
        }

        absences.push({
          entity_id: id,
          channel: channelOf(st.predicted),
          recurrence: st.seen,
          observed: null, // the missing InfoUnit
          predicted: predictedUnit(id, says.predicted, { boundLayer: 5, ref: "the rule's" }, st.predicted.t, channelOf(st.predicted)),
          delta: 1,
          signed: "-", // absence is negative
          ...(says.predicted === "any" ? { any: true as const } : {}),
        });
      }
      // Its vote: how much of what the loop was attending to fell silent.
      castVotes(contribute, { [ALERTNESS]: share(absences.length + missed, attended + owed) });
      // That something returns is the least an action expects. Where something
      // more particular fell silent this cycle, that says it, and the least
      // one adds nothing to it.
      const least = (a: AbsenceReading): boolean => a.entity_id === "way:outside";
      // Nor does it stand against what the rule expected: of all it knows, that nothing would come.
      if (foreseen.length > 0 && absences.length + missed + unforeseen.length + awaited.length === 0 && !stillWaited) {
        for (const a of waited.filter(least)) foreseen.push({ entity_id: a.entity_id, cast: a.cast! });
        return { absences: waited.filter((a) => !least(a)), ...done() };
      }
      return { absences: [...absences, ...waited.filter((a) => !(least(a) && absences.length + missed > 0))], ...done() };
    },
    // INV-4: the predicted unit of each absence is an InfoUnit.
    infoUnits: (out) => out.absences.map((a) => a.predicted),
  };
}
