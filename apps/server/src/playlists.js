import { randomUUID } from 'node:crypto';
import { json, Router } from 'express';
import { addCategoryCoverRoutes } from './category-covers.js';

function workDetails(body) {
  const { name, club = '', series = '' } = body ?? {};
  if ([name, club, series].some((value) => typeof value !== 'string' || value.trim().length > 80) || !name.trim()) return null;
  return [name.trim(), club.trim(), series.trim()];
}

export function playlistsRouter(library, notifyChange) {
  const router = Router();
  addCategoryCoverRoutes(router, library, notifyChange);

  router.get('/', (req, res) => {
    const lists = library.playlists.all().map((list) => ({ ...list, name: list.id === 'watch-later' ? '我的最愛' : list.name, songIds: [] }));
    const byId = new Map(lists.map((list) => [list.id, list]));
    for (const row of library.playlistSongs.all()) byId.get(row.playlist_id)?.songIds.push(row.song_id);
    byId.get('watch-later').activity = library.favoriteActivity.all();
    res.json(lists);
  });

  router.post('/', json({ limit: '4kb' }), (req, res) => {
    const details = workDetails(req.body);
    if (!details) return res.status(400).json({ error: '請輸入作品名稱，各欄位最多 80 個字元。' });
    const { changes } = library.createPlaylist.run(randomUUID(), ...details);
    if (changes) notifyChange();
    res.status(changes ? 201 : 200).json(library.findPlaylist.get(...details));
  });

  router.post('/batch', json({ limit: '16kb' }), (req, res) => {
    const details = workDetails(req.body);
    if (!details?.every(Boolean)) return res.status(400).json({ error: '請選擇或新增社團、系列與作品名稱。' });
    const { songIds } = req.body;
    if (!Array.isArray(songIds) || !songIds.length || songIds.length > 20 ||
        songIds.some((id) => typeof id !== 'string' || !id || id.length > 100)) {
      return res.status(400).json({ error: '每批可分類 1 至 20 首歌曲。' });
    }
    const result = library.assignBatch(randomUUID(), details, [...new Set(songIds)]);
    if (!result) return res.status(409).json({ error: '這批匯入中有歌曲已被移除，尚未儲存分類。' });
    if (result.created || result.changes) notifyChange();
    res.status(result.created ? 201 : 200).json(result.work);
  });

  router.patch('/:listId', json({ limit: '4kb' }), (req, res) => {
    const { listId } = req.params;
    if (listId === 'watch-later' || !library.getPlaylist.get(listId)) return res.status(404).json({ error: '找不到可編輯的作品。' });
    const details = workDetails(req.body);
    if (!details) return res.status(400).json({ error: '請輸入作品名稱，各欄位最多 80 個字元。' });
    const existing = library.findPlaylist.get(...details);
    if (existing && existing.id !== listId) return res.status(409).json({ error: '這個社團與系列已有同名作品。' });
    library.editPlaylist.run(...details, listId);
    notifyChange();
    res.json(library.getPlaylist.get(listId));
  });

  router.post('/:listId/open', (req, res) => {
    const { changes } = library.recordWorkOpen.run(req.params.listId);
    if (!changes) return res.status(404).json({ error: '找不到作品。' });
    notifyChange();
    res.sendStatus(204);
  });

  router.put('/:listId/favorite', (req, res) => {
    const id = req.params.listId;
    if (id === 'watch-later' || !library.getPlaylist.get(id)) return res.status(404).json({ error: '找不到作品。' });
    if (library.favoriteWork.run(id).changes) notifyChange();
    res.sendStatus(204);
  });

  router.delete('/:listId/favorite', (req, res) => {
    if (library.unfavoriteWork.run(req.params.listId).changes) notifyChange();
    res.sendStatus(204);
  });

  router.put('/:listId/songs/:songId', (req, res) => {
    const { listId, songId } = req.params;
    const { changes } = library.addToPlaylist.run(listId, songId);
    if (changes) notifyChange();
    else if (!library.inPlaylist.get(listId, songId)) return res.status(404).json({ error: '找不到播放清單或歌曲。' });
    res.sendStatus(204);
  });

  router.delete('/:listId/songs/:songId', (req, res) => {
    const { changes } = library.removeFromPlaylist.run(req.params.listId, req.params.songId);
    if (changes) notifyChange();
    res.sendStatus(204);
  });

  return router;
}
