async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `音樂庫請求失敗（${response.status}）。`);
  return data;
}

export const getSongs = (signal) => request('/api/songs', { signal, cache: 'no-store' });
export const getPlaylists = (signal) => request('/api/playlists', { signal, cache: 'no-store' });
export const recordWorkOpen = (id) => request(`/api/playlists/${encodeURIComponent(id)}/open`, { method: 'POST' });
export const deleteWork = (id, songIds) => request(`/api/playlists/${encodeURIComponent(id)}`, {
  method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ songIds }),
});
export const setWorkFavorite = (id, included) => request(`/api/playlists/${encodeURIComponent(id)}/favorite`, { method: included ? 'PUT' : 'DELETE' });
export const getCategoryCovers = (signal) => request('/api/playlists/categories', { signal, cache: 'no-store' });

export function changeCategoryCover({ level, club, series, workId, artist }, file) {
  const params = new URLSearchParams({ level });
  if (level === 'work') params.set('workId', workId);
  else if (level === 'artist') params.set('artist', artist);
  else { params.set('club', club); params.set('series', series); }
  const form = file && new FormData();
  form?.append('cover', file);
  return request(`/api/playlists/category-cover?${params}`, { method: file ? 'PUT' : 'DELETE', body: form || undefined });
}
export function watchLibrary(onChange) {
  const events = new EventSource('/api/library/events');
  events.addEventListener('open', onChange);
  events.addEventListener('library-change', onChange);
  return () => events.close();
}
export const deleteSong = (id) => request(`/api/songs/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const updateSong = (id, form) => request(`/api/songs/${encodeURIComponent(id)}`, { method: 'PATCH', body: form });

export function updateSongs(changes, cover) {
  const form = new FormData();
  form.append('changes', JSON.stringify(changes));
  if (cover) form.append('cover', cover);
  return request('/api/songs/batch', { method: 'PATCH', body: form });
}

export function createPlaylist(details) {
  return request('/api/playlists', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(details),
  });
}

export function assignWorkBatch(details, songIds) {
  return request('/api/playlists/batch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...details, songIds }),
  });
}

export function updatePlaylist(id, details) {
  return request(`/api/playlists/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(details),
  });
}

export function setPlaylistSong(listId, songId, included) {
  return request(`/api/playlists/${encodeURIComponent(listId)}/songs/${encodeURIComponent(songId)}`, {
    method: included ? 'PUT' : 'DELETE',
  });
}

export async function uploadSongs(files) {
  const body = new FormData();
  for (const file of files) body.append('files', file);

  const response = await fetch('/api/songs/upload', { method: 'POST', body });
  const data = await response.json().catch(() => null);
  if (Array.isArray(data?.results)) return data.results;
  throw new Error(data?.error || '匯入失敗，請確認音樂庫後端已啟動。');
}
