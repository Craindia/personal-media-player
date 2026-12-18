import { useCallback, useEffect, useRef, useState } from 'react';
import { adjacentSong } from '@personal-media-player/player';
import { useMediaSession } from './useMediaSession.js';
import { defaultCover } from './coverPrivacy.js';

export function usePlayer(librarySongs, getWorkCover, privateCovers, backgroundPlayback) {
  const audio = useRef(null);
  const audioElement = useRef(null);
  const videoElement = useRef(null);
  const activeSong = useRef(null);
  const splitVideo = useRef(false);
  const playRequested = useRef(false);
  const request = useRef(0);
  const audioHandoff = useRef(0);
  const audioUnavailable = useRef(false);
  const [song, setSong] = useState(null);
  const [workId, setWorkId] = useState(null);
  const [queue, setQueue] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [videoRatio, setVideoRatio] = useState(0);

  useEffect(() => {
    if (!librarySongs) return;
    const byId = new Map(librarySongs.map((item) => [item.id, item]));
    setQueue((items) => items.length ? items.map((item) => byId.get(item.id)).filter(Boolean) : items);
    if (!activeSong.current) return;
    const current = byId.get(activeSong.current);
    if (current) {
      setSong((item) => item && item.title === current.title && item.artist === current.artist &&
        item.album === current.album && item.coverUrl === current.coverUrl && item.artworkUrl === current.artworkUrl &&
        item.description === current.description && item.sourceUrl === current.sourceUrl &&
        JSON.stringify(item.chapters) === JSON.stringify(current.chapters) &&
        JSON.stringify(item.subtitles) === JSON.stringify(current.subtitles) ? item : current);
      return;
    }
    activeSong.current = null;
    playRequested.current = false;
    request.current += 1;
    audioHandoff.current++;
    const media = audio.current;
    media.pause();
    media.removeAttribute('src');
    media.load();
    if (splitVideo.current) {
      videoElement.current.pause();
      videoElement.current.removeAttribute('src');
      videoElement.current.load();
      splitVideo.current = false;
    } else if (media === videoElement.current) {
      audioElement.current.pause();
      audioElement.current.removeAttribute('src');
      audioElement.current.load();
    }
    setVideoRatio(0);
    setSong(null);
    setWorkId(null);
    setPlaying(false);
    setPosition(0);
    setDuration(0);
    setError('');
  }, [librarySongs]);

  const playMedia = useCallback(() => {
    const media = audio.current;
    if (!media || (document.hidden && !backgroundPlayback)) return;
    playRequested.current = true;
    const attempt = ++request.current;
    setError('');
    void media.play().catch((reason) => {
      if (attempt === request.current && reason.name !== 'AbortError') {
        setError('無法開始播放。請確認瀏覽器支援這個檔案的編碼。');
      }
    });
  }, [backgroundPlayback]);

  const loadMedia = useCallback((item) => {
    const video = videoElement.current;
    const sound = audioElement.current;
    audioHandoff.current++;
    audioUnavailable.current = false;
    splitVideo.current = false;
    audio.current = item.mediaType === 'video' ? video : sound;
    for (const element of [sound, video]) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    video.muted = false;
    if (item.mediaType === 'video') video.src = item.streamUrl;
    else sound.src = item.streamUrl;
  }, []);

  const syncPicture = useCallback(() => {
    if (!splitVideo.current) return;
    const sound = audio.current;
    const video = videoElement.current;
    const shouldPlay = !document.hidden && !sound.paused && !sound.ended && !sound.seeking && sound.readyState >= 3;
    if (!shouldPlay && !video.paused) video.pause();
    if (document.hidden || !video.readyState || !sound.readyState) return;
    if (Math.abs(video.currentTime - sound.currentTime) > 0.3) video.currentTime = sound.currentTime;
    if (shouldPlay && video.paused) void video.play().catch(() => {});
  }, []);

  const startBackgroundAudio = useCallback((item) => {
    if (!item?.backgroundAudioUrl || splitVideo.current || audioUnavailable.current) return;
    const video = videoElement.current;
    const sound = audioElement.current;
    const attempt = ++audioHandoff.current;
    sound.src = item.backgroundAudioUrl;
    sound.currentTime = video.currentTime;
    void sound.play().then(() => {
      if (attempt !== audioHandoff.current || activeSong.current !== item.id) return;
      const position = video.currentTime;
      if (Math.abs(sound.currentTime - position) > 0.3 && !document.hidden) sound.currentTime = position;
      video.muted = true;
      splitVideo.current = true;
      audio.current = sound;
      request.current++;
      setPlaying(!sound.paused);
      setPosition(sound.currentTime);
      setDuration(Number.isFinite(sound.duration) ? sound.duration : 0);
      setError('');
      syncPicture();
    }).catch(() => {
      if (attempt !== audioHandoff.current || activeSong.current !== item.id) return;
      audioUnavailable.current = true;
      sound.pause();
      sound.removeAttribute('src');
      sound.load();
      if (!document.hidden && playRequested.current && video.paused) playMedia();
    });
  }, [playMedia, syncPicture]);

  const play = useCallback(() => {
    if (splitVideo.current && !document.hidden) void videoElement.current.play().catch(() => {});
    playMedia();
    if (backgroundPlayback && !document.hidden && song?.id === activeSong.current) startBackgroundAudio(song);
  }, [backgroundPlayback, playMedia, song, startBackgroundAudio]);

  const changeBackgroundPlayback = useCallback((enabled) => {
    audioUnavailable.current = false;
    if (enabled) {
      if (audio.current && !audio.current.paused) startBackgroundAudio(song);
      return;
    }
    audioHandoff.current++;
    if (!song?.backgroundAudioUrl) return;
    const sound = audioElement.current;
    const video = videoElement.current;
    const wasSplit = splitVideo.current;
    const wasPlaying = wasSplit && !sound.paused;
    if (wasSplit) {
      video.currentTime = sound.currentTime;
      video.muted = false;
      audio.current = video;
      splitVideo.current = false;
    }
    sound.pause();
    sound.removeAttribute('src');
    sound.load();
    if (wasPlaying) playMedia();
  }, [playMedia, song, startBackgroundAudio]);

  const select = useCallback((next, nextQueue = queue, nextWorkId = workId) => {
    if (activeSong.current !== next.id) {
      activeSong.current = next.id;
      loadMedia(next);
      setSong(next);
      setPlaying(false);
      setVideoRatio(0);
      setPosition(0);
      setDuration(0);
    } else if (audio.current.ended) {
      audio.current.currentTime = 0;
    }
    setQueue(nextQueue);
    setWorkId(nextWorkId);
    playMedia();
    if (backgroundPlayback) startBackgroundAudio(next);
  }, [queue, workId, playMedia, loadMedia, backgroundPlayback, startBackgroundAudio]);

  const previous = adjacentSong(queue, song?.id, -1);
  const next = adjacentSong(queue, song?.id, 1);

  const pause = useCallback(() => {
    playRequested.current = false;
    request.current += 1;
    audioHandoff.current++;
    if (audio.current === videoElement.current) audioElement.current?.pause();
    audio.current?.pause();
  }, []);

  useEffect(() => {
    const session = navigator.audioSession;
    if (session && 'type' in session) {
      try {
        session.type = backgroundPlayback ? 'playback' : 'auto';
      } catch {
        // Browsers can restrict audio session changes.
      }
    }
    function syncVisibility() {
      if (!backgroundPlayback && document.hidden && audio.current && !audio.current.paused) pause();
      syncPicture();
    }
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, [backgroundPlayback, pause, syncPicture]);

  const seek = useCallback((seconds) => {
    const media = audio.current;
    if (!Number.isFinite(seconds) || !Number.isFinite(media.duration) || media.duration <= 0) return;
    const target = Math.min(Math.max(seconds, 0), media.duration);
    media.currentTime = target;
    setPosition(target);
    syncPicture();
  }, [syncPicture]);

  const workCover = song && !song.coverUrl ? getWorkCover(song.id, workId) : null;
  const coverUrl = privateCovers && song ? defaultCover : song?.coverUrl || workCover?.coverUrl;
  const artworkUrl = song?.artworkUrl || workCover?.artworkUrl;
  useMediaSession({ audio, song, artworkUrl, privateCovers, previous, next, select, play, pause, seek, playing, duration, position });

  function updateTimeline(event) {
    const media = event.currentTarget;
    setPosition(media.currentTime);
    setDuration(Number.isFinite(media.duration) ? media.duration : 0);
    syncPicture();
  }

  const activeEvent = (handler) => (event) => {
    if (activeSong.current && event.currentTarget === audio.current) handler(event);
  };

  return {
    song, workId, coverUrl, playing, position, duration, error, audioElement, videoElement, videoRatio, select, previous, next, seek, changeBackgroundPlayback,
    seekBy(seconds) {
      seek(audio.current.currentTime + seconds);
    },
    toggle() {
      if (audio.current?.paused) play();
      else pause();
    },
    events: {
      onPlay: activeEvent(() => { setPlaying(true); syncPicture(); }),
      onPause: activeEvent((event) => {
        if (event.currentTarget.paused) { setPlaying(false); syncPicture(); }
      }),
      onLoadedMetadata: (event) => {
        if (!activeSong.current) return;
        if (event.currentTarget === videoElement.current) {
          const { videoWidth, videoHeight } = event.currentTarget;
          setVideoRatio(videoHeight ? videoWidth / videoHeight : 0);
        }
        if (event.currentTarget === audio.current) updateTimeline(event);
        else syncPicture();
      },
      onSeeked: activeEvent(updateTimeline),
      onPlaying: activeEvent(syncPicture),
      onWaiting: activeEvent(syncPicture),
      onDurationChange: activeEvent(updateTimeline),
      onTimeUpdate: activeEvent(updateTimeline),
      onEnded: activeEvent(() => {
        setPlaying(false);
        if (next && (!document.hidden || backgroundPlayback)) select(next);
      }),
      onError: activeEvent(() => {
        if (splitVideo.current && song?.mediaType === 'video') {
          changeBackgroundPlayback(false);
          audioUnavailable.current = true;
          if (!document.hidden && playRequested.current && audio.current.paused) playMedia();
          return;
        }
        setPlaying(false);
        setError('無法讀取媒體。請確認連線及瀏覽器支援的編碼。');
      }),
    },
  };
}
