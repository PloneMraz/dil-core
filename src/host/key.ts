/**
 * Where a host keeps its key to the store (protocol v0.4.0 §9): "the key that
 * decrypts it is the agent's and does not leave the host".
 *
 * `fileKey` is the reference keeping: thirty-two bytes in a file only the
 * host's own user can read, made the first time it is asked for. The file
 * belongs OUTSIDE the substrate the store is written to: a key kept beside the
 * store is copied with it, and the copy opens. A host with a keyring or a
 * hardware module declares its own `store.key` instead; this is only the
 * keeping a host with nothing better has.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { randomBytes } from "node:crypto";

export class HostKeyError extends Error {
  constructor(detail: string) {
    super(`the host's key to the store: ${detail}`);
    this.name = "HostKeyError";
    Object.setPrototypeOf(this, HostKeyError.prototype);
  }
}

const KEY_BYTES = 32;

/**
 * A key kept in a file (hex), read when asked. Made — readable by its owner
 * alone — if it is not there. Refused where others can read it.
 */
export function fileKey(file: string): () => Uint8Array {
  return () => {
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, randomBytes(KEY_BYTES).toString("hex") + "\n", { mode: 0o600, flag: "wx" });
    }
    // Where the system keeps such bits: no one but the owner may read the key.
    if (process.platform !== "win32" && (fs.statSync(file).mode & 0o077) !== 0) {
      throw new HostKeyError(`${file} can be read by others than its owner; it is no key any more`);
    }
    const key = Buffer.from(fs.readFileSync(file, "utf8").trim(), "hex");
    if (key.length !== KEY_BYTES) throw new HostKeyError(`${file} does not hold ${KEY_BYTES} bytes in hex`);
    return key;
  };
}
