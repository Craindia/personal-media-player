import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileTypeFromFile } from 'file-type';
import { parseFile } from 'music-metadata';
import { trackNumbers } from './track-numbers.js';

export const coverExtensions = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);
const coverTypes = new Map(Array.from(coverExtensions, ([type, extension]) => [extension, type]));

export function coverMimeType(filename) {
  return filename ? coverTypes.get(extname(filename).toLowerCase()) ?? null : null;
}

const mp4Format = { mime: 'video/mp4', matches: ({ hasVideo, trackInfo }) =>
  hasVideo || trackInfo.some(({ audio }) => audio?.channels > 0) };
const audioFormats = new Map([
  ['.mp3', { mime: 'audio/mpeg', matches: ({ container, codec }) =>
    container === 'MPEG' && /^MPEG (1|2|2\.5) Layer 3$/.test(codec ?? '') }],
  ['.wav', { mime: 'audio/wav', matches: ({ container, codec }) => container === 'WAVE' && Boolean(codec) }],
  ['.flac', { mime: 'audio/flac', matches: ({ container }) => container === 'FLAC' }],
  ['.mp4', mp4Format],
  ['.m4v', mp4Format],
]);
const mp4FileTypes = new Set(['mp4', 'm4a', 'm4v']);

export function audioMimeType(filename) {
  return audioFormats.get(extname(filename).toLowerCase())?.mime;
}

export async function importSong(file, library) {
  const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const extension = extname(originalName);
  const audioExtension = extension.toLowerCase();
  const audioFormat = audioFormats.get(audioExtension);
  const isMp4Container = audioFormat === mp4Format;
  const pathsToRemove = [file.path];

  try {
    if (!audioFormat) {
      return { error: '請使用 MP3、WAV、FLAC、MP4 或 M4V 檔案。' };
    }

    let metadata;
    try {
      if (isMp4Container && !mp4FileTypes.has((await fileTypeFromFile(file.path))?.ext)) {
        return { error: '檔案內容與影片副檔名不符。' };
      }
      metadata = await parseFile(file.path, { duration: true });
    } catch {
      return { error: '無法解析音訊檔案。' };
    }

    const { common, format } = metadata;
    const duration = Number.isFinite(format.duration) && format.duration > 0 ? format.duration : null;
    const matchesFormat = audioFormat.matches(format);
    if (isMp4Container && !matchesFormat) {
      return { error: '影片檔案沒有可讀取的影像或音軌。' };
    }
    if (!matchesFormat || (duration === null && !(isMp4Container && format.hasVideo))) {
      return { error: '音訊無效，或檔案內容與副檔名不符。' };
    }

    const artists = [...new Set((common.artists ?? []).map((artist) => artist.trim()).filter(Boolean))];
    const { track, disc } = trackNumbers(metadata);
    const id = randomUUID();
    const song = {
      id,
      title: common.title?.trim() || basename(originalName, extension),
      artist: artists.join('、') || common.artist?.trim() || null,
      album: common.album?.trim() || null,
      track_no: track,
      disc_no: disc,
      duration,
      audio_file: id + audioExtension,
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
      song.audio_file, song.cover_file, song.created_at, song.track_no, song.disc_no,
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
