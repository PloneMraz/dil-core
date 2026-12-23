/**
 * HostSource — the host's senses and hand, as the loop meets them (CONTEXT.md
 * §5; stage 5).
 *
 * The host is a part of the agent, not a party the loop talks to: this is not
 * an interface to something outside. It is the seam inside the agent where a
 * deployment's host joins the loop's law. A HostSource brings each cycle what
 * the host's senses took in (the region's returns) and carries out what the
 * mind commanded. The agent acts through `deliver`; the loop's mechanism does
 * not author the action.
 *
 * For the minimal host a scripted source stands in; a real deployment supplies a
 * live source, what lies outside the agent and can resist (Mode-B — decisions.ts tag D).
 */

import type { Emission } from "../loop/layers/t2.js";
import type { HostCycleInput } from "../loop/cycle.js";

export interface HostSource {
  /** The next cycle's input, or null when none is available right now. */
  next(): HostCycleInput | null;
  /**
   * The agent acts: what went out this cycle, for the host to carry to the
   * region. `response` is the cycle's closing emission (T8), one every cycle.
   * `commands` are the actions the mind itself commanded, T5's tests (§6.4), in
   * the order it commanded them, and most cycles there are none: a host with
   * hands carries these out, and MUST report with the next cycle's input what it
   * did by them (`HostCycleInput.acts`), each as it was done, and of a command by which
   * nothing was done, that nothing was: `{ by, do: null }`. One it does not answer is a
   * silence, and the agent meets it as one (§4, §6.4, §6.6).
   *
   * Not called where nothing reaches the region: the mind or the effector is
   * stopped. What the agent addressed to its own keeper is not among them.
   */
  deliver(response: Emission, commands: readonly unknown[]): void;
}

/**
 * A finite scripted source over a list of inputs — for the minimal host and
 * tests. Records what was delivered so a test can inspect what the agent acted.
 */
export function scriptedSource(inputs: readonly HostCycleInput[]): HostSource & {
  readonly delivered: readonly Emission[];
  /** What the mind commanded, over all cycles, in order. */
  readonly commanded: readonly unknown[];
} {
  let i = 0;
  const delivered: Emission[] = [];
  const commanded: unknown[] = [];
  return {
    delivered,
    commanded,
    next: () => (i < inputs.length ? inputs[i++]! : null),
    deliver: (response, commands) => {
      delivered.push(response);
      commanded.push(...commands);
    },
  };
}
