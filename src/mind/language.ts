/**
 * A language model as the mind's engine — local or hosted, reached at an
 * endpoint (endpoint.ts).
 *
 * It is asked only when the mind thinks: an expectation failed, by a return that
 * differed or by none coming. It is shown the entity, what it returned before,
 * what was expected, what came back or that nothing did, what
 * memory answered to what was asked, and the field the loop reads by — bounded,
 * never the whole history (INV-5). It answers in one JSON object: what it now
 * expects of that entity, why, what to ask its memory, and what to command.
 * What it now expects is what it expects until it thinks again; with nothing
 * said, the standing expectation holds. Of what it commands it may say what that
 * will bring back, which is then waited for (§6.4).
 *
 * Every answer is kept whole as the mind's datum (`kind: thought`), built from
 * what it was shown — the answer that did not parse too, with why. A request
 * that failed changes nothing and is said so in the next prompt.
 *
 * The prompt names no environment: what the region is, the model reads from
 * what comes back. What it expects of an entity is held by the thought it came
 * from (`heldBy`, v0.3.5) once that thought's id has come back, the cycle after
 * it was written: an expectation that fails then scars the thought too. Until
 * then it holds no datum.
 */

import { AXES, axis } from "../loop/field.js";
import type { InfoUnit } from "../loop/types.js";
import type { Description } from "../loop/layers/t3.js";
import type { Exchange } from "../loop/layers/t5.js";
import { chat as sendChat, type ChatFn, type ChatMessage, type ModelEndpoint } from "./endpoint.js";
import type { Context, Model, Outcome, Proposal, SilentContext, Thinking } from "./model.js";

export interface LanguageModelOptions {
  readonly endpoint: ModelEndpoint;
  /** How a request is sent; the child-process transport by default. */
  readonly chat?: ChatFn;
}

export interface LanguageModel extends Model {
  /** What went wrong with an answer or a request, for a run's report. */
  notes(): readonly string[];
}

export const SYSTEM_PROMPT = [
  "You are the thinking part of an agent that lives in a loop. Each cycle, entities in the region it acts on return values, and it expects what each will return.",
  "An expectation just failed: something else came back, or, where fell_silent is true, nothing did. From what you are shown, say what you now expect, and what to do.",
  "Reply with one JSON object and nothing else:",
  '{"expect": <the value you now expect this entity to return next, any JSON; null to expect what it returned last>,',
  ' "note": <a short reason>,',
  ' "ask": <a list of cues to your own memory, each an object of tag: value pairs over the store\'s open tags (domain, kind, source, ...), or []>,',
  ' "command": <an action for the region, any JSON, or null>,',
  ' "outcome": <what the command will bring back: {"of": <the entity>, "value": <the value it will return, any JSON>}, or {"of": <the entity>, "silence": true} if nothing will come; null if you cannot say>}',
  "The field is the disposition the loop reads by, each axis from 0 to 1: trust (how readily a source is trusted), alertness (to mismatch), exploration (rather than consolidating).",
].join("\n");

interface Answer {
  readonly expect?: unknown;
  readonly note?: unknown;
  readonly ask?: unknown;
  readonly command?: unknown;
  readonly outcome?: unknown;
}

/** The first JSON object in a text, fences and all; undefined if there is none. */
export function parseAnswer(text: string): Answer | undefined {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const v: unknown = JSON.parse(text.slice(start, end + 1));
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Answer) : undefined;
  } catch {
    return undefined;
  }
}

function cuesOf(ask: unknown): Description[] {
  if (!Array.isArray(ask)) return [];
  return ask.filter(
    (c): c is Description =>
      c !== null && typeof c === "object" && !Array.isArray(c) && Object.values(c).every((v) => typeof v === "string"),
  );
}

/** What it says its command will bring back; undefined where it names no entity. */
function outcomeOf(outcome: unknown): Outcome | undefined {
  if (outcome === null || typeof outcome !== "object") return undefined;
  const o = outcome as { of?: unknown; value?: unknown; silence?: unknown };
  if (typeof o.of !== "string" || o.of.length === 0) return undefined;
  if (o.silence === true) return { of: o.of, silence: true };
  return { of: o.of, ...(o.value !== undefined && o.value !== null ? { value: o.value } : {}) };
}

export function languageModel(opts: LanguageModelOptions): LanguageModel {
  const send = opts.chat ?? sendChat;
  // What it expects of each entity, and the thought it came from: its handle
  // while the thought's id has not come back, then the id.
  const beliefs = new Map<string, { value: unknown; from: object; id?: string }>();
  const notes: string[] = [];
  let pending: Proposal | null = null;
  let lastProblem: string | undefined;
  // What was sent and what came back, word for word, until the mind takes it.
  let exchanges: Exchange[] = [];

  const prompt = (c: Context | SilentContext): ChatMessage[] => {
    const shown = {
      entity: c.entityId,
      returned_before: c.window,
      you_expected: c.cast === "silence" ? "silence" : c.expected === undefined ? "that something returns" : c.expected,
      ...("record" in c ? { fell_silent: true } : { came_back: c.value }),
      memory_answered: c.recalled.map((r) => ({ id: r.id, value: r.value })),
      field: Object.fromEntries(AXES.map((a) => [a, axis(c.field, a)])),
      ...(lastProblem !== undefined ? { your_last_answer: lastProblem } : {}),
    };
    return [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: JSON.stringify(shown) },
    ];
  };

  /** One act of thinking: what it wrote and asked, and what it commands. */
  const reflect = (c: Context | SilentContext): { readonly thinking: Thinking | null; readonly command: Proposal | null } => {
    const messages = prompt(c);
    const result = send(opts.endpoint, messages);
    exchanges.push({
      to: opts.endpoint.url,
      model: opts.endpoint.model,
      ...(opts.endpoint.outward !== undefined ? { via: opts.endpoint.outward.id } : {}),
      sent: messages,
      returned: result,
    });
    if (!result.ok) {
      notes.push(`request failed: ${result.error}`);
      lastProblem = "the request for it failed; nothing changed";
      return { thinking: null, command: null };
    }
    const answer = parseAnswer(result.text);
    const shownFrom: (InfoUnit | string)[] = [...c.windowUnits, "record" in c ? c.record : c.unit, ...c.recalled.map((r) => r.unit)];
    if (answer === undefined) {
      notes.push("an answer that was not one JSON object");
      lastProblem = "it was not one JSON object, and nothing was taken from it";
      return { thinking: { writes: [{ payload: { text: result.text, taken: false }, builtFrom: shownFrom }] }, command: null };
    }
    lastProblem = undefined;
    const handle = {};
    if (answer.expect === null || answer.expect === undefined) beliefs.delete(c.entityId);
    else beliefs.set(c.entityId, { value: answer.expect, from: handle });
    const expects = outcomeOf(answer.outcome);
    return {
      thinking: {
        writes: [{ payload: { text: result.text, taken: true }, builtFrom: shownFrom, handle }],
        asks: cuesOf(answer.ask),
      },
      command:
        answer.command === null || answer.command === undefined
          ? null
          : {
              action: answer.command,
              ...(typeof answer.note === "string" ? { why: answer.note } : {}),
              ...(expects !== undefined ? { expects } : {}),
            },
    };
  };

  return {
    name: `a language model, ${opts.endpoint.model} at ${opts.endpoint.url}`,
    notes: () => [...notes],

    exchanged: () => {
      const out = exchanges;
      exchanges = [];
      return out;
    },

    expect: (s) => {
      const b = beliefs.get(s.entityId);
      return b === undefined ? {} : { value: b.value, heldBy: b.id !== undefined ? [b.id] : [] };
    },

    acknowledge(handle, datumId) {
      for (const b of beliefs.values()) if (b.from === handle) b.id = datumId;
    },

    think(c) {
      const { thinking, command } = reflect(c);
      // A thought taken settles what to do next, nothing included; one that failed changes nothing.
      if (thinking !== null && lastProblem === undefined) pending = command;
      return thinking;
    },

    thinkOnSilence(c) {
      const { thinking, command } = reflect(c);
      return thinking === null ? null : { ...thinking, ...(command !== null ? { command } : {}) };
    },

    propose(): Proposal | null {
      const p = pending;
      pending = null;
      return p;
    },
  };
}
