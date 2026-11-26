# Changelog

## 0.1.0

Initial release.

- Calendar view (month/week/day) with ICS import and local event store
- Auto-created note per event (title, time block, attendees, agenda) with two-way links
- Voice memo recorder per time block (MediaRecorder), stored locally, playable in the note
- Local LLM meeting summaries (decisions, action items, follow-ups) via Ollama, fully offline
- Daily note rollup: events + memos + summaries with one-click links
- Full-text search across notes, memos and summaries (SQLite FTS5)
- Keyboard-driven navigation and dual-pane layout
- Offline-first SQLite storage; no accounts, no telemetry, no network calls
- Electron desktop packaging (offline, no auto-updater)
- Cascade delete for events (notes, memos + files, summaries, links)
- Memo upload validation (MIME allowlist, size limit, duration range)
- Clean 503 error when Ollama is unreachable
