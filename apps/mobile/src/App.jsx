import { useEffect, useState } from 'react';
import { getCategoryCovers, getPlaylists, getSongs, watchLibrary } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';
import { Player } from './Player.jsx';
import { Upload } from './Upload.jsx';
import { SongActions } from './SongActions.jsx';
import { SongRow } from './SongRow.jsx';
import { SongEditor } from './SongEditor.jsx';
import { ClubBrowser } from './ClubBrowser.jsx';
import { BatchWorkDialog } from './BatchWorkDialog.jsx';
import { usePlayer } from './usePlayer.js';

const pages = [
  ['listen', '立即收聽', '▶'],
  ['library', '媒體庫', '♫'],
  ['tools', '匯入與編輯', '⇧'],
  ['settings', '設定', '⚙︎'],
];
const libraryViews = [['works', '作品'], ['clubs', '社團'], ['artists', '聲優'], ['favorites', '我的最愛'], ['downloads', '下載']];
const currentPage = () => pages.find(([id]) => location.hash === `#${id}`)?.[0] ?? 'library';
const songArtists = (song) => (song.artist ?? '').split('、').map((name) => name.trim()).filter(Boolean);

export function App() {
  const [songs, setSongs] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [playlists, setPlaylists] = useState([]);
  const [covers, setCovers] = useState([]);
  const [view, setView] = useState('works');
  const [artist, setArtist] = useState('');
  const [page, setPage] = useState(currentPage);
  const [action, setAction] = useState(null);
  const [notice, setNotice] = useState('');
  const [editorId, setEditorId] = useState('');
  const [importedIds, setImportedIds] = useState([]);
  const player = usePlayer(songs);

  function refresh() {
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const onPageChange = () => { setPage(currentPage()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onPageChange);
    return () => window.removeEventListener('hashchange', onPageChange);
  }, []);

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
    Promise.all([getSongs(controller.signal), getPlaylists(controller.signal), getCategoryCovers(controller.signal)]).then(([data, lists, categoryCovers]) => {
      if (controller.signal.aborted) return;
      setSongs(data);
      setPlaylists(lists);
      setCovers(categoryCovers);
      setError('');
    }).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message || '無法讀取音樂庫。');
    });
    return () => controller.abort();
  }, [revision]);

  const search = query.trim().toLowerCase();
  const works = playlists.filter((list) => list.id !== 'watch-later');
  const artists = [...new Set((songs ?? []).flatMap(songArtists))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  const favorites = playlists.find((list) => list.id === 'watch-later');
  const songsById = new Map((songs ?? []).map((song) => [song.id, song]));
  const editedSong = songsById.get(editorId);
  const collection = view === 'works' ? songs ?? [] : view === 'artists'
    ? (songs ?? []).filter((song) => !artist || songArtists(song).includes(artist))
    : (favorites?.songIds ?? []).map((id) => songsById.get(id)).filter(Boolean);
  const visible = sortSongs(collection.filter((song) =>
    [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(search)),
  ));
  const recent = (songs ?? []).slice(0, 12);

  function selectView(next) {
    if (next === view) return;
    setView(next);
    setQuery('');
  }

  return (
    <>
      <main className="layout">
        <header className="page-header">
          <h1>{page === 'library' ? '音樂庫' : pages.find(([id]) => id === page)[1]}</h1>
          {page === 'library' && songs && <p>{songs.length} 首歌曲</p>}
        </header>
        {page !== 'settings' && error && <p role="alert" className="library-message errors">{error}</p>}
        {page !== 'settings' && notice && <p role="status" className="library-message">{notice}</p>}
        <div hidden={page !== 'tools'}>
          <Upload onImported={(ids) => { setNotice(''); refresh(); setImportedIds(ids); }} />
          <section className="collection song-editor" aria-labelledby="song-editor-title">
          <h2 id="song-editor-title">編輯工具</h2>
          <label>選擇要編輯的歌曲<select aria-label="選擇要編輯的歌曲" value={editedSong?.id || ''} onChange={(event) => setEditorId(event.target.value)}>
            <option value="">請選擇歌曲</option>
            {(songs ?? []).map((song) => <option key={song.id} value={song.id}>{[song.title, song.artist, song.album].filter(Boolean).join(' · ')}</option>)}
          </select></label>
          {editedSong && <SongEditor key={editedSong.id} song={editedSong} onSaved={() => {
            setEditorId(''); setNotice('已儲存歌曲資料。'); refresh();
          }} />}
          </section>
        </div>
        {page === 'listen' && <section className="collection" aria-labelledby="recent-title">
          <div className="collection-heading"><h2 id="recent-title">最近匯入</h2></div>
          {songs && !recent.length && <p className="library-message">音樂庫目前沒有歌曲。</p>}
          <ul className="song-list">{recent.map((song) => (
            <SongRow key={song.id} song={song} active={player.song?.id === song.id}
              onPlay={() => player.select(song, recent)} onActions={() => setAction({ song })} />
          ))}</ul>
        </section>}
        <section hidden={page !== 'library'} className="library-section" aria-label="媒體庫">
          <div className="library-tabs" role="group" aria-label="音樂庫分類">
            {libraryViews.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => selectView(key)}>{label}</button>
            ))}
          </div>
          {view === 'clubs' && songs && <ClubBrowser works={works} covers={covers} songsById={songsById} player={player}
            onActions={(song, list) => setAction({ song, list })} onSaved={(message) => { setNotice(message); refresh(); }} />}
          {view === 'artists' && <div className="directory-picker">
            <label htmlFor="artist-directory">聲優</label>
            <select id="artist-directory" value={artist} onChange={(event) => setArtist(event.target.value)}>
              <option value="">所有聲優</option>
              {artists.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>}
          {(view === 'artists' || view === 'favorites') && <div className="collection-heading">
            <h2>歌曲</h2>
            <div className="library-actions">
              <input type="search" value={query} placeholder="搜尋歌曲、聲優或專輯" aria-label="搜尋歌曲、聲優或專輯" onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="secondary" onClick={refresh}>重新整理</button>
            </div>
          </div>}
          {!songs && !error && view !== 'downloads' && <p role="status" className="library-message">正在讀取歌曲…</p>}
          {view === 'downloads' && <p className="library-message">目前沒有已下載的內容。</p>}
          {view !== 'clubs' && view !== 'downloads' && <>
            {songs && !visible.length && <p className="library-message">{search ? '找不到符合的歌曲。' : view === 'favorites' ? '目前沒有收藏的歌曲。' : '目前沒有歌曲。'}</p>}
            <ul className="song-list" aria-label="歌曲一覽">
              {visible.map((song) => (
                <SongRow key={song.id} song={song} active={player.song?.id === song.id}
                  onPlay={() => player.select(song, visible)} onActions={() => setAction({ song })} />
              ))}
            </ul>
          </>}
        </section>
      </main>
      <div className="app-dock">
        <Player player={player} />
        <nav className="dock-nav" aria-label="主要導覽">
          {pages.map(([id, label, icon]) => <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}>
            <span aria-hidden="true" className="dock-icon">{icon}</span><span>{label}</span>
          </a>)}
        </nav>
      </div>
      {importedIds.length > 0 && <BatchWorkDialog songIds={importedIds} works={works}
        onClose={() => setImportedIds([])} onSaved={(work) => {
          setNotice(`已將 ${importedIds.length} 首歌曲加入「${work.name}」。`);
          setImportedIds([]);
          refresh();
        }} />}
      {action && <SongActions song={action.song} playlists={playlists} currentList={action.list}
        isFavorite={favorites?.songIds.includes(action.song.id) ?? false}
        onEdit={() => { setEditorId(action.song.id); setAction(null); location.hash = 'tools'; setPage('tools'); }}
        onClose={() => setAction(null)} onChange={(message) => { setNotice(message); refresh(); }} />}
    </>
  );
}
