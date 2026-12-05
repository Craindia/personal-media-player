import { randomUUID } from 'node:crypto';
import { json, Router } from 'express';

function workDetails(body) {
  const { name, club = '', series = '' } = body ?? {};
  if ([name, club, series].some((value) => typeof value !== 'string' || value.trim().length > 80) || !name.trim()) return null;
  return [name.trim(), club.trim(), series.trim()];
}

export function playlistsRouter(library, notifyChange) {
  const router = Router();

  router.get('/', (req, res) => {
    const lists = library.playlists.all().map((list) => ({ ...list, name: list.id === 'watch-later' ? '我的最愛' : list.name, songIds: [] }));
    const byId = new Map(lists.map((list) => [list.id, list]));
    for (const row of library.playlistSongs.all()) byId.get(row.playlist_id)?.songIds.push(row.song_id);
    res.json(lists);
  });

  router.post('/', json({ limit: '4kb' }), (req, res) => {
    const details = workDetails(req.body);
    if (!details) return res.status(400).json({ error: '請輸入作品名稱，各欄位最多 80 個字元。' });
    const { changes } = library.createPlaylist.run(randomUUID(), ...details);
    if (changes) notifyChange();
    res.status(changes ? 201 : 200).json(library.findPlaylist.get(...details));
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
