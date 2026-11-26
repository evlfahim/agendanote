import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';
import { openDatabase } from '../src/db/database.js';
import { buildApp } from '../src/app.js';
import { MockLLMClient } from '../src/llm.js';

let dir: string; let db: Database.Database; let app: FastifyInstance;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'agendanote-search-'));
  db = openDatabase(join(dir, 'test.db'));
  app = await buildApp(db, { llm: new MockLLMClient() });
});
afterEach(async () => { await app.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });

async function makeEvent(title: string, start: string, end: string) {
  const r = await app.inject({ method: 'POST', url: '/api/events', payload: { title, start_time: start, end_time: end } });
  return r.json();
}

describe('search', () => {
  it('finds notes by body content', async () => {
    const ev = await makeEvent('Standup', '2026-11-30T09:00:00', '2026-11-30T09:30:00');
    const note = (await app.inject({ method: 'POST', url: `/api/events/${ev.id}/note` })).json();
    await app.inject({ method: 'PUT', url: `/api/notes/${note.id}`, payload: { body: 'Discuss the quarterly roadmap and budget' } });
    const r = await app.inject({ method: 'GET', url: '/api/search?q=roadmap' });
    expect(r.statusCode).toBe(200);
    const data = r.json();
    expect(data.notes.some((n: any) => n.id === note.id)).toBe(true);
  });

  it('finds summaries by transcript and decisions', async () => {
    const ev = await makeEvent('Review', '2026-11-30T10:00:00', '2026-11-30T11:00:00');
    await app.inject({ method: 'POST', url: `/api/events/${ev.id}/summaries`, payload: { transcript: 'we decided to ship the widget' } });
    const r = await app.inject({ method: 'GET', url: '/api/search?q=widget' });
    expect(r.json().summaries.length).toBeGreaterThan(0);
  });

  it('finds memos by event title', async () => {
    const ev = await makeEvent('Zebra Meeting', '2026-11-30T12:00:00', '2026-11-30T13:00:00');
    db.prepare(`INSERT INTO memos (id, event_id, filename, duration_ms, mime_type) VALUES ('m1', ?, 'm1.webm', 1000, 'audio/webm')`).run(ev.id);
    const r = await app.inject({ method: 'GET', url: '/api/search?q=Zebra' });
    expect(r.json().memos.some((m: any) => m.id === 'm1')).toBe(true);
  });

  it('returns empty results for no match and 400 for missing q', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/search?q=zzzznope' });
    expect(r.json().notes).toEqual([]);
    const bad = await app.inject({ method: 'GET', url: '/api/search' });
    expect(bad.statusCode).toBe(400);
  });

  it('handles special characters safely', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/search?q=%22%20OR%20NEAR' });
    expect(r.statusCode).toBe(200);
  });
});
