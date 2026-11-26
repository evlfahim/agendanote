import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { LLMClient } from '../llm.js';

interface SummaryRow {
  id: string; event_id: string; note_id: string | null; transcript: string;
  summary_md: string; decisions: string; action_items: string; model: string; created_at: string;
}

function serialize(row: SummaryRow) {
  return {
    ...row,
    decisions: JSON.parse(row.decisions || '[]'),
    action_items: JSON.parse(row.action_items || '[]'),
  };
}

export function registerSummaries(app: FastifyInstance, db: Database.Database, llm: LLMClient) {
  app.post('/api/events/:id/summaries', async (req, reply) => {
    const { id } = req.params as { id: string };
    const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as { id: string; title: string } | undefined;
    if (!ev) return reply.code(404).send({ error: 'event not found' });

    const body = (req.body ?? {}) as { transcript?: string; notes?: string };
    const note = db.prepare('SELECT * FROM notes WHERE event_id = ?').get(id) as { id: string; body: string } | undefined;
    const notes = body.notes ?? note?.body ?? '';
    const transcript = body.transcript ?? '';

    let result;
    try {
      result = await llm.summarize({ title: ev.title, transcript, notes });
    } catch {
      return reply.code(503).send({ error: 'Ollama not reachable', message: 'The local LLM (Ollama) is not reachable. Start Ollama and try again.' });
    }

    const sid = randomUUID();
    db.prepare(`INSERT INTO summaries (id, event_id, note_id, transcript, summary_md, decisions, action_items, model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      sid, id, note?.id ?? null, transcript, result.summary_md,
      JSON.stringify(result.decisions), JSON.stringify(result.action_items), result.model,
    );
    if (note) {
      db.prepare(`INSERT OR IGNORE INTO links (id, from_type, from_id, to_type, to_id, kind) VALUES (?, 'note', ?, 'summary', ?, 'has_summary')`)
        .run(randomUUID(), note.id, sid);
    }
    const row = db.prepare('SELECT * FROM summaries WHERE id = ?').get(sid) as SummaryRow;
    return reply.code(201).send(serialize(row));
  });

  app.get('/api/events/:id/summaries', async (req, reply) => {
    const { id } = req.params as { id: string };
    const rows = db.prepare('SELECT * FROM summaries WHERE event_id = ? ORDER BY created_at DESC').all(id) as SummaryRow[];
    return { summaries: rows.map(serialize) };
  });

  app.get('/api/summaries/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare('SELECT * FROM summaries WHERE id = ?').get(id) as SummaryRow | undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    return serialize(row);
  });
}
