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
