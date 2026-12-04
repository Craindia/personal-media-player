import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { songsRouter } from './songs.js';
import { openLibrary } from './storage.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const storageDir = resolve(root, process.env.STORAGE_DIR || 'storage');
const host = process.argv.includes('--tailnet') ? '127.0.0.1' : process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const library = openLibrary(storageDir);
const app = express();

app.disable('x-powered-by');
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/songs', songsRouter(library));
app.use(express.static(resolve(root, 'apps/mobile/dist')));

app.use((req, res) => res.status(404).json({ error: '找不到 API。' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: '上傳欄位或檔案大小超出限制。', code: error.code });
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

  if (req.method === 'POST' && /^Multipart:|^Unexpected end of form/.test(error.message)) {
    return res.status(400).json({ error: '上傳內容不完整或格式有誤。' });
  }

  console.error(error);
  res.removeHeader('Content-Type');
  return res.status(500).json({ error: '伺服器處理失敗。' });
});

const server = app.listen(port, host, () => console.log(`http://${host}:${server.address().port}`));
server.on('close', () => library.close());
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close());
}
