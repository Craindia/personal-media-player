import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { Router } from 'express';
import multer from 'multer';
import { audioMimeType, coverMimeType, importSong } from './import-song.js';

function describeSong(song) {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
    createdAt: song.created_at,
    streamUrl: `/api/songs/${song.id}/stream`,
    coverUrl: song.cover_file ? `/api/songs/${song.id}/cover` : null,
    coverType: coverMimeType(song.cover_file),
  };
}

export function songsRouter(library, notifyChange) {
  const router = Router();
  const upload = multer({
    dest: library.uploads,
    limits: { files: 20, fields: 0 },
  });

  router.get('/', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const songs = library.list.all().filter((song) =>
      [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(query)),
    );
    res.json(songs.map(describeSong));
  });

  router.post('/upload', upload.array('files', 20), async (req, res) => {
    if (!req.files?.length) {
      return res.status(400).json({ error: '請以 files 欄位提供音檔。' });
    }

    const results = [];
    let storageFailed = false;
    for (const file of req.files) {
      try {
        const result = await importSong(file, library);
        results.push(result.song ? { song: describeSong(result.song) } : result);
      } catch (error) {
        console.error(error);
        storageFailed = true;
        results.push({ error: '儲存音檔失敗。' });
      }
    }

    const status = results.some((result) => result.song)
      ? 201
      : storageFailed ? 500 : 422;
    if (status === 201) notifyChange();
    res.status(status).json({ results });
  });

  router.param('id', (req, res, next, id) => {
    const song = library.get.get(id);
    if (!song) return res.status(404).json({ error: '找不到歌曲。' });
    res.locals.song = song;
    next();
  });

  router.get('/:id', (req, res) => res.json(describeSong(res.locals.song)));

  router.delete('/:id', async (req, res) => {
    const song = library.deleteSong.get(req.params.id);
    if (!song) return res.sendStatus(204);
    notifyChange();
    const files = [join(library.music, song.audio_file)];
    if (song.cover_file) files.push(join(library.covers, song.cover_file));
    const results = await Promise.allSettled(files.map((file) => rm(file, { force: true })));
    for (const result of results) {
      if (result.status === 'rejected') console.error(result.reason);
    }
    res.sendStatus(204);
  });

  router.get('/:id/stream', (req, res) => {
    const { audio_file: filename } = res.locals.song;
    res.type(audioMimeType(filename) ?? 'application/octet-stream');
    res.sendFile(join(library.music, filename));
  });

  router.get('/:id/cover', (req, res) => {
    const cover = res.locals.song.cover_file;
    if (!cover) return res.status(404).json({ error: '這首歌曲沒有封面。' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(join(library.covers, cover));
  });

  return router;
}
