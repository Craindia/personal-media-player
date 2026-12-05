import { useEffect, useRef, useState } from 'react';
import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';

function MarqueeLine({ as: Tag = 'span', text }) {
  const line = useRef(null);
  const label = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const measure = () => {
      const textWidth = label.current.getBoundingClientRect().width;
      setWidth(textWidth > line.current.clientWidth + 1 ? Math.ceil(textWidth) : 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(line.current);
    observer.observe(label.current);
    measure();
    return () => observer.disconnect();
  }, [text]);

  return <Tag ref={line} className="player-marquee" title={text}>
    <span className={width ? 'marquee-track is-overflowing' : 'marquee-track'}
      style={width ? { '--marquee-width': `${width}px`, '--marquee-duration': `${Math.max(5, (width + 28) / 30)}s` } : undefined}>
      <span ref={label}>{text}</span>
      {width > 0 && <span aria-hidden="true">{text}</span>}
    </span>
  </Tag>;
}

function PlayToggle({ player, compact = false }) {
  return <button className={compact ? 'mini-play-button' : 'play-button'} type="button"
    aria-label={player.playing ? '暫停' : '播放'} disabled={!player.song} onClick={player.toggle}>
    {player.playing ? 'Ⅱ' : '▶'}
  </button>;
}

function PlaybackControls({ player }) {
  const { duration, previous, next } = player;
  return (
      <div className="play-controls">
        <button className="skip-seconds" type="button" aria-label="倒轉 20 秒" disabled={!duration} onClick={() => player.seekBy(-20)}>−20</button>
        <button type="button" aria-label="上一首" disabled={!previous} onClick={() => player.select(previous)}>
          <span className="skip-icon skip-icon-previous" aria-hidden="true" />
        </button>
        <PlayToggle player={player} />
        <button type="button" aria-label="下一首" disabled={!next} onClick={() => player.select(next)}>
          <span className="skip-icon" aria-hidden="true" />
        </button>
        <button className="skip-seconds" type="button" aria-label="快轉 20 秒" disabled={!duration} onClick={() => player.seekBy(20)}>+20</button>
      </div>
  );
}

function PlaybackTimeline({ player }) {
  const { song, position, duration } = player;
  return (
      <div className="timeline">
        <span>{formatTime(position)}</span>
        <input
          aria-label="播放進度"
          type="range"
          min="0"
          max={duration || 1}
          step="0.01"
          value={Math.min(position, duration)}
          disabled={!duration}
          onChange={(event) => player.seek(event.currentTarget.valueAsNumber)}
        />
        <span>{formatTime(duration || song?.duration)}</span>
      </div>
  );
}

function FullPlayer({ player, onClose }) {
  const dialog = useRef(null);
  const gesture = useRef(null);
  const [pull, setPull] = useState(0);
  const { song, error } = player;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function resetGesture() {
    gesture.current = null;
    setPull(0);
  }

  return <dialog ref={dialog} className="full-player" aria-labelledby="full-player-title" onCancel={(event) => {
    event.preventDefault();
    onClose();
  }}>
    <div className="full-player-shell" style={{ transform: pull ? `translateY(${pull}px)` : undefined }}>
      <button type="button" className="full-player-close" aria-label="收合播放器" onClick={onClose}>
        <span aria-hidden="true" />
      </button>
      <div className="full-player-content">
        <div className="full-player-cover" onPointerDown={(event) => {
          if (!event.isPrimary || event.pointerType !== 'touch') return;
          gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }} onPointerMove={(event) => {
          const start = gesture.current;
          if (start?.id !== event.pointerId) return;
          const dx = Math.abs(event.clientX - start.x);
          const dy = event.clientY - start.y;
          setPull(dy > dx ? Math.min(dy * 0.6, 160) : 0);
        }} onPointerUp={(event) => {
          const start = gesture.current;
          if (start?.id !== event.pointerId) return;
          const dy = event.clientY - start.y;
          const dx = Math.abs(event.clientX - start.x);
          resetGesture();
          if (dy >= 80 && dy > dx) onClose();
        }} onPointerCancel={resetGesture} onLostPointerCapture={resetGesture}>
          {song?.coverUrl ? <img src={song.coverUrl} alt="歌曲封面" draggable={false} /> : <span aria-hidden="true">♫</span>}
        </div>
        <div className="full-player-details">
          <h2 id="full-player-title">{song?.title ?? '尚未選擇歌曲'}</h2>
          {song && <p>{[song.artist, song.album].filter(Boolean).join(' · ') || '未知聲優'}</p>}
        </div>
        <PlaybackTimeline player={player} />
        <PlaybackControls player={player} />
        {error && <p className="errors" role="alert">{error}</p>}
      </div>
    </div>
  </dialog>;
}

export function Player({ player, workName }) {
  const [expanded, setExpanded] = useState(false);
  const { song, error } = player;
  return (
    <>
      <section className="player" aria-label="播放器" onClick={(event) => {
        if (!event.target.closest('button')) setExpanded(true);
      }}>
        <audio ref={player.audio} preload="metadata" {...player.events} />
        <button type="button" className="now-playing" aria-label="展開完整播放器" aria-haspopup="dialog" onClick={() => setExpanded(true)}>
          <Artwork song={song} />
          <span className="song-text">
            <MarqueeLine as="strong" key={song?.id ?? 'empty'} text={song?.title ?? '尚未選擇歌曲'} />
            {workName && <MarqueeLine key={workName} text={workName} />}
          </span>
        </button>
        <PlayToggle player={player} compact />
        {error && <p className="player-error" role="alert">{error}</p>}
      </section>
      {expanded && <FullPlayer player={player} onClose={() => setExpanded(false)} />}
    </>
  );
}
