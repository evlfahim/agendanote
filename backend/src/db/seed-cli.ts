import { openDatabase } from './database.js';
import { seed } from './seed.js';

const path = process.argv[2] ?? process.env.AGENDANOTE_DB ?? 'agendanote.db';
const db = openDatabase(path);
const result = seed(db);
console.log(`Seeded ${path}:`, result);
db.close();
