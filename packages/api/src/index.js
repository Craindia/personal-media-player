async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `音樂庫請求失敗（${response.status}）。`);
  return data;
}

export const getSongs = (signal) => request('/api/songs', { signal, cache: 'no-store' });

export async function uploadSongs(files) {
  const body = new FormData();
  for (const file of files) body.append('files', file);

  const response = await fetch('/api/songs/upload', { method: 'POST', body });
  const data = await response.json().catch(() => null);
  if (Array.isArray(data?.results)) return data.results;
  throw new Error(data?.error || '匯入失敗，請確認音樂庫後端已啟動。');
}
