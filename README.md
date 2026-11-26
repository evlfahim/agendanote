# AgendaNote

Offline calendar-driven note app: events auto-spawn notes, voice memos attach to time blocks, and a local LLM drafts meeting summaries — all without leaving your machine.

## Stack
TypeScript monorepo: Fastify + better-sqlite3 backend, React + Vite frontend, Vitest for tests.

## Getting started
```sh
npm install
npm run dev        # backend on :3001, frontend on :5173 (proxied /api)
```

## Scripts
- `npm test` — run backend + frontend tests
- `npm run build` — build backend (tsc) and frontend (vite)
- `npm run typecheck` / `npm run lint` — typecheck both workspaces
- `npm start` — run built backend

## Layout
- `backend/` — Fastify API (`src/app.ts`, `src/index.ts`), tests in `backend/test/`
- `frontend/` — React app (`src/App.tsx`), tests in `frontend/test/`

## Database

SQLite via better-sqlite3. Schema lives in `backend/src/db/schema.ts` (versioned migrations), applied by `backend/src/db/database.ts`.

- `npm run migrate -w backend -- <path>` — apply migrations (default `agendanote.db`)
- `npm run seed -w backend -- <path>` — insert sample events/notes/memos/summaries (idempotent)

Tables: `events`, `notes`, `memos`, `summaries`, `links`, `schema_migrations`.

## Search
Full-text search across notes, summaries and memos via SQLite FTS5 (migration v2, kept in sync by triggers).

- `GET /api/search?q=<query>&limit=<n>` — returns `{ notes, summaries, memos }` with snippets.
- The frontend search bar (top of the app) supports ↑/↓ to move through results and Enter to open the linked event. Foreign keys enforced; notes link to events both ways via `links`.

## Local LLM summaries (Ollama)
Summaries are generated fully offline via a local Ollama server.

1. Install Ollama (https://ollama.com) and pull a model, e.g. `ollama pull llama3.2`.
2. Start it (`ollama serve`) — default host `http://localhost:11434`.
3. Configure via env: `OLLAMA_HOST` (default `http://localhost:11434`), `OLLAMA_MODEL` (default `llama3.2`).
4. In the app, open an event note, paste a transcript/notes into the "Meeting summary" panel and click "Generate summary".

The backend exposes `POST /api/events/:id/summaries` (body: `{ transcript?, notes? }`), `GET /api/events/:id/summaries`, `GET /api/summaries/:id`.
If Ollama is unreachable, the endpoint returns `503 { "error": "Ollama not reachable", "message": "..." }` (no internal error details).

Tests use a deterministic `MockLLMClient`; no network or model is required for the test suite.

## Desktop app (Electron)
Fully offline packaging — no auto-updater, no telemetry, no network calls.

- `npm run start:desktop` — build and launch the Electron app in dev mode
- `npm run pack:desktop` — build and package an unpacked app into `release/linux-unpacked/`
- `npm run dist:desktop` — build and produce an installer (AppImage on Linux)

The Electron main process (`electron/main.cjs`) starts the backend in-process on a loopback port, stores the SQLite DB and voice memos under the OS user-data dir (`app.getPath('userData')/data`), and loads the built frontend in a sandboxed `BrowserWindow` (contextIsolation on, nodeIntegration off, single-instance lock). Native deps (better-sqlite3) are rebuilt for the Electron ABI by electron-builder automatically.

Note: running as root on Linux requires `--no-sandbox` (e.g. `release/linux-unpacked/agendanote --no-sandbox`); normal desktop users do not need this.

## Creating events (API)
`POST /api/events` creates a local event. The request body is JSON:

```json
{
  "title": "Standup",
  "start_time": "2026-11-26T09:00:00",
  "end_time": "2026-11-26T09:30:00",
  "description": "optional",
  "location": "optional",
  "attendees": ["alice@example.com", "bob@example.com"]
}
```

- Required: `title`, `start_time`, `end_time` (ISO-like local datetime strings, e.g. `2026-11-26T09:00:00`).
- Optional: `description`, `location`, `attendees` (array of strings).
- Returns `201` with the created event (`id`, `title`, `start_time`, `end_time`, `location`, `attendees` as an array, `source: "local"`, `created_at`, `updated_at`).
- `PUT /api/events/:id` accepts the same fields (all optional; missing fields keep existing values).
- `DELETE /api/events/:id` cascades: removes the event's notes, memos (rows + audio files), summaries and links in one transaction.
- The frontend exposes the same contract via `createEvent()` in `frontend/src/api.ts` and a "+ New event" button in the header.

## Importing ICS calendars
Events can be imported from an `.ics` file (e.g. exported from Google Calendar, Apple Calendar, or any CalDAV client).

- API: `POST /api/events/import-ics` with JSON body `{ "ics": "<raw ICS text>" }` — returns `201 { "imported": <n> }`.
- Example (curl):
  ```sh
  curl -X POST http://localhost:3001/api/events/import-ics \
    -H 'content-type: application/json' \
    -d "$(python3 -c 'import json,sys; print(json.dumps({"ics": open("sample.ics").read()}))')"
  ```
- The backend parses `VEVENT` entries (title, description, start/end, location, attendees) and stores them with `source = 'ics'`. Imported events appear in the calendar immediately and auto-spawn notes like any other event.
- Sample fixture: `backend/test/fixtures/sample.ics`.

## Wrapping the core as an Obsidian plugin (later)
The core logic is deliberately decoupled from the React UI so it can be embedded in an Obsidian plugin:

- **Schema / storage** — `backend/src/db/schema.ts` (versioned migrations) and `backend/src/db/database.ts` (open/migrate). In Obsidian, point the DB at the vault's `.obsidian/` or a plugin data folder and reuse the same migration runner.
- **API layer** — `backend/src/app.ts` builds a Fastify instance; routes live in `backend/src/routes/*.ts` (events, notes, memos, summaries, daily, search). Each route module is a plain function taking `(app, db, ...)`, so the same handlers can be mounted on an in-process HTTP server or called directly as functions.
- **LLM service** — `backend/src/llm.ts` defines the `LLMClient` interface (`summarize(input): Promise<SummaryResult>`) with `OllamaClient` (real local model) and `MockLLMClient` (deterministic, for tests). An Obsidian plugin can import this module and swap in its own client (e.g. a plugin-managed Ollama instance) without touching the rest of the code.
- **Note generation** — `backend/src/routes/notes.ts` / note-generation logic produces markdown with frontmatter (time block, attendees) and links both ways via the `links` table; the same generator can write notes directly into the vault.

Suggested plugin shape: a small Obsidian plugin that (1) opens the SQLite DB (or a vault-local JSON store), (2) reuses `parseICS` + the events route logic for calendar import, (3) calls `LLMClient.summarize` for meeting summaries, and (4) writes notes into the vault via the Obsidian vault API. No network calls are required beyond the local Ollama host.
