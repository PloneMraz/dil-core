/**
 * An archived segment of the `[event]` log (DECIDE@IMPL tag F, ARCHIVE_* in
 * decisions.ts; Plone, 2026-11-12).
 *
 * A segment, once closed, is kept a second way: its lines, unchanged, gathered
 * in blocks of ARCHIVE_BLOCK_LINES, each block compressed (Brotli) and sealed
 * under a key of the store's for that archive and that block. Records are not
 * altered: each line is the chained line it was, `seq`, `prev`, record, `hash`
 * — the chain verifies through an archive as through a segment. What changes is
 * how the bytes lie on disk: a log in the clear compresses about eight times,
 * and a line sealed on its own hardly at all.
 *
 * The file: the sealed blocks one after another, then an index in the clear —
 * for each block the first place in the chain it holds, how many lines, and
 * where it lies — then the index's length in sixteen digits. A read opens the
 * one block that holds the line it wants (`readBlock`), never the whole day.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import type { ChainedEventLine } from "./hash-chain.js";
import { StoreClosedError, type StoreCipher } from "./cipher.js";
import { ARCHIVE_QUALITY } from "./decisions.js";

export const ARCHIVE_SUFFIX = ".arch";

export interface ArchiveBlock {
  /** The first place in the chain the block holds. */
  readonly from: number;
  readonly count: number;
  readonly offset: number;
  readonly length: number;
}

export interface ArchiveIndex {
  /** 2: each sealed block begins with the epoch of the key it was sealed under (cipher.ts); 1: it did not. */
  readonly "dil-archive": 1 | 2;
  /** The segment it was made of. */
  readonly segment: string;
  /**
   * The name its blocks are sealed under: the archive's name as it was first
   * meant. Where a place written once already holds that name (an attempt cut
   * short), the file lies under another (`~2`, `~3`…), and its blocks still
   * open under this one.
   */
  readonly name?: string;
  /** The first place in the chain it holds, and one past the last. */
  readonly from: number;
  readonly to: number;
  readonly blocks: readonly ArchiveBlock[];
  /** Whether the blocks are sealed under the store's key. */
  readonly sealed: boolean;
  /** sha256 of the lines, as text, joined by newlines: what the `archive` record names. */
  readonly digest: string;
}

const FOOTER_DIGITS = 16;

/** Compress (and seal, with a cipher) one block of lines. */
export function packBlock(lines: readonly string[], archive: string, index: number, cipher?: StoreCipher): Buffer {
  const plain = Buffer.from(lines.join("\n"), "utf8");
  const packed = brotliCompressSync(plain, {
    params: { [constants.BROTLI_PARAM_QUALITY]: ARCHIVE_QUALITY, [constants.BROTLI_PARAM_SIZE_HINT]: plain.length },
  });
  return cipher === undefined ? packed : cipher.sealBlock(archive, index, packed);
}

// Indexes read, kept: an archive is never written again, so its index is known by its file and size.
const indexes = new Map<string, ArchiveIndex>();

/** The index at the end of an archive. Throws where there is none: an archive cut short holds no index. */
export function readArchiveIndex(file: string): ArchiveIndex {
  const st = fs.statSync(file);
  const key = `${file}|${st.size}|${st.mtimeMs}`;
  const kept = indexes.get(key);
  if (kept !== undefined) return kept;
  const index = readIndexOf(file);
  if (indexes.size >= 4096) indexes.delete(indexes.keys().next().value as string);
  indexes.set(key, index);
  return index;
}

/** Whether a file is a whole archive: its index reads. */
export function isWholeArchive(file: string): boolean {
  try {
    readArchiveIndex(file);
    return true;
  } catch {
    return false;
  }
}

function readIndexOf(file: string): ArchiveIndex {
  const fd = fs.openSync(file, "r");
  try {
    const size = fs.fstatSync(fd).size;
    if (size < FOOTER_DIGITS) throw new Error(`archive ${file} is cut short`);
    const tail = Buffer.alloc(FOOTER_DIGITS);
    fs.readSync(fd, tail, 0, FOOTER_DIGITS, size - FOOTER_DIGITS);
    const length = Number(tail.toString("latin1"));
    if (!Number.isInteger(length) || length <= 0 || length > size - FOOTER_DIGITS) throw new Error(`archive ${file} has no index`);
    const text = Buffer.alloc(length);
    fs.readSync(fd, text, 0, length, size - FOOTER_DIGITS - length);
    return JSON.parse(text.toString("utf8")) as ArchiveIndex;
  } finally {
    fs.closeSync(fd);
  }
}

/** The index and its footer, as they end an archive. */
export function indexBytes(index: ArchiveIndex): Buffer {
  const text = Buffer.from(JSON.stringify(index), "utf8");
  return Buffer.concat([text, Buffer.from(String(text.length).padStart(FOOTER_DIGITS, "0"), "latin1")]);
}

// The blocks last opened, kept at hand: a reader going back through the log
// meets the same block read after read. An archive is never written again, so
// a block is known by its file, its size and its place.
const opened = new Map<string, readonly ChainedEventLine[]>();
const AT_HAND = 4;

/** The lines of one block of an archive, in order. */
export function readBlock(file: string, index: ArchiveIndex, i: number, cipher?: StoreCipher): readonly ChainedEventLine[] {
  const b = index.blocks[i]!;
  const key = `${file}|${b.offset}|${b.length}`;
  const kept = opened.get(key);
  if (kept !== undefined) return kept;
  if (index.sealed && cipher === undefined) throw new StoreClosedError("its log is encrypted, and no key was given");
  const fd = fs.openSync(file, "r");
  const raw = Buffer.alloc(b.length);
  try {
    fs.readSync(fd, raw, 0, b.length, b.offset);
  } finally {
    fs.closeSync(fd);
  }
  const name = index.name ?? path.basename(file);
  const packed = index.sealed ? cipher!.openBlock(name, i, raw, index["dil-archive"] !== 1) : raw;
  const lines = brotliDecompressSync(packed).toString("utf8").split("\n").map((l) => JSON.parse(l) as ChainedEventLine);
  if (lines.length !== b.count || lines[0]?.seq !== b.from) throw new Error(`block ${i} of ${name} does not hold what its index says`);
  if (opened.size >= AT_HAND) opened.delete(opened.keys().next().value as string);
  opened.set(key, lines);
  return lines;
}

/** The block of an archive that holds place `seq`, or -1. */
export function blockOf(index: ArchiveIndex, seq: number): number {
  let lo = 0;
  let hi = index.blocks.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = index.blocks[mid]!;
    if (seq < b.from) hi = mid - 1;
    else if (seq >= b.from + b.count) lo = mid + 1;
    else return mid;
  }
  return -1;
}
