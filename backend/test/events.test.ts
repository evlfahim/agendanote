import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';
import { openDatabase } from '../src/db/database.js';
import { buildApp } from '../src/app.js';

let dir: string;
let db: Database.Database;
let app: FastifyInstance;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'agendanote-events-'));
  db = openDatabase(join(dir, 'test.db'));
  app = await buildApp(db);
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('events CRUD', () => {
  it('creates, reads, updates, deletes an event', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'Test', start_time: '2026-11-30T10:00:00', end_time: '2026-11-30T11:00:00', attendees: ['a@x.com'] } });
    expect(create.statusCode).toBe(201);
    const ev = create.json();
    expect(ev.id).toBeTruthy();
    expect(ev.attendees).toEqual(['a@x.com']);

    const get = await app.inject({ method: 'GET', url: `/api/events/${ev.id}` });
    expect(get.json().title).toBe('Test');

    const upd = await app.inject({ method: 'PUT', url: `/api/events/${ev.id}`, payload: { title: 'Updated' } });
    expect(upd.json().title).toBe('Updated');

    const del = await app.inject({ method: 'DELETE', url: `/api/events/${ev.id}` });
    expect(del.json().deleted).toBe(true);
    const gone = await app.inject({ method: 'GET', url: `/api/events/${ev.id}` });
    expect(gone.statusCode).toBe(404);
  });

  it('rejects invalid create', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'x' } });
    expect(r.statusCode).toBe(400);
  });
});

describe('queries', () => {
  beforeEach(async () => {
    await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'A', start_time: '2026-11-30T09:00:00', end_time: '2026-11-30T10:00:00' } });
    await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'B', start_time: '2026-12-15T09:00:00', end_time: '2026-12-15T10:00:00' } });
  });

  it('day view filters to the day', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/events?view=day&date=2026-11-30' });
    expect(r.json().events.map((e: any) => e.title)).toEqual(['A']);
  });

  it('month view filters to the month', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/events?view=month&date=2026-11-15' });
    expect(r.json().events.map((e: any) => e.title)).toEqual(['A']);
  });

  it('week view filters to the week', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/events?view=week&date=2026-11-30' });
    expect(r.json().events.map((e: any) => e.title)).toEqual(['A']);
  });
});

describe('ICS import', () => {
  it('imports sample ICS fixture', async () => {
    const ics = readFileSync(join(__dirname, 'fixtures', 'sample.ics'), 'utf8');
    const r = await app.inject({ method: 'POST', url: '/api/events/import-ics', payload: { ics } });
    expect(r.statusCode).toBe(201);
    expect(r.json().imported).toBe(3);
    const rows = db.prepare('SELECT * FROM events').all() as any[];
    expect(rows).toHaveLength(3);
    const standup = rows.find(r => r.title === 'Team standup');
    expect(standup.attendees).toContain('alice@example.com');
    expect(standup.attendees).toContain('bob@example.com');
    expect(standup.description).toContain('Daily sync');
    const offsite = rows.find(r => r.title === 'All-day offsite');
    expect(offsite.start_time).toBe('2026-12-01T00:00:00');
  });
});

describe('cascade delete', () => {
  it('removes notes, links, memos, summaries and memo files', async () => {
    const memoDir = join(dir, 'memos');
    const app2 = await buildApp(db, { memoDir });
    const create = await app2.inject({ method: 'POST', url: '/api/events', payload: { title: 'Del', start_time: '2026-11-30T10:00:00', end_time: '2026-11-30T11:00:00' } });
    const ev = create.json();
    const note = (await app2.inject({ method: 'POST', url: `/api/events/${ev.id}/note` })).json();
    // memo upload
    const boundary = '----testboundary';
    const audio = Buffer.from('fake-audio-bytes');
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.webm"\r\nContent-Type: audio/webm\r\n\r\n`),
      audio,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const memo = await app2.inject({ method: 'POST', url: `/api/events/${ev.id}/memos`, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }, payload });
    expect(memo.statusCode).toBe(201);
    const memoRow = memo.json();
    const memoPath = join(memoDir, memoRow.filename);
    const { existsSync } = await import('node:fs');
    expect(existsSync(memoPath)).toBe(true);
    // summary row directly
    db.prepare(`INSERT INTO summaries (id, event_id, note_id, transcript, summary_md, decisions, action_items, model) VALUES ('s1', ?, ?, '', 'sum', '[]', '[]', 'mock')`).run(ev.id, note.id);

    const del = await app2.inject({ method: 'DELETE', url: `/api/events/${ev.id}` });
    expect(del.statusCode).toBe(200);
    expect(del.json().removed).toEqual({ notes: 1, memos: 1, summaries: 1 });
    expect(db.prepare('SELECT * FROM notes WHERE event_id = ?').all(ev.id)).toHaveLength(0);
    expect(db.prepare('SELECT * FROM memos WHERE event_id = ?').all(ev.id)).toHaveLength(0);
    expect(db.prepare('SELECT * FROM summaries WHERE event_id = ?').all(ev.id)).toHaveLength(0);
    expect(db.prepare('SELECT * FROM links WHERE from_id = ? OR to_id = ?').all(ev.id, ev.id)).toHaveLength(0);
    expect(existsSync(memoPath)).toBe(false);
    await app2.close();
  });
});
