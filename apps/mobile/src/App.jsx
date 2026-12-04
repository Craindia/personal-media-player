import { useEffect, useState } from 'react';
import { getSongs } from '@personal-media-player/api';
import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';
import { Player } from './Player.jsx';
import { Upload } from './Upload.jsx';
import { usePlayer } from './usePlayer.js';

export function App() {
  const [songs, setSongs] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const player = usePlayer();

  function refresh() {
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refresh();
    }
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('online', refreshWhenVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getSongs(controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setSongs(data);
      setError('');
    }).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message || '無法讀取音樂庫。');
    });
    return () => controller.abort();
  }, [revision]);

  const search = query.trim().toLowerCase();
  const visible = (songs ?? []).filter((song) =>
    [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(search)),
  );

  return (
    <>
      <main className="layout">
        <header className="page-header">
          <h1>音樂庫</h1>
          {songs && <p>{songs.length} 首歌曲</p>}
        </header>
        <Upload onImported={refresh} />
        <section className="collection" aria-labelledby="collection-title">
          <div className="collection-heading">
            <h2 id="collection-title">歌曲</h2>
            <div className="library-actions">
              <input type="search" value={query} placeholder="搜尋歌曲、歌手或專輯" aria-label="搜尋歌曲、歌手或專輯" onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="secondary" onClick={refresh}>重新整理</button>
            </div>
          </div>
          {error && <p role="alert" className="library-message errors">{error}</p>}
          {!songs && !error && <p role="status" className="library-message">正在讀取歌曲…</p>}
          {songs && !visible.length && <p className="library-message">{search ? '找不到符合的歌曲。' : '音樂庫目前沒有歌曲。'}</p>}
          <ul className="song-list">
            {visible.map((song) => (
              <li key={song.id}>
                <button className="song-row" type="button" aria-current={player.song?.id === song.id ? 'true' : undefined} onClick={() => player.select(song, visible)}>
                  <Artwork song={song} />
                  <span className="song-text">
                    <strong>{song.title}</strong>
                    <span>{[song.artist || '未知歌手', song.album].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="song-duration">{formatTime(song.duration)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Player player={player} />
    </>
  );
}
