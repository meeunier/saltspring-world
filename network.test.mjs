import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { modelResponse } from './network/transfer.mjs';
import { skyline } from './overview/relief.mjs';
import { decodeGrid } from './terrain/grid.ts';
import { constrained } from './network/connection.ts';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const immediate = async () => {};
const model = new Request('https://example.test/boat.glb');

test('the opening ridge keeps the original heights along the Ganges boundary', () => {
  const file = readFileSync('island/relief.bin');
  const reduced = skyline(file);
  assert.ok(reduced.length < 15000);
  const unpack = (bytes) => decodeGrid(Uint8Array.from(gunzipSync(bytes)).buffer);
  const full = unpack(file),
    first = unpack(reduced);
  for (const edge of [-4880, -4840, 4840, 4880]) assert.ok(first.axis.includes(edge));
  for (let i = 0; i < first.n; i++) {
    const x = full.axis.indexOf(first.axis[i]);
    for (let j = 0; j < first.n; j++) {
      const z = full.axis.indexOf(first.axis[j]);
      assert.equal(first.heights[j * first.n + i], full.heights[z * full.n + x]);
    }
  }
});

test('a severed Fulford download resumes at the exact byte and decodes to the shipped file', async (t) => {
  const bytes = readFileSync('fulford/fulford.glb');
  const split = Math.floor(bytes.length * 0.8);
  const requests = [];
  const server = createServer((req, res) => {
    requests.push([req.headers.range, req.headers['if-range']]);
    res.setHeader('ETag', '"v1"');
    if (requests.length === 1) {
      res.setHeader('Content-Length', bytes.length);
      res.write(bytes.subarray(0, split), () => setTimeout(() => res.destroy(), 75));
    } else {
      const from = Number(/^bytes=(\d+)-$/.exec(req.headers.range)?.[1] ?? 0);
      res.writeHead(206, { 'Content-Range': `bytes ${from}-${bytes.length - 1}/${bytes.length}` });
      res.end(bytes.subarray(from));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const request = new Request('http://127.0.0.1:' + server.address().port + '/fulford.glb');
  const response = await modelResponse(request, hash(bytes), fetch, immediate);
  assert.equal(response.status, 200);
  assert.deepEqual(requests, [
    [undefined, undefined],
    [`bytes=${split}-`, '"v1"'],
  ]);
  assert.equal(hash(Buffer.from(await response.arrayBuffer())), hash(bytes));
});

function partial(extra = {}) {
  return new Response('ab', { headers: { 'Content-Length': 4, etag: '"1"', ...extra } });
}

test('a changed or malformed range starts a clean download', async () => {
  for (const mismatch of [
    { etag: '"2"' },
    { 'Content-Range': 'bytes 0-1/4' },
    { 'Content-Encoding': 'gzip' },
  ]) {
    const requests = [];
    const response = await modelResponse(
      model,
      undefined,
      async (_, { headers }) => {
        requests.push(headers.get('range'));
        if (requests.length === 1) return partial();
        if (requests.length === 2)
          return new Response('cd', {
            status: 206,
            headers: { etag: '"1"', 'Content-Range': 'bytes 2-3/4', ...mismatch },
          });
        return new Response('wxyz');
      },
      immediate,
    );
    assert.equal(await response.text(), 'wxyz');
    assert.deepEqual(requests, [null, 'bytes=2-', null]);
  }
});

test('on weak validators only a verified reconstruction is accepted', async () => {
  const requests = [];
  const response = await modelResponse(
    model,
    hash('abcd'),
    async (_, { headers }) => {
      requests.push([headers.get('range'), headers.get('if-range')]);
      if (requests.length === 1) return partial({ etag: 'W/"1"' });
      if (requests.length === 2)
        return new Response('xy', { status: 206, headers: { 'Content-Range': 'bytes 2-3/4' } });
      return new Response('abcd');
    },
    immediate,
  );
  assert.deepEqual(requests, [
    [null, null],
    ['bytes=2-', null],
    [null, null],
  ]);
  assert.equal(await response.text(), 'abcd');
});

test('a server ignoring Range replaces the prefix, and a missing model never retries', async () => {
  let calls = 0;
  const response = await modelResponse(
    model,
    undefined,
    async () => (++calls === 1 ? partial() : new Response('abcd')),
    immediate,
  );
  assert.equal(await response.text(), 'abcd');
  assert.equal(calls, 2);
  const missing = await modelResponse(
    model,
    undefined,
    async () => {
      calls++;
      return new Response(null, { status: 404 });
    },
    immediate,
  );
  assert.equal(missing.status, 404);
  assert.equal(calls, 3);
});

test('corrupt downloads and temporary server failures stop after four attempts', async () => {
  let calls = 0;
  await assert.rejects(
    modelResponse(
      model,
      hash('abcd'),
      async () => (++calls === 1 ? new Response(null, { status: 503 }) : new Response('bad')),
      immediate,
    ),
    /revision/,
  );
  assert.equal(calls, 4);
});

test('the worker stops a boat transfer only when the last tab leaves, and allows immediate reselection', async () => {
  const { runInNewContext } = await import('node:vm');
  const events = {};
  const downloads = [];
  const url = new URL(model.url);
  runInNewContext(readFileSync('network/worker.mjs', 'utf8'), {
    self: {
      location: url,
      addEventListener(type, handle) {
        events[type] = handle;
      },
    },
    revision: 'test',
    paths: [url.pathname],
    digests: {},
    caches: { open: async () => null },
    URL,
    Request,
    Headers,
    AbortController,
    modelResponse(request) {
      const transfer = Promise.withResolvers();
      downloads.push({ request, ...transfer });
      request.signal.addEventListener('abort', () => transfer.reject(request.signal.reason));
      return transfer.promise;
    },
  });
  function load(clientId, id) {
    let response;
    events.fetch({
      clientId,
      request: new Request(url, { headers: { 'X-Boat-Request': id } }),
      respondWith(result) {
        response = result;
      },
    });
    return response;
  }
  const stop = (id, cancelBoat) => events.message({ source: { id }, data: { cancelBoat } });
  const first = load('a', '1');
  const second = load('b', '1');
  const cancelled = Promise.allSettled([first, second]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].request.headers.has('X-Boat-Request'), false);
  stop('a', '1');
  assert.equal(downloads[0].request.signal.aborted, false);
  stop('b', '1');
  assert.equal(downloads[0].request.signal.aborted, true);
  const again = load('a', '2');
  assert.ok((await cancelled).every((result) => result.status === 'rejected'));
  const shared = load('b', '2');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(downloads.length, 2);
  stop('a', '1');
  assert.equal(downloads[1].request.signal.aborted, false);
  downloads[1].resolve(new Response('complete'));
  assert.equal(await (await again).text(), 'complete');
  assert.equal(await (await shared).text(), 'complete');
});

test('a first guess of 3g keeps the opening picture, but data saving does not', t => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', saved));
  const on = connection => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, connection } });
  on({ effectiveType: '3g', downlink: 1.4 });
  assert.equal(constrained(0.4), true);
  assert.equal(constrained(0.4, false), false);
  for (const slow of [{ saveData: true }, { effectiveType: '2g' }, { effectiveType: '3g', downlink: 0.3 }]) {
    on(slow);
    assert.equal(constrained(0.4, false), true);
  }
});
