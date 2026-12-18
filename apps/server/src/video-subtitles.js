import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { withYouTubeCookies } from './youtube-cookies.js';

const run = promisify(execFile);

export async function fetchVideoSubtitles(url, uploads, signal) {
  const directory = await mkdtemp(join(uploads, 'video-subs-'));
  try {
    const results = await Promise.all(['manual', 'automatic'].map(async (kind) => {
      let failed = false;
      try {
        await withYouTubeCookies(url, (cookies) => run(process.env.YT_DLP_PATH || 'yt-dlp', [
          ...cookies,
          '--ignore-config', '--no-plugin-dirs', '--no-playlist', '--playlist-items', '1',
          '--skip-download', '--ignore-no-formats-error', '--socket-timeout', '15',
          '--js-runtimes', 'node:' + process.execPath, '--extractor-args', 'youtube:skip=translated_subs',
          kind === 'manual' ? '--write-subs' : '--write-auto-subs',
          '--sub-langs', 'all,-live_chat,-danmaku', '--sub-format', 'vtt/best', '--convert-subs', 'vtt',
          '-o', join(directory, kind + '.%(ext)s'), '--', url,
        ], { timeout: 120_000, signal, windowsHide: true }));
      } catch {
        failed = true;
      }
      const tracks = [];
      for (const name of await readdir(directory)) {
        const [prefix, language, ext, extra] = name.split('.');
        if (prefix !== kind || ext !== 'vtt' || extra !== undefined || !/^[\w-]{1,48}$/.test(language)) continue;
        const path = join(directory, name);
        if ((await stat(path)).size > 5 * 1024 * 1024) { failed = true; continue; }
        const content = await readFile(path, 'utf8');
        if (!/^\uFEFF?WEBVTT(?:[ \t]|\r?\n|$)/.test(content)) { failed = true; continue; }
        tracks.push({ language, kind, content });
      }
      return { tracks, failed };
    }));
    return { tracks: results.flatMap(({ tracks }) => tracks), failed: results.some(({ failed }) => failed) };
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(console.error);
  }
}
