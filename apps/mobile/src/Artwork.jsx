import { useContext } from 'react';
import { CoverPrivacy, defaultCover } from './coverPrivacy.js';

export function Artwork({ song, fallbackCoverUrl }) {
  const privateCovers = useContext(CoverPrivacy);
  const coverUrl = privateCovers ? defaultCover : song?.coverUrl || fallbackCoverUrl;
  return (
    <span className="artwork" aria-hidden="true">
      {coverUrl ? <img src={coverUrl} alt="" /> : '♫'}
    </span>
  );
}
