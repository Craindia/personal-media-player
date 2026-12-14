import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const trackScanVersion = 2;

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
      track_no INTEGER,
      disc_no INTEGER,
      track_scanned INTEGER NOT NULL DEFAULT 0,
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
    CREATE TABLE IF NOT EXISTS work_open_history (
      open_order INTEGER PRIMARY KEY AUTOINCREMENT,
      work_id TEXT NOT NULL UNIQUE REFERENCES playlists(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS favorite_activity (
      activity_order INTEGER PRIMARY KEY AUTOINCREMENT,
      song_id TEXT UNIQUE REFERENCES songs(id) ON DELETE CASCADE,
      work_id TEXT UNIQUE REFERENCES playlists(id) ON DELETE CASCADE,
      CHECK ((song_id IS NULL) <> (work_id IS NULL))
    );
    CREATE TRIGGER IF NOT EXISTS activity_favorite_song_added
      AFTER INSERT ON playlist_songs WHEN NEW.playlist_id = 'watch-later'
    BEGIN
      INSERT OR IGNORE INTO favorite_activity (song_id) VALUES (NEW.song_id);
    END;
    CREATE TRIGGER IF NOT EXISTS activity_favorite_song_removed
      AFTER DELETE ON playlist_songs WHEN OLD.playlist_id = 'watch-later'
    BEGIN
      DELETE FROM favorite_activity WHERE song_id = OLD.song_id;
    END;
    INSERT INTO favorite_activity (song_id)
      SELECT song_id FROM playlist_songs WHERE playlist_id = 'watch-later'
      AND NOT EXISTS (SELECT 1 FROM favorite_activity WHERE favorite_activity.song_id = playlist_songs.song_id)
      ORDER BY playlist_songs.rowid;
    CREATE INDEX IF NOT EXISTS playlist_songs_song ON playlist_songs(song_id);
    CREATE TABLE IF NOT EXISTS category_covers (
      level TEXT NOT NULL,
      club TEXT NOT NULL,
      series TEXT NOT NULL,
      cover_file TEXT NOT NULL,
      PRIMARY KEY (level, club, series)
    );
    CREATE TABLE IF NOT EXISTS artist_covers (
      artist TEXT PRIMARY KEY,
      cover_file TEXT NOT NULL
    );
    INSERT OR IGNORE INTO playlists (id, name) VALUES ('watch-later', '稍後觀看');
  `);

  const songColumns = new Set(db.prepare('PRAGMA table_info(songs)').all().map(({ name }) => name));
  if (!songColumns.has('track_no')) db.exec('ALTER TABLE songs ADD COLUMN track_no INTEGER;');
  if (!songColumns.has('disc_no')) db.exec('ALTER TABLE songs ADD COLUMN disc_no INTEGER;');
  if (!songColumns.has('track_scanned')) db.exec('ALTER TABLE songs ADD COLUMN track_scanned INTEGER NOT NULL DEFAULT 0;');
  if (!songColumns.has('stream_file')) db.exec('ALTER TABLE songs ADD COLUMN stream_file TEXT;');
  if (!songColumns.has('video_cover_scanned')) db.exec(`
    BEGIN IMMEDIATE;
    ALTER TABLE songs ADD COLUMN video_cover_scanned INTEGER NOT NULL DEFAULT 0;
    UPDATE songs SET video_cover_scanned = 1 WHERE cover_file IS NOT NULL;
    COMMIT;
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
  if (!db.prepare('PRAGMA table_info(playlists)').all().some(({ name }) => name === 'cover_file')) {
    db.exec('ALTER TABLE playlists ADD COLUMN cover_file TEXT;');
  }

  const getSong = db.prepare('SELECT * FROM songs WHERE id = ?');
  db.exec('CREATE INDEX IF NOT EXISTS songs_cover_file ON songs(cover_file) WHERE cover_file IS NOT NULL');
  const editSong = db.prepare('UPDATE songs SET title = ?, artist = ?, album = ?, cover_file = ? WHERE id = ? RETURNING *');
  const allSongs = db.prepare('SELECT * FROM songs');
  const playlistSongs = db.prepare('SELECT songs.* FROM playlist_songs JOIN songs ON songs.id = song_id WHERE playlist_id = ?');
  const deleteSong = db.prepare('DELETE FROM songs WHERE id = ? RETURNING audio_file, stream_file, cover_file');
  const deleteWorkRow = db.prepare("DELETE FROM playlists WHERE id = ? AND id <> 'watch-later' RETURNING cover_file");

  function deleteWork(id, expectedIds) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const songs = playlistSongs.all(id);
      const work = deleteWorkRow.get(id);
      if (!work) return { status: 404 };
      if (songs.length !== expectedIds.size || songs.some((song) => !expectedIds.has(song.id))) return { status: 409 };
      for (const song of songs) deleteSong.get(song.id);
      db.exec('COMMIT');
      return { work, songs };
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK');
    }
  }

  function editSongs(listId, ids, titles, changes, cover) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const songs = listId === null ? allSongs.all() : playlistSongs.all(listId);
      if (songs.length !== ids.size || songs.some(({ id }) => !ids.has(id))) return null;
      const oldCovers = new Set();
      for (const song of songs) {
        if (cover !== undefined && song.cover_file !== cover) oldCovers.add(song.cover_file);
        editSong.get(
          titles.get(song.id) ?? song.title,
          'artist' in changes ? changes.artist || null : song.artist,
          'album' in changes ? changes.album || null : song.album,
          cover === undefined ? song.cover_file : cover,
          song.id,
        );
      }
      db.exec('COMMIT');
      return oldCovers;
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK');
    }
  }
  const findPlaylist = db.prepare('SELECT id, name, club, series FROM playlists WHERE name = ? AND club = ? AND series = ?');
  const createPlaylist = db.prepare('INSERT OR IGNORE INTO playlists (id, name, club, series) VALUES (?, ?, ?, ?)');
  const addToPlaylist = db.prepare(`
    INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id)
    SELECT playlists.id, songs.id FROM playlists, songs WHERE playlists.id = ? AND songs.id = ?
  `);

  function assignBatch(newId, details, songIds) {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!songIds.every((id) => getSong.get(id))) return null;
      const created = createPlaylist.run(newId, ...details).changes;
      const work = findPlaylist.get(...details);
      let changes = 0;
      for (const id of songIds) changes += addToPlaylist.run(work.id, id).changes;
      db.exec('COMMIT');
      return { work, changes, created: Boolean(created) };
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK');
    }
  }

  return {
    music,
    covers,
    uploads,
    close: () => db.close(),
    list: db.prepare('SELECT * FROM songs ORDER BY created_at DESC, id'),
    songsWithoutTrackScan: db.prepare(`SELECT id, audio_file FROM songs WHERE track_no IS NULL AND track_scanned < ${trackScanVersion}`),
    videosWithoutCover: db.prepare(`
      SELECT id, audio_file, duration FROM songs
      WHERE video_cover_scanned = 0 AND cover_file IS NULL
      AND (audio_file LIKE '%.mp4' OR audio_file LIKE '%.m4v')
    `),
    savePreviewCover: db.prepare(`
      UPDATE songs SET cover_file = ?, video_cover_scanned = 1
      WHERE id = ? AND cover_file IS NULL AND video_cover_scanned = 0
    `),
    saveTrackNumbers: db.prepare(`UPDATE songs SET track_no = ?, disc_no = ?, track_scanned = ${trackScanVersion} WHERE id = ? AND track_scanned < ${trackScanVersion}`),
    get: getSong,
    editSong,
    editSongs,
    songCoverInUse: db.prepare('SELECT 1 FROM songs WHERE cover_file = ? LIMIT 1'),
    deleteSong,
    deleteWork,
    playlists: db.prepare(`
      SELECT playlists.id, name, club, series, open_order AS lastOpenedOrder FROM playlists
      LEFT JOIN work_open_history ON work_open_history.work_id = playlists.id
      ORDER BY playlists.id <> 'watch-later', club, series, name, playlists.id
    `),
    recordWorkOpen: db.prepare(`
      INSERT OR REPLACE INTO work_open_history (work_id)
      SELECT id FROM playlists WHERE id = ? AND id <> 'watch-later'
    `),
    favoriteActivity: db.prepare('SELECT song_id AS songId, work_id AS workId FROM favorite_activity ORDER BY activity_order DESC'),
    favoriteWork: db.prepare("INSERT OR IGNORE INTO favorite_activity (work_id) SELECT id FROM playlists WHERE id = ? AND id <> 'watch-later'"),
    unfavoriteWork: db.prepare('DELETE FROM favorite_activity WHERE work_id = ?'),
    playlistSongs: db.prepare('SELECT playlist_id, song_id FROM playlist_songs ORDER BY rowid'),
    getPlaylist: db.prepare('SELECT id, name, club, series FROM playlists WHERE id = ?'),
    findPlaylist,
    createPlaylist,
    editPlaylist: db.prepare('UPDATE playlists SET name = ?, club = ?, series = ? WHERE id = ?'),
    addToPlaylist,
    assignBatch,
    categoryCovers: db.prepare('SELECT * FROM category_covers'),
    getCategoryCover: db.prepare('SELECT cover_file FROM category_covers WHERE level = ? AND club = ? AND series = ?'),
    setCategoryCover: db.prepare(`
      INSERT INTO category_covers (level, club, series, cover_file) VALUES (?, ?, ?, ?)
      ON CONFLICT (level, club, series) DO UPDATE SET cover_file = excluded.cover_file
    `),
    removeCategoryCover: db.prepare('DELETE FROM category_covers WHERE level = ? AND club = ? AND series = ?'),
    categoryExists: db.prepare("SELECT 1 FROM playlists WHERE id <> 'watch-later' AND club = ? AND (? = 'club' OR series = ?) LIMIT 1"),
    workCovers: db.prepare("SELECT id, cover_file FROM playlists WHERE id <> 'watch-later' AND cover_file IS NOT NULL"),
    artistWorks: db.prepare(`
      SELECT songs.artist, playlist_songs.playlist_id FROM songs
      LEFT JOIN playlist_songs ON playlist_songs.song_id = songs.id AND playlist_songs.playlist_id <> 'watch-later'
      WHERE songs.artist IS NOT NULL
    `),
    artistNames: db.prepare('SELECT DISTINCT artist FROM songs WHERE artist IS NOT NULL'),
    artistCovers: db.prepare('SELECT artist, cover_file FROM artist_covers'),
    getArtistCover: db.prepare('SELECT cover_file FROM artist_covers WHERE artist = ?'),
    setArtistCover: db.prepare(`
      INSERT INTO artist_covers (artist, cover_file) VALUES (?, ?)
      ON CONFLICT (artist) DO UPDATE SET cover_file = excluded.cover_file
    `),
    removeArtistCover: db.prepare('DELETE FROM artist_covers WHERE artist = ?'),
    getWorkCover: db.prepare("SELECT cover_file FROM playlists WHERE id = ? AND id <> 'watch-later'"),
    setWorkCover: db.prepare("UPDATE playlists SET cover_file = ? WHERE id = ? AND id <> 'watch-later'"),
    inPlaylist: db.prepare('SELECT 1 FROM playlist_songs WHERE playlist_id = ? AND song_id = ?'),
    removeFromPlaylist: db.prepare('DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?'),
    insert: db.prepare(`
      INSERT INTO songs (id, title, artist, album, duration, audio_file, cover_file, created_at, track_no, disc_no, stream_file, track_scanned, video_cover_scanned)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${trackScanVersion}, 1)
    `),
  };
}
