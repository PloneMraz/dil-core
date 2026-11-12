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
  assert.equal(a.includes("sun"), false);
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
