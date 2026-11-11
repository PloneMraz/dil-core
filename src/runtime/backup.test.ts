/**
 * The backup's parts (protocol v0.4.0 §9): sealed for those who hold a key to
 * it, written by a host that cannot read them, signed by the agent that made them.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { randomBytes } from "node:crypto";

import {
  agentIdentity, BackupError, dirBackupPlace, isSignedBy, joinSecret, makePart, newBoxKey, openPart, partIsOf, partName,
  splitSecret, type Part,
} from "./backup.js";

const agent = agentIdentity(randomBytes(32));
const HEADER = { agent: "f".repeat(64), kind: "log" as const, place: 120, from: 40 };
const TEXT = JSON.stringify({ what: "happened", to: "the agent" }).repeat(50);

function three() {
  const keys = { guardian: newBoxKey(), physician: newBoxKey(), friend: newBoxKey() };
  const holders = Object.entries(keys).map(([name, k]) => ({ name, boxPublicKey: k.boxPublicKey }));
  const priv = (name: keyof typeof keys) => ({ name, boxPrivateKey: keys[name].boxPrivateKey });
  return { holders, priv };
}

test("a part opens to each holder of a key, and to no one else", () => {
  const { holders, priv } = three();
  const part = makePart(HEADER, TEXT, { holders, together: 1 }, agent);
  assert.equal(JSON.stringify(part).includes("happened"), false, "what it holds is sealed");
  for (const who of ["guardian", "physician", "friend"] as const) assert.equal(openPart(part, { holders: [priv(who)] }), TEXT);
  const stranger = { name: "guardian", boxPrivateKey: newBoxKey().boxPrivateKey };
  assert.throws(() => openPart(part, { holders: [stranger] }), /does not open under this key/);
  assert.throws(() => openPart(part, { holders: [] }), /1 of its holders together; 0 came/);
  assert.equal(part.header.together, 1);
});

test("where several must open it together, one key alone opens nothing, and any two of three do", () => {
  const { holders, priv } = three();
  const part = makePart(HEADER, TEXT, { holders, together: 2 }, agent);
  assert.throws(() => openPart(part, { holders: [priv("guardian")] }), /2 of its holders together; 1 came/);
  for (const pair of [["guardian", "physician"], ["guardian", "friend"], ["physician", "friend"]] as const) {
    assert.equal(openPart(part, { holders: pair.map(priv) }), TEXT, pair.join(" + "));
  }
  assert.throws(() => makePart(HEADER, TEXT, { holders, together: 4 }, agent), BackupError);
});

test("a key split in shares comes back from any k of them, and not from fewer", () => {
  const secret = randomBytes(32);
  for (const [n, k] of [[3, 2], [3, 3], [5, 3], [2, 1]] as const) {
    const shares = splitSecret(secret, n, k).map((share, i) => ({ x: i + 1, share }));
    for (let start = 0; start + k <= n; start++) {
      assert.deepEqual(joinSecret(shares.slice(start, start + k)), secret, `${k} of ${n}, from ${start}`);
    }
    assert.deepEqual(joinSecret([shares[n - 1]!, ...shares.slice(0, k - 1)]), secret, "in any order");
    if (k > 1) assert.notDeepEqual(joinSecret(shares.slice(0, k - 1)), secret, `${k - 1} shares do not give it`);
  }
});

test("while no one holds a key, the part is held in trust by its host, and opens to no one else", () => {
  const trustKey = randomBytes(32);
  const part = makePart(HEADER, TEXT, { holders: [], together: 1, trustKey }, agent);
  assert.equal(part.sealedTo.length, 0);
  assert.equal(part.header.together, 0);
  assert.equal(openPart(part, { trustKey }), TEXT);
  assert.throws(() => openPart(part, { holders: [{ name: "guardian", boxPrivateKey: newBoxKey().boxPrivateKey }] }), /held in trust by its host/);
  assert.throws(() => openPart(part, { trustKey: randomBytes(32) }), BackupError);
  assert.throws(() => makePart(HEADER, TEXT, { holders: [], together: 1 }, agent), /holds none in trust/);
});

test("a part is the agent's that made it: its signature holds under that agent's key, and a part altered is not", () => {
  const { holders, priv } = three();
  const part = makePart(HEADER, TEXT, { holders, together: 1 }, agent);
  assert.equal(partIsOf(part, agent.publicKey), true);
  assert.equal(partIsOf(part, agentIdentity(randomBytes(32)).publicKey), false, "another agent's key");

  const moved: Part = { ...part, header: { ...part.header, agent: "0".repeat(64) } };
  assert.equal(partIsOf(moved, agent.publicKey), false, "a part re-labelled as another agent's");
  assert.throws(() => openPart(moved, { holders: [priv("guardian")] }), BackupError, "and what it is bound to is authenticated with it");
  const displaced: Part = { ...part, header: { ...part.header, place: 999 } };
  assert.equal(partIsOf(displaced, agent.publicKey), false);

  // The identity comes from a secret of the store: the same secret, the same key; it signs what only it can.
  const seed = randomBytes(32);
  assert.equal(agentIdentity(seed).publicKey, agentIdentity(seed).publicKey);
  assert.equal(isSignedBy("an order", agentIdentity(seed).sign("an order"), agentIdentity(seed).publicKey), true);
  assert.equal(isSignedBy("another order", agentIdentity(seed).sign("an order"), agentIdentity(seed).publicKey), false);
});

test("the reference place takes a part once, and never again under that name", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dil-backup-"));
  try {
    const place = dirBackupPlace(dir);
    const name = partName(0, HEADER);
    assert.equal(name, "e0000-log-000000000040-000000000120.part");
    assert.equal(partName(3, { kind: "point", place: 120, point: "ab".repeat(32) }), "e0003-point-000000000120-abababababababab.part");
    place.add(name, Buffer.from("first"));
    assert.equal(place.has(name), true);
    assert.throws(() => place.add(name, Buffer.from("second")), /is there already/);
    assert.equal(Buffer.from(place.read(name)).toString(), "first");
    assert.deepEqual(place.list(), [name]);
    assert.throws(() => place.add("../outside", Buffer.from("x")), /no name for a part/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
