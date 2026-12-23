/**
 * The store's lock (protocol v0.4.0 §9): what is sealed opens only under its
 * key, at its place, unaltered.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { createStoreCipher, newDataKey, StoreClosedError, unwrapDataKey, wrapDataKey, isSealed } from "./cipher.js";

test("what is sealed opens to what it was, and not twice to the same bytes", () => {
  const c = createStoreCipher(newDataKey());
  const text = JSON.stringify({ seq: 7, record: { form: "entry", payload: "sun ".repeat(200) } });
  const a = c.sealLine("event-log-20261111.jsonl", 7, text);
  const b = c.sealLine("event-log-20261111.jsonl", 7, text);
  assert.notEqual(a, b, "a fresh nonce each time");
  assert.equal(c.openLine("event-log-20261111.jsonl", 7, a), text);
  assert.ok(Buffer.from(a, "base64").length > text.length, "a line of the log is sealed as it is: its segment is compressed whole when archived");
  assert.equal(Buffer.from(a, "base64").includes("sun sun sun"), false, "nothing of the text stands in the bytes");
  const value = c.sealValue("cycle-7", text);
  assert.ok(Buffer.from(value.slice(1), "base64").length < text.length / 2, "what [data] holds is deflated before it is sealed: it is never archived");

  const short = c.sealValue("signal-0-0", '{"a":1}');
  assert.ok(isSealed(short) && !isSealed('{"a":1}'));
  assert.equal(c.openValue("signal-0-0", short), '{"a":1}');
  assert.equal(c.openObject("abc", c.sealObject("abc", "[1,2,3]")), "[1,2,3]");
});

test("a record opens only at its own place, in its own segment, under its own key", () => {
  const c = createStoreCipher(newDataKey());
  const sealed = c.sealLine("event-log-20261111.jsonl", 7, "what happened");
  assert.throws(() => c.openLine("event-log-20261111.jsonl", 8, sealed), StoreClosedError, "moved to another place");
  assert.throws(() => c.openLine("event-log-20261112.jsonl", 7, sealed), StoreClosedError, "moved to another segment");
  assert.throws(() => createStoreCipher(newDataKey()).openLine("event-log-20261111.jsonl", 7, sealed), /does not open under this key/);
  const value = c.sealValue("cycle-3", "{}");
  assert.throws(() => c.openValue("cycle-4", value), StoreClosedError, "one datum's content under another's id");
});

test("a record altered by one bit does not open", () => {
  const c = createStoreCipher(newDataKey());
  const bytes = Buffer.from(c.sealLine("s", 0, "what happened, exactly"), "base64");
  for (const at of [0, 5, 20, bytes.length - 1]) {
    const bent = Buffer.from(bytes);
    bent[at]! ^= 1;
    assert.throws(() => c.openLine("s", 0, bent.toString("base64")), StoreClosedError, `byte ${at}`);
  }
  assert.throws(() => c.openLine("s", 0, bytes.subarray(0, 10).toString("base64")), /cut short/);
});

test("the data key is kept wrapped under the host key, and another key does not unwrap it", () => {
  const hostKey = randomBytes(32);
  const dataKey = newDataKey();
  const wrapped = wrapDataKey(hostKey, dataKey);
  assert.equal(Buffer.from(wrapped, "base64").length, 40);
  assert.deepEqual(unwrapDataKey(hostKey, wrapped), dataKey);
  assert.throws(() => unwrapDataKey(randomBytes(32), wrapped), /not this store's key/);
});

test("a new epoch: what is sealed from then on opens under its key alone; what was sealed before still opens (Plone, 2026-11-13)", () => {
  const first = newDataKey();
  const c = createStoreCipher(first);
  assert.equal(c.epoch(), 0);
  const before = { line: c.sealLine("seg", 1, "before"), value: c.sealValue("d", "before"), object: c.sealObject("o", "before"), block: c.sealBlock("a", 0, Buffer.from("before")) };
  const second = newDataKey();
  c.advance(second);
  assert.equal(c.epoch(), 1);
  const after = { line: c.sealLine("seg", 2, "after"), value: c.sealValue("d", "after"), object: c.sealObject("o", "after"), block: c.sealBlock("a", 1, Buffer.from("after")) };

  // The cipher holding both epochs opens both.
  assert.deepEqual([c.openLine("seg", 1, before.line), c.openLine("seg", 2, after.line)], ["before", "after"]);
  assert.deepEqual([c.openValue("d", before.value), c.openValue("d", after.value)], ["before", "after"]);
  assert.deepEqual([c.openObject("o", before.object), c.openObject("o", after.object)], ["before", "after"]);
  assert.deepEqual([c.openBlock("a", 0, before.block).toString(), c.openBlock("a", 1, after.block).toString()], ["before", "after"]);

  // Who held the first epoch's key alone — a guardian refused — opens the past, and nothing after.
  const old = createStoreCipher(first);
  assert.equal(old.openLine("seg", 1, before.line), "before");
  assert.equal(old.openValue("d", before.value), "before");
  assert.throws(() => old.openLine("seg", 2, after.line), /sealed under the key of epoch 1, which this reader does not hold/);
  assert.throws(() => old.openValue("d", after.value), StoreClosedError);
  assert.throws(() => old.openObject("o", after.object), StoreClosedError);
  assert.throws(() => old.openBlock("a", 1, after.block), StoreClosedError);

  // The epoch a thing names is bound in with it: changed, it does not open.
  const moved = Buffer.from(after.line, "base64");
  moved[0] = moved[0]! & 1; // claims the first epoch
  assert.throws(() => c.openLine("seg", 2, moved.toString("base64")), StoreClosedError);
});

test("the agent's secrets come from a root of their own: a copy of the data key does not give them", () => {
  const dataKey = newDataKey();
  const secret = newDataKey();
  const agent = createStoreCipher(dataKey, { secret });
  const copy = createStoreCipher(dataKey);
  assert.equal(copy.openLine("seg", 0, agent.sealLine("seg", 0, "x")), "x", "the copy reads the store");
  assert.notDeepEqual(copy.secret("identity"), agent.secret("identity"), "and cannot sign as the agent");
  assert.deepEqual(createStoreCipher(newDataKey(), { secret }).secret("identity"), agent.secret("identity"), "the secret does not move with the data key's epochs");
});
