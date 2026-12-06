import { useCallback, useEffect, useRef, useState } from 'react';
import { adjacentSong } from '@personal-media-player/player';
import { useMediaSession } from './useMediaSession.js';
import { defaultCover } from './coverPrivacy.js';

export function usePlayer(librarySongs, getWorkCover, privateCovers) {
  const audio = useRef(null);
  const audioElement = useRef(null);
  const videoElement = useRef(null);
  const activeSong = useRef(null);
  const request = useRef(0);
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
        item.album === current.album && item.coverUrl === current.coverUrl && item.artworkUrl === current.artworkUrl ? item : current);
      return;
    }
    activeSong.current = null;
    request.current += 1;
    const media = audio.current;
    media.pause();
    media.removeAttribute('src');
    media.load();
    setVideoRatio(0);
    setSong(null);
    setWorkId(null);
    setPlaying(false);
    setPosition(0);
    setDuration(0);
    setError('');
  }, [librarySongs]);

  const play = useCallback(() => {
    const media = audio.current;
    const attempt = ++request.current;
    setError('');
    void media.play().catch((reason) => {
      if (attempt === request.current && reason.name !== 'AbortError') {
        setError('無法開始播放。請確認瀏覽器支援這個檔案的編碼。');
      }
    });
  }, []);

  const select = useCallback((next, nextQueue = queue, nextWorkId = workId) => {
    const media = next.mediaType === 'video' ? videoElement.current : audioElement.current;
    if (activeSong.current !== next.id) {
      const previousMedia = audio.current;
      audio.current = media;
      if (previousMedia && previousMedia !== media) {
        previousMedia.pause();
        previousMedia.removeAttribute('src');
        previousMedia.load();
      }
      activeSong.current = next.id;
      media.src = next.streamUrl;
      setSong(next);
      setPlaying(false);
      setVideoRatio(0);
      setPosition(0);
      setDuration(0);
    } else if (media.ended) {
      media.currentTime = 0;
    }
    setQueue(nextQueue);
    setWorkId(nextWorkId);
    play();
  }, [queue, workId, play]);

  const previous = adjacentSong(queue, song?.id, -1);
  const next = adjacentSong(queue, song?.id, 1);

  const pause = useCallback(() => {
    request.current += 1;
    audio.current.pause();
  }, []);

  const seek = useCallback((seconds) => {
    const media = audio.current;
    if (!Number.isFinite(seconds) || !Number.isFinite(media.duration) || media.duration <= 0) return;
    const target = Math.min(Math.max(seconds, 0), media.duration);
    media.currentTime = target;
    setPosition(target);
  }, []);

  const workCover = song && !song.coverUrl ? getWorkCover(song.id, workId) : null;
  const coverUrl = privateCovers && song ? defaultCover : song?.coverUrl || workCover?.coverUrl;
  const artworkUrl = song?.artworkUrl || workCover?.artworkUrl;
  useMediaSession({ audio, song, artworkUrl, privateCovers, previous, next, select, play, pause, seek, playing, duration, position });

  function updateTimeline(event) {
    const media = event.currentTarget;
    setPosition(media.currentTime);
    setDuration(Number.isFinite(media.duration) ? media.duration : 0);
  }

  const activeEvent = (handler) => (event) => {
    if (activeSong.current && event.currentTarget === audio.current) handler(event);
  };

  return {
    song, workId, coverUrl, playing, position, duration, error, audioElement, videoElement, videoRatio, select, previous, next, seek,
    seekBy(seconds) {
      seek(audio.current.currentTime + seconds);
    },
    toggle() {
      if (audio.current.paused) play();
      else pause();
    },
    events: {
      onPlay: activeEvent(() => setPlaying(true)),
      onPause: activeEvent((event) => { if (event.currentTarget.paused) setPlaying(false); }),
      onLoadedMetadata: activeEvent((event) => {
        const { videoWidth, videoHeight } = event.currentTarget;
        setVideoRatio(videoHeight ? videoWidth / videoHeight : 0);
        updateTimeline(event);
      }),
      onDurationChange: activeEvent(updateTimeline),
      onTimeUpdate: activeEvent(updateTimeline),
      onEnded: activeEvent(() => {
        setPlaying(false);
        if (next) select(next);
      }),
      onError: activeEvent(() => {
        setPlaying(false);
        setError('無法讀取媒體。請確認連線及瀏覽器支援的編碼。');
      }),
    },
  };
}
