import Fastify, { type FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { registerEvents } from './routes/events.js';
import { registerNotes } from './routes/notes.js';
import { registerMemos } from './routes/memos.js';
import { registerSummaries } from './routes/summaries.js';
import { registerDaily } from './routes/daily.js';
import { registerSearch } from './routes/search.js';
import { defaultLLMClient, type LLMClient } from './llm.js';
import multipart from '@fastify/multipart';

export async function buildApp(db?: Database.Database, opts?: { memoDir?: string; llm?: LLMClient }): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });

  app.get('/api/health', async () => ({ status: 'ok', service: 'agendanote-backend' }));

  if (db) {
    registerEvents(app, db, opts?.memoDir);
    registerNotes(app, db);
    registerMemos(app, db, opts?.memoDir);
    registerSummaries(app, db, opts?.llm ?? defaultLLMClient());
    registerDaily(app, db);
    registerSearch(app, db);
  }

  return app;
}
