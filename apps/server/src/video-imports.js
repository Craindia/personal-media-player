import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { json, Router } from 'express';
import { audioMimeType, importSong, normalizeVideoChapters } from './import-song.js';
import { videoCategory } from './video-category.js';
import { fetchVideoSubtitles } from './video-subtitles.js';
import { withYouTubeCookies } from './youtube-cookies.js';

const run = promisify(execFile);
const youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];

function secureSourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  return url;
}

export function youtubePlaylistSource(value) {
  const url = secureSourceUrl(value);
  if (!url || !youtubeHosts.includes(url.hostname) || !/^\/playlist\/?$/.test(url.pathname)) return null;
  const id = url.searchParams.get('list');
  return /^[\w-]{10,100}$/.test(id ?? '') ? 'https://www.youtube.com/playlist?list=' + id : null;
}

export function videoSource(value) {
  const url = secureSourceUrl(value);
  if (!url) return null;

  const { hostname, pathname } = url;
  if (youtubeHosts.includes(hostname) || hostname === 'youtu.be') {
    const id = hostname === 'youtu.be' ? pathname.slice(1)
      : pathname === '/watch' ? url.searchParams.get('v')
      : /^\/(?:shorts|live)\/([^/]+)\/?$/.exec(pathname)?.[1];
    if (/^[\w-]{11}$/.test(id ?? '')) return ['YouTube', 'https://www.youtube.com/watch?v=' + id];
  }
  if (['twitch.tv', 'www.twitch.tv', 'm.twitch.tv', 'clips.twitch.tv'].includes(hostname)) {
    const match = /^\/videos\/(\d+)\/?$/.exec(pathname);
    if (match && hostname !== 'clips.twitch.tv') return ['Twitch', 'https://www.twitch.tv/videos/' + match[1]];
    const slug = (hostname === 'clips.twitch.tv' ? /^\/([\w-]+)\/?$/ : /^\/[\w-]+\/clip\/([\w-]+)\/?$/).exec(pathname)?.[1];
    if (slug) return ['Twitch', 'https://clips.twitch.tv/' + slug];
  }
  if (['bilibili.com', 'www.bilibili.com', 'm.bilibili.com'].includes(hostname)) {
    const video = /^\/video\/(BV[\da-z]+|av\d+)\/?$/i.exec(pathname)?.[1];
    if (video) {
      const part = url.searchParams.get('p');
      return ['Bilibili', 'https://www.bilibili.com/video/' + video + (/^[1-9]\d*$/.test(part ?? '') ? '?p=' + part : '')];
    }
  }
  if (hostname === 'b23.tv' && /^\/[a-z\d]+\/?$/i.test(pathname)) return ['Bilibili', url.origin + pathname];
  return null;
}

const commandOptions = [
  '--ignore-config', '--no-plugin-dirs', '--no-playlist', '--playlist-items', '1',
  '--match-filters', '!is_live', '--socket-timeout', '20',
  '--js-runtimes', 'node:' + process.execPath,
  '-f', 'bv[vcodec^=avc1]+ba[acodec^=mp4a]/b[vcodec^=avc1][acodec^=mp4a]/b[ext=mp4]',
  '--merge-output-format', 'mp4',
];

function downloadError(error, action) {
  if (error.code === 'ENOENT') return '伺服器尚未安裝 yt-dlp。';
  if (error.killed) return action + '逾時。';
  return '無法' + action + '。請確認影片可公開播放。';
}

function downloadVideo(url, directory, signal, onProgress) {
  const parts = new Map();
  let partCount = 1;
  const options = [
    ...commandOptions, '--progress', '--newline', '--progress-delta', '1',
    '--print', 'before_dl:PARTS %(requested_formats.:.format_id)j',
    '--progress-template', 'download:PROGRESS %(progress.{filename,downloaded_bytes,total_bytes,total_bytes_estimate,fragment_index,fragment_count,status})j',
    '--print', 'after_move:METADATA %(.{title,chapters,description})j', '-o', join(directory, 'video.%(ext)s'), '--', url,
  ];
  return withYouTubeCookies(url, (cookies) => new Promise((resolve, reject) => {
    const child = execFile(process.env.YT_DLP_PATH || 'yt-dlp', [...cookies, ...options], {
      timeout: 30 * 60 * 1000, windowsHide: true, signal, maxBuffer: 8 * 1024 * 1024,
    }, (error, stdout) => {
      if (error) return reject(new Error(downloadError(error, '下載影片')));
      const metadataLine = stdout.split(/\r?\n/).find((line) => line.startsWith('METADATA '));
      try {
        const metadata = JSON.parse(metadataLine?.slice('METADATA '.length) ?? 'null');
        if (typeof metadata?.title !== 'string' || !metadata.title.trim()) throw new Error();
        resolve(metadata);
      } catch {
        reject(new Error('這個網址沒有可下載的影片。'));
      }
    });
    function updateProgress(line) {
      try {
        if (line.startsWith('PARTS ')) {
          const formats = JSON.parse(line.slice(6));
          if (Array.isArray(formats)) partCount = Math.max(partCount, formats.length);
        }
        if (!line.startsWith('PROGRESS ')) return;
        const { filename, status, downloaded_bytes: bytes, total_bytes: total,
          total_bytes_estimate: estimate, fragment_index: fragment, fragment_count: fragments } = JSON.parse(line.slice(9));
        const size = total || estimate;
        const ratio = size > 0 ? bytes / size : fragment / fragments;
        if (!filename || (status !== 'finished' && !(ratio >= 0))) return;
        parts.set(filename, status === 'finished' ? 1 : Math.min(1, ratio));
        const fraction = [...parts.values()].reduce((sum, part) => sum + part, 0) / Math.max(partCount, parts.size);
        onProgress(Math.min(98, Math.floor(fraction * 98)));
      } catch {
        // Skip unrecognized progress output.
      }
    }
    for (const input of [child.stdout, child.stderr]) {
      createInterface({ input, crlfDelay: Infinity }).on('line', updateProgress);
    }
  }));
}

export function videoImportsRouter(library, notifyChange) {
  const router = Router();
  const parseBody = json({ limit: '8kb' });
  const waiting = [];
  const running = new Set();
  const failures = [];
  const playlistPreviews = new Map();
  const refreshing = new Set();
  const shutdown = new AbortController();
  let previews = 0;
  let backfill;
  const invalidUrl = '請貼上 YouTube、Twitch 或 Bilibili 的 HTTPS 影片網址。';

  async function perform(job, url, category, playlistPosition) {
    let directory;
    job.status = 'downloading';
    try {
      directory = await mkdtemp(join(library.uploads, 'video-url-'));
      const { title, chapters, description } = await downloadVideo(url, directory, shutdown.signal, (progress) => {
        job.progress = Math.max(job.progress, progress);
      });
      job.progress = 99;
      const result = await importSong({ path: join(directory, 'video.mp4') }, library, {
        title, sourceChapters: chapters, sourceUrl: url, sourceTrackNumber: playlistPosition,
        description: typeof description === 'string' ? description : '',
        videoCategory: { ...category, club: '網路影片' },
      });
      if (!result.song) throw new Error(result.error);
      notifyChange();
      const { tracks, failed } = await fetchVideoSubtitles(url, library.uploads, shutdown.signal);
      if (tracks.length && library.saveSubtitles(result.song.id, tracks, url)) notifyChange();
      if (failed && !shutdown.signal.aborted) throw new Error('影片已匯入，部分字幕無法取得。');
    } catch (error) {
      failures.unshift({ id: job.id, title: job.title, error: error.message, expires: Date.now() + 600_000 });
      if (failures.length > 10) failures.pop();
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true }).catch(console.error);
    }
  }

  function next() {
    while (!shutdown.signal.aborted && running.size < 2 && waiting.length) {
      const entry = waiting.shift();
      running.add(entry);
      entry.done = perform(entry.job, entry.url, entry.category, entry.playlistPosition).finally(() => {
        running.delete(entry);
        next();
      });
    }
  }

  function enqueue({ title, url, playlistPosition }, category) {
    const job = { id: randomUUID(), title, progress: 0, status: 'queued' };
    waiting.push({ job, url, category, playlistPosition });
    return job;
  }

  async function previewPlaylist(url) {
    const { stdout } = await withYouTubeCookies(url, (cookies) => run(process.env.YT_DLP_PATH || 'yt-dlp', [
      ...cookies,
      '--ignore-config', '--no-plugin-dirs', '--yes-playlist', '--flat-playlist',
      '--simulate', '--dump-single-json', '--socket-timeout', '20', '--', url,
    ], { timeout: 120_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true, signal: shutdown.signal }));
    const metadata = JSON.parse(stdout);
    const entries = [];
    for (const [index, item] of (metadata.entries ?? []).entries()) {
      if (!/^[\w-]{11}$/.test(item?.id ?? '')) continue;
      entries.push({
        title: item.title?.trim() || item.id,
        url: 'https://www.youtube.com/watch?v=' + item.id,
        playlistPosition: index + 1,
      });
    }
    if (!entries.length) return null;
    for (const [key, draft] of playlistPreviews) {
      if (draft.expires <= Date.now()) playlistPreviews.delete(key);
    }
    if (playlistPreviews.size >= 32) playlistPreviews.delete(playlistPreviews.keys().next().value);
    const previewId = randomUUID();
    playlistPreviews.set(previewId, { url, entries, expires: Date.now() + 15 * 60_000 });
    const title = metadata.title?.trim() || 'YouTube 播放清單';
    return {
      title, series: title, author: metadata.uploader?.trim() || metadata.channel?.trim() || '',
      previewId, count: entries.length,
    };
  }

  router.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      jobs: [...running, ...waiting].map(({ job }) => job),
      failures: failures.filter(({ expires }) => expires > Date.now()),
    });
  });

  async function readMetadata(url, template) {
    const { stdout } = await withYouTubeCookies(url, (cookies) => run(process.env.YT_DLP_PATH || 'yt-dlp', [
      ...cookies,
      ...commandOptions, '--simulate', '--no-progress', '--print', template, '--', url,
    ], { timeout: 60_000, windowsHide: true, signal: shutdown.signal }));
    const line = stdout.trim().split(/\r?\n/).at(-1);
    return line ? JSON.parse(line) : null;
  }

  async function readInformation(url) {
    const data = await readMetadata(url, '%(.{title,description,chapters})j');
    if (!data?.title) throw new Error('找不到來源影片。');
    return {
      description: typeof data.description === 'string' ? data.description : '',
      chapters: normalizeVideoChapters(data.chapters),
    };
  }

  async function backfillDescriptions() {
    for (const { id, source_url: savedUrl } of library.videosWithoutDescription.all()) {
      if (shutdown.signal.aborted) break;
      const source = videoSource(savedUrl);
      if (!source) continue;
      try {
        const { description, chapters } = await readInformation(source[1]);
        if (library.backfillVideoInformation.run(description, chapters.length ? JSON.stringify(chapters) : null, id, savedUrl).changes) notifyChange();
      } catch (error) {
        if (!shutdown.signal.aborted) console.warn('影片資訊補抓失敗', id, error.code || 'metadata');
      }
    }
  }

  router.post('/description/:id', parseBody, async (req, res) => {
    const { id } = req.params;
    const item = library.get.get(id);
    if (!item || !audioMimeType(item.audio_file)?.startsWith('video/')) {
      return res.status(404).json({ error: '找不到影片。' });
    }
    const source = videoSource(req.body?.url ?? item.source_url);
    if (!source) return res.status(400).json({ error: invalidUrl });
    if (refreshing.has(id) || refreshing.size >= 2 || shutdown.signal.aborted) {
      return res.status(503).json({ error: '正在讀取影片資訊，請稍後再試。' });
    }
    refreshing.add(id);
    try {
      const { description, chapters } = await readInformation(source[1]);
      if (!library.setVideoInformation.run(source[1], description, chapters.length ? JSON.stringify(chapters) : null, id).changes) {
        return res.status(404).json({ error: '找不到影片。' });
      }
      notifyChange();
      return res.json({ sourceUrl: source[1], description, chapters });
    } catch (error) {
      return res.status(error.code === 'ENOENT' ? 503 : 422).json({ error: downloadError(error, '讀取影片資訊') });
    } finally {
      refreshing.delete(id);
    }
  });

  router.post('/subtitles/:id', parseBody, async (req, res) => {
    const { id } = req.params;
    const item = library.get.get(id);
    if (!item || !audioMimeType(item.audio_file)?.startsWith('video/')) {
      return res.status(404).json({ error: '找不到影片。' });
    }
    const source = videoSource(req.body?.url ?? item.source_url);
    if (!source) return res.status(400).json({ error: invalidUrl });
    if (refreshing.has(id) || refreshing.size >= 2 || shutdown.signal.aborted) {
      return res.status(503).json({ error: '正在讀取影片資料，請稍後再試。' });
    }
    refreshing.add(id);
    try {
      const { tracks, failed } = await fetchVideoSubtitles(source[1], library.uploads, shutdown.signal);
      if (!tracks.length && failed) return res.status(422).json({ error: '無法取得來源字幕。' });
      if (!library.saveSubtitles(id, tracks, source[1])) return res.status(404).json({ error: '找不到影片。' });
      notifyChange();
      return res.json({ count: tracks.length, partial: failed });
    } finally {
      refreshing.delete(id);
    }
  });

  router.post('/preview', parseBody, async (req, res) => {
    const source = videoSource(req.body?.url);
    const playlist = youtubePlaylistSource(req.body?.url);
    if (!source && !playlist) return res.status(400).json({ error: '請貼上支援的影片或 YouTube 播放清單網址。' });
    if (previews >= 2 || shutdown.signal.aborted) return res.status(503).json({ error: '暫時無法讀取影片資料，請稍後再試。' });
    previews++;
    try {
      if (playlist) {
        const draft = await previewPlaylist(playlist);
        if (!draft) return res.status(422).json({ error: '播放清單沒有可匯入的影片。' });
        return res.json(draft);
      }
      const [, url] = source;
      const metadata = await readMetadata(url, '%(.{title,uploader,channel})j');
      const title = metadata?.title?.trim();
      if (!title) return res.status(422).json({ error: '這個網址沒有可下載的影片。' });
      return res.json({ title, author: metadata.uploader?.trim() || metadata.channel?.trim() || '' });
    } catch (error) {
      return res.status(error.code === 'ENOENT' ? 503 : 422).json({ error: downloadError(error, '讀取影片資料') });
    } finally {
      previews--;
    }
  });

  router.post('/', parseBody, (req, res) => {
    const source = videoSource(req.body?.url);
    const playlist = youtubePlaylistSource(req.body?.url);
    if (!source && !playlist) return res.status(400).json({ error: '請貼上支援的影片或 YouTube 播放清單網址。' });
    const category = videoCategory(req.body);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 500) : '';
    if (!category || !title) return res.status(400).json({ error: '請先讀取影片資料並確認作者和系列。' });
    if (shutdown.signal.aborted) return res.status(503).json({ error: '影片匯入佇列暫停，請稍後再試。' });
    if (playlist) {
      const draft = playlistPreviews.get(req.body?.previewId);
      if (!draft || draft.expires <= Date.now() || draft.url !== playlist) {
        return res.status(409).json({ error: '播放清單預覽已失效，請取消並重新讀取。' });
      }
      playlistPreviews.delete(req.body.previewId);
      for (const entry of draft.entries) enqueue(entry, category);
      next();
      return res.status(202).json({ count: draft.entries.length });
    }
    if (waiting.filter(({ playlistPosition }) => !playlistPosition).length >= 30) {
      return res.status(503).json({ error: '單部影片匯入佇列已滿，請稍後再試。' });
    }
    const job = enqueue({ title, url: source[1] }, category);
    next();
    res.status(202).json({ job });
  });

  async function stop() {
    shutdown.abort();
    await Promise.all([backfill, ...[...running].map(({ done }) => done)]);
  }

  return { router, stop, startBackfill: () => { backfill = backfillDescriptions(); } };
}
