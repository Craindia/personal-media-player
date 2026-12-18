import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '@personal-media-player/player';
import { Artwork } from './Artwork.jsx';
import { MarqueeLine } from './MarqueeLine.jsx';
import { VideoInformation } from './VideoInformation.jsx';
import { CaptionButton, CaptionMenu, preferredSubtitle } from './VideoCaptions.jsx';
import { horizontalSwipeDirection, useHorizontalSwipe } from './useHorizontalSwipe.js';
import { useSwipeTransition } from './useSwipeTransition.js';

function swipeTrack(player, direction, animate) {
  const target = direction === 1 ? player.next : player.previous;
  if (!target) return;
  animate(direction);
  player.select(target);
}

function PlayToggle({ player, compact = false, fullscreen = false }) {
  return <button className={compact ? 'mini-play-button' : 'play-button'} type="button"
    aria-label={player.playing ? '暫停' : '播放'} disabled={!player.song} onClick={player.toggle}>
    {fullscreen ? <svg className="fullscreen-play-icon" viewBox="0 0 24 24" aria-hidden="true">
      {player.playing ? <path d="M7 5h4v14H7zm6 0h4v14h-4z" /> : <path d="M8 5l11 7-11 7z" />}
    </svg> : player.playing ? 'Ⅱ' : '▶'}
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

function PlaybackTimeline({ player, combined = false }) {
  const { song, position, duration } = player;
  return (
      <div className="timeline">
        <span>{formatTime(position)}{combined && ` / ${formatTime(duration || song?.duration)}`}</span>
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
        {!combined && <span>{formatTime(duration || song?.duration)}</span>}
      </div>
  );
}

function ChapterList({ chapters, player, onSelected }) {
  const current = chapters.findLastIndex(({ start }) => start <= player.position);
  return <ol aria-label="影片章節">
      {chapters.map(({ start, title }, index) => (
        <li key={`${start}-${index}`}>
          <button type="button" disabled={!player.duration} aria-current={current === index ? 'true' : undefined}
            onClick={() => { player.seek(start); onSelected?.(); }}>
            <span>{formatTime(start)}</span>
            <span>{title}</span>
          </button>
        </li>
      ))}
    </ol>;
}

function VideoChapters({ chapters, player }) {
  return <details className="video-chapters">
    <summary>章節（{chapters.length}）</summary>
    <ChapterList chapters={chapters} player={player} />
  </details>;
}

const fullscreenTools = [
  ['自動播放開關', 'autoplay'], ['投放裝置', 'cast'], ['字幕設定', 'captions'], ['播放器設定', 'settings'],
];

function FullscreenToolIcon({ name }) {
  if (name === 'autoplay') return <span className="fullscreen-autoplay-thumb" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z" /></svg>
  </span>;
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'cast' && <path d="M3 7V4h18v14h-5M3 16a5 5 0 0 1 5 5M3 11a10 10 0 0 1 10 10M3 21h.01" />}
    {name === 'captions' && <path d="M3 5h18v14H3zM10 9H7v6h3m7-6h-3v6h3" />}
    {name === 'settings' && <>
      <path d="M10 3h4l.5 3 2 .9 2.5-1.3 2 3.5-2.1 2v2l2.1 2-2 3.5-2.5-1.3-2 .9-.5 3h-4l-.5-3-2-.9L5 18.6l-2-3.5 2.1-2v-2L3 9.1l2-3.5 2.5 1.3 2-.9z" />
      <circle cx="12" cy="12" r="2.5" />
    </>}
  </svg>;
}

function FullscreenControls({ player, shown, chaptersOpen, chapterToggle, onChapterToggle, onExit, onInteract, captions }) {
  const { song, previous, next } = player;
  return <div id="fullscreen-video-controls" className="fullscreen-controls" data-faded={!shown}
    inert={!shown || chaptersOpen || captions.open}
    onPointerDown={(event) => { if (event.target.closest('button, input')) onInteract(false); }}
    onPointerUp={(event) => { if (event.target.closest('button, input')) onInteract(true); }}
    onPointerCancel={() => onInteract(true)}>
    <header className="fullscreen-controls-top">
      <div className="fullscreen-video-label">
        <MarqueeLine as="strong" text={song.title} />
      </div>
      <div className="fullscreen-tools">
        {fullscreenTools.map(([name, icon]) => icon === 'captions'
          ? <CaptionButton key={icon} active={Boolean(captions.selected)} expanded={captions.open}
            available={Boolean(song.subtitles?.length)} onToggle={captions.toggle} onMenu={captions.showMenu}>
            <FullscreenToolIcon name={icon} />
          </CaptionButton>
          : <button key={icon} type="button" disabled aria-label={name}><FullscreenToolIcon name={icon} /></button>)}
      </div>
    </header>
    <div className="fullscreen-transport">
      <button type="button" aria-label="上一部影片" disabled={!previous} onClick={() => player.select(previous)}>
        <span className="skip-icon skip-icon-previous" aria-hidden="true" />
      </button>
      <PlayToggle player={player} fullscreen />
      <button type="button" aria-label="下一部影片" disabled={!next} onClick={() => player.select(next)}>
        <span className="skip-icon" aria-hidden="true" />
      </button>
    </div>
    <footer className="fullscreen-controls-bottom">
      <PlaybackTimeline player={player} combined />
      <div className="fullscreen-footer-actions">
        {song.chapters?.length > 0 && <button ref={chapterToggle} type="button" className="video-chapter-toggle"
          aria-expanded={chaptersOpen} aria-controls="fullscreen-video-chapters" onClick={onChapterToggle}>章節（{song.chapters.length}）</button>}
        <button className="fullscreen-more" type="button" disabled>更多影片</button>
        <button type="button" className="video-fullscreen-button" aria-label="退出全螢幕" onClick={onExit}>
          <img src="/icons/icons8-full-50.png" width="24" height="24" alt="" />
        </button>
      </div>
    </footer>
  </div>;
}

function FullPlayer({ player, expanded, onClose }) {
  const dialog = useRef(null);
  const videoSurface = useRef(null);
  const playerContent = useRef(null);
  const gesture = useRef(null);
  const fullscreenSwipe = useRef(null);
  const suppressVideoClick = useRef(false);
  const controlsTimer = useRef();
  const chapterToggle = useRef(null);
  const chapterClose = useRef(null);
  const [pull, setPull] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [viewportFullscreen, setViewportFullscreen] = useState(false);
  const videoFullscreen = fullscreen || viewportFullscreen;
  const [showVideoControls, setShowVideoControls] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [captionMenuOpen, setCaptionMenuOpen] = useState(false);
  const [selectedCaption, setSelectedCaption] = useState(null);
  const [fullscreenError, setFullscreenError] = useState('');
  const { song, error } = player;
  const { videoElement, videoRatio } = player;
  const selectedTrack = song?.subtitles?.find(({ url }) => url === selectedCaption);
  const applyCaption = useCallback(() => {
    for (const element of videoElement.current?.querySelectorAll('track') ?? []) {
      element.track.mode = element.getAttribute('src') === selectedTrack?.url ? 'showing' : 'disabled';
    }
  }, [videoElement, selectedTrack?.url]);

  useEffect(() => { applyCaption(); }, [applyCaption, song?.subtitles]);
  useEffect(() => { setSelectedCaption(null); }, [song?.id]);
  const animateTrackSwipe = useSwipeTransition(song?.id, videoFullscreen ? videoElement : playerContent);
  const trackSwipe = useHorizontalSwipe((direction) => {
    if (!videoFullscreen) swipeTrack(player, direction, animateTrackSwipe);
  }, 'button:not(.video-controls-toggle), input, .video-chapters, .video-information');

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
      setChaptersOpen(false);
      setCaptionMenuOpen(false);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  function openChapters() {
    clearTimeout(controlsTimer.current);
    setShowVideoControls(true);
    setChaptersOpen(true);
    setCaptionMenuOpen(false);
  }

  function closeChapters() {
    setChaptersOpen(false);
    requestAnimationFrame(() => chapterToggle.current?.focus({ preventScroll: true }));
    revealVideoControls();
  }

  useEffect(() => {
    if (chaptersOpen) chapterClose.current?.focus();
  }, [chaptersOpen]);

  const revealVideoControls = useCallback(() => {
    clearTimeout(controlsTimer.current);
    setShowVideoControls(true);
    controlsTimer.current = setTimeout(() => setShowVideoControls(false), 4000);
  }, []);

  function showCaptionMenu() {
    clearTimeout(controlsTimer.current);
    suppressVideoClick.current = true;
    setCaptionMenuOpen(true);
    setShowVideoControls(true);
  }

  function closeCaptionMenu() {
    setCaptionMenuOpen(false);
    revealVideoControls();
  }

  function toggleCaption() {
    if (selectedTrack) {
      setSelectedCaption(null);
      return;
    }
    const preferred = preferredSubtitle(song?.subtitles ?? []);
    if (preferred) setSelectedCaption(preferred.url);
    else showCaptionMenu();
  }

  useEffect(() => {
    if (!videoFullscreen) return;
    revealVideoControls();
    return () => clearTimeout(controlsTimer.current);
  }, [videoFullscreen, revealVideoControls]);

  useEffect(() => {
    setFullscreenError('');
    setChaptersOpen(false);
    setCaptionMenuOpen(false);
    if (song?.mediaType === 'video' && expanded) return;
    setShowVideoControls(false);
    setViewportFullscreen(false);
    if (document.fullscreenElement === videoSurface.current) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [song?.id, song?.mediaType, expanded]);

  async function toggleVideoFullscreen() {
    const surface = videoSurface.current;
    setFullscreenError('');
    setShowVideoControls(false);
    setChaptersOpen(false);
    setCaptionMenuOpen(false);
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
    const rotated = matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
    const rightEdge = (rotated ? y : x) >= .92;
    fullscreenSwipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, centered, rightEdge, rotated };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishFullscreenSwipe(event) {
    const start = fullscreenSwipe.current;
    fullscreenSwipe.current = null;
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const down = start.rotated ? -dx : dy;
    const across = start.rotated ? dy : dx;
    const direction = horizontalSwipeDirection(across, down);
    if (direction) {
      suppressVideoClick.current = true;
      if (direction === 1 && start.rightEdge && song?.chapters?.length) {
        openChapters();
        return;
      }
      swipeTrack(player, direction, animateTrackSwipe);
      return;
    }
    if (!start.centered || down < 56 || down <= Math.abs(across)) return;
    suppressVideoClick.current = true;
    void toggleVideoFullscreen();
  }

  function toggleFullscreenControls() {
    if (suppressVideoClick.current) {
      suppressVideoClick.current = false;
      return;
    }
    if (chaptersOpen) setChaptersOpen(false);
    if (captionMenuOpen) setCaptionMenuOpen(false);
    if (showVideoControls) {
      clearTimeout(controlsTimer.current);
      setShowVideoControls(false);
    } else revealVideoControls();
  }

  function resetGesture() {
    gesture.current = null;
    setPull(0);
  }

  return <dialog ref={dialog} className="full-player" aria-labelledby="full-player-title" onCancel={(event) => {
    event.preventDefault();
    if (captionMenuOpen) closeCaptionMenu();
    else if (chaptersOpen) closeChapters();
    else if (viewportFullscreen) {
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
              <video ref={videoElement} preload="metadata" playsInline aria-label="影片畫面" {...player.events}
                onLoadedMetadata={(event) => { player.events.onLoadedMetadata(event); applyCaption(); }}>
                {(song?.subtitles ?? []).map(({ url, language }) => (
                  <track key={url} kind="captions" src={url} srcLang={language} />
                ))}
              </video>
              {!videoFullscreen && <>
                <button type="button" className="video-controls-toggle" aria-label="顯示或隱藏影片控制列"
                  aria-expanded={showVideoControls} aria-controls="landscape-video-controls"
                  onClick={() => setShowVideoControls((shown) => !shown)} />
                <div className="video-control-row">
                  <div id="landscape-video-controls" className="video-mini-controls" hidden={!showVideoControls}
                    role="group" aria-label="簡易影片控制列">
                    <PlayToggle player={player} compact />
                    <PlaybackTimeline player={player} />
                  </div>
                  <button type="button" className="video-fullscreen-button" aria-label="影片全螢幕" onClick={toggleVideoFullscreen}>
                    <img src="/icons/icons8-full-50.png" width="24" height="24" alt="" />
                  </button>
                </div>
              </>}
            </div>
            {videoFullscreen && song && <>
              <button type="button" className="fullscreen-video-hit-area" aria-label="顯示或隱藏全螢幕控制列"
                aria-expanded={showVideoControls} aria-controls="fullscreen-video-controls"
                onPointerDown={startFullscreenSwipe} onPointerUp={finishFullscreenSwipe}
                onPointerCancel={() => { fullscreenSwipe.current = null; }} onClick={toggleFullscreenControls} />
              <FullscreenControls player={player} shown={showVideoControls}
                chaptersOpen={chaptersOpen} chapterToggle={chapterToggle} onChapterToggle={openChapters}
                captions={{ selected: selectedTrack, open: captionMenuOpen, toggle: toggleCaption, showMenu: showCaptionMenu }}
                onExit={toggleVideoFullscreen} onInteract={(finished) => {
                  if (finished && !captionMenuOpen) revealVideoControls();
                  else clearTimeout(controlsTimer.current);
                }} />
              {captionMenuOpen && <CaptionMenu tracks={song.subtitles ?? []} selected={selectedTrack?.url ?? null}
                onClose={closeCaptionMenu} onSelect={(url) => { setSelectedCaption(url); closeCaptionMenu(); }} />}
              {song.chapters?.length > 0 && chaptersOpen &&
                <section id="fullscreen-video-chapters" className="video-chapters fullscreen-video-chapters" aria-label="影片章節選單">
                  <div>
                    <h3>章節（{song.chapters.length}）</h3>
                    <button ref={chapterClose} className="fullscreen-chapter-close" type="button"
                      aria-label="關閉章節列表" onClick={closeChapters} />
                  </div>
                  <ChapterList chapters={song.chapters} player={player} onSelected={closeChapters} />
                </section>}
            </>}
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
        {song?.mediaType === 'video' && song.chapters?.length > 0 &&
          <VideoChapters key={song.id} chapters={song.chapters} player={player} />}
        {song?.mediaType === 'video' && (song.description || song.sourceUrl) &&
          <VideoInformation key={`info-${song.id}`} description={song.description} sourceUrl={song.sourceUrl}
            onSeek={player.seek} canSeek={Boolean(player.duration)} />}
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
