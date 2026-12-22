/**
 * The host's own copy of the models a replacement has touched (protocol v0.4.1
 * §9): "the backup MUST hold every model the log names", and the backup is
 * written whole again for each new set of holders, when a model replaced long ago
 * may be on the host's disk no more. So from the start of a trial on, the model in
 * place and the one tried are both kept here, sealed under the store's key as the
 * rest of the store is, in pieces, since a file may be larger than one text can be.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { StoreCipher } from "./cipher.js";
import { piecesDefect, type ModelFileNamed, type ModelInPieces } from "./held-model.js";

export interface ModelKeep {
  has(digest: string): boolean;
  /** Keep a model, if it is not kept already. What it holds is checked against its digest first. */
  keep(model: ModelInPieces): void;
  get(digest: string): ModelInPieces | undefined;
}

export function createModelKeep(dir: string, cipher: StoreCipher): ModelKeep {
  const index = (digest: string): string => path.join(dir, digest, "index.sealed");
  const has = (digest: string): boolean => /^[0-9a-f]{64}$/.test(digest) && fs.existsSync(index(digest));
  return {
    has,
    keep(model) {
      if (has(model.digest)) return;
      const defect = piecesDefect(model);
      if (defect !== null) throw new Error(defect);
      const at = path.join(dir, model.digest);
      fs.mkdirSync(at, { recursive: true });
      model.files.forEach((f, i) => {
        for (let p = 0; p < f.pieces; p++) {
          const b = f.piece(p);
          fs.writeFileSync(path.join(at, `${i}-${p}.sealed`), cipher.sealBlock(`model:${model.digest}:${i}`, p, Buffer.from(b.buffer, b.byteOffset, b.byteLength)), { flush: true });
        }
      });
      // Last, and whole or not at all: a stop before it leaves a model that is not kept yet.
      const files = model.files.map((f) => ({ name: f.name, digest: f.digest, bytes: f.bytes, pieces: f.pieces }));
      const tmp = `${index(model.digest)}.tmp`;
      fs.writeFileSync(tmp, cipher.sealObject(`model:${model.digest}`, JSON.stringify(files)), { flush: true });
      fs.renameSync(tmp, index(model.digest));
    },
    get(digest) {
      if (!has(digest)) return undefined;
      const files = JSON.parse(cipher.openObject(`model:${digest}`, fs.readFileSync(index(digest), "utf8"))) as (ModelFileNamed & { readonly pieces: number })[];
      return {
        digest,
        files: files.map((f, i) => ({ ...f, piece: (p) => cipher.openBlock(`model:${digest}:${i}`, p, fs.readFileSync(path.join(dir, digest, `${i}-${p}.sealed`))) })),
      };
    },
  };
}
