import { useContext, useEffect, useRef, useState } from 'react';
import { changeCategoryCover, deleteVideoCategory, renameCard } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';
import { CoverPrivacy } from './coverPrivacy.js';
import { SongRow } from './SongRow.jsx';
import { WorkActions } from './WorkActions.jsx';

function sortedEntries(groups) {
  return [...groups].sort(([a], [b]) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
}

export function VideoLibrary({ authors, covers, player, onPlay, onActions, coverFor, onCoverSaved }) {
  const privateCovers = useContext(CoverPrivacy);
  const [selectedAuthor, setAuthor] = useState(null);
  const [selectedSeries, setSeries] = useState(null);
  const [coverError, setCoverError] = useState('');
  const [cardMenu, setCardMenu] = useState(null);
  const press = useRef(null);
  const held = useRef(null);
  const saving = useRef(new Set());
  const groups = authors.get(selectedAuthor);
  const entries = groups?.get(selectedSeries);
  const queue = entries ? sortSongs(entries.map(({ video }) => video)) : [];

  function cancelPress() {
    clearTimeout(press.current?.timer);
    press.current = null;
  }

  useEffect(() => cancelPress, []);

  function navigate(author, series = null) {
    setAuthor(author);
    setSeries(series);
    window.scrollTo(0, 0);
  }

  async function applyCover(event, category) {
    event.preventDefault();
    const files = event.dataTransfer.files;
    if (!files.length) return;
    if (files.length !== 1) {
      setCoverError('每次只能拖曳一張圖片到卡片。');
      return;
    }
    const key = JSON.stringify(category);
    if (saving.current.has(key)) return;
    saving.current.add(key);
    setCoverError('');
    try {
      await changeCategoryCover(category, files[0]);
      onCoverSaved();
    } catch (error) {
      setCoverError(error.message);
    } finally {
      saving.current.delete(key);
    }
  }

  function card(name, items, select, category) {
    const custom = covers.find((cover) => cover.level === category.level && cover.author === category.author
      && (category.level === 'video-author' || cover.series === category.series));
    const cover = privateCovers ? null : custom?.coverUrl || items.map(({ video }) => video.coverUrl || coverFor(video.id)).find(Boolean);
    function showMenu(button, initialTouch) {
      held.current = button;
      const bounds = button.getBoundingClientRect();
      setCardMenu({
        work: { name, songIds: items.map(({ video }) => video.id) },
        category, initialTouch,
        anchor: { x: bounds.right - 160, y: bounds.top + bounds.height / 2 },
      });
    }
    return (
      <li className="category-card" key={name} onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }} onDrop={(event) => void applyCover(event, category)}>
        <button className="category-card-open" type="button" title={name} aria-haspopup="dialog"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            cancelPress();
            held.current = null;
            const button = event.currentTarget;
            const point = { x: event.clientX, y: event.clientY };
            const initialTouch = event.pointerType === 'touch' ? point : null;
            press.current = { ...point, initialTouch, timer: setTimeout(() => showMenu(button, initialTouch), 550) };
          }}
          onPointerMove={(event) => {
            const point = press.current;
            if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) > 10) cancelPress();
          }}
          onPointerUp={cancelPress} onPointerLeave={cancelPress} onPointerCancel={cancelPress}
          onContextMenu={(event) => {
            event.preventDefault();
            const initialTouch = press.current?.initialTouch;
            cancelPress();
            showMenu(event.currentTarget, initialTouch);
          }}
          onClick={(event) => {
            if (held.current !== event.currentTarget || event.detail === 0) select();
            held.current = null;
          }}>
          <span className="category-card-art" aria-hidden="true">
            {cover ? <img src={cover} loading="lazy" alt="" /> : <span className="mascot-placeholder" />}
          </span>
          <span className="category-card-label"><span className="category-card-name">{name}</span></span>
        </button>
      </li>
    );
  }

  if (!authors.size) return <p className="library-message">目前沒有影片。</p>;

  return (
    <section className="library-section" aria-label="影片分類">
      {cardMenu && <WorkActions {...cardMenu} videoCard onClose={() => setCardMenu(null)}
        seriesAuthor={cardMenu.category.author}
        videoAuthors={cardMenu.category.level === 'video-series' ? new Map(sortedEntries(authors)
          .map(([author, series]) => [author, sortedEntries(series).map(([title]) => title)])) : undefined}
        onRename={async (name, merge, destination) => {
          const category = cardMenu.category;
          await renameCard(category, name, merge, destination === category.author ? undefined : destination);
          if (destination && destination !== category.author) navigate(destination);
          onCoverSaved();
        }}
        onRemove={() => deleteVideoCategory(cardMenu.category, cardMenu.work.songIds)}
        onDeleted={() => { setCardMenu(null); onCoverSaved(); }} />}
      {coverError && <p className="library-message errors" role="alert">{coverError}</p>}
      {groups && <nav className="category-path" aria-label="影片庫路徑">
        <button type="button" onClick={() => navigate(null)}>所有作者</button>
        {entries
          ? <><span aria-hidden="true">›</span><button type="button" onClick={() => navigate(selectedAuthor)}>{selectedAuthor}</button>
            <span aria-hidden="true">›</span><strong aria-current="page">{selectedSeries}</strong></>
          : <><span aria-hidden="true">›</span><strong aria-current="page">{selectedAuthor}</strong></>}
      </nav>}
      {entries ? <ul className="song-list" aria-label="影片列表">
        {queue.map((video) => {
          const work = entries.find((entry) => entry.video.id === video.id)?.work;
          return <SongRow key={video.id} song={video} active={player.song?.id === video.id}
            fallbackCoverUrl={coverFor(video.id)}
            onPlay={() => onPlay(video, queue, work?.id)}
            onActions={() => onActions(video, work)} />;
        })}
      </ul> : <ul className="category-grid" aria-label={groups ? '系列' : '作者'}>
        {groups
          ? sortedEntries(groups).map(([series, items]) => card(series, items, () => navigate(selectedAuthor, series),
            { level: 'video-series', author: selectedAuthor, series }))
          : sortedEntries(authors).map(([author, series]) => card(author, [...series.values()].flat(), () => navigate(author),
            { level: 'video-author', author }))}
      </ul>}
    </section>
  );
}
