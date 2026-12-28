/** For tests: the least bridge that can stand for one, which parts a text at spaces and numbers the parts. dil-core carries none (bridges.ts). */

import type { Scene } from "./scene.js";

export function fixtureBridge(raw: unknown): Scene {
  if (typeof raw !== "string") return { pieces: [], unread: true };
  return { pieces: raw.split(" ").filter((x) => x.length > 0).map((is, i) => ({ is, at: i + 1 })) };
}
