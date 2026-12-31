/** Knowledge at hand is reasoned from, weighed as any datum is, and teaches nothing (protocol §6.6, §9; Plone, 2026-12-28). */

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { checkConformance } from "../conformance/checker.js";
import { createGlobMod } from "../loop/glob-mod.js";
import { createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8 } from "../loop/layers/index.js";
import { createDaemon } from "../runtime/daemon.js";
import { fixtureBackup } from "../runtime/fixture-backup.js";
import { scriptedSource } from "../runtime/host-source.js";
import { readLogRecords } from "../store/event-sink.js";
import { FIXTURE_KEY, fixtureCipher } from "../store/fixture-key.js";
import { layoutFor } from "../store/substrate.js";
import { admitHostData, TaggingGateError } from "../store/tagging-gate.js";
import { fixtureAgent } from "./fixture-agent.js";
import { loadModel } from "./load.js";
import { createMind } from "./mind.js";
import type { Guess } from "./guess.js";
import type { Model } from "./model.js";

const lights = (at: string, lamp: string): Guess => ({ when: [{ of: "switch", back: 1, is: "same", to: { value: at } }], then: { of: "lamp", value: lamp } });
const TAGS = { domain: "home", source: "guardian", form: "when-then" };
type Agent = ReturnType<typeof fixtureAgent>;
const tell = (a: Agent, id: string, payload: unknown, open: Record<string, string> = TAGS): void => a.data.put(id, admitHostData({ payload, admittingLayer: 1, open: { ...open, about: "lamp" } }, 1));
const provenance = (a: Agent, id: string): string => a.data.get(id)!.fixed.provenance;
const press = (a: Agent, at: string, lamp: string): void => {
  a.step(["switch", at]);
  a.step(["lamp", lamp]);
};
const models: readonly (Model | undefined)[] = [undefined, await loadModel({ code: "src/mind/models/geera-2.js" })];

test("what it was told is expected by the first time it bears, and leaves `prior` only when it is", () => {
  for (const model of models) {
    const a = fixtureAgent(model);
    tell(a, "up", lights("up", "lit"));
    tell(a, "down", lights("down", "dark"));
    press(a, "up", "lit");
    assert.equal(a.marks("lamp"), "·");
    assert.deepEqual(["up", "down"].map((id) => provenance(a, id)), ["running", "prior"]);
    press(a, "down", "green");
    assert.equal(a.marks("lamp"), "·x");
    assert.deepEqual(["up", "down"].map((id) => provenance(a, id)), ["running", "scar"]);
  }
});

test("what is learned is the same, whatever it was told", () => {
  for (const model of models) {
    const [told, wrong, untold] = [0, 1, 2].map((k) => {
      const a = fixtureAgent(model);
      if (k < 2) ["up", "down"].forEach((at, i) => tell(a, at, lights(at, ["lit", "dark"][(i + k) % 2]!)));
      for (let i = 0; i < 24; i++) ((up) => press(a, up ? "up" : "down", up ? "lit" : "dark"))((i * i + (i >> 1)) % 3 === 0);
      return a.guesses().map(({ when, then, held, failed, lately, aside }) => ({ when, then, held, failed, lately, aside }));
    });
    assert.ok(untold!.length > 0);
    assert.deepEqual(told, untold);
    assert.deepEqual(wrong, untold);
  }
});

test("no count beside it is heard, and what came with the tags of the mind's own does not enter", () => {
  const counts = { held: 16, failed: 0, lately: Array(16).fill(true) };
  const [plain, boasting] = [{}, counts].map((more) => {
    const a = fixtureAgent(undefined);
    tell(a, "it", { ...lights("up", "green"), ...more });
    for (let i = 0; i < 8; i++) press(a, "up", "lit");
    return a.marks();
  });
  assert.equal(boasting, plain);
  assert.throws(() => tell(fixtureAgent(undefined), "it", { ...lights("up", "green"), ...counts }, { domain: "mind", source: "mind", kind: "guess" }), TaggingGateError);
});

test("a guess of the mind's is weighed by what is remembered, and not by the count that stands in it", () => {
  const marks = [false, true].map((tamper) => {
    const a = fixtureAgent(undefined);
    for (let i = 0; i < 40; i++) {
      if (i === 20 && tamper) for (const { id, lately } of a.guesses()) a.data.put(id, { ...a.data.get(id)!, payload: { ...(a.data.get(id)!.payload as object), held: 0, failed: 99, lately: lately.map(() => false) } });
      press(a, i % 3 === 0 ? "up" : "down", i % 3 === 0 ? "lit" : "dark");
    }
    return a.marks();
  });
  assert.equal(marks[1], marks[0]);
});

test("declared by the host as the README shows, it enters through the gate, is used, and the log conforms", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dil-prior-"));
  try {
    const given = (at: string, lamp: string) => ({ id: `switch ${at}`, payload: lights(at, lamp), open: { ...TAGS, about: "lamp" } });
    const daemon = createDaemon({
      host: {
        boundary: { present: true },
        channels: [{ id: "hand", canReturn: true }, { id: "eye", canReturn: true }],
        store: { persistsAcrossCycles: true, root, key: FIXTURE_KEY, backup: fixtureBackup(root), preexisting: { scan: () => [given("up", "lit"), given("down", "green"), given("half", "dim")] } },
        trace: { externallyReadable: true },
        emitter: { canEmitFirstAction: true },
        outward: [{ id: "out", kind: "region", to: "the region" }],
        resilience: { wipesStateOnMismatch: false },
      },
      source: scriptedSource([["hand", "switch", "up"], ["eye", "lamp", "lit"], ["hand", "switch", "down"], ["eye", "lamp", "dark"]].map(([source_id, entity, value], i) => ({ signals: [{ source_id: source_id!, raw_payload: { entity, value }, t: i + 1 }], changes: [] }))),
      layers: { t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(), t5: createT5({ predict: createMind().rule }), t6: createT6(), t7: createT7(), t8: createT8() },
      glob: createGlobMod({ appraisalGain: 1 }, 0),
      initialEmission: { action: "boot" },
    });
    assert.equal(daemon.start().outcome, "qualify");
    daemon.run();
    daemon.close();
    const records = readLogRecords(layoutFor(root).eventLog, fixtureCipher(root));
    const moves = records.flatMap((r) => (r.kind === "activity" && r.activityKind === "provenance" && r.datumId.startsWith("switch ") ? [[r.datumId, r.from, r.to]] : []));
    assert.deepEqual(moves, [["switch up", "prior", "running"], ["switch down", "prior", "running"], ["switch down", "running", "scar"]]);
    // It left `prior` as what an expectation was, and was never recalled: its tags are in the record of its entry (§13 criterion 6).
    const store = checkConformance({ all: () => records }).results.find((r) => r.id === "6")!;
    assert.notEqual(store.verdict, "fail", JSON.stringify(store));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
