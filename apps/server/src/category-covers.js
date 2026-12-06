import { join } from 'node:path';
import multer from 'multer';
import { maxCoverMiB, newCoverFilename, removeCover, sendArtwork, writeCover } from './cover-files.js';

const artistNames = (value) => value.split('、').map((name) => name.trim()).filter(Boolean);

function categoryAccess(library, { level, club, series = '', workId, artist }) {
  if (level === 'work' && typeof workId === 'string' && workId.length > 0 && workId.length <= 100) {
    return {
      exists: () => Boolean(library.getWorkCover.get(workId)),
      get: () => library.getWorkCover.get(workId)?.cover_file,
      set: (cover) => library.setWorkCover.run(cover, workId),
    };
  }
  if (level === 'artist' && typeof artist === 'string' && artist.length > 0) {
    return {
      exists: () => library.artistNames.all().some((row) => artistNames(row.artist).includes(artist)),
      get: () => library.getArtistCover.get(artist)?.cover_file,
      set: (cover) => cover ? library.setArtistCover.run(artist, cover) : library.removeArtistCover.run(artist),
    };
  }
  if (level !== 'club' && level !== 'series') return null;
  if ([club, series].some((value) => typeof value !== 'string' || value.length > 80)) return null;
  const key = [level, club, level === 'club' ? '' : series];
  return {
    exists: () => Boolean(library.categoryExists.get(club, level, key[2])),
    get: () => library.getCategoryCover.get(...key)?.cover_file,
    set: (cover) => cover ? library.setCategoryCover.run(...key, cover) : library.removeCategoryCover.run(...key),
  };
}

export function addCategoryCoverRoutes(router, library, notifyChange) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxCoverMiB * 1024 * 1024, files: 1, fields: 0 },
  }).single('cover');

  router.get('/categories', (_req, res) => {
    const categoryCovers = library.categoryCovers.all().map(({ level, club, series, cover_file }) => ({
      level, club, series,
      coverUrl: `/api/playlists/category-cover?${new URLSearchParams({ level, club, series, v: cover_file })}`,
    }));
    const workCovers = library.workCovers.all().map(({ id, cover_file }) => ({
      level: 'work', workId: id,
      coverUrl: `/api/playlists/category-cover?${new URLSearchParams({ level: 'work', workId: id, v: cover_file })}`,
      artworkUrl: `/api/playlists/work-artwork.jpg?${new URLSearchParams({ workId: id, v: cover_file })}`,
    }));
    const artistWorks = new Map();
    for (const { artist, playlist_id } of library.artistWorks.all()) {
      for (const name of artistNames(artist)) {
        if (!artistWorks.has(name)) artistWorks.set(name, new Set());
        if (playlist_id) artistWorks.get(name).add(playlist_id);
      }
    }
    const artistImages = new Map(library.artistCovers.all().map(({ artist, cover_file }) => [artist, cover_file]));
    const artists = [...artistWorks].sort(([left], [right]) => left.localeCompare(right, 'zh-Hant')).map(([artist, workIds]) => {
      const file = artistImages.get(artist);
      return {
        level: 'artist', artist, workIds: [...workIds],
        coverUrl: file ? `/api/playlists/category-cover?${new URLSearchParams({ level: 'artist', artist, v: file })}` : null,
      };
    });
    res.json([...categoryCovers, ...workCovers, ...artists]);
  });

  router.get('/work-artwork.jpg', (req, res) => {
    const { workId } = req.query;
    const cover = typeof workId === 'string' && library.getWorkCover.get(workId)?.cover_file;
    return sendArtwork(library, cover, req, res);
  });

  router.use('/category-cover', (req, res, next) => {
    const category = categoryAccess(library, req.query);
    if (!category) return res.status(400).json({ error: '請指定社團、系列、作品或聲優。' });
    if (!category.exists()) return res.status(404).json({ error: '找不到這個分類。' });
    res.locals.category = category;
    next();
  });

  router.get('/category-cover', (_req, res) => {
    const cover = res.locals.category.get();
    if (!cover) return res.status(404).json({ error: '這個分類尚未設定封面。' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(join(library.covers, cover));
  });

  router.put('/category-cover', (req, res, next) => {
    upload(req, res, (error) => {
      if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `封面圖片最多 ${maxCoverMiB} MiB。` });
      next(error);
    });
  }, async (req, res) => {
    const cover = req.file && await newCoverFilename(req.file.buffer);
    if (!cover) return res.status(422).json({ error: '請選擇有效的 JPEG、PNG 或 WebP 圖片。' });
    const category = res.locals.category;
    let saved = false;
    try {
      await writeCover(library, cover, req.file.buffer);
      if (!category.exists()) return res.status(404).json({ error: '找不到這個分類。' });
      const previous = category.get();
      category.set(cover);
      saved = true;
      notifyChange();
      await removeCover(library, previous);
      res.sendStatus(204);
    } finally {
      if (!saved) await removeCover(library, cover);
    }
  });

  router.delete('/category-cover', async (_req, res) => {
    const category = res.locals.category;
    const cover = category.get();
    if (cover) {
      category.set(null);
      notifyChange();
      await removeCover(library, cover);
    }
    res.sendStatus(204);
  });
}
