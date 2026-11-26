import { openDatabase, schemaVersion, SCHEMA_VERSION } from './database.js';

const path = process.argv[2] ?? process.env.AGENDANOTE_DB ?? 'agendanote.db';
const db = openDatabase(path);
console.log(`Migrated ${path}: schema v${schemaVersion(db)} (target v${SCHEMA_VERSION})`);
db.close();
