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

export function formatTime(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}
