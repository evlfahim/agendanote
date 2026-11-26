import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

interface MemoRow {
  id: string; event_id: string; note_id: string | null; filename: string;
  duration_ms: number; mime_type: string; created_at: string;
}

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_DURATION_MS = 4 * 60 * 60 * 1000;

const EXT_BY_MIME: Record<string, string> = {
  'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/aac': '.aac',
};

export function memoDirFor(base?: string): string {
  const dir = resolve(base ?? process.env.MEMO_DIR ?? 'data/memos');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function registerMemos(app: FastifyInstance, db: Database.Database, memoDir?: string) {
  const dir = memoDirFor(memoDir);

  app.get('/api/events/:id/memos', async (req, reply) => {
    const { id } = req.params as { id: string };
    const rows = db.prepare('SELECT * FROM memos WHERE event_id = ? ORDER BY created_at DESC').all(id) as MemoRow[];
    return { memos: rows };
  });

  app.post('/api/events/:id/memos', async (req, reply) => {
    const { id } = req.params as { id: string };
    const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(id);
    if (!ev) return reply.code(404).send({ error: 'event not found' });

    const data = await req.file();
    if (!data) return reply.code(400).send({ error: 'audio file required' });
    const mime = (data.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!mime || !(mime in EXT_BY_MIME)) {
      return reply.code(415).send({ error: 'unsupported audio type', message: `allowed: ${Object.keys(EXT_BY_MIME).join(', ')}` });
    }
    const fields = data.fields as Record<string, { value?: string } | undefined>;
    const durationRaw = fields?.duration_ms?.value;
    let duration_ms = 0;
    if (durationRaw !== undefined && durationRaw !== '') {
      const parsed = Number(durationRaw);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0 || parsed > MAX_DURATION_MS) {
        return reply.code(400).send({ error: 'invalid duration_ms', message: `must be an integer between 0 and ${MAX_DURATION_MS}` });
      }
      duration_ms = parsed;
    }
    const ext = EXT_BY_MIME[mime];
    const id2 = randomUUID();
    const filename = `${id2}${ext}`;
    const dest = join(dir, filename);
    let bytes = 0;
    try {
      const { createWriteStream } = await import('node:fs');
      const ws = createWriteStream(dest);
      data.file.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) {
          ws.destroy();
          data.file.destroy();
        }
      });
      await pipeline(data.file, ws);
    } catch {
      if (existsSync(dest)) unlinkSync(dest);
      return reply.code(413).send({ error: 'file too large', message: `max ${MAX_BYTES} bytes` });
    }
    if (bytes === 0) {
      if (existsSync(dest)) unlinkSync(dest);
      return reply.code(400).send({ error: 'empty file' });
    }
    if (bytes > MAX_BYTES) {
      if (existsSync(dest)) unlinkSync(dest);
      return reply.code(413).send({ error: 'file too large', message: `max ${MAX_BYTES} bytes` });
    }

    const note = db.prepare('SELECT id FROM notes WHERE event_id = ?').get(id) as { id: string } | undefined;
    db.prepare(`INSERT INTO memos (id, event_id, note_id, filename, duration_ms, mime_type) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id2, id, note?.id ?? null, filename, duration_ms, mime);
    if (note) {
      db.prepare(`INSERT OR IGNORE INTO links (id, from_type, from_id, to_type, to_id, kind) VALUES (?, 'note', ?, 'memo', ?, 'has_memo')`)
        .run(randomUUID(), note.id, id2);
    }
    const row = db.prepare('SELECT * FROM memos WHERE id = ?').get(id2) as MemoRow;
    return reply.code(201).send(row);
  });

  app.get('/api/memos/:id/audio', async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare('SELECT * FROM memos WHERE id = ?').get(id) as MemoRow | undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    const path = join(dir, row.filename);
    if (!existsSync(path)) return reply.code(404).send({ error: 'audio file missing' });
    reply.header('Content-Type', row.mime_type);
    reply.header('Content-Length', String(readFileSync(path).length));
    return reply.send(readFileSync(path));
  });

  app.delete('/api/memos/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare('SELECT * FROM memos WHERE id = ?').get(id) as MemoRow | undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    const path = join(dir, row.filename);
    if (existsSync(path)) unlinkSync(path);
    db.prepare('DELETE FROM memos WHERE id = ?').run(id);
    return { deleted: true };
  });
}
