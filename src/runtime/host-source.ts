/**
 * HostSource — the host's senses and hand, as the loop meets them (CONTEXT.md
 * §5; stage 5).
 *
 * The host is a part of the agent, not a party the loop talks to: this is not
 * an interface to something outside. It is the seam inside the agent where a
 * deployment's host joins the loop's law. A HostSource brings each cycle what
 * the host's senses took in (the region's returns) and carries out the
 * response the mind commanded. The agent acts through `deliver`; the loop's
 * mechanism does not author the action.
 *
 * For the minimal host a scripted source stands in; a real deployment supplies a
 * live source (the Mode-B Other — decisions.ts tag D).
 */

import type { Emission } from "../loop/layers/t2.js";
import type { HostCycleInput } from "../loop/cycle.js";

export interface HostSource {
  /** The next cycle's input, or null when none is available right now. */
  next(): HostCycleInput | null;
  /** Deliver the agent's response back to the region (the agent acts). */
  deliver(response: Emission): void;
}

/**
 * A finite scripted source over a list of inputs — for the minimal host and
 * tests. Records delivered responses so a test can inspect what the agent acted.
 */
export function scriptedSource(inputs: readonly HostCycleInput[]): HostSource & {
  readonly delivered: readonly Emission[];
} {
  let i = 0;
  const delivered: Emission[] = [];
  return {
    delivered,
    next: () => (i < inputs.length ? inputs[i++]! : null),
    deliver: (response) => void delivered.push(response),
  };
}
