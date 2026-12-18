import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { songsRouter } from './songs.js';
import { playlistsRouter } from './playlists.js';
import { createLibraryEvents } from './library-events.js';
import { openLibrary } from './storage.js';
import { backfillTrackNumbers } from './track-numbers.js';
import { backfillVideoCovers } from './video-cover.js';
import { videoImportsRouter } from './video-imports.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const storageDir = resolve(root, process.env.STORAGE_DIR || 'storage');
const host = process.argv.includes('--tailnet') ? '127.0.0.1' : process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const library = openLibrary(storageDir);
const app = express();
const events = createLibraryEvents();
const videoImports = videoImportsRouter(library, events.publish);

app.disable('x-powered-by');
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/library/events', events.subscribe);
app.use('/api/songs', songsRouter(library, events.publish));
app.use('/api/playlists', playlistsRouter(library, events.publish));
app.use('/api/video-imports', videoImports.router);
app.use(express.static(resolve(root, 'apps/mobile/dist')));

app.use((req, res) => res.status(404).json({ error: '找不到 API。' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: '上傳欄位或檔案數量超出限制。', code: error.code });
  }

  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    return res.status(error.status).json({ error: '請求內容無效或過長。' });
  }

  if (error.status === 416) {
    res.removeHeader('Content-Type');
    res.set(error.headers ?? {});
    return res.status(416).json({ error: '無法滿足要求的音訊範圍。' });
  }

  if (error.status === 404) {
    res.removeHeader('Content-Type');
    return res.status(404).json({ error: '找不到媒體檔案。' });
  }

  if (['POST', 'PUT', 'PATCH'].includes(req.method) && /^(Multipart:|Unexpected end of form)/.test(error.message)) {
    return res.status(400).json({ error: '上傳內容不完整或格式有誤。' });
  }

  console.error(error);
  res.removeHeader('Content-Type');
  return res.status(500).json({ error: '伺服器處理失敗。' });
});

const backfill = new AbortController();
const server = app.listen(port, host, () => {
  console.log(`http://${host}:${server.address().port}`);
  void backfillTrackNumbers(library, backfill.signal, events.publish).catch(console.error);
  void backfillVideoCovers(library, backfill.signal, events.publish).catch(console.error);
  videoImports.startBackfill();
});
server.on('close', async () => {
  backfill.abort();
  await videoImports.stop();
  library.close();
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    void videoImports.stop();
    events.close();
    server.close();
  });
}
