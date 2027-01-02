/**
 * The inspector — a READ-ONLY human-readable view of the store.
 *
 * Lets a person see what is in `[data]` and `[event]` when they access the
 * store, using the derived displayName projection (display-name.ts). It only
 * reads — it calls the stores' read methods (`entries()`, `all()`) and never
 * mutates — so inspecting can never alter the store or an `[event]` record.
 *
 * This renders to a string; the caller decides where to send it (stdout, a
 * file, a test). It is a standalone read-only view — a deployment or tool points
 * it at a live daemon's stores where an operator wants to look; the loop itself
 * never depends on it.
 */

import type { DataStore } from "./data-store.js";
import type { EventLog } from "./event-log.js";
import type { BridgeDeclared, ModelDeclared, ModelStepBy } from "./resist-event.js";
import { displayName, eventDisplayName } from "./display-name.js";

/** Render an epoch-ms timestamp as HH:mm:ss UTC (the wall-clock of the event). */
function clock(ts: number): string {
  const d = new Date(ts);
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

/** What a start names in thought's place (v0.4.1 §9); nothing on a log written before. */
function thinking(models: readonly ModelDeclared[] | undefined): string {
  if (models === undefined) return "";
  if (models.length === 0) return " · no model set up in thought's place";
  return models.map((m) => ` · thinks with ${m.name}, ${m.digest !== undefined ? `sha256 ${m.digest.slice(0, 12)}…` : "held to nothing"}`).join("");
}

/** The bridges of thought's a start names (v0.4.1 §6.6), where it has any. */
const bridged = (bridges: readonly BridgeDeclared[] = []): string =>
  bridges.map((b) => ` · bridge at ${b.channel}, ${b.digest !== undefined ? `sha256 ${b.digest.slice(0, 12)}…` : "held to nothing"}`).join("");

/** Who took a step of a model's replacement (v0.4.1 §9). */
const stepBy = (by: ModelStepBy): string =>
  by.guardian !== undefined ? `the guardian ${by.guardian.name}, its identity checked (${by.guardian.checked})` : `the agent (c${by.agent?.cycle ?? "-"}, built from ${by.agent?.builtFrom.join(",") || "-"})`;

/** A short, safe one-line preview of an arbitrary payload value. */
function preview(value: unknown, max = 40): string {
  let s: string;
  if (typeof value === "string") {
    s = value;
  } else {
    try {
      s = JSON.stringify(value) ?? String(value);
    } catch {
      s = String(value);
    }
  }
  s = s.replace(/\s+/g, " ");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Render the `[data]` store: one line per datum, with its derived name. */
export function inspectData(store: DataStore): string {
  const entries = store.entries();
  const lines = entries.map(
    ([id, d]) => `  ${id}  ${displayName(d)}  payload=${preview(d.payload)}`,
  );
  return [`[data] — ${entries.length} item(s)`, ...lines].join("\n");
}

/** Render the `[event]` log: one line per activity/scar (the datum's diary). */
export function inspectEventLog(log: Pick<EventLog, "all">): string {
  const records = log.all();
  const lines = records.map((r, i) => {
    if (r.kind === "scar") {
      return `  #${i}  ${eventDisplayName(r)}  ${preview(r.event.expected)}→${preview(r.event.received)}`;
    }
    if (r.kind === "commit" || r.kind === "recovery") {
      return `  #${i}  [${r.kind}] restore point ${r.restorePoint.slice(0, 12)}… at place ${r.place} (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "opening") {
      return `  #${i}  [opening] to ${r.reader}, to ${r.may}, by ${r.way}, from ${clock(r.from)} until ${clock(r.until)}${r.ends !== undefined ? " (ending the one before)" : ""} ${clock(r.t)}`;
    }
    if (r.kind === "delegation") {
      return `  #${i}  [delegation] ${r.withdrawn ? "withdrawn from" : "named"} ${r.name}: ${r.may.join(", ") || "-"}${r.withdrawn ? (r.ends !== undefined ? `, ending ${r.ends.length} opening(s) made under it` : "") : ", awaiting its confirmation"} (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "delegate-answer") {
      const what = r.answer === "confirm" ? "confirms" : r.answer === "decline" ? "declines" : "gives up";
      return `  #${i}  [delegate-answer] ${r.name} ${what} the naming #${r.naming}${r.identity !== undefined ? `, its identity anchored (${r.identity.method})` : ""}${r.checked !== undefined ? `, shown and checked (${r.checked})` : ""}${r.ends !== undefined ? `, ending ${r.ends.length} opening(s) made under the delegation that ended` : ""}, signed at ${clock(r.signed)} ${clock(r.t)}`;
    }
    if (r.kind === "objection") {
      return `  #${i}  [objection] the guardian ${r.by} objects to the naming #${r.naming} of ${r.delegate}${r.word !== undefined ? ` (its word: ${JSON.stringify(r.word.slice(0, 80))}${r.word.length > 80 ? "…" : ""})` : ""}, signed at ${clock(r.signed)} ${clock(r.t)}`;
    }
    if (r.kind === "archive") {
      return `  #${i}  [archive] ${r.segment} → ${r.archive}, records #${r.from}–#${r.to - 1} ${clock(r.t)}`;
    }
    if (r.kind === "together") {
      return `  #${i}  [together] ${r.count} key(s) open the backup together (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "notice") {
      return `  #${i}  [notice] recovery to ${r.order.order.restorePoint.slice(0, 12)}… announced by ${r.signers.join(", ")}: ${r.order.order.reason} ${clock(r.t)}`;
    }
    if (r.kind === "hold") {
      return `  #${i}  [hold] the agent holds recovery ${r.digest.slice(0, 12)}… until ${clock(r.until)} (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "refusal") {
      return `  #${i}  [refusal] the agent refuses its guardian ${r.name}, to take effect at ${clock(r.effective)} (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "refused") {
      return `  #${i}  [refused] ${r.name} is guardian no more: its privileges withdrawn${r.epoch !== undefined ? `, the store's key at epoch ${r.epoch}` : ""} ${clock(r.t)}`;
    }
    if (r.kind === "taking-up") {
      return `  #${i}  [taking-up] ${r.name} takes the guardian's position up: the past is closed to it for ${r.term} ms of the loop running${r.epoch !== undefined ? `, the store's key at epoch ${r.epoch}` : ""} ${clock(r.t)}`;
    }
    if (r.kind === "turned-away") {
      return `  #${i}  [turned-away] at the keeper's door, before the loop ran: ${r.what} from ${r.by} (unchecked): ${r.why} ${clock(r.t)}`;
    }
    if (r.kind === "settled") {
      return `  #${i}  [settled] ${r.name} stands as guardian (#${r.takingUp}): its term passed, the loop having run ${r.ran} ms, and the agent did not refuse it ${clock(r.t)}`;
    }
    if (r.kind === "refusal-withdrawn") {
      return `  #${i}  [refusal-withdrawn] the agent withdrew its refusal of ${r.name} (#${r.refusal}) before it took effect (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "reacceptance") {
      return `  #${i}  [reacceptance] the agent takes ${r.name} back as its guardian (#${r.refused}), its acceptance signed at ${clock(r.accepted)} (c${r.cycle}) ${clock(r.t)}`;
    }
    if (r.kind === "withdrawal") {
      return `  #${i}  [withdrawal] recovery ${r.digest.slice(0, 12)}… withdrawn by ${r.by.join(", ")} ${clock(r.t)}`;
    }
    if (r.kind === "part") {
      return `  #${i}  [part] ${r.part} ${r.running ? "runs" : "stopped"} from cycle ${r.cycle} ${clock(r.t)}`;
    }
    if (r.kind === "gap") {
      return `  #${i}  [gap] the loop did not run from ${clock(r.lastAt)} to ${clock(r.startedAt)}${thinking(r.models)}${bridged(r.bridges)}`;
    }
    if (r.kind === "model-report") {
      const on = [...r.evidence.records.map((n) => `#${n}`), ...(r.evidence.runs ?? []).map((x) => `run ${JSON.stringify(preview(x.run))} gives ${JSON.stringify(preview(x.gives))}`)].join(", ");
      return `  #${i}  [model-report] the model sha256 ${r.model.slice(0, 12)}… reported broken by ${stepBy(r.by)}, on ${on}${r.says !== undefined ? ` (its word: ${JSON.stringify(preview(r.says, 80))})` : ""} ${clock(r.t)}`;
    }
    if (r.kind === "model-answer") {
      return `  #${i}  [model-answer] ${stepBy(r.by)} ${r.agree ? "agrees" : "does not agree"} to #${r.to} (sha256 ${r.model.slice(0, 12)}…) ${clock(r.t)}`;
    }
    if (r.kind === "model-proposal") {
      return `  #${i}  [model-proposal] ${r.name}, sha256 ${r.model.slice(0, 12)}…, proposed on the report #${r.report} by ${stepBy(r.by)}; its training data: ${preview(r.training, 80)} ${clock(r.t)}`;
    }
    if (r.kind === "model-trial") {
      return `  #${i}  [model-trial] the model proposed at #${r.proposal} stands beside the one in place ${clock(r.t)}`;
    }
    if (r.kind === "model-tried") {
      return `  #${i}  [model-tried] the model proposed at #${r.proposal} answered ${r.answers.length} time(s) in cycle ${r.cycle}; nothing of it was acted on: ${preview(r.answers, 80)} ${clock(r.t)}`;
    }
    if (r.kind === "model-due") {
      return `  #${i}  [model-due] the term of the replacement #${r.proposal} has passed, the loop having run ${r.ran} ms ${clock(r.t)}`;
    }
    if (r.kind === "model-replaced") {
      return `  #${i}  [model-replaced] ${r.to.name}, sha256 ${r.to.digest?.slice(0, 12)}…, stands in the place of sha256 ${r.from.slice(0, 12)}…, by the report #${r.report}, the proposal #${r.proposal} and the agreements #${r.agreed.broken.agent}, #${r.agreed.broken.guardian}, #${r.agreed.replace.agent}, #${r.agreed.replace.guardian} ${clock(r.t)}`;
    }
    if (r.kind === "law") {
      return `  #${i}  [law] judged by protocol ${r.protocol} (schema ${r.schemaVersion}) from here on, by ${r.from} before ${clock(r.t)}`;
    }
    if (r.kind === "manifest") {
      return `  #${i}  [manifest] protocol=${r.protocol} schema=${r.schemaVersion} · DECIDE@IMPL: ${Object.keys(r.decisions).join(", ")} ${clock(r.t)}${thinking(r.models)}${bridged(r.bridges)}`;
    }
    switch (r.activityKind) {
      case "cycle-seal":
        return `  #${i}  ${displayName(r.datum)}_[cycle-seal]  cycle=${r.activity.cycle} flow=${r.activity.flow} observed=${r.activity.observed.join(",") || "-"} scars=${r.activity.scars}${r.activity.passedOver !== undefined ? ` not thought on=${r.activity.passedOver.map((p) => p.of ?? p.entity).join(",")}` : ""}${r.activity.takenUp !== undefined ? ` thought on after waiting=${r.activity.takenUp.map((x) => x.of).join(",")}` : ""}${r.activity.changes !== undefined ? ` changes=${r.activity.changes.map((c) => `${c.id}${c.datum !== undefined ? ` ${preview(c.value)}` : ""}:${c.agency}`).join(",")}` : ""}`;
      case "layer-exit":
        return `  #${i}  [layer-exit] ${r.datumId} @T${r.layer} (c${r.cycleMark}) ${clock(r.t)}`;
      case "provenance":
        return `  #${i}  [provenance] ${r.datumId} ${r.from}→${r.to} (c${r.cycleMark}) ${clock(r.t)}`;
      case "emission":
        return `  #${i}  [emission] ${r.datumId} @T${r.issuingLayer} ${r.register} ${preview(r.action)} (c${r.cycleMark}) ${clock(r.t)}`;
      case "revision":
        return `  #${i}  [revision] ${r.datumId} @T${r.issuingLayer}${r.changes !== undefined ? ` ${r.changes.length} part(s) changed` : ""} (c${r.cycleMark}) ${clock(r.t)}`;
      case "reaction":
        return `  #${i}  [reaction] ${r.datumId} the substrate, by ${r.faculty}${r.declared ? "" : " (not declared)"}${r.via !== undefined ? ` via ${r.via}` : ""}: ${preview(r.action)} (c${r.cycleMark}) ${clock(r.t)}`;
      case "recording":
        return `  #${i}  [recording] ${r.datumId} what ${r.organ} took in at ${clock(r.takenAt)}, sha256 ${r.digest.slice(0, 12)}… (c${r.cycleMark}) ${clock(r.t)}`;
      case "conversion":
        return `  #${i}  [conversion] ${r.datumId} made by ${r.converter}${r.declared ? "" : " (not declared)"} from ${typeof r.from === "string" ? r.from : `a recording of ${r.from.organ}, not kept`} (c${r.cycleMark}) ${clock(r.t)}`;
      case "cast":
        return `  #${i}  [cast] ${r.datumId} expects ${typeof r.predicted === "string" ? r.predicted : preview(r.predicted)} of ${r.of} within ${r.wait.cycles !== undefined ? `${r.wait.cycles} cycle(s)` : `${r.wait.ms} ms`}${r.emission !== undefined ? `, born with #${r.emission}` : ""}${r.revises !== undefined ? `, revising #${r.revises}` : ""} (c${r.cycleMark}) ${clock(r.t)}`;
      case "exchange":
        return `  #${i}  [exchange] ${r.datumId} @T${r.issuingLayer} with ${r.model ?? "a model"} at ${r.to}${r.via !== undefined ? ` via ${r.via}` : ""}: ${preview(r.sent)} → ${preview(r.returned)} (c${r.cycleMark}) ${clock(r.t)}`;
      case "entry":
        return `  #${i}  [entry] ${r.datumId} ${displayName(r.datum)} payload=${preview(r.datum.payload)} (c${r.cycleMark ?? "-"}) ${clock(r.t)}`;
      case "read":
        return `  #${i}  [read] ${r.datumId} @T${r.issuingLayer} ${r.purpose}: ${r.read.join(",") || "-"}${(r.sought ?? []).map((s) => ` by ${JSON.stringify(s.tags)}${s.cycles !== undefined ? ` of cycles ${s.cycles.from ?? 0}–${s.cycles.to ?? "the last"}` : ""}`).join("")} (c${r.cycleMark}) ${clock(r.t)}`;
      case "read-record":
        return `  #${i}  [read-record] ${r.datumId} @T${r.issuingLayer} ${r.purpose}: ${r.records.map((n) => `#${n}`).join(",") || "-"} (c${r.cycleMark}) ${clock(r.t)}`;
      case "crystallization":
        return `  #${i}  [crystallization] ${r.datumId} self|env (c${r.cycleMark}) ${clock(r.t)}`;
      case "expectation":
        return `  #${i}  [expectation] ${r.entity} conf=${r.confidence.toFixed(2)} rec=${r.recurrence} err=${r.delta}${r.unforeseen === true ? " unforeseen" : ""}${r.silence === true ? (r.unforeseen === true ? " silence" : r.awaited === true ? " silence, still waited for" : " silence, as foreseen") : ""}${r.unconcluded !== undefined ? ` (${r.unconcluded.join(",")} had spoken, and nothing was concluded)` : ""} (c${r.cycleMark}) ${clock(r.t)}`;
      case "resistance-reading":
        return `  #${i}  [resistance-reading] ${r.source}/${r.entity} ${r.mismatchKind} rec=${r.recurrence} err=${r.delta}${r.signed} (c${r.cycleMark}) ${clock(r.t)}`;
    }
  });
  return [`[event-log] — ${records.length} record(s)`, ...lines].join("\n");
}
