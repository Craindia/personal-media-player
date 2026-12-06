import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';
import { horizontalSwipeDirection, useHorizontalSwipe } from './useHorizontalSwipe.js';
import { useSwipeTransition } from './useSwipeTransition.js';

function swipeTrack(player, direction, animate) {
  const target = direction === 1 ? player.next : player.previous;
  if (!target) return;
  animate(direction);
  player.select(target);
}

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

function FullPlayer({ player, expanded, onClose }) {
  const dialog = useRef(null);
  const videoSurface = useRef(null);
  const playerContent = useRef(null);
  const gesture = useRef(null);
  const fullscreenSwipe = useRef(null);
  const suppressVideoClick = useRef(false);
  const controlsTimer = useRef();
  const [pull, setPull] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [viewportFullscreen, setViewportFullscreen] = useState(false);
  const videoFullscreen = fullscreen || viewportFullscreen;
  const [showVideoControls, setShowVideoControls] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const { song, error } = player;
  const { videoElement, videoRatio } = player;
  const animateTrackSwipe = useSwipeTransition(song?.id, videoFullscreen ? videoElement : playerContent);
  const trackSwipe = useHorizontalSwipe((direction) => {
    if (!videoFullscreen) swipeTrack(player, direction, animateTrackSwipe);
  }, 'button:not(.video-controls-toggle), input');

  useEffect(() => {
    const element = dialog.current;
    if (expanded) element.showModal();
    else element.close();
  }, [expanded]);

  useEffect(() => {
    const surface = videoSurface.current;
    const sync = () => {
      setFullscreen(document.fullscreenElement === surface);
      setShowVideoControls(false);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const revealVideoControls = useCallback(() => {
    clearTimeout(controlsTimer.current);
    setShowVideoControls(true);
    controlsTimer.current = setTimeout(() => setShowVideoControls(false), 2000);
  }, []);

  useEffect(() => {
    if (!videoFullscreen) return;
    revealVideoControls();
    return () => clearTimeout(controlsTimer.current);
  }, [videoFullscreen, revealVideoControls]);

  useEffect(() => {
    setFullscreenError('');
    setShowVideoControls(false);
    if (song?.mediaType === 'video' && expanded) return;
    setViewportFullscreen(false);
    if (document.fullscreenElement === videoSurface.current) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [song?.id, song?.mediaType, expanded]);

  async function toggleVideoFullscreen() {
    const surface = videoSurface.current;
    setFullscreenError('');
    setShowVideoControls(false);
    try {
      if (viewportFullscreen) {
        setViewportFullscreen(false);
      } else if (document.fullscreenElement === surface) {
        await document.exitFullscreen();
      } else if (document.fullscreenEnabled && surface.requestFullscreen) {
        await surface.requestFullscreen();
        await screen.orientation?.lock?.('landscape').catch(() => {});
      } else {
        setViewportFullscreen(true);
      }
    } catch {
      setFullscreenError('無法切換影片全螢幕。');
    }
  }

  function startFullscreenSwipe(event) {
    suppressVideoClick.current = false;
    if (!videoFullscreen || !event.isPrimary || event.pointerType === 'mouse') return;
    const bounds = event.currentTarget.parentElement.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const centered = x >= .2 && x <= .8 && y >= .2 && y <= .8;
    fullscreenSwipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, centered };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishFullscreenSwipe(event) {
    const start = fullscreenSwipe.current;
    fullscreenSwipe.current = null;
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const rotated = matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
    const down = rotated ? -dx : dy;
    const across = rotated ? dy : dx;
    const direction = horizontalSwipeDirection(across, down);
    if (direction) {
      suppressVideoClick.current = true;
      swipeTrack(player, direction, animateTrackSwipe);
      return;
    }
    if (!start.centered || down < 56 || down <= Math.abs(across)) return;
    suppressVideoClick.current = true;
    void toggleVideoFullscreen();
  }

  function resetGesture() {
    gesture.current = null;
    setPull(0);
  }

  return <dialog ref={dialog} className="full-player" aria-labelledby="full-player-title" onCancel={(event) => {
    event.preventDefault();
    if (viewportFullscreen) {
      setViewportFullscreen(false);
      setShowVideoControls(false);
    }
    else onClose();
  }}>
    <div className="full-player-shell" {...(!videoFullscreen ? trackSwipe : {})}
      style={{ transform: pull ? `translateY(${pull}px)` : undefined }}>
      <button type="button" className="full-player-close" aria-label="收合播放器" onClick={onClose}>
        <span aria-hidden="true" />
      </button>
      <div className="full-player-content" ref={playerContent}>
        <div ref={videoSurface} className={`full-player-cover${videoRatio ? ' full-player-video' : ''}${viewportFullscreen ? ' video-viewport-fullscreen' : ''}`} onPointerDown={(event) => {
          if (videoFullscreen || event.target.closest('button') || !event.isPrimary || event.pointerType !== 'touch') return;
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
          <div className="video-stage" hidden={!videoRatio} style={{ '--video-ratio': videoRatio || 1 }}>
            <div className="video-picture">
              <video ref={videoElement} preload="metadata" playsInline aria-label="MP4 影片" {...player.events} />
              <button type="button" className="video-controls-toggle" aria-label="顯示或隱藏影片控制列"
                aria-expanded={showVideoControls} aria-controls="landscape-video-controls"
                onPointerDown={startFullscreenSwipe} onPointerUp={finishFullscreenSwipe}
                onPointerCancel={() => { fullscreenSwipe.current = null; }}
                onClick={() => {
                  if (suppressVideoClick.current) {
                    suppressVideoClick.current = false;
                    return;
                  }
                  if (videoFullscreen) revealVideoControls();
                  else setShowVideoControls((shown) => !shown);
                }} />
              <div className="video-control-row" data-faded={videoFullscreen && !showVideoControls}
                inert={videoFullscreen && !showVideoControls}
                onPointerDown={videoFullscreen ? () => clearTimeout(controlsTimer.current) : undefined}
                onPointerUp={videoFullscreen ? revealVideoControls : undefined}
                onPointerCancel={videoFullscreen ? revealVideoControls : undefined}>
                <div id="landscape-video-controls" className="video-mini-controls" hidden={!videoFullscreen && !showVideoControls}
                  role="group" aria-label="簡易影片控制列">
                  <PlayToggle player={player} compact />
                  <PlaybackTimeline player={player} />
                </div>
                <button type="button" className="video-fullscreen-button"
                  aria-label={videoFullscreen ? '退出全螢幕' : '影片全螢幕'} onClick={toggleVideoFullscreen}>
                  <img src="/icons/icons8-full-50.png" width="24" height="24" alt="" />
                </button>
              </div>
            </div>
          </div>
          {!videoRatio && (player.coverUrl
            ? <img src={player.coverUrl} alt="歌曲封面" draggable={false} />
            : <span aria-hidden="true">♫</span>)}
        </div>
        <div className="full-player-details">
          <h2 id="full-player-title">{song?.title ?? '尚未選擇歌曲'}</h2>
          {song && <p>{[song.artist, song.album].filter(Boolean).join(' · ') || '未知聲優'}</p>}
        </div>
        <PlaybackTimeline player={player} />
        <PlaybackControls player={player} />
        {fullscreenError && <p className="errors" role="alert">{fullscreenError}</p>}
        {error && <p className="errors" role="alert">{error}</p>}
      </div>
    </div>
  </dialog>;
}

export function Player({ player, workName }) {
  const [expanded, setExpanded] = useState(false);
  const { song, error } = player;
  const nowPlaying = useRef(null);
  const animateTrackSwipe = useSwipeTransition(song?.id, nowPlaying);
  const trackSwipe = useHorizontalSwipe((direction) => swipeTrack(player, direction, animateTrackSwipe));
  const videoId = song?.mediaType === 'video' ? song.id : null;
  useEffect(() => {
    if (videoId) setExpanded(true);
  }, [videoId]);
  return (
    <>
      <section className="player" aria-label="播放器" {...trackSwipe} onClick={(event) => {
        if (!event.target.closest('button')) setExpanded(true);
      }}>
        <audio ref={player.audioElement} preload="metadata" {...player.events} />
        <button ref={nowPlaying} type="button" className="now-playing" aria-label="展開完整播放器" aria-haspopup="dialog" onClick={() => setExpanded(true)}>
          {song ? <Artwork song={song} fallbackCoverUrl={player.coverUrl} /> : <span className="artwork" aria-hidden="true"><img src="/theme/rabbit.webp" alt="" /></span>}
          <span className="song-text">
            <MarqueeLine as="strong" key={song?.id ?? 'empty'} text={song?.title ?? '尚未選擇歌曲'} />
            {workName && <MarqueeLine key={workName} text={workName} />}
          </span>
        </button>
        <PlayToggle player={player} compact />
        {error && <p className="player-error" role="alert">{error}</p>}
      </section>
      <FullPlayer player={player} expanded={expanded} onClose={() => setExpanded(false)} />
    </>
  );
}
