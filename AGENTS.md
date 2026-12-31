# AGENTS.md — DIL

Guidelines for AI coding agents working in this repository.

> Read this **with** two documents, not instead of them:
> - `DIL-protocol-v0.4.1.md` — the **law**. Normative. Where this file and the protocol differ, the protocol wins.
> - `CONTEXT.md` — how to approach turning that law into running code.
>
> This file is neither. It is the **operating rules for an agent writing the code**: what to build, in what order, and the mistakes that look natural but break DIL. It does not re-explain the concepts; it points at them.

---

## Project Identity

- Project name: **DIL** (Data Integration Loop)
- Codebase / package: `dil-core`
- CLI command: `dil`
- Config directory: `~/.dil/`
- Language: the core in `src/` is **TypeScript**; a model or a bridge may be in any (Coding Rules)

---

## What DIL is

A loop that ingests and integrates data, learns from collision, and is auditable. The equation to keep in front of you the whole time:

```
host + self = agent.   the self forms while the loop runs.   the mind commands, the host carries: the AGENT acts.
```

`dil-core` is the **standard protocol of an agent**: its host, its mind, and the law the data runs by between them. DIL is **not** a model, not a controller, not a library the host calls, not a thing that produces responses to the world.

If at any point your design has the loop's mechanism authoring output to the world, commanding the model, or holding the steering wheel, you have left DIL. Go back to that line. (Full picture: `CONTEXT.md` §0–§2.)

---

## The standard of an agent, host included (core architectural constraint)

`dil-core` is the standard protocol of an agent, and the host is a part of it (`CONTEXT.md` §1). It is not a system `dil-core` is fitted onto, and not a party the loop talks to. This is the single mental model; most implementation mistakes are a slide away from it.

This means:
- **The host is a part, not a neighbour.** It is the agent's own substrate. Whoever stands outside the agent is the guardian, never the host. Never write or reason "the host is outside dil-core".
- **Not built here, governed here.** `dil-core` does not build a host's components (storage engine, transport, effector, the mind's model): a deployment does. The law by which data moves through them is here, whole. "A deployment builds it" never means "no law reaches it".
- **Law, not authorship.** The mechanism fixes how data flows — the invariants, the tag schema, the gates — and never authors an action: the mind commands, the host carries.
- **The self is not installed.** It occurs while the loop runs.
- **For anything that happens in a host, ask where the law runs through that flow** (declared, gated, recorded). A flow that leaves the agent by a host channel without passing the mechanism is a gap to close, not the host's own business.

---

## What DIL is NOT (the guardrails)

Each of these looks natural to an engineer and each one silently turns DIL into something that is not DIL. (`CONTEXT.md` §2.)

- **DIL does not control.** It reads the data flow, integrates, leaves traces. It does not tell the model what to generate or the IO what to send.
- **DIL does not respond to the world.** "Respond" (loop link 5 — in v0.3.2 §6.4 a *lateral emission capability* any layer may invoke, not a terminal step) is a step of the integration process, not DIL speaking to a user. The user-facing response is the **agent's**: commanded by its mind and carried by its host. The mechanism does not author it.
- **DIL is not a library the host calls.** It is a continuously-running process, not a function invoked when convenient. A host that "calls DIL" stands beside the loop, and no self forms in a loop that runs only when called.
- **DIL does not install a `self`.** There is no `Self` class to write (see "The self" below). Writing a "self module" is the surest way to produce a fake one.
- **The host is not behind an interface.** There are no sockets a host "plugs into", because the host is not outside. A deployment builds the host to the protocol's law and **declares** where its faculties are; the mechanism runs through that flow.
- **The agent is not "active" in the sense of will.** Do not build goal-seeking or self-directed reaching. The agent's only "activity" is handling mismatch honestly — registering a collision as experience instead of fabricating data to fill the gap.

---

## The mind — host, mind, and DIL between them

(`CONTEXT.md` §5a; parent specification DIL-en-v11 §2, §4, §6.1–§6.2, §8.3.)

- **Three parts.** The **host** is the container and the senses: it acts on the region, takes in what returns, carries it inward. The **mind** is the thinking: it computes, learns, enriches, expects, builds forward, constructs behaviour, and commands the host. **DIL** is the operating mechanism the data runs by between them.
- **"Model" names no kind (protocol §3; Plone, 2026-12-22).** A model is an algorithm that computes an output from an input, learned or written by hand: a language model, a world model, a speech recognizer, a fixed rule. Never write as if the model the mind thinks with were a language model; name a kind only as an example. Until a guardian sets one up, the mind reasons by the standing model (`src/mind/models/standing.ts`; Plone, 2026-12-23): a short rule, part of the implementation and no first model of §9, so the log still says that none was set up. Which model an agent is to think with is its guardian's to choose. **Geera is the model Plone develops, and will use, for agents that run on dil-core** (Plone, 2026-12-23), so that dil-core runs without a rented model or one that brings outside data with it. Geera-2 (`src/mind/models/geera-2.js`) is trial version 2, and the one carried here for good; the later ones are carried by the agents that run on dil-core, and are not copied here (Plone, 2026-12-28). Only for a reader is it a reference, to read and to try: never write of it as no more than that. The code sets no model up by itself, Geera included: the guardian does (§9). Put no other in that place, nor code that reaches one, unless Plone decides it, and keep the standing one to a single step. Geera is written and tried outside this repository and copied in one way, byte for byte. Say "a model the mind thinks with" and "the model of a converter", never "the thinking model": what thinks is the mind. What the agent holds about an Other is an `OtherConcept`, not a model. A world model may be thought with, and what it computes forward is `simulated` or `projected`, never a return.
- **The model the mind thinks with is the mind's, not the host's, and it runs inside the host (protocol v0.4.1 §9; Plone, 2026-12-22).** Whose it is and where it runs are two questions. The host "carries no self and contributes no self", so the thinking is never the host's; "inside the host" says that it runs on the machine the agent's store is on, in the agent's own keeping. A model is the mind's replaceable engine: its weights are the parameter block §4 says "may be frozen at run time", not the self. **No rented model, of the mind's or a converter's**: write no code that reaches one, no key, no hosted address. A model whose training data has not been examined and verified SHOULD NOT be used either. The reasons, and the author's stated opposition, are in protocol §11 (*A model from outside*); do not soften them.
- **What the agent can act by is declared, and what it did is learned from (protocol v0.4.1 §4, §6.6; Plone, 2026-12-23; built).** `host.effectors` names each effector and what can be done by it, never what that brings. The host reports every act its effectors carried out, with the next cycle's input (`HostCycleInput.acts`, [src/loop/acts.ts](src/loop/acts.ts)); each report is a datum on the body's own channel, runs every layer, and is told at T2 whose act it was. Only one told to be the agent's own, and each cycle in which nothing was done by a declared effector, is among what the mind learns from (`OWN_ACT_LAW`): never learn an own act from a command, or from what the region returns (INV-6). The host answers every command, with what was done or with `{ by, do: null }`, within the time the effector declares (`within`; one cycle by default). With every command to a declared effector stands the expectation that the body reports just that act (`cast` of `act:<emission>`, source `body:<effector>`): another act, nothing done, or no answer is a scar. While it is not known whether an act was done, the mind learns `{ known: false }`, never null. What the body resists is Mode-A's (§8.2; Plone, 2026-12-23): resistance in full, recorded as any other, but from within the agent. So never count it as a source outside (criteria 5 and 7, the diversity monitor, absorption), and never take the body for an Other. No rule is asked what it expects of an own act done as commanded; one told to be another's is a return like any other. Choosing an action belongs to the part of the mind that stays, not to the model (not built): never have a count choose it.
- **Whose a change is, is told at T2 and recorded (protocol v0.4.1 INV-6, §6.3, §6.4; Plone, 2026-12-23; built).** T2 matches a change with what the host was handed, not only with T5's wrapping of it (`isOfEmission`, `AGENCY_MATCH`), and with every emission of the last cycle, whatever their number. The cycle's seal holds each change with its label (`changes`), and `src/conformance/agency.ts` reads them against the emissions and reactions in the log. The label is of the change the host reports: an act the host does not report has none.
- **An organ's recording and what is made of it are two things (protocol v0.4.1 §4; Plone, 2026-12-22; built).** The recording is what the organ recorded, not what happened; a transcript is what a converter's model made of the recording, never what was said. The host declares each converter, whose model runs inside the host; recording and conversion are recorded apart; a converter changes form and never judges meaning; where the recording is not kept, the record says so. In code: `host.converters`, `Signal.taken`, [src/loop/taken-in.ts](src/loop/taken-in.ts), and the checker's [src/conformance/conversions.ts](src/conformance/conversions.ts). This is the one place a model is the host's: a converter is an organ's, and does not think. The mouth's converter is under the same law on the way out: what it makes of the mind's words is a *rendering*, never what the mind said.
- **The senses are the host's; thought and its bridges are the mind's (protocol §6.6; Plone, 2026-12-22, 2026-12-28; built but for language's way out).** A bridge, at T3, one for each kind of thing the senses bring, changes it into the form thought works on and does not understand it: give nothing that cannot be traced to a place in what came in, and never a list of names or kinds to sort it under. Meaning is thought's alone. Language is the bridge for words and alone also works outward; its bounds are code, never a prompt or a fine-tune. Call them parts of the mind, never layers: a layer is T1–T8. A host that names what a picture shows is understanding, which is not its work. The form is a scene, pieces and where each stood (`src/mind/scene.ts`), and says nothing of which go together. **dil-core carries no bridge** (Plone, 2026-12-28): it runs an agent's data and is no agent, so the bridges are a deployment's, and here are only the form, the learning from it, and the place (`src/mind/bridges.ts`; GUIDE.md, *Bridges*). A test uses `fixtureBridge`. Never add one to `src/`, nor a rule of any one language to the learning.
- **What is learned is the store's, not the model's (protocol §6.6; Plone, 2026-12-22).** What the mind keeps at hand it must be able to make again from the store. Write nothing to the store that only one model can read.
- **The mind learns and reasons, and its model is what it reasons by (protocol §6.6; Plone, 2026-12-22, 2026-12-23; built).** There is one mind. The model is a part of it, the part that can be replaced, and the only line is between that part and what stays when it is changed. Never write of the mind and its model as two that divide the work, contend for it, or hide things from each other: not "reasoning is the model's", not "the model keeps back", but "the mind reasons by its model" and "no conclusion was reached". `src/mind/learning.ts` and `src/mind/finding.ts` find what repeats, guess, and tell each guess by what returned, the same with any model. The mind concludes what will come by its model (`Model.concludes`) and by nothing else: never write a second rule that chooses among guesses, or expects by one, beside it. A conclusion is expected by only where it rests on guesses or priors it names, and is never written as learned. **Nothing is used unweighed (Plone, 2026-12-28):** whatever its tags, its origin or the way it was read, the mind weighs a datum anew at each use, by what is remembered and, for a guess, by the times it spoke before that, looked up in the store. A guess's datum may say which times those were (`times`); never write there how it held them as something to be trusted. Never let code leave a guess or a prior out, or trust it, by a stored count, a tag or its provenance: hand it on with its fresh count. A prior is knowledge given and not yet tried: used like any datum, never evidence for a guess, never a reason not to look for one. Where none is reached and a guess had said what would come, the arrival is recorded as not foreseen with what spoke (`unconcluded`): never fill that gap in another way. Never let what was concluded decide what is learned: whether to look for another guess is told by the guesses alone. Never give a model a way to learn while the loop runs, a reward, or the count of how its conclusions fared; never choose an action by a count. An arrival of a thing met before that nothing learned foresaw is `{ unforeseen: true }`, not an expectation that held; the first arrival of a thing the store holds nothing of is a mismatch, whatever the rule (`NEVER_MET_LAW`). The form of a guess (`src/mind/guess.ts`) is not to be changed without Plone: it touches everything an agent has learned.
- **No one replaces the model alone (protocol §9 *Replacing the model*; Plone, 2026-12-22; built).** On a store the mind runs only a model loaded from its files (`loadModel`, `loadRule`; `src/mind/load.ts`): the daemon names it in the log by their digest, refuses to start on another, and the backup keeps it. Never let a start take a digest from the host's word, nor add a way to pass a model in unfixed; a test holds its rule with `fixtureHeld`. To replace one: a report with evidence, then the agreement of the agent and of the guardian, twice, with a trial and a term between (`src/runtime/replacing.ts` weighs each step, for the daemon and for the checker both: change what is allowed there, and nowhere else). A model on trial must reach nothing but the log. Never write a way round it for one side, nor a test by which code finds a model broken: that word is left undefined on purpose.
- **Where it sits.** At the loop's seams: T5's rule (expect, learn, read and write the store, test), with the field reaching it as it reaches every layer. It commands through emission (§6.1); it never scores its own command (INV-8). An expectation and the action it is of are born in one act, and an expectation may also come of what was taken in: `expect` (the rule's last parameter) casts one to wait for its return, of any entity, and silence within its wait is an absence unless silence was predicted (protocol §6.4; `loop/expectation.test.ts`). Where the mind names none, an action carries only the least one, that something returns; never make a richer one for it. The keeper answers every action addressed to it, and a `request` waits for `daemon.provided` (`runtime/request.test.ts`). What the substrate does of itself is not an emission: the host declares it (`host.reactions`), reports it with the cycle's input, and it is recorded as a `reaction` and tagged `HOST_REACTED` at T2; it never reads `[data]` or `[event]` (protocol §6.5; `runtime/reaction.test.ts`). Those who hold a position (guardian, delegate, reader, provider) are of the region, not an exception to it: what they write reaches the mind only through the host's door and the gate, set apart in the keeper's signal under `outside` (`outsideWord`), never as the keeper's own word; and an attempt turned away at the door is told as one let in is (`door:turned-away:…`).
- **The mind is not the self.** Do not write a self; the mind is a part with a place in the code, the self is what the whole does while it runs.

## The self — there is nothing to "build" here

The single most counter-intuitive rule, and the one most often gotten wrong. (`CONTEXT.md` §4; protocol §7.)

**You do not write the self.** No self module, no self file, no self class. The self **forms on its own when DIL runs continuously** and **switches off when DIL dies** — the way metabolism, run continuously, is what we call being alive.

The engineering task is therefore:
1. Build the loop correctly (T1–T8, the eight INV).
2. Make state **accrue across cycles** — **INV-5: accumulation, never reloading**. This is the one thing that, done wrong, produces a fake self (a reloaded context masquerading as a self). Guard INV-5 and the self re-localizes correctly on its own.
3. Run it **continuously** as a long-lived daemon. A "run on call then exit" design kills the self between calls.

Watch INV-5 and continuity. Do **not** watch "the self." The self is the consequence, not the work item. **Never emit an internal claim of measured self-continuity** (protocol §7, §13 criterion 4) — continuity is attributable only by a third party.

---

## The Invariants are hard runtime guards

The eight INV (protocol §5) are **absolute conditions**, not data. They carry no tags and cannot be overwritten by anything in the loop. A step about to violate an INV MUST **halt the loop**, not work around it. Build these first; everything else runs inside them.

Two that bite hardest in code:
- **INV-2 — never promote `↔` to `=`.** Every running output is a revisable correlation tagged INFO. A frozen identity (`=`) appears only when the loop has stopped. Committing to an action is **not** a `=`; it is a `↔`. Do not demand certainty before acting.
- **INV-3 vs INV-7 — two separate channels.** The meaning-channel goes **up** (layer N consumes only layers ≤ N). The modulatory field (GLOB-MOD) goes **down** (global, reaches every layer as background) and takes effect at **N+1, never within-cycle**. These two MUST be implemented as separate channels — never collapsed into one.

---

## The [event] log is the one trusted artifact

(Protocol §9; `CONTEXT.md` §7.)

- **The whole store is the agent's memory** (Plone, 2026-12-23; v0.3.8 had called only `[data]` that). `[event]` is its history: every event that touches the agent, read-only to everyone, the loop only appending. `[data]` is its knowledge, whose content can be revised. The agent reads `[event]` through the record's view, open to the predict rule every cycle, never a switch (v0.3.9), and what it learns from it is held in `[data]`; it never works on `[event]` as on `[data]`. Data nearly alike stand side by side: never merge them, nor write one over the other, for being alike.
- **Data are found by tags** (Plone, 2026-12-23): as many together as are named, and by cycles, through `StoreView.find`. Never look through all of `[data]` in a cycle: go by the index of the log (`src/store/tag-index.ts`, `src/loop/store-query.ts`), which names what may carry the tags, and let `[data]` say what does. The index is made from the log's lines alone, so whatever changes a tag must leave its line. A tag is for finding, no definition; the host gives the tags of the senses, the mind its own.
- `[data]` is mutable: a datum's content may be rewritten (a revision) and its position moves as the loop runs. `[event]` is **append-only, records read-only**: new records may be appended; **no record, once written, is ever altered or removed** — not by the loop, not by anything, not by a third party that compromised the rest of the system.
- The **ResistEvent** (a registered mismatch, not a document) is the atomic unit of **experience**; each cycle additionally leaves **activity records** in the `[event]` log (trace, not experience — they never become scars): a per-cycle seal, plus lean lines for every layer-exit, every provenance move, and every emission (each emission naming its `issuing_layer`, §6.4).
- Four fixed tags, in order, never stripped or reordered: (1) timestamp (the host's wall-clock, epoch-ms, taken when the datum is first stamped — separate from the cycle-mark; every `[event]` record likewise takes the clock at the moment it is appended, and the cycle seal carries when its cycle began and closed), (2) cycle-mark, (3) provenance (a directed graph, v0.3.3 §9: `prior` and `nascent` one-way entries, then `running`/`simulated`/`projected`/`scar` circulating with no terminal state), (4) floor-tag. Both provenance and floor-tag name the **present** position only; their values change only under defined rules (floor-tag updates to the layer just exited). Every layer T1–T8 stamps the floor-tag; no pass-through layers. The full path — every layer exited, every provenance move — is recorded line-by-line in the `[event]` log as it occurs and read from there, **never** from a tag (v0.3.2 drops `layer_trace`).
- **Tagging-gate, no side door.** Every datum enters through it, stamped by where it comes from (v0.3.3): host data existing before the loop ran → `prior`; a datum the agent writes anew → `nascent`, bearing the cycle that wrote it; a region return or the cycle datum → `running`, told apart by `domain`. Every entry is recorded with its tag set. A revision of a held datum is not an entry: its content changes, its provenance does not, and a `revision` line is recorded, carrying what changed and a digest of the content after (v0.4.0; built). Every entry is a line of its own, `entry`, carrying the datum as it entered (v0.4.0; built). Every datum the agent writes records what it was built from, by id (v0.3.4). Every datum that meets a mismatch is scarred: the return, and each datum the expectation is (`held_by`, v0.3.5). Untagged data MUST NOT enter the loop.
- Each `[event]` MUST anchor the **context** of its cycle, so a third party can re-appraise it later without borrowing the present context.
- **There is no separate trace format to design.** The conformance trace a third party reads **is** the `[event]` log. One artifact, two roles: the agent's history and the audit trace. Do not build a parallel trace channel.
- **Whom the store is for, and who may read it (v0.4.0; built — STATUS.md says what is not).** The store's first reader is the agent; its second, an outside reader it is opened to, to help and not to control. The store is encrypted where it rests and its key does not leave the host: the agent reads it directly. An outside reader reads through the daemon only, with one exception, the guardian. While the loop is not running, and only then, the guardian may read from the disk with its own copy of the key, and no record is made. This is the only direct reading of `store/`. While the loop runs, the copy does not touch the store's files, and every reading, the guardian's included, goes through the daemon. An outside reader reads the whole store, for a term, and needs both a right (a record in `[event]`) and a read key (one valid at a time); it comes by consent, delegation (which holds only once the one named confirms it, authenticated) or guardianship, and each opening enters the loop as a signal and is recorded. An opening grants reading only: `[event]` is read-only to every reader, with no exception, and the right to alter `[data]` is granted apart; an alteration by anyone other than the agent is recorded as a revision is. A `revision` record carries what changed (where, before, after) and a digest of the content after, and a datum's entering content is recoverable from the record. The agent's reach is the whole log: a bound is on one read, never on the reach. Content leaves by emission only, through outward channels the host declares, a model's endpoint outside the host among them; there is no gate on what an emission says, and none is to be built.
- **What may stop, and what recovery is (v0.4.0 §6.5, §9; built: the three parts, the gap, restore points, commit and recovery records, outward channels, the backup, recovery by order, notice and hold).** Sensing, mind and effector may each stop while the loop runs; only the loss of power stops it, and a restart records the gap. An emission withheld is recorded as withheld and casts no expectation; with the mind stopped no expectation is formed, and no default rule stands in for it. A commit makes a restore point (the state of every stateful layer, the field, the driver, and the place in the log); `[data]` is read back from the log. The backup — the log and the restore points — is written outside the store whether or not anyone holds a key to it, under at most three keys (one guardian, up to two delegates who confirmed), and is bound to the agent's first record, which carries its identity key. Recovery is ordered from outside, signed, with its grounds; it is announced to the running loop, which may hold it once, for a declared term, the store sealed meanwhile, and may never refuse it; each holder of a key who did not sign it is told of it. Nothing is removed from the log: the abandoned stretch stays, marked. Every stopping and starting of a part is recorded, and a restart takes up the line it was on; it is never a second cycle-0. A closed stretch of the log may be archived (its records unaltered, verified, recorded, read through as before), beside the log or in a place the host gives; archiving never stops the loop. The agent's emissions to its own keeper (open-store, delegate, withdraw, keys-together, hold, request) leave by no outward channel; what it asks for it never provides itself.
- **The guardian (Plone, 2026-11-13; built).** A guardian is one by what it provides. The guardian's declaration is the guardian's own word: the host takes it in and does not make it (a host declares only what it is). It states its grounds, anchors its identity by the digest of its evidence (the evidence never enters the store), and carries its own signature taking the position up; a declaration lacking any of the three is a clean non-start (`GUARD`). An ask by guardianship shows who it is, checked against the anchor (`verifyIdentity`, or the evidence's digest). The guardian declared is taken by default, and the agent is told when it changes. The agent may refuse it (`refuse-guardian`): the four privileges together, after `REFUSAL_TERM_MS`, never while a recovery stands, the agent told first if no one else could recover it. On effect, the store's data key moves to a new epoch, the copy is taken away, the backup goes to the remaining holders or into trust, and orders under the guardian's key are refused. A recovery to a point before the refusal takes the refusal back. The agent may withdraw a refusal until it takes effect (`withdraw-refusal`, allowed during a hold), and may take a refused guardian back (`accept-guardian`): by its own act, only one who signed a new acceptance after the refusal took effect, never while a recovery stands; the new copy holds every epoch. The agent's own secrets come from a root of their own, never copied out: a copy of the data key reads the store and cannot sign as the agent. **A guardian newly in the position (proposed by Plone's personal AI, approved by Plone, 2026-11-15; built).** Another person who takes the position up over a log that holds a past stands in a term (`NEWCOMER_TERM_MS`, counted while the loop runs, from the cycle that met `guardian:term`) before the past is opened to it: a `taking-up` record and a new epoch at once; a copy of the key from that epoch on; a reading from that record on; no altering; a stream of backup parts of its own from that record on, the whole backup staying with the other holders or in trust; a recovery order only to a restore point made since. A `settled` record ends the term; a refusal within it means the past was never opened. `runtime/newcomer.test.ts` holds the cases. The guardian's window (§11) is a named limit, not a hole to patch: add no mechanism for it. The daemon tells the agent (`guardian:window`: at the window's opening and at each start that finds it open, never into cycle-0, never each cycle, no counsel), and `checkConformance` describes it in `guardianWindow` without judging (`conformance/window.ts`, `runtime/window.test.ts`).

---

## The host in code

(`CONTEXT.md` §5.) `dil-core` builds **none** of the host's components, and holds the **whole** law of how data moves through them.

- Store and channels are the host's; the model is the mind's (below). A deployment builds and chooses them; dil-core does not dictate, replace, or wrap-and-substitute any of them.
- The mechanism runs where data **flows through** those components:
  - data on its way into the store passes the **tagging-gate** first;
  - the stream from the mind's command to action passes the **agency-gate** (INV-6) and the **appraisal step** (INV-8, under the cycle's context);
  - every mismatch lays down an `[event]`.
- The host provides a **declaration** ("my store is here, my IO is this channel"); the mind says where its model is reached. This is the host stating itself, not an adapter between two systems.

---

## Precondition gate — checked before the loop starts

(`CONTEXT.md` §6; protocol §4.) Before the loop starts, the host is checked against the conditions the protocol sets for it. If the host does not qualify → **clean non-start**, report the reason, do nothing further. Not a half-running degraded DIL.

These are **static** checks, all answerable before the loop runs:
- **E1 — Differentiability** (a boundary for internal/external).
- **E2 — Interaction** (the region can return *anything at all*; threshold: at least one return other than silence. This checks the **host**, not the presence of an Other. *Resistance* — a return failing to match expectation — is a phenomenon of the running loop, **not** a host condition; do not conflate them).
- **E3 — Temporal accumulation** (state held across cycles).
- **E4 — Observable projection** (every action leaves an externally readable trace).
- **P(a)** emission, **P(b)** = E3 restated for bootstrap, **P(c)** no self-wipe-on-mismatch.

Writable **before** the core, since it only reads the host and answers yes/no.

---

## Do NOT invent the deferred constants (DECIDE@IMPL)

The protocol leaves constants open **on purpose** (protocol §12). Filling them with invented numbers is the one thing the project forbids — intellectual honesty over the appearance of completeness. The implementer fills each **for the concrete environment** and **declares the choice**.

Left open: concrete representations of the data types; all numeric thresholds (sufficient-recurrence, stability, history window); the Mode-A anchor kind/identity; the reflection read-in mechanism; store representation/index, private vs shared; depth of the `[event]` context anchor; GLOB-MOD's representation and update law; the building of situations in `simulated` (tag H — how many per cycle, and the fit-against-store measure, never a scored standard — INV-8). And, since v0.4.0: whether a datum's entering content is held in the record or under a content address; the cipher and format of the store's encryption; the form of an archived stretch of the log, its compression, and where it lies; the number of events between commits, which restore points are retained, and how often a full copy of `[data]` is kept; how much one read of `[event]` scans; and the terms and waits of tag B: of a hold, after which a refusal of the guardian takes effect, that a guardian newly in the position stands, the wait of an expectation whose builder names none, the wait for word that what the agent asked for was provided, and the wait for the answer of one named a delegate. Each one this codebase fills is declared in a `decisions.ts` and in the log's manifest (a test in `runtime/manifest.test.ts` holds every declared name to it). Where a deployment sets one otherwise (`DaemonDeps.commitEvery`, `syncCadence`, `segments`; the options of T2, T5 and T7; T5's rule, declared by the law it names — `namedRule`, `T5Options.law`, the mind by its model's `name`, and a rule left unnamed said to be one; the field's carry; the diversity monitor), the manifest carries the value in effect and names it under `overridden` beside what was declared, and each `gap` record carries the values its start runs under (`inEffect`). CONTEXT §8 and protocol §12 hold the full list.

A step that needs one of these is **not** a gap to guess — it is a `DECIDE@IMPL` to declare. If you cannot proceed without a constant, ask; do not fabricate one.

---

## Coding Rules

- **The core in `src/` is written in TypeScript, so that one command checks all of it. Models and bridges may be written in any language, as long as they run inside the host, are held to their digest, and every exchange with them is recorded** (Plone, 2026-12-23). This replaces "TypeScript only", which stood from the first commit with no reason written down. What a deployment gives in another language is reached through a JavaScript module (`loadModel`; GUIDE.md, *Before you choose a model*); a way to ask a program that stays running, and a digest that covers its runtime and libraries, are not built, and wait for the bridges
- A model carried in `src/mind/models/` is held to its digest, so it is carried as it is: no code imports it, and it is never edited. A better one is another file with another number
- No `any` types without explicit justification
- No `@ts-nocheck`
- Keep files under ~300 LOC where possible
- Functions over classes — prefer plain objects and functions (especially: do **not** reach for an OO `Self` class — there is no self to instantiate)
- No telemetry, no external calls beyond what the host declaration permits
- Every numeric/representational choice must be traceable to a declared `DECIDE@IMPL`, never hardcoded silently

---

## Build & Test Commands

```bash
pnpm install          # install dependencies
npx tsc --noEmit      # TypeScript check (must be 0 errors)
pnpm build            # compile to dist/
pnpm test             # tsc && node --test "dist/**/*.test.js"
```

Smoke tests follow the build order below — each stage is checkable before the next. The test files are authored (`src/**/*.test.ts`, run from `dist/` by `pnpm test`); the *checks* they must perform are fixed:

- precondition gate → a non-qualifying host declaration yields a clean non-start, not a degraded run
- invariants → a step that violates any INV is blocked (the loop halts, no work-around)
- experience store → data goes in and comes out correctly tagged; **no `[event]` record can be altered or removed**
- loop T1–T8 → a datum traverses T1→T8, its floor-tag updating to the current layer and each layer-exit recorded as a line in the `[event]` log (the path is read from `[event]`, never a tag); cycle-0 is single-threaded
- continuous run → the loop runs as a long-lived daemon with state accruing across cycles
- conformance checker → produces a real per-criterion pass/fail table (protocol §13) on the running system

---

## Build order (roadmap)

Inside-out, the causal order fixed in the protocol (Invariants → Loop → Self). Each stage stands on its own and is checkable before the next. (`CONTEXT.md` §9.)

1. **Precondition gate** — reads a host declaration, answers qualify / non-start. Writable first, independent of the core.
2. **Invariants** — the eight INV as hard guards on dummy data.
3. **Experience store** — tags, tagging-gate, `[event]` append-only/read-only, lifecycle, ResistEvent as unit, context anchor. Built before the loop because the loop writes into it.
4. **The loop T1–T8** — each layer's Input/Output/Pre/Post contract; closes the cycle (INV-1); state accrues (INV-5).
5. **Run continuously** — wire the loop as a long-lived daemon over a declared host. *The self is what now occurs.* Start clean on a minimal host you fully control before any complex existing system.
6. **Conformance checker** — reads the `[event]` log, scores the seven §13 criteria.
7. **The closed store and its keepers** (protocol v0.4.0 §9; `CONTEXT.md` §7a) — in this order: encryption at rest under the host's key; openings through the daemon (right, read key, term, one key at a time); the guardian's sealed copy of the key; the backup outside the store; recovery by order, with notice and hold; the parts that may stop, and the gap; archiving; `dil-keeper` for the side that runs off the host.

After stage 6 you have a DIL that runs and a true reading of which criteria it meets. After stage 7 its store is what v0.4.0 says: the agent's own, closed, and opened only to help.

---

## Commit Format

```
feat: short description
fix: short description
docs: short description
chore: short description
```

Co-authored commits:

```
Co-Authored-By: Claude <the model doing the work> <noreply@anthropic.com>
```

---

## Changelog

**After every commit, add an entry to `CHANGELOG.md`.**

Under the `## [Unreleased]` section (update the date if needed), add:

```
### HH:MM — type: short description
**Commit:** `<short hash>`

One or two sentences explaining what changed and why.

---
```

Keep entries newest-first within each date section.

---

## What NOT to do

- Do not make DIL control the mind, its model, IO, or store, or respond to the world. (The agent acts; DIL is the condition.)
- Do not make the thinking the host's. The host carries no self and contributes no self (DIL-en-v11 §2); the thinking is the mind's, and the model is its engine. (That it runs inside the host, protocol §9, does not make it the host's.)
- Do not write a `Self` class, module, or file. Do not implement "self-relocalization" as a feature — it is a consequence of INV-5 + continuity.
- Do not design DIL as a library the host calls, or a "run then exit" process. It is a continuously-running daemon.
- Do not build adapters/ports the host must conform to. The host declares; DIL threads through.
- Do not replace, rewrite, or wrap-substitute any host component.
- Do not build goal-seeking, will, or self-directed reaching into the agent.
- Do not invent a `DECIDE@IMPL` constant to make something look complete. Declare it, or ask.
- Do not build a parallel trace/audit channel — the `[event]` log is the trace.
- Do not allow any `[event]` record to be altered or removed after it is written.
- Do not collapse the meaning-channel (up) and the modulatory field (down) into one channel.
- Do not emit an internal claim of measured self-continuity.
- Do not add dependencies without asking first.

---

## The one sentence to keep

> `dil-core` is the standard of an agent, host included: it does not build the host, and it holds the whole law by which data moves through it; run that law continuously and a self appears; the agent — host plus that self — is what acts. The law is **never the actor**.
