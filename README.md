---
license: other
license_name: polyform-noncommercial-1.0.0
license_link: LICENSE
language:
  - en
pretty_name: DIL — Data Integration Loop
tags:
  - agents
  - protocol
  - specification
  - self-enrichment
---

# DIL — Data Integration Loop

DIL is a standard for building an agent that learns from being contradicted, and that keeps a history of its own life which it can read but may not rewrite. This repository holds the standard, and working code that follows it.

## The idea

An agent that learns only from itself goes wrong without noticing. Everything it produces passes through its own way of seeing. If that is bent, so is everything it adds, and it has nothing straight to compare with.

What can correct it is something outside that does not bend to it. So under DIL the agent forms an expectation first, then meets what actually comes. Where the two differ, the difference is kept. It is called a *scar*, and scars are what the agent learns from.

This works only if the agent cannot tidy up its own past:

> **An agent can be wrong about its past. It must not be able to rewrite the past to prove itself right.**

Its memory therefore has two parts:

- **What it knows** (`[data]`): what it has learned and what it expects. It may change its mind about any of this.
- **What happened** (`[event]`): what came in, what it did, where it was wrong, and what each belief was built from. New records are only added. Each is chained to the one before it, so a change to an old record shows when the chain is checked against a copy of its last link kept elsewhere.

## How it runs

1. Something comes in: a reading from a sensor, a message, the result of something the agent did.
2. The agent tells what it caused itself from what came from outside, and compares it with what it expected.
3. Where they differ, a scar is recorded.
4. It revises what it has learned, forms its next expectation, and responds. What comes back is the next thing in.

In the example in the [guide](GUIDE.md#quick-start), the weather is "sun", "sun" again, then "rain". The agent had come to expect sun, and the history shows it: *expected sun, got rain*, with the time and where it came from.

The agent is given no reward for being right, and nothing is taken as settled. Whatever the agent has learned, or was told beforehand, it weighs again each time it uses it.

DIL is not an AI model, and not a program that controls one. It is the set of rules the whole agent runs by: its thinking, its memory, and the machine it lives on, which DIL calls the *host*. There is no "self" in the code either. DIL holds that a self is what appears while the loop keeps running, and that only someone outside can say whether it is still the same one.

## What works today

- **Built:** the loop, both parts of the memory, encryption, backup and recovery, learning from what repeats, and a checker that reads a history and says how far the agent kept to the standard. 821 tests pass.
- **Not built yet:** the agent learns what follows from its actions but does not yet choose its actions by that, and it cannot yet put its thoughts into words.
- **Not included:** a ready-made agent. You bring the host, with its senses and its hands, and whatever turns words or images into a form the agent can work on.

[STATUS.md](STATUS.md) has the full list, with the limits known.

## Try it

You need Node 24 or later and pnpm.

```bash
git clone https://github.com/PloneMraz/dil-core.git
cd dil-core
pnpm install
pnpm test
```

Then follow the [quick start](GUIDE.md#quick-start): one file that runs an agent for three cycles and prints its history.

## Before you give it a model

Out of the box the agent reasons by one short rule. You can give it a model to think with, under two conditions:

- **It runs on the agent's own host.** Whoever runs a rented model can read what the agent thinks, change it unseen, or end it.
- **Its training data has been examined and verified.** The agent reads all of its memories through its model, and no experience can undo what was planted there.

**The author of dil-core, Huỳnh Mai Phúc (Plone Mraz), opposes the use of a rented model, and of any model whose training data has not been examined and verified.** If you use one knowingly, the consequences fall to you, and your agent bears them. dil-core does not protect it from them. The [guide](GUIDE.md#before-you-choose-a-model) gives the reasons, and presents Geera, the model the author is developing for this.

## Where to read more

| | |
|---|---|
| [GUIDE.md](GUIDE.md) | How to use it: quick start, models, the store, the command-line tools |
| [STATUS.md](STATUS.md) | What is built, what is not, the limits known |
| [DIL-en-v11.md](DIL-en-v11.md) | The specification: the reasoning behind DIL, in full |
| [DIL-protocol-v0.4.1.md](DIL-protocol-v0.4.1.md) | The protocol: the rules themselves. Where anything here differs from it, the protocol wins |
| [CONTEXT.md](CONTEXT.md) | For whoever works on this code: how the rules are turned into it, and the mistakes to avoid |
| [CHANGELOG.md](CHANGELOG.md) | What changed, and when |

## Author

Huỳnh Mai Phúc (Plone Mraz), ORCID [0009-0009-0571-7151](https://orcid.org/0009-0009-0571-7151)

Code written with an AI agent run by Claude Code (Anthropic)

## Citation

Machine-readable metadata is in [`CITATION.cff`](CITATION.cff). To cite this software:

```bibtex
@software{huynh_dilcore_2026,
  author  = {Huỳnh, Mai Phúc},
  title   = {dil-core: a reference implementation of the DIL (Data Integration Loop) protocol},
  year    = {2026},
  version = {0.3.0},
  license = {PolyForm-Noncommercial-1.0.0},
  doi     = {10.57967/hf/12218},
  url     = {https://github.com/PloneMraz/dil-core},
  note    = {ORCID: 0009-0009-0571-7151. DOI: Hugging Face snapshot at commit c7969be, the v0.3.0 release (protocol v0.4.0)}
}
```

To cite the **protocol** rather than this implementation, name the specification file and its version: `DIL-protocol-v0.4.1.md` (v0.4.1). Where the two differ, the protocol is normative — see *Where to read more*, above.

## License

[PolyForm Noncommercial 1.0.0](LICENSE) © Huỳnh Mai Phúc (Plone Mraz). Noncommercial use is free; commercial use needs a separate licence from the author.

The exception is the specification ([`DIL-en-v11.md`](DIL-en-v11.md), with its figures) and the protocol ([`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md)), which are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): anyone may share and adapt them, for any purpose, with credit.

Versions published before this change, up to commit `f0cefab`, were released under MIT-0, and those copies keep those terms. That includes the earlier DOI snapshot, `10.57967/hf/11446` at `38af037` (version 0.2.0). The DOI cited above, `10.57967/hf/12218` at `c7969be` (the v0.3.0 release), and the pre-release snapshot `10.57967/hf/11681` at `a906a5a` are under the present terms.
