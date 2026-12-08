# councils

**A table for the minds you trust.**

Councils is an open-source tool for building personas from what people actually wrote — a LinkedIn profile, a thread, an essay, a talk transcript — and seating three to six of them at one table to advise you.

Not a chatbot wearing a famous person's name. A persona here is a structured model of how someone reasons: their beliefs, heuristics, recurring arguments, and voice, with verbatim quotes and source ids attached. The council answers independently first, so agreement is earned rather than performed. Then each councillor gets one rebuttal after hearing the room, and a clerk maps the consensus, the fault lines, what moved, and the sharpest objection to the emerging answer.

![A council session](docs/screenshots/session.png)

## Quickstart

Requires **Node.js 24+** and **pnpm**.

```bash
git clone https://github.com/oeduardopontes/councils.git
cd councils
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

In development there is a seeded demo table:

- **Demo login:** `demo@councils.local` / `convene-demo`
- **Public example session:** [`/s/demo-session`](http://localhost:3000/s/demo-session)
- **Starter library:** five personas built from public-domain texts

### No model key? Demo mode.

Councils runs end to end without a key. Persona extraction falls back to a simple offline draft, and council replies are generated from each persona's recorded profile. It is enough to feel the shape of the product, not enough to trust the answers.

The pre-written demo session is real copy, not generated. Live demo-mode sessions are clearly labelled and intentionally formulaic.

Add a key in **Settings** for real extraction and deliberation.

## Add a model

Councils is bring-your-own-model. Configure it in the app at `/settings`, or through environment variables.

| Provider | Default model | Key required |
| --- | --- | --- |
| Anthropic | `claude-sonnet-4-5` | yes |
| OpenAI | `gpt-4.1` | yes |
| OpenRouter | `anthropic/claude-sonnet-4.5` | yes |
| Ollama | `llama3.2` | no (local) |

The key is stored in your local SQLite file. Set `APP_SECRET` and it is encrypted at rest with AES-256-GCM; without it the key is stored with a `plain:` marker. Model names drift — edit the model field if a default has been retired.

```bash
# Or keep model config out of the database:
LLM_PROVIDER=anthropic
LLM_MODEL=claude-sonnet-4-5
ANTHROPIC_API_KEY=sk-ant-...
```

## How a persona is built

1. **Read.** Paste text, upload `.txt` / `.md` / `.csv` / `.json`, or fetch a public page. Sources stay attached to the persona.
2. **Distill.** The model returns a structured draft: summary, one-liner, domains, voice (tone, rhythm, vocabulary, moves), worldview (beliefs, heuristics, distrust), positions, blind spots, and verbatim quotes. Every quote and position points at a source id.
3. **Review.** The draft is fully editable before it is saved. Nothing is written to the library until you approve it.

**On LinkedIn and X:** both block automated readers, and scraping them is against their terms. Councils does not try. Copy the text, use LinkedIn's official data export, or paste the post. The URL importer is for public pages that allow it; it rejects local and private addresses.

The starter library uses public-domain figures (Marcus Aurelius, Ada Lovelace, Machiavelli, Mary Wollstonecraft, Seneca) because their writing can be shipped and quoted without likeness or licensing problems. Replace them with the people you actually cite.

## How a session runs

When you ask a question:

1. Every councillor answers **in parallel, streamed token by token** into its own card.
2. Each one gets a system prompt built from its profile: beliefs, heuristics, voice, positions, and a handful of verbatim quotes. It is told to take a position, stay inside what it can plausibly know, and never invent biography or quotes.
3. **The room responds.** Each councillor reads the others' openings and gets one rebuttal: where they were wrong, where the others are wrong, and the one condition they would add to the recommendation. This is where the argument actually happens.
4. A neutral **clerk** receives the opening answers and the rebuttals and returns structured JSON: `consensus`, `disagreements` (with names), `movements`, `sharpest_objection`, `recommendation`, `next_actions`, `open_questions`, `confidence`. The `movements` field is the part that makes the rebuttal round visible: who moved, and how.
5. Everything is persisted, so a session can be revisited, continued, or shared read-only with a link.

The point is not the average of the answers. It is the disagreement you did not see, named precisely.

## Screens

| Personas | A session |
| --- | --- |
| ![Persona detail](docs/screenshots/persona.png) | ![Session](docs/screenshots/session-mobile.png) |

## Desktop

A local-first macOS app lives at [councils-desktop](https://github.com/oeduardopontes/councils-desktop). It is a Tauri + Rust build of the same council: name and Gemini key on first run, key in macOS Keychain, SQLite on disk, the fixed Long View table, and the same openings, rebuttals, and synthesis. No Node process, no local server.

## Self-hosting

Councils is a long-running Node server with a SQLite file. It is not built for serverless platforms.

```bash
pnpm build
pnpm start
```

If you serve it over plain HTTP locally, set `ALLOW_INSECURE_COOKIES=true` or the session cookie will not stick. Behind HTTPS, leave it false.

### Docker

```bash
docker compose up --build
```

The database lives in the `councils-data` volume at `/data/councils.db`.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | `./data/councils.db` | SQLite file location |
| `APP_SECRET` | unset | Encrypts the stored model key; keep it stable |
| `SEED_DEMO` | `true` | Seed the public example session and demo account |
| `DEMO_LOGIN` | `true` in dev, `false` in prod | Show the one-click demo login |
| `ALLOW_INSECURE_COOKIES` | `false` | Allow the session cookie over plain HTTP |
| `LLM_PROVIDER` | `mock` | `anthropic`, `openai`, `openrouter`, `ollama`, `mock` |
| `LLM_MODEL` | provider default | Model id |
| `LLM_API_KEY` | unset | Key when not stored in Settings |
| `LLM_BASE_URL` | provider default | Proxy, Azure, or local endpoint |

### Public-instance checklist

- Set `DEMO_LOGIN=false` (the example session can stay public).
- Set a strong, stable `APP_SECRET`.
- Serve over HTTPS.
- Back up the SQLite file, or use a volume with snapshots.
- Add rate limiting at the proxy if you expect strangers.

## Data and privacy

- Accounts, personas, sources, councils, and sessions live in one SQLite file on your machine.
- There is no telemetry, analytics, or third-party auth.
- Prompts and source excerpts go to the model provider you configure. Nothing else leaves the server.
- The URL importer runs server-side. It blocks `localhost`, private IPv4 ranges, and non-HTTP schemes; it does not defend against DNS rebinding, so run untrusted multi-user instances behind network controls.
- Personas are made from material **you** supply. You are responsible for having the right to use it, and for how you present a real person's views. The starter library is public domain for this reason.

## Architecture

- **Next.js 16** App Router, **React 19**, **TypeScript**, **Tailwind CSS 4**
- **SQLite through `node:sqlite`** — no ORM, no native build step, no external database
- **Zod** for every boundary: extraction drafts, synthesis, API input, settings
- **Direct provider fetch** for Anthropic and OpenAI-compatible APIs; no model SDK to keep in sync
- **NDJSON streaming** from a route handler for parallel persona replies
- Server actions for forms and mutations; server components for reads

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, request flow, and tradeoffs.

```
src/
  app/            routes, server actions, API handlers
  components/     UI, session room, wizard, cards
  lib/
    db.ts         schema + connection
    repo.ts       typed queries
    persona.ts    extraction prompt, schema, offline fallback
    council.ts    persona prompts, synthesis, streaming runner
    llm.ts        provider config and streaming clients
    seed.ts       starter library + demo session
```

## Development

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The unit suite covers extraction parsing, heuristic drafting, demo replies, synthesis validation, URL safety, and password hashing.

## Roadmap

- A **cross-examination** mode: direct a follow-up at one councillor and make them defend it.
- Import LinkedIn data exports (`.zip`) and PDFs directly.
- Edit and re-distill an existing persona, with a diff against the old profile.
- Retrieval over long source sets instead of truncation.
- Council templates ("the operator's table", "the long view").
- A browser extension for capturing pages you are already reading.
- Portuguese (pt-BR) interface.
- Hosted demo instance.

## Lineage

This is a rebuild of two earlier Flask experiments: [council-app](https://github.com/oeduardopontes/council-app) (an executive council of fixed agents) and [deejay-app](https://github.com/oeduardopontes/deejay-app) (music-industry mentors). The deliberation loop and progress UI carried over; the persona model, evidence trail, SQLite storage, streaming, and interface are new.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). If you build a persona from someone's writing, do not commit it without permission — and do not commit API keys.

## License

MIT. See [LICENSE](LICENSE).
