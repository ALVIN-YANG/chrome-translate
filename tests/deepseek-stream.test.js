import assert from 'node:assert/strict';
import test from 'node:test';
import { readSpeechStream } from '../src/deepseek-stream.js';
import { createTempo } from '../src/speech-tempo.js';

const job = () => ({
  text: 'Epoch', language: 'en', config: { protocol: 'deepseek', voice: 'stella', key: 'fixture' },
  signal: new AbortController().signal,
});
const response = body => new Response(body, { headers: { 'Content-Type': 'audio/pcm' } });

test('首包能在网络结束前播放，跨包半个采样不丢失，完成后才缓存，改语速不再请求', async () => {
  let controller, requests = 0, ready;
  const first = new Promise(resolve => { ready = resolve; });
  const cache = new Map();
  const args = {
    ...job(), cache: {
      async get(key) { return cache.get(String(new Uint8Array(key))); },
      async put(key, blob) { cache.set(String(new Uint8Array(key)), blob); },
    },
    fetcher: async (url, options) => {
      requests++;
      assert.equal(url, 'https://api.deepseek.com/v1/tools/tts');
      assert.equal(JSON.parse(options.body).format, 'pcm');
      return response(new ReadableStream({ start(c) { controller = c; c.enqueue(new Uint8Array(6001).fill(1)); } }));
    },
  };
  const received = [];
  const run = readSpeechStream(args, chunk => { received.push(...chunk); ready(); });
  await first;
  assert.equal(cache.size, 0);
  assert.equal(received.length, 3000);
  controller.enqueue(new Uint8Array([2])); controller.close();
  await run;
  assert.equal(received.at(-1), 513 / 32768);
  const replay = [];
  assert((await readSpeechStream({ ...args, speed: 0.8 }, chunk => replay.push(...chunk))).cached);
  assert.equal(requests, 1);
  assert.deepEqual(received, replay);
  assert.equal(cache.size, 1);
});

test('网络断开、取消和无效 PCM 不写入缓存，也不泄露服务返回值', async () => {
  const store = { async get() {}, async put() { throw Error('unexpected write'); } };
  let writes = 0;
  for (const data of [new Uint8Array(1), new Uint8Array(), new ReadableStream({ start(c) { c.error(Error('fixture')); } })]) {
    await assert.rejects(readSpeechStream({ ...job(), cache: { ...store, async put() { writes++; } }, fetcher: async () => response(data) }, () => {}), /不完整|未完成/);
  }
  const stop = new AbortController();
  await assert.rejects(readSpeechStream({ ...job(), signal: stop.signal, cache: store, fetcher: async () => response(new Uint8Array(7000)) }, () => stop.abort()), /abort/i);
  assert.equal(writes, 0);
});

test('变速不改变基频，任意网络分包与一次性变速一致', () => {
  const input = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(2 * Math.PI * i / 100));
  for (const speed of [0.5, 0.9, 1, 1.3, 2]) {
    const tempo = createTempo(speed);
    const output = [];
    for (let offset = 0; offset < input.length; offset += 1729) output.push(...tempo(input.subarray(offset, offset + 1729)));
    output.push(...tempo(new Float32Array(), true));
    assert.deepEqual(Float32Array.from(output), createTempo(speed)(input, true));
    assert(Math.abs(output.length - input.length / speed) < 1200);
    const crossings = output.filter((x, i) => x > 0 && output[i - 1] <= 0).length;
    assert(Math.abs(crossings * 24000 / output.length - 240) < 3);
  }
});
