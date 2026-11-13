/**
 * Archiving the closed segments of the `[event]` log (DECIDE@IMPL tag F, ARCHIVE
 * in decisions.ts; Plone, 2026-11-12).
 *
 * A segment is closed once a later one exists: the sink writes only the last.
 * A closed segment is read a block of ARCHIVE_BLOCK_LINES lines at a time,
 * each line checked as it comes — its place the next in the chain, its `prev`
 * the hash before it, its own hash holding over what it says — and the block
 * compressed and sealed. When the last block is in, the archive is written and
 * read back whole: what it holds must be, line for line, what the segment held.
 * Only then is it done, and the daemon records an `archive` line and removes
 * the segment.
 *
 * Where the archive goes. By default beside the log, under a temporary name,
 * renamed into place once whole. Or, where the host declares one (`store.
 * archivePlace`), in a place of its own — storage written once and never
 * removed from (WORM), say, which the guardian provides. There nothing is
 * renamed and nothing removed: the archive is held in memory until whole and
 * written once, under its name or, where an attempt cut short holds that name
 * already, under the next (`~2`, `~3`…). An archive cut short has no index, and
 * no reader takes it for one.
 *
 * No line is altered and none is lost: from the first byte written to the
 * segment's removal, the segment is there and is what is read; after, the
 * archive is.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash, type Hash } from "node:crypto";
import { hashChainEntry, CHAIN_GENESIS, type ChainedEventLine } from "./hash-chain.js";
import { chainHashAt, iterChainedLines, listSegments, readLinesAt } from "./event-sink.js";
import {
  ARCHIVE_SUFFIX, indexBytes, isWholeArchive, packBlock, readArchiveIndex, readBlock, type ArchiveBlock, type ArchiveIndex,
} from "./archive-format.js";
import { ARCHIVE_BLOCK_LINES } from "./decisions.js";
import type { StoreCipher } from "./cipher.js";

export class ArchiveError extends Error {
  constructor(detail: string) {
    super(`archive: ${detail}`);
    this.name = "ArchiveError";
    Object.setPrototypeOf(this, ArchiveError.prototype);
  }
}

/** An archive made and verified, its segment still in place: for the daemon to record, then to retire. */
export interface ArchiveDone {
  /** The segment's file name, and the archive's. */
  readonly segment: string;
  readonly archive: string;
  readonly from: number;
  readonly to: number;
  readonly digest: string;
}

export interface Archiver {
  /** Archive at most `blocks` blocks; returns what was completed, if anything was. */
  step(blocks: number): ArchiveDone | null;
  /** Remove the segment an archive was made of. Called once the `archive` record is in the log. */
  retire(done: ArchiveDone): void;
  /**
   * At a start: remove what a stop left half made (where it can be removed);
   * and return each archive that stands beside its segment, verified against
   * it — for the daemon to record, if the log does not already, and to retire.
   */
  recover(): ArchiveDone[];
}

const TMP = ".tmp";
const STEM_OF = /^(event-log-\d{8}(?:-\d{3})?)(?:~\d+)?\.arch$/;

/** The archive a segment is first meant to become. */
const archiveNameOf = (segment: string): string => path.basename(segment).replace(/\.jsonl$/, ARCHIVE_SUFFIX);

/** The digest of a stretch of lines, as an archive holds them. */
function digestLines(lines: Iterable<ChainedEventLine>): string {
  const h = createHash("sha256");
  let first = true;
  for (const l of lines) {
    if (!first) h.update("\n");
    h.update(JSON.stringify(l), "utf8");
    first = false;
  }
  return h.digest("hex");
}

/** Which attempt an archive's file is: 1 for its own name, k for `~k`. */
export function attemptOf(file: string): number {
  const m = /~(\d+)\.arch$/.exec(file);
  return m ? Number(m[1]) : 1;
}

/** Every whole archive of a segment in a place. */
function archivesOf(place: string, segment: string): string[] {
  if (!fs.existsSync(place)) return [];
  const stem = segment.replace(/\.jsonl$/, "");
  return fs
    .readdirSync(place)
    .filter((n) => STEM_OF.exec(n)?.[1] === stem)
    .map((n) => path.join(place, n))
    .filter(isWholeArchive);
}

export function createArchiver(dir: string, cipher?: StoreCipher, place?: string): Archiver {
  /** Where archives go: beside the log, or the place the host declared. */
  const into = place ?? dir;
  const writtenOnce = place !== undefined;
  interface Job {
    segment: string;
    file: string;
    name: string;
    /** Beside the log: the temporary file written block by block. In a place of its own: the blocks held until whole. */
    tmp?: string;
    fd?: number;
    held: Buffer[];
    pos: number;
    offset: number;
    blocks: ArchiveBlock[];
    digest: Hash;
    first: boolean;
    prev: string;
    next: number;
    from: number;
  }
  let job: Job | null = null;

  /** The closed segments not yet archived, oldest first: every live segment but the last of all. */
  const closed = () => {
    const all = listSegments(dir);
    return all.slice(0, -1).filter((s) => !s.archived && archivesOf(into, path.basename(s.file)).length === 0);
  };

  function begin(): Job | null {
    const seg = closed()[0];
    if (seg === undefined) return null;
    const segment = path.basename(seg.file);
    const name = archiveNameOf(segment);
    const head = readLinesAt(seg.file, 0, 1, cipher).lines[0];
    if (head === undefined) return null;
    let tmp: string | undefined;
    let fd: number | undefined;
    if (!writtenOnce) {
      tmp = path.join(into, name + TMP);
      fs.rmSync(tmp, { force: true });
      fd = fs.openSync(tmp, "wx");
    }
    return {
      segment, file: seg.file, name, ...(tmp !== undefined ? { tmp, fd } : {}), held: [], pos: 0, offset: 0, blocks: [],
      digest: createHash("sha256"), first: true,
      prev: head.seq === 0 ? CHAIN_GENESIS : (chainHashAt(dir, head.seq - 1, cipher) ?? ""),
      next: head.seq, from: head.seq,
    };
  }

  /** The name an archive is written under in a place written once: its own, or the next free after an attempt cut short. */
  function freeName(name: string): string {
    if (!fs.existsSync(path.join(into, name))) return name;
    for (let k = 2; ; k++) {
      const next = name.replace(/\.arch$/, `~${k}.arch`);
      if (!fs.existsSync(path.join(into, next))) return next;
    }
  }

  function finish(j: Job): ArchiveDone {
    // The chain goes on into the segment after: its first line's `prev` is this one's last hash.
    const after = iterChainedLines(dir, cipher, j.next).next().value as ChainedEventLine | undefined;
    if (after !== undefined && (after.seq !== j.next || after.prev !== j.prev)) {
      throw new ArchiveError(`${j.segment} does not lead into the segment after it`);
    }
    const index: ArchiveIndex = {
      "dil-archive": 2, segment: j.segment, name: j.name, from: j.from, to: j.next, blocks: j.blocks,
      sealed: cipher !== undefined, digest: j.digest.digest("hex"),
    };
    let final: string;
    if (writtenOnce) {
      // Written once, whole, never renamed.
      final = path.join(into, freeName(j.name));
      const fd = fs.openSync(final, "wx");
      try {
        fs.writeSync(fd, Buffer.concat([...j.held, indexBytes(index)]));
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
    } else {
      fs.writeSync(j.fd!, indexBytes(index));
      fs.fsyncSync(j.fd!);
      fs.closeSync(j.fd!);
      final = path.join(into, j.name);
      fs.renameSync(j.tmp!, final);
    }
    // Read back whole: what it holds is, line for line, what the segment held.
    const back = readArchiveIndex(final);
    if (digestLines(back.blocks.flatMap((_, i) => [...readBlock(final, back, i, cipher)])) !== index.digest) {
      try { fs.rmSync(final, { force: true }); } catch { /* a place written once keeps it; the segment is still what is read */ }
      throw new ArchiveError(`${path.basename(final)} does not read back as ${j.segment}`);
    }
    return { segment: j.segment, archive: path.basename(final), from: index.from, to: index.to, digest: index.digest };
  }

  return {
    step(budget: number): ArchiveDone | null {
      job ??= begin();
      if (job === null) return null;
      const j = job;
      try {
        for (let b = 0; b < budget; b++) {
          const { lines, next } = readLinesAt(j.file, j.pos, ARCHIVE_BLOCK_LINES, cipher);
          if (lines.length === 0) {
            job = null;
            return finish(j);
          }
          for (const l of lines) {
            if (l.seq !== j.next || l.prev !== j.prev || hashChainEntry(l.seq, l.prev, l.schemaVersion, l.record) !== l.hash) {
              throw new ArchiveError(`line #${l.seq} of ${j.segment} does not hold in the chain: the segment is not archived`);
            }
            if (!j.first) j.digest.update("\n");
            j.digest.update(JSON.stringify(l), "utf8");
            j.first = false;
            j.prev = l.hash;
            j.next = l.seq + 1;
          }
          const bytes = packBlock(lines.map((l) => JSON.stringify(l)), j.name, j.blocks.length, cipher);
          if (writtenOnce) j.held.push(bytes);
          else fs.writeSync(j.fd!, bytes);
          j.blocks.push({ from: lines[0]!.seq, count: lines.length, offset: j.offset, length: bytes.length });
          j.offset += bytes.length;
          j.pos = next;
        }
        return null;
      } catch (err) {
        if (j.fd !== undefined) {
          try { fs.closeSync(j.fd); } catch { /* closed already */ }
        }
        if (j.tmp !== undefined) fs.rmSync(j.tmp, { force: true });
        job = null;
        throw err;
      }
    },
    retire(done: ArchiveDone): void {
      const file = path.join(dir, done.segment);
      if (!fs.existsSync(path.join(into, done.archive))) throw new ArchiveError(`${done.archive} is not there; ${done.segment} stays`);
      fs.rmSync(file, { force: true });
    },
    recover(): ArchiveDone[] {
      if (!fs.existsSync(into)) return [];
      const out: ArchiveDone[] = [];
      if (!writtenOnce) {
        for (const name of fs.readdirSync(into)) {
          if (name.endsWith(ARCHIVE_SUFFIX + TMP)) fs.rmSync(path.join(into, name), { force: true });
        }
      }
      const live = new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".jsonl")) : []);
      for (const segment of live) {
        // The newest whole archive of a segment still standing.
        const made = archivesOf(into, segment).sort((a, b) => attemptOf(b) - attemptOf(a))[0];
        if (made === undefined) continue;
        let index: ArchiveIndex;
        try {
          index = readArchiveIndex(made);
          const held = digestLines(index.blocks.flatMap((_, i) => [...readBlock(made, index, i, cipher)]));
          const was = digestLines(readLinesAt(path.join(dir, segment), 0, Number.MAX_SAFE_INTEGER, cipher).lines);
          if (held !== index.digest || was !== index.digest) throw new ArchiveError("does not match");
        } catch {
          // Made half, or not what the segment holds: it is made again. Where it cannot be removed, it stays, unread.
          try { fs.rmSync(made, { force: true }); } catch { /* written once */ }
          continue;
        }
        out.push({ segment, archive: path.basename(made), from: index.from, to: index.to, digest: index.digest });
      }
      return out;
    },
  };
}
