import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';

export function Player({ player }) {
  const { song, playing, position, duration, error, previous, next } = player;
  return (
    <section className="player" aria-label="播放器">
      <audio ref={player.audio} preload="metadata" {...player.events} />
      <div className="now-playing">
        <Artwork song={song} />
        <div className="song-text">
          <strong>{song?.title ?? '尚未選擇歌曲'}</strong>
          {song && <span>{song.artist || '未知聲優'}</span>}
        </div>
      </div>
      <div className="play-controls">
        <button type="button" aria-label="上一首" disabled={!previous} onClick={() => player.select(previous)}>⏮</button>
        <button className="play-button" type="button" aria-label={playing ? '暫停' : '播放'} disabled={!song} onClick={player.toggle}>
          {playing ? 'Ⅱ' : '▶'}
        </button>
        <button type="button" aria-label="下一首" disabled={!next} onClick={() => player.select(next)}>⏭</button>
      </div>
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
      {error && <p className="player-error" role="alert">{error}</p>}
    </section>
  );
}
