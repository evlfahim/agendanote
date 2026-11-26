import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

interface EventRow {
  id: string; title: string; description: string; start_time: string; end_time: string;
  location: string; attendees: string;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function yamlScalar(v: string): string {
  if (v === '') return "''";
  if (/^[A-Za-z0-9_./:@+-]+$/.test(v) && !/^(true|false|null)$/i.test(v)) return v;
  return `'${v.replace(/'/g, "''")}'`;
}

export function buildEventNote(ev: EventRow): { title: string; body: string } {
  const attendees: string[] = JSON.parse(ev.attendees || '[]');
  const lines: string[] = [
    '---',
    `title: ${yamlScalar(ev.title)}`,
    `event_id: ${yamlScalar(ev.id)}`,
    `start: ${yamlScalar(ev.start_time)}`,
    `end: ${yamlScalar(ev.end_time)}`,
    `location: ${yamlScalar(ev.location || '')}`,
    `attendees: [${attendees.map(yamlScalar).join(', ')}]`,
    '---',
    '',
    `# ${ev.title}`,
    '',
    `**When:** ${fmtTime(ev.start_time)} – ${fmtTime(ev.end_time)}`,
  ];
  if (ev.location) lines.push(`**Where:** ${ev.location}`);
  if (attendees.length) lines.push(`**Attendees:** ${attendees.join(', ')}`);
  if (ev.description) lines.push('', '## Description', ev.description);
  lines.push('', '## Agenda', '- ', '', '## Notes', '');
  return { title: ev.title, body: lines.join('\n') };
}

export function registerNotes(app: FastifyInstance, db: Database.Database) {
  app.post('/api/events/:id/note', async (req, reply) => {
    const { id } = req.params as { id: string };
    const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
    if (!ev) return reply.code(404).send({ error: 'event not found' });

    const existing = db.prepare('SELECT * FROM notes WHERE event_id = ?').get(id) as { id: string } | undefined;
    if (existing) {
      const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(existing.id);
      return reply.code(200).send(note);
    }

    const { title, body } = buildEventNote(ev);
    const noteId = randomUUID();
    const date = ev.start_time.slice(0, 10);
    const tx = db.transaction(() => {
      db.prepare(`INSERT INTO notes (id, title, body, kind, event_id, date) VALUES (?, ?, ?, 'event', ?, ?)`)
        .run(noteId, title, body, id, date);
      const insLink = db.prepare(`INSERT OR IGNORE INTO links (id, from_type, from_id, to_type, to_id, kind) VALUES (?, ?, ?, ?, ?, ?)`);
      insLink.run(randomUUID(), 'event', id, 'note', noteId, 'has_note');
      insLink.run(randomUUID(), 'note', noteId, 'event', id, 'has_event');
    });
    tx();
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(noteId);
    return reply.code(201).send(note);
  });

  app.get('/api/events/:id/note', async (req, reply) => {
    const { id } = req.params as { id: string };
    const note = db.prepare('SELECT * FROM notes WHERE event_id = ?').get(id);
    if (!note) return reply.code(404).send({ error: 'note not found' });
    return note;
  });

  app.get('/api/notes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    if (!note) return reply.code(404).send({ error: 'not found' });
    return note;
  });

  app.put('/api/notes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as { id: string; title: string; body: string } | undefined;
    if (!existing) return reply.code(404).send({ error: 'not found' });
    const body = req.body as { title?: string; body?: string };
    db.prepare(`UPDATE notes SET title=?, body=?, updated_at=datetime('now') WHERE id=?`)
      .run(body.title ?? existing.title, body.body ?? existing.body, id);
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    return note;
  });
}
