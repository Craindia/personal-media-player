import { useRef, useState } from 'react';
import { changeCategoryCover } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';
import { SongRow } from './SongRow.jsx';
import { WorkEditor } from './WorkEditor.jsx';

const displayName = (name) => name || '未分類';

export function ClubBrowser({ works, covers, songsById, player, onActions, onSaved }) {
  const [club, setClub] = useState(null);
  const [series, setSeries] = useState(null);
  const [workId, setWorkId] = useState(null);
  const [coverError, setCoverError] = useState('');
  const savingCovers = useRef(new Set());
  const [editingWork, setEditingWork] = useState(null);
  const clubs = [...new Set(works.map((work) => work.club || ''))];
  const activeClub = clubs.includes(club) ? club : null;
  const clubWorks = works.filter((work) => (work.club || '') === activeClub);
  const seriesNames = [...new Set(clubWorks.map((work) => work.series || ''))];
  const activeSeries = seriesNames.includes(series) ? series : null;
  const seriesWorks = activeSeries === null ? [] : clubWorks.filter((work) => (work.series || '') === activeSeries);
  const work = seriesWorks.find((item) => item.id === workId);
  const queue = sortSongs((work?.songIds ?? []).map((id) => songsById.get(id)).filter(Boolean));
  const level = activeClub === null ? 'club' : activeSeries === null ? 'series' : 'work';
  const folders = level === 'club' ? clubs : seriesNames;
  const entries = level === 'work' ? seriesWorks.map((item) => ({
    level, workId: item.id, value: item.id, name: item.name,
    coverUrl: covers.find((cover) => cover.level === 'work' && cover.workId === item.id)?.coverUrl,
  })) : folders.map((name) => {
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
    const key = JSON.stringify([entry.level, entry.club, entry.series, entry.workId]);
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

  return <div className="club-browser">
    {activeClub !== null && <nav className="category-path" aria-label="社團位置">
      <button type="button" onClick={() => { setClub(null); setSeries(null); setWorkId(null); setEditingWork(null); }}>所有社團</button>
      <span aria-hidden="true">›</span>
      {activeSeries === null ? <span aria-current="location">{displayName(activeClub)}</span>
        : <><button type="button" onClick={() => { setSeries(null); setWorkId(null); setEditingWork(null); }}>{displayName(activeClub)}</button>
          <span aria-hidden="true">›</span>
          {work ? <><button type="button" onClick={() => { setWorkId(null); setEditingWork(null); }}>{displayName(activeSeries)}</button>
            <span aria-hidden="true">›</span><h2 id="active-work-title" className="category-work-title" aria-current="location">{work.name}</h2></>
            : <span aria-current="location">{displayName(activeSeries)}</span>}</>}
    </nav>}
    {coverError && <p className="library-message errors" role="alert">{coverError}</p>}
    {!work && (entries.length ? <ul className="category-grid" aria-label={{ club: '社團', series: '系列', work: '作品' }[level]}>
      {entries.map((entry) => <li className="category-card" key={entry.value} onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }} onDrop={(event) => void applyCover(event, entry)}>
        <button type="button" className="category-card-open" onClick={() => openEntry(entry)}>
          <span className="category-card-art" aria-hidden="true">{entry.coverUrl && <img src={entry.coverUrl} alt="" draggable={false} />}</span>
          <span className="category-card-name">{entry.name}</span>
        </button>
      </li>)}
    </ul> : <p className="library-message">目前沒有社團。</p>)}
    {work && <section className="series-work" aria-labelledby="active-work-title" key={work.id}>
      {editingWork !== work.id && <button type="button" className="secondary desktop-work-edit" onClick={() => setEditingWork(work.id)}>編輯作品分類</button>}
      {editingWork === work.id && <WorkEditor key={work.id} work={work} works={works} onClose={() => setEditingWork(null)} onSaved={() => {
        setEditingWork(null); onSaved('已儲存作品分類。');
      }} />}
      {!queue.length && <p className="library-message">這個作品目前沒有歌曲。</p>}
      <ul className="song-list" aria-label={`${work.name}的歌曲`}>
        {queue.map((song) => <SongRow key={song.id} song={song} active={player.song?.id === song.id}
          onPlay={() => player.select(song, queue)} onActions={() => onActions(song, work)} />)}
      </ul>
    </section>}
  </div>;
}
