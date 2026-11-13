/**
 * A key for fixtures and tests. It is written here for anyone to read: a store
 * sealed under it is sealed against no one. A host that keeps a store keeps its
 * own key (`host/key.ts`, `fileKey`), where only it can read it.
 */

import { layoutFor, loopStoreCipher } from "./substrate.js";
import type { StoreCipher } from "./cipher.js";

export const FIXTURE_KEY = (): Uint8Array => Buffer.alloc(32, 0x5a);

/** The cipher of a fixture store under `root`, to read its files as its daemon does. */
export function fixtureCipher(root: string): StoreCipher {
  return loopStoreCipher(layoutFor(root), FIXTURE_KEY());
}
