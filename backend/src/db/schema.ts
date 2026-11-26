export const SCHEMA_VERSION = 2;

export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        location TEXT NOT NULL DEFAULT '',
        attendees TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'local',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_events_start ON events(start_time);

      CREATE TABLE notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('event','daily','manual')),
        event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
        date TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_notes_event ON notes(event_id);
      CREATE INDEX idx_notes_date ON notes(date);

      CREATE TABLE memos (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
        filename TEXT NOT NULL,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        mime_type TEXT NOT NULL DEFAULT 'audio/webm',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_memos_event ON memos(event_id);

      CREATE TABLE summaries (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
        transcript TEXT NOT NULL DEFAULT '',
        summary_md TEXT NOT NULL DEFAULT '',
        decisions TEXT NOT NULL DEFAULT '[]',
        action_items TEXT NOT NULL DEFAULT '[]',
        model TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_summaries_event ON summaries(event_id);

      CREATE TABLE links (
        id TEXT PRIMARY KEY,
        from_type TEXT NOT NULL,
        from_id TEXT NOT NULL,
        to_type TEXT NOT NULL,
        to_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'related',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (from_type, from_id, to_type, to_id, kind)
      );
      CREATE INDEX idx_links_from ON links(from_type, from_id);
      CREATE INDEX idx_links_to ON links(to_type, to_id);
    `,
  },
  {
    version: 2,
    name: 'fts5_search',
    sql: `
      CREATE VIRTUAL TABLE notes_fts USING fts5(note_id UNINDEXED, title, body);
      CREATE VIRTUAL TABLE summaries_fts USING fts5(summary_id UNINDEXED, summary_md, transcript, decisions, action_items);
      CREATE VIRTUAL TABLE memos_fts USING fts5(memo_id UNINDEXED, text);

      CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
        INSERT INTO notes_fts(note_id, title, body) VALUES (new.id, new.title, new.body);
      END;
      CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
        DELETE FROM notes_fts WHERE note_id = old.id;
      END;
      CREATE TRIGGER notes_au AFTER UPDATE ON notes BEGIN
        DELETE FROM notes_fts WHERE note_id = old.id;
        INSERT INTO notes_fts(note_id, title, body) VALUES (new.id, new.title, new.body);
      END;

      CREATE TRIGGER summaries_ai AFTER INSERT ON summaries BEGIN
        INSERT INTO summaries_fts(summary_id, summary_md, transcript, decisions, action_items)
          VALUES (new.id, new.summary_md, new.transcript, new.decisions, new.action_items);
      END;
      CREATE TRIGGER summaries_ad AFTER DELETE ON summaries BEGIN
        DELETE FROM summaries_fts WHERE summary_id = old.id;
      END;
      CREATE TRIGGER summaries_au AFTER UPDATE ON summaries BEGIN
        DELETE FROM summaries_fts WHERE summary_id = old.id;
        INSERT INTO summaries_fts(summary_id, summary_md, transcript, decisions, action_items)
          VALUES (new.id, new.summary_md, new.transcript, new.decisions, new.action_items);
      END;

      CREATE TRIGGER memos_ai AFTER INSERT ON memos BEGIN
        INSERT INTO memos_fts(memo_id, text) VALUES (new.id,
          (SELECT title FROM events WHERE id = new.event_id) || ' ' || new.filename);
      END;
      CREATE TRIGGER memos_ad AFTER DELETE ON memos BEGIN
        DELETE FROM memos_fts WHERE memo_id = old.id;
      END;
      CREATE TRIGGER memos_au AFTER UPDATE ON memos BEGIN
        DELETE FROM memos_fts WHERE memo_id = old.id;
        INSERT INTO memos_fts(memo_id, text) VALUES (new.id,
          (SELECT title FROM events WHERE id = new.event_id) || ' ' || new.filename);
      END;

      INSERT INTO notes_fts(note_id, title, body) SELECT id, title, body FROM notes;
      INSERT INTO summaries_fts(summary_id, summary_md, transcript, decisions, action_items)
        SELECT id, summary_md, transcript, decisions, action_items FROM summaries;
      INSERT INTO memos_fts(memo_id, text) SELECT m.id, (SELECT title FROM events WHERE id = m.event_id) || ' ' || m.filename FROM memos m;
    `,
  },
];
