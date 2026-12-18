import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileTypeFromFile } from 'file-type';
import { parseFile } from 'music-metadata';
import { trackNumbers } from './track-numbers.js';
import { videoCover } from './video-cover.js';
import { prepareTransportVideo } from './transport-video.js';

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
const transportFormat = { mime: 'video/mp2t', matches: ({ hasVideo }) => hasVideo };
const audioFormats = new Map([
  ['.mp3', { mime: 'audio/mpeg', matches: ({ container, codec }) =>
    container === 'MPEG' && /^MPEG (1|2|2\.5) Layer 3$/.test(codec ?? '') }],
  ['.wav', { mime: 'audio/wav', matches: ({ container, codec }) => container === 'WAVE' && Boolean(codec) }],
  ['.flac', { mime: 'audio/flac', matches: ({ container }) => container === 'FLAC' }],
  ['.mp4', mp4Format],
  ['.m4v', mp4Format],
  ['.ts', transportFormat],
  ['.m2ts', transportFormat],
]);
const mp4FileTypes = new Set(['mp4', 'm4a', 'm4v']);
const fileFormats = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'],
  ['.txt', 'text/plain'], ['.pdf', 'application/pdf'],
]);

async function validFile(path, mime) {
  if (mime !== 'text/plain') return (await fileTypeFromFile(path))?.mime === mime;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for await (const chunk of createReadStream(path)) {
    if (decoder.decode(chunk, { stream: true }).includes('\0')) return false;
  }
  decoder.decode();
  return true;
}

export function audioMimeType(filename) {
  const extension = extname(filename).toLowerCase();
  return audioFormats.get(extension)?.mime || fileFormats.get(extension);
}

export function normalizeVideoChapters(chapters) {
  return (Array.isArray(chapters) ? chapters : [])
    .filter((chapter) => Number.isFinite(chapter?.start_time) && chapter.start_time >= 0
      && typeof chapter.title === 'string' && chapter.title.trim())
    .map(({ start_time, title }) => ({ start: start_time, title: title.trim() }))
    .sort((a, b) => a.start - b.start);
}

export async function importSong(file, library, { title, videoCategory, sourceChapters, sourceUrl, description, sourceTrackNumber } = {}) {
  const originalName = title ? 'video.mp4' : Buffer.from(file.originalname, 'latin1').toString('utf8');
  const extension = extname(originalName);
  const audioExtension = extension.toLowerCase();
  const audioFormat = audioFormats.get(audioExtension);
  const fileMime = fileFormats.get(audioExtension);
  const isMp4Container = audioFormat === mp4Format;
  const isTransport = audioFormat === transportFormat;
  const pathsToRemove = [file.path];

  try {
    if (!audioFormat && !fileMime) {
      return { error: '不支援這種檔案格式。' };
    }

    const id = randomUUID();
    const streamFile = isTransport ? `${id}-playback.mp4` : null;
    const streamPath = streamFile ? join(library.music, streamFile) : file.path;
    let metadata;
    try {
      if (isMp4Container && !mp4FileTypes.has((await fileTypeFromFile(file.path))?.ext)) {
        return { error: '檔案內容與影片副檔名不符。' };
      }
      if (isTransport) {
        pathsToRemove.push(streamPath);
        await prepareTransportVideo(file.path, streamPath);
      }
      if (fileMime) {
        if (!await validFile(file.path, fileMime)) return { error: '檔案內容與副檔名不符。' };
        metadata = { common: {}, native: {}, format: {} };
      } else {
        metadata = await parseFile(streamPath, { duration: true });
      }
    } catch {
      if (isTransport) return { error: '無法讀取 TS 或 M2TS 影片，或無法建立播放版本。' };
      if (fileMime === 'text/plain') return { error: '無法讀取文字檔，請使用 UTF-8 編碼。' };
      return { error: fileMime ? '無法讀取檔案。' : '無法解析音訊檔案。' };
    }

    const { common, format } = metadata;
    const duration = Number.isFinite(format.duration) && format.duration > 0 ? format.duration : null;
    const matchesFormat = audioFormat?.matches(format);
    if (isMp4Container && !matchesFormat) {
      return { error: '影片檔案沒有可讀取的影像或音軌。' };
    }
    if (!fileMime && (!matchesFormat || (duration === null && !((isMp4Container || isTransport) && format.hasVideo)))) {
      return { error: '音訊無效，或檔案內容與副檔名不符。' };
    }

    const artists = [...new Set((common.artists ?? []).map((artist) => artist.trim()).filter(Boolean))];
    const { track, disc } = trackNumbers(metadata);
    const classification = (isMp4Container || isTransport) ? videoCategory : undefined;
    const chapters = normalizeVideoChapters(isMp4Container ? sourceChapters : null);
    const song = {
      id,
      title: title || common.title?.trim() || basename(originalName, extension),
      artist: classification?.author || artists.join('、') || common.artist?.trim() || null,
      album: common.album?.trim() || null,
      track_no: sourceTrackNumber ?? track,
      disc_no: sourceTrackNumber ? null : disc,
      duration,
      chapters_json: JSON.stringify(chapters),
      source_url: sourceUrl ?? null,
      video_description: description ?? null,
      audio_file: id + audioExtension,
      cover_file: null,
      created_at: new Date().toISOString(),
    };

    const cover = common.picture?.find((picture) => coverExtensions.has(picture.format))
      ?? ((isMp4Container || isTransport) && format.hasVideo ? await videoCover(streamPath, duration) : null);
    if (cover) {
      song.cover_file = id + coverExtensions.get(cover.format);
      const coverPath = join(library.covers, song.cover_file);
      pathsToRemove.push(coverPath);
      await writeFile(coverPath, cover.data);
    }

    const audioPath = join(library.music, song.audio_file);
    await rename(file.path, audioPath);
    pathsToRemove.push(audioPath);
    const values = [
      song.id, song.title, song.artist, song.album, song.duration,
      song.audio_file, song.cover_file, song.created_at, song.track_no, song.disc_no, streamFile, song.chapters_json,
      song.source_url, song.video_description,
    ];
    const playlist = classification ? library.insertWithNewWork(values, {
      ...classification, id: randomUUID(), title: song.title,
    }) : undefined;
    if (!classification) library.insert.run(...values);
    pathsToRemove.length = 0;
    return { song, playlist };
  } finally {
    const results = await Promise.allSettled(pathsToRemove.map((path) => rm(path, { force: true })));
    for (const result of results) {
      if (result.status === 'rejected') console.error(result.reason);
    }
  }
}
