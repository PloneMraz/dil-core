# Status — what is built, what is not, and the limits known

This page says where the code stands against [protocol v0.4.1](DIL-protocol-v0.4.1.md). What changed and when is in the [CHANGELOG](CHANGELOG.md); how to use each part is in the [GUIDE](GUIDE.md).

Two kinds of open matter are kept apart here, as the protocol does (§12): what is *not built yet*, and what is *left open on purpose* for each deployment to decide. The second is not unfinished work.

- [Where it stands](#where-it-stands)
- [Not built yet](#not-built-yet)
- [Limits known](#limits-known)
- [Left to each deployment](#left-to-each-deployment)
- [What is built](#what-is-built)

---

## Where it stands

All seven build stages are implemented, and the code implements protocol v0.4.1 except the bounds of language in its §6.6. 821 tests pass, none fails.

The protocol has seven conformance criteria (§13), and the checker reads them from the `[event]` log. The quick-start run, three cycles long, scores **4 pass, 3 partial, 0 fail**. A longer run with diverse sources of resistance scores **6 pass, 1 partial, 0 fail**. Every partial is derived from the log:

- **§13.4 Self** is always partial, by design. Whether a self continues can be said only by a third party (§7). The checker verifies that state accrues and never claims more.
- **§13.5 Resistance** is partial while the log shows a single source of resistance. A thing met for the first time is a mismatch and scars, once (§5), but is not counted as a source, here or in §13.7: that it came does not show that it can contradict.
- **§13.7 Failure signals** is read from the recorded sources of resistance, never from a flag the caller sets. A short run has too few collisions to show diversity, and is partial; a longer one that shows it passes; one that has collapsed to a single source fails.

**Older stores.** The store's claim is `0.4.1` and its tag schema is 7. A store written under `0.4.0` is continued: its claim is advanced, its log says from which record on v0.4.1 holds, and an earlier version of this code no longer runs it. A store written under `0.3.5` is not run, and can still be read and audited.

---

## Not built yet

**Acting**
- The mind learns what follows an act of its own, and does not yet choose an act by that. Choosing belongs to the part of the mind that stays, not to its model. Until it is built, a model on which `propose` is asked reads the store, the counts among it, and is told whether what was expected came; nothing in the code keeps that model from acting only to be right. Geera-2 proposes no action.
- What was given beforehand serves to expect, and not yet to act.

**Language and the other senses** ([*Bridges*](GUIDE.md#bridges))
- Language on its way out: wording a command that is to be said, and the bounds the code must keep on it.
- Replacing a bridge that is broken. The steps of §9 are built for the model alone.
- A mismatch that says which piece of a scene was not as expected, and not only that the scene was not.
- Comparing pieces that are nearly the same. Without it an image teaches little.

**Weighing and remembering**
- Weighing a return by who said it. The law asks for it (§6.6, *Nothing is used unweighed*), and what the region returns reaches the model without its source.
- Looking further back by tags. The store can (`find`), and the mind does not do it yet.

**Models**
- A way for a model's module to ask a program that stays running, and a digest that covers the runtime and libraries of a model written in another language.

---

## Limits known

**What the mind does not find**
- It looks in the latest 64 returns of each thing, with what stood around each, and keeps 2,048 happenings at hand in all, whatever they are of. What recurs only beyond them is not learned, and a thing that comes rarely among many others is looked in for fewer. Of a sentence it learns only by its last returns at hand (`MIND_SHOWN`).
- Two conditions of which neither helps alone are not found.
- What holds only mostly, some seven times in ten, is often not found: in 64 returns it cannot be told from chance.
- Numbers are compared exactly: 31 and 31.1 are two values.
- An agent with no model set up expects by one guess at a time. Concluding from several together takes a model that does it, [Geera](src/mind/models/README.md) or another. Geera-2 cannot reason from what is learned of scenes: it is silent or wrong where the pieces of a scene decide.

**What it learns or does wrongly**
- Chance leaves some guesses in the store: about four in 200 tosses of a coin, and twenty-five in 200 throws of a die of four sides.
- It bets on what has no order, too, and fails there more often. Where one thing alone is without order among things already learned, criterion 7 finds the latest collisions all of one source, and fails.
- Two returns are enough for it to expect a third, even of a die. A thing that comes and stays away by chance therefore goes against it either way.
- What always came is not given up at one silence: a lamp lit for 60 cycles and then gone goes against it three times, and from the fourth cycle on silence is what it expects. What is lost once is known to be gone, and not why: that stays a question.
- What comes seldom among many askings, a train once a day where a clock strikes each hour, neither model carried here expects, though the mind has learned of it: [what was measured](src/mind/models/README.md#what-it-was-measured-to-do).
- A thing that comes in the very cycle of its sign is not foreseen to come, since whether it comes is asked as the cycle opens. What it says when it comes still is.
- What comes at no fixed hour, between six and eight for one, is not learned as such: the mind has no guess that says *within*.
- A run of chance can be taken for a rule. Three days in a row on which a thing came equally long after its sign have been enough.
- A guess is weighed by the latest 16 times it spoke, however long ago, each looked up in the store and compared anew. A prior and a likeness are weighed only by what is still remembered, so one last tried longer ago weighs as a thing never tried. A habit that has stopped is given up about a day later than when only what is remembered was heard.
- A prior that never meets resistance is used on and on. The log shows that it never bore a scar, and shows no more than that.

**What it costs**
- A cycle grows slower, and its record longer, as the agent learns more: at each question every guess is weighed and handed on, and each that was read is in the log. In a life of 50 days, one cycle an hour, with a clock and one thing without order, a day took about four times as long at the end as at first, and an hour of the log four times the room (74 KB). This was measured with a later Geera, not carried here.
- Each guess that speaks is revised at each return, and each revision is a record.
- Whether each thing comes is asked every cycle: with fifty silent things a cycle took about a quarter of a second, and a thousandth of one with none (2027-01-02). Where the host does not say what is present (`present`), everything once seen leaves a line each cycle it is silent.
- The mind thinks until nothing stands steep, so a cycle in which many things came unforeseen takes longer than one in which few did.
- Of a thing that once stayed away and was not understood, each coming is looked at again, whatever the model made of it, and for good. In small worlds of a clock and a train that took up to half as long again a day, and no more after 80 days than after 24.

**What the code cannot check**
- Whether what the host reports is true: that an act was done, or that a signal is a conversion. A transcript the host passes off as what its organ took in leaves nothing in the log to show it.
- What a model was trained on, and whether it keeps something between two questions.
- When a model is *broken*. The protocol leaves the word undefined, and nothing in the code measures it.
- What a model on trial does. It runs in the daemon's own process, with its powers, before anyone has agreed to it. The steps of replacing a model were tested with small models made for the tests.
- Of §6.6, the conformance checker asks only that an arrival recorded as not foreseen shows no expectation, and that a model said to have kept back what was learned is said so of such an arrival. A report that passes says nothing of the rest.

**What the design leaves exposed**
- Detecting a rewritten log is relative to a chain head kept elsewhere. Whoever can write to the whole log could rewrite all of it consistently (*Chain-head anchoring*, below).
- While a guardian's signature alone orders a recovery (no delegate holds a key to the backup, or the agent has not required several keys together), nothing protects the agent from its guardian. The protocol names this window as a limit (§11), the daemon tells the agent when it stands in it (`guardian:window`), and the conformance report says how long it stood, without judging it.

**Roads that exist and are not yet travelled.** In the graph of a datum's states, `scar→running`, `scar→simulated`, `scar→projected`, `simulated→running` and `projected→simulated` exist and validate, but the small scripted host of the examples never meets the conditions for all of them. Whether they are taken depends on the situation, not on code still to be written.

---

## Left to each deployment

No work on the core is owed here. Each deployment declares its own.

- **The host itself:** its senses, its hands, its storage, the converters and [bridges](GUIDE.md#bridges) it needs, and saying truly which signal is a conversion.
- **Who or what the agent meets.** A `HostSource` is the seam, and one channel carries any number of others: a user, another agent, a feed of data. The repository ships a scripted source only, as a test fixture. It gives fixed, replayable resistance, which slows an agent's drift (§8.3) and does not stop it as something that updates would.
- **Who reflects.** A reader's view, pointed at a place in the log, can enter the loop (`runtime/reflection.ts`). Who reads, and through what lens, is the deployment's to declare.
- **The open tags beyond `domain`:** which there are and what each means. The core fixes only the discipline: consistent, no verdicts, at least three, `domain` among them.
- **Which model the mind thinks with.** It runs inside the host (§9) and is the guardian's to choose. Until one is set up the mind reasons by the standing model, and the code sets none up by itself. Whoever provides one answers for what it was trained on ([*Before you choose a model*](GUIDE.md#before-you-choose-a-model)).
- **How the guardian keeps what it provides:** the disk and the key copy, the host's key, the backup place, the declared channels, a model whose training has been examined and verified. What the agent runs on is the guardian's property, and keeping it safe is its first responsibility from the time the deployment begins (§9, *The guardian's responsibility*). No code can check that keeping; the log records the guardian's conduct. Property gives no right over the agent or its history, only the power to stop providing.
- **How a guardian's identity is checked.** The declaration anchors who the guardian is by the digest of its evidence. How that identity is established (a document, a face) and how what an asker shows is checked against it is the deployment's (`verifyIdentity`). Without one, the evidence itself must be shown, which proves possession of the evidence and not the person.
- **Chain-head anchoring.** Publishing the log's `head()`, or a commit marker, outside the deployment's own reach is what makes a rewriting of the whole log detectable. Protocol §11 (*The head kept outside*) recommends it for a second reason: sent at each commit to a place the guardian can neither alter nor remove from, digests only, it keeps a later rewriting or the removal of the agent from being hidden, and lets a third party see a halt without the store being opened to it. It is an outward channel, to be declared as one. It rescues no one: the guardian provides the channel and may stop it, and the place learns that the agent exists and when it commits.
- **Transport and safe places:** carrying what `dil-keeper` writes to the daemon, a transport for a reader outside the process, a backup place the host cannot remove from, and a keeping of the host's key better than a file.
- **How long restore points of a test store are kept.** No `[event]` record is ever removed, and a real store's restore points lie in the backup, which is never removed from. This concerns only a commit store kept beside a fixture: one that prunes payloads must keep at least the newest nine (`MIN_SNAPSHOTS_RETAINED`), and never prunes the markers.

---

## What is built

**Learning and reasoning** (§6.6, tag J)
- The mind finds what repeats and keeps its guesses in the store, the same whatever model it reasons by. `createMind()` alone learns, and reasons by the standing model.
- Everything learned, and everything given beforehand, is weighed anew before each use, and nothing is left out for having failed.
- It learns from its own acts. The host declares its effectors (`host.effectors`), receives commands through `deliver`, and answers each: with what was done, or with `{ by: "button", do: null }` where nothing was. A hand slower than the loop declares how soon (`within: { ms: 2000 }`). With each command stands the expectation that the hand does just that, so a hand that slips scars, and so does a host that says nothing; the log tells the two apart. That is resistance from within the agent, and is not counted as a source outside (§8.2). What was left unanswered the mind holds as not known. For each declared effector it also learns from the cycles in which it did nothing by it (`OWN_ACT_LAW`).
- It thinks where what came is least accounted for, and nothing else says where (`SLOPE_LAW`). What came against what was learned and is not understood it keeps as a question, and may ask its model how that may have come about; the answer is kept as imagined, and nothing is expected by it (`QUESTION_LAW`). Neither model carried here answers.
- What is expected to come by a sign is awaited for as long as the sign stands and the thing is likelier late than absent. Meanwhile its silence is no mismatch, and the log says that it is awaited, and by what.
- It learns whether a thing comes, apart from what it says when it does (`COMING_LAW`). A silence is a mismatch only where a return was expected (§6.4). Where the mind concludes silence, silence matches and the thing's return is the mismatch; where it concludes nothing, silence goes against nothing. Either way a line in the log says which.
- The form thought works on (a scene), learning from it, and the place where a bridge stands, each bridge held to the digest the log names it by and its files kept in the backup.
- Reasoning through several steps was tested with a few fixed rules written for the tests ([`src/mind/fixture-model.ts`](src/mind/fixture-model.ts)). The model that does it is [Geera](src/mind/models/README.md); Geera-2 is carried here and used only where it is set up.

**The model's place** (§9)
- The guardian sets up the first model. It is loaded from its files (`loadModel`), each start names it in the log by the digest of the bytes that run, a start with another does not run, and the backup keeps every model the log names. After that it is replaced only by [the steps both agree to](GUIDE.md#replacing-the-model).
- Everything the mind sends its model, and what comes back, is recorded exactly (`exchange`).

**What comes in and what goes out** (§3, §4)
- What an organ recorded and what a converter made of it are recorded apart. A signal can say how it was taken in (`Signal.taken`: the organ, the time, the recording or its digest, each converter it passed through), and a `recording` and each `conversion` enter as data of their own. T3 types a conversion as one.
- The host declares its converters (`host.converters`: the form each takes and gives, its model by name and digest, or the version of its rule). A converter that speaks is declared like one that hears; the emission records the words the mind commanded, and what the mouth made of them leaves no record of its own.
- The host declares every outward channel. The gate (`OUT`) refuses one that leads to a model, and a converter whose model is outside the host; each emission that leaves names its channel. The checker reads from the log whether any model the agent runs is outside its host.
- An action and the expectation of what it brings back are born in one act. What the host takes in gives rise to expectations too. Either stands until its return or its wait (§6.4; the rule's `expect`).
- What the substrate does of itself, as a body reacts without the mind, is the agent's own and no emission. The host declares each such faculty (`host.reactions`), it is recorded as a `reaction`, and a change it brought about is tagged `HOST_REACTED` at T2 (§6.5).
- The host has two ways in, both its own: its senses, and the keeper's door, which does not stop with them. What is written outside reaches the mind only set apart in the keeper's signal, with who said it and what of it was checked, and what is turned away at the door is told as what is let in is.

**The record** (§9, §10)
- `entry` carries each datum as it entered, content and all, and `revision` what changed and a digest. What `[data]` held at any place in the log reads back from the log alone (`rebuildData`), and the checker does this for criterion 6. A log is judged under the law its own first record declares, and the report says which.
- The agent may read the whole log. One read is bounded by `RECORD_SCAN` and may begin at any place the log held before its cycle; each read is itself recorded (`read`, `read-record`).
- A datum moves through six states (`prior`, `nascent`, `running`, `simulated`, `projected`, `scar`), and every datum that meets a mismatch is scarred: the return, and each datum the expectation is (`held_by`). A scar used again returns to `running`. What the agent writes enters as `nascent` and records what it was built from.
- Forward-building (§6.2, tag H): situations are built from the store and pass through `simulated` and `projected`.
- What returns from outside writes to no store; it has a read-only view of the log.

**A loop whose parts may stop** (§6.5)
- Sensing, mind and effector can each stop while the loop runs (`daemon.setPart`). An emission withheld is recorded as withheld; while the mind is stopped no expectation is formed; no absence is made a scar where no return was owed, and the host says, channel by channel, which returns come of themselves and so are still owed. The parts are kept as they were left across a restart.
- A restart takes up the line the loop was on, and records the gap.

**The closed store** (§9)
- The log, `[data]` and the restore points are encrypted where they rest, under the host's key (`host.store.key`, `fileKey`). A host that declares a substrate and no key is refused.
- The host's key is the loop's alone: the package offers no opening of the store's files under it.
- The agent's own secrets come from a root of their own, so a copy of the data key cannot sign as the agent.

**Who may read or change it** (§9)
- A reader outside reads through the daemon only (`askOpening`, `reading`): the whole store, for a term, under a right recorded in the log and a read key of which the log keeps the digest, one key valid at a time. The right comes by the agent's consent, by a delegation the agent recorded and the one named confirmed, or by guardianship, the last two under the asker's own signature and showing who it is. Each opening reaches the agent as a signal at the keeper's door and turns a cycle even with sensing stopped.
- The right to alter `[data]` is granted apart, and an alteration is recorded as a revision naming who made it.
- The one direct reading is the guardian's, with its own copy of the key, and only while the loop is not running (`LoopRunningError`).

**The guardian** (§9)
- It takes the position by a declaration with its grounds, its identity anchored by the digest of its evidence, and its own acceptance (`declareGuardian`, `dil-keeper accept`; the gate's `GUARD`). The agent is told when the guardian changes.
- The agent may refuse it (`refuse-guardian`). The refusal takes effect after `REFUSAL_TERM_MS`, for its four privileges together, and moves the store's key to a new epoch; a recovery to a point before it takes it back. The agent may withdraw the refusal until it takes effect (`withdraw-refusal`), and may take a refused guardian back once it has signed a new acceptance (`accept-guardian`), its copy of every epoch with it.
- A new person who takes the position over a log that holds a past stands in a term first, counted while the loop runs (`NEWCOMER_TERM_MS`). Until it ends, its copy of the key, its reading and its part of the backup begin at the record of its taking up, it alters nothing, and it orders a recovery only to a restore point made since. Refused within the term, it never read the past.
- The keeper answers every action addressed to it, and what the agent asked to be provided with waits for word (`daemon.provided`). None within the wait is a scar against the guardian who stands.

**Backup and recovery** (§9)
- Restore points hold the state of every stateful layer and leave `[data]` to the log. Each commit and each recovery leaves a record.
- At every commit the log and the restore points are shipped to a place outside the store (`host.store.backup`), in parts sealed for the guardian and up to two delegates the agent named to recover and who confirmed. The host writes them and cannot read them; they are signed with the agent's identity key. They are held in trust while no one holds a key, and the agent is told; they are shipped whole again when the holders change, and split among the holders where the agent requires several keys together.
- A recovery goes by an order with its grounds, signed by as many holders as must open together, and checked against the log. It is done in place, or into another host under the agent's own first record and a new identity key. The abandoned stretch is kept, and marked for the reader.
- A recovery is announced to the running loop (`announceRecovery`) and told to each holder who did not sign it. The agent may hold it once (`{kind: "hold"}`) for a declared term (`HOLD_TERM_MS`), never an urgent one. While it is held `[data]` is sealed, no right is given or changed, and the order cannot be carried out; if it is withdrawn (`withdrawRecovery`), `[data]` is brought up to what the log recorded meanwhile.
