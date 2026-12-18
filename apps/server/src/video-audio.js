import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export function videoAudioFilename(song) {
  return song.audio_file + '.background.m4a';
}

export function createVideoAudioCache(library) {
  const pending = new Map();

  async function prepare(song, output) {
    try {
      await access(output);
      return output;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const temporary = join(library.music, randomUUID() + '.background.tmp');
    try {
      await run(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-nostdin', '-loglevel', 'error', '-threads', '2', '-protocol_whitelist', 'file,pipe',
        '-i', join(library.music, song.stream_file ?? song.audio_file), '-map', '0:a:0',
        '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', '-f', 'ipod', temporary,
      ], { windowsHide: true, timeout: 30 * 60 * 1000 });
      if (!library.get.get(song.id)) return null;
      await rename(temporary, output);
      if (library.get.get(song.id)) return output;
      await rm(output, { force: true });
      return null;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  return (song) => {
    const key = song.id;
    if (!pending.has(key)) {
      const output = join(library.music, videoAudioFilename(song));
      pending.set(key, prepare(song, output).finally(() => pending.delete(key)));
    }
    return pending.get(key);
  };
}
