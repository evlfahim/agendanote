import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export function seed(db: Database.Database): { events: number; notes: number; memos: number; summaries: number; links: number } {
  const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c;
  if (count('events') > 0) return { events: 0, notes: 0, memos: 0, summaries: 0, links: 0 };

  const now = new Date();
  const day = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const at = (date: string, h: number, m = 0) => `${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;

  const ev1 = randomUUID();
  const ev2 = randomUUID();
  const ev3 = randomUUID();

  const insEvent = db.prepare(`INSERT INTO events (id, title, description, start_time, end_time, location, attendees, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  insEvent.run(ev1, 'Team standup', 'Daily sync', at(day(0), 9), at(day(0), 9, 30), 'Room A', JSON.stringify(['alice@example.com', 'bob@example.com']), 'seed');
  insEvent.run(ev2, 'Design review', 'Review Q3 roadmap', at(day(1), 14), at(day(1), 15, 30), 'Room B', JSON.stringify(['alice@example.com']), 'seed');
  insEvent.run(ev3, '1:1 with manager', '', at(day(0), 16), at(day(0), 16, 30), '', JSON.stringify(['manager@example.com']), 'seed');

  const insNote = db.prepare(`INSERT INTO notes (id, title, body, kind, event_id, date) VALUES (?, ?, ?, ?, ?, ?)`);
  const n1 = randomUUID();
  insNote.run(n1, 'Team standup', '# Team standup\n\n## Agenda\n- Status\n', 'event', ev1, day(0));
  const n2 = randomUUID();
  insNote.run(n2, 'Design review', '# Design review\n\n## Agenda\n- Roadmap\n', 'event', ev2, day(1));

  const insMemo = db.prepare(`INSERT INTO memos (id, event_id, note_id, filename, duration_ms, mime_type) VALUES (?, ?, ?, ?, ?, ?)`);
  insMemo.run(randomUUID(), ev1, n1, 'memo-seed-1.webm', 42000, 'audio/webm');

  const insSummary = db.prepare(`INSERT INTO summaries (id, event_id, note_id, transcript, summary_md, decisions, action_items, model) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  insSummary.run(randomUUID(), ev1, n1, 'transcript text', '## Summary\nStandup went well.', JSON.stringify(['Ship feature X']), JSON.stringify(['Alice: draft spec']), 'llama3');

  const insLink = db.prepare(`INSERT OR IGNORE INTO links (id, from_type, from_id, to_type, to_id, kind) VALUES (?, ?, ?, ?, ?, ?)`);
  insLink.run(randomUUID(), 'event', ev1, 'note', n1, 'has_note');
  insLink.run(randomUUID(), 'note', n1, 'event', ev1, 'has_event');
  insLink.run(randomUUID(), 'event', ev2, 'note', n2, 'has_note');
  insLink.run(randomUUID(), 'note', n2, 'event', ev2, 'has_event');

  return { events: 3, notes: 2, memos: 1, summaries: 1, links: 4 };
}
