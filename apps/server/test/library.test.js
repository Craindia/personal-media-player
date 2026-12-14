import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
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

function taggedFixture(audio, track = '2/12') {
  const body = Buffer.concat([
    id3Frame('TIT2', Buffer.from('\x00Tagged title')),
    id3Frame('TPE1', Buffer.from('\x00Test artist')),
    id3Frame('TALB', Buffer.from('\x00Test album')),
    id3Frame('TRCK', Buffer.from('\x00' + track)),
    id3Frame('TPOS', Buffer.from('\x001/2')),
    id3Frame('APIC', Buffer.concat([Buffer.from('\x00image/png\x00\x03\x00'), png])),
  ]);
  const length = [21, 14, 7, 0].map((shift) => (body.length >> shift) & 0x7f);
  const header = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, ...length]);
  return Buffer.concat([header, body, audio]);
}

function wavFixture() {
  const chunk = (name, data) => {
    const header = Buffer.alloc(8);
    header.write(name);
    header.writeUInt32LE(data.length, 4);
    return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
  };
  const pcm = Buffer.from('01000100401f0000803e000002001000', 'hex');
  return chunk('RIFF', Buffer.concat([
    Buffer.from('WAVE'), chunk('fmt ', pcm), chunk('data', Buffer.alloc(1600)),
    chunk('id3 ', taggedFixture(Buffer.alloc(0))),
  ]));
}

function flacFixture() {
  // 100 ms of mono silence encoded with FFmpeg, with metadata blocks replaced below.
  const silent = Buffer.from('ZkxhQwAAACIDIAMgAAANAAANAfQA8AAAAyBq0A9H2K1PEgBbIrLKpI94hAAALAwAAABMYXZmNjMuMS4xMDIBAAAAFAAAAGVuY29kZXI9TGF2ZjYzLjEuMTAy//h0CAADH/cAAABK+A==', 'base64');
  const number = (value, bigEndian = false) => {
    const bytes = Buffer.alloc(4);
    if (bigEndian) bytes.writeUInt32BE(value);
    else bytes.writeUInt32LE(value);
    return bytes;
  };
  const field = (value, bigEndian) => {
    const bytes = Buffer.from(value);
    return Buffer.concat([number(bytes.length, bigEndian), bytes]);
  };
  const tags = ['TITLE=測試曲名', 'ARTIST=演出者甲', 'ARTIST=演出者乙', 'ALBUM=測試專輯', 'TRACKNUMBER=2', 'DISCNUMBER=1'];
  const comments = Buffer.concat([field('test'), number(tags.length), ...tags.map((tag) => field(tag))]);
  const picture = Buffer.concat([
    number(3, true), field('image/png', true), field('', true),
    number(1, true), number(1, true), number(32, true), number(0, true), field(png, true),
  ]);
  const block = (type, data) => {
    const header = number(data.length, true);
    header[0] = type;
    return Buffer.concat([header, data]);
  };
  const commentOffset = 8 + silent.readUIntBE(5, 3);
  const audioOffset = commentOffset + 4 + silent.readUIntBE(commentOffset + 1, 3);
  return Buffer.concat([silent.subarray(0, commentOffset), block(4, comments), block(0x86, picture), silent.subarray(audioOffset)]);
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
    form.append('files', new Blob([taggedFixture(audio, '0/12')]), 'track-zero.mp3');
    const upload = await fetch(url + '/api/songs/upload', { method: 'POST', body: form });
    assert.equal(upload.status, 201);
    const { results } = await upload.json();
    const { song } = results[0];
    assert.equal(song.title, '測試歌曲');
    assert.ok(song.duration > 0);
    assert.equal(song.trackNumber, null);
    assert.ok(results[1].error);
    const tagged = results[2].song;
    assert.equal(tagged.title, 'Tagged title');
    assert.equal(tagged.trackNumber, 2);
    assert.equal(tagged.discNumber, 1);
    assert.equal(results[3].song.trackNumber, 0);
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

test('imports tagged WAV, FLAC, MP4 and M4V, validates formats, and streams the original bytes', { timeout: 15000 }, async () => {
  const storage = await mkdtemp(join(tmpdir(), 'personal-media-formats-'));
  let server = startServer(storage);
  try {
    let url = await server.address;
    const taggedVideo = {
      name: 'tagged.MP4',
      bytes: await readFile(new URL('./fixtures/tagged.mp4', import.meta.url)),
      cover: await readFile(new URL('../../mobile/public/icons/music-192.png', import.meta.url)),
      mime: 'video/mp4', title: 'MP4 test title', artist: 'MP4 test artist', album: 'MP4 test album',
    };
    const m4v = Buffer.from(taggedVideo.bytes);
    m4v.write('M4V ', 8, 'ascii'); // Major brand of the fixture's ftyp box.
    const fixtures = [
      { name: 'tagged.WAV', bytes: wavFixture(), mime: 'audio/wav', title: 'Tagged title', artist: 'Test artist', album: 'Test album' },
      { name: 'tagged.flac', bytes: flacFixture(), mime: 'audio/flac', title: '測試曲名', artist: '演出者甲、演出者乙', album: '測試專輯' },
      taggedVideo,
      { ...taggedVideo, name: 'tagged.M4V', bytes: m4v },
    ];
    const form = new FormData();
    for (const { name, bytes } of fixtures) form.append('files', new Blob([bytes]), name);
    form.append('files', new Blob([fixtures[0].bytes]), 'wrong.flac');
    form.append('files', new Blob([fixtures[1].bytes]), 'unsupported.ogg');
    form.append('files', new Blob([fixtures[0].bytes]), 'wrong.mp4');
    form.append('files', new Blob([fixtures[0].bytes]), 'wrong.m4v');
    const silentVideo = await readFile(new URL('./fixtures/no-audio.mp4', import.meta.url));
    form.append('files', new Blob([silentVideo]), 'no-audio.mp4');
    const upload = await fetch(url + '/api/songs/upload', { method: 'POST', body: form });
    assert.equal(upload.status, 201);
    const { results } = await upload.json();
    assert.equal(results.length, 9);
    for (const result of results.slice(fixtures.length, -1)) assert.ok(result.error);
    const silent = results.at(-1).song;
    assert.equal(silent.mediaType, 'video');
    if (spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-version']).status === 0) {
      assert.ok(silent.coverUrl);
      const frame = await fetch(url + silent.coverUrl);
      assert.equal(frame.status, 200);
      assert.equal(frame.headers.get('content-type'), 'image/jpeg');
      assert.equal(Buffer.from(await frame.arrayBuffer()).readUInt16BE(0), 0xffd8);
    }
    const silentStream = await fetch(url + silent.streamUrl);
    assert.equal(silentStream.headers.get('content-type'), 'video/mp4');
    assert.deepEqual(Buffer.from(await silentStream.arrayBuffer()), silentVideo);
    assert.deepEqual(await readdir(join(storage, 'uploads')), []);

    await server.stop();
    server = startServer(storage);
    url = await server.address;
    for (const [index, fixture] of fixtures.entries()) {
      const song = results[index].song;
      assert.ok(song, JSON.stringify(results[index]));
      assert.equal(song.title, fixture.title);
      assert.equal(song.artist, fixture.artist);
      assert.equal(song.album, fixture.album);
      assert.equal(song.trackNumber, 2);
      assert.equal(song.discNumber, 1);
      assert.equal(song.mediaType, fixture.mime.startsWith('video/') ? 'video' : 'audio');
      const saved = await fetch(url + '/api/songs/' + song.id);
      assert.deepEqual(await saved.json(), song);
      const cover = await fetch(url + song.coverUrl);
      assert.equal(cover.headers.get('content-type'), 'image/png');
      assert.deepEqual(Buffer.from(await cover.arrayBuffer()), fixture.cover ?? png);

      const full = await fetch(url + song.streamUrl);
      assert.equal(full.status, 200);
      assert.equal(full.headers.get('content-type'), fixture.mime);
      assert.deepEqual(Buffer.from(await full.arrayBuffer()), fixture.bytes);
      const partial = await fetch(url + song.streamUrl, { headers: { Range: 'bytes=2-9' } });
      assert.equal(partial.status, 206);
      assert.equal(partial.headers.get('content-range'), `bytes 2-9/${fixture.bytes.length}`);
      assert.deepEqual(Buffer.from(await partial.arrayBuffer()), fixture.bytes.subarray(2, 10));
      const invalid = await fetch(url + song.streamUrl, { headers: { Range: `bytes=${fixture.bytes.length}-` } });
      assert.equal(invalid.status, 416);
      await invalid.json();
    }
    const search = await fetch(url + '/api/songs?q=' + encodeURIComponent('演出者乙'));
    assert.deepEqual(await search.json(), [results[1].song]);
  } finally {
    await server.stop();
    await rm(storage, { recursive: true, force: true });
  }
});
