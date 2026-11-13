/**
 * A guardian for fixtures and tests: one who takes the position up under its own
 * signature, states what it provides, and is anchored by a piece of evidence
 * written here for anyone to read — so it anchors no one. A deployment anchors a
 * person (`declareGuardian`, `dil-keeper accept`; its own `verifyIdentity`).
 */

import { declareGuardian, evidenceDigest, type GuardianDeclaration, type Identity } from "./rights.js";

/** The evidence the fixture guardian is anchored by, and shows when it asks. */
export const FIXTURE_EVIDENCE = "the fixture guardian's identity document";

/** What the fixture guardian shows of who it is at an ask. */
export const FIXTURE_SHOWN = { evidence: FIXTURE_EVIDENCE } as const;

/** The host's declaration of a fixture guardian, signed with its identity. */
export function fixtureGuardian(name: string, keys: Identity & { readonly boxPublicKey?: string }, grounds: readonly string[] = ["the machine the agent runs on"]): GuardianDeclaration {
  return declareGuardian(
    { name, ...(keys.boxPublicKey !== undefined ? { boxPublicKey: keys.boxPublicKey } : {}), grounds, identity: { method: "fixture", digest: evidenceDigest(FIXTURE_EVIDENCE) } },
    keys,
  );
}
