/**
 * Where thought's bridges stand (protocol v0.4.1 §6.6), and none of them. A bridge changes one
 * kind of thing the host took in into the form thought works on (scene.ts), and understands
 * nothing of it. Which bridges an agent has, and how each parts what it is given, is a
 * deployment's to give (Plone, 2026-12-28): dil-core runs the data and is no agent, and does not
 * know which language one speaks or what it sees by. With none, all that comes stands as it came.
 *
 * WHAT IS HERE is what every one of them needs: the form it gives, the place at T3, and that
 * the mind reads by the same bridge what the store holds. The store keeps what was brought, as
 * it came; what a bridge made of it is made again at a start. So a bridge MUST give the same for
 * the same each time, and a mind whose bridge is changed finds other pieces in what it learned from: from the first
 * start with it the log holds its place to the digest of its files (store/model-line.ts).
 *
 * WHAT IT COULD NOT CHANGE it says: a bridge that gives no scene, or fails, has made nothing of
 * what it was given, and the scene is told `unread`. Nothing is put in its place.
 *
 * How to write one, and what is proposed for figures and for words: GUIDE.md, "Bridges".
 */

import type { ChannelTransducer } from "../loop/layers/t3.js";
import type { BridgeStanding } from "../store/held-model.js";
import type { Signal } from "../loop/types.js";
import { bridgeHeldOf } from "./load.js";
import { isScene, type Scene } from "./scene.js";

/** Changes what a channel brought into a scene: the same for the same, each time. */
export type Bridge = (raw: unknown) => Scene;
/** The bridges a mind has, by the channel each stands at. */
export type Bridges = Readonly<Record<string, Bridge>>;

const isRecord = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** What a bridge makes of this, held to the form. */
function made(bridge: Bridge, raw: unknown): Scene {
  let scene: unknown;
  try {
    scene = bridge(structuredClone(raw));
  } catch {
    scene = undefined;
  }
  if (!isScene(scene)) return { pieces: [], unread: true };
  return { pieces: scene.pieces.map(({ is, at }) => ({ is, at })), ...(scene.unread === true ? { unread: true } : {}) };
}

/** What came by a channel, as its bridge gives it: what it is of stays, and what it says is changed. */
export function across(bridges: Bridges, channel: unknown, payload: unknown): unknown {
  const bridge = typeof channel === "string" && Object.hasOwn(bridges, channel) ? bridges[channel]! : undefined;
  if (bridge === undefined) return payload;
  return isRecord(payload) && "value" in payload ? { ...payload, value: made(bridge, payload.value) } : made(bridge, payload);
}

/** The bridges as T3 has them: what `createT3` takes. Give `createMind` the same ones. */
export const atT3 = (bridges: Bridges): Readonly<Record<string, ChannelTransducer>> =>
  Object.fromEntries(bridgesNamed(bridges).map((bridge) =>
    [bridge.channel, Object.assign((signal: Signal) => ({ infoType: "scene", value: across(bridges, bridge.channel, signal.raw_payload) }), { bridge })]));

/** What the log names each by, and what it is held to: in the order of their channels, so that the same ones are always named the same. */
export function bridgesNamed(bridges: Bridges): readonly BridgeStanding[] {
  return Object.keys(bridges).sort().map((channel) => {
    const held = bridgeHeldOf(bridges[channel]!);
    return { channel, bridge: bridges[channel]!, ...(held !== undefined ? { held } : {}) };
  });
}
