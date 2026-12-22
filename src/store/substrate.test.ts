/**
 * Smoke test — Bước 1.5 sub-step (a): substrate claim + DIL-CLAIM.
 *
 * DIL imposes its layout + claim on a raw directory (the host's physical memory):
 *   - a fresh substrate is stamped and laid out;
 *   - a resume with a matching claim is accepted;
 *   - a resume with a foreign/incompatible or corrupt claim is refused (DIL will
 *     not rule a store it did not stamp, or one under a different law).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import {
  DIL_CLAIM,
  claimSubstrate,
  layoutFor,
  SubstrateClaimError,
} from "./substrate.js";

function tmpRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "dil-substrate-"));
}

test("claiming a fresh substrate lays out the three store kinds and writes DIL-CLAIM", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);

  assert.ok(fs.existsSync(layout.memory), "memory/ created");
  assert.ok(fs.existsSync(layout.eventLog), "event-log/ created");
  assert.ok(fs.existsSync(layout.commits), "commits/ created");
  assert.ok(fs.existsSync(layout.claimFile), "DIL-CLAIM written");

  const stored = JSON.parse(fs.readFileSync(layout.claimFile, "utf8"));
  assert.equal(stored.protocol, DIL_CLAIM.protocol);
  assert.equal(stored.tagSchema, DIL_CLAIM.tagSchema);
  assert.equal(stored.layout, DIL_CLAIM.layout);

  fs.rmSync(root, { recursive: true, force: true });
});

test("layoutFor resolves canonical paths under store/", () => {
  const layout = layoutFor("/tmp/x");
  assert.match(layout.memory, /store[\\/]memory$/);
  assert.match(layout.eventLog, /store[\\/]event-log$/);
  assert.match(layout.commits, /store[\\/]commits$/);
  assert.match(layout.claimFile, /store[\\/]DIL-CLAIM\.json$/);
});

test("resuming a substrate with a matching claim is accepted (claim not rewritten)", () => {
  const root = tmpRoot();
  const first = claimSubstrate(root);
  const before = fs.readFileSync(first.claimFile, "utf8");

  const second = claimSubstrate(root); // resume
  const after = fs.readFileSync(second.claimFile, "utf8");
  assert.equal(after, before, "an existing matching claim is left untouched");

  fs.rmSync(root, { recursive: true, force: true });
});

test("resuming a substrate with a foreign/incompatible claim is refused", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);
  // A store stamped under a different protocol law.
  fs.writeFileSync(
    layout.claimFile,
    JSON.stringify({ protocol: "0.2", tagSchema: 1, layout: 1 }),
  );
  assert.throws(() => claimSubstrate(root), SubstrateClaimError);

  fs.rmSync(root, { recursive: true, force: true });
});

test("a store of protocol v0.4.0 is continued under v0.4.1, and its claim advanced; no other version is", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);
  fs.writeFileSync(layout.claimFile, JSON.stringify({ protocol: "0.4.0", tagSchema: 6, layout: 1 }));
  claimSubstrate(root);
  const after = JSON.parse(fs.readFileSync(layout.claimFile, "utf8"));
  assert.deepEqual([after.protocol, after.tagSchema], ["0.4.1", 7]);
  for (const protocol of ["0.3.9", "0.4.2"]) {
    fs.writeFileSync(layout.claimFile, JSON.stringify({ protocol, tagSchema: 6, layout: 1 }));
    assert.throws(() => claimSubstrate(root), SubstrateClaimError, protocol);
  }
  // The layout still has to be this one.
  fs.writeFileSync(layout.claimFile, JSON.stringify({ protocol: "0.4.0", tagSchema: 6, layout: 2 }));
  assert.throws(() => claimSubstrate(root), SubstrateClaimError);
  fs.rmSync(root, { recursive: true, force: true });
});

test("a corrupt (unparsable) claim is refused rather than run", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);
  fs.writeFileSync(layout.claimFile, "{ not json");
  assert.throws(() => claimSubstrate(root), SubstrateClaimError);

  fs.rmSync(root, { recursive: true, force: true });
});

test("a pre-versioning stored tag-schema is refused (policy B): its [event] chain cannot be verified", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);
  // a substrate stamped under the PRE-VERSIONING schema (v1, the 3-state provenance
  // era): its [event] lines carry no per-line stamp and were hashed under the old
  // version-less formula, so the versioned chain cannot verify them.
  fs.writeFileSync(layout.claimFile, JSON.stringify({ protocol: "0.4.0", tagSchema: 1, layout: 1 }));
  // DIL refuses at the door rather than advancing the claim over an unverifiable
  // trust-root log (the substrate↔chain coherence policy B keeps).
  assert.throws(() => claimSubstrate(root), SubstrateClaimError);
  // and the refusal names the VERSION boundary as the reason, not a vague mismatch
  try {
    claimSubstrate(root);
    assert.fail("expected a refusal");
  } catch (e) {
    assert.match((e as Error).message, /pre-versioning|cannot be verified/);
  }
  // the claim file was left untouched (not advanced) — a clean non-start
  const after = JSON.parse(fs.readFileSync(layout.claimFile, "utf8"));
  assert.equal(after.tagSchema, 1);
  fs.rmSync(root, { recursive: true, force: true });
});

test("a newer stored tag-schema is refused — an older DIL must not write it", () => {
  const root = tmpRoot();
  const layout = claimSubstrate(root);
  fs.writeFileSync(layout.claimFile, JSON.stringify({ protocol: "0.4.0", tagSchema: 999, layout: 1 }));
  assert.throws(() => claimSubstrate(root), SubstrateClaimError);
  fs.rmSync(root, { recursive: true, force: true });
});
