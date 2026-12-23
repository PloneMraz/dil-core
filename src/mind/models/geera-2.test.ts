/**
 * Geera-2, trial version 2 of the model the author develops for agents that run on
 * dil-core (README.md beside it). It is loaded from its file as any model is. What it
 * reasons to is tried where it was written; here, that the file is the one that was
 * tried, that a deployment can load it by the package's name, and that an agent's mind
 * can reason by it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";

import { checkConformance } from "../../conformance/checker.js";
import type { ExpectationActivity } from "../../store/resist-event.js";
import { fixtureAgent } from "../fixture-agent.js";
import { heldOf, loadModel } from "../load.js";

const code = fileURLToPath(import.meta.resolve("dil-core/models/geera-2.js"));

/** An agent is held to the digest of its model and starts with no other: a change is another file, with another number. */
const SHA256 = "c774877a40767974f490de73a8df74abf2d2ec567ef6e8e464e95de8eca0aa6e";
/** What the log names it by. */
const DIGEST = "4f25e39c733836aaa2243584dcd0e6ff4d3130ce8752944cde84b703d6dfbc9f";

test("the file is the one that was tried, and its README names it by the same digests", () => {
  assert.equal(createHash("sha256").update(fs.readFileSync(code)).digest("hex"), SHA256);
  const readme = fs.readFileSync(fileURLToPath(new URL("README.md", import.meta.resolve("dil-core/models/geera-2.js"))), "utf8");
  assert.ok(readme.includes(SHA256) && readme.includes(DIGEST));
});

test("it loads as any model does, held to its file, and proposes nothing", async () => {
  const geera = await loadModel({ code });
  assert.equal(geera.name, "Geera-2");
  assert.equal(geera.propose, undefined);
  assert.deepEqual([heldOf(geera)!.digest, heldOf(geera)!.files.map((f) => f.name)], [DIGEST, ["code"]]);
});

test("by it the mind concludes what no guess says by itself, and learns what it learns by any other", async () => {
  const life = (model: Awaited<ReturnType<typeof loadModel>> | undefined) => {
    const a = fixtureAgent(model);
    // Rain always follows sun, and the street is wet when it rained last.
    const sky = ["sun", "rain", "cloud", "sun", "rain", "sun", "rain", "cloud", "cloud", "sun", "rain", "fog", "sun", "rain", "sun", "rain", "fog", "cloud"];
    sky.forEach((v, i) => a.step(["street", i > 0 && sky[i - 1] === "rain" ? "wet" : `dry-${i}`], ["sky", v]));
    // The sky is not seen the second day.
    a.step(["sky", "sun"]);
    a.step(["street", "wet"]);
    const last = a.events.all().filter((r): r is ExpectationActivity => r.kind === "activity" && r.activityKind === "expectation" && r.entity === "street").at(-1)!;
    return { a, last };
  };
  const [by, without] = [life(await loadModel({ code })), life(undefined)];
  assert.equal(without.last.unforeseen, true);
  assert.deepEqual([by.last.unforeseen, by.last.delta, by.last.heldBy!.length], [undefined, 0, 2]);
  assert.equal(by.a.mind().report().unconcluded, 0);
  assert.deepEqual(by.a.guesses().map(({ when, then }) => ({ when, then })), without.a.guesses().map(({ when, then }) => ({ when, then })));
  assert.equal(checkConformance(by.a.events).results.filter((r) => r.verdict === "fail" && r.id !== "7").length, 0);
});
