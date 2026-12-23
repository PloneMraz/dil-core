/**
 * The precondition gate — checked before the loop starts (CONTEXT.md §6).
 *
 * Before the loop starts, the host is checked against the conditions the
 * protocol sets for it (§4). If the host does not meet them → a *clean
 * non-start*: report the reason, do nothing further. Not a half-running
 * degraded DIL. A loop over a host that cannot return is no loop.
 *
 * Every check here is static — answerable purely by reading the host
 * declaration, before the loop runs. The gate evaluates all conditions (so the
 * report is complete) and then decides: pass all → qualify; fail any →
 * non-start.
 *
 * This module is intentionally independent of the loop, the store, and the
 * invariants (build order, AGENTS.md §"Build order" step 1).
 */

import type { HostDeclaration } from "../host/declaration.js";
import { PROBE_NONCE_PREFIX } from "./decisions.js";
import { guardianDefect } from "../runtime/rights.js";

/** The seven structural conditions of protocol §4. */
export type ConditionId = "E1" | "E2" | "E3" | "E4" | "P_a" | "P_b" | "P_c" | "OUT" | "GUARD";

/**
 * How a condition's verdict was reached (precondition/decisions.ts):
 * `probed` — the gate exercised a host-declared handle and observed the result;
 * `declared` — the gate read the host's declaration (the designed mechanism of
 * declaration; graded honestly rather than dressed up as a measurement).
 */
export type ConditionBasis = "declared" | "probed";

export interface ConditionResult {
  readonly id: ConditionId;
  readonly passed: boolean;
  /** How this verdict was reached. */
  readonly basis: ConditionBasis;
  /** Human-readable account of why this condition passed or failed. */
  readonly detail: string;
}

export type GateResult =
  | {
      readonly outcome: "qualify";
      readonly checks: readonly ConditionResult[];
    }
  | {
      readonly outcome: "non-start";
      readonly checks: readonly ConditionResult[];
      readonly failed: readonly ConditionId[];
      readonly reason: string;
    };

/** A per-run nonce so a stale value or an echoing handle cannot fake a pass. */
function probeNonce(): string {
  return `${PROBE_NONCE_PREFIX}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
}

/** E1 — Differentiability. */
function checkE1(host: HostDeclaration): ConditionResult {
  const passed = host.boundary.present;
  return {
    id: "E1",
    passed,
    basis: "declared",
    detail: passed
      ? "boundary present: an internal/external distinction can be drawn"
      : "no boundary: nothing affords an internal/external distinction",
  };
}

/**
 * E2 — Interaction. At least one channel can return something other than
 * silence. Zero channels, or all channels silent, is a void field.
 */
function checkE2(host: HostDeclaration): ConditionResult {
  const returning = host.channels.filter((c) => c.canReturn);
  const passed = returning.length >= 1;
  return {
    id: "E2",
    passed,
    basis: "declared",
    detail: passed
      ? `${returning.length} of ${host.channels.length} channel(s) can return a non-silent response`
      : host.channels.length === 0
        ? "void field: no channels declared"
        : "void field: no declared channel can return anything other than silence",
  };
}

/**
 * E3 — Temporal accumulation. When the host declares a store probe handle, the
 * gate performs a marker round-trip (E3_PROBE_DESIGN): evidence beats claim —
 * a failed or throwing probe fails the condition even if declared true. A
 * negative declaration fails regardless: a momentary round-trip cannot overrule
 * the host's own admission about its across-cycle behaviour.
 */
function checkE3(host: HostDeclaration): Omit<ConditionResult, "id"> {
  if (!host.store.persistsAcrossCycles) {
    return {
      passed: false,
      basis: "declared",
      detail: "no cross-cycle persistence: history cannot accrue",
    };
  }
  const probe = host.store.probe;
  if (!probe) {
    return {
      passed: true,
      basis: "declared",
      detail: "state persists across cycles: history can accrue (declared; no probe handle)",
    };
  }
  try {
    const nonce = probeNonce();
    probe.write("__dil_probe_e3__", nonce);
    const back = probe.read("__dil_probe_e3__");
    if (back === nonce) {
      return {
        passed: true,
        basis: "probed",
        detail: "marker round-trip held through the declared store handle",
      };
    }
    return {
      passed: false,
      basis: "probed",
      detail: `probe refuted the declaration: wrote a nonce, read back ${back === undefined ? "nothing" : "a different value"}`,
    };
  } catch (err) {
    return {
      passed: false,
      basis: "probed",
      detail: `probe refuted the declaration: store handle threw (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

/**
 * E4 — Observable projection. When the host declares a trace probe handle, the
 * gate leaves a marker and reads the trace back for it (E4_PROBE_DESIGN); same
 * evidence-beats-claim rules as E3.
 */
function checkE4(host: HostDeclaration): ConditionResult {
  if (!host.trace.externallyReadable) {
    return {
      id: "E4",
      passed: false,
      basis: "declared",
      detail: "actions leave no externally readable trace",
    };
  }
  const probe = host.trace.probe;
  if (!probe) {
    return {
      id: "E4",
      passed: true,
      basis: "declared",
      detail: "actions leave an externally readable trace (declared; no probe handle)",
    };
  }
  try {
    const nonce = probeNonce();
    probe.leave(nonce);
    const found = probe.read().includes(nonce);
    return {
      id: "E4",
      passed: found,
      basis: "probed",
      detail: found
        ? "marker left through the declared trace handle and read back externally"
        : "probe refuted the declaration: the left marker was not readable back",
    };
  } catch (err) {
    return {
      id: "E4",
      passed: false,
      basis: "probed",
      detail: `probe refuted the declaration: trace handle threw (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

/** P(a) — emission: capacity to emit a first action. */
function checkPa(host: HostDeclaration): ConditionResult {
  const passed = host.emitter.canEmitFirstAction;
  return {
    id: "P_a",
    passed,
    basis: "declared",
    detail: passed
      ? "host can emit a first action at cycle-0"
      : "host cannot emit a first action: T2 never rises to FIRST",
  };
}

/** P(c) — no self-wipe on mismatch, else no scar survives. */
function checkPc(host: HostDeclaration): ConditionResult {
  const passed = !host.resilience.wipesStateOnMismatch;
  return {
    id: "P_c",
    passed,
    basis: "declared",
    detail: passed
      ? "host does not wipe its state on mismatch: scars can survive"
      : "self-wipe defect: host resets on every mismatch, no scar survives",
  };
}

/**
 * OUT — the outward channels (protocol v0.4.0 §4): "A host MUST also declare
 * every outward channel it has: every way by which content can leave it." The
 * gate reads the declaration: it is there, each channel is named once, and a
 * host that can emit names the channel to the region its emissions take. That
 * the host has no other way out is its word; the gate cannot see one it does
 * not declare.
 */
function checkOut(host: HostDeclaration): ConditionResult {
  const out = host.outward as HostDeclaration["outward"] | undefined;
  const fail = (detail: string): ConditionResult => ({ id: "OUT", passed: false, basis: "declared", detail });
  if (!Array.isArray(out)) return fail("the host declares no outward channels: what can leave it is not said");
  const ids = out.map((c) => c?.id);
  if (ids.some((id) => typeof id !== "string" || id.length === 0)) return fail("an outward channel has no name");
  if (new Set(ids).size !== ids.length) return fail("two outward channels bear one name");
  if (host.emitter.canEmitFirstAction && !out.some((c) => c.kind === "region")) {
    return fail("the host can emit and declares no channel to the region for its emissions to take");
  }
  // No way out leads to a model (v0.4.1 §9): what the mind thinks with runs inside the host.
  const model = out.find((c) => c.kind === "model");
  if (model) return fail(`the outward channel ${model.id} leads to a model outside the host: a model the agent runs is inside its host (§9)`);
  // What the substrate does of itself leaves by a declared channel too (§6.5).
  const reactions = host.reactions ?? [];
  const names = reactions.map((r) => r?.id);
  if (names.some((id) => typeof id !== "string" || id.length === 0)) return fail("a reaction of the substrate has no name");
  if (new Set(names).size !== names.length) return fail("two reactions of the substrate bear one name");
  const stray = reactions.find((r) => r.via !== undefined && !ids.includes(r.via));
  if (stray) return fail(`the substrate's reaction ${stray.id} leaves by ${stray.via}, a channel the host does not declare`);
  const converter = converterDefect(host.converters ?? []);
  if (converter !== null) return fail(converter);
  const effector = effectorDefect(host.effectors ?? []);
  if (effector !== null) return fail(effector);
  return {
    id: "OUT",
    passed: true,
    basis: "declared",
    detail: out.length === 0 ? "the host declares that nothing leaves it" : `the host declares its outward channels: ${ids.join(", ")}`,
  };
}

/**
 * What a declaration of converters lacks (v0.4.1 §4), or null: each by a name of
 * its own, the form it takes and the form it gives, and its model by its name
 * and by the one thing that fixes which it is. The model runs inside the host:
 * a declaration that rents one, or sends what it is given out, is refused.
 */
function converterDefect(converters: NonNullable<HostDeclaration["converters"]>): string | null {
  const said = (s: unknown): s is string => typeof s === "string" && s.length > 0;
  if (!Array.isArray(converters)) return "the host's converters are not a list";
  if (converters.some((c) => !said(c?.id))) return "a converter has no name";
  if (new Set(converters.map((c) => c.id)).size !== converters.length) return "two converters bear one name";
  for (const c of converters) {
    if (!said(c.takes) || !said(c.gives)) return `the converter ${c.id} does not say what form it takes and what form it gives`;
    if (!said(c.model?.name)) return `the converter ${c.id} does not name the model that does the work`;
    const more = c as unknown as { readonly via?: unknown; readonly model: { readonly rented?: unknown } };
    if (more.via !== undefined || more.model.rented !== undefined) return `the converter ${c.id} has its model outside the host: a model the agent runs is inside its host (§4)`;
    const fixedBy = [c.model.weights, c.model.version].filter((x) => x !== undefined);
    if (fixedBy.length !== 1 || !said(fixedBy[0])) return `the converter ${c.id} does not say what fixes its model: the digest of its weights or the version of its rule, one of the two`;
    if (c.model.weights !== undefined && !/^[0-9a-f]{64}$/.test(c.model.weights)) return `the converter ${c.id} names its model's weights by something other than a sha256 digest`;
  }
  return null;
}

/**
 * What a declaration of effectors lacks (v0.4.1 §4), or null: each by a name of
 * its own, and what can be done with it, each thing once. It says no more: what an
 * act brings is not the host's to say, since the agent would then hold what it
 * never met (INV-5).
 */
function effectorDefect(effectors: NonNullable<HostDeclaration["effectors"]>): string | null {
  if (!Array.isArray(effectors)) return "the host's effectors are not a list";
  if (effectors.some((e) => typeof e?.id !== "string" || e.id.length === 0)) return "an effector has no name";
  if (new Set(effectors.map((e) => e.id)).size !== effectors.length) return "two effectors bear one name";
  for (const e of effectors) {
    const more = Object.keys(e).find((k) => k !== "id" && k !== "does" && k !== "within");
    if (more !== undefined) return `the effector ${e.id} says "${more}" of itself: a host declares an effector and what can be done with it, and nothing of what that brings (§4)`;
    if (e.within !== undefined) {
      const waits = Object.entries(e.within ?? {});
      const [[unit, n] = []] = waits;
      if (waits.length !== 1 || (unit !== "cycles" && unit !== "ms") || typeof n !== "number" || !(n > 0) || !Number.isFinite(n) || (unit === "cycles" && !Number.isInteger(n))) {
        return `the effector ${e.id} does not say how soon a command by it is answered: a number of cycles, or of ms, above nothing`;
      }
    }
    if (e.does === undefined) continue;
    if (!Array.isArray(e.does) || e.does.length === 0) return `the effector ${e.id} does not list what can be done with it: where that cannot be listed, it is left out`;
    const written = e.does.map((x: unknown) => JSON.stringify(x) as string | undefined);
    if (written.some((w: string | undefined) => w === undefined || w === "null")) return `the effector ${e.id} lists as an act what cannot be written down, or null, which stands for doing nothing`;
    if (new Set(written).size !== written.length) return `the effector ${e.id} lists one act twice`;
  }
  return null;
}

/**
 * GUARD — who stands as guardian (v0.4.0 §9, "Guardianship"). No one need: the
 * position may be empty. Where the host declares someone, the declaration
 * states its grounds (what the guardian provides the agent runs on), anchors
 * who the guardian is (a method and the digest of its evidence), and carries
 * the guardian's own signature taking the position up. The gate reads all three;
 * that the grounds are true, and the evidence the person's, is the host's word
 * and the deployment's check (`verifyIdentity`, at each ask of the guardian's).
 */
function checkGuard(host: HostDeclaration): ConditionResult {
  const g = host.guardian;
  if (g === undefined) return { id: "GUARD", passed: true, basis: "declared", detail: "no one stands as guardian" };
  const defect = guardianDefect(g);
  if (defect !== null) return { id: "GUARD", passed: false, basis: "declared", detail: defect };
  return { id: "GUARD", passed: true, basis: "declared", detail: `${g.name} stands as guardian, providing ${g.grounds.join(", ")}; identity anchored by ${g.identity.method}; the position taken up under its own signature` };
}

/**
 * Run the precondition gate over a host declaration.
 *
 * Evaluates all nine conditions, then decides. Pass all → qualify (the
 * loop may start). Fail any → non-start, with the failing condition
 * ids and a reason assembled from their details.
 */
export function checkPrecondition(host: HostDeclaration): GateResult {
  // P(b) is E3 restated for bootstrap: it inherits the same outcome (and the
  // same probe evidence) rather than re-deriving it.
  const e3 = checkE3(host);
  const checks: readonly ConditionResult[] = [
    checkE1(host),
    checkE2(host),
    { id: "E3", ...e3 },
    checkE4(host),
    checkPa(host),
    {
      id: "P_b",
      passed: e3.passed,
      basis: e3.basis,
      detail: e3.passed
        ? `host holds state across cycles for bootstrap accrual (INV-5) — ${e3.basis}`
        : `bootstrap accrual impossible: ${e3.detail}`,
    },
    checkPc(host),
    checkOut(host),
    checkGuard(host),
  ];

  const failedChecks = checks.filter((c) => !c.passed);

  if (failedChecks.length === 0) {
    return { outcome: "qualify", checks };
  }

  const failed = failedChecks.map((c) => c.id);
  const reason =
    "host does not qualify; clean non-start. Failed: " +
    failedChecks.map((c) => `${c.id} (${c.detail})`).join("; ");

  return { outcome: "non-start", checks, failed, reason };
}
