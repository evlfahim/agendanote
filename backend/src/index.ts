import { buildApp } from './app.js';
import { openDatabase } from './db/database.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';
const dbPath = process.env.DB_PATH ?? 'agendanote.db';

const db = openDatabase(dbPath);
const app = await buildApp(db);
try {
  await app.listen({ port, host });
  console.log(`AgendaNote backend listening on http://${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
