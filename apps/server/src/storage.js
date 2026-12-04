import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openLibrary(storageDir) {
  const music = resolve(storageDir, 'music');
  const covers = resolve(storageDir, 'covers');
  const uploads = resolve(storageDir, 'uploads');
  const databaseDir = resolve(storageDir, 'database');

  for (const directory of [music, covers, uploads, databaseDir]) {
    mkdirSync(directory, { recursive: true });
  }

  const db = new DatabaseSync(resolve(databaseDir, 'library.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artist TEXT,
      album TEXT,
      duration REAL,
      audio_file TEXT NOT NULL,
      cover_file TEXT,
      created_at TEXT NOT NULL
    );
  `);

  return {
    music,
    covers,
    uploads,
    close: () => db.close(),
    list: db.prepare('SELECT * FROM songs ORDER BY created_at DESC, id'),
    get: db.prepare('SELECT * FROM songs WHERE id = ?'),
    insert: db.prepare(`
      INSERT INTO songs (id, title, artist, album, duration, audio_file, cover_file, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
  };
}
