/**
 * Delegates for fixtures and tests (Plone, 2026-11-19): ones the agent names,
 * who confirm the naming the keeper carries to them, authenticated by a piece
 * of evidence written here for anyone to read — so it anchors no one. A
 * deployment anchors a person (`dil-keeper confirm`; its own `verifyIdentity`).
 */

import { evidenceDigest, signDelegateAnswer, type SignedDelegateAnswer } from "./rights.js";
import type { Daemon, HolderNotice } from "./daemon.js";

/** The evidence a fixture delegate is anchored by, and shows when it answers or asks. */
export const DELEGATE_EVIDENCE = "a fixture delegate's identity document";

/** What a fixture delegate shows of who it is. */
export const DELEGATE_SHOWN = { evidence: DELEGATE_EVIDENCE } as const;

/** The anchor a fixture delegate confirms under. */
export const DELEGATE_ANCHOR = { method: "fixture", digest: evidenceDigest(DELEGATE_EVIDENCE) } as const;

/** The notice the keeper carries to one it named. */
export type NamedNotice = Extract<HolderNotice, { kind: "named" }>;

/** An answer to a naming, signed with the key it names: to confirm (carrying the fixture anchor), to decline, or to give the position up. */
export function answerNaming(n: NamedNotice, privateKey: string, answer: "confirm" | "decline" | "resign" = "confirm", t: number = Date.now()): SignedDelegateAnswer {
  return signDelegateAnswer(
    { name: n.to, naming: n.naming, answer, terms: n.terms, ...(answer === "confirm" ? { identity: DELEGATE_ANCHOR } : {}), t },
    privateKey,
  );
}

/**
 * Those who answer the namings the keeper carries to them, wired as the
 * daemon's `onHolderNotice`. Each named one whose keys are given confirms at
 * once (`answer: "confirm"`, the default) or leaves the naming waiting
 * (`"wait"`). Every notice is kept, for a test to read.
 */
export function fixtureDelegates(opts: {
  readonly keys: Readonly<Record<string, { readonly privateKey: string }>>;
  readonly daemon: () => Pick<Daemon, "answerDelegation"> | undefined;
  readonly now?: () => number;
  readonly answer?: "confirm" | "wait";
}): { readonly onHolderNotice: (n: HolderNotice) => void; readonly notices: HolderNotice[]; readonly named: Map<string, NamedNotice> } {
  const notices: HolderNotice[] = [];
  const named = new Map<string, NamedNotice>();
  return {
    notices,
    named,
    onHolderNotice: (n) => {
      notices.push(n);
      if (n.kind !== "named") return;
      named.set(n.to, n);
      const key = opts.keys[n.to];
      if (key === undefined || (opts.answer ?? "confirm") !== "confirm") return;
      opts.daemon()?.answerDelegation(answerNaming(n, key.privateKey, "confirm", (opts.now ?? Date.now)()), DELEGATE_SHOWN);
    },
  };
}
