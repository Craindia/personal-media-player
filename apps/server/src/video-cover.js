import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function videoCover(path, duration, signal) {
  const timestamp = duration ? Math.min(duration * 0.1, 5) : 0;
  for (const seconds of timestamp ? [timestamp, 0] : [0]) {
    try {
      const { stdout } = await run(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-nostdin', '-loglevel', 'error', '-filter_threads', '1',
        '-protocol_whitelist', 'file,pipe', '-f', 'mov', '-threads', '1',
        '-ss', String(seconds), '-i', path, '-map', '0:V:0', '-frames:v', '1',
        '-vf', 'scale=640:640:force_original_aspect_ratio=decrease',
        '-c:v', 'mjpeg', '-threads', '1', '-f', 'image2pipe', 'pipe:1',
      ], { encoding: 'buffer', timeout: 8000, maxBuffer: 1024 * 1024, windowsHide: true, signal });
      if (stdout.length) return { format: 'image/jpeg', data: stdout };
    } catch (error) {
      if (signal?.aborted || error.code === 'ENOENT' || error.killed) return null;
    }
  }
  return null;
}

export async function backfillVideoCovers(library, signal, notifyChange) {
  let changed = false;
  for (const song of library.videosWithoutCover.all()) {
    if (signal.aborted) return;
    const cover = await videoCover(join(library.music, song.audio_file), song.duration, signal);
    if (!cover || signal.aborted) continue;

    const filename = `${randomUUID()}.jpg`;
    const path = join(library.covers, filename);
    let saved = false;
    try {
      await writeFile(path, cover.data, { flag: 'wx' });
      if (!signal.aborted) saved = library.savePreviewCover.run(filename, song.id).changes === 1;
      changed ||= saved;
    } catch (error) {
      console.error(error);
    } finally {
      if (!saved) await rm(path, { force: true }).catch(console.error);
    }
  }
  if (changed && !signal.aborted) notifyChange();
}
