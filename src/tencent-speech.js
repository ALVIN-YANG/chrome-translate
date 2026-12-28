import { TTS_PRESETS } from './speech-config.js';
import { serviceFetch } from './service-fetch.js';

const endpoint = new URL(TTS_PRESETS.tencent.baseURL);
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const hash = async text => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
async function sign(key, text) {
  const hmac = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', hmac, encoder.encode(text));
}

// 腾讯云 API 3.0 要求对实际发送的 JSON 字节签名。日期与请求时间均为 UTC。
async function signedHeaders({ secretId, key }, body) {
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const scope = `${date}/tts/tc3_request`;
  const type = 'application/json; charset=utf-8';
  const action = 'TextToVoice';
  const headers = `content-type:${type}\nhost:${endpoint.host}\nx-tc-action:${action.toLowerCase()}\n`;
  const names = 'content-type;host;x-tc-action';
  const request = ['POST', '/', '', headers, names, await hash(body)].join('\n');
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${scope}\n${await hash(request)}`;
  const dateKey = await sign(encoder.encode('TC3' + key), date);
  const signingKey = await sign(await sign(dateKey, 'tts'), 'tc3_request');
  const signature = hex(await sign(signingKey, stringToSign));
  return {
    'Content-Type': type, 'X-TC-Action': action, 'X-TC-Version': '2019-08-23', 'X-TC-Timestamp': String(timestamp),
    Authorization: `TC3-HMAC-SHA256 Credential=${secretId}/${scope}, SignedHeaders=${names}, Signature=${signature}`,
  };
}

// 只返回本地文案。腾讯云在 HTTP 200 中也可能返回业务错误。
export class TencentSpeechError extends Error {}
function explain(code) {
  if (/AppIdNotRegistered|ServerNotOpen/.test(code)) return '请先在腾讯云控制台开通语音合成服务。';
  if (/NoFreeAccount|PkgExhausted|AccountArrears/.test(code)) return '腾讯云语音额度不足，请检查资源包有效期和余额。';
  if (/AuthFailure|Authorization|UnauthorizedOperation/.test(code)) return '腾讯云授权失败，请检查 SecretId、SecretKey 和语音合成权限。';
  if (/LimitExceeded|AccessLimit|ExceedMaxLimit/.test(code)) return '腾讯云请求过于频繁，请稍后重试。';
  if (/InvalidText|TextTooLong/.test(code)) return '腾讯云无法朗读这段文字，请检查内容后重试。';
  return '腾讯云语音合成失败，请检查服务状态和账号权限。';
}

export async function tencentSpeech(text, language, config, signal, fetcher, limit) {
  if (!['zh', 'en'].includes(language)) throw new TencentSpeechError('腾讯云当前提供中文和英文音色，其他语种请切换声音服务。');
  const english = language === 'en';
  const body = JSON.stringify({
    Text: text, SessionId: crypto.randomUUID(), ModelType: 1, Codec: 'wav', SampleRate: 16000,
    VoiceType: english ? 101050 : Number(config.voice), PrimaryLanguage: english ? 2 : 1,
  });
  const guarded = serviceFetch(endpoint.href, fetcher, { maxBytes: limit * 2 });
  const headers = await signedHeaders(config, body);
  signal.throwIfAborted();
  const response = await guarded(endpoint.href, { method: 'POST', headers, body, signal });
  if (!response.ok) throw Object.assign(new Error(), { status: response.status });
  const result = (await response.json())?.Response;
  if (result?.Error) throw new TencentSpeechError(explain(result.Error.Code));
  if (typeof result?.Audio !== 'string' || result.Audio.length > Math.ceil(limit / 3) * 4) throw new Error('音频格式无效。');
  const raw = atob(result.Audio);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}
