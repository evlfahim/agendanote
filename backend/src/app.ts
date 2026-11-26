import Fastify, { type FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { registerEvents } from './routes/events.js';
import { registerNotes } from './routes/notes.js';

export async function buildApp(db?: Database.Database): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.get('/api/health', async () => ({ status: 'ok', service: 'agendanote-backend' }));

  if (db) {
    registerEvents(app, db);
    registerNotes(app, db);
  }

  return app;
}
