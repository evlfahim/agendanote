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
Tests use a deterministic `MockLLMClient`; no network or model is required for the test suite.

## Desktop app (Electron)
Fully offline packaging — no auto-updater, no telemetry, no network calls.

- `npm run start:desktop` — build and launch the Electron app in dev mode
- `npm run pack:desktop` — build and package an unpacked app into `release/linux-unpacked/`
- `npm run dist:desktop` — build and produce an installer (AppImage on Linux)

The Electron main process (`electron/main.cjs`) starts the backend in-process on a loopback port, stores the SQLite DB and voice memos under the OS user-data dir (`app.getPath('userData')/data`), and loads the built frontend in a sandboxed `BrowserWindow` (contextIsolation on, nodeIntegration off, single-instance lock). Native deps (better-sqlite3) are rebuilt for the Electron ABI by electron-builder automatically.

Note: running as root on Linux requires `--no-sandbox` (e.g. `release/linux-unpacked/agendanote --no-sandbox`); normal desktop users do not need this.
