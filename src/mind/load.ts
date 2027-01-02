/**
 * Loading a model from its files (protocol v0.4.1 §9, "Replacing the model"):
 * "At every start the implementation MUST compute the digest itself from what it
 * is about to run, never take it from the host's word".
 *
 * So the host gives paths, and not a model. Each file is read once; the digest is
 * computed from the bytes read; and what runs is those bytes, not the file read a
 * second time, which could be another by then.
 *
 * THE CODE IS ONE FILE, a JavaScript module whose default export makes the model:
 *
 *     export default (files) => ({ name: "…", concludes: (question) => … })
 *
 * It is given the other files' bytes by name (`files.weights`), copies of its
 * own. It cannot import a file beside itself: a model in several files is bundled
 * into one first, so that the digest is of all of its code.
 *
 * WHAT THIS DOES NOT REACH. The code runs with the host's own powers. It can open
 * another file or a library by an absolute path, and the digest does not cover
 * what it finds there. Whatever a model needs is to be among its files; whoever
 * writes or takes a model sees to that, for nothing here can.
 */

import * as fs from "node:fs";
import type { PredictRule } from "../loop/layers/t5.js";
import { holdModel, type HeldFile, type HeldModel } from "../store/held-model.js";
import type { Bridge } from "./bridges.js";
import type { Model } from "./model.js";

/** Where a model's files lie. */
export interface ModelSource {
  /** The module that makes it. */
  readonly code: string;
  /** Its other files (weights, a table), each under the name the code asks for it by. */
  readonly files?: Readonly<Record<string, string>>;
}

export class ModelFileError extends Error {
  constructor(detail: string) {
    super(`a model's files: ${detail}`);
    this.name = "ModelFileError";
    Object.setPrototypeOf(this, ModelFileError.prototype);
  }
}

/** How many were loaded: each is a module of its own, so that two agents in one process share nothing of a model's. */
let loaded = 0;

const heldBy = new WeakMap<object, HeldModel>();

/** What a model is held to; undefined where it was not loaded from files. */
export const heldOf = (model: object): HeldModel | undefined => heldBy.get(model);

/** The whole of a file, of any length (`readFileSync` stops at 2 GiB). */
function readWhole(file: string): Uint8Array {
  const fd = fs.openSync(file, "r");
  try {
    const content = Buffer.alloc(fs.fstatSync(fd).size);
    let at = 0;
    while (at < content.length) {
      const n = fs.readSync(fd, content, at, Math.min(content.length - at, 1 << 30), at);
      if (n === 0) throw new ModelFileError(`${file} grew shorter while it was read`);
      at += n;
    }
    return content;
  } finally {
    fs.closeSync(fd);
  }
}

/** A model's files, read and held to their digest, and nothing of them run: what whoever proposes one names it by. */
export function holdFiles(source: ModelSource): HeldModel {
  const others = Object.entries(source.files ?? {});
  for (const [name] of others) {
    if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name) || name === "code") throw new ModelFileError(`"${name}" cannot name a file of a model`);
  }
  const code = readWhole(source.code);
  const files = others.map(([name, file]) => ({ name, content: readWhole(file) }));
  return holdModel([{ name: "code", content: code }, ...files]);
}

async function make(source: ModelSource): Promise<{ readonly it: unknown; readonly held: HeldModel }> {
  const held = holdFiles(source);
  const [{ content: code }, ...files] = held.files as [HeldFile, ...HeldFile[]];
  let module: { readonly default?: unknown };
  try {
    module = (await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}#${loaded++}`)) as typeof module;
  } catch (err) {
    throw new ModelFileError(`${source.code} does not load as one module of its own (a model in several files is bundled into one first): ${err instanceof Error ? err.message : String(err)}`);
  }
  if (typeof module.default !== "function") throw new ModelFileError(`${source.code} has no default export that makes the model`);
  const copies = Object.fromEntries(files.map((f) => [f.name, new Uint8Array(f.content)]));
  return { it: await (module.default as (files: Record<string, Uint8Array>) => unknown)(copies), held };
}

/** The ways a model is asked. */
const ASKED = ["concludes", "accounts", "propose", "proposeOnSilence", "exchanged"] as const;
/** What a model was asked while a rule beside it reasoned too (until 2026-12-23): one that has these and not `concludes` is written for another mind. */
const ASKED_BEFORE = ["follows", "ledTo", "weighs"] as const;
/** What a model was asked before all learning was done by the part of the mind that stays (§6.6): one that has them is written for another mind. */
const THE_MINDS = ["repeats", "differs", "alike", "expect", "observe", "think", "silent", "thinkOnSilence"] as const;

/**
 * Load a model from its files, held to their digest: what `createMind` takes for
 * an agent with a store. What comes back is sealed: no other function can be put
 * in the place of one that was loaded.
 */
export async function loadModel(source: ModelSource): Promise<Model> {
  const { it, held } = await make(source);
  const from = it as Record<string, unknown> | null;
  const own = THE_MINDS.find((way) => typeof from?.[way] === "function");
  if (own !== undefined) throw new ModelFileError(`what ${source.code} makes has "${own}": the mind does not expect or learn by its model, it only reasons by it from what was learned`);
  if (from === null || typeof from !== "object" || typeof from.concludes !== "function") {
    const before = ASKED_BEFORE.filter((way) => typeof from?.[way] === "function");
    throw new ModelFileError(`what ${source.code} makes is no model: it has no "concludes", the one thing every model is asked${before.length > 0 ? ` (${before.map((w) => `"${w}"`).join(", ")} ${before.length > 1 ? "are" : "is"} asked no more)` : ""}`);
  }
  const model: Record<string, unknown> = typeof from.name === "string" ? { name: from.name } : {};
  for (const way of ASKED) {
    const fn = from[way];
    if (typeof fn === "function") model[way] = (...args: unknown[]): unknown => (fn as (...a: unknown[]) => unknown).apply(from, args);
  }
  const sealed = Object.freeze(model) as unknown as Model;
  heldBy.set(sealed, held);
  return sealed;
}

/** Load a rule for T5 itself, in place of a mind's, held the same way. */
export async function loadRule(source: ModelSource): Promise<PredictRule> {
  const { it, held } = await make(source);
  if (typeof it !== "function") throw new ModelFileError(`what ${source.code} makes is no rule`);
  return heldRule(it as PredictRule, held);
}

const bridgeHeld = new WeakMap<object, HeldModel>();
/** What a bridge is held to; undefined where it was not loaded from files. */
export const bridgeHeldOf = (bridge: object): HeldModel | undefined => bridgeHeld.get(bridge);

/**
 * Load a bridge of thought's (§6.6) from its files, held the same way: a module whose default export makes the
 * function that changes what a channel brought into a scene.
 */
export async function loadBridge(source: ModelSource): Promise<Bridge> {
  const { it, held } = await make(source);
  if (typeof it !== "function") throw new ModelFileError(`what ${source.code} makes is no bridge: it is no function`);
  const bridge: Bridge = Object.freeze((raw: unknown) => (it as Bridge)(raw));
  bridgeHeld.set(bridge, held);
  return bridge;
}

/** A rule that says what it is held to. */
export function heldRule(rule: PredictRule, held: HeldModel): PredictRule {
  const sealed: PredictRule = (...args) => rule(...args);
  const law = typeof rule.law === "string" && rule.law.length > 0 ? rule.law : "a rule loaded from its files, which gives itself no name";
  return Object.freeze(Object.assign(sealed, { law, thinksWith: { name: law, held } }, rule.onSilence !== undefined ? { onSilence: rule.onSilence } : {}, rule.ofMissing !== undefined ? { ofMissing: rule.ofMissing } : {}, rule.onClose !== undefined ? { onClose: rule.onClose } : {}));
}
