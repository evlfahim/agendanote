# AgendaNote

> An offline desktop/web app that turns your calendar into a living documentation system: events auto-spawn linked notes, voice memos attach to time blocks, and a local LLM drafts meeting summaries from your transcript — all without leaving your machine.

Task: AgendaNote: Calendar-driven note app that auto-creates notes from calendar events, records voice memos linked to time blocks, and generates meeting summaries using local LLM, all offline, bridging the gap between scheduling and documentation. #web #desktop _(idea from Jarvis)_

## Why it is better than what exists
- Obsidian Full Calendar: no voice recording, no AI summaries, events are passive notes rather than an active documentation pipeline
- MyBrain: broad productivity suite but no calendar-to-note automation or local-LLM meeting summaries
- Notebook Navigator: fast browser but no scheduling/documentation bridge
- Obsidian-Tasks-Calendar: display-only calendar, no capture or summarization workflow

## Features
- Calendar view (month/week/day) with events imported from ICS/CalDAV and local event store
- Auto-created note per event (title, time block, attendees, agenda) with one-click link from calendar to note
- Voice memo recorder per time block (Web Audio/MediaRecorder), stored locally, playable inside the note
- Local LLM meeting summary: transcript/notes -> structured summary (decisions, action items, follow-ups) via Ollama/llama.cpp, fully offline
- Daily note integration: events roll into the day's note with links to voice memos and summaries
- Search and full-text index across notes, memos, and summaries
- Offline-first: SQLite storage, no accounts, no telemetry, no network calls
- Keyboard-driven navigation and dual-pane layout (calendar/list + note editor)

## Stack
TypeScript + Node (Express/Fastify) backend, React + Vite frontend, SQLite (better-sqlite3) storage, Electron for desktop packaging, Ollama (local LLM) for summaries, Web Audio API for voice recording

## Steps
- [x] 1. Scaffold TypeScript monorepo (frontend/backend) with Vite, React, Fastify, better-sqlite3, Vitest; add test script and CI-ready npm scripts
- [x] 2. Design SQLite schema (events, notes, memos, summaries, links) and write migration + seed scripts with tests
- [x] 3. Build calendar API: CRUD events, ICS import, week/day/month queries; unit-test with sample ICS fixtures
- [x] 4. Build calendar UI (month/week/day views) with event click-to-open and auto-note-creation on event selection
- [x] 5. Implement auto-note creation: event -> markdown note with frontmatter (time block, attendees), linked both ways; test note generation
- [x] 6. Implement voice memo recorder (MediaRecorder) per time block, store audio files locally, link to note; test recording/playback flow
- [x] 7. Integrate local LLM (Ollama) for summaries: input transcript/notes, output structured summary (decisions, action items); test with a mock LLM and a real local model
- [x] 8. Build daily-note rollup: events + memos + summaries for the day, with one-click links; test rollup generation
- [x] 9. Add search across notes/memos/summaries (SQLite FTS5) and keyboard navigation; test search queries
- [x] 10. Package as desktop app with Electron (or Tauri), offline packaging, auto-updater-free build; verify offline launch
- [x] 11. Write README: install, run dev, run desktop, configure Ollama, import ICS, and how to wrap the core logic (schema/API/LLM service) as an Obsidian plugin later
- [x] 12. Add cascade cleanup (or explicit orphan handling) when deleting an event: remove/unlink notes, links, memos and their files, and fix the event_id inconsistency between DB and API
- [x] 13. Document the actual POST /api/events schema (start_time/end_time) in README and align the frontend/API contract
- [x] 14. Return a clean 503 'Ollama not reachable' error from the summaries endpoint instead of leaking internal fetch errors
- [ ] 15. Validate memo uploads (MIME type, size, duration) and gitignore/remove the stray agendanote.db in repo root
