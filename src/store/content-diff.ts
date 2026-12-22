/**
 * What a datum held, and what a revision changed in it (protocol v0.4.0 §9,
 * "Revision is not entry").
 *
 * A revision's record carries, "for each part of the datum that changed, of its
 * content or of its open tags, where in the datum it lies, what it held before,
 * and what it holds after; and a digest of the datum's content after the
 * revision". From a datum's entry and its revisions, what it held at any cycle
 * is read back exactly and checked against the digest. This file is that
 * arithmetic: the content of a datum, its digest, the changes between two
 * contents, and the changes applied forward or taken back.
 *
 * The content of a datum is its payload and its open tags: what a write can
 * change. Its fixed tags move by their own rules, each move a record of its own
 * (`provenance`, `layer-exit`), and are no part of a revision.
 */

import { createHash } from "node:crypto";
import type { OpenTags, TaggedDatum } from "./tags.js";
import { SPLICE_MIN } from "./decisions.js";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Where in a datum's content a part lies: keys of objects, places in arrays. */
export type ContentPath = readonly (string | number)[];

/**
 * A part that changed. `before` absent: the part was not there. `after` absent:
 * it is there no longer. Both present: it held `before` and holds `after`.
 */
export interface PartChange {
  readonly path: ContentPath;
  readonly before?: Json;
  readonly after?: Json;
}

/**
 * A change inside a string: from place `at`, `before` stood where `after` now
 * stands. A long text revised in one place records that place, not the text.
 */
export interface SpliceChange {
  readonly path: ContentPath;
  readonly at: number;
  readonly before: string;
  readonly after: string;
}

export type ContentChange = PartChange | SpliceChange;

/** What a write can change of a datum: its payload and its open tags. */
export interface DatumContent {
  readonly payload: Json;
  readonly open: Json;
}

export class ContentDiffError extends Error {
  constructor(detail: string) {
    super(`content does not read back: ${detail}`);
    this.name = "ContentDiffError";
    Object.setPrototypeOf(this, ContentDiffError.prototype);
  }
}

function isSplice(c: ContentChange): c is SpliceChange {
  return typeof (c as SpliceChange).at === "number";
}

function isObject(v: Json): v is { [key: string]: Json } {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** A value as the store holds it: plain JSON, whatever held it in memory. */
function plain(value: unknown): Json {
  return value === undefined ? null : (JSON.parse(JSON.stringify(value)) as Json);
}

/** The content of a datum, as plain JSON. */
export function contentOf(datum: { readonly payload: unknown; readonly open: OpenTags }): DatumContent {
  return { payload: plain(datum.payload), open: plain(datum.open) };
}

/**
 * One text for one value: object keys in order, so that two contents that hold
 * the same hold the same text, however each was built.
 */
export function canonical(value: Json): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k]!)}`).join(",")}}`;
}

/** The digest of a datum's content: sha256 of its canonical text. */
export function contentDigest(content: DatumContent): string {
  return createHash("sha256").update(canonical(content as unknown as Json), "utf8").digest("hex");
}

/** The digest of what a datum holds. */
export function digestOf(datum: { readonly payload: unknown; readonly open: OpenTags }): string {
  return contentDigest(contentOf(datum));
}

/**
 * The digest of a payload alone, without its tags: sha256 of its canonical text.
 * A recording's (v0.4.1 §4), so that it is the same whatever tags it entered with.
 */
export function payloadDigest(payload: unknown): string {
  return createHash("sha256").update(canonical(plain(payload)), "utf8").digest("hex");
}

function diff(a: Json, b: Json, path: ContentPath, out: ContentChange[]): void {
  if (a === b) return;
  if (typeof a === "string" && typeof b === "string") {
    if (a.length + b.length < SPLICE_MIN) {
      out.push({ path, before: a, after: b });
      return;
    }
    let head = 0;
    const most = Math.min(a.length, b.length);
    while (head < most && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    out.push({ path, at: head, before: a.slice(head, a.length - tail), after: b.slice(head, b.length - tail) });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const shared = Math.min(a.length, b.length);
    for (let i = 0; i < shared; i++) diff(a[i]!, b[i]!, [...path, i], out);
    for (let i = shared; i < b.length; i++) out.push({ path: [...path, i], after: b[i]! });
    // From the end, so that each part taken away is the last one there.
    for (let i = a.length - 1; i >= shared; i--) out.push({ path: [...path, i], before: a[i]! });
    return;
  }
  if (isObject(a) && isObject(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      const inA = Object.hasOwn(a, k);
      const inB = Object.hasOwn(b, k);
      if (inA && inB) diff(a[k]!, b[k]!, [...path, k], out);
      else if (inB) out.push({ path: [...path, k], after: b[k]! });
      else out.push({ path: [...path, k], before: a[k]! });
    }
    return;
  }
  if (canonical(a) === canonical(b)) return;
  out.push({ path, before: a, after: b });
}

/** Every part that differs between two contents, each with where it lies. */
export function diffContent(before: DatumContent, after: DatumContent): ContentChange[] {
  const out: ContentChange[] = [];
  diff(before as unknown as Json, after as unknown as Json, [], out);
  return out;
}

function show(path: ContentPath): string {
  return path.length === 0 ? "(the whole content)" : path.join(".");
}

/** The value with one part replaced, removed or added; nothing else touched. */
function withPart(root: Json, path: ContentPath, depth: number, from: Json | undefined, to: Json | undefined, c: ContentChange): Json {
  if (depth === path.length) {
    if (isSplice(c)) {
      // `from`/`to` are the two texts of the splice, in the direction applied.
      if (typeof root !== "string" || root.slice(c.at, c.at + (from as string).length) !== from) {
        throw new ContentDiffError(`at ${show(path)}, place ${c.at}, the text is not what the change says it was`);
      }
      return root.slice(0, c.at) + (to as string) + root.slice(c.at + (from as string).length);
    }
    if (from === undefined ? root !== undefined : canonical(root) !== canonical(from)) {
      throw new ContentDiffError(`${show(path)} does not hold what the change says it held`);
    }
    return to as Json;
  }
  const step = path[depth]!;
  const last = depth === path.length - 1;
  if (Array.isArray(root) && typeof step === "number") {
    const copy = [...root];
    if (last && !isSplice(c) && from === undefined) {
      if (step !== copy.length) throw new ContentDiffError(`${show(path)} is not the next place in its array`);
      copy.push(to as Json);
      return copy;
    }
    if (step >= copy.length) throw new ContentDiffError(`${show(path)} is not there`);
    if (last && !isSplice(c) && to === undefined) {
      if (step !== copy.length - 1) throw new ContentDiffError(`${show(path)} is not the last place in its array`);
      if (canonical(copy[step]!) !== canonical(from as Json)) {
        throw new ContentDiffError(`${show(path)} does not hold what the change says it held`);
      }
      copy.pop();
      return copy;
    }
    copy[step] = withPart(copy[step]!, path, depth + 1, from, to, c);
    return copy;
  }
  if (isObject(root) && typeof step === "string") {
    const copy = { ...root };
    const has = Object.hasOwn(copy, step);
    if (last && !isSplice(c) && from === undefined) {
      if (has) throw new ContentDiffError(`${show(path)} is there already`);
      copy[step] = to as Json;
      return copy;
    }
    if (!has) throw new ContentDiffError(`${show(path)} is not there`);
    if (last && !isSplice(c) && to === undefined) {
      if (canonical(copy[step]!) !== canonical(from as Json)) {
        throw new ContentDiffError(`${show(path)} does not hold what the change says it held`);
      }
      delete copy[step];
      return copy;
    }
    copy[step] = withPart(copy[step]!, path, depth + 1, from, to, c);
    return copy;
  }
  throw new ContentDiffError(`${show(path)} leads through a part that is neither an object nor an array`);
}

function step(content: DatumContent, c: ContentChange, forward: boolean): DatumContent {
  const from = forward ? c.before : c.after;
  const to = forward ? c.after : c.before;
  if (c.path.length === 0 && !isSplice(c) && (from === undefined || to === undefined)) {
    throw new ContentDiffError("a change of the whole content names both what it held and what it holds");
  }
  return withPart(content as unknown as Json, c.path, 0, from, to, c) as unknown as DatumContent;
}

/**
 * A content with a revision's changes applied: what the datum held after it.
 * Throws when the content is not what the changes say it was before.
 */
export function applyChanges(content: DatumContent, changes: readonly ContentChange[]): DatumContent {
  let out = content;
  for (const c of changes) out = step(out, c, true);
  return out;
}

/** A content with a revision's changes taken back: what the datum held before it. */
export function revertChanges(content: DatumContent, changes: readonly ContentChange[]): DatumContent {
  let out = content;
  for (let i = changes.length - 1; i >= 0; i--) out = step(out, changes[i]!, false);
  return out;
}

/** A datum holding the given content, its fixed tags untouched. */
export function withContent<T extends TaggedDatum>(datum: T, content: DatumContent): TaggedDatum {
  return { payload: content.payload, fixed: datum.fixed, open: content.open as unknown as OpenTags };
}
