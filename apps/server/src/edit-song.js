import { newCoverFilename, removeCover, writeCover } from './cover-files.js';

const fields = ['title', 'artist', 'album'];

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
    if (cover !== previous.cover_file) await removeCover(library, previous.cover_file);
    return { song };
  } finally {
    if (!committed) await removeCover(library, newCover);
  }
}
