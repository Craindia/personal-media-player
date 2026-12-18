import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getCategoryCovers, getPlaylists, getSongs, watchLibrary } from '@personal-media-player/api';
import { groupVideos, sortSongs } from '@personal-media-player/player';
import { Player } from './Player.jsx';
import { Upload } from './Upload.jsx';
import { VideoUrlImport } from './VideoUrlImport.jsx';
import { VideoLibrary } from './VideoLibrary.jsx';
import { SongActions } from './SongActions.jsx';
import { SongRow } from './SongRow.jsx';
import { FileViewer, isPlayable } from './FileViewer.jsx';
import { SongEditor } from './SongEditor.jsx';
import { BatchSongEditor } from './BatchSongEditor.jsx';
import { ClubBrowser } from './ClubBrowser.jsx';
import { BatchWorkDialog } from './BatchWorkDialog.jsx';
import { PlaylistManager } from './PlaylistManager.jsx';
import { usePlayer } from './usePlayer.js';
import { useHorizontalSwipe } from './useHorizontalSwipe.js';
import { useSwipeTransition } from './useSwipeTransition.js';
import { CoverPrivacy } from './coverPrivacy.js';

const pages = [
  ['listen', '立即收聽', '▶'],
  ['library', '音樂庫', '♫'],
  ['videos', '影片庫', '▣'],
  ['tools', '匯入與編輯', '⇧'],
  ['settings', '設定', '⚙︎'],
];
const libraryViews = [['works', '作品'], ['clubs', '社團'], ['artists', '聲優'], ['favorites', '我的最愛'], ['downloads', '下載']];
const currentPage = () => location.hash === '#playlists' ? 'playlists' : pages.find(([id]) => location.hash === `#${id}`)?.[0] ?? 'library';

export function App() {
  const [songs, setSongs] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [playlists, setPlaylists] = useState([]);
  const [covers, setCovers] = useState([]);
  const [view, setView] = useState('works');
  const [viewReset, setViewReset] = useState(0);
  const libraryContent = useRef(null);
  const animateLibrarySwipe = useSwipeTransition(view, libraryContent);
  const [page, setPage] = useState(currentPage);
  const [pageReset, setPageReset] = useState(0);
  const [action, setAction] = useState(null);
  const [viewerId, setViewerId] = useState(null);
  const [notice, setNotice] = useState('');
  const [coverPrivacy, setCoverPrivacy] = useState(() => localStorage.getItem('cover-privacy') === 'on');
  const [backgroundPlayback, setBackgroundPlayback] = useState(() => localStorage.getItem('background-playback') === 'on');
  const [editorId, setEditorId] = useState('');
  const [editorMode, setEditorMode] = useState('single');
  const [batchListId, setBatchListId] = useState('');
  const batchListGrid = useRef(null);
  const [importedIds, setImportedIds] = useState([]);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const workCoverById = useMemo(() => new Map(covers.filter(({ level }) => level === 'work')
    .map((cover) => [cover.workId, cover])), [covers]);
  const defaultCoverBySong = useMemo(() => {
    const bySong = new Map();
    for (const list of playlists) {
      const cover = workCoverById.get(list.id);
      if (!cover) continue;
      for (const id of list.songIds) {
        if (!bySong.has(id)) bySong.set(id, cover);
      }
    }
    return bySong;
  }, [playlists, workCoverById]);
  const player = usePlayer(songs, (songId, workId) => {
    if (workId && playlists.find((list) => list.id === workId)?.songIds.includes(songId)) return workCoverById.get(workId);
    return defaultCoverBySong.get(songId);
  }, coverPrivacy, backgroundPlayback);

  function refresh() {
    setRevision((value) => value + 1);
  }

  function toggleCoverPrivacy() {
    const next = !coverPrivacy;
    localStorage.setItem('cover-privacy', next ? 'on' : 'off');
    setCoverPrivacy(next);
  }

  function toggleBackgroundPlayback() {
    const next = !backgroundPlayback;
    player.changeBackgroundPlayback(next);
    localStorage.setItem('background-playback', next ? 'on' : 'off');
    setBackgroundPlayback(next);
  }

  useEffect(() => {
    function syncPreferences(event) {
      if (event.key === 'cover-privacy' || event.key === null) {
        setCoverPrivacy(localStorage.getItem('cover-privacy') === 'on');
      }
      if (event.key === 'background-playback' || event.key === null) {
        setBackgroundPlayback(localStorage.getItem('background-playback') === 'on');
      }
    }
    window.addEventListener('storage', syncPreferences);
    return () => window.removeEventListener('storage', syncPreferences);
  }, []);

  useLayoutEffect(() => {
    const grid = batchListGrid.current;
    const firstCard = grid?.firstElementChild;
    if (!firstCard) return;
    function limitRows() {
      const height = firstCard.getBoundingClientRect().height;
      if (!height) return;
      const { rowGap, paddingBottom } = getComputedStyle(grid);
      grid.style.maxHeight = `${Math.ceil(height * 3 + parseFloat(rowGap) * 2 + parseFloat(paddingBottom))}px`;
    }
    limitRows();
    const observer = new ResizeObserver(limitRows);
    observer.observe(firstCard, { box: 'border-box' });
    return () => observer.disconnect();
  }, [editorMode]);

  useEffect(() => {
    const onPageChange = () => { setPage(currentPage()); setCreatingPlaylist(false); window.scrollTo(0, 0); };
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
  const playingWorks = player.song ? works.filter((work) => work.songIds.includes(player.song.id)) : [];
  const playingWork = playingWorks.find((work) => work.id === player.workId) ?? playingWorks[0];
  const favorites = playlists.find((list) => list.id === 'watch-later');
  const songsById = new Map((songs ?? []).map((song) => [song.id, song]));
  const musicById = new Map([...songsById].filter(([, item]) => item.mediaType !== 'video'));
  const videos = (songs ?? []).filter((item) => item.mediaType === 'video');
  const videoAuthors = groupVideos(videos, works);
  const musicWorks = works.filter((work) => !work.songIds.length || work.songIds.some((id) => musicById.has(id)));
  const musicArtists = new Set([...musicById.values()].flatMap((item) => item.artist?.split('、').map((name) => name.trim()) ?? []));
  const musicCovers = covers.filter((cover) => cover.level !== 'artist' || musicArtists.has(cover.artist));
  const musicActivity = favorites?.activity?.filter(({ songId }) => !songId || musicById.has(songId));
  const viewedFile = songsById.get(viewerId);
  function openItem(item, items, workId) {
    if (isPlayable(item)) player.select(item, items.filter(isPlayable), workId);
    else setViewerId(item.id);
  }
  const editedSong = songsById.get(editorId);
  const collection = (favorites?.songIds ?? []).map((id) => musicById.get(id)).filter(Boolean);
  const batchList = playlists.find((list) => list.id === batchListId);
  const batchSongs = batchListId === 'all' ? songs ?? [] :
    (batchList?.songIds ?? []).map((id) => songsById.get(id)).filter(Boolean);
  const batchLists = [
    { id: 'all', name: '全部歌曲', icon: '♫' },
    ...(favorites ? [{ id: favorites.id, name: '我的最愛（單曲）', icon: '♥' }] : []),
    ...works.map(({ id, name, club, series }) => ({
      id, name, context: [club, series].filter(Boolean).join(' › '),
      coverUrl: covers.find((cover) => cover.level === 'work' && cover.workId === id)?.coverUrl,
    })),
  ];
  const visible = sortSongs(collection.filter((song) =>
    [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(search)),
  ));

  function selectView(next) {
    setView(next);
    setQuery('');
  }

  function openViewRoot(next) {
    if (next === view) setViewReset((count) => count + 1);
    selectView(next);
    window.scrollTo(0, 0);
  }

  function openPageRoot(event, id) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (id === 'library') {
      openViewRoot('works');
    } else if (id === 'listen' || id === 'videos') {
      setPageReset((value) => value + 1);
    } else if (id === 'tools') {
      setEditorMode('single');
      setEditorId('');
      setBatchListId('');
      setCreatingPlaylist(false);
    }
    window.scrollTo(0, 0);
  }

  const librarySwipe = useHorizontalSwipe((direction) => {
    const index = libraryViews.findIndex(([id]) => id === view);
    const next = libraryViews[index + direction]?.[0];
    if (!next) return;
    animateLibrarySwipe(direction);
    selectView(next);
  }, 'input, select, textarea, dialog, [contenteditable=true]');

  return (
    <CoverPrivacy.Provider value={coverPrivacy}>
      <main className="layout">
        <header className="page-header">
          {page === 'playlists' && <a className="page-back" href="#tools" aria-label="返回匯入與編輯">←</a>}
          <div className="page-heading">
            <h1>{page === 'playlists' ? '播放清單管理' : pages.find(([id]) => id === page)[1]}</h1>
            {page === 'library' && songs && <p>{musicById.size} 個媒體項目</p>}
            {page === 'videos' && songs && <p>{videos.length} 部影片</p>}
          </div>
          {(page === 'listen' || page === 'library' || page === 'videos') && <img className="page-mascot" src="/theme/rabbit.webp" alt="" />}
          {page === 'tools' && <a className="page-tools-link secondary" href="#playlists">播放清單管理</a>}
          {page === 'playlists' && <button className="primary" type="button" aria-expanded={creatingPlaylist}
            onClick={() => setCreatingPlaylist((value) => !value)}>＋ 新增清單</button>}
        </header>
        {page !== 'settings' && error && <p role="alert" className="library-message errors">{error}</p>}
        {page !== 'settings' && notice && <p role="status" className="library-message">{notice}</p>}
        {page === 'settings' && <section className="settings-switches" aria-label="播放與顯示設定"><button type="button" className="settings-switch" role="switch"
          aria-checked={coverPrivacy} onClick={toggleCoverPrivacy}>
          <span>防窺視</span><span className="settings-switch-track" aria-hidden="true" />
        </button>
        <button type="button" className="settings-switch" role="switch"
          aria-checked={backgroundPlayback} onClick={toggleBackgroundPlayback}>
          <span>背景播放</span><span className="settings-switch-track" aria-hidden="true" />
        </button></section>}
        {page === 'playlists' && <PlaylistManager works={works} covers={covers} songsById={songsById}
          creating={creatingPlaylist} onCancelCreate={() => setCreatingPlaylist(false)} onSaved={() => { setNotice(''); refresh(); }} />}
        <div hidden={page !== 'tools'}>
          <Upload authors={videoAuthors} onVideoImported={refresh}
            onImported={(ids) => { setNotice(''); refresh(); setImportedIds(ids); }} />
          <VideoUrlImport authors={videoAuthors} active={page === 'tools'} />
          <section className="collection song-editor" aria-labelledby="song-editor-title">
          <h2 id="song-editor-title">編輯工具</h2>
          <div className="batch-song-modes" role="group" aria-label="編輯模式">
            <button type="button" aria-pressed={editorMode === 'single'} onClick={() => setEditorMode('single')}>單首編輯</button>
            <button type="button" aria-pressed={editorMode === 'batch'} onClick={() => setEditorMode('batch')}>批次編輯</button>
          </div>
          {editorMode === 'single' ? <>
          <label>選擇要編輯的歌曲<select aria-label="選擇要編輯的歌曲" value={editedSong?.id || ''} onChange={(event) => setEditorId(event.target.value)}>
            <option value="">請選擇歌曲</option>
            {(songs ?? []).map((song) => <option key={song.id} value={song.id}>{[song.title, song.artist, song.album].filter(Boolean).join(' · ')}</option>)}
          </select></label>
          {editedSong && <SongEditor key={editedSong.id} song={editedSong} onSaved={() => {
            setEditorId(''); setNotice('已儲存歌曲資料。'); refresh();
          }} />}
          </> : <>
            <h3 id="batch-song-list-title">選擇要編輯的清單</h3>
            <ul ref={batchListGrid} className="category-grid batch-song-lists" aria-labelledby="batch-song-list-title">
              {batchLists.map(({ id, name, context, coverUrl, icon }) => (
                <li key={id} className="category-card">
                  <button type="button" className="category-card-open" aria-pressed={id === batchListId}
                    title={[name, context].filter(Boolean).join(' · ')} onClick={() => setBatchListId(id)}>
                    <span className="category-card-art" aria-hidden="true">
                      {!coverPrivacy && coverUrl
                        ? <img src={coverUrl} alt="" loading="lazy" draggable={false} />
                        : icon || <span className="mascot-placeholder" />}
                    </span>
                    <span className="category-card-label">
                      <span className="category-card-name">{name}</span>
                      {context && <span className="category-card-context">{context}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {batchListId && batchListId !== 'all' && !batchList && <p role="alert">清單已移除，請選擇其他清單。</p>}
            {(batchListId === 'all' || batchList) && <BatchSongEditor key={batchListId} listId={batchListId === 'all' ? null : batchListId}
              songs={batchSongs} onSaved={(count) => {
                setBatchListId((current) => current === batchListId ? '' : current);
                setNotice(`已儲存 ${count} 首歌曲的編輯。`); refresh();
              }} />}
          </>}
          </section>
        </div>
        {page === 'videos' && (songs ? <VideoLibrary key={pageReset} authors={videoAuthors} covers={covers} player={player} onPlay={openItem}
          onCoverSaved={refresh}
          coverFor={(id) => defaultCoverBySong.get(id)?.coverUrl}
          onActions={(song, list) => setAction({ song, list })} /> : !error && <p role="status" className="library-message">正在讀取影片…</p>)}
        {page === 'listen' && (songs ? <ClubBrowser key={pageReset} view="listen" works={musicWorks} covers={musicCovers} songsById={musicById} player={player} onOpenItem={openItem}
          favoriteActivity={musicActivity} onActions={(song, list) => setAction({ song, list })}
          onSaved={(message = '') => { setNotice(message); refresh(); }} /> : !error && <p role="status" className="library-message">正在讀取作品…</p>)}
        <section hidden={page !== 'library'} className="library-section" aria-label="音樂庫" {...librarySwipe}>
          <div className="library-tabs" role="group" aria-label="音樂庫分類">
            {libraryViews.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => openViewRoot(key)}>{label}</button>
            ))}
          </div>
          <div ref={libraryContent}>
          {view !== 'downloads' && songs && <ClubBrowser key={`${view}-${viewReset}`} view={view} works={musicWorks} covers={musicCovers} songsById={musicById} player={player} onOpenItem={openItem}
            favoriteActivity={musicActivity} onActions={(song, list) => setAction({ song, list })} onSaved={(message = '') => { setNotice(message); refresh(); }}>
            {view === 'favorites' && <section className="favorite-tracks" aria-label="收藏的歌曲">
              <div className="collection-heading">
                <h2>收藏的歌曲</h2>
                <div className="library-actions">
                  <input type="search" value={query} placeholder="搜尋歌曲、聲優或專輯" aria-label="搜尋歌曲、聲優或專輯" onChange={(event) => setQuery(event.target.value)} />
                  <button type="button" className="secondary" onClick={refresh}>重新整理</button>
                </div>
              </div>
              {!visible.length && <p className="library-message">{search ? '找不到符合的歌曲。' : '目前沒有收藏的歌曲。'}</p>}
              <ul className="song-list" aria-label="歌曲一覽">
                {visible.map((song) => (
                  <SongRow key={song.id} song={song} fallbackCoverUrl={defaultCoverBySong.get(song.id)?.coverUrl} active={player.song?.id === song.id}
                    onPlay={() => openItem(song, visible, null)} onActions={() => setAction({ song })} />
                ))}
              </ul>
            </section>}
          </ClubBrowser>}
          {!songs && !error && view !== 'downloads' && <p role="status" className="library-message">正在讀取歌曲…</p>}
          {view === 'downloads' && <p className="library-message">目前沒有已下載的內容。</p>}
          </div>
        </section>
      </main>
      <div className="app-dock">
        <Player player={player} workName={playingWork?.name || player.song?.album} />
        <nav className="dock-nav" aria-label="主要導覽">
          {pages.map(([id, label, icon]) => <a key={id} href={`#${id}`} onClick={(event) => openPageRoot(event, id)}
            aria-current={page === id || (id === 'tools' && page === 'playlists') ? 'page' : undefined}>
            <span aria-hidden="true" className="dock-icon">{icon}</span><span>{label}</span>
          </a>)}
        </nav>
      </div>
      {importedIds.length > 0 && <BatchWorkDialog songIds={importedIds} works={works}
        onClose={() => setImportedIds([])} onSaved={(work) => {
          setNotice(`已將 ${importedIds.length} 個檔案加入「${work.name}」。`);
          setImportedIds([]);
          refresh();
        }} />}
      {viewedFile && <FileViewer key={viewedFile.id} file={viewedFile} onClose={() => setViewerId(null)} />}
      {action && <SongActions song={action.song} playlists={playlists} currentList={action.list}
        isFavorite={favorites?.songIds.includes(action.song.id) ?? false}
        onEdit={() => { setEditorMode('single'); setEditorId(action.song.id); setAction(null); location.hash = 'tools'; setPage('tools'); }}
        onClose={() => setAction(null)} onChange={(message) => { setNotice(message); refresh(); }} />}
    </CoverPrivacy.Provider>
  );
}
