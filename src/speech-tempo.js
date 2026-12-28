// DeepSeek 的 24 kHz 单声道 PCM。按 20 ms 步长重叠相加，改变时长而不改变音高。
// 在预期位置前后 10 ms 内匹配上一帧尾部，跨网络分包保留相位和剩余样本。
const HOP = 480, SEARCH = 240;
function match(input, target, tail) {
  let best = target, min = Infinity;
  for (let delta = 0; delta <= SEARCH; delta++) {
    for (const offset of delta ? [target - delta, target + delta] : [target]) {
      if (offset < 0) continue;
      let cost = 0;
      for (let k = 0; k < HOP && cost < min; k += 4) {
        const diff = input[offset + k] - tail[k];
        cost += diff * diff;
      }
      if (cost < min) { best = offset; min = cost; }
      if (!min) return best;
    }
  }
  return best;
}

export function createTempo(speed) {
  let pending = new Float32Array(0), tail, cursor = 0;
  return (samples, final = false) => {
    if (speed === 1) return samples;
    const input = new Float32Array(pending.length + samples.length);
    input.set(pending); input.set(samples, pending.length);
    const step = HOP * speed;
    const output = new Float32Array(Math.ceil(input.length / step + 2) * HOP);
    let length = 0;
    while (Math.round(cursor) + HOP * 2 + SEARCH <= input.length) {
      const offset = tail ? match(input, Math.round(cursor), tail) : 0;
      for (let k = 0; k < HOP; k++) {
        const a = k / HOP;
        output[length++] = tail ? tail[k] * (1 - a) + input[offset + k] * a : input[offset + k];
      }
      tail = input.slice(offset + HOP, offset + HOP * 2);
      cursor += step;
    }
    const keep = Math.max(0, Math.round(cursor) - SEARCH);
    pending = input.slice(keep); cursor -= keep;
    if (final) {
      const end = pending.subarray(Math.round(cursor));
      for (let k = 0; k < end.length; k++) {
        const a = k / HOP;
        output[length++] = tail && k < HOP ? tail[k] * (1 - a) + end[k] * a : end[k];
      }
    }
    return output.subarray(0, length);
  };
}
