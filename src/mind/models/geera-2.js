/**
 * Geera-2: a model an agent's mind reasons by, from what it has learned, and only
 * that (dil-core, protocol v0.4.1 §6.6). Huỳnh Mai Phúc (Plone Mraz), 2026. What it is
 * known to do, and not to do, is written beside it.
 *
 * The mind reasons by its model to one thing: what will come. By this one it goes by
 * what the guesses it learned say by themselves, weighed together; where none speaks,
 * by what they say of one thing put in the place of another it is like; where that
 * says nothing either, by what follows through several steps; and last by what must
 * have been.
 *
 * It is one file of rules that can be read: no weights, nothing it was trained on,
 * no other model asked. It keeps nothing between two questions, so asked the same
 * again it answers the same. It looks at no word: two values are the same or not.
 *
 * ONE MEASURE RUNS THROUGH ALL OF IT, Bayes' rule on the odds. A guess that held 15
 * of its latest 16 times speaks for what it says by 16 to 2, (held + 1) to
 * (failed + 1); several that say one thing multiply their odds; and beside all that
 * is said there is always the chance, 1, that it is something else.
 *
 * THE EXCEPTION OUTWEIGHS THE RULE (new in Geera-2). "The lamp is dark" held 15 of its
 * latest 16 times, and "after a press it is lit" 6 of 6; yet at each press the first
 * was wrong. How often a guess held in all says nothing of how it holds where
 * something more is known. So a guess with every condition of another, and more, is
 * set against it only at the times they said different things, and where it was
 * clearly the better there, the other is not heard. Two of which neither is narrower
 * than the other are weighed as ever.
 *
 * IT CONCLUDES EVEN IN DOUBT (Plone, 2026-12-23). Where anything follows, it
 * concludes what follows most likely, be that less likely than not: what is expected
 * and fails is a mismatch, and is on the record; with no conclusion both the mismatch
 * and the right answer are lost. It concludes nothing only where nothing that was
 * learned bears on what is asked.
 */

/** How many steps it follows, and how many ways the unseen may have gone it keeps at once: the likeliest. */
const STEPS = 8;
const WAYS = 8;
/** By how much better odds an exception has to have held than its rule, and over how many of the latest times they said different things. */
const BETTER = 2;
const LATEST = 8;

const key = (value) => JSON.stringify(value);
const same = (a, b) => key(a) === key(b);

/** The place in what happened of the return a term names; -1 where there is none. */
function placeOf(happened, { of, back }) {
  let left = back;
  for (let i = happened.length - 1; i >= 0; i--) if (happened[i].of === of && --left === 0) return i;
  return -1;
}

/** Whether a condition of a guess holds. Only numbers are more or less than one another. */
function holds(condition, happened) {
  const { is, to } = condition;
  const i = placeOf(happened, condition);
  if (i < 0) return false;
  if ("value" in to) return compare(is, happened[i].value, to.value);
  const j = placeOf(happened, to);
  if (j < 0) return false;
  if (is === "before") return i < j;
  if (is === "after") return i > j;
  return compare(is, happened[i].value, happened[j].value);
}
function compare(is, a, b) {
  if (is === "same") return same(a, b);
  if (is === "different") return !same(a, b);
  if (typeof a !== "number" || typeof b !== "number") return false;
  return is === "more" ? a > b : a < b;
}

/** What a guess says will come, and the returns it read that from; null where it says nothing. */
function says({ when, then }, happened) {
  if (!when.every((c) => holds(c, happened))) return null;
  const terms = [...when.flatMap((c) => ("value" in c.to ? [c] : [c, c.to])), ...("as" in then ? [then.as] : [])];
  const places = terms.map((term) => placeOf(happened, term));
  if (places.includes(-1)) return null;
  const read = places.map((i) => happened[i]);
  if ("value" in then) return { value: then.value, read };
  const { value } = read.at(-1);
  if (then.plus === undefined) return { value, read };
  return typeof value === "number" ? { value: value + then.plus, read } : null;
}

/** By what odds one speaks that held and failed so often. */
const odds = (held, failed) => (held + 1) / (failed + 1);
/** By what odds a guess, or a likeness, speaks for what it says: by how it lately held. */
function oddsOf({ lately }) {
  const held = lately.filter((x) => x).length;
  return odds(held, lately.length - held);
}
/** By what odds two speak for what neither says without the other: both have to hold. */
function oddsOfBoth(a, b) {
  const both = (a / (a + 1)) * (b / (b + 1));
  return both / (1 - both);
}

/** A guess with one thing in the place of another it is like: an entity wherever it is named, a value wherever a condition asks for it. */
function inPlace({ when, then }, things, a, by) {
  if (things === "values") return { when: when.map((c) => ("value" in c.to && same(c.to.value, a) ? { ...c, to: { value: by } } : c)), then };
  const swap = (term) => (term.of === a ? { ...term, of: by } : term);
  return { when: when.map((c) => ({ ...swap(c), to: "value" in c.to ? c.to : swap(c.to) })), then: { ...swap(then), ...("as" in then ? { as: swap(then.as) } : {}) } };
}
/** What guesses say of a thing by a likeness: its own with a value put in another's place, or those of another thing with it put in that one's place. */
function saysByLikeness(of, happened, learned, { things, alike }) {
  return learned.flatMap((g) =>
    alike.flatMap((a) =>
      alike.flatMap((by) => {
        if (same(a, by) || (things === "values" ? g.then.of !== of : g.then.of !== a || by !== of)) return [];
        const moved = inPlace(g, things, a, by);
        const said = same(moved, { when: g.when, then: g.then }) ? null : says(moved, happened);
        return said === null ? [] : [{ value: said.value, g }];
      }),
    ),
  );
}

/**
 * What each of these says, weighed: every value said, how likely it is, by which
 * guesses, and from which returns. One that stands alone is as likely as its guess
 * held; what is left over is that it is something no one says.
 */
function weigh(sayings) {
  const byValue = new Map();
  for (const { value, odds, id, read = [] } of sayings) {
    const at = byValue.get(key(value)) ?? { value, odds: 1, strongest: 0, from: [], read: [] };
    byValue.set(key(value), { value, odds: at.odds * odds, strongest: Math.max(at.strongest, odds), from: at.from.concat(id), read: [...at.read, ...read] });
  }
  const all = [...byValue.values()].reduce((sum, x) => sum + x.odds, 1);
  return [...byValue.values()].map(({ odds, ...x }) => ({ ...x, likely: odds / all }));
}

/** What a guess said of each return its thing has had, and whether it was right; null where it said nothing. Looked up once for each guess. */
function pastOf(happened) {
  const kept = new Map();
  return (g) => {
    if (!kept.has(g.id)) {
      kept.set(g.id, happened.flatMap((h, i) => {
        if (h.of !== g.then.of) return [];
        const said = says(g, happened.slice(0, i));
        return [said === null ? null : { value: said.value, right: same(said.value, h.value) }];
      }));
    }
    return kept.get(g.id);
  };
}

/** Whether one guess is an exception to another, which holds wherever it does and in other cases too, and was clearly the better where they said different things. */
function outweighs(narrow, wide, past) {
  if (narrow.when.length <= wide.when.length || !wide.when.every((c) => narrow.when.some((d) => same(c, d)))) return false;
  const [its, other] = [past(narrow), past(wide)];
  const met = its.flatMap((a, i) => (a === null || other[i] === null || same(a.value, other[i].value) ? [] : [[a.right, other[i].right]])).slice(-LATEST);
  // None at hand: it was last tried too long ago. But the wider one spoke at each of its times too, and was wrong where it was right.
  if (met.length === 0) return oddsOf(narrow) >= BETTER;
  return odds(met.filter(([a]) => a).length, met.filter(([, b]) => b).length) >= BETTER;
}

/** What the guesses of a thing say of its next return, weighed; but for those an exception outweighs. */
function expected(of, happened, learned, past) {
  const said = learned.flatMap((g) => {
    const what = g.then.of === of ? says(g, happened) : null;
    return what === null ? [] : [{ ...what, odds: oddsOf(g), id: g.id, g }];
  });
  return weigh(said.filter((a) => !said.some((b) => !same(a.value, b.value) && outweighs(b.g, a.g, past))));
}

/** The likeliest, and what it rests on: of two as likely, the one that the strongest guess says, and then the one drawn first; null where there is none. */
function likeliest(answers) {
  if (answers.length === 0) return null;
  const { value, from } = answers.reduce((a, b) => (b.likely > a.likely || (b.likely === a.likely && b.strongest > a.strongest) ? b : a));
  return { value, from: [...new Set(from)] };
}

const likeliestWays = (ways) => ways.sort((a, b) => b.likely - a.likely).slice(0, WAYS);

/** The things on which what comes of this one may depend, by what was learned: through one another too. */
function bearingOn(of, learned) {
  const found = new Set([of]);
  for (const x of found) {
    for (const g of learned) {
      if (g.then.of !== x) continue;
      for (const c of g.when) for (const term of [c, c.to]) if ("of" in term) found.add(term.of);
      if ("as" in g.then) found.add(g.then.as.of);
    }
  }
  return found;
}

/**
 * What follows. What was not seen is filled in step by step: in each, every other
 * thing on which the one asked about depends, and of which something was learned,
 * returns once, in the order they last came. Where what was learned says different
 * things, each is followed, as likely as it is; and the first time a way says
 * something of what is asked, that is its answer.
 *
 * A return filled in keeps the steps it was drawn from (`steps`), itself the last. So
 * an answer rests on those it was read from and on no other, and is as likely as
 * they are together; and what two ways draw from the same steps is counted once.
 */
function follows({ of, happened, learned, past = pastOf(happened) }) {
  const bearing = bearingOn(of, learned);
  // What has not come of late comes first: it is the longest since it did.
  const lastCame = (x) => happened.findLastIndex((h) => h.of === x);
  const others = [...bearing].filter((x) => x !== of).sort((a, b) => lastCame(a) - lastCame(b));
  const answers = new Map();
  // A step is known by a number: the same where the same was drawn from the same.
  const numbers = new Map();
  const numberOf = (...what) => {
    const k = key(what);
    if (!numbers.has(k)) numbers.set(k, numbers.size);
    return numbers.get(k);
  };
  const inOrder = (steps) => [...steps.keys()].sort((a, b) => a - b);
  const drawnFrom = (read) => new Map(read.flatMap((h) => [...(h.steps ?? [])]));
  let ways = [{ happened, likely: 1 }];
  for (let step = 0; step < STEPS && ways.length > 0; step++) {
    const next = [];
    for (const way of ways) {
      let filled = [way];
      for (const other of others) {
        filled = filled.flatMap((w) => {
          const said = expected(other, w.happened, learned, past);
          if (said.length === 0) return [w];
          return said.map(({ value, likely, from, read }) => {
            const steps = drawnFrom(read);
            steps.set(numberOf(step, other, value, inOrder(steps)), { likely, from });
            return { happened: [...w.happened, { of: other, value, cycle: w.happened.at(-1).cycle, steps }], likely: w.likely * likely };
          });
        });
        filled = likeliestWays(filled);
      }
      for (const w of filled) {
        if (w === way) continue; // Nothing moved: this way leads no further.
        const said = expected(of, w.happened, learned, past);
        if (said.length === 0) next.push(w);
        for (const { value, likely, from, read } of said) {
          const steps = drawnFrom(read);
          const drawn = [...steps.values()];
          answers.set(key([value, inOrder(steps)]), { value, likely: drawn.reduce((n, x) => n * x.likely, likely), from: [...drawn.flatMap((x) => x.from), ...from] });
        }
      }
    }
    ways = likeliestWays(next);
  }
  const byValue = new Map();
  for (const { value, likely, from } of answers.values()) {
    const at = byValue.get(key(value)) ?? { value, likely: 0, from: [] };
    byValue.set(key(value), { value, likely: at.likely + likely, from: [...at.from, ...from] });
  }
  return likeliest([...byValue.values()]);
}

/**
 * What must have been. Of what came since the thing was last seen, the latest that
 * something learned ties to it: each value the thing may have had, by how well it
 * accounts for what came, and by how common it has been. The commoner cause is the
 * likelier, whichever was learned first.
 */
function ledTo({ of, happened, learned }) {
  const names = (g) => g.when.some((c) => c.of === of || c.to.of === of);
  const values = new Map();
  for (const h of happened) if (h.of === of) values.set(key(h.value), h.value);
  for (const g of learned) for (const c of g.when) if (c.of === of && "value" in c.to) values.set(key(c.to.value), c.to.value);
  for (let i = happened.length - 1; i >= 0 && happened[i].of !== of; i--) {
    const came = happened[i];
    const before = happened.slice(0, i);
    const tied = learned.filter((g) => g.then.of === came.of && names(g));
    // What says it as things stood needs no other cause.
    const causes = [...values.values()].flatMap((value) => {
      const as = [...before, { of, value, cycle: came.cycle }];
      const by = tied.filter((g) => {
        const [said, stood] = [says(g, as), says(g, before)];
        return said !== null && same(said.value, came.value) && !(stood !== null && same(stood.value, came.value));
      });
      if (by.length === 0) return [];
      const [{ likely, from }] = weigh(by.map((g) => ({ value, odds: oddsOf(g), id: g.id })));
      const often = happened.filter((h) => h.of === of && same(h.value, value)).length;
      return [{ value, likely: likely * (often + 1), from }];
    });
    if (causes.length > 0) return likeliest(causes);
  }
  return null;
}

/** What its guesses say of a thing by themselves, all that say one thing taken together; and where none speaks, what is said of it by a likeness. */
function byItself({ of, happened, learned, likenesses, past }) {
  const own = expected(of, happened, learned, past);
  if (own.length > 0) return likeliest(own);
  return likeliest(weigh(likenesses.flatMap((a) => saysByLikeness(of, happened, learned, a).map(({ value, g }) => ({ value, odds: oddsOfBoth(oddsOf(g), oddsOf(a)), id: [g.id, a.id] })))));
}

/** What will come; null only where nothing that was learned bears on it. */
function concludes(asked) {
  // What was imagined on the way is no evidence: what the guesses said is read from what happened.
  const question = { ...asked, past: pastOf(asked.happened) };
  return byItself(question) ?? follows(question) ?? ledTo(question);
}

export default () => ({ name: "Geera-2", concludes });
