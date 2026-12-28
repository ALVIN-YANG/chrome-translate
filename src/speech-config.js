// 沿用已有存储键，保留本机声音、接口和凭据。
export const SPEECH_SETTINGS_KEY = 'selection-services-v1';
export const TTS_PRESETS = {
  system: { name: '系统声音', protocol: 'system', baseURL: '', model: '', voice: '', hint: '本机朗读，无需 Key' },
  deepseek: { name: 'DeepSeek', protocol: 'deepseek', baseURL: 'https://api.deepseek.com/v1', model: '', voice: 'stella', translationKey: 'DeepSeek', voices: { stella: '海星 · 女声', tide: '暗潮 · 男声' }, hint: '边合成边播放，其他语言沿用中文音色和语速。' },
  zhipu: {
    name: '智谱 GLM-TTS', protocol: 'zhipu', baseURL: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-tts', voice: 'tongtong',
    translationKey: '智谱', voices: { tongtong: '彤彤', chuichui: '锤锤', xiaochen: '小陈', jam: 'Jam', kazi: 'Kazi', douji: 'Douji', luodo: 'Luodo' },
    hint: '沿用智谱翻译 Key。语音合成可能收费，请在智谱控制台确认额度。',
  },
  tencent: {
    name: '腾讯云 · 精品音色', protocol: 'tencent', baseURL: 'https://tts.tencentcloudapi.com', model: '', voice: '101001',
    voices: { 101001: '智瑜 · 情感女声', 101004: '智云 · 通用男声', 101021: '智瑞 · 新闻男声', 101027: '智梅 · 通用女声' },
    hint: '可在腾讯云领取 800 万字符，每个账号限领一次，三个月有效。用完或到期后可能产生费用。',
  },
  minimax: { name: 'MiniMax', protocol: 'minimax', baseURL: 'https://api.minimaxi.com/v1', model: 'speech-2.8-turbo', voice: '', hint: '留空音色时按中英文选声音，也可填写自己的音色 ID' },
  openai: { name: 'OpenAI', protocol: 'openai', baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', voice: 'coral' },
  elevenlabs: { name: 'ElevenLabs', protocol: 'elevenlabs', baseURL: 'https://api.elevenlabs.io/v1', model: 'eleven_multilingual_v2', voice: '21m00Tcm4TlvDq8ikWAM' },
  siliconflow: { name: '硅基流动', protocol: 'openai', baseURL: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/CosyVoice2-0.5B', voice: 'FunAudioLLM/CosyVoice2-0.5B:alex', reuse: 'siliconflow' },
  custom: { name: '自定义语音', protocol: 'openai', baseURL: '', model: '', voice: '' },
};
export function defaultSpeechSettings() {
  const providers = {};
  for (const [id, { baseURL, model, protocol, voice }] of Object.entries(TTS_PRESETS)) {
    providers[id] = { key: '', baseURL, model, protocol, voice };
  }
  providers.tencent.secretId = '';
  return { tts: { provider: 'system', speed: 1, providers } };
}
function validSpeed(value, fallback) {
  return typeof value === 'number' && value >= 0.5 && value <= 2 ? value : fallback;
}
export function normalizeSpeechSettings(raw) {
  const result = defaultSpeechSettings();
  if (Object.hasOwn(TTS_PRESETS, raw?.tts?.provider)) result.tts.provider = raw.tts.provider;
  for (const [id, fields] of Object.entries(result.tts.providers)) {
    const { voices } = TTS_PRESETS[id];
    const saved = raw?.tts?.providers?.[id];
    // 内置音色只接受白名单值，禁止覆盖服务地址、协议和模型。
    if (voices) {
      if (typeof saved?.voice === 'string' && Object.hasOwn(voices, saved.voice)) fields.voice = saved.voice;
      if (id === 'tencent') {
        if (typeof saved?.secretId === 'string' && saved.secretId.length <= 512) fields.secretId = saved.secretId.trim();
        if (typeof saved?.key === 'string' && saved.key.length <= 4096) fields.key = saved.key.trim();
      }
      continue;
    }
    for (const field of Object.keys(fields)) {
      const value = saved?.[field];
      if (typeof value === 'string' && value.length <= (field === 'key' ? 4096 : 512)) fields[field] = value.trim();
    }
    if (!['openai', 'minimax', 'elevenlabs'].includes(fields.protocol) || id !== 'custom' && fields.protocol !== TTS_PRESETS[id].protocol) fields.protocol = TTS_PRESETS[id].protocol;
    if (id !== 'custom') {
      if (!fields.model) fields.model = TTS_PRESETS[id].model;
      if (!fields.baseURL) fields.baseURL = TTS_PRESETS[id].baseURL;
    }
  }
  // 旧版 MiniMax 声音可沿用模型 Key；复制到声音配置，避免升级后丢失朗读权限。
  const legacyKey = raw?.llm?.providers?.minimax?.key;
  if (!result.tts.providers.minimax.key && typeof legacyKey === 'string' && legacyKey.length <= 4096) result.tts.providers.minimax.key = legacyKey.trim();
  result.tts.speed = validSpeed(raw?.tts?.speed, 1);
  // 旧版只有一种音色和全局语速。首次读取时两种语言都继承原值，之后各自保存。
  const deepseek = result.tts.providers.deepseek, saved = raw?.tts?.providers?.deepseek;
  deepseek.speed = validSpeed(saved?.speed, result.tts.speed);
  deepseek.enVoice = typeof saved?.enVoice === 'string' && Object.hasOwn(TTS_PRESETS.deepseek.voices, saved.enVoice) ? saved.enVoice : deepseek.voice;
  deepseek.enSpeed = validSpeed(saved?.enSpeed, deepseek.speed);
  return result;
}
export function validateServiceURL(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('请填写完整的 API 地址。'); }
  if (url.protocol === 'http:' && url.hostname === '[::1]') throw new Error('本机 HTTP 服务请使用 localhost 或 127.0.0.1。');
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || !(url.protocol === 'https:' || url.protocol === 'http:' && local)) throw new Error('服务地址需使用 HTTPS；只有本机服务可以使用 HTTP。地址不能包含账户、查询参数或片段。');
  return url.href.replace(/\/+$/, '');
}
export function selectedSpeechService(settings, translationSettings = {}, language) {
  const id = settings.tts.provider;
  const config = { ...settings.tts.providers[id] };
  const preset = TTS_PRESETS[id];
  if (preset.translationKey) {
    const key = translationSettings.providers?.[id]?.key;
    if (!key) throw new Error(`请先在翻译设置中保存 ${preset.translationKey} API Key。`);
    if (id === 'deepseek') {
      const english = language === 'en';
      const voice = english && config.enVoice || config.voice;
      const speed = english && config.enSpeed || config.speed || settings.tts.speed;
      return { id, ...preset, voice, speed, key };
    }
    return { id, ...preset, voice: config.voice, key };
  }
  if (id === 'tencent') {
    if (!config.secretId || !config.key) throw new Error('请填写腾讯云 SecretId 和 SecretKey。');
    return { id, ...preset, voice: config.voice, secretId: config.secretId, key: config.key };
  }
  if (!config.key && TTS_PRESETS[id].reuse) config.key = translationSettings.providers?.[TTS_PRESETS[id].reuse]?.key || '';
  if (config.protocol === 'system') return { id, name: TTS_PRESETS[id].name, ...config };
  config.baseURL = validateServiceURL(config.baseURL);
  if (!config.model || config.protocol !== 'minimax' && !config.voice) throw new Error('请配置模型和音色后再试。');
  if (!config.key && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.baseURL).hostname)) throw new Error(`请先在声音设置中填写${TTS_PRESETS[id].name}的 API Key。`);
  return { id, name: TTS_PRESETS[id].name, ...config };
}
export function publicSpeechSettings(settings, translationSettings = {}) {
  const provider = settings.tts.provider;
  let configured = true;
  try { selectedSpeechService(settings, translationSettings); } catch { configured = false; }
  const speed = provider === 'deepseek' ? settings.tts.providers.deepseek.speed : settings.tts.speed;
  return { provider, name: TTS_PRESETS[provider].name, configured, speed: speed ?? settings.tts.speed };
}
export async function loadSpeechSettings() {
  const data = await chrome.storage.local.get(SPEECH_SETTINGS_KEY);
  return normalizeSpeechSettings(data[SPEECH_SETTINGS_KEY]);
}
export async function saveSpeechSettings(settings, translation) {
  const result = normalizeSpeechSettings(settings);
  const config = result.tts.providers[result.tts.provider];
  if (TTS_PRESETS[result.tts.provider].voices) selectedSpeechService(result, translation);
  else if (config.protocol !== 'system') config.baseURL = validateServiceURL(config.baseURL);
  await chrome.storage.local.set({ [SPEECH_SETTINGS_KEY]: result });
  return result;
}
