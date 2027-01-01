import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const FILE = 'https://example.test/assets/voice/abc.mp3';
const SOUND = Uint8Array.from({ length: 10 }, (_, index) => index);

/** The worker with one voice cache and a network that counts its requests. */
async function startWorker({ isOnline = true } = {}) {
  const listeners = new Map();
  const stored = new Map();
  const network = [];
  const deleted = [];
  const context = vm.createContext({
    URL,
    Response,
    self: {
      location: { origin: 'https://example.test' },
      addEventListener: (name, callback) => listeners.set(name, callback),
      clients: { claim() {} },
    },
    fetch: async (url) => {
      network.push(url);
      return isOnline
        ? new Response(SOUND, { headers: { 'Content-Type': 'audio/mpeg' } })
        : new Response('', { status: 503 });
    },
    caches: {
      open: async (name) => ({
        match: async (url) => stored.get(`${name} ${url}`)?.clone(),
        put: async (url, response) => stored.set(`${name} ${url}`, response),
      }),
      keys: async () => ['llb1-cache-v1', 'llb1-voice-v0', 'llb1-voice-v1', 'other'],
      delete: async (key) => deleted.push(key),
    },
  });
  vm.runInContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), context);
  return {
    network,
    deleted,
    async request(range) {
      let answer;
      listeners.get('fetch')({
        request: {
          url: FILE,
          method: 'GET',
          mode: 'no-cors',
          destination: 'audio',
          headers: new Headers(range ? { range } : {}),
        },
        respondWith: (response) => (answer = response),
      });
      return answer;
    },
    async activate() {
      let done;
      listeners.get('activate')({ waitUntil: (promise) => (done = promise) });
      await done;
    },
  };
}

const bytes = async (response) => [...new Uint8Array(await response.arrayBuffer())];

test('a recording is fetched once and then comes from the cache, whole or in parts', async () => {
  const worker = await startWorker();
  const probe = await worker.request('bytes=0-1');
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get('Content-Range'), 'bytes 0-1/10');
  assert.deepEqual(await bytes(probe), [0, 1]);

  const rest = await worker.request('bytes=7-');
  assert.equal(rest.headers.get('Content-Range'), 'bytes 7-9/10');
  assert.deepEqual(await bytes(rest), [7, 8, 9]);

  const whole = await worker.request();
  assert.equal(whole.status, 200);
  assert.equal((await bytes(whole)).length, 10);
  assert.equal(worker.network.length, 1);
});

test('a failed download is not kept', async () => {
  const worker = await startWorker({ isOnline: false });
  assert.equal((await worker.request('bytes=0-1')).status, 503);
  await worker.request();
  assert.equal(worker.network.length, 2);
});

test('a new version of the site keeps the recordings and drops what is outdated', async () => {
  const worker = await startWorker();
  await worker.activate();
  assert.deepEqual(worker.deleted, ['llb1-cache-v1', 'llb1-voice-v0']);
});
