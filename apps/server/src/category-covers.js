import { join } from 'node:path';
import { json } from 'express';
import multer from 'multer';
import { groupVideos } from '@personal-media-player/player';
import { audioMimeType } from './import-song.js';
import { removeSongFiles } from './songs.js';
import { maxCoverMiB, newCoverFilename, removeCover, sendArtwork, writeCover } from './cover-files.js';

const artistNames = (value) => value.split('、').map((name) => name.trim()).filter(Boolean);

function videoCategoryGroups(library, author) {
  const works = new Map(library.playlists.all().filter(({ id }) => id !== 'watch-later')
    .map((work) => [work.id, { ...work, songIds: [] }]));
  for (const row of library.playlistSongs.all()) works.get(row.playlist_id)?.songIds.push(row.song_id);
  const videos = library.list.all().filter(({ audio_file }) => audioMimeType(audio_file)?.startsWith('video/'));
  return groupVideos(videos, works.values()).get(author);
}

function renamePlan(library, { level, workId, club, series, artist, author, merge }, name, targetAuthor = author) {
  const playlists = library.playlists.all().filter(({ id }) => id !== 'watch-later');
  const coverRows = library.categoryCovers.all();
  const plan = {};
  if (level === 'work') {
    const work = playlists.find(({ id }) => id === workId);
    if (!work) return null;
    plan.lists = [{ ...work, name }];
  } else if (level === 'club' || level === 'series') {
    const selected = playlists.filter((work) => work.club === club && (level === 'club' || work.series === series));
    if (!selected.length) return null;
    if (playlists.some((work) => level === 'club' ? work.club === name && name !== club
      : work.club === club && work.series === name && name !== series)) return { conflict: true };
    plan.lists = selected.map((work) => level === 'club' ? { ...work, club: name } : { ...work, series: name });
    plan.covers = coverRows.filter((row) => ['club', 'series'].includes(row.level) && row.club === club
      && (level === 'club' || (row.level === 'series' && row.series === series)))
      .map((row) => ({ level: row.level, oldClub: row.club, oldSeries: row.series,
        club: level === 'club' ? name : row.club, series: level === 'club' ? row.series : name }));
  } else if (level === 'artist') {
    if (name.includes('、')) return { invalid: true };
    const songs = library.list.all().filter((song) => song.artist && !audioMimeType(song.audio_file)?.startsWith('video/'));
    if (name !== artist && songs.some((song) => artistNames(song.artist).includes(name))) return { conflict: true };
    plan.artists = songs.filter((song) => artistNames(song.artist).includes(artist))
      .map((song) => ({ id: song.id, artist: artistNames(song.artist).map((value) => value === artist ? name : value).join('、') }));
    if (!plan.artists.length) return null;
    plan.artistCover = [name, artist];
  } else {
    const groups = videoCategoryGroups(library, author);
    if (!groups) return null;
    if (level === 'video-author') {
      if (name !== author && videoCategoryGroups(library, name)) return { conflict: true };
      plan.artists = [...groups.values()].flat().map(({ video }) => ({ id: video.id, artist: name }));
    } else {
      const entries = groups.get(series);
      if (!entries) return null;
      const moving = targetAuthor !== author;
      const targetGroups = moving ? videoCategoryGroups(library, targetAuthor) : groups;
      const sameCard = !moving && name === series;
      if (merge && (sameCard || !targetGroups?.has(name))) return { missingTarget: true };
      if (!merge && !sameCard && targetGroups?.has(name)) return { conflict: true };
      if (moving) plan.artists = entries.map(({ video }) => ({ id: video.id, artist: targetAuthor }));
      const ids = new Set(entries.map(({ video }) => video.id));
      const workIds = new Set(entries.map(({ work }) => work?.id));
      const mixed = new Set(library.playlistSongs.all().filter((row) => !ids.has(row.song_id)).map((row) => row.playlist_id));
      plan.lists = playlists.filter(({ id }) => workIds.has(id) && !mixed.has(id))
        .map((work) => ({ ...work, series: name, club: moving ? targetAuthor : work.club }));
      if (merge || moving) {
        // Keep both works if their titles collide. The video grouping is updated independently.
        const reserved = new Set();
        plan.lists = plan.lists.filter((work) => {
          const existing = library.findPlaylist.get(work.name, work.club, name);
          const key = JSON.stringify([work.name, work.club]);
          if (reserved.has(key) || (existing && existing.id !== work.id)) return false;
          reserved.add(key);
          return true;
        });
      }
      plan.videos = entries.map(({ video }) => ({ id: video.id, series: name }));
    }
    plan.covers = coverRows.filter((row) => ['video-author', 'video-series'].includes(row.level) && row.club === author
      && (level === 'video-author' || (row.level === 'video-series' && row.series === series)))
      .map((row) => ({ level: row.level, oldClub: row.club, oldSeries: row.series,
        club: level === 'video-author' ? name : targetAuthor, series: level === 'video-author' ? row.series : name }));
    if (level === 'video-series' && (merge || targetAuthor !== author)) {
      const targetCover = library.getCategoryCover.get('video-series', targetAuthor, name)?.cover_file;
      const sourceCover = library.getCategoryCover.get('video-series', author, series)?.cover_file;
      if (targetCover && sourceCover) {
        plan.covers = [];
        plan.removeCover = { key: ['video-series', author, series], filename: sourceCover === targetCover ? null : sourceCover };
      }
    }
  }
  return plan;
}

function categoryAccess(library, { level, club, series = '', workId, artist, author }) {
  if (level === 'video-author' || level === 'video-series') {
    if (typeof author !== 'string' || !author || typeof series !== 'string' || (level === 'video-series' && !series)) return null;
    const key = [level, author, level === 'video-author' ? '' : series];
    return {
      exists: () => {
        const groups = videoCategoryGroups(library, author);
        return level === 'video-author' ? Boolean(groups) : Boolean(groups?.has(series));
      },
      get: () => library.getCategoryCover.get(...key)?.cover_file,
      set: (cover) => cover ? library.setCategoryCover.run(...key, cover) : library.removeCategoryCover.run(...key),
    };
  }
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

  router.patch('/card-name', json({ limit: '8kb' }), async (req, res) => {
    const { level, name: rawName, merge, targetAuthor: rawAuthor } = req.body ?? {};
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!['work', 'club', 'series', 'artist', 'video-author', 'video-series'].includes(level) || !name || (!merge && name.length > 80)) {
      return res.status(400).json({ error: '請輸入新名稱，最多 80 個字元。' });
    }
    if (req.body.merge && (req.body.merge !== true || level !== 'video-series')) {
      return res.status(400).json({ error: '只有影片系列可以合併。' });
    }
    const targetAuthor = typeof rawAuthor === 'string' ? rawAuthor.trim() : undefined;
    if (rawAuthor !== undefined && (level !== 'video-series' || !targetAuthor
        || (targetAuthor.length > 80 && !videoCategoryGroups(library, targetAuthor)))) {
      return res.status(400).json({ error: '請輸入新作者名稱，最多 80 個字元，或選擇現有作者。' });
    }
    const plan = renamePlan(library, req.body, name, targetAuthor);
    if (!plan) return res.status(404).json({ error: '找不到這張卡片。' });
    if (plan.invalid) return res.status(400).json({ error: '請輸入單一聲優名稱。' });
    if (plan.conflict) return res.status(409).json({ error: '這個分類已有同名卡片。' });
    if (plan.missingTarget) return res.status(409).json({ error: '目標系列已變更，請重新選擇。' });
    try {
      library.renameCard(plan);
    } catch (error) {
      if ((error.errcode & 255) !== 19) throw error;
      return res.status(409).json({ error: '已有同名的卡片或播放清單。' });
    }
    notifyChange();
    if (plan.removeCover?.filename) await removeCover(library, plan.removeCover.filename);
    res.sendStatus(204);
  });

  router.delete('/video-category', json({ limit: '2mb' }), async (req, res) => {
    const { level, author, series, songIds } = req.body ?? {};
    if (!['video-author', 'video-series'].includes(level) || typeof author !== 'string' || !author ||
        (level === 'video-series' && (typeof series !== 'string' || !series)) ||
        !Array.isArray(songIds) || !songIds.length || songIds.some((id) => typeof id !== 'string' || !id)) {
      return res.status(400).json({ error: '請指定要刪除的影片卡片與影片。' });
    }
    const result = library.deleteVideoCategory(level, author, series, new Set(songIds), () => videoCategoryGroups(library, author));
    if (result.status === 404) return res.status(404).json({ error: '找不到要刪除的影片卡片。' });
    if (result.status === 409) return res.status(409).json({ error: '卡片內的影片已變更，請重新開啟選單確認。' });
    notifyChange();
    await Promise.all([removeSongFiles(library, result.songs), ...result.covers.map((cover) => removeCover(library, cover))]);
    res.json({ deleted: result.songs.length });
  });

  router.get('/categories', (_req, res) => {
    const categoryCovers = library.categoryCovers.all().map(({ level, club, series, cover_file }) => {
      const details = { level, series, ...(level.startsWith('video-') ? { author: club } : { club }) };
      return {
        ...details,
        coverUrl: `/api/playlists/category-cover?${new URLSearchParams({ ...details, v: cover_file })}`,
      };
    });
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
    if (!category) return res.status(400).json({ error: '請指定要設定封面的分類。' });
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
