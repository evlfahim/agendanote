import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';
import { openDatabase } from '../src/db/database.js';
import { buildApp } from '../src/app.js';

let dir: string; let db: Database.Database; let app: FastifyInstance;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'agendanote-notes-'));
  db = openDatabase(join(dir, 'test.db'));
  app = await buildApp(db);
});
afterEach(async () => { await app.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });

async function makeEvent() {
  const r = await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'Sync', start_time: '2026-11-30T10:00:00', end_time: '2026-11-30T11:00:00', location: 'Room A', attendees: ['a@x.com'] } });
  return r.json();
}

describe('event notes', () => {
  it('auto-creates a note with frontmatter and links on selection', async () => {
    const ev = await makeEvent();
    const r = await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` });
    expect(r.statusCode).toBe(201);
    const note = r.json();
    expect(note.kind).toBe('event');
    expect(note.event_id).toBe(ev.id);
    expect(note.body).toContain('title: Sync');
    expect(note.body).toContain('attendees: [a@x.com]');
    expect(note.body).toContain('Room A');
    const links = db.prepare('SELECT * FROM links WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').all(ev.id, note.id, note.id, ev.id);
    expect(links.length).toBeGreaterThanOrEqual(2);
  });

  it('is idempotent (returns existing note)', async () => {
    const ev = await makeEvent();
    const r1 = await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` });
    const r2 = await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` });
    expect(r2.statusCode).toBe(200);
    expect(r2.json().id).toBe(r1.json().id);
  });

  it('updates note body', async () => {
    const ev = await makeEvent();
    const note = (await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` })).json();
    const r = await app.inject({ method: 'PUT', url: `/api/notes/${note.id}`, payload: { body: '# edited' } });
    expect(r.json().body).toBe('# edited');
  });

  it('404s for unknown event', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/events/nope/note' });
    expect(r.statusCode).toBe(404);
  });
});
