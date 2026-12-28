import { synthesize, splitCloudSpeech } from './tts-service.js';
import { createSpeechStream } from './deepseek-stream.js';
// 最多预取下一段。停止会取消合成、释放 Blob URL，并隔离旧任务的媒体回调。
export function createAudioPlayer({ AudioClass = globalThis.Audio, urls = URL, generate = synthesize, notify = () => {} } = {}) {
  let generation = 0, controller, stream, audio, objectURL, active = { status: 'idle' };
  const publish = next => { active = { ...active, ...next }; notify({ ...active }); };
  function dispose() {
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    audio = null;
    if (objectURL) urls.revokeObjectURL(objectURL);
    objectURL = null;
  }
  function stop(message = '') {
    generation++; controller?.abort(); controller = null; stream = null; dispose();
    // playId 用于把结束事件送回原页面。key 只在按钮仍控制播放时保留。
    publish({ status: message ? 'error' : 'idle', key: null, message });
  }
  async function play(job) {
    stop(); const run = generation; controller = new AbortController();
    active = { status: 'loading', playId: job.playId, key: job.key, message: '', provider: job.config.id };
    notify({ ...active });
    // WAV 比压缩音频大，缩短每段以控制首段等待和内存占用。
    const { protocol } = job.config;
    const limit = { tencent: 140, deepseek: 200, zhipu: 200 }[protocol] || 900;
    const pieces = splitCloudSpeech(job.text, limit);
    const signal = controller.signal;
    const prepare = index => generate({ text: pieces[index], language: job.language, config: job.config, speed: job.speed, signal })
      .then(blob => ({ blob }), error => ({ error }));

    let acknowledged;
    const started = new Promise(resolve => { acknowledged = resolve; });
    async function loop() {
      try {
        if (protocol === 'deepseek' && globalThis.AudioContext) {
          stream = createSpeechStream(signal);
          signal.addEventListener('abort', () => acknowledged({ cancelled: true }), { once: true });
          await stream.play(job, pieces, info => {
            if (run !== generation) return;
            publish({ status: active.status === 'paused' ? 'paused' : 'speaking', ...info });
            acknowledged({ started: true, cached: info.cached });
          });
          if (run === generation) stop();
          return;
        }
        let next = prepare(0);
        for (let index = 0; index < pieces.length; index++) {
          const { blob, error } = await next;
          if (run !== generation) { acknowledged({ cancelled: true }); return; }
          if (error) throw error;
          if (index + 1 < pieces.length) next = prepare(index + 1);
          dispose(); objectURL = urls.createObjectURL(blob);
          const current = audio = new AudioClass(objectURL);
          if (protocol === 'deepseek' || protocol === 'tencent') current.playbackRate = job.speed || 1;
          const ended = new Promise((resolve, reject) => {
            current.addEventListener('ended', resolve, { once: true });
            current.addEventListener('error', () => reject(new Error('音频无法播放，请检查模型和音色配置。')), { once: true });
            signal.addEventListener('abort', resolve, { once: true });
          });
          await current.play();
          if (run !== generation) { acknowledged({ cancelled: true }); return; }
          publish({ status: 'speaking', index, total: pieces.length }); acknowledged({ started: true });
          await ended;
          if (run !== generation) return;
        }
        stop();
      } catch (error) {
        if (run !== generation) { acknowledged({ cancelled: true }); return; }
        const message = error.name === 'NotAllowedError' ? '浏览器未允许播放，请在设置中点击试听后重试。' : error.message || '语音播放未完成，请重试。';
        acknowledged({ error: message }); stop(message);
      }
    }
    loop();
    return started;
  }
  async function pause() {
    const run = generation;
    if (stream && ['speaking', 'paused'].includes(active.status)) {
      const pause = active.status === 'speaking';
      await (pause ? stream.pause() : stream.resume());
      if (run === generation) publish({ status: pause ? 'paused' : 'speaking' });
    } else if (active.status === 'speaking' && audio) { audio.pause(); publish({ status: 'paused' }); }
    else if (active.status === 'paused' && audio) { await audio.play(); if (run === generation) publish({ status: 'speaking' }); }
    return { ...active };
  }
  return { play, stop, pause, status: () => ({ ...active }) };
}
