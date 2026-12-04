import { randomUUID } from 'node:crypto';
import { json, Router } from 'express';

export function playlistsRouter(library, notifyChange) {
  const router = Router();

  router.get('/', (req, res) => {
    const lists = library.playlists.all().map((list) => ({ ...list, songIds: [] }));
    const byId = new Map(lists.map((list) => [list.id, list]));
    for (const row of library.playlistSongs.all()) byId.get(row.playlist_id)?.songIds.push(row.song_id);
    res.json(lists);
  });

  router.post('/', json({ limit: '4kb' }), (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 80) return res.status(400).json({ error: '播放清單名稱須為 1 至 80 個字元。' });
    const { changes } = library.createPlaylist.run(randomUUID(), name);
    if (changes) notifyChange();
    res.status(changes ? 201 : 200).json(library.findPlaylist.get(name));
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
