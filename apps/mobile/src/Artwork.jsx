export function Artwork({ song }) {
  return (
    <span className="artwork" aria-hidden="true">
      {song?.coverUrl ? <img src={song.coverUrl} alt="" /> : '♫'}
    </span>
  );
}
