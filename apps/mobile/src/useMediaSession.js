import { useEffect } from 'react';

function setAction(session, action, handler) {
  try {
    session.setActionHandler(action, handler);
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error;
    // Browsers expose different subsets of Media Session actions.
  }
}

export function useMediaSession({ audio, song, previous, next, select, play, pause, seek, playing, position, duration }) {
  const session = navigator.mediaSession;

  useEffect(() => {
    if (!session || !song || typeof MediaMetadata !== 'function') return;
    const artwork = song.coverUrl
      ? [{ src: song.coverUrl }, { src: '/icons/music-512.png', sizes: '512x512', type: 'image/png' }]
      : [{ src: '/icons/music-512.png', sizes: '512x512', type: 'image/png' }];
    session.metadata = new MediaMetadata({
      title: song.title,
      artist: song.artist || '',
      album: song.album || '',
      artwork,
    });
    return () => { session.metadata = null; };
  }, [session, song]);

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
    return () => { session.playbackState = 'none'; };
  }, [session, song, playing]);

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
