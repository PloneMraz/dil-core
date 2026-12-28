/**
 * The bridges of thought's a start runs with (protocol v0.4.1 §6.6; Plone, 2026-12-28), for the
 * log to name, and why the loop may not run with them.
 *
 * THE SAME AT T3 AND IN THE MIND. What arrives crosses at T3; what the store holds is read again by
 * the mind, at a start. Were the two not the same, an agent stopped and started would go on from
 * something other than what it met.
 *
 * HELD, ON A STORE. What was learned was learned of the pieces a bridge made. The log says by the
 * digest of its files which one stands there, and from then on the loop starts with no other (§9: what
 * is said of a model holds for a bridge's; `bridgesChanged`, store/model-line.ts). The steps by which
 * one could be replaced, by the agent and its guardian both, are built for thought's model alone.
 */

import { filesNamed, type BridgeStanding } from "../store/held-model.js";
import type { BridgeDeclared } from "../store/resist-event.js";

/** Why the loop may not run, nor a model be tried, with these at T3 and these in the mind; null: it may. */
export function bridgesDefect(atT3: readonly BridgeStanding[], ofTheMind: readonly BridgeStanding[], stored: boolean): string | null {
  for (const channel of new Set([...atT3, ...ofTheMind].map((b) => b.channel))) {
    const [there, here] = [atT3, ofTheMind].map((all) => all.find((b) => b.channel === channel));
    if (there?.bridge !== here?.bridge) return `the bridge at "${channel}" is not the same at T3 and in the mind: give the same ones to createT3 (atT3) and to createMind`;
    if (stored && there!.held === undefined) return `nothing fixes the bridge at "${channel}": load it from its files (loadBridge), so that the log can name it by their digest`;
  }
  return null;
}

/** As the log names them. */
export const bridgesDeclared = (standing: readonly BridgeStanding[]): readonly BridgeDeclared[] =>
  standing.map(({ channel, held }) => ({ channel, ...(held !== undefined ? { digest: held.digest, files: filesNamed(held) } : {}) }));
