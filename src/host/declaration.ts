/**
 * HostDeclaration — the host's structural self-description.
 *
 * The host is a part of the agent this protocol defines (protocol §3), not a
 * system beside it. dil-core does not build a host: that is a deployment's.
 * The law by which data moves through a host is here, and the declaration is
 * where a host built by a deployment states itself to that law (CONTEXT.md §5,
 * AGENTS.md "The host in code"): where its faculties are, and what structural
 * capacities it affords. This file fixes the shape of that declaration.
 *
 * Each field maps to exactly one precondition checked by the gate (protocol §4):
 * the gate's job is to read these structural facts — all answerable *before* the
 * loop runs — and answer qualify / non-start.
 *
 * Note: the host declaration *format* is not one of the deferred DECIDE@IMPL
 * constants (protocol §12, tags A–G concern data representations, thresholds,
 * anchors, store internals). It is configuration structure, defined here.
 * Concrete per-channel transducers remain DECIDE@IMPL (protocol §6.3, T3) and
 * are out of scope for the precondition gate.
 */

/**
 * A declared channel in the host's region. E2 is measured on the pair
 * (agent, region): the test is whether the region can return *anything at all*,
 * not whether an Other is present.
 */
export interface ChannelDeclaration {
  /** Stable identifier for this channel. */
  readonly id: string;
  /**
   * Can this channel return anything other than silence?
   * A region whose channels never return is a void field (protocol §4, E2).
   */
  readonly canReturn: boolean;
  /**
   * Does this channel return of itself, whatever the agent does (a feed, a
   * clock, an Other that speaks unasked)? Or only in answer to the agent's
   * emissions? It matters while the effector is stopped (protocol v0.4.0 §6.5):
   * "a return that could not come is not an absence". A channel that returns of
   * itself still owes its return then, and its silence is an absence; one that
   * answers owes nothing while nothing went out. Absent, it is taken to answer —
   * the reading that never makes a scar of the agent's own held hand.
   */
  readonly returnsOfItself?: boolean;
}

/**
 * Optional probe handle for E3/P(b): the host declares how its store can be
 * written and read back, and the GATE performs the round-trip (the host does
 * not attest its own probe result). Absent handle ⇒ the condition is graded
 * `declared` instead of `probed` (precondition/decisions.ts).
 */
export interface StoreProbe {
  write(key: string, value: string): void;
  read(key: string): string | undefined;
}

/**
 * Optional probe handle for E4: the host declares how a trace can be left and
 * read back externally; the gate leaves a marker and reads for it.
 */
export interface TraceProbe {
  leave(marker: string): void;
  read(): readonly string[];
}

/**
 * One item of the host's pre-existing content, offered for admission at startup.
 * DIL does NOT import host content wholesale: on startup it scans this and forces
 * every item through the tagging-gate — vetted and stamped provenance `prior` —
 * before anything enters the store (§9, no side door). The host supplies the raw
 * `payload` and its *descriptive* open tags (which MUST satisfy the gate: include
 * `domain`, ≥3 tags, no verdict); DIL owns the stamping.
 */
export interface PreexistingItem {
  /** A stable id/key this item takes in `[data]`. */
  readonly id: string;
  readonly payload: unknown;
  /** Descriptive open tags (must satisfy the tagging-gate: `domain`, ≥3, no verdict). */
  readonly open: Readonly<Record<string, string>>;
  /** The admitting layer (default 1, T1 ingestion). */
  readonly admittingLayer?: number;
}

/**
 * The host's pre-existing memory, declared so DIL can scan it at startup. DIL
 * reads the host's declaration of *where* its content is; it does not assume the
 * host's storage format. Every scanned item is vetted + stamped `prior`.
 */
export interface PreexistingMemory {
  scan(): Iterable<PreexistingItem>;
}

/**
 * Something the substrate does of itself when it is acted upon (protocol v0.4.0
 * §6.5): a reaction: no emission, no expectation; it comes from the body, not from the mind.
 */
export interface ReactionFaculty {
  /** The name the log knows it by: a reaction the host reports says which. */
  readonly id: string;
  /** What acts on the host to bring it about, as the host names it. */
  readonly to: string;
  /** The outward channel it leaves by, one the host declares; absent where it does not leave the host. */
  readonly via?: string;
}

/**
 * An effector of the host (protocol v0.4.1 §4): something the mind can act on the
 * region by, a button or a wheel. The host says that it is there and what can be
 * done with it. What doing it brings is not said here, and has no place to be:
 * the agent finds that out by doing it (INV-5).
 *
 * The mind commands one by the action `{ by: <its id>, do: <one of these> }`.
 * What was done by it the host reports in the same form (`HostCycleInput.acts`), and
 * that nothing was as `{ by, do: null }`: the mind learns from that, and not from the
 * command.
 */
export interface EffectorFaculty {
  /** The name the mind and the log know it by. */
  readonly id: string;
  /**
   * What can be done with it, each as the value the mind commands. Absent where
   * that cannot be listed, a mouth or a pointer for one. Never `null`: that is how
   * the mind holds that it did nothing by it (mind/guess.ts).
   */
  readonly does?: readonly unknown[];
  /**
   * How soon the host answers a command by it (`HostCycleInput.acts`), in cycles or in
   * time the loop ran, for a hand slower than the loop. Absent: with the next cycle's
   * input. An answer that has not come by then is a silence (§6.4).
   */
  readonly within?: { readonly cycles?: number; readonly ms?: number };
}

/**
 * A converter (protocol v0.4.1 §4): the faculty of the host that changes the
 * form of what a sense organ recorded before the mind reads it — writes sound
 * out as words, takes noise out, cuts silence away. It changes form and judges
 * nothing of what the content means. What it makes can be wrong as any model's
 * work can, and that error is its own: the organ's error is in the recording.
 * One that speaks changes form the other way, words the mind commanded into
 * sound: what it makes is a rendering, never what the mind said.
 */
export interface ConverterFaculty {
  /** The name the log knows it by: a conversion says which converter made it. */
  readonly id: string;
  /** The form it takes, as the host names it (`sound`, `image`, `text`). */
  readonly takes: string;
  /** The form it gives. */
  readonly gives: string;
  /**
   * The model that does the work — an algorithm of any kind, a rule written by
   * hand among them — by its name, and by the one thing that fixes which it is:
   * `weights`, the sha256 (hex) of its weights; `version`, that of a rule
   * written by hand. It runs inside the host (§4): there is no way to declare
   * one that does not.
   */
  readonly model: {
    readonly name: string;
    readonly weights?: string;
    readonly version?: string;
  };
}

/**
 * A way by which content can leave the host (protocol v0.4.0 §4, §9 "What leaves
 * the store"): "the host MUST declare every outward channel it has, every way
 * by which content can leave it". None may lead to a model (v0.4.1 §4, §9): what
 * the agent thinks and senses with runs inside the host.
 */
export interface OutwardChannel {
  /** The name the log knows it by: an emission that leaves by it says so. */
  readonly id: string;
  /**
   * What it leads to: `region`, the field the agent acts on (where its
   * emissions go); or what else the host names. `model`, the endpoint of a
   * model outside the host, is refused at the gate (v0.4.1 §9).
   */
  readonly kind: string;
  /** Where it leads, as the host names it: a description, or an address. */
  readonly to: string;
}

/**
 * Whether an address is outside the host: any but the host's own (`localhost`,
 * a loopback address). Declared reading, not derived: a model served on the
 * same machine is the host's; one reached over a network is not. What goes to
 * an address outside the host leaves it (protocol v0.4.0 §9).
 */
export function isOutsideHost(url: string): boolean {
  let name: string;
  try {
    name = new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    return true; // what cannot be read as an address is not known to be the host's
  }
  return !(name === "localhost" || name.endsWith(".localhost") || name === "::1" || /^127(\.\d{1,3}){3}$/.test(name));
}

export interface HostDeclaration {
  /**
   * E1 — Differentiability. A boundary permitting an internal/external
   * distinction to be drawn. The drawing itself is T2's work, not the host's;
   * the host need only afford the boundary.
   */
  readonly boundary: { readonly present: boolean };

  /**
   * E2 — Interaction. The region's channels. The threshold is minimal but
   * non-zero: at least one return other than silence. Zero channels, or
   * channels that all never return, is a void field and fails E2.
   */
  readonly channels: readonly ChannelDeclaration[];

  /**
   * E3 — Temporal accumulation (and P(b), the same condition restated for
   * bootstrap). State held across cycles so history accrues — accrual, not
   * loading (INV-5).
   */
  readonly store: {
    readonly persistsAcrossCycles: boolean;
    readonly probe?: StoreProbe;
    /**
     * The host's *raw durable substrate* location — a directory/partition on its
     * native storage that the store is kept on, under the protocol's store law (layout,
     * DIL-CLAIM, [data]/[event]/commits). This is NOT a store abstraction DIL
     * conforms to; it is raw physical memory DIL rules. Absent ⇒ DIL runs on an
     * in-memory fixture (test / throwaway minimal host), never a real deployment.
     */
    readonly root?: string;
    /**
     * The host's pre-existing content, scanned at startup and admitted through
     * the tagging-gate as `prior` (no side door). Absent ⇒ nothing pre-exists to
     * admit (a fresh minimal host).
     */
    readonly preexisting?: PreexistingMemory;
    /**
     * The host's key to the store (protocol v0.4.0 §9): "the key that decrypts
     * it is the agent's and does not leave the host: the host loads it once,
     * when the daemon starts". Thirty-two bytes, from wherever the host keeps
     * them — a file only it can read (`fileKey`), a keyring, a hardware module.
     * Asked once, at startup. A host that declares a substrate declares a
     * key: a store does not rest on a disk in the clear.
     */
    readonly key?: () => Uint8Array;
    /**
     * Where the backup is kept (protocol v0.4.0 §9): "outside the store, in a
     * place the host can add to and can neither alter nor remove from; which
     * place is the deployment's". The host hands over what adds to it and what
     * tells whether a part is there — nothing that changes or removes. A host
     * that declares a substrate declares this place: the backup "MUST be written
     * whether or not anyone holds a key to it".
     */
    readonly backup?: { add(name: string, bytes: Uint8Array): void; has(name: string): boolean };
    /**
     * Whether closed segments of the log are archived (ARCHIVE, decisions.ts):
     * kept compressed and sealed, the segment then removed. True by default.
     * False for a log kept on storage that is written once and never removed
     * from (WORM): the log then stays as it was written, segment by segment.
     */
    readonly archive?: boolean;
    /**
     * Where closed segments are archived, when not beside the log: a directory
     * the guardian provides — storage written once and never removed from
     * (WORM), say. There an archive is written once, whole, never renamed and
     * never removed. Absent: beside the log. The agent may ask for one (an
     * emission `{kind: "request"}`); providing it is not the agent's to do.
     */
    readonly archivePlace?: string;
  };

  /**
   * E4 — Observable projection. Every action leaves an externally readable
   * trace.
   */
  readonly trace: {
    readonly externallyReadable: boolean;
    readonly probe?: TraceProbe;
  };

  /**
   * P(a) — emission. Can the host emit a first action at cycle-0 at all?
   * This checks the *capacity to emit*, not whether the emission is
   * distinguishable from ambient fluctuation — that is T2's later work.
   */
  readonly emitter: { readonly canEmitFirstAction: boolean };
  /**
   * Every outward channel the host has (v0.4.0 §4). Content of the store leaves
   * the agent by emission only, and by no channel that is not declared here: a
   * host that can emit declares the channel to the region its emissions take.
   */
  readonly outward: readonly OutwardChannel[];
  /**
   * What the substrate does of itself (v0.4.0 §6.5): a host acted upon may
   * react as a body does, without the mind commanding it. "The host MUST
   * declare such a faculty among its own, what leaves by it MUST leave by a
   * channel the host declared and MUST be recorded." Absent: the host has none.
   * A reaction reads neither `[data]` nor `[event]`: whatever reads what the
   * agent has learned is the mind.
   */
  readonly reactions?: readonly ReactionFaculty[];
  /**
   * Every effector the mind's commands are carried out by (v0.4.1 §4), and what
   * each can do. Absent: the host says of none, and the mind does not know what
   * it could do. It then learns from what it did, and not from having done nothing.
   */
  readonly effectors?: readonly EffectorFaculty[];
  /**
   * Every converter among the host's faculties (v0.4.1 §4): what changes the
   * form of what an organ recorded before the mind reads it, and of the words
   * the mind commanded on their way out. Absent: the host has none, what its
   * senses bring is read as they took it in, and words go out as commanded.
   */
  readonly converters?: readonly ConverterFaculty[];
  /**
   * NOT the host's own declaration (protocol §4, "Declaring and taking in are two
   * things"): this field is word the host takes in from outside the agent, the
   * guardian's signed word about itself. It is checked (`guardianDefect`), never
   * trusted because it arrived.
   *
   * The guardian (protocol v0.4.0 §9): "A position, not a party every agent has:
   * whoever is responsible for providing the resources the agent runs on. The
   * privilege to open the store belongs to the position; where no one stands in
   * it, there is none." Named by the public half of an identity (`newIdentity`):
   * an ask to open the store as the guardian is signed with the private half.
   * Absent: no one stands in the position.
   */
  readonly guardian?: {
    readonly name: string;
    readonly publicKey: string;
    /**
     * The grounds of the position: what the guardian provides the agent runs on
     * (a machine, its power, storage, a model it thinks with…). At least one. A
     * guardian is one by what it provides, not by being named.
     */
    readonly grounds: readonly string[];
    /**
     * Who the guardian is, anchored, so that the position is held by a person and
     * not by whoever holds the key: the method by which the identity was
     * established (an identity document, a face, …: the deployment's) and the
     * digest (sha256, hex) of its evidence. The evidence itself is never in the
     * store: the log is never altered or removed from, and a likeness or a
     * document kept in it would be kept for ever.
     */
    readonly identity: { readonly method: string; readonly digest: string };
    /**
     * The guardian's acceptance of the position: its signature, with the
     * identity key named above, over the name, the keys, the grounds and the
     * identity (`declareGuardian`, `dil-keeper accept`). A host cannot name as
     * guardian someone who did not take the position up.
     */
    readonly accepted: { readonly t: number; readonly signature: string };
    /**
     * The public half of the key by which the guardian opens the backup (v0.4.0
     * §9: "At most three keys open it at any time: one the guardian's…"). Absent:
     * the guardian may open the store, and holds no key to the backup.
     */
    readonly boxPublicKey?: string;
  };

  /**
   * P(c) — no self-wipe. The host must lack the defect of wiping its own state
   * clean on every mismatch; otherwise no scar survives. `true` here names the
   * defect being present (a stateless-reset-per-call host), which fails P(c).
   */
  readonly resilience: { readonly wipesStateOnMismatch: boolean };
}
