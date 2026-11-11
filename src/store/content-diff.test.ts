/**
 * What a revision changed, and what a datum held (protocol v0.4.0 §9).
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  applyChanges,
  canonical,
  contentDigest,
  ContentDiffError,
  diffContent,
  revertChanges,
  type DatumContent,
  type Json,
} from "./content-diff.js";

const TAGS = { domain: "model", kind: "program", object: "region" };
const c = (payload: Json, open: Json = TAGS): DatumContent => ({ payload, open });

/** Changes read forward give the after, read back give the before. */
function roundTrip(before: DatumContent, after: DatumContent) {
  const changes = JSON.parse(JSON.stringify(diffContent(before, after)));
  assert.deepEqual(applyChanges(before, changes), after, "forward");
  assert.deepEqual(revertChanges(after, changes), before, "back");
  return changes;
}

test("one cell of a grid changed is one part recorded, not the grid", () => {
  const grid = Array.from({ length: 30 }, (_, r) => Array.from({ length: 30 }, (_, k) => (r * k) % 7));
  const after = grid.map((row) => [...row]);
  after[12]![5] = 99;
  const changes = roundTrip(c({ grid }), c({ grid: after }));
  assert.deepEqual(changes, [{ path: ["payload", "grid", 12, 5], before: grid[12]![5], after: 99 }]);
});

test("a long text revised in one place records the place, not the text", () => {
  const line = (n: number) => `rule ${n}: when the region returns ${n}, expect ${n + 1}\n`;
  const text = Array.from({ length: 40 }, (_, n) => line(n)).join("");
  const revised = text.replace("expect 18", "expect 81");
  const changes = roundTrip(c({ code: text }), c({ code: revised }));
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].path, ["payload", "code"]);
  assert.equal(changes[0].before, "18");
  assert.equal(changes[0].after, "81");
  assert.equal(text.slice(changes[0].at, changes[0].at + 2), "18");
});

test("a short string is recorded whole, before and after", () => {
  assert.deepEqual(roundTrip(c({ code: "v1" }), c({ code: "v2" })), [{ path: ["payload", "code"], before: "v1", after: "v2" }]);
});

test("a part added has no before, a part taken away no after; null is a value", () => {
  const changes = roundTrip(c({ a: 1, gone: null, list: [1, 2, 3] }), c({ a: 1, came: null, list: [1] }));
  assert.deepEqual(changes, [
    { path: ["payload", "came"], after: null },
    { path: ["payload", "gone"], before: null },
    { path: ["payload", "list", 2], before: 3 },
    { path: ["payload", "list", 1], before: 2 },
  ]);
  roundTrip(c({ list: [] }), c({ list: [{ x: 1 }, [2], "three"] }));
});

test("open tags are part of what a revision changes", () => {
  const changes = roundTrip(c(1, TAGS), c(1, { ...TAGS, object: "weather", format: "ts" }));
  assert.deepEqual(changes, [
    { path: ["open", "format"], after: "ts" },
    { path: ["open", "object"], before: "region", after: "weather" },
  ]);
});

test("a payload replaced by another kind of value is one whole part", () => {
  assert.deepEqual(roundTrip(c([1, 2]), c({ a: 1 })), [{ path: ["payload"], before: [1, 2], after: { a: 1 } }]);
  assert.deepEqual(diffContent(c({ a: 1 }), c({ a: 1 })), []);
});

test("the digest is of what is held, not of how it was built", () => {
  assert.equal(canonical({ b: 1, a: [true, null] }), '{"a":[true,null],"b":1}');
  assert.equal(contentDigest(c({ b: 1, a: 2 })), contentDigest(c({ a: 2, b: 1 })));
  assert.notEqual(contentDigest(c({ a: 2 })), contentDigest(c({ a: 3 })));
});

test("changes that do not fit what the datum held are refused", () => {
  const changes = diffContent(c({ code: "v1" }), c({ code: "v2" }));
  assert.throws(() => applyChanges(c({ code: "other" }), changes), ContentDiffError);
  assert.throws(() => applyChanges(c({}), changes), ContentDiffError);
  assert.throws(() => revertChanges(c({ code: "v1" }), changes), ContentDiffError);
  const added = diffContent(c({ list: [1] }), c({ list: [1, 2] }));
  assert.throws(() => applyChanges(c({ list: [1, 9] }), added), ContentDiffError);
});
