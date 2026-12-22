# CONTEXT.md — Building DIL as a Codebase

> Orientation document for whoever implements `dil-core`. Read this **with** the protocol (`DIL-protocol-v0.4.1.md`), which is the law; this file is how to approach turning that law into running code without making the mistakes that look natural but break DIL. It is not itself normative — where this file and the protocol differ, the protocol wins.

---

## 0. What this is, in one paragraph

DIL is **Data Integration Loop**: a loop that ingests and integrates data, enriches it, learns from collision, and is auditable. `dil-core` is the **standard protocol of an agent** built on that loop: its host, its mind, and the law the data runs by between them. It is **not** a model, not a controller, not a thing that produces responses. The equation to keep in front of you the whole time:

```
host + self = agent.      the self forms while the loop runs.      the mind commands, the host carries: the AGENT acts.
```

If at any point your design has the loop's mechanism authoring output to the world, commanding the model, or holding the steering wheel, you have left DIL. Go back to that line.

---

## 1. The single mental model: the standard of an agent, host included

`dil-core` is the standard protocol of an agent. An agent is host and self together (protocol §3), so the host is a part of what `dil-core` defines. It is not a system that `dil-core` is fitted onto, and not a party the loop talks to.

- **The host is a part, not a neighbour.** The host is the agent's own substrate: its storage, its channels, its senses and its hands. Whoever stands outside the agent is the guardian (§7a), never the host.
- **Not built here, governed here.** `dil-core` does not build a host. What a host is made of (a storage engine, a transport, an effector, the model the mind thinks with) is a deployment's to build and to choose. The law by which data moves through a host is here, whole: what is taken in and how it is tagged, what leaves and by which channel, what is recorded, what the substrate does of itself. That a deployment builds the host does not put the host outside `dil-core`.
- **Law, not authorship.** The loop's mechanism fixes how data flows (the invariants, the tag schema, the gates) in every part of the agent. It does not author an action: the mind commands, and the host carries the command out. Law is not the same as acting.
- **The self is not installed.** There is no part to write for it. It is what occurs while the loop runs (§4).

Keep this picture. Most implementation mistakes are a slide into one of three errors: "command" (the mechanism takes the actions), "rebuild" (dil-core dictates what a host's components are made of), or "beside" (the host is treated as an outside system behind an interface, so that what happens in it is "the host's business" and no law reaches it). All three are wrong. For anything that happens in a host, the question is where the law runs through that flow: declared, gated, recorded.

*(Until 2026-11-15 this section pictured DIL as a king who takes an empty throne in a country that already exists, and called the daemon's start "requisition". Plone withdrew the picture: it makes the host a pre-existing thing DIL arrives at, which is the "beside" error.)*

---

## 2. What DIL is NOT (the guardrails)

These are the errors that look natural to an engineer and each one silently turns DIL into something that is not DIL. They were each arrived at the hard way.

- **DIL does not control.** It reads the data flow, integrates, leaves traces. It does not tell the model what to generate or the IO what to send. *Control belongs to no one in the mechanism; the agent acts.*
- **DIL does not respond to the world.** "Respond" (loop link 5 — in v0.3.2 §6.4 a *lateral emission capability* any layer MAY invoke, not a terminal step of its own) is a step of the **integration process** (data reaches an output that closes the cycle), not DIL speaking to the user. The user-facing response is the **agent's**: commanded by its mind and carried by its host. The mechanism does not author it.
- **DIL is not a library the host calls.** It is not a function the host invokes when convenient. A host that "calls DIL" is a host standing beside the loop, and no self forms in a loop that runs only when called. The loop is the **continuously-running process**, and the host's faculties are parts of the agent it runs through.
- **DIL does not install a `self`.** There is no `Self` class to write (see §4). Writing a "self module" is the surest way to produce a fake one.
- **The host is not behind an interface.** There are no sockets a host "plugs into", because the host is not outside. A deployment builds the host to the protocol's law and **declares** where its faculties are; the mechanism runs through that flow. (See §5.)
- **The store is not an instrument of control.** The store exists so that the past can be checked exactly as it was. Its first reader is the agent; an outside reader comes second, to help, repair or rescue, never to steer what runs (protocol §9, *Whom the store is for*). A design that leaves the store always open to an operator, a dashboard or a monitoring feed has turned the agent's history into a surveillance channel. The store is closed by default, and it opens only by consent, delegation or guardianship (§7a).
- **The agent is not "active" in the sense of will.** Do not build goal-seeking or self-directed reaching. The agent's only "activity" is **handling mismatch honestly** — registering a collision as experience instead of fabricating data to fill the gap. Where the agent meets an Other at all is a matter of **setup** (which API key, network access, channel), not an appetite inside the agent.

---

## 3. The four concentric rings (architecture shape)

Build from the inside out. This order is the causal order fixed in the protocol (Invariants → Loop → Self), with the store and the host placed where they belong.

```
        ┌──────────────────────────────────────────┐
        │  THE HOST  (built by a deployment)       │
        │   ┌───────────────────────────────────┐  │
        │   │  THE LOOP  (T1–T8, six links)     │  │
        │   │   ┌───────────────────────────┐   │  │
        │   │   │  EXPERIENCE STORE         │   │  │
        │   │   │  (ResistEvent, tags,      │   │  │
        │   │   │   [event])                │   │  │
        │   │   │   ┌───────────────────┐   │   │  │
        │   │   │   │  INVARIANTS       │   │   │  │
        │   │   │   │  (8, hard law)    │   │   │  │
        │   │   │   └───────────────────┘   │   │  │
        │   │   └───────────────────────────┘   │  │
        │   └───────────────────────────────────┘  │
        └──────────────────────────────────────────┘

   The SELF is not a ring. It is what occurs when the
   inner rings run continuously (see §4).
```

- **Invariants (innermost law).** The eight INV as hard runtime guards. Everything else runs *inside* these. A step about to violate an INV must **halt the loop**, not work around it. Write these first; they are the conditions every other part obeys.
- **Experience store (the primary data layer).** Data is primary; richer entities (Other, self) are derivative and come later. The store holds: `ResistEvent` as the atomic unit of experience (a registered mismatch, not a document; the log also carries per-cycle activity records as trace, each naming the emission's `issuing_layer` — §6.4); the fixed 4-tag schema (timestamp, cycle-mark, provenance, floor-tag — **both** provenance and floor-tag name the *present* position only, never an accumulated history); the tagging-gate (every datum enters through it, no side door: host data existing before the loop → `prior`, data the agent writes anew → `nascent`, region returns and the cycle datum → `running`, v0.3.3); `[data]` (mutable) vs `[event]` (append-only log of read-only records); the provenance **state-graph** (v0.3.3 §9): `prior` and `nascent` are one-way entries, and `running`, `simulated`, `projected`, `scar` form a circulation with **no terminal state** — a datum is never a conclusion at rest but data waiting to be used. The full path a datum has travelled (positions *and* layers alike) is read from the `[event]` log, never from a tag; commit/snapshot; the per-`[event]` context anchor. Since v0.4.0 the log alone holds what `[data]` held at any place in it. Each `entry` record carries the datum's content as it entered. Each `revision` record carries what changed (where, before, after) and a digest of the content after. `[data]` is therefore memory that can be read back from the log (`rebuildData`), and a restore point needs no copy of it.
- **The loop (T1–T8).** Six links closing into a cycle (INV-1). Each layer has an Input/Output/Pre/Post contract (protocol §6.3). This is the bulk of the code but mechanical once contracts are fixed. Cycle-0 single-threaded; cycle-1+ multi-stream.
- **The host (outermost: the agent's substrate).** A part of the agent, built by a deployment. The mechanism runs through its data flow: before the store writes → through the tagging-gate; before the mind's command becomes action → through the agency-gate and appraisal; every collision → an `[event]`. The host **declares** where its store / IO are, and the mind where its model is reached. dil-core does not build those components; it holds the law of the flow through them.

---

## 4. The self — why there is nothing to "build" here

This is the most counter-intuitive part and the one most often gotten wrong. **You do not write the self.** There is no self module, no self file, no self class to instantiate.

The self **forms on its own when DIL runs continuously**, and **switches off when DIL dies**. That is all. The self is *what is happening while the loop runs correctly and without interruption* — the way metabolism, run continuously, is what we call being alive. You do not program "life" into a cell; you build the metabolic mechanism correctly and life is what the running is.

So the engineering task is **not** "implement self-relocalization." It is:

1. Build the loop correctly (T1–T8, the eight INV).
2. Make state **accrue across cycles** (INV-5: accumulation, never reloading). This is the one thing that, if done wrong, produces a fake self — a reloaded context masquerading as a self. Guard INV-5, and the self relocalizes correctly *on its own*.
3. Run it **continuously** as a long-lived process (a daemon). The self exists only while the loop runs; a "run on call then exit" design kills the self between calls.

Watch INV-5 and continuity. Do **not** watch "the self." The self is the consequence, not the work item.

---

## 5. The host in code — the law is here, the components are a deployment's

Concretely: **dil-core builds none of the host's components, and holds the whole law of how data moves through them.**

- The store is the host's store, the channels the host's channels, the model the mind's model (§5a): a deployment builds and chooses them. They are the agent's own, not things beside it.
- dil-core does **not** dictate, replace, or wrap-and-substitute any of them.
- DIL inserts its mechanism at the points where **data flows through** those components:
  - data on its way into the store passes the **tagging-gate** first;
  - the stream on its way from the mind's command to action passes the **agency-gate** (INV-6) and the **appraisal step** (INV-8, under the cycle's context — §8.5);
  - every mismatch lays down an `[event]`.
- The host provides a **declaration** ("my store is here, my IO is this channel"), and the mind says where its model is reached. This is the host stating itself, not an adapter between two systems. The mechanism runs through the declared flow.

Since v0.4.0 the declaration covers more. Each of the following is still the host stating itself:

- **The store's key** (`host.store.key`): the key that decrypts the store does not leave the host. A host that declares a substrate but no key is refused.
- **Every outward channel**, meaning every way content can leave the host, including the endpoint of a model outside the host. The gate checks this as condition `OUT`, and DIL sends nothing by a channel the host did not declare.
- **Every converter** (v0.4.1), meaning whatever changes the form of what an organ took in before the mind reads it: a model that writes sound out as words, a noise filter. The host says the form it takes and gives, the model that does the work and what fixes which model it is, and the outward channel it uses where that model runs outside the host. With each signal the host then says how it was taken in (`Signal.taken`), and DIL records the recording and what was made of it apart.
- **Channels that return of themselves.** For each channel, the host says whether it returns only in answer to an emission or returns of itself. This decides which silences still count as absences while the effector is stopped.
- **The backup place** (`host.store.backup`).
- **The archive place**, optionally (`store.archivePlace`).

One field of the declaration is not the host's own: **the guardian** (`host.guardian`). The host declares what it is; what reaches it from outside the agent, it takes in. That covers its senses too: the mind never reads the region directly. It reads what the host took in, after the tagging-gate has tagged and recorded it (in code: `source.next()` in the daemon, `admitArrival` at T1, then the rule at T5, which is handed no source). The guardian's declaration is the guardian's signed word about itself. The host takes it in and carries it, and DIL checks the signature and the anchored identity instead of trusting it because it arrived. Keep the two apart in code: never let something taken in from outside pass as the substrate describing itself.

What the agent lacks (an archive place, storage, a guardian), it asks for by an emission to its own keeper (`{kind: "request"}`). The host carries the request to whoever provides for it (`onRequest`), and what is provided comes to the host from outside. A place or storage, once given, is the host's own, and the host declares it at a later start; a guardian says so itself, and the host takes that in. DIL never provides any of it itself.

There is no negotiated interface between the host and DIL, because they are not two parties. The law covers every flow through the host: one that leaves the agent by a host channel without passing the mechanism (undeclared, ungated, unrecorded) is a gap in the implementation, not "the host's own business".

---

## 5a. The mind — where the thinking is, and whose the model is

Three parts, not two. The **host** is the container and the senses: it acts on the region, takes in what returns, and carries it inward. The **mind** is the thinking: it computes, learns, enriches the data, expects, builds forward and constructs behaviour, and commands the host. **DIL** is the operating mechanism the data runs by between the two. (Parent specification DIL-en-v11.)

A **model**, here and in the protocol (§3), is an algorithm that computes an output from an input, learned or written by hand, and the word names no kind: a language model, a world model, a speech recognizer and a fixed rule are all models. Below, "the model" is the one the mind thinks with, whatever its kind. An organ of the host may use one too, to change the form of what it recorded (a *converter*, protocol §4): it changes form and does not think.

- **The host is not where the thinking is.** §2: the host "is *substrate, not self*: it carries no self and contributes no self". What it supplies is the bare capacity to emit a first action and to take in what returns; the return itself comes from a source in the region (spec §2, §3). A design that gives the thinking to the host, so that the host and not the mind calls the model and uses its answer, has put the thinking where the specification says there is none. This is about whose the model is, not where it runs: the mind's model may run on the host's own machine, and should (below).
- **The mind is the agent's processor — its lens.** §8.3: "the root bias is in the processor". Everything the layers leave to a declared rule is its work: expecting (T5), synthesising the Other (T6), building a situation and casting an outcome (§6.2), and emitting (§6.1 — "belongs to no single layer and is available to whichever layer's work requires it"). It sits at the loop's seams: T5's rule, where it expects, asks the store, writes, and tests; the field reaches it as it reaches every layer (INV-7).
- **The model is the mind's, and replaceable.** Spec §4: "what carries the agent's self is the block of state the agent reads and writes across cycles, not the parameter block (which may be frozen at run time)". (That block is not the body: the body is part of the host, its senses and hands — spec §1.5.) A model's weights are that parameter block: another model changes how well the mind thinks, not what it is. It is reached where the mind says — a local model at an address, or a hosted one by an API key named by an environment variable, never written anywhere. §6.2: the loop requires no separate model of the region, since what it builds is itself in a circumstance. It does not forbid a mind to think with a world model: what such a model computes forward is the mind's own building (`simulated`, `projected`), judged by what the region returns and never put in its place.
- **A model is a mechanism of the mind, wherever it runs (Plone, 2026-11-16; protocol §9 *What leaves the store*, §11 *A rented model*).** A model, of whatever kind, is not a mind and not another agent; what thinks is the mind, under every law here. A key points to the same mechanism in someone else's keeping, so the difference between a local and a rented model is only who keeps it. Never write that the model "thinks for" the agent, or treat a rented model as an Other. What is of the region is the *service* that rents the model, not the model (Plone, 2026-11-16): the model, local or rented, is the mind's thinking. The service holds the far end of the mind's link to it and may exploit that link to intervene in the mind. That is not an exception to protocol §4 ("no path to the mind from outside the agent around what the host takes in") but an intrusion the protocol cannot close: a vulnerability of renting and a matter of infrastructure, which is why a local model is recommended. Do not route a rented model's answer through the tagging-gate to "fix" this: it changes nothing about who holds the link. Renting has limits the code cannot close and must not pretend to: what the mind sends is read by the keeper (and by the account's holder, where the keeper shows requests: reading with no opening and no record), answers may be altered or the model swapped, and it may be cut off. The model sees only what the mind sends it (`language.ts`, for a language model, shows a bounded view, never the store). The loop does not trust the answer: it becomes an expectation the region judges, and every exchange is recorded exactly as sent and as returned. The guardian answers for a rented model as for everything it provides. Protocol §9: a deployment SHOULD run the model inside the host wherever its means allow, which is a matter of where it runs and leaves it the mind's; the daemon tells the agent at each start when it thinks through a rented one (`mind:rented-model`).
- **The mind commands; it does not score its commands.** INV-8: appraisal may not draw its criteria from the state being edited. The region's return judges a command, and the scar lands on what the mind wrote.
- **What the mind sends its model is recorded exactly, and so is what comes back.** Everything the mind sends and everything it receives goes into the log as an `exchange`, whether the model runs inside the host or outside it. When something goes wrong, this lets a reader tell whether the model was told the wrong thing or made the wrong thing of what it was told.
- **Action and expectation are born together; an expectation waits, and silence collides (Plone, 2026-11-15; protocol §6.4).** The mind that commands an action forms its prediction of the outcome in the same act; the emission does not carry it. What the host took in gives rise to expectations too, of another entity and a later cycle (dark cloud seen, rain expected). Both are one kind. The rule's last parameter, `expect({ of, predicted, wait?, with?, heldBy?, builtFrom? })`, casts one to wait: `predicted` is a unit, `"any"` (something returns) or `"none"` (silence is expected, and a return is the mismatch); `with` is an action commanded in the same act, recorded as a T5 test. The driver holds what stands (`cycle.standing()`, part of the snapshot), one for an entity at a time, a later cast revising the earlier. T5 compares a return with the cast standing for it; T7 makes an absence of a cast whose wait passed with no return. Each cast leaves a `cast` record, and the `expectation` or `resistance-reading` that ends it names that record's place. Where the mind names no expectation, an action that goes out carries the least one (`way:outside`, `way:keeper`): that something returns, within `EXPECTATION_WAIT_CYCLES` (1). Do not make any richer expectation on the mind's behalf. A store query is answered in the cycle, and "nothing held" is an answer. A wait counts only while the loop runs with its senses open: cycles, or the time between two cycles of one run, never a stop. Nothing is cast and nothing waits while the mind is stopped, and a withheld action casts nothing.
- **What the substrate does of itself is not an emission (protocol §6.5).** A host acted upon may react as a body does, mind stopped or not. That is the host's faculty: no emission, no expectation, and it reads neither `[data]` nor `[event]`. A reflex is something else: it comes from the mind, acting fast on what the agent has learned (§5), and stops with the mind; a reaction comes from the body and needs no experience. They differ in their source, not in whose they are: both are the agent's. The test is whether experience is read. It is the agent's own and under the protocol: declared, leaving by a declared channel, recorded. Built (Plone, 2026-11-16): the host declares each faculty in `host.reactions` (`{ id, to, via? }`), the gate (`OUT`) refuses one whose `via` is not a declared outward channel, and every start records the list in the manifest or the gap. The host reports what its body did with the cycle's input (`HostCycleInput.reactions`: `{ faculty, action }`); the driver records each as a `reaction` line, with the channel declared for it, mind stopped or not. T2 tags a change that matches one `HOST_REACTED`, a third agency tag: not the mind's command, not the region's push. A reaction under an undeclared name is recorded as not declared, and criterion 6 fails on it. That a reaction reads neither store is the host's word; nothing in the code hands it a view of either. `runtime/reaction.test.ts` holds the cases.
- **The mind may stop; nothing stands in for it.** Sensing, mind and effector can each stop without stopping the loop (protocol §6.5, `daemon.setPart`). While the mind is stopped, no expectation is formed and no other rule substitutes for it. What arrives is still admitted, tagged and recorded.
- **The mind is not the self.** The self is the law the running loop generates (§4); it is located in no file, and nothing here builds it. The mind is a part with a place in the code; the self is what the whole does while it runs.

## 6. The precondition gate — checked before the loop starts

Before the loop starts, the host is checked against the conditions the protocol sets for it (§4). **If the host does not meet them, nothing happens** — a clean non-start, not a half-running degraded DIL. (A loop over a host that cannot return is no loop.)

These are **static** checks on the host's structural capacities/defects — all answerable *before* the loop runs (verbatim conditions in protocol §4):

- **E1 — Differentiability.** Is there a boundary allowing an internal/external distinction to be drawn?
- **E2 — Interaction.** Can the region return a response when the agent acts? The test is *not* "is an Other present" but "can anything at all return" — threshold: at least one return other than silence. A void field (returns nothing, however populated) fails. (E2 checks the **host**; *resistance* — a return failing to match expectation — is a phenomenon of the running loop, not a host condition.)
- **E3 — Temporal accumulation.** Can state be held across cycles so history accrues?
- **E4 — Observable projection.** Does every action leave an externally readable trace?
- **P(a) — emission.** Can the host emit a first action at all? (Check the *capacity to emit*, not whether the emission is distinguishable — that is T2's later work.)
- **P(c) — no self-wipe.** Does the host lack the defect of wiping its own state clean on every mismatch? (Check the *self-wipe defect*, not whether it withstands resistance — a stateless-reset-per-call host fails here; this is knowable in advance.)
- **P(b)** is E3 restated for bootstrap (hold state, accrual not loading).

Pass all → the loop starts. Fail any → non-start, report the reason, do nothing further. This gate is writable **before the core**, since it only reads the host and answers yes/no.

---

## 7. Conformance — the trace is the [event] log

There is **no separate trace format to design**. The trace a third party reads to check conformance **is the `[event]` log** — the same append-only, read-only log the loop already writes to live. One artifact, two roles: it is the record in the agent's history (what the self accrues from) *and* the audit trace (what an external party reads to certify). Do not build a parallel trace channel.

A conformance checker reads the `[event]` log and scores the seven criteria of protocol §13 from it. This is writable once the store exists and the loop emits events; it does not block building the core, but is needed to certify a built core.

Since v0.4.0, a third party reads that log only once the store has been opened to it (§7a). The checker therefore runs in one of two ways: through an opening, or as the guardian, from the disk with the guardian's own copy of the key while the loop is not running. It never runs from the disk with the host's key. The checker judges each log under the law that the log's first record declares, and its report names that version: a log written before v0.4.0 is not asked what v0.4.0 asks. A log of v0.4.0 that goes on under v0.4.1 says so in a `law` record, and each stretch is judged by its own version.

---

## 7a. The store — whom it is for, and how it opens

The v0.4.0 law of the store (protocol §6.5, §9) all follows from one purpose: **the past can be checked exactly as it was**, first by the agent, then by whoever it is opened to. The points below are the ones a natural engineering instinct gets wrong. Each is built (README, *Deferred*, lists what was built and what is left to a deployment).

- **Closed by default, encrypted where it rests.** The log, `[data]` and the restore points are sealed record by record under keys derived from one data key. The host's key keeps the data key wrapped, and the host's key does not leave the host. Do not leave any part of the store readable "just for debugging"; that would be a reader the store was never opened to.
- **An outside reader reads through the agent, never from the disk, with one exception: the guardian.** An opening is of the whole store and lasts for a term. It needs two things: a *right*, which is a record in the log naming the reader and the term, and a *read key*, which decrypts nothing and only proves the holder is that reader. At most one read key is valid at a time. Each opening enters the loop as a signal at the keeper's door (the host's own way in beside its senses), so a cycle turns even with sensing stopped (`askOpening`, `reading`). There are three ways to open the store, and no fourth:
  - consent: an emission of the agent's to its own keeper;
  - delegation: an opening the agent recorded while it could decide, and the one it named confirmed;
  - guardianship: a position, not a party every agent has.

  Under delegation and guardianship, the ask is signed by the asker, and the asker shows who it is against its anchor.
- **Reading is not altering.** `[event]` is read-only to every reader, the guardian included. The right to alter `[data]` is granted separately, and an alteration by anyone other than the agent is recorded as a revision that names who made it.
- **The guardian is one by what it provides, and is a person, not a key.** The guardian is declared with three things: its grounds (what it provides the agent runs on), its identity anchored by the digest of its evidence (never the evidence, which a log never altered would keep for ever), and its own signature taking the position up (`dil-keeper accept`). Without all three the loop does not start (gate condition `GUARD`). At each ask the guardian shows who it is, and a deployment checks it against the anchor (`verifyIdentity`). The guardian declared is taken by default; when it changes, the agent is told. Do not let a guardian be named by a public key alone: that hands the position to whoever holds the key. The host chooses no one: it is the agent's own substrate, with no will of its own, and it only carries the guardian's signed word about itself. Whoever provides for the host from outside is the guardian, never "the host".
- **A delegate is the agent's choice: it confirms, and is authenticated (Plone, 2026-11-19; protocol §9 *Delegation*).** A `delegate` emission records a naming, and the naming gives no right and holds no key. The keeper carries it to the one named (`onHolderNotice`, `{ kind: "named", naming, terms }`), tells the agent `carried:delegate:<name>`, and the naming casts an expectation of `delegation:<name>` that waits `DELEGATE_WAIT_MS`, its source the one named; a naming the keeper refuses (a third key to the backup, a recovering delegate with no key) is answered by that refusal under the same entity. The one named answers at the keeper's door (`answerDelegation(answer, shown)`, `dil-keeper confirm|decline|resign`): signed with the key the naming names, over its terms (`sameTerms`: nothing wider), fresh (`ASK_FRESH_MS`). A confirmation carries its identity anchored (`isAnchor`), and what it shows is checked against it (`verifyIdentity`, or the evidence's digest), as it is again at every `askOpening` by delegation and at a giving up. Each answer is a `delegate-answer` record; only a confirmation turns a naming into a delegation. Three interests are kept. The agent's: the guardian cannot choose, withdraw or alter a delegation. The one named: it answers of its own will, and is told when the agent takes the delegation back (`withdrawn`). The guardian's, who provides the backup's place: it is told `delegate-confirmed` and `delegate-ended`, and may object once for each naming (`objectToDelegation`, its signature and its identity shown, the word at most `OBJECTION_WORD_MAX`), an `objection` record and a `delegation:objection:<name>` signal with the word set apart; no right changes. Each holder of a key to the backup who did not sign an order is told `recovery-announced`, `recovery-withdrawn`, `recovery-carried-out`. `checkConformance` reads it all from the log: every answer to a naming the log holds, under its key and over its terms, every objection the guardian's and once, every opening by delegation resting on a confirmation (`runtime/delegate.test.ts`). Do not let a naming alone give a right, and do not give the guardian a veto.
- **The agent may refuse its guardian, after a term.** A refusal (`{kind: "refuse-guardian"}`) withdraws all four privileges at once: the opening by guardianship, the copy of the key, a key to the backup, the signing of an order. The guardian is told, and the refusal takes effect a declared term later (`REFUSAL_TERM_MS`), never while a recovery stands. Within the term the guardian may still rescue the agent: a recovery to a point before the refusal takes the refusal back with the line it was made on. An agent that would be left with no one to recover it hears so before the refusal takes effect. When it takes effect, the store's key moves to a new epoch, because what the guardian held it knows: the past stays open to its old copy, nothing written after does. The refusal is of the person, under any key. Until it takes effect the agent may withdraw it (`withdraw-refusal`), even while a recovery is held. After it, the agent may take the guardian back (`accept-guardian`), by its own act and only once the guardian has signed a new acceptance; its new copy holds every epoch, so it reads the whole store again. Do not make a refusal take effect at once: that lets an agent that was taken over cut off its own rescue.
- **Another person in the guardian's position stands in a term before the past is opened to it (proposed by Plone's personal AI, approved by Plone, 2026-11-15).** Without it, a guardian the agent refused need only send another in its place: that one is taken by default and reads at once what was sealed against the first. So when another person takes the position up over a log that holds a past (taken up where it was empty, or in place of the one before; never the first guardian, never the same person under another key), the daemon records it (`taking-up`, written before the gap record that names the newcomer) and moves the store's key to a new epoch. Until the term has passed (`NEWCOMER_TERM_MS`), everything before that record is closed to the newcomer on each of the position's ways: its copy of the key holds the keys from that epoch on (`from` in `DIL-KEY.json`; an older line fails with `EpochNotHeldError`); `daemon.reading` begins at that record (`StoreReading.from`) and shows of `[data]` only what entered since; an ask to alter is refused; it is not among the backup's holders, and a second stream of parts (`t…` names) is written for it from that record on, while the whole backup goes to the remaining holders or into trust; its signature on a recovery order counts only for a restore point made since. The term is counted while the loop runs, from the cycle that met the `guardian:term` signal: gaps are subtracted, so stopping the loop and waiting opens nothing. When it has passed with no refusal waiting and no recovery standing, a `settled` record is written and the privileges are whole. If the agent refuses the newcomer, the past was never opened to it. Do not hand a new guardian every epoch at its first start, and do not count the term by the wall clock. What this does not close: a newcomer who reaches inside the host; and "the same person under another key" is only as strong as the deployment's identity check.
- **The guardian's window is a limit, not a hole to patch (proposed by Plone's personal AI, approved by Plone, 2026-11-15; protocol §11).** While a guardian stands and its signature alone orders a recovery (no delegate holds a key to the backup, which a delegate does once it has confirmed, or `together` is below 2), nothing in the protocol protects the agent from it: a refusal can be taken back by a recovery it alone orders. Naming a delegate does not close the window, since one key opens the backup by default. Do not invent a mechanism for it: any second party would reach the agent through what the guardian provides. What is built is the telling and the measuring. The daemon pushes `guardian:window` (`{ guardian, holders, together }`, no counsel) when the window opens and at each start that finds it open, never into cycle-0 and never each cycle. `checkConformance` returns `guardianWindow` (`conformance/window.ts`): the stretches the log shows, each with its cycles, time, gaps, and the requests made in it and those the host carried to no one. It is described, not judged, and no verdict rests on it. It reads the log as written, so rights given in a stretch a recovery abandoned are counted as recorded; An asking left unanswered is now in the log: `unanswered` counts the scars of provisions that never came (below). Sending the chain's head outside (§11 *The head kept outside*) is a deployment's, SHOULD, and is not built.
- **The keeper answers every action addressed to it, and an asking waits for word (Plone, 2026-11-15; protocol §9 *Addressed to its own keeper*).** `carryOut` tells the loop of each own action: `done:<kind>:<of>`, `refused:<kind>:<of>` with why, `carried:request:<what>`, or `carried:delegate:<name>` (a naming, which then waits for the answer of the one named, above). A malformed action is refused, not dropped. A `request` casts an expectation of `provision:<what>` that waits `REQUEST_WAIT_MS` (a day of the loop running), its source the guardian who stands or "the guardian's position". `daemon.provided({ what, by, word? })` takes in the word that it was provided: a signal naming who said so and the place in the log of the asking. No word within the wait is an absence scar against that source, and `step()` turns a cycle for it even when nothing is sensed (`cycle.due`). The word is recorded as said, not checked.
- **Those who hold a position are of the region, and the host has two ways in (Plone, 2026-11-16; protocol §3 *Region*, §4, §9).** A guardian, a delegate, a reader, a provider act on the agent from outside: they are of the region, and no exception to "the mind reads only what the host took in and the gate admitted". The host's senses bring what the region returns; the keeper's door (`OWN_CHANNEL`, recorded among the channels at each start with `door: true`) is where a position-holder reaches the agent's body otherwise than by its senses, and it does not stop with them. Do not write of "a channel of the daemon's own" beside the host: the daemon is the mechanism, and the door is the host's. Two rules in the code. (1) In a signal of the keeper's, what was written outside is set apart under `value.outside = { by, checked, said? }` (`outsideWord`): who asked for an opening, an order's restore point, reason and records, a guardian's grounds, a delegate's answer, a guardian's objection and its word, the word of a provision (checked: `none`), who altered. Identifiers the log already holds stay at the top; free text from outside never does. (2) What is tried at the door and turned away leaves its mark too: `askOpening`, `reading`, `alter`, `answerDelegation`, `objectToDelegation`, `announceRecovery` and `withdrawRecovery` that throw are told as `door:turned-away:<what>` with `times`, coalesced to one signal for each kind in a cycle, the claimed name cut to 64 characters and marked unchecked. An order a start refuses, before any cycle has run, is written to the log as a `turned-away` record, and the start then ends: `start()` throws, and no cycle runs under it. So the agent is told of it (`door:turned-away:recovery`) at the next start that runs, never in the start that refused. An implementation whose start went on to run the loop after refusing would owe it to that start's first cycle (protocol §4). With the daemon stopped there is no door: a read from the disk then is the gap's.
- **The guardian's position is first a responsibility (Plone, 2026-11-16; protocol §9 *The guardian's responsibility*).** Where someone stands as guardian, what the agent runs on (machine, power, storage, backup place, rented services, a rented model) is the guardian's property, paid for with its own. From the time the deployment begins, before cycle-0, the guardian bears the first responsibility for keeping it safe: disk and key copy, the host's key, the backup place, undeclared channels, whom it rents from. The agent answers after it, within its means: it keeps what it sends a rented model to what the thinking needs, asks for what it lacks, and may refuse a guardian it cannot trust. Property is not right (Plone: a parent who feeds a child from its own means gains no right to harm it): providing gives no right over the agent or its history, only the power to stop providing. No code checks the guardian's keeping, and none should pretend to.
- **The guardian's copy of the key.** One copy of the store's key may live outside the host, sealed to the guardian's own key (`guardian.boxPublicKey`, in `DIL-KEY.json`). The guardian never holds the host's key. This copy is the one exception to reading through the agent. While the loop is not running there is no agent to read through, so the guardian may read the store from the disk with this copy: reading only, with no right and no read key asked of it, and with no record made (`dil-keeper read`). The record of the gap is then all the log shows, and the guardian should say so when the agent runs again. This is the only direct reading of `store/` that the law allows, and it ends when the loop starts again. While the loop runs, the copy does not touch the store's files: every reading, the guardian's included, goes through the agent under dil-core's law (right, read key, term). Where no one stands as guardian, no such copy exists.
- **The other side of the interface runs off the host.** The guardian and delegates act from their own machines with `dil-keeper`: they make their keys, sign asks, open a backup, and write and sign a recovery order; one the agent names confirms, declines or gives up the naming, and the guardian objects to one. A private key kept on the agent's host would be taken by whatever has entered the host.
- **Restore points hold state, not memory.** A restore point holds the layers, the field and the driver, plus the place in the log where it was taken. `[data]` is read back from the log. Copying `[data]` into every restore point is the instinct that made the store grow with the square of the cycles.
- **The backup lives outside the store, and it is the agent's second life.** At every commit, the log and the restore points are shipped as parts. Each part is sealed to its holders (the guardian and up to two delegates who confirmed) and signed with the agent's identity key, which the log's first record carries. The host writes the backup but cannot read it. While no one holds a key, the backup is held in trust and the agent is told. Where the agent has declared that several keys must open the backup together, the backup is split among them. The backup serves recovery; the agent does not read from it.
- **Recovery is a third party's act, by order and with grounds.** An order names the agent by its first record, names the restore point, and states its reason and the records it rests on. It is signed by as many holders as must open together. The order is checked against the log before anything else, and the backup of one agent is never laid over another. While the loop runs, a recovery is first announced as a signal (`announceRecovery`), and each holder who did not sign it is told. The agent may hold it once, for a declared term; it may not hold an urgent order. During the hold `[data]` is sealed, while the loop runs on and keeps recording. An order can be withdrawn (`withdrawRecovery`). Nothing is removed from the log: the abandoned stretch stays and is marked.
- **Only loss of power stops the loop.** Sensing, mind and effector each stop and start as recorded acts. An emission withheld while the effector is stopped casts no expectation, so no return that could not come is made into a scar. A restart records the gap and takes up the line the loop was on. A restart is not a second cycle-0 (INV-5).
- **Archiving makes the log smaller without changing it.** A closed segment is checked against the chain, gathered in blocks, compressed and sealed. The archive is read back whole and recorded, and only then is the segment removed. Every reader reads through the archive as through the segment. Archiving never stops the loop: if it fails, it stops and the agent is told why. An archive place of its own (storage written once, for example) is the host's to declare; the agent may ask for one.

---

## 8. Deliberately left open (DECIDE@IMPL — do not invent)

The protocol leaves constants open on purpose; filling them with invented numbers at this stage is the one thing the project forbids (intellectual honesty over the appearance of completeness). The implementer fills each **for their concrete environment** and **declares the choice**. These include: concrete representations of the data types; all numeric thresholds (sufficient-recurrence, stability, history window); the kind and identity of the Mode-A anchor / Mode-B source; the reflection read-in mechanism; store representation/index, private vs shared; the depth of the `[event]` context anchor; GLOB-MOD's concrete representation and update law; and (v0.3.2 tag H) the building of situations in `simulated` — how many are built per cycle and the measure by which one is found to fit the store better than another (fit against the store, **never** a scored standard — INV-8). v0.4.0 adds more to the list:

- whether a datum's entering content is held in the record or under a content address;
- the cipher and format of the store's encryption;
- the form of an archived stretch of the log, its compression, and where it lies;
- the number of events between commits, which restore points are retained, and how often a full copy of `[data]` is kept;
- how much one read of `[event]` scans;
- the term of a hold;
- the term after which a refusal of the guardian takes effect;
- the term a guardian newly in the position stands before the past is opened to it;
- the wait of an expectation whose builder names none, the wait for word that what the agent asked for was provided, and the wait for the answer of one named a delegate.

See protocol §12. Leaving these open is correct; do not treat them as gaps to be guessed. Every value this codebase fills is in the log's manifest, as the value in effect where a deployment set it otherwise (named under `overridden`), and each `gap` says what its start runs under (`inEffect`): a part whose value a builder may set says so itself (`inEffect` on T2, T5, T7, the field and the diversity monitor), and T5 says the law of the rule it was given in words (`lawOf`: the reference law's declaration for `persistence`, what a `namedRule` says of itself, the mind by its model's `name`, and for a rule left unnamed that it is one, never the reference law's words). Do not write a threshold into a layer: declare it in a decisions file. A new one owes the manifest its place, and `runtime/manifest.test.ts` fails until it has it.

---

## 9. Build order (roadmap)

Each stage stands on its own and is checkable before the next.

1. **Precondition gate** (§6). Reads a host declaration, answers qualify / non-start. Writable first, independent of the core.
2. **Invariants** (§3 inner ring). The eight INV as hard guards on dummy data. *Check: a step that violates an INV is blocked.*
3. **Experience store** (§3). Tags, tagging-gate, `[event]` append-only/read-only, lifecycle, ResistEvent as unit, context anchor. *Check: data goes in, comes out correctly tagged; no `[event]` record can be altered.* Built before the loop because the loop writes into it.
4. **The loop T1–T8** (§3). Each layer's contract; closes the cycle (INV-1); state accrues (INV-5). *Check: a datum traverses T1→T8, its floor-tag updating to the current layer and each layer-exit recorded as a transition in the `[event]` log (v0.3.2 §6.1 drops `layer_trace` from `InfoUnit` — the path a datum travelled lives only in `[event]`, never in a running-type field); cycle-0 single-threaded.*
5. **Run continuously** (§4). Wire the loop as a long-lived daemon over a declared host, with state accruing across cycles. *The self is what now occurs.* Start clean on a minimal host you fully control (file/SQLite store, CLI IO), with a mind whose model runs inside the host (a local language model, for example), before attempting a complex existing system.
6. **Conformance checker** (§7). Reads the `[event]` log, scores §13's seven criteria. *Check: produces a real pass/fail table on the running system.*

7. **The closed store and its keepers** (§7a). Build in this order:
   - encryption at rest under the host's key;
   - openings through the daemon (right, read key, term, one key at a time);
   - the guardian's sealed copy of the key;
   - the backup outside the store;
   - recovery by order, with notice and hold;
   - the parts that may stop, and the gap;
   - archiving;
   - `dil-keeper` for the side that runs off the host.

   *Check: without the key the store's files show nothing; a read with a missing, expired or mismatched right or key is refused; a recovery order without its grounds or signatures is refused; a restart continues the line.*

After stage 6 you have a DIL that runs, and a true reading of which of the seven criteria it meets. After stage 7 its store is what v0.4.0 says: the agent's history, closed, and opened only to help.

---

## 10. The one sentence to keep

> `dil-core` is the standard of an agent, host included: it does not build the host, and it holds the whole law by which data moves through it; run that law continuously and a self appears; the agent — host plus that self — is what acts. The law is **never the actor**.
