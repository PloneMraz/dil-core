/**
 * What a sense organ recorded, and what was made of it (protocol v0.4.1 §4).
 *
 * "A sense organ gives a *recording*: the first form in which the host holds
 * what that organ took in. … Whatever changes its form before the mind reads it
 * makes a *conversion*." A host whose signal is not what its organ took in says
 * so with the signal (`Signal.taken`), and the driver records the two apart, each
 * a datum that enters through the tagging-gate. What T1 reads is the last thing
 * made: the recording itself, and what was made on the way, are in the store and
 * do not run the layers; they return only when asked for, as any memory does.
 *
 * Whether a signal is a conversion only the host can say. One it passes off as
 * what its organ took in is recorded as that, and nothing in the log shows it.
 */

import type { HostDatum } from "../store/tagging-gate.js";
import { payloadDigest } from "../store/content-diff.js";
import type { UnkeptRecording } from "../store/resist-event.js";
import type { Signal } from "./types.js";
import { SAYS_LONGEST } from "./decisions.js";

/** The open tag that says which of the two a datum is. The driver sets it; no admission policy does. */
export const INTAKE_TAG = "intake";

/** What form a value has, seen without interpreting it. */
export function formatOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

/**
 * What a return says of itself, for it to be found again by: of what thing it is, and
 * what it says of it, where it names them and that is no longer than a tag is
 * (`SAYS_LONGEST`). A tag is for finding; what the return holds is in the datum.
 */
export function toldOf(payload: unknown): { readonly about?: string; readonly says?: string } {
  if (payload === null || typeof payload !== "object") return {};
  const { entity, value } = payload as { entity?: unknown; value?: unknown };
  const says = value === undefined ? undefined : typeof value === "string" ? value : JSON.stringify(value);
  return {
    ...(typeof entity === "string" && entity.length > 0 ? { about: entity } : {}),
    ...(says !== undefined && says.length > 0 && says.length <= SAYS_LONGEST ? { says } : {}),
  };
}

/** What is wrong with how the host says a signal was taken in, or null. */
export function takenDefect(signal: Signal): string | null {
  const taken = signal.taken;
  if (taken === undefined) return null;
  const { recording: r, conversions } = taken;
  if (typeof r?.organ !== "string" || r.organ.length === 0) return "a recording names no organ";
  if (typeof r.t !== "number") return `the recording of ${r.organ} does not say when it was taken in`;
  if (!Array.isArray(conversions)) return `the recording of ${r.organ} does not say what was made of it`;
  if (conversions.some((c) => typeof c?.by !== "string" || c.by.length === 0)) return `a conversion of what ${r.organ} recorded names no converter`;
  if (conversions.length === 0) {
    return r.content !== undefined || r.digest !== undefined ? `the recording of ${r.organ} is what the signal carries: it is not given a second time` : null;
  }
  if ((r.content === undefined) === (r.digest === undefined)) return `the recording of ${r.organ} comes with its content, or, where it is not kept, with its digest: one of the two`;
  if (r.digest !== undefined && !/^[0-9a-f]{64}$/.test(r.digest)) return `the recording of ${r.organ} was not kept, and its digest is no sha256`;
  if (conversions.slice(0, -1).some((c) => c.content === undefined)) return `a conversion of what ${r.organ} recorded was read by the next converter and is not given`;
  if (conversions.at(-1)!.content !== undefined) return `the last conversion of what ${r.organ} recorded is what the signal carries: it is not given a second time`;
  return null;
}

/** One datum a signal enters as, with what the log says of it besides its entry. */
export interface TakenDatum {
  readonly id: string;
  readonly datum: HostDatum;
  readonly said:
    | { readonly kind: "recording"; readonly organ: string; readonly takenAt: number; readonly digest: string }
    | { readonly kind: "conversion"; readonly from: string | UnkeptRecording; readonly converter: string };
}

/**
 * The data a signal enters as, in the order they were made: the recording where
 * it is kept, each conversion, and last what the signal carries, under `signalId`
 * and as the admission policy describes it (`arrival`). `place` names the signal
 * in its cycle. The signal's `taken` is sound (`takenDefect`).
 */
export function takenApart(signal: Signal, arrival: HostDatum, signalId: string, place: string): readonly TakenDatum[] {
  const { recording: r, conversions } = signal.taken!;
  const tagged = (as: "recording" | "conversion", datum: HostDatum): HostDatum => ({ ...datum, open: { ...datum.open, [INTAKE_TAG]: as } });
  const made = (payload: unknown, source: string): HostDatum => ({
    payload,
    admittingLayer: arrival.admittingLayer,
    open: { domain: arrival.open.domain, source, format: formatOf(payload) },
  });
  const recorded = (id: string, datum: HostDatum): TakenDatum => ({
    id, datum: tagged("recording", datum),
    said: { kind: "recording", organ: r.organ, takenAt: r.t, digest: payloadDigest(datum.payload) },
  });
  if (conversions.length === 0) return [recorded(signalId, arrival)];

  const out: TakenDatum[] = [];
  let from: string | UnkeptRecording;
  if (r.content !== undefined) {
    from = `recording-${place}`;
    out.push(recorded(from, made(r.content, r.organ)));
  } else {
    from = { organ: r.organ, takenAt: r.t, digest: r.digest!, kept: false };
  }
  conversions.forEach((c, k) => {
    const last = k === conversions.length - 1;
    const id = last ? signalId : `conversion-${place}-${k}`;
    out.push({
      id, datum: tagged("conversion", last ? arrival : made(c.content, signal.source_id)),
      said: { kind: "conversion", from, converter: c.by },
    });
    from = id;
  });
  return out;
}
