import { useRef, useState } from 'react';
import { changeCategoryCover } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';
import { SongRow } from './SongRow.jsx';
import { WorkEditor } from './WorkEditor.jsx';

const displayName = (name) => name || '未分類';

export function ClubBrowser({ works, covers, songsById, player, onActions, onSaved, view }) {
  const [club, setClub] = useState(null);
  const [series, setSeries] = useState(null);
  const [workId, setWorkId] = useState(null);
  const [artist, setArtist] = useState(null);
  const [coverError, setCoverError] = useState('');
  const savingCovers = useRef(new Set());
  const [editingWork, setEditingWork] = useState(null);
  const clubs = [...new Set(works.map((work) => work.club || ''))];
  const activeClub = clubs.includes(club) ? club : null;
  const clubWorks = works.filter((work) => (work.club || '') === activeClub);
  const seriesNames = [...new Set(clubWorks.map((work) => work.series || ''))];
  const activeSeries = seriesNames.includes(series) ? series : null;
  const seriesWorks = activeSeries === null ? [] : clubWorks.filter((work) => (work.series || '') === activeSeries);
  const artists = covers.filter((entry) => entry.level === 'artist');
  const activeArtist = artists.find((entry) => entry.artist === artist);
  const artistWorkIds = new Set(activeArtist?.workIds);
  const workChoices = view === 'works' ? works : view === 'artists' ? works.filter((item) => artistWorkIds.has(item.id)) : seriesWorks;
  const work = workChoices.find((item) => item.id === workId);
  const queue = sortSongs((work?.songIds ?? []).map((id) => songsById.get(id)).filter(Boolean));
  const level = view === 'artists' && !activeArtist ? 'artist'
    : view !== 'clubs' || activeSeries !== null ? 'work' : activeClub === null ? 'club' : 'series';
  const folders = level === 'club' ? clubs : seriesNames;
  const titleCounts = new Map();
  if (view !== 'clubs') {
    for (const item of workChoices) titleCounts.set(item.name, (titleCounts.get(item.name) ?? 0) + 1);
  }
  const entries = level === 'work' ? workChoices.map((item) => ({
    level, workId: item.id, value: item.id, name: item.name,
    context: titleCounts.get(item.name) > 1 ? `${displayName(item.club)} · ${displayName(item.series)}` : null,
    coverUrl: covers.find((cover) => cover.level === 'work' && cover.workId === item.id)?.coverUrl,
  })) : level === 'artist' ? artists.map((item) => ({ ...item, name: item.artist, value: item.artist })) : folders.map((name) => {
    const key = { level, club: level === 'club' ? name : activeClub, series: level === 'club' ? '' : name };
    const coverUrl = covers.find((cover) => cover.level === key.level && cover.club === key.club && cover.series === key.series)?.coverUrl;
    return { ...key, name: displayName(name), value: name, coverUrl };
  });

  function openEntry(entry) {
    if (level === 'club') {
      setClub(entry.value);
      setSeries(null);
    } else if (level === 'series') {
      setSeries(entry.value);
    } else if (level === 'artist') {
      setArtist(entry.value);
    }
    setWorkId(level === 'work' ? entry.value : null);
    setEditingWork(null);
  }

  async function applyCover(event, entry) {
    event.preventDefault();
    const files = event.dataTransfer.files;
    if (!files.length) return;
    if (files.length !== 1) {
      setCoverError('每次只能拖曳一張圖片到卡片。');
      return;
    }
    const file = files[0];
    if (file.size > 10 * 1024 * 1024) {
      setCoverError('封面圖片最多 10 MiB。');
      return;
    }
    const key = JSON.stringify([entry.level, entry.club, entry.series, entry.workId, entry.artist]);
    if (savingCovers.current.has(key)) return;
    savingCovers.current.add(key);
    setCoverError('');
    try {
      await changeCategoryCover(entry, file);
      onSaved(`已更新「${entry.name}」的封面。`);
    } catch (reason) {
      setCoverError(`「${entry.name}」：${reason.message || '無法更新封面。'}`);
    } finally {
      savingCovers.current.delete(key);
    }
  }

  function backToWorks() {
    setWorkId(null);
    setEditingWork(null);
  }

  const path = [];
  if (view === 'works' && work) path.push({ label: '所有作品', open: backToWorks });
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

  return <div className="club-browser">
    {path.length > 0 && <nav className="category-path" aria-label={{ works: '作品位置', clubs: '社團位置', artists: '聲優位置' }[view]}>
      {path.flatMap(({ label, open }, index) => {
        const last = index === path.length - 1;
        const crumb = !last ? <button key={index} type="button" onClick={open}>{label}</button>
          : work ? <h2 key={index} id="active-work-title" className="category-work-title" aria-current="location">{label}</h2>
          : <span key={index} aria-current="location">{label}</span>;
        return index ? [<span key={`separator-${index}`} aria-hidden="true">›</span>, crumb] : [crumb];
      })}
    </nav>}
    {coverError && <p className="library-message errors" role="alert">{coverError}</p>}
    {!work && (entries.length ? <ul className="category-grid" aria-label={{ club: '社團', series: '系列', work: '作品', artist: '聲優' }[level]}>
      {entries.map((entry) => <li className="category-card" key={entry.value} onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }} onDrop={(event) => void applyCover(event, entry)}>
        <button type="button" className="category-card-open" title={entry.name} onClick={() => openEntry(entry)}>
          <span className="category-card-art" aria-hidden="true">{entry.coverUrl && <img src={entry.coverUrl} alt="" draggable={false} />}</span>
          <span className="category-card-label">
            <span className="category-card-name">{entry.name}</span>
            {entry.context && <span className="category-card-context">{entry.context}</span>}
          </span>
        </button>
      </li>)}
    </ul> : <p className="library-message">{{ club: '目前沒有社團。', series: '目前沒有系列。', work: '目前沒有作品。', artist: '目前沒有聲優。' }[level]}</p>)}
    {work && <section className="series-work" aria-labelledby="active-work-title" key={work.id}>
      {editingWork !== work.id && <button type="button" className="secondary desktop-work-edit" onClick={() => setEditingWork(work.id)}>編輯作品分類</button>}
      {editingWork === work.id && <WorkEditor key={work.id} work={work} works={works} onClose={() => setEditingWork(null)} onSaved={() => {
        setEditingWork(null); onSaved('已儲存作品分類。');
      }} />}
      {!queue.length && <p className="library-message">這個作品目前沒有歌曲。</p>}
      <ul className="song-list" aria-label={`${work.name}的歌曲`}>
        {queue.map((song) => <SongRow key={song.id} song={song} active={player.song?.id === song.id}
          onPlay={() => player.select(song, queue, work.id)} onActions={() => onActions(song, work)} />)}
      </ul>
    </section>}
  </div>;
}
