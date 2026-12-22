/**
 * `dil-keeper` — the tool of those who hold a key: the guardian, and the
 * delegates an agent names (protocol v0.4.0 §9). It runs on THEIR machine,
 * never on the agent's host: the private halves of their keys must not lie
 * where whatever has entered the host could take them.
 *
 * It does what the protocol leaves to them, and nothing the agent does:
 *
 *   keys <file>                    make a holder's keys (if not there) and print their public halves
 *   accept <keys> --name <name> --grounds <what you provide> [--grounds …] --identity-method <method> --identity-evidence <file>
 *                                  take up the position of guardian: print the declaration, signed, for the host
 *                                  to declare — the evidence is read here and only its digest leaves
 *   confirm <keys> --naming <notice> --identity-method <method> --identity-evidence <file>
 *                                  as one the agent named, confirm the naming the host carried to you
 *                                  (Plone, 2026-11-19): signed over the terms it gave, with who you are,
 *                                  anchored — the evidence is read here and only its digest leaves
 *   decline <keys> --naming <notice>
 *                                  as one the agent named, decline the naming
 *   resign <keys> --naming <notice>
 *                                  as a delegate, give the position up
 *   object <keys> --name <guardian> --delegate <name> --naming <n> [--word <text>]
 *                                  as guardian, object to a delegation the agent made: your word, under
 *                                  your signature; it changes no right, and the choice stays the agent's
 *   ask <keys> --reader <name> --way guardianship|delegation [--may read|alter] [--minutes N]
 *                                  sign an ask to open the store (for the host to hand to its daemon)
 *   read verify|inspect|conformance <store-root> <keys> [--loop-stopped]
 *                                  as guardian, while the loop is not running, read the store's files with
 *                                  the copy of its key kept for you
 *   open-backup <backup-dir> --holder <name>=<keys> [--holder …] --out <dir>
 *                                  open the backup: the log, every restore point, and the files of the
 *                                  models the log names, into <dir>
 *   order <order-file> --agent <hash> --point <hash> --into place|host --reason <text> --rests <n,n…> [--urgent] --holder <name>=<keys>
 *                                  write an order of recovery, signed
 *   sign <order-file> --holder <name>=<keys>
 *                                  add your signature to an order (where several must sign together)
 *   withdraw <order-file> --holder <name>=<keys>
 *                                  print your signature withdrawing an announced order
 *
 * What it writes is what the daemon takes: `loadRecovery` reads an order and
 * an opened backup into the daemon's `recovery`; the signed ask goes to
 * `askOpening`, an answer to a naming to `answerDelegation`, an objection to
 * `objectToDelegation`, the withdrawal to `withdrawRecovery` — each with what
 * its holder shows of who it is, where one is asked. Carrying them to the
 * daemon is the deployment's.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { newIdentity, signAsk, declareGuardian, evidenceDigest, signDelegateAnswer, signObjection, type DelegationTerms } from "./runtime/rights.js";
import { dirBackupPlace } from "./runtime/backup.js";
import { newBoxKey } from "./store/box.js";
import { openBackup, orderDigest, signOrder, signWithdrawal, type OpenedModelFile, type OpenedPoint, type RecoveryOrder, type SignedOrder } from "./runtime/recovery.js";
import type { ChainedEventLine } from "./store/hash-chain.js";
import { run as dil } from "./cli-run.js";

interface Out {
  write(s: string): void;
}

/** A holder's keys, as `keys` writes them: the identity that signs, and the key that opens the backup. */
export interface HolderKeys {
  readonly publicKey: string;
  readonly privateKey: string;
  readonly boxPublicKey: string;
  readonly boxPrivateKey: string;
}

const USAGE = `dil-keeper — for those who hold a key to an agent's store or backup. Run it on your own machine, never on the agent's host.

  keys <file>                    make your keys (if not there); print their public halves
  accept <keys> --name <name> --grounds <what you provide> [--grounds …] --identity-method <method> --identity-evidence <file>
  confirm <keys> --naming <notice> --identity-method <method> --identity-evidence <file>
  decline <keys> --naming <notice>
  resign <keys> --naming <notice>
  object <keys> --name <guardian> --delegate <name> --naming <n> [--word <text>]
  ask <keys> --reader <name> --way guardianship|delegation [--may read|alter] [--minutes N]
  read verify|inspect|conformance <store-root> <keys> [--loop-stopped]
  open-backup <backup-dir> --holder <name>=<keys> [--holder …] --out <dir>
  order <order-file> --agent <hash> --point <hash> --into place|host --reason <text> --rests <n,n…> [--urgent] --holder <name>=<keys>
  sign <order-file> --holder <name>=<keys>
  withdraw <order-file> --holder <name>=<keys>
`;

class Usage extends Error {}

function readKeys(file: string): HolderKeys {
  const k = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<HolderKeys>;
  if (typeof k.privateKey !== "string" || typeof k.boxPrivateKey !== "string" || typeof k.publicKey !== "string" || typeof k.boxPublicKey !== "string") {
    throw new Usage(`${file} holds no keys (make them with \`dil-keeper keys\`)`);
  }
  return k as HolderKeys;
}

/** Split `--name value` options from the rest; an option may repeat. */
function parse(argv: readonly string[], flags: readonly string[] = []): { rest: string[]; opts: Map<string, string[]> } {
  const rest: string[] = [];
  const opts = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) {
      rest.push(a);
      continue;
    }
    if (flags.includes(a)) {
      opts.set(a, ["true"]);
      continue;
    }
    const v = argv[i + 1];
    if (v === undefined) throw new Usage(`${a} takes a value`);
    opts.set(a, [...(opts.get(a) ?? []), v]);
    i++;
  }
  return { rest, opts };
}

const one = (opts: Map<string, string[]>, name: string): string => {
  const v = opts.get(name)?.[0];
  if (v === undefined) throw new Usage(`missing ${name}`);
  return v;
};

/** `--holder name=keys-file`, each once. */
function holders(opts: Map<string, string[]>): { name: string; keys: HolderKeys }[] {
  const all = opts.get("--holder") ?? [];
  if (all.length === 0) throw new Usage("missing --holder <name>=<keys>");
  return all.map((h) => {
    const at = h.indexOf("=");
    if (at <= 0) throw new Usage(`--holder takes <name>=<keys>, not ${h}`);
    return { name: h.slice(0, at), keys: readKeys(h.slice(at + 1)) };
  });
}

/** The notice the host carried to one the agent named: to whom, the place of the naming, and what it gave. */
function readNaming(file: string): { to: string; naming: number; terms: DelegationTerms } {
  const n = JSON.parse(fs.readFileSync(file, "utf8")) as { kind?: unknown; to?: unknown; naming?: unknown; terms?: Partial<DelegationTerms> };
  if (n.kind !== "named" || typeof n.to !== "string" || !Number.isInteger(n.naming) || typeof n.terms?.publicKey !== "string" || !Array.isArray(n.terms.may)) {
    throw new Usage(`${file} is no naming the host carried to you`);
  }
  return { to: n.to, naming: n.naming as number, terms: n.terms as DelegationTerms };
}

/** Write a file only its owner reads. */
function writePrivate(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { mode: 0o600, flag: "wx" });
}

/** Write a model's file out of the backup piece by piece, and check it against the digest the log names. */
function writeModelFile(file: string, held: OpenedModelFile): void {
  const hash = createHash("sha256");
  const fd = fs.openSync(file, "wx", 0o600);
  try {
    for (const piece of held.pieces()) {
      hash.update(piece);
      let at = 0;
      while (at < piece.length) at += fs.writeSync(fd, piece, at);
    }
  } finally {
    fs.closeSync(fd);
  }
  if (hash.digest("hex") !== held.digest) {
    fs.rmSync(file);
    throw new Error(`the model's file ${held.name} in the backup is not the one the log names`);
  }
}

/** Run one invocation; returns the exit code. */
export function run(argv: readonly string[], out: Out, err: Out): number {
  const [cmd, ...args] = argv;
  try {
    switch (cmd) {
      case undefined:
        err.write(USAGE);
        return 1;
      case "--help":
      case "-h":
      case "help":
        out.write(USAGE);
        return 0;
      case "keys": {
        const file = args[0];
        if (file === undefined) throw new Usage("missing <file>");
        if (!fs.existsSync(file)) writePrivate(file, JSON.stringify({ ...newIdentity(), ...newBoxKey() }, null, 2) + "\n");
        const k = readKeys(file);
        // The public halves: for the host's declaration of its guardian, or for the agent to name you a delegate.
        out.write(JSON.stringify({ publicKey: k.publicKey, boxPublicKey: k.boxPublicKey }, null, 2) + "\n");
        return 0;
      }
      case "accept": {
        // The position is taken up by its holder, under its own signature: who it
        // is (anchored by the digest of its evidence, which never leaves here),
        // what it provides the agent runs on, and the keys it holds.
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <keys>");
        const keys = readKeys(rest[0]);
        const grounds = opts.get("--grounds") ?? [];
        if (grounds.length === 0) throw new Usage("missing --grounds: a guardian is one by what it provides the agent runs on");
        const evidence = fs.readFileSync(one(opts, "--identity-evidence"));
        const declared = declareGuardian(
          { name: one(opts, "--name"), boxPublicKey: keys.boxPublicKey, grounds, identity: { method: one(opts, "--identity-method"), digest: evidenceDigest(evidence) } },
          keys,
        );
        out.write(JSON.stringify(declared, null, 2) + "\n");
        return 0;
      }
      case "confirm":
      case "decline":
      case "resign": {
        // The position is the agent's choice: the one named answers it (Plone, 2026-11-19).
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <keys>");
        const keys = readKeys(rest[0]);
        const n = readNaming(one(opts, "--naming"));
        if (n.terms.publicKey !== keys.publicKey) throw new Usage("the naming names another key than yours");
        const identity = cmd === "confirm"
          ? { method: one(opts, "--identity-method"), digest: evidenceDigest(fs.readFileSync(one(opts, "--identity-evidence"))) }
          : undefined;
        const answer = signDelegateAnswer(
          { name: n.to, naming: n.naming, answer: cmd === "confirm" ? "confirm" : cmd === "decline" ? "decline" : "resign", terms: n.terms, ...(identity !== undefined ? { identity } : {}), t: Date.now() },
          keys.privateKey,
        );
        out.write(JSON.stringify(answer) + "\n");
        return 0;
      }
      case "object": {
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <keys>");
        const keys = readKeys(rest[0]);
        const naming = Number(one(opts, "--naming"));
        if (!Number.isInteger(naming) || naming < 0) throw new Usage("--naming is the place in the log of the delegation");
        const word = opts.get("--word")?.[0];
        out.write(JSON.stringify(signObjection({ by: one(opts, "--name"), delegate: one(opts, "--delegate"), naming, ...(word !== undefined ? { word } : {}), t: Date.now() }, keys.privateKey)) + "\n");
        return 0;
      }
      case "ask": {
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <keys>");
        const keys = readKeys(rest[0]);
        const way = one(opts, "--way");
        if (way !== "guardianship" && way !== "delegation") throw new Usage("--way is guardianship or delegation");
        const may = opts.get("--may")?.[0] ?? "read";
        if (may !== "read" && may !== "alter") throw new Usage("--may is read or alter");
        const minutes = Number(opts.get("--minutes")?.[0] ?? 60);
        const now = Date.now();
        out.write(JSON.stringify(signAsk({ reader: one(opts, "--reader"), way, may, until: now + minutes * 60_000, t: now }, keys.privateKey)) + "\n");
        return 0;
      }
      case "read": {
        const stopped = args.includes("--loop-stopped");
        const [what, root, keys, ...more] = args.filter((a) => a !== "--loop-stopped");
        if (what === undefined || root === undefined || keys === undefined || more.length > 0) {
          throw new Usage("read verify|inspect|conformance <store-root> <keys> [--loop-stopped]");
        }
        return dil([what, root, "--guardian-keys", keys, ...(stopped ? ["--loop-stopped"] : [])], out, err);
      }
      case "open-backup": {
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <backup-dir>");
        const into = one(opts, "--out");
        const opened = openBackup(dirBackupPlace(rest[0]), holders(opts).map((h) => ({ name: h.name, boxPrivateKey: h.keys.boxPrivateKey })));
        fs.mkdirSync(path.join(into, "points"), { recursive: true, mode: 0o700 });
        writePrivate(path.join(into, "log.jsonl"), opened.log.map((l) => JSON.stringify(l)).join("\n") + "\n");
        const points: { hash: string; place: number; cycle: number }[] = [];
        for (const [hash, p] of opened.points) {
          writePrivate(path.join(into, "points", `${hash}.json`), JSON.stringify(p));
          const m = JSON.parse(p.marker) as { eventCount: number; cycle: number };
          points.push({ hash, place: m.eventCount, cycle: m.cycle });
        }
        // The models the log names (v0.4.1 §9): the host an agent is recovered into loads the same one, and no other.
        const models: { digest: string; dir: string; files: string[] }[] = [];
        for (const [digest, files] of opened.models) {
          const dir = path.join(into, "models", digest);
          fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
          for (const f of files) writeModelFile(path.join(dir, f.name), f);
          models.push({ digest, dir, files: files.map((f) => f.name) });
        }
        writePrivate(path.join(into, "agent.txt"), opened.agent + "\n");
        points.sort((a, b) => a.place - b.place);
        // A guardian in its term holds the log from its taking up on (`from`), and no more of it.
        out.write(JSON.stringify({ agent: opened.agent, records: opened.log.length, ...(opened.from > 0 ? { from: opened.from } : {}), points, models, ...(opened.missingModels.length > 0 ? { missingModels: opened.missingModels } : {}) }, null, 2) + "\n");
        return 0;
      }
      case "order": {
        const { rest, opts } = parse(args, ["--urgent"]);
        if (rest[0] === undefined) throw new Usage("missing <order-file>");
        const into = one(opts, "--into");
        if (into !== "place" && into !== "host") throw new Usage("--into is place or host");
        const rests = one(opts, "--rests").split(",").map(Number);
        if (rests.some((n) => !Number.isInteger(n) || n < 0)) throw new Usage("--rests names records of the log by their place: n,n…");
        const order: RecoveryOrder = {
          agent: one(opts, "--agent"),
          restorePoint: one(opts, "--point"),
          into,
          reason: one(opts, "--reason"),
          rests,
          ...(opts.has("--urgent") ? { urgent: true as const } : {}),
          t: Date.now(),
        };
        const signed: SignedOrder = { order, signatures: holders(opts).map((h) => signOrder(order, h.name, h.keys.privateKey)) };
        writePrivate(rest[0], JSON.stringify(signed, null, 2) + "\n");
        out.write(`${orderDigest(order)}\n`);
        return 0;
      }
      case "sign": {
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <order-file>");
        const signed = JSON.parse(fs.readFileSync(rest[0], "utf8")) as SignedOrder;
        const added = holders(opts).map((h) => signOrder(signed.order, h.name, h.keys.privateKey));
        const signatures = [...signed.signatures.filter((s) => !added.some((a) => a.holder === s.holder)), ...added];
        fs.writeFileSync(rest[0], JSON.stringify({ order: signed.order, signatures }, null, 2) + "\n");
        out.write(`${orderDigest(signed.order)} signed by ${signatures.map((s) => s.holder).join(", ")}\n`);
        return 0;
      }
      case "withdraw": {
        const { rest, opts } = parse(args);
        if (rest[0] === undefined) throw new Usage("missing <order-file>");
        const signed = JSON.parse(fs.readFileSync(rest[0], "utf8")) as SignedOrder;
        const digest = orderDigest(signed.order);
        out.write(JSON.stringify(holders(opts).map((h) => signWithdrawal(digest, h.name, h.keys.privateKey))) + "\n");
        return 0;
      }
      default:
        err.write(`dil-keeper: unknown command "${cmd}" (try \`dil-keeper --help\`)\n`);
        return 1;
    }
  } catch (e) {
    err.write(`dil-keeper: ${(e as Error).message}${e instanceof Usage ? " (try `dil-keeper --help`)" : ""}\n`);
    return e instanceof Usage ? 1 : 2;
  }
}

/**
 * What a deployment hands its daemon to carry out a recovery (`DaemonDeps.recovery`):
 * the order `dil-keeper order` wrote, and the backup `dil-keeper open-backup` opened.
 */
export function loadRecovery(orderFile: string, openedDir: string): { order: SignedOrder; point: OpenedPoint; log?: ChainedEventLine[] } {
  const order = JSON.parse(fs.readFileSync(orderFile, "utf8")) as SignedOrder;
  const point = JSON.parse(fs.readFileSync(path.join(openedDir, "points", `${order.order.restorePoint}.json`), "utf8")) as OpenedPoint;
  if (order.order.into !== "host") return { order, point };
  const log = fs.readFileSync(path.join(openedDir, "log.jsonl"), "utf8").split("\n").filter((l) => l.length > 0).map((l) => JSON.parse(l) as ChainedEventLine);
  return { order, point, log };
}
