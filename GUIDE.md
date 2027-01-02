# Guide — running an agent on dil-core

How to use what is in this repository, part by part. For what DIL is and why, begin with the [README](README.md); for what is not built yet and the limits known, see [STATUS](STATUS.md). Where this and the [protocol](DIL-protocol-v0.4.1.md) differ, the protocol wins.

- **To start:** [Install & test](#install--test) · [Quick start](#quick-start)
- **What the agent thinks with:** [Before you choose a model](#before-you-choose-a-model) · [Replacing the model](#replacing-the-model) · [Bridges](#bridges) · [Knowledge given beforehand](#knowledge-given-beforehand)
- **For those who keep it or check it:** [`dil-keeper`](#for-those-who-hold-a-key-dil-keeper) · [Audit a store from the command line](#audit-a-store-from-the-command-line)
- **How it is made:** [Architecture](#architecture--four-concentric-rings) · [Build stages](#build-stages) · [The store](#the-data--event-store) · [Declared choices](#declared-decideimpl-choices)

## Install & test

```bash
pnpm install          # install dependencies
pnpm typecheck        # tsc --noEmit (must be 0 errors)
pnpm build            # compile to dist/
pnpm test             # tsc && node --test "dist/**/*.test.js"
```

The core is in TypeScript, strict mode, so that one command checks all of it; a model or a bridge may be in any language (*Before you choose a model*, below). No runtime dependencies (Node's built-in `node:test`; `@types/node` for types).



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
  #1  [entry] signal-0-0 [20261231]_[10:00:00]_[c0]_[running]_[T1]_[domain:region]_[about:weather]_[format:object]_[says:sun]_[source:ch] payload={"entity":"weather","value":"sun"} (c0) 10:00:00  ← what entered, as it entered
  #3  [layer-exit] cycle-0 @T1 (c0) 10:00:00
  …
  #27  [crystallization] cycle-0 self|env (c0) 10:00:00           ← §7, once, at cycle-0's T2
  #28  [expectation] weather conf=0.00 rec=0 err=1 (c0) 10:00:00  ← INV-5 ramp + per-probe prediction error; never met before, so that it came is the mismatch (§5)
  …
  #31  [20261231]_[10:00:00]_[c0]_[scar]_[T8]_[domain:region]_[about:weather]_[format:object]_[says:sun]_[source:ch]_[value-mismatch]  {"expected":"silence",…}→{…}  ← once, for the first of it
  …
  #34  [20261231]_[10:00:00]_[c0]_[running]_[T8]_[domain:cycle]_[flow:single-threaded]_[phase:loop]_[source:driver]_[cycle-seal]  cycle=0 flow=single-threaded observed=weather,backup:no-key scars=1
  …
  #91  [provenance] signal-2-0 running→scar (c2) 10:00:00
  #92  [20261231]_[10:00:00]_[c2]_[scar]_[T8]_[domain:region]_[about:weather]_[format:object]_[says:rain]_[source:ch]_[value-mismatch]  {…}→{…}  ← rain where sun was expected
  …
  #97  [20261231]_[10:00:00]_[c2]_[scar]_[T8]_[domain:cycle]_[flow:multi-stream]_[phase:loop]_[source:driver]_[cycle-seal]  cycle=2 flow=multi-stream observed=weather scars=2
  #98  [opening] to the keeper, to read, by guardianship, from 10:00:00 until 10:30:00 10:00:00  ← the reading itself, recorded
```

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
const t5 = createT5({ predict: createMind(model).rule }); // in the layers of the daemon, above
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

## For those who hold a key: `dil-keeper`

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

## Audit a store from the command line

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

**The mind** (`src/mind`) is not a ring either: it is the thinking, seated at T5's rule — it reads the agent's memory and its record (`Situation.memory`, `Situation.history`), expects without being shown the answer (INV-8), looks, thinks on what came and is not accounted for, where it stands steepest first, keeps as a question what it does not understand, writes what it learned with what it was built from, and commands as T5's test (§6.4), saying where it can what the action will bring back (`Proposal.expects`); what did not come reaches it too, the cycle after it was found (`Model.proposeOnSilence`); its commands are handed to the host beside the cycle's response (`HostSource.deliver(response, commands)`); the field reaches it as it reaches every layer. The **model** is the mind's replaceable engine, not the host's: the host is the container and the senses, and DIL is the mechanism the data runs by between the host and the mind ([CONTEXT.md §5a](CONTEXT.md)). **Which model an agent thinks with is not decided here** (Plone, 2026-12-22): dil-core favours no kind. It says what a model is asked and what it may answer (the type `Model`), and whoever deploys an agent chooses one. Until then `createMind()` reasons with `standingModel`, a short rule carried with the code (Plone, 2026-12-23).

**The mind learns and reasons, and its model is what it reasons by** (§6.6). It learns the same with any model ([`src/mind/learning.ts`](src/mind/learning.ts)): it finds what repeats, keeps its guesses in the store, and tells each by what returned. It uses nothing unweighed: whatever it learned, and whatever it was given beforehand ([`src/mind/priors.ts`](src/mind/priors.ts)), is weighed anew at each use by what is remembered, and no stored count or tag is taken for a verdict. It reasons by its model and by nothing else ([`src/mind/reasoning.ts`](src/mind/reasoning.ts)), from all of this to what will come. A conclusion names the guesses and priors it rests on and is never recorded as learned; where none is reached though a guess had said what would come, the log says so. Whatever fills the place runs inside the host: the gate refuses a way out to a model, and what is sent a model and returned is recorded exactly (`Model.exchanged`), and the checker reads it from the log.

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

The sink writes a **directory of daily segments** (`event-log-yyyymmdd.jsonl`, overflowing to `-002`, `-003`… past `MAX_SEGMENT_BYTES` = 64 MiB — a declared tunable; records are never split across files). The log itself has **no maximum length**: records are never removed (snapshots never license truncation), and an append failure (disk full) halts the loop rather than dropping a record.

A **closed segment is archived** between cycles, a few blocks a cycle: its lines, unchanged and checked one by one against the chain, gathered in blocks of 4,096, compressed (Brotli) and sealed; the archive is read back whole and must hold what the segment held; its `archive` record goes into the log, and only then is the segment removed. Every reader — the agent's view of the record, the audit tool, `rebuildData`, the backup — reads through an archive as through the segment it was, opening only the block it needs. Over 4,000 cycles of `scripts/measure-store.mjs` this keeps the log at 49 MB where it was 168 MB: each 64 MiB segment becomes about 8 MB. Archiving never stops the loop: where it fails — a segment the storage will not let go of, a disk full, a chain that does not hold — it stops for the run, leaves what is there (a segment beside its archive is what is read), and tells the agent why.

Archives lie beside the log by default; a host may give them a place of their own (`store: { archivePlace: "/worm/agent-archives" }`) — storage written once and never removed from (WORM), say, which the guardian provides. There an archive is written once, whole, never renamed or removed; an attempt cut short has no index and is passed over, and the next is written under the next name. The log names every such place beside itself, so every reader follows it there. The agent does not provide that place; it may ask for it, by an emission `{kind: "request", what: "archive-place"}` that the host carries to whoever provides for it (`onRequest`). A host whose whole log lies on storage written once declares `store: { archive: false }`, and its log stays as it was written.

Each persisted line is **hash-chained** (sha256 over `seq + prev + schemaVersion + record`) and self-describing — it carries the store **schema version** it was written under, so an immutable log stays readable across schema changes: `verifyJsonlSink(dir)` detects any altered, removed, inserted, or reordered line, and the chain continues across segments and restarts. Pre-versioning logs (written before schema versioning began) are outside the versioned chain — refused by version, not accepted silently (a store that old is refused at the substrate claim). Honest limit: detection is relative to a **trusted head** — a party with full write access could rewrite the whole chain consistently, so a deployment anchors the sink's `head()` outside its own write reach (publish it to the user, an external log); that anchoring is deployment-open.

**Commit / restore point / recovery (§9).** With a `CommitStore` wired (`createDirCommitStore("./store/commits")`), a commit fires after every `COMMIT_EVERY = 9` scars (the `[event]` log acts as the counter; scar-rhythm by the author's choice) and makes a **restore point**: the state the log does not itself hold — every stateful layer (T1–T8), GLOB-MOD, the cycle driver — under a content-addressed, parent-linked, write-once marker that names the place in the log it was taken at (git-style: names are sha256 of content, `HEAD` is the one movable ref). It holds no copy of `[data]`: with the log up to that place it holds the entire system, and `[data]` is read back from the log (`rebuildData`). So a commit weighs what that state weighs, not what the store does: over 4,000 cycles of `scripts/measure-store.mjs` the commit store grows in step with the cycles (89 MB), where copying `[data]` at each commit made it grow with their square (6.7 GB). Every commit leaves a `commit` record in the log. `daemon.commit()` is the manual out-of-loop trigger.

Recovery (`recoverFrom: <marker>`) refuses a restore point that was not taken on this log, re-instates the state, reads `[data]` back as at that place, leaves a `recovery` record, and stamps a **fork marker** (`parent = recoveredFrom`) into the DAG; the `[event]` log is **never rolled back** — it keeps recording straight through, so the abandoned timeline stays auditable. Markers are never pruned; payload retention (`SNAPSHOTS_RETAINED = all`, floor `MIN_SNAPSHOTS_RETAINED = 9` for pruning deployments) is declared in decisions.



## Declared DECIDE@IMPL choices

The protocol leaves constants open on purpose; a conforming implementation must **fill each for its environment and declare the choice** — never invent one silently. This implementation's choices are declared in code:

- Precondition ([`src/precondition/decisions.ts`](src/precondition/decisions.ts)) — the gate is declaration-based by design (the host states itself, and the law runs through what it states), but where a condition is mechanically probeable *before* the loop runs the gate probes it and grades the verdict `probed` vs `declared`: E3/P(b) via a store marker round-trip, E4 via a trace marker read-back — evidence beats claim (a failing probe fails a true declaration). E1, E2, P(a), P(c) stay declaration-based with the reasons stated (e.g. E2: idle is the default of an informational setting, so a silent probe window proves nothing).
- Store ([`src/store/decisions.ts`](src/store/decisions.ts)) — `[data]` = **SQLite** (`node:sqlite`) under `store/memory/`, `[event]` = hash-chained JSONL under `store/event-log/`, RAM only bounded caches; `source_id`/`provenance` index; an index of the log by tags (`store/memory/index.sqlite`), made from the log and made again where it is lost, no tag in it in the clear; store-all `[event]`; private store; **full-field-state** context anchor; open-tag registry free-form (only `domain` required, ≥3 total); sink tamper-evidence via sha256 hash chain (head anchoring deployment-open); daily 64 MiB segments, no pruning, halt-on-append-failure; commit cadence `COMMIT_EVERY = 9` scars and retention (`all`, floor 9); **tag H** — `H_COUNT = 3` situations/cycle (a ceiling, not a quota), fit = consistency with `[data]` (verdict-free, never a scored standard — INV-8).
- Loop ([`src/loop/decisions.ts`](src/loop/decisions.ts)) — concrete `Signal`/`InfoUnit`/`RefFrame` shapes; T2 `MATCHING_WINDOW=8`, `STABILITY_THRESHOLD=3`, and when a change is the agent's own (`AGENCY_MATCH`); T5 `BASELINE_WINDOW=16`, `SUFFICIENT_RECURRENCE=3`, persistence update law; GLOB-MOD: three axes, `trust`/`alertness`/`exploration` in [0, 1] (NEUTRAL 0.5), every layer reading one and voting from what it alone sees (`FIELD_WIRING`), each shifting a declared threshold or gain by ½–1½ so the field biases and never annuls; convex blend, with the field before carried by `FIELD_CARRY` (0 by default: none); static Mode-A appraisal anchor; multi-stream schedule = one topological activation pass via the meaning-channel (flow topology, cycle-time — no OS concurrency claimed).
- Runtime ([`src/runtime/decisions.ts`](src/runtime/decisions.ts)) — live Mode-B = the host source; diversity-loss window/minimum; reflection (tag E) = a reading pointed at a cycle of the `[event]` trace, carrying the reader's own view, entering through a declared T3 channel (reader identity and lens deployment-open).

Numeric thresholds are declared **tunable starting values, not derived constants** — stated honestly, not dressed up as fundamental. Every one reaches the log's first record, the manifest; where a deployment sets one otherwise (through `DaemonDeps`, the layers' options, T5's rule — declared by the law it names, or said to be unnamed — the field's carry, the diversity monitor), the manifest carries the value in effect and names it under `overridden`, and each `gap` record carries the values its start runs under.
