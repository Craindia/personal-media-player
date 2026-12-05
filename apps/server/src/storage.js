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
    PRAGMA foreign_keys = ON;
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
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      club TEXT NOT NULL DEFAULT '',
      series TEXT NOT NULL DEFAULT '',
      UNIQUE (club, series, name)
    );
    CREATE TABLE IF NOT EXISTS playlist_songs (
      playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      PRIMARY KEY (playlist_id, song_id)
    );
    CREATE INDEX IF NOT EXISTS playlist_songs_song ON playlist_songs(song_id);
    INSERT OR IGNORE INTO playlists (id, name) VALUES ('watch-later', '稍後觀看');
  `);

  if (!db.prepare('PRAGMA table_info(playlists)').all().some(({ name }) => name === 'club')) {
    // Rebuild the unique key while preserving playlist IDs and their track links.
    db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE playlists_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          club TEXT NOT NULL DEFAULT '',
          series TEXT NOT NULL DEFAULT '',
          UNIQUE (club, series, name)
        );
        INSERT INTO playlists_new (id, name) SELECT id, name FROM playlists;
        DROP TABLE playlists;
        ALTER TABLE playlists_new RENAME TO playlists;
        COMMIT;
      `);
    } catch (error) {
      db.exec('ROLLBACK;');
      db.close();
      throw error;
    }
    db.exec('PRAGMA foreign_keys = ON;');
  }

  return {
    music,
    covers,
    uploads,
    close: () => db.close(),
    list: db.prepare('SELECT * FROM songs ORDER BY created_at DESC, id'),
    get: db.prepare('SELECT * FROM songs WHERE id = ?'),
    editSong: db.prepare(`
      UPDATE songs SET title = ?, artist = ?, album = ?, cover_file = ? WHERE id = ? RETURNING *
    `),
    deleteSong: db.prepare('DELETE FROM songs WHERE id = ? RETURNING audio_file, cover_file'),
    playlists: db.prepare("SELECT id, name, club, series FROM playlists ORDER BY id <> 'watch-later', club, series, name, id"),
    playlistSongs: db.prepare('SELECT playlist_id, song_id FROM playlist_songs ORDER BY rowid'),
    getPlaylist: db.prepare('SELECT id, name, club, series FROM playlists WHERE id = ?'),
    findPlaylist: db.prepare('SELECT id, name, club, series FROM playlists WHERE name = ? AND club = ? AND series = ?'),
    createPlaylist: db.prepare('INSERT OR IGNORE INTO playlists (id, name, club, series) VALUES (?, ?, ?, ?)'),
    editPlaylist: db.prepare('UPDATE playlists SET name = ?, club = ?, series = ? WHERE id = ?'),
    addToPlaylist: db.prepare(`
      INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id)
      SELECT playlists.id, songs.id FROM playlists, songs WHERE playlists.id = ? AND songs.id = ?
    `),
    inPlaylist: db.prepare('SELECT 1 FROM playlist_songs WHERE playlist_id = ? AND song_id = ?'),
    removeFromPlaylist: db.prepare('DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?'),
    insert: db.prepare(`
      INSERT INTO songs (id, title, artist, album, duration, audio_file, cover_file, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
  };
}
