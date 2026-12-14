# Councils — Agent Handoff

Last updated: 2026-12-14. Read this first, then the desktop repo's `AGENTS.md` and the two READMEs.

## The project

Two public repositories:

- **Web app:** https://github.com/oeduardopontes/councils — Next.js 16 + React 19 + SQLite (`node:sqlite`), with accounts, persona creation, swappable model providers, and share links.
- **Desktop app:** https://github.com/oeduardopontes/councils-desktop — Tauri 2 + Rust + React/Vite. This is the current focus.

The product builds personas from what people actually wrote (LinkedIn-style profiles, essays, posts), seats them at a council, streams independent openings, gives each one a rebuttal after hearing the room, then has a clerk synthesize consensus, fault lines, “what moved”, the sharpest objection, and next actions.

The two repos are **separate git repositories**. The web repo ignores `/desktop/`; desktop is not a submodule. Always run `git status` and `git push` in both when work touches both.

## What the user wants now

- A local-first **Mac app**, Apple Silicon.
- **No registration, email, or password.** First run asks only for a name and a Gemini API key.
- One fixed table, **The Long View**: Marcus Aurelius, Ada Lovelace, Niccolò Machiavelli.
- Persona and table CRUD come later.
- Gemini only for now; Anthropic/OpenAI/OpenRouter/Ollama later.
- Mac only for now; Windows/Linux later.
- **No notarization, no signing work, no auto-update** yet.
- Sharing/sync is a later decision; the desktop app has no sharing.
- The user is direct, tests the app, and reports concrete errors. Keep changes small and explain the cause of failures.

## Current state (as of 2026-12-14)

### Web

- Last functional commit: `b995708` — README links the desktop app.
- CI green; 26 unit tests.
- Clean, pushed, no build artifacts (folder was cleaned).

### Desktop

- Version **0.1.4**, last functional commit `a141f02`.
- CI green on `macos-latest`; 9 Rust tests.
- Source is the only thing in the repo; build output and toolchains were removed during cleanup.
- App exists as an ignored local artifact: `desktop/artifacts/Councils-0.1.4-aarch64.zip` (and as a CI artifact; see the GitHub release if one exists).
- The app is an unsigned/ad-hoc-signed arm64 `.app`; no DMG is committed.

### Last known functional status

- The app runs, seeds SQLite, renders the table, and streams a full debug-mock round (3 openings + 3 rebuttals + synthesis) through real Tauri IPC. The debug self-test confirmed `ipc: ok:1:dom:1`.
- The user reported a 404 for the original default `gemini-2.5-flash`; this was fixed in 0.1.1 by defaulting to `gemini-3.8-flash`, listing available models, and auto-migrating old defaults.
- The user then reported Gemini **503 high demand**; 0.1.3 added retries with backoff for 429/500/502/503/504.
- The user then reported a recurring macOS **Keychain password prompt**; 0.1.4 stops using Keychain and stores the key in a private file.
- **Not yet confirmed:** a successful real Gemini round after 0.1.4. The user's first task should be to run 0.1.4 with `gemini-3.8-flash` (or a model chosen from the in-app list) and report what happens.

## Desktop architecture

- **Tauri 2 + Rust backend + React 19 / Vite / Tailwind 4 frontend.**
- No Node process and no local HTTP server in the shipped app.
- The webview calls Rust with Tauri `invoke` and listens on the `council://event` event.
- SQLite via `rusqlite` with bundled SQLite.
- Gemini calls are made from Rust with `reqwest`; streaming is SSE parsed manually; synthesis uses `responseMimeType: application/json`.
- Key storage: **plain `0600` file**, not Keychain (see below).
- App data: `~/Library/Application Support/com.councils.desktop/`
  - `councils.db`
  - `gemini.key` (mode 0600)
- Dev override: `COUNCILS_DATA_DIR=/some/path` (also used by the self-test).
- Mock mode: `COUNCILS_MOCK=1` **debug builds only**, answers are generated from persona profiles.
- Debug self-test: `COUNCILS_SELFTEST=1 COUNCILS_MOCK=1` writes `selftest.json` and `ipc-probe.txt` into the data dir, exercises the real state + council round + webview DOM/IPC, then exits.
- Key commands: `bootstrap`, `save_profile`, `save_api_key`, `test_api_key`, `list_gemini_models`, `create_session`, `create_turn`, `run_turn`, `cancel_turn`, `get_session`, `list_sessions`, `get_personas`, `get_settings`, `save_model`, `open_data_folder`, `open_external`, `quit`, plus a debug `ipc_probe`.
- Model defaults/fallbacks live in `src-tauri/src/db.rs` (`DEFAULT_MODEL` = `gemini-3.8-flash`; old `gemini-2.5-flash` values migrate).
- Gemini errors: 404 → model not available; 429/5xx → retried 3 times with backoff and jitter; `MAX_TOKENS` is treated as a usable partial response.
- Gemini 3.x thinking tokens count toward `maxOutputTokens`; current budgets are 3000 (openings), 2000 (rebuttals), 6000 (synthesis).

### Key files

```
desktop/
  src/screens/          Onboarding, Table, Session, Settings
  src/components/       Seal, TurnBlock, SynthesisPanel
  src/lib/              types, ipc, dev browser mock
  src-tauri/src/
    db.rs               schema, queries, model migration, seed call
    seed.rs + personas.json
    gemini.rs           streaming, JSON mode, model list, retries
    council.rs          prompts, parallel rounds, synthesis
    commands.rs         Tauri command surface
    state.rs            SQLite, key, running tasks
    secrets.rs          0600 key file
    selftest.rs         debug IPC/DOM self-test
```

## Running and testing

```bash
# Web
pnpm install
pnpm test && pnpm lint && pnpm typecheck && pnpm build

# Desktop
cd desktop
pnpm install
# Rust is not installed in the cleaned workspace; install stable via rustup.
./node_modules/.bin/tauri dev
cargo test --manifest-path src-tauri/Cargo.toml
./node_modules/.bin/tauri build --bundles app
```

- Use `./node_modules/.bin/tauri` — `pnpm tauri ...` mangled arguments under pnpm 11.
- `tauri build` without `--bundles app` also tries to build a DMG; that failed inside the DSH sandbox (`hdiutil create` permission) but should work in a normal macOS shell.
- The desktop repo has its own `pnpm-workspace.yaml` so it does not join the web pnpm workspace.
- Node 24+, pnpm 11, Rust stable, Xcode CLI tools.
- The desktop self-test and browser mock are the fastest way to verify UI/council behavior without spending a Gemini key. The real model path needs a live key.

## Packaging and release

1. Bump the version in **three** places: `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
2. `pnpm build` and `cargo test`.
3. `./node_modules/.bin/tauri build --bundles app`.
4. Zip: `ditto -c -k --norsrc --keepParent src-tauri/target/release/bundle/macos/Councils.app artifacts/Councils-<version>-aarch64.zip`.
5. Commit, push, wait for the macOS CI run.
6. The zip is ignored by git; it belongs in a GitHub release, not a commit.

## Decisions and gotchas

- **Keychain was removed on purpose.** Ad-hoc-signed builds caused macOS to ask for the login keychain password on every launch. The key is now a `0600` file. Do not reintroduce Keychain until the app has a stable code signature; if you do, make it a setting and migrate carefully.
- **No real key is stored in the repo.** Do not commit `gemini.key`, `data/`, `artifacts/`, `.cargo`, `.rustup`, `target`, `node_modules`, or `.data*`.
- **`COUNCILS_MOCK` is debug-only.** Never rely on it for a release build.
- **Persona seed currently has 3 people, not 5.** The plan mentioned seeding all five; only the seated three were ported. Add Seneca and Mary Wollstonecraft when persona/table CRUD lands.
- **No sharing.** The web share links are intentionally absent from desktop.
- **No auto-update.** The user asked for none for now.
- **CI uses `macos-latest`.** `macos-14` was rejected by the current runner configuration. The Node 20 deprecation notice in CI is an annotation, not a failure.
- **The selftest's `ipc_probe` command remains in release builds.** It is a local file write used only by the debug self-test; harmless, but remove it if you want a smaller surface.
- **The artifacts directory is ignored.** `desktop/artifacts/` is local-only unless uploaded to a release.

## Next steps, in order

1. **Confirm 0.1.4 with the user's live Gemini key.** If 503s persist, try `gemini-3.5-flash` / `gemini-3.7-flash` from the full model list. If a listed model still 404s, report the exact model id and error.
2. **Persona and table CRUD**, including add/edit/delete and seating from the five starter personas. The SQLite schema already supports multiple personas and councils; the default council just needs a management UI.
3. **Provider abstraction** for Anthropic, OpenAI, OpenRouter, and Ollama, keeping the existing Gemini implementation as the first adapter.
4. **Windows and Linux builds**; the main platform-specific pieces are the key file permissions, `open` command, app paths, and Tauri bundles.
5. **Signing/notarization**, then move the key back to Keychain as a signed-app option.
6. **DMG/auto-update**, then sharing/sync only if still wanted.

## References

- Web README: `README.md`
- Desktop README: `desktop/README.md`
- Desktop plan (partly aspirational; the seed says five but the app has three): `docs/DESKTOP_PLAN.md`
- Desktop agent notes: `desktop/AGENTS.md`
- Screenshots: `desktop/docs/screenshots/`
