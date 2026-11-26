import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { parseICS } from '../ics.js';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { memoDirFor } from './memos.js';

interface EventRow {
  id: string; title: string; description: string; start_time: string; end_time: string;
  location: string; attendees: string; source: string; created_at: string; updated_at: string;
}

function serialize(row: EventRow) {
  return { ...row, attendees: JSON.parse(row.attendees || '[]') };
}

function fmt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T00:00:00`;
}

function rangeFor(view: string, date: string): { start: string; end: string } {
  const d = new Date(date + 'T00:00:00');
  if (view === 'day') {
    const end = new Date(d); end.setDate(end.getDate() + 1);
    return { start: fmt(d), end: fmt(end) };
  }
  if (view === 'week') {
    const dow = d.getDay();
    const start = new Date(d); start.setDate(d.getDate() - dow);
    const end = new Date(start); end.setDate(start.getDate() + 7);
    return { start: fmt(start), end: fmt(end) };
  }
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return { start: fmt(start), end: fmt(end) };
}

export function registerEvents(app: FastifyInstance, db: Database.Database, memoDir?: string) {
  app.get('/api/events', async (req) => {
    const q = req.query as { view?: string; date?: string };
    const view = q.view ?? 'month';
    const date = q.date ?? new Date().toISOString().slice(0, 10);
    const { start, end } = rangeFor(view, date);
    const rows = db.prepare('SELECT * FROM events WHERE start_time < ? AND end_time > ? ORDER BY start_time').all(end, start) as EventRow[];
    return { view, date, start, end, events: rows.map(serialize) };
  });

  app.get('/api/events/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    return serialize(row);
  });

  app.post('/api/events', async (req, reply) => {
    const body = req.body as Partial<{ title: string; description: string; start_time: string; end_time: string; location: string; attendees: string[] }>;
    if (!body?.title || !body.start_time || !body.end_time) return reply.code(400).send({ error: 'title, start_time, end_time required' });
    const id = randomUUID();
    db.prepare(`INSERT INTO events (id, title, description, start_time, end_time, location, attendees, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'local')`).run(
      id, body.title, body.description ?? '', body.start_time, body.end_time, body.location ?? '',
      JSON.stringify(body.attendees ?? [])
    );
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow;
    return reply.code(201).send(serialize(row));
  });

  app.put('/api/events/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
    if (!existing) return reply.code(404).send({ error: 'not found' });
    const body = req.body as Partial<{ title: string; description: string; start_time: string; end_time: string; location: string; attendees: string[] }>;
    db.prepare(`UPDATE events SET title=?, description=?, start_time=?, end_time=?, location=?, attendees=?, updated_at=datetime('now') WHERE id=?`).run(
      body.title ?? existing.title,
      body.description ?? existing.description,
      body.start_time ?? existing.start_time,
      body.end_time ?? existing.end_time,
      body.location ?? existing.location,
      JSON.stringify(body.attendees ?? JSON.parse(existing.attendees)),
      id
    );
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow;
    return serialize(row);
  });

  app.delete('/api/events/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(id);
    if (!ev) return reply.code(404).send({ error: 'not found' });

    const dir = memoDirFor(memoDir);
    const memos = db.prepare('SELECT id, filename FROM memos WHERE event_id = ?').all(id) as { id: string; filename: string }[];
    const notes = db.prepare('SELECT id FROM notes WHERE event_id = ?').all(id) as { id: string }[];
    const summaries = db.prepare('SELECT id FROM summaries WHERE event_id = ?').all(id) as { id: string }[];
    const noteIds = notes.map(n => n.id);
    const memoIds = memos.map(m => m.id);
    const summaryIds = summaries.map(s => s.id);

    const tx = db.transaction(() => {
      // links involving the event, its notes, memos, summaries
      const ids = [id, ...noteIds, ...memoIds, ...summaryIds];
      const placeholders = ids.map(() => '?').join(',');
      db.prepare(`DELETE FROM links WHERE from_id IN (${placeholders}) OR to_id IN (${placeholders})`).run(...ids, ...ids);
      // memos (rows); files deleted after tx
      db.prepare('DELETE FROM memos WHERE event_id = ?').run(id);
      db.prepare('DELETE FROM summaries WHERE event_id = ?').run(id);
      db.prepare('DELETE FROM notes WHERE event_id = ?').run(id);
      db.prepare('DELETE FROM events WHERE id = ?').run(id);
    });
    tx();

    for (const m of memos) {
      const p = join(dir, m.filename);
      if (existsSync(p)) unlinkSync(p);
    }
    return { deleted: true, removed: { notes: notes.length, memos: memos.length, summaries: summaries.length } };
  });

  app.post('/api/events/import-ics', async (req, reply) => {
    const body = req.body as { ics?: string };
    if (!body?.ics) return reply.code(400).send({ error: 'ics content required' });
    const parsed = parseICS(body.ics);
    const ins = db.prepare(`INSERT INTO events (id, title, description, start_time, end_time, location, attendees, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ics')`);
    const tx = db.transaction(() => {
      for (const e of parsed) {
        ins.run(randomUUID(), e.title, e.description, e.start_time, e.end_time, e.location, JSON.stringify(e.attendees));
      }
    });
    tx();
    return reply.code(201).send({ imported: parsed.length });
  });
}
