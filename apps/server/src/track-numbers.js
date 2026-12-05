import { join } from 'node:path';
import { parseFile } from 'music-metadata';

const positiveNumber = (value) => Number.isSafeInteger(value) && value > 0 ? value : null;
const nativeTrackIds = new Set(['TRCK', 'TRK', 'TRACKNUMBER', 'TRACK', 'ITRK', 'IPRT']);

export function trackNumbers({ common, native }) {
  // music-metadata normalizes an explicit zero to null, so check the original tag.
  let track = common.track?.no === 0 ? 0 : positiveNumber(common.track?.no);
  if (track === null && Object.values(native).some((tags) => tags.some(({ id, value }) =>
    nativeTrackIds.has(id.toUpperCase()) && /^0+\s*(?:\/\s*\d+)?$/.test(String(value).trim()),
  ))) track = 0;
  return { track, disc: positiveNumber(common.disk?.no) };
}

export async function backfillTrackNumbers(library, signal, notifyChange) {
  let changed = false;
  for (const song of library.songsWithoutTrackScan.all()) {
    if (signal.aborted) return;
    let numbers;
    try {
      numbers = trackNumbers(await parseFile(join(library.music, song.audio_file), { skipCovers: true }));
    } catch {
      continue;
    }
    if (signal.aborted) return;
    const { changes } = library.saveTrackNumbers.run(numbers.track, numbers.disc, song.id);
    if (changes && numbers.track !== null) changed = true;
  }
  if (changed) notifyChange();
}
