/**
 * How the mind reasons: by its model, and by nothing else (protocol v0.4.1 §6.6;
 * Plone, 2026-12-23). When it does is told in learning.ts and declared in
 * decisions.ts (`REASONING_LAW`).
 *
 * A CONCLUSION IS HELD TO WHAT IT RESTS ON, since the model is the part that can be
 * replaced, by a file the rest of the mind has not seen. It names what it rests on, among
 * what the model was shown; it is of the entity asked about, or of its like; and it
 * says a value the agent has met. So no model can bring the agent to expect
 * a thing it has not met. A conclusion that does not hold to this is as if none was given; an
 * answer that is no conclusion at all stops the loop.
 */

import { namedIn, same } from "./guess.js";
import type { Accounts, Conclusion, Model, Puzzle, Question } from "./model.js";
import { isScene } from "./scene.js";

export class ModelAnswerError extends Error {
  constructor(detail: string) {
    super(`what the model concluded is not in the form a conclusion has: ${detail}`);
    this.name = "ModelAnswerError";
    Object.setPrototypeOf(this, ModelAnswerError.prototype);
  }
}

export interface Reasoning {
  /** What the mind concludes by its model; null: nothing, or nothing it can expect by. */
  conclude(question: Question): Conclusion | null;
  /** How what stays open may have come about, by its model; undefined: it imagines nothing. */
  accounts(puzzle: Puzzle): Accounts | undefined;
  report(): { readonly concluded: number; readonly refused: number };
}

/** Whether a conclusion rests on what the model was shown, and says nothing that does not bear. */
function rests(c: Conclusion, q: Question): boolean {
  const guesses = q.learned.filter((g) => c.from.includes(g.id));
  const likenesses = q.likenesses.filter((a) => c.from.includes(a.id));
  if (guesses.length === 0 || guesses.length + likenesses.length !== new Set(c.from).size) return false;
  const named = guesses.map(namedIn);
  if (!named.some((n) => n.entities.includes(q.of)) && !likenesses.some((a) => a.alike.includes(q.of))) return false;
  if (q.happened.some((h) => same(h.value, c.value) || (isScene(h.value) && h.value.pieces.some((p) => same(p.is, c.value)))) || named.some((n) => n.values.some((x) => same(x, c.value)))) return true;
  // A number may be one never met, where a guess it rests on adds to what was.
  return typeof c.value === "number" && Number.isFinite(c.value) && guesses.some((g) => "plus" in g.then);
}

/** A copy of what is held, as deep as it goes. Nearly all of it is words, numbers, and plain lists and records of them; to clone those as if they were anything took a seventh of the agent's time. */
function copyOf<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(copyOf) as T;
  if (Object.getPrototypeOf(value) !== Object.prototype) return structuredClone(value);
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(value)) out[k] = copyOf(x);
  return out as T;
}

/** `tell`: called after each asking, for what the model sent another (§9). */
export function createReasoning(model: Model, tell: () => void): Reasoning {
  let concluded = 0;
  let refused = 0;

  /** The model works on a copy: what it does with what it is shown reaches nothing else the mind holds. */
  function conclude(question: Question): Conclusion | null {
    if (question.learned.length === 0) return null;
    const { of, happened, learned, likenesses } = question;
    const answer = model.concludes({
      of,
      happened: happened.map((h) => ({ of: h.of, value: copyOf(h.value), cycle: h.cycle })),
      learned: copyOf(learned),
      likenesses: copyOf(likenesses),
    });
    tell();
    if (answer === null || answer === undefined) return null;
    if (typeof answer !== "object" || !("value" in answer) || !Array.isArray(answer.from) || answer.from.length === 0 || !answer.from.every((x) => typeof x === "string")) {
      throw new ModelAnswerError("it says a value, and from which of what was learned");
    }
    const c: Conclusion = { value: copyOf(answer.value), from: [...new Set(answer.from)] };
    if (!rests(c, question)) {
      refused += 1;
      return null;
    }
    concluded += 1;
    return c;
  }

  function accounts(puzzle: Puzzle): Accounts | undefined {
    if (model.accounts === undefined) return undefined;
    const a = model.accounts(copyOf(puzzle));
    tell();
    const fits = (n: unknown): boolean => typeof n === "number" && n >= 0 && n <= 1;
    if (a === null || typeof a !== "object" || !Array.isArray(a.causes) || !Array.isArray(a.links) || !a.causes.every((c) => fits(c.likely)) || !a.links.every((l) => fits(l.needs) && fits(l.anyway) && fits(l.otherwise) && fits(l.together))) {
      throw new ModelAnswerError("its accounts say why, and what is tied to it, each with how likely it is");
    }
    return copyOf(a);
  }

  return { conclude, accounts, report: () => ({ concluded, refused }) };
}
