# Architecture

## Shape of the system

```
Browser
  │  server components (reads) / server actions (writes)
  ▼
Next.js 16 (Node runtime)
  ├── SQLite via node:sqlite          data/councils.db
  ├── persona pipeline                prompt → JSON → review → save
  └── council runner                  parallel streams → synthesis
        │
        ▼
  Provider HTTP API (Anthropic or OpenAI-compatible)
```

There is no queue, no worker, and no external database. A council turn runs inside the request that streams it. That is a deliberate tradeoff: the project stays a single process you can run anywhere, at the cost of losing in-flight turns if the server restarts.

## Data model

All ids are UUIDs except the seeded starter personas and demo session, which use stable ids so documentation can link to them.

| Table | Purpose |
| --- | --- |
| `users` | Local accounts: email, name, scrypt password hash |
| `auth_sessions` | SHA-256 hashes of session tokens, expiry, user id |
| `personas` | Structured profile + JSON columns for voice, worldview, positions, quotes, blind spots |
| `sources` | The raw material: kind, title, url, content, word count |
| `councils` | A named table, owned by a user |
| `council_members` | Ordered join table between councils and personas |
| `sessions` | One conversation at a council, with an optional public `share_id` |
| `turns` | One question in a session; holds the synthesis JSON |
| `replies` | One persona's opening answer to one turn |
| `rebuttals` | One persona's response after hearing the other openings |
| `settings` | Key/value store for model configuration |

### Why JSON columns

The persona schema is rich and changes faster than the rest of the app. Storing `voice`, `worldview`, `positions`, `quotes`, and `blind_spots` as JSON keeps the relational model small and the migration surface low. The tradeoff is that you cannot query "all personas who believe X" in SQL; that belongs in a future embedding/search layer, not in this one.

### Source ids and evidence

Sources are labelled `s1`, `s2`, … inside the extraction prompt. The model is instructed to reference those labels in `positions[].source_ids` and `quotes[].source_id`. When the persona is saved, `createPersona` creates real UUIDs for each source and remaps the labels. That is why the client must send sources in the same order it sent them for extraction.

This is a soft guarantee: the model can still hallucinate a quote. The review step is the human check, and the source panel on the persona page is the audit trail.

## Persona pipeline

1. **Input validation** — `zod` validates identity, source count, and per-source length (40–60,000 chars).
2. **Prompt assembly** — `buildExtractionMessages` truncates to 12,000 chars per source and 48,000 total, wraps each in `<source id="s1" kind="…">`, and asks for one JSON object with a fixed shape.
3. **Generation** — `chatComplete` at temperature 0.3. On parse failure the model gets one repair attempt with the validation error.
4. **Normalisation** — `normalizeDraft` trims, dedupes, and caps arrays.
5. **Review** — the wizard lets the user edit every field. Nothing is saved before this.
6. **Persistence** — `createPersona` writes the persona and its sources in one transaction.

**Offline fallback.** With no key, `heuristicPersona` builds a draft from the source text: sentence extraction, frequent words for vocabulary, a domain dictionary with word-boundary matching, a thesis sentence for the one-liner, and a first-person → third-person rewrite for the summary. It is labelled as a draft in the UI. It exists so the product can be evaluated without a key, not to pretend it is equivalent.

## Council run

`POST /api/turns/[turnId]/run` returns `application/x-ndjson`. Events:

```
{ type: "persona_start",  personaId }
{ type: "persona_delta",  personaId, text }
{ type: "persona_done",   personaId }
{ type: "persona_error",  personaId, message }
{ type: "rebuttal_start", personaIds }
{ type: "rebuttal_persona_start", personaId }
{ type: "rebuttal_delta", personaId, text }
{ type: "rebuttal_done",  personaId }
{ type: "rebuttal_error", personaId, message }
{ type: "synthesis_start" }
{ type: "done",           synthesis }
{ type: "synthesis_error", message }
```

`runCouncilTurn` starts every persona stream concurrently and pushes events into a queue. The async generator drains that queue and yields to the HTTP response, so replies interleave naturally without waiting for the slowest model.

Each opening reply is persisted when it completes (`saveReply` upserts, so retries are safe). After every opening has landed, the runner emits `rebuttal_start` with the personas that actually answered, then runs the rebuttal phase the same way. Rebuttals are written to their own table so a turn can be re-read as two rounds. The synthesis is a separate non-streaming call: the UI shows a "reading the room" state rather than raw JSON.

### Prompt design

The persona system prompt contains:

- identity and summary;
- beliefs, heuristics, things they distrust;
- voice: tone, rhythm, vocabulary, moves;
- up to five positions and four verbatim quotes;
- rules: first person, take a position, do not invent facts, 120–200 words, end with an instruction or sharper question.

The rebuttal prompt gets the speaker's own opening plus the other openings (trimmed to 900 characters each). It is told to respond to the room rather than repeat the opening, to name at least one other councillor, and to end with the single condition they would add to the recommendation.

The clerk prompt is deliberately neutral: it must not add its own opinion, must use exact councillor names, must name real conflicts rather than cosmetic ones, and must return a decision rule rather than "it depends". It receives both rounds and must fill `movements` with who moved and how, so the effect of the rebuttal round is legible rather than implied.

### Follow-ups

A follow-up turn includes the persona's own answers from the last two turns, not the whole transcript. This keeps prompts bounded and prevents the model from drifting into summarizing the conversation instead of answering the new question.

## Auth

Local accounts only. Passwords use `scrypt` with a random 16-byte salt. Session tokens are 32 random bytes, stored as SHA-256 hashes; the raw token lives in an `httpOnly`, `sameSite=lax` cookie for 30 days. `secure` is on in production unless `ALLOW_INSECURE_COOKIES=true` is set for local HTTP.

There is no password reset, email verification, or OAuth. This is intentional for a self-hosted single-tenant tool. If you host it for strangers, put it behind an identity-aware proxy or add an auth provider.

## Security notes

- **SSRF.** The URL importer accepts only `http`/`https`, rejects embedded credentials, and blocks loopback, private IPv4, link-local, and common private IPv6 ranges. DNS rebinding is not handled; a multi-tenant deployment needs egress controls.
- **Prompt injection.** Sources are untrusted text. The extraction prompt wraps them in tags and asks for JSON only, but a hostile source can still bias a persona. The human review step is the control.
- **Secrets.** Model keys are encrypted with AES-256-GCM when `APP_SECRET` is set; otherwise stored with a `plain:` prefix. The key never goes to the browser.
- **Share links.** Sharing is opt-in per session and returns a 404 when made private again. Sessions are readable by anyone with the link while public.
- **No telemetry.** The app makes outbound requests only to the configured model provider and to URLs the user explicitly asks it to fetch.

## Known limitations

- Long source sets are truncated, not retrieved. A 200k-word corpus loses detail.
- There is one rebuttal per councillor, not an open-ended back-and-forth. A second cross-examination round would be a different product surface.
- Demo mode answers are templated from the profile and should not be treated as model output.
- The UI is English-only.
- There is no rate limiting, background job queue, or horizontal scaling.

## Testing

`vitest` covers the parts where a silent regression would be expensive:

- extraction JSON parsing and prompt assembly;
- heuristic drafting (third-person summary, thesis selection, domain matching);
- demo reply uniqueness and relevance filtering;
- rebuttal prompt assembly and demo rebuttals;
- synthesis schema validation;
- URL safety and HTML-to-text;
- password hashing.

Browser-level checks were run manually across landing, auth, persona creation, council creation, streaming, sharing, and mobile layouts.
