import Fastify, { type FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { registerEvents } from './routes/events.js';
import { registerNotes } from './routes/notes.js';
import { registerMemos } from './routes/memos.js';
import multipart from '@fastify/multipart';

export async function buildApp(db?: Database.Database, opts?: { memoDir?: string }): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });

  app.get('/api/health', async () => ({ status: 'ok', service: 'agendanote-backend' }));

  if (db) {
    registerEvents(app, db);
    registerNotes(app, db);
    registerMemos(app, db, opts?.memoDir);
  }

  return app;
}
