import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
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
