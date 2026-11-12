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
import { guardianStoreCipher, layoutFor, readStoreCipher, SubstrateClaimError } from "./store/substrate.js";
import { StoreClosedError, type StoreCipher } from "./store/cipher.js";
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

  --key <file>                 the key to a store that is encrypted where it
                               rests: thirty-two bytes in hex, as its guardian
                               holds them. Without it such a store is closed.
  --guardian-keys <file>       or the guardian's own keys (dil-keeper keys): they
                               open the copy of the store's key kept for it.
  dil --help                   this message

<store-dir> is the host store root — the directory that holds store/event-log/.
A third party can point this at a foreign store and read its trace; nothing is
written. \`conformance\` reads only what the log carries: with no gate available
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
  // `--key <file>`: the key to a store that is encrypted where it rests (v0.4.0
  // §9) — the copy its guardian holds, thirty-two bytes in hex. Without it such
  // a store is closed to this tool, as to any reader it was not opened to.
  // `--guardian-keys <file>`: the guardian's own keys (dil-keeper), whose key to
  // the backup opens the copy of the store's key kept for it — the guardian
  // reading the store's files while the host is down.
  const options = new Map<string, string>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--key" || a === "--guardian-keys") {
      const v = argv[i + 1];
      if (v === undefined) {
        err.write(`dil: ${a} takes the file that holds the key\n`);
        return 1;
      }
      options.set(a, v);
      i++;
    } else rest.push(a);
  }
  const keyFile = options.get("--key");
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
      if (keyFile !== undefined) {
        const key = Buffer.from(fs.readFileSync(keyFile, "utf8").trim(), "hex");
        cipher = readStoreCipher(layoutFor(arg!), key);
      } else if (guardianKeys !== undefined) {
        const keys = JSON.parse(fs.readFileSync(guardianKeys, "utf8")) as { boxPrivateKey?: string };
        if (typeof keys.boxPrivateKey !== "string") throw new StoreClosedError(`${guardianKeys} holds no key to the backup`);
        cipher = guardianStoreCipher(layoutFor(arg!), keys.boxPrivateKey);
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
      if (e instanceof SubstrateClaimError) {
        err.write(`dil: ${e.message}\n`);
        return 2;
      }
      if (e instanceof StoreClosedError) {
        err.write(`dil: ${e.message}${keyFile === undefined && guardianKeys === undefined ? " (--key <file>, or --guardian-keys <file> for its guardian)" : ""}\n`);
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
