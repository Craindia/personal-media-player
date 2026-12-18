import { extname, join } from 'node:path';
import { rm } from 'node:fs/promises';
import { json, Router } from 'express';
import multer from 'multer';
import { audioMimeType, coverMimeType, importSong } from './import-song.js';
import { editSong, editSongs, removeUnusedSongCover } from './edit-song.js';
import { maxCoverMiB, sendArtwork } from './cover-files.js';
import { videoCategory } from './video-category.js';
import { createVideoAudioCache, videoAudioFilename } from './video-audio.js';

function describeSong(song, library) {
  const mime = audioMimeType(song.audio_file) ?? '';
  const mediaType = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' :
    mime.startsWith('audio/') ? 'audio' : 'document';
  const coverVersion = song.cover_file && `?v=${encodeURIComponent(song.cover_file)}`;
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    trackNumber: song.track_no,
    discNumber: song.disc_no,
    duration: song.duration,
    mediaType,
    ...(mediaType === 'video' ? {
      chapters: JSON.parse(song.chapters_json || '[]'),
      sourceUrl: song.source_url,
      description: song.video_description,
      ...(song.video_series ? { videoSeries: song.video_series } : {}),
      subtitles: library.subtitles.all(song.id).map(({ language, kind, revision }) => ({
        language, kind, url: `/api/songs/${song.id}/subtitles/${kind}/${encodeURIComponent(language)}?v=${revision}`,
      })),
      backgroundAudioUrl: `/api/songs/${song.id}/background-audio`,
    } : {}),
    ...(mediaType === 'image' || mediaType === 'document' ? { fileType: mime } : {}),
    createdAt: song.created_at,
    streamUrl: `/api/songs/${song.id}/stream`,
    downloadUrl: `/api/songs/${song.id}/download`,
    coverUrl: coverVersion ? `/api/songs/${song.id}/cover${coverVersion}` : null,
    artworkUrl: coverVersion ? `/api/songs/${song.id}/artwork.jpg${coverVersion}&fit=cover` : null,
    coverType: coverMimeType(song.cover_file),
  };
}

export async function removeSongFiles(library, songs) {
  const covers = new Set(songs.map((song) => song.cover_file));
  const results = await Promise.allSettled([
    ...songs.flatMap((song) => [song.audio_file, song.stream_file,
      audioMimeType(song.audio_file)?.startsWith('video/') ? videoAudioFilename(song) : null].filter(Boolean))
      .map((filename) => rm(join(library.music, filename), { force: true })),
    ...[...covers].map((cover) => removeUnusedSongCover(library, cover)),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') console.error(result.reason);
  }
}

export function songsRouter(library, notifyChange) {
  const router = Router();
  const describe = (song) => describeSong(song, library);
  const videoAudio = createVideoAudioCache(library);
  const upload = multer({
    dest: library.uploads,
    limits: { files: 20, fields: 2, fieldSize: 1024 },
  });
  const coverUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxCoverMiB * 1024 * 1024, files: 1, fields: 4, fieldSize: 4096 },
  }).single('cover');
  const batchCoverUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxCoverMiB * 1024 * 1024, files: 1, fields: 1, fieldSize: 2 * 1024 * 1024 },
  }).single('cover');

  router.get('/', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const songs = library.list.all().filter((song) =>
      [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(query)),
    );
    res.json(songs.map(describe));
  });

  router.post('/upload', upload.array('files', 20), async (req, res) => {
    if (!req.files?.length) {
      return res.status(400).json({ error: '請以 files 欄位提供音檔。' });
    }

    const classification = videoCategory(req.body);
    if (Object.keys(req.body).length && (!classification || Object.keys(req.body).length !== 2)) {
      await Promise.all(req.files.map((file) => rm(file.path, { force: true })));
      return res.status(400).json({ error: '請輸入影片作者和系列，各欄位最多 80 個字元。' });
    }
    const results = [];
    let storageFailed = false;
    for (const file of req.files) {
      try {
        const result = await importSong(file, library, {
          videoCategory: classification && { ...classification, club: '影片' },
        });
        results.push(result.song ? { song: describe(result.song) } : result);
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

  router.get('/:id', (req, res) => res.json(describe(res.locals.song)));

  router.get('/:id/subtitles/:kind/:language', (req, res) => {
    const track = library.getSubtitle.get(req.params.id, req.params.kind, req.params.language);
    if (!track) return res.sendStatus(404);
    res.set('X-Content-Type-Options', 'nosniff');
    res.type('text/vtt').send(track.content);
  });

  router.patch('/batch', (req, res, next) => {
    batchCoverUpload(req, res, (error) => {
      if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `封面圖片最多 ${maxCoverMiB} MiB。` });
      if (error?.code === 'LIMIT_FIELD_VALUE') return res.status(413).json({ error: '批次編輯的資料量過大。' });
      next(error);
    });
  }, async (req, res) => {
    let changes;
    try {
      changes = JSON.parse(req.body?.changes);
    } catch {
      return res.status(400).json({ error: '請提供批次編輯資料。' });
    }
    const result = await editSongs(library, changes, req.file);
    if (!result.updated) return res.status(result.status).json({ error: result.error });
    notifyChange();
    res.json(result);
  });

  router.patch('/:id', json({ limit: '16kb' }), (req, res, next) => {
    coverUpload(req, res, (error) => {
      if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `封面圖片最多 ${maxCoverMiB} MiB。` });
      next(error);
    });
  }, async (req, res) => {
    const result = await editSong(library, req.params.id, req.body ?? {}, req.file);
    if (!result.song) return res.status(result.status).json({ error: result.error });
    notifyChange();
    res.json(describe(result.song));
  });

  router.delete('/:id', async (req, res) => {
    const song = library.deleteSong.get(req.params.id);
    if (!song) return res.sendStatus(204);
    notifyChange();
    await removeSongFiles(library, [song]);
    res.sendStatus(204);
  });

  router.get('/:id/stream', (req, res) => {
    const { audio_file, stream_file } = res.locals.song;
    const filename = stream_file ?? audio_file;
    res.type(audioMimeType(filename) ?? 'application/octet-stream');
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(join(library.music, filename));
  });

  router.get('/:id/background-audio', async (req, res) => {
    const song = res.locals.song;
    if (!audioMimeType(song.audio_file)?.startsWith('video/')) return res.sendStatus(404);
    let output;
    try {
      output = await videoAudio(song);
    } catch {
      return res.status(422).json({ error: '無法建立這部影片的背景音軌。' });
    }
    if (!output) return res.sendStatus(404);
    res.type('audio/mp4');
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(output);
  });

  router.get('/:id/download', (req, res) => {
    const { title, audio_file: filename } = res.locals.song;
    const safeTitle = Array.from(title).slice(0, 120).join('')
      .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/g, '');
    res.download(join(library.music, filename), `${safeTitle || 'audio'}${extname(filename)}`);
  });

  router.get('/:id/cover', (req, res) => {
    const cover = res.locals.song.cover_file;
    if (!cover) return res.status(404).json({ error: '這首歌曲沒有封面。' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(join(library.covers, cover));
  });

  router.get('/:id/artwork.jpg', (req, res) => sendArtwork(library, res.locals.song.cover_file, req, res));

  return router;
}
