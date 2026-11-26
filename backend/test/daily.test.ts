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
  dir = mkdtempSync(join(tmpdir(), 'agendanote-daily-'));
  db = openDatabase(join(dir, 'test.db'));
  app = await buildApp(db);
});
afterEach(async () => { await app.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });

async function makeEvent(title: string, start: string, end: string) {
  const r = await app.inject({ method: 'POST', url: '/api/events', payload: { title, start_time: start, end_time: end } });
  return r.json();
}

describe('daily rollup', () => {
  it('returns events with notes/memos/summaries for a date', async () => {
    const ev = await makeEvent('Standup', '2026-11-30T09:00:00', '2026-11-30T09:30:00');
    await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` });
    const r = await app.inject({ method: 'GET', url: '/api/daily/2026-11-30' });
    expect(r.statusCode).toBe(200);
    const data = r.json();
    expect(data.events.length).toBe(1);
    expect(data.events[0].event.title).toBe('Standup');
    expect(data.events[0].note.event_id).toBe(ev.id);
  });

  it('auto-creates a daily note idempotently', async () => {
    await makeEvent('Standup', '2026-11-30T09:00:00', '2026-11-30T09:30:00');
    const r1 = await app.inject({ method: 'POST', url: '/api/daily/2026-11-30/note' });
    expect(r1.statusCode).toBe(201);
    const note = r1.json();
    expect(note.kind).toBe('daily');
    expect(note.body).toContain('Standup');
    const r2 = await app.inject({ method: 'POST', url: '/api/daily/2026-11-30/note' });
    expect(r2.statusCode).toBe(200);
    expect(r2.json().id).toBe(note.id);
  });

  it('rejects bad date format', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/daily/not-a-date' });
    expect(r.statusCode).toBe(400);
  });

  it('returns empty rollup for date with no events', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/daily/2026-01-01' });
    expect(r.json().events).toEqual([]);
  });
});
