import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));

function startServer(storageDir, { host = '127.0.0.1', args = [] } = {}) {
  const child = spawn(process.execPath, [entry, ...args], {
    env: { ...process.env, HOST: host, PORT: '0', STORAGE_DIR: storageDir },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exit = once(child, 'exit');
  const address = Promise.race([
    once(child.stdout, 'data').then(([data]) => data.toString().trim()),
    exit.then(([code]) => { throw new Error(`Server exited with code ${code}`); }),
  ]);

  return {
    address,
    async stop() {
      child.kill();
      await exit;
    },
  };
}

test('tailnet mode binds loopback even with a different configured host', { timeout: 5000 }, async () => {
  const storage = await mkdtemp(join(tmpdir(), 'personal-media-tailnet-'));
  const server = startServer(storage, { host: '0.0.0.0', args: ['--tailnet'] });
  try {
    const url = new URL(await server.address);
    assert.equal(url.hostname, '127.0.0.1');
    const response = await fetch(new URL('/api/health', url));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  } finally {
    await server.stop();
    await rm(storage, { recursive: true, force: true });
  }
});

function mp3Fixture() {
  // MPEG-1 Layer III frames used to exercise metadata parsing and byte ranges.
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x64]);
  return Buffer.concat(Array.from({ length: 24 }, () => frame));
}

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWkQAAAAASUVORK5CYII=',
  'base64',
);

function id3Frame(id, payload) {
  const header = Buffer.alloc(10);
  header.write(id);
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

function taggedFixture(audio) {
  const body = Buffer.concat([
    id3Frame('TIT2', Buffer.from('\x00Tagged title')),
    id3Frame('TPE1', Buffer.from('\x00Test artist')),
    id3Frame('TALB', Buffer.from('\x00Test album')),
    id3Frame('APIC', Buffer.concat([Buffer.from('\x00image/png\x00\x03\x00'), png])),
  ]);
  const length = [21, 14, 7, 0].map((shift) => (body.length >> shift) & 0x7f);
  const header = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, ...length]);
  return Buffer.concat([header, body, audio]);
}

test('imports a batch, retains songs on restart, and serves requested ranges', { timeout: 15000 }, async () => {
  const storage = await mkdtemp(join(tmpdir(), 'personal-media-test-'));
  let server = startServer(storage);
  try {
    let url = await server.address;
    const audio = mp3Fixture();
    const form = new FormData();
    form.append('files', new Blob([audio], { type: 'audio/mpeg' }), '測試歌曲.mp3');
    form.append('files', new Blob(['invalid']), 'broken.mp3');
    form.append('files', new Blob([taggedFixture(audio)]), 'tagged.mp3');
    const upload = await fetch(url + '/api/songs/upload', { method: 'POST', body: form });
    assert.equal(upload.status, 201);
    const { results } = await upload.json();
    const { song } = results[0];
    assert.equal(song.title, '測試歌曲');
    assert.ok(song.duration > 0);
    assert.ok(results[1].error);
    const tagged = results[2].song;
    assert.equal(tagged.title, 'Tagged title');
    assert.equal(tagged.artist, 'Test artist');
    assert.equal(tagged.album, 'Test album');
    const cover = await fetch(url + tagged.coverUrl);
    assert.equal(cover.status, 200);
    assert.equal(cover.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await cover.arrayBuffer()), png);
    assert.deepEqual(await readdir(join(storage, 'uploads')), []);

    await server.stop();
    server = startServer(storage);
    url = await server.address;
    const search = await fetch(url + '/api/songs?q=' + encodeURIComponent('測試'));
    assert.deepEqual(await search.json(), [song]);
    const detail = await fetch(url + '/api/songs/' + song.id);
    assert.deepEqual(await detail.json(), song);

    const full = await fetch(url + song.streamUrl);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), audio);

    const partial = await fetch(url + song.streamUrl, { headers: { Range: 'bytes=2-9' } });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get('content-range'), `bytes 2-9/${audio.length}`);
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), audio.subarray(2, 10));

    const unsatisfiable = await fetch(url + song.streamUrl, {
      headers: { Range: `bytes=${audio.length}-` },
    });
    assert.equal(unsatisfiable.status, 416);
    assert.equal(unsatisfiable.headers.get('content-range'), `bytes */${audio.length}`);
    await unsatisfiable.json();
  } finally {
    await server.stop();
    await rm(storage, { recursive: true, force: true });
  }
});
