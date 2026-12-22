/**
 * The openings of the store that stand (protocol v0.4.0 §9, "The store is closed;
 * it is opened by consent"): the one right to read and the one to alter, each with
 * the digest of the key issued for it.
 *
 * READ FROM THE LOG ALONE. The right "is a record in the `[event]` log naming the
 * reader and the term", so it stands for that term whether or not the loop was
 * stopped in between: a key issued before the host went down still reads when it
 * comes up, and an opening made after it names the key it ends. Kept only in
 * memory, a stop took the right from its holder with nothing in the log to say so.
 *
 * A right by guardianship goes with the position. Where another person is declared
 * in it at a start, or none, the gap says so, and the key of the one before opens
 * nothing more; the next opening within its term still names it as ended.
 *
 * A right by delegation goes with the delegation it was made under: it ends when
 * the agent takes that back, when the one named gives it up, and when the one
 * named confirms another in its place, and the record of each names the key it
 * ends (v0.4.1 §9; Plone, 2026-12-22).
 */

import type { GuardianDeclared, LogRecord } from "../store/resist-event.js";
import type { May, Way } from "./rights.js";

interface Person {
  readonly publicKey: string;
  readonly identity?: string;
}
export interface Held {
  readonly digest: string;
  readonly reader: string;
  readonly way: Way;
  readonly from: number;
  readonly until: number;
  /** By guardianship: who stood as guardian when it was made. */
  readonly by?: Person;
  /** It opens nothing more, though its term has not passed. */
  readonly lapsed?: true;
}
export type HeldOpenings = Partial<Record<May, Held>>;

const RIGHTS = ["read", "alter"] as const;

/** Whether the guardian declared is that person: by its key, or by who it is. */
const isStill = (p: Person | undefined, g: GuardianDeclared | undefined): boolean =>
  p !== undefined && g !== undefined && (p.publicKey === g.publicKey || (p.identity !== undefined && p.identity === g.identity?.digest));

export interface Openings {
  /** One record of the log. `guardian`: who the log said stood as guardian before it. */
  read(r: LogRecord, guardian: GuardianDeclared | undefined): void;
  /** The last opening for this right, lapsed or past its term too. */
  last(may: May): Held | undefined;
  /** The keys last issued by guardianship to this name: what a refusal that takes effect ends. */
  ofGuardian(name: string): readonly string[];
  /** The keys by delegation to this name whose term has not passed: what ends with the delegation. */
  ofDelegate(name: string, now: number): readonly string[];
  state(): HeldOpenings;
  load(kept: HeldOpenings): void;
  /** Openings of a log kept before they were: a start then took every right away. They are only named as ended. */
  loadPast(records: Iterable<LogRecord>): void;
}

export function createOpenings(): Openings {
  let held: HeldOpenings = {};
  const read: Openings["read"] = (r, guardian) => {
    if (r.kind === "opening") {
      const by = r.way === "guardianship" && guardian !== undefined
        ? { publicKey: guardian.publicKey, ...(guardian.identity !== undefined ? { identity: guardian.identity.digest } : {}) }
        : undefined;
      held = { ...held, [r.may]: { digest: r.key, reader: r.reader, way: r.way, from: r.from, until: r.until, ...(by !== undefined ? { by } : {}) } };
    } else if (r.kind === "refused") {
      for (const may of RIGHTS) if (held[may] !== undefined && r.ends.includes(held[may].digest)) held = { ...held, [may]: undefined };
    } else if ((r.kind === "delegation" && r.withdrawn) || (r.kind === "delegate-answer" && r.answer !== "decline")) {
      for (const may of RIGHTS) if (held[may]?.way === "delegation" && held[may].reader === r.name) held = { ...held, [may]: undefined };
    } else if (r.kind === "gap") {
      for (const may of RIGHTS) {
        const h = held[may];
        if (h?.way === "guardianship" && !isStill(h.by, r.guardian)) held = { ...held, [may]: { ...h, lapsed: true } };
      }
    }
  };
  const by = (way: Way, name: string): Held[] =>
    RIGHTS.flatMap((may) => {
      const h = held[may];
      return h !== undefined && h.way === way && h.reader === name ? [h] : [];
    });
  return {
    read,
    last: (may) => held[may],
    ofGuardian: (name) => by("guardianship", name).map((h) => h.digest),
    ofDelegate: (name, now) => by("delegation", name).filter((h) => h.until > now).map((h) => h.digest),
    state: () => held,
    load: (kept) => void (held = { ...kept }),
    loadPast(records) {
      for (const r of records) read(r, undefined);
      for (const may of RIGHTS) if (held[may] !== undefined) held = { ...held, [may]: { ...held[may], lapsed: true } };
    },
  };
}
