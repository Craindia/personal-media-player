import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function prepareTransportVideo(input, output) {
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-nostdin', '-loglevel', 'error', '-filter_threads', '1',
    '-protocol_whitelist', 'file,pipe', '-f', 'mpegts', '-threads', '2', '-i', input,
    '-map', '0:V:0', '-map', '0:a:0?', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-threads', '2',
    '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', '-n', output,
  ], { windowsHide: true, timeout: 2 * 60 * 60 * 1000 });
}
