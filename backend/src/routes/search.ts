import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';

function escapeFts(q: string): string {
  // Quote each token to avoid FTS5 syntax errors; keep prefix matching via trailing *
  const tokens = q.trim().split(/\s+/).filter(Boolean).map(t => `"${t.replace(/"/g, '""')}"`);
  return tokens.join(' ');
}

export function registerSearch(app: FastifyInstance, db: Database.Database) {
  app.get('/api/search', async (req, reply) => {
    const q = ((req.query as { q?: string }).q ?? '').trim();
    if (!q) return reply.code(400).send({ error: 'q required' });
    const match = escapeFts(q);
    const limit = Math.min(50, Math.max(1, parseInt((req.query as { limit?: string }).limit ?? '20', 10) || 20));

    const notes = db.prepare(`
      SELECT n.id, n.title, n.kind, n.date, n.event_id, snippet(notes_fts, 2, '[', ']', '…', 12) AS snippet
      FROM notes_fts f JOIN notes n ON n.id = f.note_id
      WHERE notes_fts MATCH ? ORDER BY rank LIMIT ?`).all(match, limit);

    const summaries = db.prepare(`
      SELECT s.id, s.event_id, s.model, snippet(summaries_fts, 0, '[', ']', '…', 12) AS snippet
      FROM summaries_fts f JOIN summaries s ON s.id = f.summary_id
      WHERE summaries_fts MATCH ? ORDER BY rank LIMIT ?`).all(match, limit);

    const memos = db.prepare(`
      SELECT m.id, m.event_id, m.duration_ms, m.mime_type, snippet(memos_fts, 1, '[', ']', '…', 12) AS snippet
      FROM memos_fts f JOIN memos m ON m.id = f.memo_id
      WHERE memos_fts MATCH ? ORDER BY rank LIMIT ?`).all(match, limit);

    return { q, notes, summaries, memos };
  });
}
