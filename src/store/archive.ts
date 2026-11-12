/**
 * Archiving the closed segments of the `[event]` log (DECIDE@IMPL tag F, ARCHIVE
 * in decisions.ts; Plone, 2026-11-12).
 *
 * A segment is closed once a later one exists: the sink writes only the last.
 * A closed segment is read a block of ARCHIVE_BLOCK_LINES lines at a time,
 * each line checked as it comes — its place the next in the chain, its `prev`
 * the hash before it, its own hash holding over what it says — and the block
 * compressed and sealed into a new file. When the last block is in, the file's
 * index is written, it is synced, renamed into place, and read back whole: what
 * it holds must be, line for line, what the segment held. Only then is it done,
 * and the daemon records an `archive` line and removes the segment.
 *
 * No line is altered and none is lost: from the first byte written to the
 * segment's removal, the segment is there and is what is read; after, the
 * archive is. A daemon stopped half way leaves a file under a temporary name,
 * which the next start removes and begins again; or an archive beside its
 * segment, which it verifies and completes.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash, type Hash } from "node:crypto";
import { hashChainEntry, CHAIN_GENESIS, type ChainedEventLine } from "./hash-chain.js";
import { chainHashAt, iterChainedLines, listSegments, readLinesAt } from "./event-sink.js";
import { ARCHIVE_SUFFIX, indexBytes, packBlock, readArchiveIndex, readBlock, type ArchiveBlock, type ArchiveIndex } from "./archive-format.js";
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
   * At a start: remove what a stop left half made; and return each archive
   * that stands beside its segment, verified against it — for the daemon to
   * record, if the log does not already, and to retire.
   */
  recover(): ArchiveDone[];
}

const TMP = ".tmp";

const archiveNameOf = (segment: string): string => segment.replace(/\.jsonl$/, ARCHIVE_SUFFIX);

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

export function createArchiver(dir: string, cipher?: StoreCipher): Archiver {
  interface Job {
    segment: string;
    file: string;
    tmp: string;
    fd: number;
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
    return all.slice(0, -1).filter((s) => !s.archived && !fs.existsSync(archiveNameOf(s.file)));
  };

  function begin(): Job | null {
    const seg = closed()[0];
    if (seg === undefined) return null;
    const segment = path.basename(seg.file);
    const tmp = path.join(dir, archiveNameOf(segment) + TMP);
    fs.rmSync(tmp, { force: true });
    const head = readLinesAt(seg.file, 0, 1, cipher).lines[0];
    if (head === undefined) return null;
    return {
      segment, file: seg.file, tmp, fd: fs.openSync(tmp, "wx"), pos: 0, offset: 0, blocks: [],
      digest: createHash("sha256"), first: true,
      prev: head.seq === 0 ? CHAIN_GENESIS : (chainHashAt(dir, head.seq - 1, cipher) ?? ""),
      next: head.seq, from: head.seq,
    };
  }

  function finish(j: Job): ArchiveDone {
    // The chain goes on into the segment after: its first line's `prev` is this one's last hash.
    const after = iterChainedLines(dir, cipher, j.next).next().value as ChainedEventLine | undefined;
    if (after !== undefined && (after.seq !== j.next || after.prev !== j.prev)) {
      throw new ArchiveError(`${j.segment} does not lead into the segment after it`);
    }
    const name = path.basename(archiveNameOf(j.file));
    const index: ArchiveIndex = {
      "dil-archive": 1, segment: j.segment, from: j.from, to: j.next, blocks: j.blocks,
      sealed: cipher !== undefined, digest: j.digest.digest("hex"),
    };
    fs.writeSync(j.fd, indexBytes(index));
    fs.fsyncSync(j.fd);
    fs.closeSync(j.fd);
    const final = path.join(dir, name);
    fs.renameSync(j.tmp, final);
    // Read back whole: what it holds is, line for line, what the segment held.
    const back = readArchiveIndex(final);
    if (digestLines(back.blocks.flatMap((_, i) => [...readBlock(final, back, i, cipher)])) !== index.digest) {
      fs.rmSync(final, { force: true });
      throw new ArchiveError(`${name} does not read back as ${j.segment}`);
    }
    return { segment: j.segment, archive: name, from: index.from, to: index.to, digest: index.digest };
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
          const bytes = packBlock(lines.map((l) => JSON.stringify(l)), path.basename(archiveNameOf(j.file)), j.blocks.length, cipher);
          fs.writeSync(j.fd, bytes);
          j.blocks.push({ from: lines[0]!.seq, count: lines.length, offset: j.offset, length: bytes.length });
          j.offset += bytes.length;
          j.pos = next;
        }
        return null;
      } catch (err) {
        try { fs.closeSync(j.fd); } catch { /* closed already */ }
        fs.rmSync(j.tmp, { force: true });
        job = null;
        throw err;
      }
    },
    retire(done: ArchiveDone): void {
      const file = path.join(dir, done.segment);
      if (!fs.existsSync(path.join(dir, done.archive))) throw new ArchiveError(`${done.archive} is not there; ${done.segment} stays`);
      fs.rmSync(file, { force: true });
    },
    recover(): ArchiveDone[] {
      if (!fs.existsSync(dir)) return [];
      const out: ArchiveDone[] = [];
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith(ARCHIVE_SUFFIX + TMP)) fs.rmSync(path.join(dir, name), { force: true });
      }
      for (const name of fs.readdirSync(dir).filter((n) => n.endsWith(ARCHIVE_SUFFIX))) {
        const segment = name.replace(new RegExp(`\\${ARCHIVE_SUFFIX}$`), ".jsonl");
        if (!fs.existsSync(path.join(dir, segment))) continue;
        const file = path.join(dir, name);
        let index: ArchiveIndex;
        try {
          index = readArchiveIndex(file);
          const held = digestLines(index.blocks.flatMap((_, i) => [...readBlock(file, index, i, cipher)]));
          const was = digestLines(readLinesAt(path.join(dir, segment), 0, Number.MAX_SAFE_INTEGER, cipher).lines);
          if (held !== index.digest || was !== index.digest) throw new ArchiveError("does not match");
        } catch {
          fs.rmSync(file, { force: true }); // made half, or not what the segment holds: it is made again
          continue;
        }
        out.push({ segment, archive: name, from: index.from, to: index.to, digest: index.digest });
      }
      return out;
    },
  };
}
