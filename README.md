# AgendaNote

**An offline calendar-driven note app: events auto-spawn linked notes, voice memos attach to time blocks, and a local LLM drafts meeting summaries — all without leaving your machine.**

![Desktop](docs/screenshots/desktop.png)

![Mobile](docs/screenshots/mobile.png)

## Why AgendaNote?

| Tool | Calendar→note automation | Voice memos | Local-LLM summaries | Offline-first |
| --- | --- | --- | --- | --- |
| **AgendaNote** | ✅ auto-created notes per event | ✅ per time block | ✅ via Ollama | ✅ SQLite, no accounts |
| Obsidian Full Calendar | ❌ passive calendar view | ❌ | ❌ | ✅ |
| MyBrain | ❌ | ❌ | ❌ | ✅ |
| Notebook Navigator | ❌ | ❌ | ❌ | ✅ |
| Obsidian-Tasks-Calendar | ❌ display-only | ❌ | ❌ | ✅ |

AgendaNote bridges scheduling and documentation: your calendar is the source of truth, and every event becomes an active documentation pipeline — note, memo, summary — instead of a passive entry.

## Features

- Calendar view (month/week/day) with events imported from ICS and a local event store
- Auto-created note per event (title, time block, attendees, agenda) with one-click calendar→note links
- Voice memo recorder per time block (MediaRecorder), stored locally, playable inside the note
- Local LLM meeting summaries (decisions, action items, follow-ups) via Ollama — fully offline
- Daily note rollup: events + memos + summaries for the day, with one-click links
- Full-text search across notes, memos and summaries (SQLite FTS5)
- Keyboard-driven navigation and dual-pane layout (calendar/list + note editor)
- Offline-first: SQLite storage, no accounts, no telemetry, no network calls

## Install & run

Requires Node.js >= 20.

```sh
npm install
npm run dev        # backend on :3001, frontend on :5173 (proxied /api)
```

Production build:

```sh
npm run build
npm start          # run built backend
```

## Tests

```sh
npm test           # backend + frontend (Vitest)
npm run typecheck  # typecheck both workspaces
```

Tests use a deterministic `MockLLMClient`; no network or model is required.

## Desktop app (Electron)

Fully offline packaging — no auto-updater, no telemetry, no network calls.

- `npm run start:desktop` — build and launch in dev mode
- `npm run pack:desktop` — build and package an unpacked app into `release/linux-unpacked/`
- `npm run dist:desktop` — build and produce an installer (AppImage on Linux)

The Electron main process starts the backend in-process on a loopback port and stores the SQLite DB and voice memos under the OS user-data dir.

## Local LLM summaries (Ollama)

1. Install Ollama (https://ollama.com) and pull a model, e.g. `ollama pull llama3.2`.
2. Start it (`ollama serve`) — default host `http://localhost:11434`.
3. Configure via env: `OLLAMA_HOST`, `OLLAMA_MODEL` (default `llama3.2`).
4. In the app, open an event note and generate a summary from the transcript/notes.

If Ollama is unreachable, the summaries endpoint returns `503 { "error": "Ollama not reachable", "message": "..." }`.

## Importing ICS calendars

`POST /api/events/import-ics` with JSON body `{ "ics": "<raw ICS text>" }` returns `201 { "imported": <n> }`. Imported events appear in the calendar immediately and auto-spawn notes like any other event. Sample fixture: `backend/test/fixtures/sample.ics`.

## Creating events (API)

`POST /api/events`:

```json
{
  "title": "Standup",
  "start_time": "2026-11-26T09:00:00",
  "end_time": "2026-11-26T09:30:00",
  "description": "optional",
  "location": "optional",
  "attendees": ["alice@example.com"]
}
```

- Required: `title`, `start_time`, `end_time` (ISO-like local datetime strings).
- Optional: `description`, `location`, `attendees` (array of strings).
- Returns `201` with the created event. `PUT /api/events/:id` accepts the same fields (all optional). `DELETE /api/events/:id` cascades: removes the event's notes, memos (rows + audio files), summaries and links in one transaction.

## Search

`GET /api/search?q=<query>&limit=<n>` returns `{ notes, summaries, memos }` with snippets (FTS5, kept in sync by triggers). The frontend search bar supports ↑/↓ to move through results and Enter to open the linked event.

## Wrapping the core as an Obsidian plugin

The core is decoupled from the React UI so it can be embedded in an Obsidian plugin:

- **Schema/storage** — `backend/src/db/schema.ts` + `backend/src/db/database.ts` (versioned migrations). Point the DB at the vault's `.obsidian/` or a plugin data folder and reuse the migration runner.
- **API layer** — `backend/src/app.ts` builds a Fastify instance; routes live in `backend/src/routes/*.ts` as plain `(app, db, ...)` functions, callable in-process.
- **LLM service** — `backend/src/llm.ts` defines the `LLMClient` interface with `OllamaClient` (real) and `MockLLMClient` (tests); swap in a plugin-managed client without touching the rest.
- **Note generation** — produces markdown with frontmatter (time block, attendees) and links both ways via the `links` table; the same generator can write notes directly into the vault.

Suggested plugin shape: open the SQLite DB (or a vault-local JSON store), reuse `parseICS` + the events route logic for import, call `LLMClient.summarize` for summaries, and write notes via the Obsidian vault API. No network calls beyond the local Ollama host.

## Layout

- `backend/` — Fastify API (`src/app.ts`, `src/index.ts`), routes in `src/routes/`, tests in `test/`
- `frontend/` — React app (`src/App.tsx`), components in `src/components/`, tests in `test/`
- `electron/` — desktop main process
- `docs/screenshots/` — screenshots

