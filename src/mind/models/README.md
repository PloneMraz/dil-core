# Models carried with dil-core

| File | What it is |
|---|---|
| [`standing.ts`](standing.ts) | The *standing model*: a rule of a few lines, part of the implementation. The mind reasons by it until a guardian sets up a model. |
| [`geera-1.js`](geera-1.js) | **Geera-1**, the first trial version of Geera, the model the author of dil-core, Huỳnh Mai Phúc (Plone Mraz), develops for agents that run on dil-core. |

**What Geera is for.** dil-core needs a model the mind can reason by, or no agent can run on it with more than the standing rule. Geera is that model: the author builds it to run his own agents by, so that dil-core runs without a rented model and without one that brings data from outside with it. Geera-1 is trial version 1, and better ones will follow.

**For anyone else it is there to read and to try.** It is not used unless you set it up, and nobody has to: the guardian chooses an agent's first model, and whoever chooses answers for the choice. That choice is made once. To replace a model afterwards takes a report that it is broken, and the agent and its guardian both ([*Before you choose a model*](../../../README.md#before-you-choose-a-model)); that a later version is better is no such report. So an agent started on Geera-1 stays on it: choose it for a trial, and not yet for an agent meant to last.

## Geera-1

Trial version 1. A set of rules in one file that can be read. It has no weights and no training data, asks no other model, and keeps nothing between two questions. It looks at no word: two values are the same or not.

From what the agent has learned it reasons to what will come, in this order, and stops at the first that gives an answer:

1. **What the guesses say by themselves.** Where they say different things, the evidence of those that agree is added up, by how often each lately held.
2. **What they say by a likeness**, with one thing put in the place of another it was found like.
3. **What follows** through several steps, up to eight, where no guess says it by itself.
4. **What must have been**, from what happened back to what would account for it, the commoner cause first.

It concludes even in doubt, and gives no conclusion only where nothing learned bears on what is asked.

### Setting it up

```ts
import { fileURLToPath } from "node:url";
import { createMind, createT5, loadModel } from "dil-core";

const geera = await loadModel({ code: fileURLToPath(import.meta.resolve("dil-core/models/geera-1.js")) });
const t5 = createT5({ predict: createMind(geera).rule });
```

The log holds an agent to these two digests, so the file is never edited. A better one will be another file, with another number.

- The file's own SHA-256: `aa710320a1944fd00c093e55054c36dc3bdb5dca7e58f8e06dc5f5b39bff2bc7`
- The model's, by which the log names it, made from its files' names, digests and lengths: `cf8858884663ebb6d2f3a2f15122ab92ec6ca7c517846c23c634d4656960a4da`

### What it was measured to do

Measured by the author on 2026-12-23 in small made-up worlds of one or a few things. The programs that ran them are not in this repository. Each cell is right / wrong / no conclusion.

| World | Times asked | Standing model | Geera-1 |
|---|---|---|---|
| A course of three steps, each holding 85 times in 100, seen only at its start | 100 | 0 / 0 / 100 | 64 / 36 / 0 |
| The same, each step holding 70 times in 100 | 100 | 0 / 0 / 100 | 30 / 55 / 15 |
| Two causes of one thing, the one met first being the rarer | 100 | 17 / 10 / 73 | 78 / 22 / 0 |
| Two signs that disagree, never seen together with what they are signs of | 360 | 94 / 109 / 157 | 122 / 120 / 118 |

Where one guess is enough it does little better than the standing model: over 18 worlds with some order, 200 returns each and the average of 8 runs, 3203 right and 296 wrong in all, against 3184 and 312.

### What it does not do

- It proposes no action. An agent that reasons by it expects and learns, and commands nothing of its own.
- It cannot count the days that have passed: what it is asked does not say which cycle it is. Where a step on the way already says something of what is asked, it stops there, though more days may have gone by.
- It reasons back by one step only, and only to causes the agent has learned, so it can be surer of a cause than it should be.
- It takes the guesses as independent of one another when it adds up their evidence, which is not quite true.
- Where a guess says something by itself, it does not weigh that against what would follow through several steps.
- It can draw no more than was learned. In a world of weak signs the mind takes few guesses, and there is little to reason from.
