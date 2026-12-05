import { useCallback, useEffect, useRef, useState } from 'react';
import { adjacentSong } from '@personal-media-player/player';
import { useMediaSession } from './useMediaSession.js';

export function usePlayer(librarySongs) {
  const audio = useRef(null);
  const activeSong = useRef(null);
  const request = useRef(0);
  const [song, setSong] = useState(null);
  const [workId, setWorkId] = useState(null);
  const [queue, setQueue] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');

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
        setError('無法開始播放。請再試一次，或確認音檔是否可讀取。');
      }
    });
  }, []);

  const select = useCallback((next, nextQueue = queue, nextWorkId = workId) => {
    const media = audio.current;
    if (activeSong.current !== next.id) {
      activeSong.current = next.id;
      media.src = next.streamUrl;
      setSong(next);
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

  useMediaSession({ audio, song, previous, next, select, play, pause, seek, playing, duration, position });

  function updateTimeline(event) {
    const media = event.currentTarget;
    setPosition(media.currentTime);
    setDuration(Number.isFinite(media.duration) ? media.duration : 0);
  }

  return {
    song, workId, playing, position, duration, error, audio, select, previous, next, seek,
    seekBy(seconds) {
      seek(audio.current.currentTime + seconds);
    },
    toggle() {
      if (audio.current.paused) play();
      else pause();
    },
    events: {
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onLoadedMetadata: updateTimeline,
      onDurationChange: updateTimeline,
      onTimeUpdate: updateTimeline,
      onEnded: () => {
        setPlaying(false);
        if (next) select(next);
      },
      onError: () => {
        setPlaying(false);
        setError('無法讀取音訊。請確認後端仍在執行。');
      },
    },
  };
}
