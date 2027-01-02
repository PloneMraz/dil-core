# Models carried with dil-core

| File | What it is |
|---|---|
| [`standing.ts`](standing.ts) | The *standing model*: a rule of a few lines, part of the implementation. The mind reasons by it until a guardian sets up a model. |
| [`geera-2.js`](geera-2.js) | **Geera-2**, the second trial version of Geera, the model the author of dil-core, Huỳnh Mai Phúc (Plone Mraz), develops for agents that run on dil-core. |

**What Geera is for.** dil-core needs a model the mind can reason by, or no agent can run on it with more than the standing rule. Geera is that model: the author builds it to run his own agents by, so that dil-core runs without a rented model and without one that brings data from outside with it. Geera-2 is trial version 2, and the one carried here. Later versions are carried by the author's own agents and are not copied here; Geera-1 is in this repository's history.

**For anyone else it is there to read and to try.** It is not used unless you set it up, and nobody has to: the guardian chooses an agent's first model, and whoever chooses answers for the choice. That choice is made once. To replace a model afterwards takes a report that it is broken, and the agent and its guardian both ([*Before you choose a model*](../../../GUIDE.md#before-you-choose-a-model)); that a later version is better is no such report. So an agent started on Geera-2 stays on it: choose it for a trial, and not yet for an agent meant to last.

## Geera-2

**Not for an agent that is to wait for what comes seldom.** Of a thing that comes once among many askings, a train once a day where the hour strikes each hour, Geera-2 expects that it will not come, each hour, its own among them, and so does not notice the day it stays away. The standing model does the same. What was learned of the train is in the store all the same, and a model that weighs the one against the other would reason from it (*Since 2027-01-02*, below).

**Not for an agent with a bridge.** Geera-2 was made before the mind learned of the pieces of a scene ([*Bridges*](../../../GUIDE.md#bridges)), and does not know the comparisons that speak of them. With a bridge it is silent or wrong where they decide. The standing model reads them.

Trial version 2. A set of rules in one file that can be read. It has no weights and no training data, asks no other model, and keeps nothing between two questions. It looks at no word: two values are the same or not.

From what the agent has learned it reasons to what will come, in this order, and stops at the first that gives an answer:

1. **What the guesses say by themselves.** Where they say different things, the evidence of those that agree is added up, by how often each lately held, counted anew for each question; but an exception outweighs its rule (below).
2. **What they say by a likeness**, with one thing put in the place of another it was found like.
3. **What follows** through several steps, up to eight, where no guess says it by itself.
4. **What must have been**, from what happened back to what would account for it, the commoner cause first.

**An exception outweighs its rule**, which is what is new since Geera-1. "The lamp is dark" held 15 of its latest 16 times, and "after a press it is lit" 6 of 6; yet at each press the first was wrong, and Geera-1 still went by it. A guess that has every condition of another, and more, is an exception to it. Geera-2 sets the two against each other only at the times they said different things, the latest eight, and where the exception was clearly the better there, the rule is not heard.

It concludes even in doubt, and gives no conclusion only where nothing learned, and nothing given beforehand, bears on what is asked.

### Setting it up

```ts
import { fileURLToPath } from "node:url";
import { createMind, createT5, loadModel } from "dil-core";

const geera = await loadModel({ code: fileURLToPath(import.meta.resolve("dil-core/models/geera-2.js")) });
const t5 = createT5({ predict: createMind(geera).rule });
```

The log holds an agent to these two digests, so the file is never edited. A better one will be another file, with another number.

- The file's own SHA-256: `c774877a40767974f490de73a8df74abf2d2ec567ef6e8e464e95de8eca0aa6e`
- The model's, by which the log names it, made from its files' names, digests and lengths: `4f25e39c733836aaa2243584dcd0e6ff4d3130ce8752944cde84b703d6dfbc9f`

### What it was measured to do

Measured by the author on 2026-12-23 in small made-up worlds of one or a few things. The programs that ran them are not in this repository. Each cell is right / wrong / no conclusion.

| World | Times asked | Standing model | Geera-2 |
|---|---|---|---|
| A course of three steps, each holding 85 times in 100, seen only at its start | 300 | 0 / 0 / 300 | 183 / 117 / 0 |
| The same, each step holding 70 times in 100 | 300 | 0 / 0 / 300 | 77 / 187 / 36 |
| Two causes of one thing, the one met first being the rarer | 300 | 69 / 31 / 200 | 244 / 56 / 0 |
| Two signs that disagree, never seen together with what they are signs of | 300 | 90 / 91 / 119 | 112 / 102 / 86 |

These were measured before the mind came to learn, of each thing, from that thing's own latest returns (2026-12-28). With that, Geera-2 does worse in the third world, by 7 to 8 points in 100.

Since 2026-12-31 the mind hands its model all it learned, what lately failed too, to be weighed anew at each use (protocol §6.6, *Nothing is used unweighed*). Geera-2 was written when only what mostly held was handed to it: where a weak guess speaks of what is asked by itself, it goes by that before it reasons back to a cause. Measured on 300 lives of each world, right times in 100, it does worse where one of two causes is the likelier, and much better where the world has changed:

| World | Before | Since |
|---|---|---|
| Two causes of one thing, the one met first being the rarer | 78 | 72 |
| Two causes, 30 and 15 times in 100, over 50 days | 63 | 59 |
| Two signs that disagree | 33 | 42 |
| The commoner cause changes after 60 days, asked 20 days later | 26 | 43 |
| The commoner cause changes every 40 days | 32 | 53 |

Where the world has some order and one guess is enough, it does as well as before, within a point. Of a tossed coin it now says something nearly every time, and is wrong half of them.

**Since 2027-01-02** whether a thing comes is asked as the cycle opens, and what is awaited has not failed (protocol §6.4). Until then the question was put of a thing that came as it came, and of one that did not at the cycle's end, and a model could tell the two apart by that alone. Measured on the same lives before and since, 24 days each, 10 lives of each world, by a clock that strikes each hour:

| World | Geera-2 before | Geera-2 since | Standing model before | Standing model since |
|---|---|---|---|---|
| A train after seven, each day: foreseen, of 180 | 180 | 0 | 0 | 0 |
| The same, in the very cycle in which it strikes seven: foreseen, of 180 | 140 | 0 | 0 | 0 |
| A lamp a cycle after its bell: foreseen, of 867 | 807 | 867 | 847 | 867 |
| The same: expected, and did not come | 1318 | 0 | 1376 | 0 |

The 180 were owed to where the question was put: a train that kept no hour, anywhere from six to eight, was foreseen 180 times of 180 as well, and since then 2. In the other worlds tried, 26 to watch and 9 of two causes, Geera-2 does as well as before within a point, or better: where one of two causes changes every 40 days it was right 82 times in 100, and 54 before (100 lives).

Where one guess is enough it does little better than the standing model: over 18 worlds with some order, 200 returns each and the average of 40 runs, 3189 right and 276 wrong in all, against 3164 and 295. In all of these Geera-1 does as well, within a few returns. Where the agent acts, Geera-2 does better: in a world of four buttons that each light a lamp in a colour of its own, asked what comes of its acts after 160 cycles in which it chose them by a rule on trial, it was right 100 times in 100, and Geera-1 84 (16 runs).

### What it does not do

- It proposes no action. An agent that reasons by it expects and learns, and commands nothing of its own.
- It cannot count the days that have passed: what it is asked does not say which cycle it is. Where a step on the way already says something of what is asked, it stops there, though more days may have gone by.
- It reasons back by one step only, and only to causes the agent has learned, so it can be surer of a cause than it should be.
- Where two guesses say different things and neither is an exception to the other, it weighs them by how often each held in all, though one of them may have been wrong each time the other spoke.
- It takes the guesses as independent of one another when it adds up their evidence, which is not quite true.
- Where a guess says something by itself, it does not weigh that against what would follow through several steps.
- It can draw no more than was learned. In a world of weak signs the mind takes few guesses, and there is little to reason from.
