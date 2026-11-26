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
