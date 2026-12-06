import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { coverExtensions } from './import-song.js';

export const maxCoverMiB = 10;

export async function newCoverFilename(buffer) {
  const type = await fileTypeFromBuffer(buffer).catch(() => null);
  const extension = coverExtensions.get(type?.mime);
  return extension ? randomUUID() + extension : null;
}

export function writeCover(library, name, buffer) {
  return writeFile(join(library.covers, name), buffer, { flag: 'wx' });
}

export async function removeCover(library, name) {
  if (name) await rm(join(library.covers, name), { force: true }).catch(console.error);
}

export async function sendArtwork(library, cover, req, res) {
  if (!cover) return res.sendStatus(404);
  const image = await sharp(join(library.covers, cover), { limitInputPixels: 25_000_000 })
    .autoOrient()
    .resize(512, 512, { fit: 'cover' })
    .flatten({ background: '#141513' })
    .jpeg({ quality: 88 })
    .toBuffer()
    .catch(() => null);
  if (!image) return res.sendStatus(404);
  res.set('Cache-Control', req.query.v === cover ? 'private, max-age=86400' : 'no-cache');
  res.type('image/jpeg').send(image);
}
