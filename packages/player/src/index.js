export function adjacentSong(queue, id, direction) {
  const index = queue.findIndex((song) => song.id === id);
  return index < 0 ? null : queue[index + direction] ?? null;
}

const titleOrder = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });

export function sortSongs(songs) {
  return [...songs].sort((left, right) => {
    const leftNumbered = Number.isInteger(left.trackNumber);
    const rightNumbered = Number.isInteger(right.trackNumber);
    if (leftNumbered && rightNumbered) {
      const trackOrder = (left.discNumber ?? 1) - (right.discNumber ?? 1) || left.trackNumber - right.trackNumber;
      if (trackOrder) return trackOrder;
    } else if (leftNumbered !== rightNumbered) {
      return leftNumbered ? -1 : 1;
    }
    return titleOrder.compare(left.title, right.title) || left.id.localeCompare(right.id);
  });
}

export function formatTime(seconds, withHours = false) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(total / 60);
  const remainingSeconds = String(total % 60).padStart(2, '0');
  if (withHours) {
    const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
    return `${hours}:${String(minutes % 60).padStart(2, '0')}:${remainingSeconds}`;
  }
  return `${minutes}:${remainingSeconds}`;
}

export function groupVideos(videos, works) {
  const workByVideo = new Map();
  for (const work of works) {
    for (const id of work.songIds) {
      const existing = workByVideo.get(id);
      if (!existing || (!existing.series && work.series)) workByVideo.set(id, work);
    }
  }

  const authors = new Map();
  for (const video of videos) {
    const work = workByVideo.get(video.id);
    const author = video.artist?.trim() || '未知作者';
    const series = (video.videoSeries ?? video.video_series)?.trim() || work?.series?.trim() || video.album?.trim() || '未分類系列';
    if (!authors.has(author)) authors.set(author, new Map());
    const groups = authors.get(author);
    if (!groups.has(series)) groups.set(series, []);
    groups.get(series).push({ video, work });
  }
  return authors;
}
