import { useEffect, useRef } from 'react';
import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';

export function SongRow({ song, fallbackCoverUrl, active, onPlay, onActions }) {
  const label = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'text/plain': 'TXT', 'application/pdf': 'PDF' }[song.fileType];
  const press = useRef(null);
  const held = useRef(false);

  function cancelPress() {
    clearTimeout(press.current?.timer);
    press.current = null;
  }

  useEffect(() => cancelPress, []);

  return (
    <li className="song-item">
      <button className="song-row" type="button" aria-current={active ? 'true' : undefined}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          held.current = false;
          cancelPress();
          const timer = setTimeout(() => { held.current = true; onActions(); }, 550);
          press.current = { timer, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress();
        }}
        onPointerLeave={cancelPress} onPointerCancel={cancelPress} onPointerUp={cancelPress}
        onContextMenu={(event) => { event.preventDefault(); cancelPress(); held.current = true; onActions(); }}
        onClick={(event) => { if (!held.current || event.detail === 0) onPlay(); held.current = false; }}>
        <Artwork song={song} fallbackCoverUrl={fallbackCoverUrl} />
        <span className="song-text">
          <strong>{song.title}</strong>
          <span>{label || [song.artist || '未知聲優', song.album].filter(Boolean).join(' · ')}</span>
        </span>
        {!label && <span className="song-duration">{formatTime(song.duration)}</span>}
      </button>
      <button type="button" className="secondary song-more" aria-label={`${song.title}的歌曲選項`} aria-haspopup="dialog" onClick={onActions}>⋯</button>
    </li>
  );
}
