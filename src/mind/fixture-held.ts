/**
 * For tests: a rule or a model written in the test, held to a digest as one
 * loaded from files is. Every one is held to the same digest, so that a test may
 * stop an agent and start it with another closure over the same rule. No
 * deployment does this: what it loads, it loads from files (`load.ts`).
 */

import type { PredictRule } from "../loop/layers/t5.js";
import { holdModel } from "../store/held-model.js";
import { heldRule } from "./load.js";

const FIXTURE = holdModel([{ name: "code", content: Buffer.from("a rule written in a test", "utf8") }]);

export const fixtureHeld = (rule: PredictRule): PredictRule => heldRule(rule, FIXTURE);
