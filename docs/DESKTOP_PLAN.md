# Councils Desktop — Implementation Plan

**Goal:** a locally built macOS `.app` / `.dmg` for Apple Silicon that opens without an account, asks for a name and a Gemini API key, and runs the default council — *The Long View* (Marcus Aurelius, Ada Lovelace, Niccolò Machiavelli) — with streamed openings, one rebuttal each, and a synthesized recommendation. Sessions persist locally between launches.

**Build target:** `councils-desktop`, version `0.1.0`, unsigned, arm64 only. No notarization, no App Store, no auto-update.

---

## 1. Definition of done

The build is done when all of these are true on a clean Mac:

- [ ] `pnpm tauri build` produces `Councils.app` and `Councils_0.1.0_aarch64.dmg`.
- [ ] First launch asks for a name and a Gemini API key; an invalid key is rejected with a readable error.
- [ ] The key is stored in macOS Keychain, never in SQLite, logs, or the frontend.
- [ ] The default table shows three seated personas.
- [ ] Asking a question streams three openings in parallel, then three rebuttals, then a synthesis with consensus, fault lines, what moved, sharpest objection, recommendation, next actions, and open questions.
- [ ] Quitting and reopening preserves the profile, the key, sessions, turns, replies, and rebuttals.
- [ ] No Node process, no local HTTP server, no login, no browser tab.
- [ ] `cargo test`, `pnpm typecheck`, and `pnpm build` pass.
- [ ] The app launches from Finder and writes data to `~/Library/Application Support/com.councils.desktop/`.

---

## 2. Scope

### In

- Single local profile: a display name.
- One provider: Gemini, one configurable model, default a current Flash model.
- One default council: *The Long View*, three fixed personas.
- Council session: question → three parallel openings → three rebuttals → clerk synthesis.
- Follow-up questions in the same session; session history.
- Settings: change name, replace key, test key, change model, open data folder.
- Local SQLite; local Keychain; offline except Gemini calls.
- Unsigned macOS arm64 app and DMG.

### Out (for this version)

- Registration, email, password, accounts, multi-user.
- Persona creation, editing, deletion; source ingestion.
- Council creation, editing, deletion; seat picker.
- Sharing links, sync, cloud, multi-device.
- Anthropic/OpenAI/OpenRouter/Ollama.
- Auto-update, notarization, code signing, Windows/Linux builds.
- Persona detail pages, source browser, export.
- Telemetry.

### Assumptions

- The default table is the curated three from the web demo: Marcus Aurelius, Ada Lovelace, Niccolò Machiavelli.
- All five starter personas are seeded in the database; only three are seated. This keeps the future seat picker cheap.
- Gemini Flash is the default; the model id lives in one Rust constant and is editable in Settings.
- A separate repository is preferred over folding Tauri into the Next.js repo:
  - `councils` stays the web reference.
  - `councils-desktop` is the native app.
  - Sharing the design tokens, persona seed, and prompts is a copy at v0, not a shared package.

---

## 3. Stack decision

| Layer | Choice | Why |
| --- | --- | --- |
| Shell | Tauri 2 | Native macOS window, small app, no Node runtime, clean path to Windows/Linux |
| Backend | Rust | Local SQLite, Gemini client, streaming, no local HTTP server |
| Frontend | React 19 + TypeScript + Vite | Reuse the existing components and design system with minimal rewrite |
| Styling | Tailwind CSS 4 + existing tokens | Keep the paper/ink/cobalt visual language |
| Database | `rusqlite` (bundled SQLite) | No system dependency, migrations under our control |
| HTTP | `reqwest` + `rustls` | Streaming SSE, no OpenSSL dependency |
| Key storage | `keyring` crate → macOS Keychain | Key never touches the database |
| Fonts | `@fontsource` packages | Bundled, no network at runtime |

Rejected: bundling Next.js as a Tauri sidecar. It brings Node and a local server back, lands around 100 MB, and doubles the failure surface for little gain.

---

## 4. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ Councils.app (Tauri 2)                                      │
│                                                             │
│  ┌───────────────────────────┐      ┌────────────────────┐  │
│  │ React / Vite (WKWebView)  │      │ Rust core          │  │
│  │                           │ IPC  │                    │  │
│  │ Onboarding                │◄────►│ commands           │  │
│  │ Table + sessions          │      │ SQLite (rusqlite)  │  │
│  │ Session room              │      │ council runner     │  │
│  │ Settings                  │      │ Gemini client      │  │
│  └───────────────────────────┘      │ Keychain           │  │
│              ▲                      └─────────┬──────────┘  │
│              │ events (council://event)       │             │
│              └────────────────────────────────┘             │
└─────────────────────────────────────────────────┬───────────┘
                                                  │ HTTPS
                                                  ▼
                                  generativelanguage.googleapis.com
```

- No local HTTP server. The webview talks to Rust through `invoke` and `listen`.
- Network requests originate in Rust, so the frontend CSP can stay strict (`default-src 'self'`).
- Streaming is emitted as Tauri events, not NDJSON over HTTP.

---

## 5. Repository layout

New repository: `oeduardopontes/councils-desktop`.

```
councils-desktop/
├── package.json
├── pnpm-lock.yaml
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles.css                    # tokens + base, ported from the web app
│   ├── lib/
│   │   ├── tauri.ts                  # typed invoke/listen wrappers
│   │   ├── events.ts                 # CouncilEvent types
│   │   └── format.ts
│   ├── components/
│   │   ├── Seal.tsx
│   │   ├── PersonaCard.tsx
│   │   ├── TurnBlock.tsx
│   │   ├── SynthesisPanel.tsx
│   │   ├── SessionRoom.tsx
│   │   └── ...
│   └── screens/
│       ├── Onboarding.tsx
│       ├── Table.tsx
│       ├── Session.tsx
│       └── Settings.tsx
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/default.json
│   ├── icons/
│   └── src/
│       ├── main.rs
│       ├── lib.rs
│       ├── state.rs
│       ├── models.rs
│       ├── db.rs
│       ├── seed.rs
│       ├── personas.json
│       ├── gemini.rs
│       ├── council.rs
│       ├── commands.rs
│       └── keychain.rs
├── .github/workflows/macos.yml
└── README.md
```

---

## 6. Data model

SQLite at `~/Library/Application Support/com.councils.desktop/councils.db`.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);  -- gemini_model

CREATE TABLE personas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  org TEXT NOT NULL DEFAULT '',
  accent TEXT NOT NULL DEFAULT 'cobalt',
  summary TEXT NOT NULL DEFAULT '',
  one_liner TEXT NOT NULL DEFAULT '',
  domains_json TEXT NOT NULL DEFAULT '[]',
  voice_json TEXT NOT NULL DEFAULT '{}',
  worldview_json TEXT NOT NULL DEFAULT '{}',
  positions_json TEXT NOT NULL DEFAULT '[]',
  quotes_json TEXT NOT NULL DEFAULT '[]',
  blind_spots_json TEXT NOT NULL DEFAULT '[]',
  style TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE councils (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE council_members (
  council_id TEXT NOT NULL REFERENCES councils(id) ON DELETE CASCADE,
  persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (council_id, persona_id)
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  council_id TEXT NOT NULL REFERENCES councils(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE turns (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  index_no INTEGER NOT NULL,
  question TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  synthesis_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE replies (
  id TEXT PRIMARY KEY,
  turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE rebuttals (
  id TEXT PRIMARY KEY,
  turn_id TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

Schema version in `PRAGMA user_version`; migrations are additive and run at startup. Seed is idempotent (`INSERT OR IGNORE`) and runs after migrations.

### Seed

- Five personas ported from `councils/src/lib/seed.ts`.
- One council `c-long-view`, *The Long View*, with Marcus Aurelius, Ada Lovelace, Niccolò Machiavelli (positions 0, 1, 2).
- Quote source ids are flattened to source labels (`"Meditations"`, `"Notes on the Analytical Engine"`, `"The Prince"`) for v0. The `sources` table returns when persona editing lands.

---

## 7. Gemini integration

### Configuration

- Base: `https://generativelanguage.googleapis.com/v1beta`
- Auth: `x-goog-api-key` header, never a URL query string.
- Default model: a current Flash model, verified at implementation time; constant `DEFAULT_MODEL`.
- Stream: `POST /models/{model}:streamGenerateContent?alt=sse`
- Key test: `GET /models?pageSize=1` with the key header.

### Requests

Openings and rebuttals (plain text):

```json
{
  "systemInstruction": { "parts": [{ "text": "..." }] },
  "contents": [{ "role": "user", "parts": [{ "text": "..." }] }],
  "generationConfig": { "temperature": 0.7, "maxOutputTokens": 700 }
}
```

Synthesis (JSON mode):

```json
{
  "systemInstruction": { "parts": [{ "text": "..." }] },
  "contents": [{ "role": "user", "parts": [{ "text": "..." }] }],
  "generationConfig": {
    "temperature": 0.2,
    "maxOutputTokens": 1800,
    "responseMimeType": "application/json"
  }
}
```

### Streaming parser

- Buffer bytes across chunks; decode UTF-8 safely at line boundaries.
- Process `data: {...}` lines; ignore comments and empty lines.
- Extract `candidates[0].content.parts[*].text`.
- Surface `promptFeedback.blockReason`, `finishReason`, and `error.message` as readable errors.
- Timeouts: 60 s per call, 180 s per turn. Cancellation flag checked between chunks.

### Error mapping

| Condition | UI message |
| --- | --- |
| 400 / 403 invalid key | "Gemini rejected this key. Check it in Settings." |
| 404 model | "That model is not available for this key." |
| 429 | "Gemini rate limit reached. Wait a minute and try again." |
| safety block | "The response was blocked by Gemini's safety filters." |
| network | "Could not reach Gemini. Check your connection." |

Never include the key in errors or logs.

### Key storage

- Onboarding: validate, then store in Keychain:
  - service `com.councils.desktop`
  - account `gemini_api_key`
- `has_key` command only returns a boolean.
- Settings can replace or clear the key.
- Dev fallback: `GEMINI_API_KEY` environment variable, only when Keychain is empty and the build is debug.

---

## 8. Council engine

Ported from the web app:

1. Load the council and its personas.
2. Openings: one Gemini stream per persona, in parallel (`futures::future::join_all` / `tokio::spawn`), each saved as it completes.
3. Rebuttals: after all openings, each persona receives its own opening plus the other openings, and returns one rebuttal (80–140 words). Saved as it completes.
4. Synthesis: one JSON-mode call with openings + rebuttals. Parse into `Synthesis`; retry once on parse failure.
5. Persist synthesis and emit `done`.

Prompt builders to port verbatim from `src/lib/council.ts`:

- `persona_system_prompt`
- `build_reply_messages` (including the last two turns of history)
- `build_rebuttal_messages`
- `build_synthesis_messages`

Add unit tests with snapshot strings so prompt drift is visible.

### Synthesis type

```rust
#[derive(Serialize, Deserialize)]
struct Synthesis {
    #[serde(default)] consensus: Vec<String>,
    #[serde(default)] disagreements: Vec<Disagreement>,
    #[serde(default)] movements: Vec<String>,
    #[serde(default)] sharpest_objection: String,
    #[serde(default)] recommendation: String,
    #[serde(default)] next_actions: Vec<String>,
    #[serde(default)] open_questions: Vec<String>,
    #[serde(default = "default_confidence")] confidence: String,
}
```

Unknown fields ignored; missing arrays default to empty. `movements` is required by the UI but defaults for old/partial data.

### Concurrency and cancellation

- Store `AbortHandle`s per running turn in `AppState`.
- `cancel_turn(turn_id)` aborts all persona tasks for that turn.
- On window close / app exit, cancel all running turns, then close the DB.
- `run_turn` is idempotent: `saveReply`/`saveRebuttal` upsert, so retrying an incomplete turn is safe.
- On startup, a turn with openings but no synthesis shows "This round did not finish" with a retry action.

---

## 9. Screens and UX

### Onboarding (first run only)

- Left: the same dark editorial panel, wordmark, one line of product copy.
- Right: "Take your seat."
  - Name (required, 1–80 chars).
  - Gemini API key (required; password field).
  - "Test key and open the table" — validates the key, saves it to Keychain, writes the profile, enters the app.
  - Link: "Get a key" opens `https://aistudio.google.com/apikey` in the default browser.
- Errors inline; no account creation.

### The table (default screen)

- Header: "The Long View", description, three seated personas.
- Composer: "What are you actually deciding?" + optional context.
- "Convene" creates a session, opens the session screen, and starts the turn.
- Recent sessions list (date, title) → reopen.
- Footer: name, Settings, Quit.

### Session

- Header: council name, session title, date.
- Round 01: question, three answer cards streaming.
- Round 02: "The room responds", three compact rebuttal cards.
- Synthesis: recommendation, consensus, fault lines, what moved, sharpest objection, next actions, unsettled questions, confidence.
- Follow-up composer at the bottom; continues the same session.
- States: waiting, streaming, error, retry.

### Settings

- Name (editable).
- Gemini key status: "Saved in Keychain" / "Not set"; replace, test, clear.
- Model id, defaulting to the Flash model.
- Data folder path + "Open in Finder".
- Version.
- Quit.

### Visual

- Reuse tokens and components from `councils`: paper `#f5f3ed`, ink `#16171b`, cobalt `#1f36d6`, brass `#7d5a1c`; Newsreader for display, Instrument Sans for UI, IBM Plex Mono for labels.
- Window: 1280×860, min 1024×720, default title bar.
- No new visual language; this is the same product in a native frame.

---

## 10. Commands and events

### Commands

```rust
#[tauri::command] fn bootstrap() -> Bootstrap;
#[tauri::command] fn save_profile(name: String) -> Result<Profile>;
#[tauri::command] fn save_api_key(key: String) -> Result<()>;   // tests key, stores in Keychain
#[tauri::command] fn clear_api_key() -> Result<()>;
#[tauri::command] fn test_api_key() -> Result<()>;
#[tauri::command] fn create_session(question: String, context: String) -> Result<CreatedTurn>;
#[tauri::command] fn create_turn(session_id: String, question: String, context: String) -> Result<String>;
#[tauri::command] fn run_turn(turn_id: String, app: AppHandle) -> Result<()>; // spawns
#[tauri::command] fn cancel_turn(turn_id: String) -> Result<()>;
#[tauri::command] fn get_session(session_id: String) -> Result<SessionDetail>;
#[tauri::command] fn list_sessions(limit: u32) -> Result<Vec<SessionSummary>>;
#[tauri::command] fn get_personas() -> Result<Vec<Persona>>;
#[tauri::command] fn get_settings() -> Result<Settings>;
#[tauri::command] fn save_model(model: String) -> Result<()>;
#[tauri::command] fn open_data_folder(app: AppHandle) -> Result<()>;
```

`run_turn` returns after spawning; the frontend must call `get_session` on mount and listen before calling `run_turn`.

### Event payload

Single Tauri event: `council://event`.

```ts
type CouncilEvent =
  | { type: "start"; turnId: string; personas: { id: string; name: string }[] }
  | { type: "persona_start"; turnId: string; personaId: string }
  | { type: "persona_delta"; turnId: string; personaId: string; text: string }
  | { type: "persona_done"; turnId: string; personaId: string }
  | { type: "persona_error"; turnId: string; personaId: string; message: string }
  | { type: "rebuttal_start"; turnId: string; personaIds: string[] }
  | { type: "rebuttal_persona_start"; turnId: string; personaId: string }
  | { type: "rebuttal_delta"; turnId: string; personaId: string; text: string }
  | { type: "rebuttal_done"; turnId: string; personaId: string }
  | { type: "rebuttal_error"; turnId: string; personaId: string; message: string }
  | { type: "synthesis_start"; turnId: string }
  | { type: "done"; turnId: string; synthesis: Synthesis }
  | { type: "synthesis_error"; turnId: string; message: string };
```

The frontend filters by `turnId` so a stale event cannot land in a new session.

---

## 11. Security and privacy

- Keychain only; no key in SQLite, logs, crash reports, or the webview.
- CSP: `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'`.
- Tauri capabilities: minimal core permission; no shell, no filesystem plugin, no arbitrary network from the webview.
- All Gemini traffic originates in Rust.
- Render replies as plain text (`white-space: pre-wrap`), never HTML.
- Cap question/context lengths (4,000 chars each) and key length (400).
- No telemetry, analytics, or update pings.
- Data folder is user-owned; "Open in Finder" is the only file-system affordance.

---

## 12. Packaging

- `tauri.conf.json`:
  - `productName: "Councils"`
  - `identifier: "com.councils.desktop"`
  - `version: "0.1.0"`
  - window 1280×860, min 1024×720
  - targets: `["app", "dmg"]`
  - macOS minimum 12.0
- Bundle fonts and all assets locally.
- App icon generated from the existing council mark; 1024px source.
- `pnpm tauri build` → `src-tauri/target/release/bundle/macos/Councils.app` and `.../dmg/Councils_0.1.0_aarch64.dmg`.
- Unsigned. On another Mac, Gatekeeper will warn; right-click → Open, or `xattr -dr com.apple.quarantine /Applications/Councils.app`.
- No auto-update.
- Build time: first release ~5–10 min; incremental ~1–2 min.
- Size target: under 30 MB.

---

## 13. Milestones

| Milestone | Work | Estimate | Done when |
| --- | --- | --- | --- |
| **M0 — Toolchain** | Install rustup + Tauri CLI, scaffold Vite/React/Tauri, window, icon, `cargo test` | 0.5–1 day | `pnpm tauri dev` opens a window; blank app builds |
| **M1 — Local foundation** | SQLite migrations, seed personas/council, profile, Keychain wrapper, bootstrap | 1–1.5 days | Seeded data loads; name saves; key stores/reads |
| **M2 — Gemini** | SSE client, key validation, single persona stream, persistence, errors | 1–1.5 days | One persona streams into the DB and UI |
| **M3 — Council** | Parallel openings, rebuttals, synthesis JSON, follow-ups, history | 1.5–2 days | Full three-person round with rebuttals and synthesis |
| **M4 — Interface** | Onboarding, table, session, settings; port components/tokens | 2–3 days | Real use is pleasant; empty/loading/error states covered |
| **M5 — Packaging** | Icons, config, unsigned `.app`/`.dmg`, fresh-user test | 0.5–1 day | App launches from Finder and persists data |
| **M6 — Hardening** | Cancellation, retries, logging, tests, README, QA | 1 day | Acceptance checklist passes |

**Total: 7.5–11 dev-days.** With an agent doing the implementation, expect **4–6 working sessions**; the variability is Gemini streaming quirks and UI porting, not the Rust core.

---

## 14. Test plan

### Automated

- Rust:
  - SSE parser: split chunks, multi-line data, UTF-8 across boundaries, error payloads.
  - Prompt snapshots for opening, rebuttal, synthesis.
  - Synthesis deserialization: complete, missing `movements`, unknown fields, bad confidence.
  - DB: migration from empty, seed idempotence, session/turn/reply round-trip.
  - Keychain abstraction with an in-memory test implementation.
- Frontend:
  - `tsc --noEmit`.
  - `vite build`.
  - Reducer tests for stream events (optional).

### Manual acceptance

1. Fresh app, no profile: onboarding appears.
2. Invalid key: clear error; no profile persisted.
3. Valid key: table appears; key status says Keychain.
4. Ask a question: three openings stream; rebuttal section appears; synthesis includes "What moved".
5. Follow-up: second round uses prior context.
6. Quit mid-stream: reopen shows partial turn with retry; retry completes.
7. Quit and reopen: profile, key status, session history intact.
8. Remove key in Settings: asking shows a key-required state.
9. Quit/reopen with no network: history readable; ask shows a network error.
10. Launch from Finder with a clean data folder: entire flow works.

### Performance targets

- App launch < 2 s.
- First token typically < 3 s on a normal connection (provider-dependent).
- Full three-person round < 60 s.

---

## 15. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Gemini model id changes | One constant + Settings override; verify at build time |
| SSE parsing edge cases | Fixture-based parser tests with split chunks |
| Rust/Tauri learning curve | Toolchain spike first; keep the Rust surface small |
| Prompt drift during port | Snapshot tests against the web prompts |
| UI port loses polish | Reuse tokens/components; run the design check at 1280×800 and 1440×900 |
| Keychain prompts on unsigned app | Expected once; dev env fallback documented |
| Gatekeeper blocks the DMG on other Macs | Right-click open; notarization is a later release task |
| Mid-stream quit leaves partial data | Idempotent saves + "incomplete round" retry |
| App size grows | No Node, no Chromium; audit dependencies |

---

## 16. Future (not this version)

- Persona and table CRUD.
- Seat picker from the seeded five.
- Anthropic / OpenAI / OpenRouter / Ollama.
- Session export (Markdown/PDF).
- Windows and Linux builds.
- Code signing, notarization, auto-update.
- Optional hosted sync/sharing.
- Universal macOS binary.

---

## 17. Decisions to confirm before M0

1. **Repository:** new `councils-desktop` repo (recommended) vs. a `desktop/` folder in `councils`.
2. **Default table:** the curated three (recommended) vs. all five.
3. **Gemini model:** current Flash (recommended) vs. Pro.
4. **Mock mode:** include a debug-only mock provider for offline UI testing (recommended, +0.5 day).

If these hold, the first implementation session is M0 + M1: toolchain, scaffold, SQLite seed, onboarding UI, and Keychain — ending with a window that stores a name and an API key.
