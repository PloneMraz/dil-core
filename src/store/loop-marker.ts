/**
 * Whether the loop is running on a store (protocol v0.4.0 §9, "The store is
 * closed").
 *
 * "While the loop is not running there is no agent to read through, and the
 * guardian MAY then read the store from the disk with that copy. … This is the
 * only reading of the store's files from outside the loop that the protocol
 * allows, and it ends when the loop starts again. While the loop runs, the copy
 * MUST NOT be used on the store's files … An implementation MUST NOT offer a
 * way to read the store's files while the loop runs."
 *
 * The daemon marks the store when its loop starts (`store/RUNNING.json`: the
 * process, the machine, since when) and takes the mark away when it stops.
 * Whatever reads the store's files with a key asks first (`assertLoopStopped`):
 *
 * - no mark: the loop is not running;
 * - a mark from this machine whose process is alive: the loop runs, and the
 *   reading is refused;
 * - a mark from this machine whose process is gone: the mark was left by a loss
 *   of power or a crash; the loop is not running (its next start records the gap);
 * - a mark from another machine (the disk taken to the guardian's, say): its
 *   process cannot be checked from here, and the reading is refused unless the
 *   guardian states that the loop is not running (`loopStopped`).
 *
 * This guards against a mistake, not against a guardian set on going around it:
 * whoever holds both the disk and the copy can read without asking (§11).
 */

import * as fs from "node:fs";
import * as os from "node:os";
import type { StoreLayout } from "./substrate.js";

/** What the mark of a running loop holds. */
export interface RunningMark {
  readonly pid: number;
  readonly host: string;
  readonly since: number;
}

export type LoopState =
  | { readonly state: "stopped" }
  | { readonly state: "running"; readonly mark: RunningMark }
  | { readonly state: "left"; readonly mark: RunningMark }
  | { readonly state: "elsewhere"; readonly mark: RunningMark };

export class LoopRunningError extends Error {
  constructor(detail: string) {
    super(`the store's files are not read while the loop runs: ${detail}`);
    this.name = "LoopRunningError";
    Object.setPrototypeOf(this, LoopRunningError.prototype);
  }
}

/** Whether a process of this machine is alive (a process of another user's counts). */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Mark the store: its loop runs, in this process. Written whole or not at all. */
export function markRunning(layout: StoreLayout, now: number = Date.now()): void {
  const mark: RunningMark = { pid: process.pid, host: os.hostname(), since: now };
  const tmp = `${layout.runningFile}.tmp`;
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeSync(fd, JSON.stringify(mark) + "\n");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, layout.runningFile);
}

/** Take the mark away, when it is this process's: its loop has stopped. */
export function markStopped(layout: StoreLayout): void {
  const state = loopState(layout);
  if (state.state === "stopped") return;
  if (state.mark.pid === process.pid && state.mark.host === os.hostname()) fs.rmSync(layout.runningFile, { force: true });
}

/** Whether the loop runs on this store, as far as this machine can tell. */
export function loopState(layout: StoreLayout): LoopState {
  let text: string;
  try {
    text = fs.readFileSync(layout.runningFile, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { state: "stopped" };
    throw e;
  }
  let mark: RunningMark;
  try {
    mark = JSON.parse(text) as RunningMark;
  } catch {
    // A mark cut short: written by a loop that was starting. It is not read as stopped.
    return { state: "elsewhere", mark: { pid: -1, host: "(unreadable)", since: 0 } };
  }
  if (mark.host !== os.hostname()) return { state: "elsewhere", mark };
  return alive(mark.pid) ? { state: "running", mark } : { state: "left", mark };
}

/**
 * Refuse a reading of the store's files while its loop runs. `loopStopped`: the
 * reader states that the loop is not running, where this machine cannot tell.
 */
export function assertLoopStopped(layout: StoreLayout, opts: { readonly loopStopped?: boolean } = {}): void {
  const s = loopState(layout);
  if (s.state === "running") {
    throw new LoopRunningError(`it runs on this machine (process ${s.mark.pid}, since ${new Date(s.mark.since).toISOString()}); read through the agent, under a right and a read key`);
  }
  if (s.state === "elsewhere" && opts.loopStopped !== true) {
    throw new LoopRunningError(
      `it was marked running on ${s.mark.host}, which this machine cannot check; if the loop is not running there, say so (--loop-stopped)`,
    );
  }
}
