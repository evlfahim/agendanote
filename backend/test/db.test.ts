import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { openDatabase, schemaVersion, SCHEMA_VERSION } from '../src/db/database.js';
import { seed } from '../src/db/seed.js';

let dir: string;
let db: Database.Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'agendanote-db-'));
  db = openDatabase(join(dir, 'test.db'));
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('migrations', () => {
  it('creates all tables and records version', () => {
    expect(schemaVersion(db)).toBe(SCHEMA_VERSION);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[]).map(r => r.name);
    for (const t of ['events', 'notes', 'memos', 'summaries', 'links', 'schema_migrations']) {
      expect(tables).toContain(t);
    }
  });

  it('is idempotent', () => {
    openDatabase(join(dir, 'test.db')).close();
    expect(schemaVersion(db)).toBe(SCHEMA_VERSION);
  });
});

describe('seed', () => {
  it('inserts sample data with linked notes/memos/summaries', () => {
    const r = seed(db);
    expect(r.events).toBe(3);
    expect(r.notes).toBe(2);
    expect(r.memos).toBe(1);
    expect(r.summaries).toBe(1);
    expect(r.links).toBe(4);
    expect((db.prepare('SELECT COUNT(*) c FROM events').get() as { c: number }).c).toBe(3);
    expect((db.prepare('SELECT COUNT(*) c FROM links WHERE kind=\'has_note\'').get() as { c: number }).c).toBe(2);
  });

  it('does not duplicate on second run', () => {
    seed(db);
    const r2 = seed(db);
    expect(r2.events).toBe(0);
    expect((db.prepare('SELECT COUNT(*) c FROM events').get() as { c: number }).c).toBe(3);
  });

  it('enforces foreign keys', () => {
    expect(() => db.prepare("INSERT INTO memos (id, event_id, filename) VALUES ('x', 'nonexistent', 'f')").run()).toThrow();
  });
});
