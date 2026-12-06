import { newCoverFilename, removeCover, writeCover } from './cover-files.js';

const fields = ['title', 'artist', 'album'];

export async function removeUnusedSongCover(library, name) {
  if (name && !library.songCoverInUse.get(name)) await removeCover(library, name);
}

export async function editSongs(library, body, file) {
  const invalid = { status: 400, error: '批次編輯的清單或欄位無效。' };
  if (!body || !(body.listId === null || typeof body.listId === 'string') ||
      !Array.isArray(body.songIds) || !body.songIds.length ||
      body.songIds.some((id) => typeof id !== 'string' || !id)) return invalid;

  const ids = new Set(body.songIds);
  if (ids.size !== body.songIds.length) return invalid;
  const validText = (value) => typeof value === 'string' && value.trim().length <= 500;
  const changes = {};
  for (const field of ['artist', 'album']) {
    if (!Object.hasOwn(body, field)) continue;
    if (!validText(body[field])) return invalid;
    changes[field] = body[field].trim();
  }
  const titles = new Map();
  if (Object.hasOwn(body, 'titles')) {
    if (!Array.isArray(body.titles)) return invalid;
    for (const entry of body.titles) {
      if (!entry || !ids.has(entry.id) || titles.has(entry.id) ||
          !validText(entry.title) || !entry.title.trim()) return invalid;
      titles.set(entry.id, entry.title.trim());
    }
  }
  const clearCover = body.removeCover === true;
  if ((Object.hasOwn(body, 'removeCover') && typeof body.removeCover !== 'boolean') ||
      (clearCover && file) || !(file || clearCover || titles.size || Object.keys(changes).length)) return invalid;

  let newCover;
  let committed = false;
  try {
    if (file) {
      newCover = await newCoverFilename(file.buffer);
      if (!newCover) return { status: 422, error: '請選擇有效的 JPEG、PNG 或 WebP 圖片。' };
      await writeCover(library, newCover, file.buffer);
    }
    const oldCovers = library.editSongs(body.listId, ids, titles, changes, clearCover ? null : newCover);
    if (!oldCovers) return { status: 409, error: '清單曲目已變更，請重新選擇清單後再編輯。' };
    committed = true;
    await Promise.all([...oldCovers].map((name) => removeUnusedSongCover(library, name)));
    return { updated: ids.size };
  } finally {
    if (!committed) await removeCover(library, newCover);
  }
}

export async function editSong(library, id, body, file) {
  const changes = {};
  for (const field of fields) {
    if (!Object.hasOwn(body, field)) continue;
    if (typeof body[field] !== 'string' || body[field].trim().length > 500) {
      return { status: 400, error: '標題、聲優和專輯各限 500 個字元。' };
    }
    changes[field] = body[field].trim();
  }
  if (changes.title === '') return { status: 400, error: '請輸入歌曲標題。' };
  const clearCover = body.removeCover === true || body.removeCover === 'true';
  if (clearCover && file) return { status: 400, error: '請選擇更換或移除封面其中一項。' };

  let newCover;
  let committed = false;
  try {
    if (file) {
      newCover = await newCoverFilename(file.buffer);
      if (!newCover) return { status: 422, error: '請選擇有效的 JPEG、PNG 或 WebP 圖片。' };
      await writeCover(library, newCover, file.buffer);
    }

    const previous = library.get.get(id);
    if (!previous) return { status: 404, error: '找不到歌曲。' };
    const cover = newCover ?? (clearCover ? null : previous.cover_file);
    const song = library.editSong.get(
      changes.title ?? previous.title,
      'artist' in changes ? changes.artist || null : previous.artist,
      'album' in changes ? changes.album || null : previous.album,
      cover, id,
    );
    committed = true;
    if (cover !== previous.cover_file) await removeUnusedSongCover(library, previous.cover_file);
    return { song };
  } finally {
    if (!committed) await removeCover(library, newCover);
  }
}
