import { useEffect, useState } from 'react';
import { getPlaylists, getSongs, watchLibrary } from '@personal-media-player/api';
import { Player } from './Player.jsx';
import { Upload } from './Upload.jsx';
import { SongActions } from './SongActions.jsx';
import { SongRow } from './SongRow.jsx';
import { SongEditor } from './SongEditor.jsx';
import { usePlayer } from './usePlayer.js';

export function App() {
  const [songs, setSongs] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [playlists, setPlaylists] = useState([]);
  const [listId, setListId] = useState('');
  const [actionSong, setActionSong] = useState(null);
  const [notice, setNotice] = useState('');
  const [editorId, setEditorId] = useState(null);
  const player = usePlayer(songs);

  function refresh() {
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const stopWatching = watchLibrary(refresh);
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refresh();
    }
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('online', refreshWhenVisible);
    return () => {
      stopWatching();
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getSongs(controller.signal), getPlaylists(controller.signal)]).then(([data, lists]) => {
      if (controller.signal.aborted) return;
      setSongs(data);
      setPlaylists(lists);
      setError('');
    }).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message || '無法讀取音樂庫。');
    });
    return () => controller.abort();
  }, [revision]);

  const search = query.trim().toLowerCase();
  const currentList = playlists.find((list) => list.id === listId);
  const songsById = new Map((songs ?? []).map((song) => [song.id, song]));
  const editedSong = songsById.get(editorId);
  const collection = currentList ? currentList.songIds.map((id) => songsById.get(id)).filter(Boolean) : songs ?? [];
  const visible = collection.filter((song) =>
    [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(search)),
  );

  return (
    <>
      <main className="layout">
        <header className="page-header">
          <h1>音樂庫</h1>
          {songs && <p>{songs.length} 首歌曲</p>}
          <button type="button" className="secondary" aria-expanded={editorId !== null} onClick={() => setEditorId(editorId === null ? '' : null)}>編輯工具</button>
        </header>
        <Upload onImported={refresh} />
        {editorId !== null && <section className="collection song-editor" aria-labelledby="song-editor-title">
          <h2 id="song-editor-title">編輯工具</h2>
          <label>選擇要編輯的歌曲<select value={editedSong?.id || ''} onChange={(event) => setEditorId(event.target.value)}>
            <option value="">請選擇歌曲</option>
            {(songs ?? []).map((song) => <option key={song.id} value={song.id}>{[song.title, song.artist, song.album].filter(Boolean).join(' · ')}</option>)}
          </select></label>
          {editedSong && <SongEditor key={editedSong.id} song={editedSong} onSaved={() => {
            setEditorId(''); setNotice('已儲存歌曲資料。'); refresh();
          }} />}
        </section>}
        <section className="collection" aria-labelledby="collection-title">
          <div className="collection-heading">
            <h2 id="collection-title">歌曲</h2>
            <div className="library-actions">
              <select aria-label="顯示播放清單" value={listId} onChange={(event) => setListId(event.target.value)}>
                <option value="">全部歌曲</option>
                {playlists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
              </select>
              <input type="search" value={query} placeholder="搜尋歌曲、歌手或專輯" aria-label="搜尋歌曲、歌手或專輯" onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="secondary" onClick={refresh}>重新整理</button>
            </div>
          </div>
          {error && <p role="alert" className="library-message errors">{error}</p>}
          {notice && <p role="status" className="library-message">{notice}</p>}
          {!songs && !error && <p role="status" className="library-message">正在讀取歌曲…</p>}
          {songs && !visible.length && <p className="library-message">{search ? '找不到符合的歌曲。' : currentList ? '這個播放清單目前沒有歌曲。' : '音樂庫目前沒有歌曲。'}</p>}
          <ul className="song-list">
            {visible.map((song) => (
              <SongRow key={song.id} song={song} active={player.song?.id === song.id}
                onPlay={() => player.select(song, visible)} onActions={() => setActionSong(song)} />
            ))}
          </ul>
        </section>
      </main>
      <Player player={player} />
      {actionSong && <SongActions song={actionSong} playlists={playlists} currentList={currentList}
        onEdit={() => { setEditorId(actionSong.id); setActionSong(null); requestAnimationFrame(() => document.getElementById('song-editor-title')?.scrollIntoView()); }}
        onClose={() => setActionSong(null)} onChange={(message) => { setNotice(message); refresh(); }} />}
    </>
  );
}
