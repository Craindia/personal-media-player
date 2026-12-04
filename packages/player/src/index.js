export function adjacentSong(queue, id, direction) {
  const index = queue.findIndex((song) => song.id === id);
  return index < 0 ? null : queue[index + direction] ?? null;
}

export function formatTime(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}
