import { speechCacheKey, speechCache } from './speech-cache.js';
import { createTempo } from './speech-tempo.js';
import { requestSpeechAudio, speechError } from './tts-service.js';

const SAMPLE_RATE = 24000;
// 合并细碎网络包，首批约 120 ms，之后按 80 ms 入队。奇数边界保留到下一包。
export async function readSpeechStream({ text, language, config, signal, cache = speechCache, fetcher = fetch }, onSamples) {
  const key = cache && await speechCacheKey({ text, language, config });
  const hit = key && await cache.get(key).catch(() => null);
  signal.throwIfAborted();
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(60000)]);
  let stream;
  try {
    stream = hit ? hit.stream() : (await requestSpeechAudio(text, config, 1, timeout, fetcher, 'pcm')).body;
  } catch (error) { throw speechError(error, 'DeepSeek', signal, timeout); }
  const reader = stream.getReader();
  const chunks = [];
  let pending = new Uint8Array(0), bytes = 0, first = true;
  try {
    while (true) {
      const { value, done } = await reader.read().catch(error => { throw speechError(error, 'DeepSeek', signal, timeout); });
      signal.throwIfAborted();
      if (!done) {
        if (!hit && key) chunks.push(value);
        bytes += value.length;
        const joined = new Uint8Array(pending.length + value.length);
        joined.set(pending); joined.set(value, pending.length); pending = joined;
        if (pending.length < (first ? 5760 : 3840)) continue;
      } else if (!bytes || bytes % 2) throw new Error('DeepSeek 返回的语音不完整，请重试。');
      const pcm = new Int16Array(pending.buffer, 0, Math.floor(pending.length / 2));
      const samples = Float32Array.from(pcm, value => value / 32768);
      onSamples(samples, done, Boolean(hit));
      first = false;
      if (done) break;
      pending = pending.slice(pcm.byteLength);
    }
  } finally { reader.releaseLock(); }
  if (!hit && key && !signal.aborted) await cache.put(key, new Blob(chunks)).catch(() => {});
  return { cached: Boolean(hit), bytes };
}

// 每次朗读拥有独立的时钟，暂停会同时冻结已排队的音频。停止后网络和声音一起释放。
export function createSpeechStream(signal) {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  signal.addEventListener('abort', () => context.close().catch(() => {}), { once: true });
  let endTime = 0;
  async function play(job, pieces, notify) {
    await context.resume();
    let previous = Promise.resolve();
    for (const [index, text] of pieces.entries()) {
      signal.throwIfAborted();
      const tempo = createTempo(job.speed || 1);
      let last, started = false, ended;
      await readSpeechStream({ ...job, text, signal, cache: job.private ? null : speechCache }, (samples, final, cached) => {
        const output = tempo(samples, final);
        if (!output.length) return;
        const buffer = context.createBuffer(1, output.length, SAMPLE_RATE);
        buffer.copyToChannel(output, 0);
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(context.destination);
        endTime = Math.max(context.currentTime + 0.012, endTime);
        node.start(endTime);
        endTime += buffer.duration;
        if (last) last.onended = null;
        last = node;
        ended = new Promise(resolve => { node.onended = resolve; });
        if (!started) { started = true; notify({ index, cached, total: pieces.length }); }
      });
      // 流已收齐才准备下一段，最多排到正在播放的下一段。
      await previous;
      previous = ended;
    }
    await previous;
  }
  return { play, pause: () => context.suspend(), resume: () => context.resume() };
}
