# Contributing

Thanks for taking a look.

## Setup

```bash
pnpm install
pnpm dev
```

Node 24+ is required. The SQLite file is created on first run at `data/councils.db`.

## Checks

Before opening a pull request:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Where to start

- **Persona quality** — the extraction prompt lives in `src/lib/persona.ts`. If you improve it, add a test that pins the behaviour you care about.
- **Council behaviour** — prompts and the streaming runner live in `src/lib/council.ts`.
- **UI** — the design system is in `src/app/globals.css`. Reuse the existing tokens; do not introduce a second accent colour.
- **Providers** — `src/lib/llm.ts` speaks Anthropic and OpenAI-compatible APIs directly. A new provider should fit the same `chatComplete` / `chatStream` interface.

## Pull requests

- Keep the change scoped. One concern per PR.
- Add a test for anything that can regress silently (parsing, prompt assembly, streaming event handling).
- Do not commit: `data/`, `.env`, API keys, or personas built from someone's private writing without permission.
- If you change the schema, add the migration to `src/lib/db.ts` and note it in the PR. The project currently uses `CREATE TABLE IF NOT EXISTS` rather than a migration framework; keep changes additive.

## Persona ethics

This project models real people's thinking. When contributing starter personas or examples:

- use public-domain or openly licensed material, or material you wrote;
- quote accurately;
- label blind spots as limitations, not insults;
- do not present the persona as the person, or imply endorsement.
