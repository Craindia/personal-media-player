import { useEffect } from 'react';

function setAction(session, action, handler) {
  try {
    session.setActionHandler(action, handler);
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error;
    // Browsers expose different subsets of Media Session actions.
  }
}

export function useMediaSession({ audio, song, artworkUrl, privateCovers, previous, next, select, play, pause, seek, playing, position, duration }) {
  const session = navigator.mediaSession;

  useEffect(() => {
    if (!session || !song || typeof MediaMetadata !== 'function') return;
    const fallback = {
      src: new URL(privateCovers ? '/theme/rabbit-512.png' : '/icons/music-512.png', location.origin).href,
      sizes: '512x512', type: 'image/png',
    };
    const cover = !privateCovers && artworkUrl && {
      src: new URL(artworkUrl, location.origin).href, sizes: '512x512', type: 'image/jpeg',
    };
    const metadata = {
      title: song.title,
      artist: song.artist || '',
      album: song.album || '',
    };
    const active = new MediaMetadata({ ...metadata, artwork: [cover || fallback] });
    session.metadata = active;

    const image = cover && new Image();
    if (image) {
      image.onerror = () => {
        if (session.metadata === active) session.metadata = new MediaMetadata({ ...metadata, artwork: [fallback] });
      };
      image.src = cover.src;
    }
    return () => {
      if (image) image.onerror = null;
      session.metadata = null;
    };
  }, [session, song, artworkUrl, privateCovers]);

  useEffect(() => {
    if (!session || !song || typeof session.setActionHandler !== 'function') return;

    const actions = {
      play,
      pause,
      previoustrack: previous ? () => select(previous) : null,
      nexttrack: next ? () => select(next) : null,
      seekto: ({ seekTime }) => seek(seekTime),
    };

    for (const [action, handler] of Object.entries(actions)) setAction(session, action, handler);
    return () => {
      for (const action of Object.keys(actions)) setAction(session, action, null);
    };
  }, [session, song, previous, next, select, play, pause, seek]);

  useEffect(() => {
    if (!session || !('playbackState' in session)) return;
    session.playbackState = song ? (playing ? 'playing' : 'paused') : 'none';
  }, [session, song, playing]);

  useEffect(() => () => {
    if (session && 'playbackState' in session) session.playbackState = 'none';
  }, [session]);

  useEffect(() => {
    if (typeof session?.setPositionState !== 'function') return;
    if (duration > 0 && Number.isFinite(position)) {
      session.setPositionState({
        duration,
        position: Math.min(Math.max(position, 0), duration),
        playbackRate: audio.current.playbackRate,
      });
    } else {
      session.setPositionState();
    }
  }, [session, audio, duration, position]);

  useEffect(() => {
    return () => session?.setPositionState?.();
  }, [session]);
}
