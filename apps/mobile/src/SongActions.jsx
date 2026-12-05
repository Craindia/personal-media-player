import { useEffect, useRef, useState } from 'react';
import { createPlaylist, deleteSong, setPlaylistSong } from '@personal-media-player/api';
import { WorkPicker } from './WorkPicker.jsx';
import { WorkFields } from './WorkFields.jsx';

export function SongActions({ song, playlists, currentList, isFavorite, onClose, onChange, onEdit }) {
  const dialog = useRef(null);
  const [mode, setMode] = useState('actions');
  const [target, setTarget] = useState('');
  const [createWork, setCreateWork] = useState(false);
  const [details, setDetails] = useState({ name: '', club: '', series: '' });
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
        <button type="button" disabled={busy} onClick={() => apply(() => setPlaylistSong('watch-later', song.id, !isFavorite), isFavorite ? '已從我的最愛移除。' : '已加入我的最愛。')}>{isFavorite ? '從我的最愛移除' : '加入我的最愛'}</button>
        <button type="button" disabled={busy} onClick={() => { setError(''); setMode('playlist'); }}>加入播放清單</button>
        {!busy && <a className="secondary song-download" href={song.downloadUrl} download>下載原始音檔</a>}
        {currentList && currentList.id !== 'watch-later' && <button type="button" disabled={busy} onClick={() => apply(() => setPlaylistSong(currentList.id, song.id, false), '已從播放清單移除。')}>從這個播放清單移除</button>}
        <button type="button" className="danger" disabled={busy} onClick={() => { setError(''); setMode('delete'); }}>刪除歌曲</button>
      </div>}
      {mode === 'playlist' && <form className="song-action-buttons" onSubmit={(event) => {
        event.preventDefault();
        if (!createWork && !target) return;
        void apply(async () => {
          const id = createWork ? (await createPlaylist(details)).id : target;
          await setPlaylistSong(id, song.id, true);
        }, '已加入播放清單。');
      }}>
        <button type="button" disabled={busy} onClick={() => setCreateWork(!createWork)}>{createWork ? '選擇既有作品' : '新增作品'}</button>
        {createWork ? <fieldset disabled={busy}><WorkFields details={details} onChange={setDetails} works={customLists} /></fieldset>
          : <WorkPicker works={customLists} value={target} onChange={setTarget} disabled={busy} />}
        <button type="submit" disabled={busy || (createWork ? Object.values(details).some((value) => !value.trim()) : !target)}>加入</button>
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
