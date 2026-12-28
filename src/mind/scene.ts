/**
 * The form thought works on (protocol v0.4.1 §6.6, §12 tag I): a scene, which is
 * pieces, and where each stood in what was brought.
 *
 * A PIECE IS A SIGN. It is kept as the bridge found it, and says nothing here but that it
 * is the same as another or not. A PLACE is a number: which came before which can be told
 * from it, and nothing else is said of how pieces belong together. What goes with what is
 * for thought to learn (INV-5).
 *
 * WHAT HAS ONE PIECE is that piece: a figure an instrument gives, or a lamp that says
 * "lit", stands as it always did. A scene is only where there is more to tell apart.
 *
 * WHAT CAN BE SAID OF A SCENE (`Mark`): that a piece is in it; that one stands right
 * before another; that one stands before another, however far.
 */

export interface Piece {
  readonly is: unknown;
  readonly at: number;
}
export interface Scene {
  readonly pieces: readonly Piece[];
  /** There, and true, where the bridge could make nothing of what it was given (§6.6). */
  readonly unread?: true;
}
/** Something said of a scene: a piece is there; or stands right before (`next`), or anywhere before (`later`), another. */
export type Mark = { readonly piece: unknown } | { readonly piece: unknown; readonly next: unknown } | { readonly piece: unknown; readonly later: unknown };

const isRecord = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
export const isScene = (x: unknown): x is Scene => isRecord(x) && Array.isArray(x.pieces) && (x.pieces as unknown[]).every((p) => isRecord(p) && "is" in p && typeof p.at === "number");

const key = (value: unknown): string => JSON.stringify(value) ?? "undefined";
export const markKey = (m: Mark): string => ("next" in m ? `${key(m.piece)}>${key(m.next)}` : "later" in m ? `${key(m.piece)}~${key(m.later)}` : key(m.piece));

/** What is wrong with the form of a mark; null: nothing. */
export function markDefect(x: unknown): string | null {
  const fine = isRecord(x) && "piece" in x && Object.keys(x).every((k) => k === "piece" || k === "next" || k === "later") && !("next" in x && "later" in x);
  return fine ? null : "of a scene it is said that a piece is there, or stands right before another, or before another";
}

const marks = new WeakMap<object, ReadonlyMap<string, Mark>>();
/** All that can be said of a scene; gone through once for each. */
export function marksOf(scene: Scene): ReadonlyMap<string, Mark> {
  const known = marks.get(scene);
  if (known !== undefined) return known;
  const out = new Map<string, Mark>();
  const put = (m: Mark): void => void out.set(markKey(m), m);
  const inOrder = [...scene.pieces].sort((a, b) => a.at - b.at);
  inOrder.forEach((p, i) => {
    put({ piece: p.is });
    for (const q of inOrder.slice(i + 1)) {
      if (q.at === p.at) continue;
      if (q.at === p.at + 1) put({ piece: p.is, next: q.is });
      put({ piece: p.is, later: q.is });
    }
  });
  marks.set(scene, out);
  return out;
}

/** The piece that stands right after the first of this kind; undefined where there is none. */
export function pieceAfter(scene: Scene, piece: unknown): Piece | undefined {
  const first = scene.pieces.find((p) => key(p.is) === key(piece));
  return first === undefined ? undefined : scene.pieces.find((p) => p.at === first.at + 1);
}
