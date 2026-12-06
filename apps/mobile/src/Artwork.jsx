export function Artwork({ song, fallbackCoverUrl }) {
  const coverUrl = song?.coverUrl || fallbackCoverUrl;
  return (
    <span className="artwork" aria-hidden="true">
      {coverUrl ? <img src={coverUrl} alt="" /> : '♫'}
    </span>
  );
}
