/**
 * `dil` — a thin, READ-ONLY command line over a durable DIL store on disk.
 *
 * This is a front door, not new machinery: every command is a thin wrapper over
 * an already-exported, already-tested function (verifyJsonlSink, inspectEventLog,
 * checkConformance/renderConformance). Its purpose is the one the conformance
 * design is built around — letting a THIRD PARTY read a foreign `[event]` store
 * from disk and judge it, without writing code. It only ever reads: it opens no
 * writable sink, creates nothing, and mutates nothing.
 *
 * `run(argv, out, err)` is pure over its injected streams and returns an exit
 * code (0 ok · 1 usage/path error · 2 verification failed), so it is unit-testable
 * without spawning a process; `cli.ts` is the tiny executable entry that calls it.
 */

import * as fs from "node:fs";
import { guardianStoreCipher, layoutFor, SubstrateClaimError } from "./store/substrate.js";
import { LoopRunningError } from "./store/loop-marker.js";
import { EpochNotHeldError, StoreClosedError, type StoreCipher } from "./store/cipher.js";
import { verifyJsonlSink, readLogRecords } from "./store/event-sink.js";
import { inspectEventLog } from "./store/inspector.js";
import { checkConformance } from "./conformance/checker.js";
import { renderConformance } from "./conformance/render.js";
import type { EventLog } from "./store/event-log.js";
import type { EventRecord } from "./store/resist-event.js";

/** A write sink for output — process.stdout/stderr in production, a capture in tests. */
export interface Out {
  write(s: string): void;
}

export const USAGE = `dil — read-only audit of a DIL [event] store on disk

Usage:
  dil verify <store-dir>       verify the [event] hash chain (tamper-evidence)
  dil inspect <store-dir>      print the [event] datum-activity journal
  dil conformance <store-dir>  score the §13 conformance criteria from traces

  --guardian-keys <file>       a store encrypted where it rests (v0.4.0) opens
                               to its guardian alone, with its own keys
                               (dil-keeper keys), which open the copy of the
                               store's key kept for it — and only while the
                               loop is not running. Without them it is closed.
  --loop-stopped               the guardian's word that the loop is not
                               running, where the store was marked running on
                               another machine and this one cannot tell.
  dil --help                   this message

<store-dir> is the host store root — the directory that holds store/event-log/.
A store written before v0.4.0 rests in the clear, and anyone can read its trace
here. Nothing is written. \`conformance\` reads only what the log carries: with no gate available
from disk, §13.2 Host is honestly reported as unverifiable, not assumed.
`;

/**
 * A truly read-only [event] log over the substrate: it deserializes the records
 * once and serves them. No writable sink is opened, so nothing on disk is created
 * or touched — the CLI is an observer, not a participant.
 */
function readOnlyLog(records: readonly import("./store/resist-event.js").LogRecord[]): EventLog {
  return {
    all: () => records,
    size: () => records.length,
    bySourceId: (id: string) =>
      records.filter((r): r is EventRecord => r.kind === "scar" && r.event.source_id === id),
    back: (before: number, scan: number) =>
      records
        .slice(Math.max(0, Math.min(before, records.length) - scan), Math.min(before, records.length))
        .map((record, i, kept) => ({ seq: Math.min(before, records.length) - kept.length + i, record }))
        .reverse(),
    forward: () => records,
    iterBack: function* (before: number, scan: number) {
      for (let seq = Math.min(before, records.length) - 1, taken = 0; seq >= 0 && taken < scan; seq--, taken++) {
        yield { seq, record: records[seq]! };
      }
    },
    append: () => {
      throw new Error("dil: this is a read-only audit view — the [event] log cannot be appended to here");
    },
  };
}

/** Resolve the store root to its event-log directory, or write an error and return null. */
function resolveEventLog(dir: string | undefined, err: Out): string | null {
  if (dir === undefined) {
    err.write("dil: missing <store-dir> (try `dil --help`)\n");
    return null;
  }
  if (!fs.existsSync(dir)) {
    err.write(`dil: no such directory: ${dir}\n`);
    return null;
  }
  const eventLog = layoutFor(dir).eventLog;
  if (!fs.existsSync(eventLog)) {
    err.write(`dil: not a DIL store: expected ${eventLog} (store/event-log/ under ${dir})\n`);
    return null;
  }
  return eventLog;
}

/** Run one CLI invocation. Returns the exit code; never calls process.exit. */
export function run(argv: readonly string[], out: Out, err: Out): number {
  // `--guardian-keys <file>`: the guardian's own keys (dil-keeper), whose key to
  // the backup opens the copy of the store's key kept for it — the one reading
  // of a closed store's files from outside the loop that v0.4.0 §9 allows, and
  // only while the loop is not running. There is no reading of them under the
  // host's key: the host's key does not leave the host. `--loop-stopped`: the
  // guardian's word that the loop is not running, where this machine cannot tell.
  const options = new Map<string, string>();
  const rest: string[] = [];
  let loopStopped = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--key") {
      err.write("dil: there is no --key: a closed store's files are read by its guardian alone, with --guardian-keys, while the loop is not running (v0.4.0 §9)\n");
      return 1;
    }
    if (a === "--loop-stopped") {
      loopStopped = true;
    } else if (a === "--guardian-keys") {
      const v = argv[i + 1];
      if (v === undefined) {
        err.write(`dil: ${a} takes the file that holds the key\n`);
        return 1;
      }
      options.set(a, v);
      i++;
    } else if (a.startsWith("--") && a !== "--help") {
      err.write(`dil: unknown option ${a} (try \`dil --help\`)\n`);
      return 1;
    } else rest.push(a);
  }
  const guardianKeys = options.get("--guardian-keys");
  const [cmd, arg] = rest;

  if (cmd === undefined) {
    err.write(USAGE);
    return 1; // no command is a usage error
  }
  if (cmd === "--help" || cmd === "-h" || cmd === "help") {
    out.write(USAGE);
    return 0;
  }

  if (cmd === "verify" || cmd === "inspect" || cmd === "conformance") {
    const eventLog = resolveEventLog(arg, err);
    if (eventLog === null) return 1;
    try {
      let cipher: StoreCipher | undefined;
      if (guardianKeys !== undefined) {
        const keys = JSON.parse(fs.readFileSync(guardianKeys, "utf8")) as { boxPrivateKey?: string };
        if (typeof keys.boxPrivateKey !== "string") throw new StoreClosedError(`${guardianKeys} holds no key to the backup`);
        cipher = guardianStoreCipher(layoutFor(arg!), keys.boxPrivateKey, { loopStopped });
      }
      switch (cmd) {
        case "verify": {
          const v = verifyJsonlSink(eventLog, cipher);
          if (v.ok) {
            out.write(`ok — ${v.count} record(s), head ${v.head}\n`);
            return 0;
          }
          out.write(`BROKEN at line ${v.atLine}: ${v.reason}\n`);
          return 2; // ran fine, but the chain does not verify
        }
        case "inspect": {
          out.write(inspectEventLog(readOnlyLog(readLogRecords(eventLog, cipher))) + "\n");
          return 0;
        }
        case "conformance": {
          out.write(renderConformance(checkConformance(readOnlyLog(readLogRecords(eventLog, cipher)), {})) + "\n");
          return 0;
        }
      }
    } catch (e) {
      if (e instanceof LoopRunningError) {
        err.write(`dil: ${e.message}\n`);
        return 2;
      }
      if (e instanceof SubstrateClaimError) {
        err.write(`dil: ${e.message}\n`);
        return 2;
      }
      if (e instanceof EpochNotHeldError) {
        // A guardian in its term: its copy holds the keys from its taking up on (v0.4.0 §9).
        err.write(`dil: ${e.message}: a guardian newly in the position reads nothing written before it took the position up until its term has passed and the agent has not refused it; until then it reads through the agent, while the loop runs (dil-keeper ask)\n`);
        return 2;
      }
      if (e instanceof StoreClosedError) {
        err.write(`dil: ${e.message}${guardianKeys === undefined ? " (--guardian-keys <file>, for its guardian, while the loop is not running)" : ""}\n`);
        return 2;
      }
      // A malformed/corrupt store surfaces as an honest error, not a stack trace.
      err.write(`dil: cannot read the store at ${eventLog}: ${(e as Error).message}\n`);
      return 2;
    }
  }

  err.write(`dil: unknown command "${cmd}" (try \`dil --help\`)\n`);
  return 1;
}
