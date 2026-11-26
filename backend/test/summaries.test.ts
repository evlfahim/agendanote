import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { buildApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { MockLLMClient } from '../src/llm.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';

let tmp: string; let db: Database.Database; let app: FastifyInstance; let eventId: string;

beforeEach(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'summary-test-'));
  db = openDatabase(join(tmp, 'test.db'));
  app = await buildApp(db, { llm: new MockLLMClient() });
  const ev = await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'Sprint Planning', start_time: '2026-11-26T10:00:00', end_time: '2026-11-26T11:00:00' } });
  eventId = ev.json().id;
});
afterEach(async () => { await app.close(); db.close(); rmSync(tmp, { recursive: true, force: true }); });

describe('summaries', () => {
  it('generates structured summary from transcript via mock LLM', async () => {
    await app.inject({ method: 'POST', url: `/api/events/${eventId}/note` });
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/summaries`, payload: { transcript: 'We decided to ship v2 next sprint. The team should write the migration plan. Action: Alice to draft the spec.' } });
    expect(res.statusCode).toBe(201);
    const s = res.json();
    expect(s.summary_md).toContain('Sprint Planning');
    expect(s.model).toBe('mock-llm');
    expect(Array.isArray(s.decisions)).toBe(true);
    expect(Array.isArray(s.action_items)).toBe(true);
    expect(s.decisions.length).toBeGreaterThan(0);
    const link = db.prepare(`SELECT * FROM links WHERE from_type='note' AND to_type='summary' AND to_id=?`).get(s.id);
    expect(link).toBeTruthy();
  });

  it('lists summaries for an event', async () => {
    await app.inject({ method: 'POST', url: `/api/events/${eventId}/summaries`, payload: { transcript: 'We decided to ship.' } });
    const list = await app.inject({ method: 'GET', url: `/api/events/${eventId}/summaries` });
    expect(list.json().summaries).toHaveLength(1);
  });

  it('404s for missing event', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/events/nope/summaries', payload: {} });
    expect(res.statusCode).toBe(404);
  });

  it('returns 503 with clean message when LLM is unreachable', async () => {
    const failing = { summarize: async () => { throw new Error('TypeError: fetch failed'); } };
    const app2 = await buildApp(db, { llm: failing });
    const res = await app2.inject({ method: 'POST', url: `/api/events/${eventId}/summaries`, payload: {} });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toBe('Ollama not reachable');
    expect(JSON.stringify(res.json())).not.toContain('fetch failed');
    await app2.close();
  });
});
