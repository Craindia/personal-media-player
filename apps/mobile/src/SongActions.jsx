import { useEffect, useRef, useState } from 'react';
import { createPlaylist, deleteSong, setPlaylistSong } from '@personal-media-player/api';

export function SongActions({ song, playlists, currentList, onClose, onChange, onEdit }) {
  const dialog = useRef(null);
  const [mode, setMode] = useState('actions');
  const [target, setTarget] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const customLists = playlists.filter((list) => list.id !== 'watch-later');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function apply(action, message) {
    setBusy(true);
    setError('');
    try {
      await action();
      onChange(message);
      onClose();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="song-actions" aria-labelledby="song-actions-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <h2 id="song-actions-title">{song.title}</h2>
      {mode === 'actions' && <div className="song-action-buttons">
        <button type="button" disabled={busy} onClick={onEdit}>編輯歌曲資料</button>
        <button type="button" disabled={busy} onClick={() => apply(() => setPlaylistSong('watch-later', song.id, true), '已加入稍後觀看。')}>加入稍後觀看</button>
        <button type="button" disabled={busy} onClick={() => { setError(''); setMode('playlist'); }}>加入播放清單</button>
        {currentList && <button type="button" disabled={busy} onClick={() => apply(() => setPlaylistSong(currentList.id, song.id, false), '已從播放清單移除。')}>從這個播放清單移除</button>}
        <button type="button" className="danger" disabled={busy} onClick={() => { setError(''); setMode('delete'); }}>刪除歌曲</button>
      </div>}
      {mode === 'playlist' && <form className="song-action-buttons" onSubmit={(event) => {
        event.preventDefault();
        void apply(async () => {
          const id = target || (await createPlaylist(name)).id;
          await setPlaylistSong(id, song.id, true);
        }, '已加入播放清單。');
      }}>
        <label>播放清單<select value={target} disabled={busy} onChange={(event) => setTarget(event.target.value)}>
          <option value="">新增播放清單</option>
          {customLists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select></label>
        {!target && <label>清單名稱<input value={name} maxLength={80} required disabled={busy} onChange={(event) => setName(event.target.value)} /></label>}
        <button type="submit" disabled={busy || (!target && !name.trim())}>加入</button>
      </form>}
      {mode === 'delete' && <div className="song-action-buttons">
        <p>將從音樂庫及所有播放清單永久刪除這首歌曲。</p>
        <button type="button" className="danger" disabled={busy} onClick={() => apply(() => deleteSong(song.id), '已刪除歌曲。')}>確認刪除</button>
      </div>}
      {error && <p className="errors" role="alert">{error}</p>}
      <button type="button" className="secondary" disabled={busy} onClick={onClose}>取消</button>
    </dialog>
  );
}
