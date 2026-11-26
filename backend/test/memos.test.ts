import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { buildApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';

let tmp: string; let db: Database.Database; let app: FastifyInstance; let eventId: string;

beforeEach(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'memo-test-'));
  db = openDatabase(join(tmp, 'test.db'));
  app = await buildApp(db, { memoDir: join(tmp, 'memos') });
  const ev = await app.inject({ method: 'POST', url: '/api/events', payload: { title: 'Standup', start_time: '2026-11-26T09:00:00', end_time: '2026-11-26T09:30:00' } });
  eventId = ev.json().id;
});
afterEach(async () => { await app.close(); db.close(); rmSync(tmp, { recursive: true, force: true }); });

function multipartBody(filename: string, content: Buffer, mime: string, fields: Record<string,string> = {}) {
  const boundary = '----testboundary';
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`));
  parts.push(content);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

describe('memos', () => {
  it('uploads audio, stores file, links to note', async () => {
    await app.inject({ method: 'POST', url: `/api/events/${eventId}/note` });
    const { payload, headers } = multipartBody('memo.webm', Buffer.from('fake-audio-bytes'), 'audio/webm', { duration_ms: '1234' });
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    expect(res.statusCode).toBe(201);
    const memo = res.json();
    expect(memo.duration_ms).toBe(1234);
    expect(memo.mime_type).toBe('audio/webm');
    expect(existsSync(join(tmp, 'memos', memo.filename))).toBe(true);
    const note = db.prepare('SELECT id FROM notes WHERE event_id = ?').get(eventId) as { id: string };
    expect(memo.note_id).toBe(note.id);
    const link = db.prepare(`SELECT * FROM links WHERE from_type='note' AND from_id=? AND to_type='memo' AND to_id=?`).get(note.id, memo.id);
    expect(link).toBeTruthy();
  });

  it('lists memos and serves audio', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.from('audio'), 'audio/webm');
    const created = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    const memo = created.json();
    const list = await app.inject({ method: 'GET', url: `/api/events/${eventId}/memos` });
    expect(list.json().memos).toHaveLength(1);
    const audio = await app.inject({ method: 'GET', url: `/api/memos/${memo.id}/audio` });
    expect(audio.statusCode).toBe(200);
    expect(audio.headers['content-type']).toContain('audio/webm');
    expect(audio.body).toBe('audio');
  });

  it('deletes memo and file', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.from('audio'), 'audio/webm');
    const created = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    const memo = created.json();
    const res = await app.inject({ method: 'DELETE', url: `/api/memos/${memo.id}` });
    expect(res.statusCode).toBe(200);
    expect(existsSync(join(tmp, 'memos', memo.filename))).toBe(false);
    expect(db.prepare('SELECT * FROM memos WHERE id = ?').get(memo.id)).toBeUndefined();
  });

  it('404s for unknown event', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.from('a'), 'audio/webm');
    const res = await app.inject({ method: 'POST', url: '/api/events/nope/memos', payload, headers });
    expect(res.statusCode).toBe(404);
  });
});

describe('memo upload validation', () => {
  it('rejects non-audio MIME with 415', async () => {
    const { payload, headers } = multipartBody('fake.txt', Buffer.from('hello'), 'text/plain');
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    expect(res.statusCode).toBe(415);
  });

  it('rejects invalid duration_ms with 400', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.from('audio'), 'audio/webm', { duration_ms: 'not-a-number' });
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    expect(res.statusCode).toBe(400);
  });

  it('rejects oversized duration_ms with 400', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.from('audio'), 'audio/webm', { duration_ms: String(5 * 60 * 60 * 1000) });
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    expect(res.statusCode).toBe(400);
  });

  it('rejects empty file with 400', async () => {
    const { payload, headers } = multipartBody('m.webm', Buffer.alloc(0), 'audio/webm');
    const res = await app.inject({ method: 'POST', url: `/api/events/${eventId}/memos`, payload, headers });
    expect(res.statusCode).toBe(400);
  });
});
