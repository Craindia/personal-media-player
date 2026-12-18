import { useContext, useEffect, useId, useRef, useState } from 'react';
import { CoverPrivacy } from './coverPrivacy.js';
import { changeCategoryCover, recordWorkOpen, renameCard, setWorkFavorite } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';
import { SongRow } from './SongRow.jsx';
import { WorkEditor } from './WorkEditor.jsx';
import { WorkActions } from './WorkActions.jsx';

const displayName = (name) => name || '未分類';
const cancelCardPress = (press) => {
  clearTimeout(press.current?.timer);
  press.current = null;
};

function worksByActivity(works, activity) {
  const songPositions = new Map();
  const workPositions = new Map();
  activity.forEach(({ songId, workId }, index) => {
    if (songId) songPositions.set(songId, index);
    if (workId) workPositions.set(workId, index);
  });
  return works.map((work) => ({ work, position: work.songIds.reduce((first, id) => Math.min(first, songPositions.get(id) ?? Infinity), workPositions.get(work.id) ?? Infinity) }))
    .filter(({ position }) => Number.isFinite(position)).sort((a, b) => a.position - b.position).map(({ work }) => work);
}

export function ClubBrowser({ works, covers, songsById, player, onOpenItem, onActions, onSaved, view, favoriteActivity = [], children }) {
  const privateCovers = useContext(CoverPrivacy);
  const titleId = useId();
  const [club, setClub] = useState(null);
  const [series, setSeries] = useState(null);
  const [workId, setWorkId] = useState(null);
  const [artist, setArtist] = useState(null);
  const [browserError, setBrowserError] = useState('');
  const savingCovers = useRef(new Set());
  const [pendingFavorites, setPendingFavorites] = useState(() => new Set());
  const [editingWork, setEditingWork] = useState(null);
  const [workAction, setWorkAction] = useState(null);
  const cardPress = useRef(null);
  const heldCard = useRef(null);
  useEffect(() => () => cancelCardPress(cardPress), []);
  const clubs = [...new Set(works.map((work) => work.club || ''))];
  const activeClub = clubs.includes(club) ? club : null;
  const clubWorks = works.filter((work) => (work.club || '') === activeClub);
  const seriesNames = [...new Set(clubWorks.map((work) => work.series || ''))];
  const activeSeries = seriesNames.includes(series) ? series : null;
  const seriesWorks = activeSeries === null ? [] : clubWorks.filter((work) => (work.series || '') === activeSeries);
  const artists = covers.filter((entry) => entry.level === 'artist');
  const activeArtist = artists.find((entry) => entry.artist === artist);
  const artistWorkIds = new Set(activeArtist?.workIds);
  const workFavorites = favoriteActivity.filter((item) => item.workId);
  const favoriteWorkIds = new Set(workFavorites.map((item) => item.workId));
  const workChoices = view === 'artists' ? works.filter((item) => artistWorkIds.has(item.id)) : view === 'clubs' ? seriesWorks
    : view === 'favorites' ? worksByActivity(works, workFavorites) : works;
  const work = workChoices.find((item) => item.id === workId);
  const workCoverUrl = work && covers.find((cover) => cover.level === 'work' && cover.workId === work.id)?.coverUrl;
  const queue = sortSongs((work?.songIds ?? []).map((id) => songsById.get(id)).filter(Boolean));
  const level = view === 'artists' && !activeArtist ? 'artist'
    : view !== 'clubs' || activeSeries !== null ? 'work' : activeClub === null ? 'club' : 'series';
  const folders = level === 'club' ? clubs : seriesNames;
  const titleCounts = new Map();
  if (view !== 'clubs') {
    for (const item of workChoices) titleCounts.set(item.name, (titleCounts.get(item.name) ?? 0) + 1);
  }

  async function toggleFavorite(entry) {
    const id = entry.workId;
    const selected = favoriteWorkIds.has(id);
    setPendingFavorites((items) => new Set([...items, id]));
    setBrowserError('');
    try {
      await setWorkFavorite(id, !selected);
      onSaved();
    } catch (reason) {
      setBrowserError(reason.message || '無法更新作品收藏。');
    } finally {
      setPendingFavorites((items) => new Set([...items].filter((item) => item !== id)));
    }
  }
  const workEntry = (item) => ({
    level: 'work', workId: item.id, value: item.id, name: item.name,
    context: titleCounts.get(item.name) > 1 ? `${displayName(item.club)} · ${displayName(item.series)}` : null,
    coverUrl: covers.find((cover) => cover.level === 'work' && cover.workId === item.id)?.coverUrl,
  });
  const entries = level === 'work' ? workChoices.map(workEntry)
    : level === 'artist' ? artists.map((item) => ({ ...item, name: item.artist, value: item.artist })) : folders.map((name) => {
    const key = { level, club: level === 'club' ? name : activeClub, series: level === 'club' ? '' : name };
    const coverUrl = covers.find((cover) => cover.level === key.level && cover.club === key.club && cover.series === key.series)?.coverUrl;
    return { ...key, name: displayName(name), value: name, coverUrl };
  });

  function openEntry(entry) {
    setBrowserError('');
    if (entry.level === 'club') {
      setClub(entry.value);
      setSeries(null);
    } else if (entry.level === 'series') {
      setSeries(entry.value);
    } else if (entry.level === 'artist') {
      setArtist(entry.value);
    }
    setWorkId(entry.workId ?? null);
    setEditingWork(null);
    if (entry.workId) {
      window.scrollTo(0, 0);
      void recordWorkOpen(entry.workId).catch(() => setBrowserError('無法儲存最近聽過的作品。'));
    }
  }

  async function applyCover(event, entry) {
    event.preventDefault();
    const files = event.dataTransfer.files;
    if (!files.length) return;
    if (files.length !== 1) {
      setBrowserError('每次只能拖曳一張圖片到卡片。');
      return;
    }
    const file = files[0];
    if (file.size > 10 * 1024 * 1024) {
      setBrowserError('封面圖片最多 10 MiB。');
      return;
    }
    const key = JSON.stringify([entry.level, entry.club, entry.series, entry.workId, entry.artist]);
    if (savingCovers.current.has(key)) return;
    savingCovers.current.add(key);
    setBrowserError('');
    try {
      await changeCategoryCover(entry, file);
      onSaved(`已更新「${entry.name}」的封面。`);
    } catch (reason) {
      setBrowserError(`「${entry.name}」：${reason.message || '無法更新封面。'}`);
    } finally {
      savingCovers.current.delete(key);
    }
  }

  function renderCard(entry) {
    function showActions(button, initialTouch) {
      const item = works.find(({ id }) => id === entry.workId);
      const canDelete = Boolean(item && item.songIds.every((id) => songsById.has(id)));
      heldCard.current = button;
      const bounds = button.getBoundingClientRect();
      const { level, workId, club, series, artist } = entry;
      setWorkAction({ work: item ?? { name: entry.name }, canDelete,
        category: { level, workId, club, series, artist }, initialTouch,
        anchor: { x: bounds.right - 160, y: bounds.top + bounds.height / 2 } });
    }

    return <li className="category-card" key={entry.value} onDragOver={(event) => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }
    }} onDrop={(event) => void applyCover(event, entry)}>
      <button type="button" className="category-card-open" title={entry.name}
        aria-haspopup="dialog"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          cancelCardPress(cardPress);
          heldCard.current = null;
          const button = event.currentTarget;
          const point = { x: event.clientX, y: event.clientY };
          const initialTouch = event.pointerType === 'touch' ? point : null;
          cardPress.current = {
            ...point, initialTouch,
            timer: setTimeout(() => showActions(button, initialTouch), 550),
          };
        }}
        onPointerMove={(event) => {
          const start = cardPress.current;
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelCardPress(cardPress);
        }}
        onPointerUp={() => cancelCardPress(cardPress)}
        onPointerLeave={() => cancelCardPress(cardPress)}
        onPointerCancel={() => cancelCardPress(cardPress)}
        onContextMenu={(event) => {
          event.preventDefault();
          const initialTouch = cardPress.current?.initialTouch;
          cancelCardPress(cardPress);
          showActions(event.currentTarget, initialTouch);
        }}
        onClick={(event) => {
          if (heldCard.current !== event.currentTarget || event.detail === 0) openEntry(entry);
          heldCard.current = null;
        }}>
        <span className="category-card-art" aria-hidden="true">
          {!privateCovers && entry.coverUrl
            ? <img src={entry.coverUrl} alt="" loading="lazy" draggable={false} />
            : <span className="mascot-placeholder" />}
        </span>
        <span className="category-card-label">
          <span className="category-card-name">{entry.name}</span>
          {entry.context && <span className="category-card-context">{entry.context}</span>}
        </span>
      </button>
      {entry.workId && <button type="button" className="work-favorite-toggle" aria-label={`${favoriteWorkIds.has(entry.workId) ? '取消收藏' : '收藏'}「${entry.name}」`}
        aria-pressed={favoriteWorkIds.has(entry.workId)} disabled={pendingFavorites.has(entry.workId)} onClick={() => void toggleFavorite(entry)}>
        <span className="work-favorite-icon" aria-hidden="true" />
      </button>}
    </li>;
  }

  function backToWorks() {
    setWorkId(null);
    setEditingWork(null);
  }

  const path = [];
  if (view === 'listen' && work) path.push({ label: '立即收聽', open: backToWorks });
  if (view === 'works' && work) path.push({ label: '所有作品', open: backToWorks });
  if (view === 'favorites' && work) path.push({ label: '我的最愛', open: backToWorks });
  if (view === 'artists' && activeArtist) {
    path.push({ label: '所有聲優', open: () => { setArtist(null); backToWorks(); } });
    path.push({ label: activeArtist.artist, open: backToWorks });
  }
  if (view === 'clubs' && activeClub !== null) {
    path.push({ label: '所有社團', open: () => { setClub(null); setSeries(null); backToWorks(); } });
    path.push({ label: displayName(activeClub), open: () => { setSeries(null); backToWorks(); } });
    if (activeSeries !== null) path.push({ label: displayName(activeSeries), open: backToWorks });
  }
  if (work) path.push({ label: work.name });
  const shelves = view === 'listen' && !work ? [
    ['最近聽過的作品', works.filter((item) => item.lastOpenedOrder).sort((a, b) => b.lastOpenedOrder - a.lastOpenedOrder), '打開作品後會出現在這裡。'],
    ['最近新增', worksByActivity(works, [...songsById.keys()].map((songId) => ({ songId }))), '目前沒有已匯入曲目的作品。'],
    ['我的最愛', worksByActivity(works, favoriteActivity), '目前沒有收藏的作品。'],
  ] : null;

  return <div className="club-browser">
    {path.length > 0 && <nav className="category-path" aria-label={{ listen: '收聽位置', works: '作品位置', clubs: '社團位置', artists: '聲優位置', favorites: '收藏位置' }[view]}>
      {path.flatMap(({ label, open }, index) => {
        const last = index === path.length - 1;
        const crumb = !last ? <button key={index} type="button" onClick={open}>{label}</button>
          : work ? <h2 key={index} id={titleId} className="category-work-title" aria-current="location">{label}</h2>
          : <span key={index} aria-current="location">{label}</span>;
        return index ? [<span key={`separator-${index}`} aria-hidden="true">›</span>, crumb] : [crumb];
      })}
    </nav>}
    {browserError && <p className="library-message errors" role="alert">{browserError}</p>}
    {workAction && <WorkActions {...workAction} onClose={() => setWorkAction(null)}
      onRename={async (name) => { await renameCard(workAction.category, name); onSaved(); }}
      onDeleted={() => {
      setWorkAction(null);
      onSaved();
    }} />}
    {shelves?.map(([label, items, empty], index) => <section className="work-shelf"
      key={label} aria-labelledby={`${titleId}-shelf-${index}`}>
      <h2 id={`${titleId}-shelf-${index}`}>{label}</h2>
      {items.length ? <ul className="work-shelf-cards">{items.map((item) => renderCard(workEntry(item)))}</ul>
        : <p className="library-message">{empty}</p>}
    </section>)}
    {view === 'favorites' && !work && <h2 className="favorite-work-title">收藏的作品</h2>}
    {!work && !shelves && (entries.length ? <ul className="category-grid" aria-label={view === 'favorites' ? '收藏的作品' : { club: '社團', series: '系列', work: '作品', artist: '聲優' }[level]}>
      {entries.map(renderCard)}
    </ul> : <p className="library-message">{view === 'favorites' ? '目前沒有收藏的作品。' : { club: '目前沒有社團。', series: '目前沒有系列。', work: '目前沒有作品。', artist: '目前沒有聲優。' }[level]}</p>)}
    {view === 'favorites' && !work && children}
    {work && <section className="series-work" aria-labelledby={titleId} key={work.id}>
      {editingWork !== work.id && <button type="button" className="secondary desktop-work-edit" onClick={() => setEditingWork(work.id)}>編輯作品分類</button>}
      {editingWork === work.id && <WorkEditor key={work.id} work={work} works={works} onClose={() => setEditingWork(null)} onSaved={() => {
        setEditingWork(null); onSaved('已儲存作品分類。');
      }} />}
      {!queue.length && <p className="library-message">這個作品目前沒有歌曲。</p>}
      <ul className="song-list" aria-label={`${work.name}的歌曲`}>
        {queue.map((song) => <SongRow key={song.id} song={song} fallbackCoverUrl={workCoverUrl} active={player.song?.id === song.id}
          onPlay={() => onOpenItem(song, queue, work.id)} onActions={() => onActions(song, work)} />)}
      </ul>
    </section>}
  </div>;
}
