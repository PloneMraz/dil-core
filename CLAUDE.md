<!-- CLAUDE.md -->
The working rules of `dil-core`, the reference implementation of DIL (Data Integration Loop). The rules common to every repository of the workspace are in `../CLAUDE.md`; this file adds only what is particular to this one (Plone, 2026-12-31).

## Read first

Before changing code, the protocol or a document that speaks of either, read these two. They are not loaded by themselves.

1. [`DIL-protocol-v0.4.1.md`](DIL-protocol-v0.4.1.md) is the **law**. Where anything here differs from it, the protocol wins.
2. [`CONTEXT.md`](CONTEXT.md) says how that law is turned into code, what has been settled with Plone, and the mistakes that look natural and break DIL.

How to use each part is in [`GUIDE.md`](GUIDE.md); what is built, what is not and the limits known are in [`STATUS.md`](STATUS.md). [`README.md`](README.md) only introduces the repository, for a reader new to it (Plone, 2026-12-31): details and news go to the other files.

## Coding rules

- **The core in `src/` is written in TypeScript, so that one command checks all of it. Models and bridges may be in any language, as long as they run inside the host, are held to their digest, and every exchange with them is recorded** (Plone, 2026-12-23). What a deployment gives in another language is reached through a JavaScript module (`loadModel`; GUIDE.md, *Before you choose a model*).
- A model carried in `src/mind/models/` is held to its digest, so it is carried as it is: no code imports it, and it is never edited. A better one is another file with another number.
- Every numeric or representational choice is declared in a `decisions.ts` as a `DECIDE@IMPL`, never hardcoded silently and never invented (CONTEXT.md §8).
- No `any` without a stated reason, and no `@ts-nocheck`.
- Files under about 300 lines where possible. Functions and plain objects over classes.
- No telemetry, and no external call beyond what the host's declaration permits.
- No new dependency without asking first.

## Build and test

```bash
pnpm install
pnpm typecheck   # must be 0 errors
pnpm build       # compile to dist/
pnpm test        # build, then every src/**/*.test.ts from dist/
```

## Commit and changelog

- After every change: commit, then add an entry to `CHANGELOG.md` and commit that.
- The message is `feat:`, `fix:`, `docs:` or `chore:` and a short description, then the trailer.
- The entry goes at the top of `## [Unreleased] — <date>`, newest first: `### type: short description`, a line `**Commit:**` with the short hash, what changed and why, and `---`.
