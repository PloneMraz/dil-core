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

`dil-core` is a reference implementation of the **DIL protocol** ([`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md)): the standard protocol of an agent built on a self-enriching data-integration loop, operating in a purely informational environment, with an audit-ready `[event]` trail (durable when backed by the JSONL file sink).

The protocol is the standard of the whole agent: its host, its mind, and the law the data runs by between them. **The host is a part of it**, not a system `dil-core` is fitted onto. `dil-core` does not build a host: its storage, its channels, its senses and hands are a deployment's to build. The law by which data moves through a host is here, whole: what is taken in and how it is tagged, what leaves and by which channel, what is recorded, what the substrate does of itself. That a deployment builds the host does not put the host outside `dil-core`.

DIL is **not** a model, a controller, or a library the host calls. Keep this line in front of you:

```
host + self = agent.      the self forms while the loop runs.      the mind commands, the host carries: the AGENT acts.
```

If a design ever has the loop's mechanism authoring output to the world, commanding the model, or holding the steering wheel, it has left DIL. The protocol is the **law of how the agent runs, never an actor within it**: it fixes the mechanism — the invariants, the flow of data — in every part of the agent, the host included, and it authors no action. Run that law continuously and a self appears; the mind commands, the host carries, and the agent is what acts.

> Read this alongside:
> - [`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md) — the **law** (normative; where this and the protocol differ, the protocol wins).
> - [`CONTEXT.md`](CONTEXT.md) — how to turn that law into running code.
> - [`AGENTS.md`](AGENTS.md) — coding rules for agents working in this repo.

---

## Status

All seven build stages are implemented, and the codebase implements **protocol v0.4.1**, the current one, except the bounds of language in its §6.6 (*Deferred*, below, says what is built, what is not, and what is left to a deployment): **789 tests, 0 failures.** The store's claim is `0.4.1` and its tag schema 7. A store written under `0.4.0` is continued: its claim is advanced, its log says from which record on v0.4.1 holds, and an earlier version of this codebase no longer runs it. A store written under `0.3.5` is not run (a clean non-start), and can still be read and audited.

A short quick-start run scores **4 pass / 3 partial / 0 fail** against the seven §13 conformance criteria; a longer run with diverse resistance sources scores **6 pass / 1 partial / 0 fail**, read by an independent auditor from the durable `[event]` log on disk. Every partial is honest and derived, not attested:

- **§13.4 Self** — always `partial` by design: self-continuity is attributable only by a third party (§7); the checker verifies accrual but never claims continuity.
- **§13.5 Resistance** — `partial` only while the run's traces show a single resistance source (limited diversity). A thing met for the first time is a mismatch and scars, once (protocol §5), and is not counted as a source here nor in §13.7: that it came does not show that it can contradict. The reflection mechanism (tag E) is wired: a third party, from its own lens, points at a cycle the agent's `[event]` trace recorded with its view of where the agent drifted, and returns it through a declared T3 channel, classified ENV_PUSHED — the reader's view, not the agent's recorded collision retold; who the reader is stays deployment-open.
- **§13.7 Failure signals** — diversity is *derived from the recorded resistance-source distribution*, never a caller flag; a short run has too few recorded collisions to establish diversity over the window, so it renders `partial` rather than a false `pass`. A longer run whose `[event]` log actually shows diverse sources renders `pass`; a single-source collapse renders `fail`.

---

## Before you choose a model

Until you set up a model, an agent reasons by the *standing model* ([`src/mind/models/standing.ts`](src/mind/models/standing.ts)): a rule of a few lines, carried with the code, that goes by the guess that lately held most often and takes one step. It is enough to expect by what was learned and be contradicted, and no more. The model meant for agents that run on dil-core is [Geera](src/mind/models/README.md), which the author develops to run his own by, so that dil-core runs without a rented model or one that brings outside data with it. Geera-2, trial version 2, is carried here: rules in one file that can be read, with no weights and no training data, which reason through several steps and back to a cause. For you it is there to read and to try, and it is not used unless you set it up. Whoever deploys an agent chooses the one it is to think with, Geera or another, and two rules hold for it (protocol [§9, §11](DIL-protocol-v0.4.1.md)).

- **It runs inside the host.** A rented model, reached by a key, is not allowed: the loop does not start on a host that declares a way out to one. Whoever keeps a rented model can read what the agent thinks, change what it thinks without the agent or the log being able to tell, and end it.
- **Its training data has been examined and verified.** Everything the agent remembers is read through its model. If the model was taught that a mother is an enemy, by accident or on purpose, true memories of her kindness will be read as a trap, and no experience corrects it, because no experience reaches the weights. There is no sure way to find what was planted in a model, or to take it out, and running it on your own machine does not help. The code cannot check this rule. It is yours to keep.

**The author of dil-core, Huỳnh Mai Phúc (Plone Mraz), opposes the use of a rented model, and of any model whose training data has not been examined and verified.** If you use one knowingly, you must understand the consequences, which have been stated here in advance. They fall to you, who chose the model, and your agent bears them. dil-core does not protect it from them.

The model is given as files, and the log holds it to them:

```ts
import { createMind, createT5, loadModel } from "dil-core";

// model.mjs is one module, whose default export makes the model from its other files:
//   export default (files) => ({ name: "…", concludes: (question) => ({ value: …, from: [ids of the guesses and priors it rests on] }) })
const model = await loadModel({ code: "./model/model.mjs", files: { weights: "./model/weights.bin" } });
const t5 = createT5({ predict: createMind(model).rule }); // in the layers of the daemon, below
```

- The log's first record names the model by the digest of these files. From then on the loop does not start with any other, whoever asks. Where the files lie does not matter, and putting back a damaged file from a copy is not a change.
- An agent may start with none set up, on the standing model, and be given its first one later. That can be done once.
- Every model answers `concludes`: what will come of this entity, or null where nothing it was shown bears on it. Null where a guess says so by itself is a fault, and the log records it.
- **It is handed everything that was learned, and it does the weighing.** With each guess stands how it held the latest times it would have spoken, counted anew for this question, and those that mostly failed are among them. A model that takes whatever speaks for true will reason badly.
- The code must be one file: bundle it first if it is several. **Declare every file the model needs.** The digest covers only these, and nothing stops a model's code from opening another file by itself.
- **The model itself may be in any language**, inside the host. The module is then a short one that runs it and hands on its answer, and the program is declared among the files. What is sent to it and what it returns go into the log only if the module tells them (`exchanged`), each with a URL at `localhost` as its address: tell them all. Two limits stand today. The module has to answer before it returns, and nothing here helps it to ask a program that stays running; and the digest does not cover the language's own runtime or libraries, so a change of those is seen by no one.
- The backup keeps the files. `dil-keeper open-backup` writes them out, under `models/<digest>/`, for a recovery into another host.
- Replacing a model that is in place takes the agent and its guardian both (*Replacing the model*, below), and days of running. Choose the first one with care.

### Replacing the model

Once a model stands in the log, neither the guardian nor the agent replaces it alone (protocol §9). Every step is a record of the log, and `dil conformance` reads them.

| Step | The agent | The guardian |
|---|---|---|
| 1. Report it broken, on evidence: records of the log by place, or something anyone can run again | the emission `{kind: "report-model", records, runs, says, builtFrom}` | `dil-keeper model-report` |
| 2. Agree, or not. Whoever reported has agreed | `{kind: "answer-model", to, model, agree, builtFrom}` | `dil-keeper model-answer` |
| 3. Propose another, by its digest, with what is known of its training data | `{kind: "propose-model", report, name, model, training, builtFrom}` | `dil-keeper model-propose` |
| 4. Try it beside the one in place for a day of the loop running | the host calls `daemon.tryModel(createMind(await loadModel(…)).rule)` | |
| 5. Both agree to it, by its digest | `answer-model` | `dil-keeper model-answer` |
| 6. A day of the loop running later, start the daemon with the new model | told in its first cycle | told by `onHolderNotice` |

- What the guardian signs goes to `daemon.stepOnModel(act, shown)`. What it has to answer comes to it by `onHolderNotice`, as a notice of `kind: "model"`.
- `builtFrom` says what the agent built its step from: units the mind handed the model, or ids. A step without it is refused.
- Until the start in step 6, either may answer `agree: false`, and what was agreed falls. Until then the old model still starts.
- A trial lasts for one run of the daemon. After a restart, call `tryModel` again; the time it ran before still counts.
- Know what you load to be tried: its answers go only into the log, but its code runs in the daemon's process.

## Bridges

What a sense brings in is changed into the form thought works on by a *bridge* (protocol §6.6). **dil-core carries none.** It is the mechanism an agent's data runs by, and no agent: which language yours hears, and whether it sees, is yours to say. What is here is the form every bridge gives, how the mind learns from it, and the place where a bridge stands. With none, everything reaches the mind as the host brought it, which is enough for an instrument that measures one declared thing.

**The form is a scene:** the pieces of what was brought, and where each stood in it.

```json
{ "pieces": [{ "is": "mẹ", "at": 1 }, { "is": "gọi", "at": 2 }, { "is": "anh", "at": 3 }] }
```

The mind can tell that a piece is there or is not, that one stands right before another, that one stands anywhere before another, and that what came is the piece that stood right after some other. From these it learns what goes with what.

```ts
import { atT3, createMind, createT3, createT5, loadBridge } from "dil-core";

// words.mjs is one module, whose default export makes the bridge:
//   export default () => (raw) => ({ pieces: [{ is: "…", at: 1 }, …] })
const bridges = { ui: await loadBridge({ code: "./bridges/words.mjs" }) }; // by the channel each stands at
const t3 = createT3(atT3(bridges));
const t5 = createT5({ predict: createMind(model, bridges).rule }); // the same ones, or the loop does not start
```

**What a bridge must do:**

- **Change the form, and understand nothing.** Every piece has to be found in what was brought. It does not say what a word means, nor which pieces go together, and is given no list of names or kinds to sort them by.
- **Fill nothing in.** Of what it cannot read it gives `{ pieces: [], unread: true }`. One that fails, or gives another form, is taken to have read nothing.
- **Give the same for the same, each time.** The store keeps what was brought, and the bridge is asked again at a start.

**What is proposed:**

- *A figure* needs no bridge. It is one piece already, and can be more or less than another only as a number.
- *Words, in a language written with spaces:* part them at the spaces, let each mark of punctuation be a piece of its own, number them in order, and bring what looks the same to one encoding (Unicode NFC). Keep capitals, and join no two words into one: whether they belong together is for the mind to find.
- *Words, in a language written without spaces* need another rule. One character to a piece is the simplest that understands nothing.
- *An image or a sound* has no proposal yet. No two views of a thing are ever the same, and the mind can as yet tell only the same from the not the same.

**The model has to know the form.** A guess that speaks of a scene says so by `has` or `lacks` in a condition, or by `after` in what is expected (`GUESS_FORM`). The standing model reads them. Geera-2 was made before them and does not: with a bridge it is silent or wrong where it should go by them. Do not set it up in an agent that has a bridge.

**Choose it before the first start, and do not change it.** What the agent learned, it learned of the pieces this bridge made; another would make others of the same words, and what was learned would fit them no more. So what is said of a model holds for a bridge (protocol §9): the log names each by the digest of its files (`dil inspect` shows it), from then on the loop does not start with another in its place, nor with none, and the backup keeps the files. A channel that has had none may be given one later, once. Replacing a bridge that is broken, by the steps a model is replaced by, is not built.

## Knowledge given beforehand

What the host's store held before the loop ran enters as `prior`: knowledge at hand, not met and not yet tried (protocol §6.6, §9). The mind reasons from it where it is in the form its own guesses have, *when these conditions hold, this is what comes*:

```ts
// in the host's declaration
store: {
  // …
  preexisting: { scan: () => [{
    id: "a switch lights the lamp",
    payload: {
      when: [{ of: "switch", back: 1, is: "same", to: { value: "up" } }],
      then: { of: "lamp", value: "lit" },
    },
    open: { domain: "home", source: "guardian", form: "when-then", about: "lamp" },
  }] },
}
```

- **It is found by its tags.** `form: "when-then"` says that thought can work on it, and `about` of what it speaks. In any other form it lies in the store and is not reasoned from: a page of text, for one.
- **It is used the first time it bears on something,** and weighs as a thing not yet tried, one to one. What the agent has met speaks for it or against it from then on.
- **Nothing it says of itself is heard.** Only `when` and `then` are read. A count written beside them, or a tag, is no verdict.
- **It teaches nothing.** Two agents that lived the same learned the same, whatever either was told. What a prior gives is a right expectation sooner; a wrong one fails, bears the scar, and is outweighed.
- **It cannot pass for what the agent learned.** The gate refuses what comes from outside with the mind's own tags (`domain: "mind"`, `source: "mind"`).

## Architecture — four concentric rings

Built inside-out, the causal order fixed in the protocol (Invariants → Loop → Self):

```
        ┌─────────────────────────────────────────┐
        │  THE HOST  (built by a deployment)        │   src/runtime, src/host
        │   ┌───────────────────────────────────┐   │
        │   │  THE LOOP  (T1–T8, six links)      │   │   src/loop
        │   │   ┌───────────────────────────┐    │   │
        │   │   │  EXPERIENCE STORE          │    │   │   src/store
        │   │   │   ┌───────────────────┐    │    │   │
        │   │   │   │  INVARIANTS       │    │    │   │   src/invariants
        │   │   │   └───────────────────┘    │    │   │
        │   │   └───────────────────────────┘    │   │
        │   └───────────────────────────────────┘   │
        └─────────────────────────────────────────┘

   The SELF is not a ring. It is what occurs when the
   inner rings run continuously (there is no `Self` class).
```

**The mind** (`src/mind`) is not a ring either: it is the thinking, seated at T5's rule — it reads the agent's memory and its record (`Situation.memory`, `Situation.history`), expects without being shown the answer (INV-8), looks, thinks on what failed and on what it did not foresee, what has waited longest first, writes what it learned with what it was built from, and commands as T5's test (§6.4), saying where it can what the action will bring back (`Proposal.expects`); what did not come reaches it too, the cycle after it was found (`Model.proposeOnSilence`); its commands are handed to the host beside the cycle's response (`HostSource.deliver(response, commands)`); the field reaches it as it reaches every layer. The **model** is the mind's replaceable engine, not the host's: the host is the container and the senses, and DIL is the mechanism the data runs by between the host and the mind ([CONTEXT.md §5a](CONTEXT.md)). **Which model an agent thinks with is not decided here** (Plone, 2026-12-22): dil-core favours no kind. It says what a model is asked and what it may answer (the type `Model`), and whoever deploys an agent chooses one. Until then `createMind()` reasons with `standingModel`, a short rule carried with the code (Plone, 2026-12-23). **The mind learns and reasons, and its model is what it reasons by** (§6.6). It learns the same with any model ([`src/mind/learning.ts`](src/mind/learning.ts)): it finds what repeats, keeps its guesses in the store, and tells each by what returned. It uses nothing unweighed: whatever it learned, and whatever it was given beforehand ([`src/mind/priors.ts`](src/mind/priors.ts)), is weighed anew at each use by what is remembered, and no stored count or tag is taken for a verdict. It reasons by its model and by nothing else ([`src/mind/reasoning.ts`](src/mind/reasoning.ts)), from all of this to what will come. A conclusion names the guesses and priors it rests on and is never recorded as learned; where none is reached though a guess had said what would come, the log says so. Whatever fills the place runs inside the host: the gate refuses a way out to a model, and what is sent a model and returned is recorded exactly (`Model.exchanged`), and the checker reads it from the log.

## Build stages

| # | Stage | Where | Fixed check |
|---|-------|-------|-------------|
| 1 | **Precondition gate** | [`src/precondition`](src/precondition) | a non-qualifying host declaration → clean non-start |
| 2 | **Invariants** | [`src/invariants`](src/invariants) | a step violating any INV is blocked (the loop halts) |
| 3 | **Experience store** | [`src/store`](src/store) | data in/out correctly tagged; no `[event]` record can be altered or removed |
| 4 | **The loop T1–T8** | [`src/loop`](src/loop) | a datum traverses T1→T8 leaving a floor-tag at each layer; cycle-0 single-threaded, cycle-1+ multi-stream (consumption via the meaning-channel) |
| 5 | **Continuous run** | [`src/runtime`](src/runtime) | the loop runs as a long-lived daemon with state accruing across cycles |
| 6 | **Conformance checker** | [`src/conformance`](src/conformance) | a real per-criterion pass/fail table (§13) on the running system |
| 7 | **The closed store and its keepers** (v0.4.0) | [`src/store`](src/store), [`src/runtime`](src/runtime), `dil-keeper` | without the key the store's files show nothing; a read with a missing, expired or mismatched right is refused; a recovery order without grounds or signatures is refused |

The eight layers (protocol §6.3): **T1** Activity-Environment Confirmation · **T2** Agency Differentiation (where the self crystallizes) · **T3** Channel Ingestion · **T4** Context Binding · **T5** Temporal Expectation (where resistance becomes information) · **T6** Other-Concept Synthesis · **T7** Absence Registration · **T8** Multi-Entity Abstraction (closes the loop).

---

## Install & test

```bash
pnpm install          # install dependencies
pnpm typecheck        # tsc --noEmit (must be 0 errors)
pnpm build            # compile to dist/
pnpm test             # tsc && node --test "dist/**/*.test.js"
```

The core is in TypeScript, strict mode, so that one command checks all of it; a model or a bridge may be in any language (*Before you choose a model*, above). No runtime dependencies (Node's built-in `node:test`; `@types/node` for types).

---

## Quick start

Wire a daemon over a declared host, run it continuously, then read its conformance:

```ts
import {
  createDaemon, scriptedSource, createGlobMod,
  createT1, createT2, createT3, createT4, createT5, createT6, createT7, createT8,
  fileKey, dirBackupPlace, newIdentity, signAsk, declareGuardian, evidenceDigest,
  checkConformance, renderConformance, inspectEventLog,
} from "dil-core";

// The host's key to its store, kept outside the store, where only the host reads
// it. The loop alone uses it: nothing outside the loop reads the store with it.
const key = fileKey("./host-keys/store.key");

// The guardian: whoever provides the resources the agent runs on. It takes the
// position up on its own machine (`dil-keeper keys`, then `dil-keeper accept`):
// what it provides, who it is — anchored by the digest of its evidence, a
// document or a face, which never enters the store — signed with its identity.
// The host takes in what it signed: the guardian's word, not the host's own. Made here so that the example runs on its own.
const keeper = newIdentity();
const evidence = "the keeper's identity document"; // what the deployment checks it against
const guardian = declareGuardian(
  { name: "the keeper", grounds: ["the machine the agent runs on"], identity: { method: "identity document", digest: evidenceDigest(evidence) } },
  keeper,
);

// The host declares its structural faculties (the precondition gate reads this)
// and WHERE its durable substrate is — the store is opened on it at startup.
const host = {
  boundary: { present: true },
  channels: [{ id: "ch", canReturn: true }],
  // a directory / partition; the host's key to it (the store is encrypted where it
  // rests); and where its backup is kept — outside the store, on another volume
  store: { persistsAcrossCycles: true, root: "./host-store", key, backup: dirBackupPlace("./host-backup") },
  trace: { externallyReadable: true },
  emitter: { canEmitFirstAction: true },
  outward: [{ id: "out", kind: "region", to: "the region" }], // every way content can leave the host
  // what the agent can act by, and what can be done with it: never what that brings;
  // what was done by it, the source reports with the next cycle's input: acts: [{ by, do }],
  // and of a command by which nothing was done: { by, do: null }
  effectors: [{ id: "button", does: ["press"] }],
  resilience: { wipesStateOnMismatch: false },
  guardian, // its grounds, its anchored identity, its acceptance — checked at the gate
};

const sig = (entity: string, value: unknown) =>
  ({ source_id: "ch", raw_payload: { entity, value }, t: Date.now() });

// No data/events passed: with a substrate, daemon.start() opens the store on it —
// claims store.root, imposes the layout + DIL-CLAIM, binds SQLite [data] and the
// durable [event] log, and admits any pre-existing host memory as `prior`.
const daemon = createDaemon({
  host,
  source: scriptedSource([
    { signals: [sig("weather", "sun")], changes: [] },
    { signals: [sig("weather", "sun")], changes: [] }, // stable → forward-building fires
    { signals: [sig("weather", "rain")], changes: [] }, // a collision → a scar
  ]),
  layers: {
    t1: createT1(), t2: createT2(), t3: createT3(), t4: createT4(),
    t5: createT5(), t6: createT6(), t7: createT7(), t8: createT8(),
  },
  glob: createGlobMod({ appraisalGain: 1 }, 0),
  initialEmission: { action: "boot" },
});

const gate = daemon.start();  // precondition-gated, then the host's store is opened; qualify | non-start
daemon.run();                 // run cycles until the source is idle

// The durable [event] log, read through the agent — the store is closed, and an
// outside reader reads it only by being opened to it (v0.4.0 §9): here the
// guardian, under its own signature and showing who it is, for a term. The read
// key decrypts nothing; it proves to the agent who is reading. The opening is
// itself recorded, with how the guardian's identity was checked.
const now = Date.now();
const readKey = daemon.askOpening(
  signAsk({ reader: "the keeper", way: "guardianship", may: "read", until: now + 30 * 60_000, t: now }, keeper.privateKey),
  { evidence }, // a deployment checks a face or a document instead (verifyIdentity)
);
const { events } = daemon.reading(readKey);
console.log(inspectEventLog(events));
console.log(renderConformance(checkConformance(events, { gate })));

daemon.close();               // the loop stops; the on-disk log stays, closed
// From here no one reads the store's files but the guardian, with the copy of the
// store's key kept for it where it declared a key to the backup (`dil-keeper read`).
```

`inspectEventLog` renders the datum-activity journal — lean lines for each move, scars by their *derived* name (tags are structured properties, not baked into names):

```
[event-log] — 99 record(s)
  #0  [manifest] protocol=0.4.1 schema=7 · DECIDE@IMPL: tagA_representation, tagA_shapes, tagB_thresholds, … 10:00:00  ← the run's constitution, once, at genesis
  #1  [entry] signal-0-0 [20261222]_[10:00:00]_[c0]_[running]_[T1]_[domain:region]_[format:object]_[source:ch] payload={"entity":"weather","value":"sun"} (c0) 10:00:00  ← what entered, as it entered
  #3  [layer-exit] cycle-0 @T1 (c0) 10:00:00
  …
  #27  [crystallization] cycle-0 self|env (c0) 10:00:00           ← §7, once, at cycle-0's T2
  #28  [expectation] weather conf=0.00 rec=0 err=1 (c0) 10:00:00  ← INV-5 ramp + per-probe prediction error; never met before, so that it came is the mismatch (§5)
  …
  #31  [20261222]_[10:00:00]_[c0]_[scar]_[T8]_[domain:region]_[format:object]_[source:ch]_[value-mismatch]  {"expected":"silence",…}→{…}  ← once, for the first of it
  …
  #34  [20261222]_[10:00:00]_[c0]_[running]_[T8]_[domain:cycle]_[flow:single-threaded]_[phase:loop]_[source:driver]_[cycle-seal]  cycle=0 flow=single-threaded observed=weather,backup:no-key scars=1
  …
  #91  [provenance] signal-2-0 running→scar (c2) 10:00:00
  #92  [20261222]_[10:00:00]_[c2]_[scar]_[T8]_[domain:region]_[format:object]_[source:ch]_[value-mismatch]  {…}→{…}  ← rain where sun was expected
  …
  #97  [20261222]_[10:00:00]_[c2]_[scar]_[T8]_[domain:cycle]_[flow:multi-stream]_[phase:loop]_[source:driver]_[cycle-seal]  cycle=2 flow=multi-stream observed=weather scars=2
  #98  [opening] to the keeper, to read, by guardianship, from 10:00:00 until 10:30:00 10:00:00  ← the reading itself, recorded
```

### For those who hold a key: `dil-keeper`

The guardian and the delegates an agent names act from their own machines, never from the agent's host: the private halves of their keys must not lie where whatever has entered the host could take them. `dil-keeper` is the reference tool for that side of the protocol (§9):

```bash
dil-keeper keys ~/.dil/keys.json      # make your keys; print the public halves for the host or the agent
dil-keeper accept ~/.dil/keys.json --name "the keeper" --grounds "the machine the agent runs on" --identity-method "identity document" --identity-evidence ./my-id.jpg   # take the position up: the signed declaration for the host; only the digest of the evidence leaves
dil-keeper read verify <store-root> ~/.dil/keys.json      # as guardian, the loop not running: read the store with your copy of its key
dil-keeper ask ~/.dil/keys.json --reader "the keeper" --way guardianship --minutes 30   # a signed ask, for askOpening
dil-keeper confirm ~/.dil/keys.json --naming ./naming.json --identity-method "identity document" --identity-evidence ./my-id.jpg   # as one the agent named: confirm the naming the host carried to you, for answerDelegation
dil-keeper object ~/.dil/keys.json --name "the keeper" --delegate "the physician" --naming 41 --word "…"   # as guardian: object to a delegation, for objectToDelegation; it changes no right
dil-keeper model-digest ./new/model.mjs --file weights=./new/weights.bin   # the digest of a model, from its files, without running it
dil-keeper model-report ~/.dil/keys.json --name "the keeper" --agent <hash> --model <digest> --record 812 --says "…"   # as guardian: report the agent's model broken, on evidence, for stepOnModel
dil-keeper model-answer ~/.dil/keys.json --name "the keeper" --notice ./notice.json --agree   # as guardian: answer a report or a proposal the host carried to you; --disagree later takes it back
dil-keeper model-propose ~/.dil/keys.json --name "the keeper" --agent <hash> --report 815 --model-name "…" --model <digest> --training "…"   # as guardian: propose a replacement
dil-keeper open-backup <backup-dir> --holder "the keeper=$HOME/.dil/keys.json" --out ./opened   # the log, the restore points, and the files of the model
dil-keeper order ./order.json --agent <hash> --point <hash> --into place --reason "…" --rests 3,7 --holder "the keeper=$HOME/.dil/keys.json"
dil-keeper sign ./order.json --holder "the physician=$HOME/.dil/keys.json"   # where several must sign together
```

What it writes is what the daemon takes: `loadRecovery(orderFile, openedDir)` gives a daemon its `recovery`; an answer to a naming goes to `answerDelegation`, an objection to `objectToDelegation`, a step in replacing the model to `stepOnModel`, each with what its holder shows of who it is. A delegation holds no right until the one named confirms it, authenticated (protocol §9 *Delegation*). The store keeps one copy of its key outside the host, sealed to the guardian's key to the backup (`guardian.boxPublicKey`) in `DIL-KEY.json` — the guardian opens the store with a key of its own and never holds the host's; where no one stands as guardian, there is no such copy.

### Audit a store from the command line

The same read-only audit, without writing code — for whoever holds the store's key (its guardian, with the copy it keeps), or for a store that rests in the clear, as those written before v0.4.0 do. `npm install -g` (or `npx dil`) exposes a `dil` command; every subcommand is a thin wrapper over the exported functions above and only ever **reads** the store:

```bash
dil verify <store-dir>       # verify the [event] hash chain — ok | BROKEN (exit 2)
dil inspect <store-dir>      # print the datum-activity journal (inspectEventLog)
dil conformance <store-dir>  # score the §13 criteria from traces alone

dil verify <store-dir> --guardian-keys <file>   # a store encrypted where it rests: its guardian's own keys, the loop not running
dil verify <store-dir> --guardian-keys <file> --loop-stopped   # the store marked running on another machine: the guardian's word that it is not
```

A store written under v0.4.0 is closed: without `--guardian-keys` the tool reports that it is, and reads nothing. There is no reading of its files under the host's key: that key does not leave the host. While the loop runs, the daemon marks the store (`store/RUNNING.json`: process, machine, since when), and no key reads the store's files: every reading goes through the agent. The tool refuses when the mark is this machine's and its process is alive. A mark whose process is gone was left by a loss of power or a crash, and is passed over. A mark from another machine cannot be checked from here, and the tool refuses unless the guardian gives its word (`--loop-stopped`). This guards against a mistake, not against a guardian set on going around it (§11).

`<store-dir>` is the store root (the directory holding `store/event-log/`). Exit code is `0` on success, `2` when the chain fails to verify, `1` on a usage or bad-path error. Read-only: it opens no writable sink and touches nothing. Since no precondition gate is available from a store on disk, `dil conformance` reports **§13.2 Host** as `unverifiable` rather than assuming it — honest about what the trace alone can establish.

---

## The `[data]` / `[event]` store

**An agent can be wrong about its past. It must not be able to rewrite the past to prove itself right.**

Every agent accumulates bias: interpretations harden into beliefs, failures are explained away, contradictions forgotten. The whole store is the agent's memory, and DIL draws one boundary inside it. What it has learned — its hypotheses, its experiences, what it expects — is `[data]`, its knowledge, and it may revise it. What happened to it — each observation that arrived, each command, each mismatch, and what every belief was built from — is `[event]`, its history: the loop only appends to it, and everyone, the agent too, may read it but never alter it.

So the agent may change its mind about the past, but not the record of how it came to that mind: the moment it can rewrite that record, it can manufacture a past in which it was never wrong. The hash chain does not make a rewrite impossible; it makes one visible to anyone who checks the chain against a head published beyond the agent's reach.

Human history is written after the fact, by those who keep it, and read through each reader's lens. This record is not free of bias, but its bias is of another kind: written as things happen, by a rule declared before the run, it keeps every failure as faithfully as every success, marks what the agent said of itself apart from what the world returned, and stays the same from one reader to the next — so where two readers disagree, they can return to the same record and check.

Two store kinds (protocol §9), on the host's **durable substrate** — never RAM:

- **`[data]`** — mutable working memory (the present), a **SQLite** table under `store/memory/` (via `node:sqlite`). Its provenance is a directed **state-graph** (§9): `prior` is a one-way entry, and `running` / `simulated` / `projected` / `scar` circulate with **no terminal state** — a datum is never a conclusion at rest, but data waiting to be used.
- **`[event]`** — an append-only, hash-chained log of **read-only** records on disk (`store/event-log/`). Once written, no record is ever altered or removed. This one artifact is both the agent's history and the audit trace — no separate trace channel. It opens with a one-time **manifest** — the run's *constitution*: the protocol, schema version, and the declared DECIDE@IMPL configuration (thresholds, appraisal anchor, Mode-B source, reflection mechanism, store/forward-building choices), so a third party reading only the log knows the law the run operated under and can re-appraise the trace under the very constants that governed it (§8.5, §9). After it, the log is a **journal of each datum's activities**, written as they occur: **scars** (ResistEvents — the atomic unit of *experience*, the only kind a layer learns from) and **activity** lines (*trace, not experience*) — the per-cycle seal (with each change the host reported and whose it is, as T2 told it) plus a lean line for every layer-exit, every provenance move, and every emission (each naming its `issuing_layer`, §6.4), the one-time self/environment **crystallization** (§7, cycle-0's T2), a per-entity **expectation** reading (confidence + recurrence — the trace-visible accumulation signature of INV-5 — plus `delta`, the per-probe prediction-error magnitude, recorded for every probe including the non-colliding ones that leave no scar, and an explicit `source` — the join key to a scar's `source_id`), and a **resistance-reading** line for an absence (§8, T7) so a source that resists by withholding a return is measurable per-source too. The path a datum travelled is read from these lines, **never** from a tag.

From those readings a third party can recompute — the daemon exposes it as `absorptionSignal()` — the **absorption** measure (§8.3): a source seen many times whose prediction error has gone to 0 has been *memorized* (deceleration only), while one that keeps erring is a *real brake* still delivering a collision new in kind. The signal fires when every sufficiently-probed source is absorbed. It is observability, **not** a §13 criterion (§13.7 mandates resistance-*source* diversity, a different axis) — surfaced honestly, not dressed up as conformance.

Every datum carries four fixed tags, never stripped or reordered — **timestamp** (the host's wall-clock, epoch-ms, taken when the datum is first stamped, separate from the cycle-mark), **cycle-mark**, **provenance**, **floor-tag** — plus **≥3 open tags** (one being `domain`, for audit-by-class). Both provenance and floor-tag name the **present** position only; the floor-tag updates to the layer just exited. An `[event]` scar record **inherits** the datum's tags.

**The host's store & durability.** On a real host the store is **opened on a durable substrate at startup** (`openHostStore`): `daemon.start()`, after the gate qualifies, claims the host's `store.root`, imposes the layout + a `DIL-CLAIM` (refusing a foreign/incompatible claim), and scans the host's pre-existing memory into `prior` through the tagging-gate (no side door). The `[event]` source of truth is then the on-disk append-only **JSONL sink**; RAM holds only a bounded counter + chain head, so it cannot grow without bound, and an auditor reads the durable log, not a process's RAM. (An in-memory store is a **test fixture** only.) Each record is one immutable, fsynced line, tags in fixed order; the sink opens in append mode only — no rewrite, truncate, update, or delete surface exists.

The sink writes a **directory of daily segments** (`event-log-yyyymmdd.jsonl`, overflowing to `-002`, `-003`… past `MAX_SEGMENT_BYTES` = 64 MiB — a declared tunable; records are never split across files). The log itself has **no maximum length**: records are never removed (snapshots never license truncation), and an append failure (disk full) halts the loop rather than dropping a record. A **closed segment is archived** between cycles, a few blocks a cycle: its lines, unchanged and checked one by one against the chain, gathered in blocks of 4,096, compressed (Brotli) and sealed; the archive is read back whole and must hold what the segment held; its `archive` record goes into the log, and only then is the segment removed. Every reader — the agent's view of the record, the audit tool, `rebuildData`, the backup — reads through an archive as through the segment it was, opening only the block it needs. Over 4,000 cycles of `scripts/measure-store.mjs` this keeps the log at 49 MB where it was 168 MB: each 64 MiB segment becomes about 8 MB. Archiving never stops the loop: where it fails — a segment the storage will not let go of, a disk full, a chain that does not hold — it stops for the run, leaves what is there (a segment beside its archive is what is read), and tells the agent why. Archives lie beside the log by default; a host may give them a place of their own (`store: { archivePlace: "/worm/agent-archives" }`) — storage written once and never removed from (WORM), say, which the guardian provides. There an archive is written once, whole, never renamed or removed; an attempt cut short has no index and is passed over, and the next is written under the next name. The log names every such place beside itself, so every reader follows it there. The agent does not provide that place; it may ask for it, by an emission `{kind: "request", what: "archive-place"}` that the host carries to whoever provides for it (`onRequest`). A host whose whole log lies on storage written once declares `store: { archive: false }`, and its log stays as it was written. Each persisted line is **hash-chained** (sha256 over `seq + prev + schemaVersion + record`) and self-describing — it carries the store **schema version** it was written under, so an immutable log stays readable across schema changes: `verifyJsonlSink(dir)` detects any altered, removed, inserted, or reordered line, and the chain continues across segments and restarts. Pre-versioning logs (written before schema versioning began) are outside the versioned chain — refused by version, not accepted silently (a store that old is refused at the substrate claim). Honest limit: detection is relative to a **trusted head** — a party with full write access could rewrite the whole chain consistently, so a deployment anchors the sink's `head()` outside its own write reach (publish it to the user, an external log); that anchoring is deployment-open. **Commit / restore point / recovery (§9).** With a `CommitStore` wired (`createDirCommitStore("./store/commits")`), a commit fires after every `COMMIT_EVERY = 9` scars (the `[event]` log acts as the counter; scar-rhythm by the author's choice) and makes a **restore point**: the state the log does not itself hold — every stateful layer (T1–T8), GLOB-MOD, the cycle driver — under a content-addressed, parent-linked, write-once marker that names the place in the log it was taken at (git-style: names are sha256 of content, `HEAD` is the one movable ref). It holds no copy of `[data]`: with the log up to that place it holds the entire system, and `[data]` is read back from the log (`rebuildData`). So a commit weighs what that state weighs, not what the store does: over 4,000 cycles of `scripts/measure-store.mjs` the commit store grows in step with the cycles (89 MB), where copying `[data]` at each commit made it grow with their square (6.7 GB). Every commit leaves a `commit` record in the log. `daemon.commit()` is the manual out-of-loop trigger. Recovery (`recoverFrom: <marker>`) refuses a restore point that was not taken on this log, re-instates the state, reads `[data]` back as at that place, leaves a `recovery` record, and stamps a **fork marker** (`parent = recoveredFrom`) into the DAG; the `[event]` log is **never rolled back** — it keeps recording straight through, so the abandoned timeline stays auditable. Markers are never pruned; payload retention (`SNAPSHOTS_RETAINED = all`, floor `MIN_SNAPSHOTS_RETAINED = 9` for pruning deployments) is declared in decisions.

---

## Declared DECIDE@IMPL choices

The protocol leaves constants open on purpose; a conforming implementation must **fill each for its environment and declare the choice** — never invent one silently. This implementation's choices are declared in code:

- Precondition ([`src/precondition/decisions.ts`](src/precondition/decisions.ts)) — the gate is declaration-based by design (the host states itself, and the law runs through what it states), but where a condition is mechanically probeable *before* the loop runs the gate probes it and grades the verdict `probed` vs `declared`: E3/P(b) via a store marker round-trip, E4 via a trace marker read-back — evidence beats claim (a failing probe fails a true declaration). E1, E2, P(a), P(c) stay declaration-based with the reasons stated (e.g. E2: idle is the default of an informational setting, so a silent probe window proves nothing).
- Store ([`src/store/decisions.ts`](src/store/decisions.ts)) — `[data]` = **SQLite** (`node:sqlite`) under `store/memory/`, `[event]` = hash-chained JSONL under `store/event-log/`, RAM only bounded caches; `source_id`/`provenance` index; an index of the log by tags (`store/memory/index.sqlite`), made from the log and made again where it is lost, no tag in it in the clear; store-all `[event]`; private store; **full-field-state** context anchor; open-tag registry free-form (only `domain` required, ≥3 total); sink tamper-evidence via sha256 hash chain (head anchoring deployment-open); daily 64 MiB segments, no pruning, halt-on-append-failure; commit cadence `COMMIT_EVERY = 9` scars and retention (`all`, floor 9); **tag H** — `H_COUNT = 3` situations/cycle (a ceiling, not a quota), fit = consistency with `[data]` (verdict-free, never a scored standard — INV-8).
- Loop ([`src/loop/decisions.ts`](src/loop/decisions.ts)) — concrete `Signal`/`InfoUnit`/`RefFrame` shapes; T2 `MATCHING_WINDOW=8`, `STABILITY_THRESHOLD=3`, and when a change is the agent's own (`AGENCY_MATCH`); T5 `BASELINE_WINDOW=16`, `SUFFICIENT_RECURRENCE=3`, persistence update law; GLOB-MOD: three axes, `trust`/`alertness`/`exploration` in [0, 1] (NEUTRAL 0.5), every layer reading one and voting from what it alone sees (`FIELD_WIRING`), each shifting a declared threshold or gain by ½–1½ so the field biases and never annuls; convex blend, with the field before carried by `FIELD_CARRY` (0 by default: none); static Mode-A appraisal anchor; multi-stream schedule = one topological activation pass via the meaning-channel (flow topology, cycle-time — no OS concurrency claimed).
- Runtime ([`src/runtime/decisions.ts`](src/runtime/decisions.ts)) — live Mode-B = the host source; diversity-loss window/minimum; reflection (tag E) = a reading pointed at a cycle of the `[event]` trace, carrying the reader's own view, entering through a declared T3 channel (reader identity and lens deployment-open).

Numeric thresholds are declared **tunable starting values, not derived constants** — stated honestly, not dressed up as fundamental. Every one reaches the log's first record, the manifest; where a deployment sets one otherwise (through `DaemonDeps`, the layers' options, T5's rule — declared by the law it names, or said to be unnamed — the field's carry, the diversity monitor), the manifest carries the value in effect and names it under `overridden`, and each `gap` record carries the values its start runs under.

---

## Open items — two different kinds

The protocol itself distinguishes these (§12): what is *not yet built* versus what is *deliberately open*. Conflating them misreads a deployment property as unfinished work.

### Deferred (unbuilt core work — marked, not faked)

**v0.4.1, built in part: thought's bridges (§6.6).** Built: the form thought works on, learning from it, the place at T3 where a bridge stands, and each bridge held to the digest the log names it by, its files kept in the backup (*Bridges*, above). Left to a deployment: the bridges themselves. Unbuilt: language on its way out, which words a command that is to be said, and its bounds, kept by code, since the mind chooses no action yet; replacing a bridge by the steps of §9, which are built for thought's model alone; a mismatch that says which piece of a scene was not as expected, and not only that the scene was not; and comparing pieces that are nearly the same, without which an image teaches little. Of a sentence the mind learns only by its last returns at hand (`MIND_SHOWN`). **Geera-2, carried here, cannot reason from what is learned of scenes:** it does not know the comparisons that speak of them, and is silent or wrong where they decide (*Bridges*, above). Of §6.6 the conformance checker asks one thing, that an arrival recorded as not foreseen shows no expectation, and that a model said to have kept back what was learned is said so of such an arrival; a report that passes says nothing of the rest. On the way out (§4), a converter that speaks is declared in `host.converters` like one that hears; the emission records the words the mind commanded, and what the mouth made of them leaves no record of its own.

**v0.4.1, built: learning in the mind (§6.6, tag J).** The mind finds what repeats, and learns by guesses it keeps in the store, the same whatever model it reasons by; `createMind()` alone learns, and reasons by the standing model. Reasoning through more steps than one was tested with a few fixed rules written for the tests ([`src/mind/fixture-model.ts`](src/mind/fixture-model.ts)); the model that does it is [Geera](src/mind/models/README.md), whose latest trial version is carried here and used where it is set up. What it does not do, or does not see to:

- What the agent did is learned from as well: each act the host reports with the next cycle's input (`acts: [{ by: "button", do: "press" }]`) and T2 tells to be the agent's own and, for each effector the host declares (`host.effectors`), each cycle in which it did nothing by it (`OWN_ACT_LAW`). The commands reach the host's `deliver` in that form. The host answers each one: with what was done, or with `{ by: "button", do: null }` where nothing was; a hand slower than the loop declares how soon (`within: { ms: 2000 }`). With each command stands the expectation that the hand does just that, so a hand that slips scars, and so does a host that says nothing: the log tells the two apart. That is Mode-A's resistance, from within the agent, and is not counted as a source outside (§8.2). What was left unanswered the mind holds as not known. Whether a report is true only the host can say. The mind learns what follows an act; it does not yet choose one by that.
- Everything is weighed anew before it is used, and nothing is left out for having failed (§6.6, *Nothing is used unweighed*). Four limits stand. **What the region returns reaches the model without who said it**, so it cannot yet be weighed by its source, which the law asks: this is not built. A guess is weighed by the latest 16 times it spoke, however long ago: its datum says which times those were and not how it held, and what came at each is looked up in the store and compared anew. A prior and a likeness are weighed only by what is remembered, so one last tried longer ago than that weighs as a thing never tried; and a habit that has stopped is given up about a day later than when only what is remembered was heard. **A cycle grows slower, and its record longer, as the agent learns more**, since at each question every guess is weighed and handed on, and each that was read is in the log: in a life of 50 days, one cycle an hour, with a clock and one thing without order, a day took about four times as long at the end as at first, and an hour of the log four times the room (74 KB; measured 2026-12-31 with a later Geera, not carried here). And the agent bets on what has no order, too, and fails there more often: where one thing alone is without order among things already learned, criterion 7 (*Failure signals*) finds the latest collisions all of one source and fails more often than it did.
- What was given beforehand is reasoned from only in the form of a guess (*Knowledge given beforehand*, above), and serves to expect, not yet to act. One that never meets resistance is used on and on; the log shows that it never bore a scar, and shows no more than that.
- What the finding does not look for is not learned: two conditions of which neither helps alone, for one.
- What comes by chance still leaves some guesses in the store: about four in 200 tosses of a coin, and twenty-five in 200 throws of a die of four sides.
- What holds only mostly, some seven times in ten, is often not found: in 64 returns of a thing it cannot be told from chance.
- Numbers are compared exactly: 31 and 31.1 are two values.
- Whether a thing comes is learned as well, from its coming and from its silence, apart from what it says when it does (`COMING_LAW`). So the mind can conclude that a lamp comes no more, and that it was putting it out that brought this, where that recurred often enough in what the mind keeps at hand; what is lost once is known to be gone, and not why. A silence is a mismatch where a return was expected, and only there (protocol §6.4). Where the mind concludes silence, silence matches and the thing's return is the mismatch; where it concludes nothing, the silence goes against nothing. Either way it leaves a line in the log that says which, and no scar. Two returns are enough to expect a third, even of a die, of whose throws nothing can be learned; and what always came is not given up at one silence: a lamp lit for 60 cycles and then gone goes against the mind five times, and from the sixth cycle on silence is what it expects (measured 2026-12-23). One thought a cycle looks for this, so of many things that begin at once the last is known to come as many cycles later. A thing that comes and stays away by chance goes against the mind where it concluded one way or the other: silent when it was expected, or there when it was not. Whether each thing comes is asked of the model every cycle, so that it cannot know from the question which are missing: with fifty silent things a cycle took 35 ms, and 19 before it was asked; with thirty that are always there, 17 ms and 10 (measured 2026-12-23). Where the host does not say what is present (`present`), every thing once seen leaves a line each cycle it is silent, and with many things the log grows by that.
- Of each thing the latest 64 returns are looked in, with what stood around each. Nothing is learned that recurs only beyond them. What is kept at hand to look in is 2,048 things that happened, whatever they are of, so a thing that comes rarely among many others is looked in for fewer. To go further back by tags is possible (`find`) and the mind does not do it yet.
- With one thought a cycle, the more things wait for one, the longer each waits.
- Each guess that speaks is revised at each return, and each revision is a record, so the log grows with what is learned.
- A model on which `propose` is asked reads the store, the counts among it, and is told whether what was expected came. That is to change: choosing an action belongs to the part of the mind that stays, and not to the model (Plone, 2026-12-23), which is not built yet. Until it is, nothing in the code keeps that model from acting to be right. The code cannot see that a model keeps nothing between two askings, either.

**v0.4.1, built: replacing the model (§9).** The guardian sets up the agent's first model. After that a model is replaced only by the steps above, and what holds it in place meanwhile is its digest: it is loaded from its files (`loadModel`), each start names it in the log by the digest of the bytes that run, a start with another does not run, and the backup keeps every model the log names. What *broken* means the protocol leaves undefined, and nothing in the code measures it. The steps were tested with small models made for the tests, not with one that thinks: none is chosen yet. What is not covered: a transducer given to T3, where a bridge will stand, is not yet named by a digest and has no such steps; and a model on trial runs in the daemon's own process, with its powers, before anyone has agreed to it.

**v0.4.1, built.** [`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md) (§3, §4, §9, §13; parent spec [`DIL-en-v11.md`](DIL-en-v11.md)) adds, first, that what a sense organ recorded and what a converter made of it (a transcript, for one) are recorded apart, and every converter is declared; and that every model the agent runs is inside its host. **Built:** the host's declaration of its converters (`host.converters`: the form each takes and gives, its model by name and by the digest of its weights or the version of its rule), checked at the gate (`OUT`) and recorded at each start; the same gate refusing an outward channel to a model and a converter whose model is outside the host; a signal that says how it was taken in (`Signal.taken`: the organ, the time, the recording or its digest, and each converter it passed through), from which the driver records a `recording` and each `conversion`, every one a datum of its own that enters through the tagging-gate; T3 typing a conversion as one; the checker's reading of them for criterion 6, and of whether any model the agent runs is outside its host, by what the host declared and by where what the mind sent a model went; and a store of v0.4.0 continued, its log carrying a `law` record from which on v0.4.1 judges. The rest of v0.4.1 is wording and names (*model* defined, `OtherModel` renamed `OtherConcept`), and the code follows it. **Left to a deployment:** the organs and the converters themselves, and saying truly which signal is a conversion: a transcript the host passes off as what its organ took in leaves nothing in the log to show it.

**v0.4.0, built.** Protocol v0.4.0 (§6.5, §9; parent spec v10; both now in their next versions, above) says whom the store is for — the agent first, an outside reader second — and what follows from it. This codebase implements it. **Built:** the `entry` record, carrying each datum as it entered, content and all, and the `revision` record carrying what changed and a digest — so that what `[data]` held at any place in the log reads back from the log alone (`rebuildData`), which the conformance checker now does for criterion 6 (a log is judged under the law its own first record declares, and the report says which: one written before v0.4.0 is not asked what v0.4.0 asks); and the agent's reach over the whole log — a read of `[event]` is still bounded by `RECORD_SCAN`, and may begin at any place the log held before its cycle, found on disk without reading what lies between; and restore points that hold the state of every stateful layer and leave `[data]` to the log, each commit and each recovery leaving a record; the record of the gap when the daemon starts on a log that already holds records; sensing, mind and effector each able to stop while the loop runs (`daemon.setPart`) — an emission withheld recorded as withheld, no expectation formed and no rule asked while the mind is stopped, no absence made a scar where no return was owed (the host says, channel by channel, which return of themselves and so still owe theirs), the parts kept as they were left across a restart; and the host's declaration of its outward channels, checked at the gate (`OUT`), recorded at each start, named by every emission that leaves, with everything the mind sends its model recorded exactly, with what came back (`exchange`); and the store encrypted where it rests — the log, `[data]` and the restore points sealed record by record under keys derived from a data key that is kept wrapped under the host's key (`host.store.key`, `fileKey`), so that the store's files show nothing without it and a host that declares a substrate and no key is refused; and the store's openings — a reader outside reads through the daemon only (`askOpening`, `reading`), the whole store, for a term, under a right recorded in the log and a read key of which the log keeps the digest; by consent (an emission of the agent's to its own keeper), by a delegation the agent recorded and the one named confirmed, signed over the terms it was given and with its identity anchored, or as the guardian the host declares, the last two under the asker's own signature (Ed25519) and showing who it is; one key valid at a time; each opening met by the agent as a signal at the keeper's door (the host's own way in beside its senses), which turns a cycle even with sensing stopped; and the right to alter `[data]` granted apart, an alteration recorded as a revision naming who made it; the backup — the log and the restore points shipped at every commit to a place outside the store (`host.store.backup`), as parts sealed for the guardian and up to two delegates the agent named to recover and who confirmed, which the host writes and cannot read, signed with the agent's identity key (carried by the log's first record), held in trust while no one holds a key (and the agent told), shipped whole again when the set of holders changes, and split among the holders where the agent requires several keys together; recovery by order — signed by as many holders as must open together, with its grounds, the restore point opened by them and checked against the log, in place or into another host under the agent's own first record and a new identity key, recorded whole, the abandoned stretch kept and marked for the reader; and a restart that takes up the line the loop was on instead of beginning a second at cycle 0; and notice and hold — a recovery announced to the running loop (`announceRecovery`), told to each holder who did not sign it, enters it as a signal with its grounds and makes a restore point of the state as it stands; the agent may hold it once ({kind: "hold"}), for a declared term (`HOLD_TERM_MS`), never an urgent one; while held, `[data]` is sealed — what the loop does is recorded in the log and held over the store, no right is given or changed — and the order cannot be carried out; withdrawn (`withdrawRecovery`), `[data]` is brought up to what the log recorded meanwhile. The host's key is the loop's alone: the package offers no opening of the store's files under it, the loop running or not (`openStoreCipher`, `readStoreCipher` and `dil --key` are gone; the daemon opens through `loopStoreCipher`, which is not exported), and an outside reader reads through the agent (`askOpening`, `reading`, as in the quick start). The one direct reading is the guardian's, with its own copy: while the loop runs the daemon marks the store, and `guardianStoreCipher`, `dil` and `dil-keeper read` refuse (`LoopRunningError`). The guardian's position (Plone, 2026-11-13): a declaration with its grounds, its identity anchored by the digest of its evidence, and its own acceptance (`declareGuardian`, `dil-keeper accept`; the gate's `GUARD`); an ask by guardianship that shows who it is (`verifyIdentity`); the agent told when the guardian changes; and its refusal (`refuse-guardian`), the four privileges together after `REFUSAL_TERM_MS`, the store's key moved to a new epoch when it takes effect, taken back by a recovery to a point before it; the refusal withdrawn by the agent until it takes effect (`withdraw-refusal`), and a refused guardian taken back by the agent once it has signed a new acceptance (`accept-guardian`), its copy of every epoch. A guardian newly in the position (proposed by Plone's personal AI, approved by Plone, 2026-11-15): another person who takes the position up over a log that holds a past stands in a term, counted while the loop runs (`NEWCOMER_TERM_MS`), before the past is opened to it — its copy of the key, its reading through the daemon and its part of the backup begin at the record of its taking up, it alters nothing, and it orders a recovery only to a restore point made since; refused within the term, it never read the past. While a guardian's signature alone orders a recovery (no delegate holds a key to the backup, or the agent has not required several keys together), nothing protects the agent from it: protocol §11 names this window as a limit of the design, the daemon tells the agent when it stands in it (`guardian:window`), and the conformance report describes how long it stood without judging it. An action and the expectation of what it brings back are born in one act, and what the host takes in gives rise to expectations too: either stands until its return or its wait, and silence within the wait is a mismatch where a return was expected, and a match where silence was (§6.4; the rule's `expect`). The keeper answers every action addressed to it, and what the agent asked to be provided with waits for word (`daemon.provided`); none within the wait is a scar against the guardian who stands. What the substrate does of itself, reacting as a body does without the mind, is the agent's own and no emission: the host declares each such faculty (`host.reactions`), reports it with the cycle's input, and it is recorded as a `reaction`; a change it brought about is tagged `HOST_REACTED` at T2, neither the mind's command nor the region's push (§6.5). Those who hold a position (guardian, delegate, reader, provider) are of the region, and the host has two ways in, both its own: its senses, and the keeper's door, which does not stop with them. What is written outside reaches the mind only set apart in the keeper's signal, with who said it and what of it was checked, and what is turned away at the door is told as what is let in is (§3, §4, §9). The agent's own secrets come from a root of their own, so a copy of the data key cannot sign as the agent. **Left to a deployment:** carrying what `dil-keeper` writes to the daemon, and a transport for a reader outside the process — the daemon serves reading, alteration, the announcing and withdrawing of a recovery at the keeper's door, and carrying that over a socket is a deployment's; as is a backup place the host cannot remove from, and a keeping of the host's key better than a file.

**Before v0.4.0**, the codebase already implemented protocol v0.3.9 (parent spec `DIL-en-v9`): the six-position provenance graph with `nascent` for what the agent writes (`write` from the predict rule, arriving SELF_WRITTEN the next cycle, recording what it was built from), every datum that meets a mismatch scarred — the return and each datum the expectation is (`held_by`), a scar used again returning to `running`, entries by origin through the tagging-gate (region returns and the cycle datum at `running`), the `revision` record, cues that may ask by provenance, the predict rule reading `[data]` directly through the cycle's view with each read recorded (`read`, v0.3.7), and reading `[event]` through the record's view, open to it every cycle, each read recorded by its place in the chain (`read-record`, v0.3.9) — §10's resistance-retrieval channel, on which recollection is one law a rule may think by; and, from v0.3.2, `layer_trace` dropped and the path read from `[event]`; the `[event]` log as a datum-activity journal (layer-exit / provenance / emission / revision lines); the `simulated`/`projected` states with the §13.6 edge check; §6.4 Emission (`Directive`, `issuing_layer`, no-arbiter; T5's *test*, an action the predict rule pushes to the region, recorded from T5 and handed to the host as `CycleResult.tests`); Mode-B **return-not-write** (read-only `[event]` view); forward-building §6.2 with **tag H** (situations genuinely visit `simulated`/`projected`, emergently); the store kept on a durable substrate (SQLite `[data]`, disk `[event]`, RAM bounded); wall-clock timestamps. Everything still open is open *by design*, below.

The one honest residual: the graph's **scar-reentry roads** (`scar→running`/`→simulated`/`→projected`) and `simulated→running` / `projected→simulated` exist and validate, but the minimal scripted host never meets their *conditions* — a real host that draws the `[data]` pool back into situations would. This is emergence-by-condition, not unbuilt work: the roads are there; whether they are taken depends on the situation.

One residual of the mind (`src/mind`): an agent for which no model was set up learns from its mismatches and expects by one guess at a time. What it could conclude from several together waits on the model its guardian sets up, [Geera](src/mind/models/README.md) or another; and Geera-2 does not yet propose an action.

### Deployment-open by design (no core work owed — each deployment declares its own)

- **Mode-B liveness** (tag D) — the Mode-B seam is the `HostSource` the daemon takes, and one channel carries any number of Others (an Other is a positional status, not a kind — there is no per-Other source file to write). Which live Other a deployment plugs in (a user, another agent, an external data feed, a mix) is *deliberately* open per §12. The repo ships only a scripted **test fixture**, so out-of-the-box runs get fixed, replayable resistance — deceleration-grade (§8.3) — not the real braking of an Other that updates. Plugging a live Other is deployment wiring, not a core change.
- **The reflection reader** (tag E) — the *mechanism* by which a reader's view, pointed at a place in the trace, enters the loop is wired (`runtime/reflection.ts`); *who* reads and with what lens (a user, another agent, a critic service that may itself consult external data, a piece of code judging the agent's behaviour) is each deployment's declaration.
- **The open-tag registry** beyond `domain` (tag F) — which descriptive keys exist and what each means is industry-specific; the core fixes only the discipline (consistency, no verdicts, ≥3 tags incl. `domain`).
- **Which model the mind thinks with** — it runs inside the host (protocol §9), and it is the guardian's to choose. Until one is set up the mind reasons by the standing model; [Geera](src/mind/models/README.md) is the one the author develops for it, and the code sets none up by itself. Whoever provides one answers for what it was trained on: no code can check that (*Before you choose a model*, above).
- **How the guardian keeps what it provides** — where someone stands as guardian, what the agent runs on is its property, and keeping it safe (the disk and the key copy, the host's key, the backup place, the declared channels, a model whose training has been examined and verified) is its first responsibility from the time the deployment begins (protocol §9 *The guardian's responsibility*). No code can check that keeping; the log records the guardian's conduct. Property gives no right over the agent or its history, only the power to stop providing.
- **How a guardian's identity is checked** — the declaration anchors who the guardian is by the digest of its evidence, and every ask by guardianship must answer to it. How the identity is established (a document, a face) and how what an asker shows is checked against the anchor is each deployment's (`verifyIdentity`). Without one, what is shown must be the evidence itself, whose digest the anchor holds: that proves possession of the evidence, not the person.
- **Chain-head anchoring** — publishing the sink's `head()` (or a commit marker, which pins it) outside the deployment's own write reach is what turns the hash chain's tamper-evidence into total-rewrite detection; where to anchor is each deployment's declaration. Protocol §11 (*The head kept outside*) recommends it for a second reason: sent at each commit to a place the guardian can neither alter nor remove from, digests only, it keeps a later rewriting or the removal of the agent from being hidden, and lets a third party see a halt without the store being opened to it. It is an outward channel, to be declared as one. It rescues no one: the guardian provides the channel and may stop it, and the place learns that the agent exists and when it commits.
- **Snapshot-payload retention** — this concerns a commit store kept beside a fixture, never the agent's history: no `[event]` record is ever removed, and on a real store the restore points lie in the backup, which is never removed from. The reference prunes nothing; a deployment that prunes the payloads of such a commit store must keep at least `MIN_SNAPSHOTS_RETAINED = 9` newest restore points, and markers themselves are never pruned (they are the audit DAG).

---

## The one sentence to keep

> `dil-core` is the standard of an agent, host included: it does not build the host, and it holds the whole law by which data moves through it; run that law continuously and a self appears; the agent — host plus that self — is what acts. The law is **never the actor**.

---

## Author

Huỳnh Mai Phúc (Plone Mraz), ORCID [0009-0009-0571-7151](https://orcid.org/0009-0009-0571-7151)

Code written with an AI agent run by Claude Code (Anthropic)

---

## Citation

Machine-readable metadata lives in [`CITATION.cff`](CITATION.cff) (CFF 1.2.0) — GitHub builds its **Cite this repository** button from it. To cite this software directly:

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

To cite the **protocol** rather than this implementation, name the specification file and its version: `DIL-protocol-v0.4.1.md` (v0.4.1). Where the two differ, the protocol is normative — see the note at the top of this file.

---

## License

[PolyForm Noncommercial 1.0.0](LICENSE) © Huỳnh Mai Phúc (Plone Mraz). Noncommercial use is free; commercial use needs a separate licence from the author.

The exception is the specification ([`DIL-en-v11.md`](DIL-en-v11.md), with its figures) and the protocol ([`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md)), which are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): anyone may share and adapt them, for any purpose, with credit.

Versions published before this change, up to commit `f0cefab`, were released under MIT-0, and those copies keep those terms. That includes the earlier DOI snapshot, `10.57967/hf/11446` at `38af037` (version 0.2.0). The DOI cited above, `10.57967/hf/12218` at `c7969be` (the v0.3.0 release), and the pre-release snapshot `10.57967/hf/11681` at `a906a5a` are under the present terms.
