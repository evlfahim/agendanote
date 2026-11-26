import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

interface EventRow { id: string; title: string; description: string; start_time: string; end_time: string; location: string; attendees: string; source: string; }

function serializeEvent(row: EventRow) {
  return { ...row, attendees: JSON.parse(row.attendees || '[]') };
}

export function buildDailyNote(date: string, events: any[]): string {
  const lines: string[] = ['---', `title: "Daily ${date}"`, `date: ${date}`, '---', '', `# Daily ${date}`, ''];
  if (!events.length) { lines.push('No events.'); return lines.join('\n'); }
  for (const { event, note, memos, summaries } of events) {
    const start = new Date(event.start_time);
    const time = isNaN(start.getTime()) ? event.start_time : start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    lines.push(`## ${time} — ${event.title}`);
    if (event.location) lines.push(`**Where:** ${event.location}`);
    if (note) lines.push(`- Note: [[${note.title}]] (${note.id})`);
    for (const m of memos) lines.push(`- Memo: ${m.id} (${Math.round(m.duration_ms / 1000)}s)`);
    for (const s of summaries) lines.push(`- Summary: ${s.id}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function registerDaily(app: FastifyInstance, db: Database.Database) {
  app.get('/api/daily/:date', async (req, reply) => {
    const { date } = req.params as { date: string };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply.code(400).send({ error: 'date must be YYYY-MM-DD' });
    const rows = db.prepare(`SELECT * FROM events WHERE date(start_time) = ? ORDER BY start_time`).all(date) as EventRow[];
    const events = rows.map(ev => {
      const note = db.prepare('SELECT * FROM notes WHERE event_id = ?').get(ev.id) ?? null;
      const memos = db.prepare('SELECT * FROM memos WHERE event_id = ? ORDER BY created_at').all(ev.id);
      const summaries = db.prepare('SELECT * FROM summaries WHERE event_id = ? ORDER BY created_at').all(ev.id).map((s: any) => ({ ...s, decisions: JSON.parse(s.decisions || '[]'), action_items: JSON.parse(s.action_items || '[]') }));
      return { event: serializeEvent(ev), note, memos, summaries };
    });
    return { date, events };
  });

  app.post('/api/daily/:date/note', async (req, reply) => {
    const { date } = req.params as { date: string };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply.code(400).send({ error: 'date must be YYYY-MM-DD' });
    const existing = db.prepare(`SELECT * FROM notes WHERE kind = 'daily' AND date = ?`).get(date) as any;
    if (existing) return reply.code(200).send(existing);
    const rows = db.prepare(`SELECT * FROM events WHERE date(start_time) = ? ORDER BY start_time`).all(date) as EventRow[];
    const events = rows.map(ev => ({
      event: serializeEvent(ev),
      note: db.prepare('SELECT * FROM notes WHERE event_id = ?').get(ev.id) ?? null,
      memos: db.prepare('SELECT * FROM memos WHERE event_id = ? ORDER BY created_at').all(ev.id),
      summaries: db.prepare('SELECT * FROM summaries WHERE event_id = ? ORDER BY created_at').all(ev.id),
    }));
    const body = buildDailyNote(date, events);
    const id = randomUUID();
    db.prepare(`INSERT INTO notes (id, title, body, kind, date) VALUES (?, ?, ?, 'daily', ?)`)
      .run(id, `Daily ${date}`, body, date);
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    return reply.code(201).send(note);
  });
}
