import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

export async function withYouTubeCookies(url, run) {
  const source = process.env.YOUTUBE_COOKIES_FILE;
  if (!source || new URL(url).hostname !== 'www.youtube.com') return run([]);

  const directory = await mkdtemp('/run/youtube-session/request-');
  try {
    const file = join(directory, 'cookies.txt');
    try {
      await copyFile(source, file);
    } catch (error) {
      if (error.code === 'ENOENT') return await run([]);
      throw error;
    }
    return await run(['--cookies', file]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
