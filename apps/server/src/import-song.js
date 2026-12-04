import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { parseFile } from 'music-metadata';

const coverExtensions = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

export async function importSong(file, library) {
  const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const extension = extname(originalName);
  const pathsToRemove = [file.path];

  try {
    if (extension.toLowerCase() !== '.mp3') {
      return { error: '目前僅支援 MP3。' };
    }

    let metadata;
    try {
      metadata = await parseFile(file.path, { duration: true });
    } catch {
      return { error: '無法解析 MP3 音訊。' };
    }

    const { common, format } = metadata;
    if (format.container !== 'MPEG' || !/^MPEG (1|2|2\.5) Layer 3$/.test(format.codec ?? '') ||
        !Number.isFinite(format.duration) || format.duration <= 0) {
      return { error: '無法辨識有效的 MP3 音訊。' };
    }

    const id = randomUUID();
    const song = {
      id,
      title: common.title?.trim() || basename(originalName, extension),
      artist: common.artist?.trim() || null,
      album: common.album?.trim() || null,
      duration: format.duration,
      audio_file: `${id}.mp3`,
      cover_file: null,
      created_at: new Date().toISOString(),
    };

    const cover = common.picture?.find((picture) => coverExtensions.has(picture.format));
    if (cover) {
      song.cover_file = id + coverExtensions.get(cover.format);
      const coverPath = join(library.covers, song.cover_file);
      pathsToRemove.push(coverPath);
      await writeFile(coverPath, cover.data);
    }

    const audioPath = join(library.music, song.audio_file);
    await rename(file.path, audioPath);
    pathsToRemove.push(audioPath);
    library.insert.run(
      song.id, song.title, song.artist, song.album, song.duration,
      song.audio_file, song.cover_file, song.created_at,
    );
    pathsToRemove.length = 0;
    return { song };
  } finally {
    const results = await Promise.allSettled(pathsToRemove.map((path) => rm(path, { force: true })));
    for (const result of results) {
      if (result.status === 'rejected') console.error(result.reason);
    }
  }
}
