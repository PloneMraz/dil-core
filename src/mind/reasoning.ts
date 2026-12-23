/**
 * How the mind asks its model to reason, and what it makes of the answer
 * (protocol v0.4.1 §6.6, "The model reasons"; Plone, 2026-12-23). When it is asked is
 * told in learning.ts and declared in decisions.ts (`REASONING_LAW`).
 *
 * NOTHING IS TAKEN ON A MODEL'S WORD. A conclusion names what it rests on, among
 * what the model was shown; it is of the entity asked about, or of its like; and it
 * says a value the agent has met. So a model has no way to have the agent expect
 * a thing it has not met. One that does not hold to this is as if none was given; an
 * answer that is no conclusion at all stops the loop.
 */

import { namedIn, same } from "./guess.js";
import type { Conclusion, Dispute, Model, Question } from "./model.js";

export class ModelAnswerError extends Error {
  constructor(detail: string) {
    super(`what the model concluded is not in the form a conclusion has: ${detail}`);
    this.name = "ModelAnswerError";
    Object.setPrototypeOf(this, ModelAnswerError.prototype);
  }
}

export interface Reasoning {
  /** Whether the model can be asked what follows, or what must have been; and which is better grounded. */
  readonly follows: boolean;
  readonly weighs: boolean;
  /** What follows; where nothing does, what must have been. */
  conclude(question: Question): Conclusion | null;
  /** Which of what was said is better grounded. */
  weigh(dispute: Dispute): Conclusion | null;
  report(): { readonly concluded: number; readonly refused: number };
}

/** Whether a conclusion rests on what the model was shown, and says nothing that does not bear. */
function rests(c: Conclusion, q: Question): boolean {
  const guesses = q.learned.filter((g) => c.from.includes(g.id));
  const likenesses = q.likenesses.filter((a) => c.from.includes(a.id));
  if (guesses.length === 0 || guesses.length + likenesses.length !== new Set(c.from).size) return false;
  const named = guesses.map(namedIn);
  if (!named.some((n) => n.entities.includes(q.of)) && !likenesses.some((a) => a.alike.includes(q.of))) return false;
  if (q.happened.some((h) => same(h.value, c.value)) || named.some((n) => n.values.some((x) => same(x, c.value)))) return true;
  // A number may be one never met, where a guess it rests on adds to what was.
  return typeof c.value === "number" && Number.isFinite(c.value) && guesses.some((g) => "plus" in g.then);
}

/** `tell`: called after each asking, for what the model sent another (§9). */
export function createReasoning(model: Model, tell: () => void): Reasoning {
  let concluded = 0;
  let refused = 0;

  /** The model works on a copy: what it does with what it is shown reaches nothing the mind holds. */
  function ask<Q extends Question>(way: (q: Q) => Conclusion | null, question: Q, among?: readonly Conclusion[]): Conclusion | null {
    if (question.learned.length === 0) return null;
    const answer = way(structuredClone(question));
    tell();
    if (answer === null || answer === undefined) return null;
    if (typeof answer !== "object" || !("value" in answer) || !Array.isArray(answer.from) || answer.from.length === 0 || !answer.from.every((x) => typeof x === "string")) {
      throw new ModelAnswerError("it says a value, and from which of what was learned");
    }
    const c: Conclusion = { value: structuredClone(answer.value), from: [...new Set(answer.from)] };
    if (!rests(c, question) || (among !== undefined && !among.some((x) => same(x.value, c.value)))) {
      refused += 1;
      return null;
    }
    concluded += 1;
    return c;
  }

  return {
    follows: model.follows !== undefined || model.ledTo !== undefined,
    weighs: model.weighs !== undefined,
    conclude: (q) => (model.follows !== undefined ? ask((x) => model.follows!(x), q) : null) ?? (model.ledTo !== undefined ? ask((x) => model.ledTo!(x), q) : null),
    weigh: (d) => (model.weighs !== undefined ? ask((x) => model.weighs!(x), d, d.said) : null),
    report: () => ({ concluded, refused }),
  };
}
