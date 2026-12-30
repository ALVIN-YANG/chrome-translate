import { bindProviderSettings } from './provider-settings.js';
import { renderAlternatives as renderTermView } from './term-view.js';
import { showPronunciation } from './pronunciation-view.js';
import { TranslationController } from './controller.js';
import { PROVIDERS, isConfigured, translate } from './providers.js';
import { LANGUAGES, detectLanguage, normalizeLanguage, resolveDirection } from './language.js';
import { defaultSettings, isExtension, loadSettings, updateSettings } from './settings.js';
import { buildTermEntries, resolveInputMode } from './terms.js';
import { loadWorkspace, matchesWorkspace, saveWorkspace } from './workspace.js';
import { UnifiedSpeech } from './unified-speech.js';

const $ = id => document.getElementById(id);
const input = $('source-text');
const result = $('result-text');
// 主界面和设置使用同一服务列表，新增服务时不会遗漏其中一个入口。
for (const [id, provider] of Object.entries(PROVIDERS)) {
  const button = document.createElement('button');
  button.type = 'button'; button.dataset.provider = id; button.disabled = true;
  button.textContent = provider.name;
  button.setAttribute('aria-pressed', String(id === 'microsoft'));
  document.querySelector('.provider-tabs').append(button);
  const option = document.createElement('option');
  option.value = id; option.textContent = provider.name;
  $('settings-provider').append(option);
}
let settings = defaultSettings();
let ready = false;
let composing = false;
let currentDirection;
let toastTimer;
let copyVersion = 0;
let currentMode = 'text';
let persistQueue = Promise.resolve();
let displayed = null;
let undoWorkspace;
let undoTimer;
let leaving = false;
const verified = new Map();
const speech = new UnifiedSpeech(renderSpeech);

function markVerified(provider, config) { verified.set(provider, JSON.stringify(config)); }
function isVerified(provider, config) { return verified.get(provider) === JSON.stringify(config); }
function notice(message) { $('page-notice').textContent = message; $('page-notice').hidden = !message; }
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').querySelector('span').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2400);
}
function persist(patch) {
  const snapshot = structuredClone(patch);
  persistQueue = persistQueue.catch(() => {}).then(() => updateSettings(snapshot));
  return persistQueue;
}

// 根据实际按钮尺寸移动选中背景，兼容字号缩放和窄窗口换行。
const tabs = document.querySelector('.provider-tabs');
function alignProviderLens() {
  const item = tabs.querySelector('[aria-pressed="true"]');
  tabs.style.setProperty('--lens-x', item.offsetLeft + 'px');
  tabs.style.setProperty('--lens-y', item.offsetTop + 'px');
  tabs.style.setProperty('--lens-width', item.offsetWidth + 'px');
  tabs.style.setProperty('--lens-height', item.offsetHeight + 'px');
}
new ResizeObserver(alignProviderLens).observe(tabs);

function renderProvider() {
  const provider = PROVIDERS[settings.provider];
  for (const button of document.querySelectorAll('[data-provider]')) {
    button.setAttribute('aria-pressed', String(button.dataset.provider === settings.provider));
  }
  alignProviderLens();
  $('provider-badge').textContent = provider.badge;
  const configured = isConfigured(settings.provider, settings.providers[settings.provider]);
  $('config-shortcut').dataset.ready = String(configured);
  $('config-label').textContent = isVerified(settings.provider, settings.providers[settings.provider]) ? '已连接' : !provider.fields.length ? '无需配置' : configured ? '已配置' : '未配置';
  $('config-shortcut').setAttribute('aria-label', provider.fields.length ? `配置${provider.name}` : `${provider.name}服务信息`);
}

function updateDirection() {
  const source = $('source-language').value;
  const target = $('target-language').value;
  currentDirection = resolveDirection(input.value, source, target);
  renderSourceLanguage();
  const automaticTarget = resolveDirection(input.value, source).to;
  $('target-language').options[0].textContent = `${LANGUAGES[automaticTarget].label}（自动）`;
  $('direction-title').textContent = target === 'auto' ? '自动翻译' : `译为${LANGUAGES[target].name}`;
  $('direction-description').textContent = source !== 'auto' ? `原文按${LANGUAGES[source].name}翻译，词语与句段自动判断` : target === 'auto' ? '中文默认译为英文，其他语言默认译为中文' : '原文自动识别，词语与句段自动判断';
  const count = Array.from(input.value).length;
  $('character-count').textContent = `${count.toLocaleString('en-US')} / 10,000`;
  $('character-count').classList.toggle('is-over-limit', count > 10000);
  $('clear-text').disabled = !input.value;
  $('read-source').disabled = !ready || composing || !input.value.trim() || !speech.supported;
}

function renderSourceLanguage(detected) {
  showPronunciation($('source-ipa'), input.value, composing ? null : currentDirection.detected);
  $('source-language').options[0].textContent = detected ? `自动识别 · ${LANGUAGES[detected].name}` : '自动识别';
}

function snapshotWorkspace() { return { text: input.value, source: $('source-language').value, target: $('target-language').value, provider: settings.provider, displayed }; }
function rememberWorkspace() { saveWorkspace(snapshotWorkspace()); }
function isTermDisplay() {
  return displayed?.mode === 'term' && Array.from(displayed.result.text).length <= 120
    && (normalizeLanguage(displayed.result.detected) || detectLanguage(displayed.sourceText)) !== displayed.result.target;
}
function outputText() {
  if (!displayed) return '';
  return isTermDisplay() ? buildTermEntries(displayed.result).map(entry => entry.text).join('\n') : displayed.result.text;
}
function showPrevious(message) {
  $('previous-result-status').textContent = displayed ? `上次结果（${LANGUAGES[displayed.result.target].name}） · ${message}` : '';
  $('previous-result-status').hidden = !displayed;
}
function clearDisplayed() {
  displayed = null;
  $('translation-output').hidden = true;
  result.textContent = ''; result.hidden = true;
  $('alternatives-panel').hidden = true;
  $('alternatives-list').replaceChildren();
  $('copy-result').disabled = true;
  $('copy-result').querySelector('span').textContent = '复制译文';
  $('read-result').disabled = true;
  $('result-detail').textContent = '';
  showPrevious('');
  renderSpeech(speech.state);
}

function renderTranslation(state) {
  if (leaving) return;
  if (state.phase === 'alternatives') {
    displayed.result = state.result;
    renderAlternatives(state.result); rememberWorkspace(); return;
  }
  // 原文没有变化时，服务返回译文不应打断正在进行的原文朗读。
  if (speech.state.key !== 'source') speech.stop();
  copyVersion++;
  for (const id of ['empty-state', 'loading-state', 'error-state']) $(id).hidden = true;
  $('translation-status').dataset.status = state.status;
  document.querySelector('.result-body').setAttribute('aria-busy', String(state.status === 'loading'));
  if (state.status === 'idle') {
    if (!state.preserveResult) clearDisplayed();
    $('empty-state').hidden = Boolean(displayed);
    if (displayed) showPrevious('正在输入');
    $('translation-status').textContent = composing ? '正在输入' : '等待输入';
  } else if (state.status === 'loading') {
    $('loading-state').hidden = Boolean(displayed);
    if (displayed) showPrevious('更新中');
    $('translation-status').textContent = displayed ? '更新中' : '正在翻译';
  } else if (state.status === 'success') {
    const request = state.request;
    displayed = {
      sourceText: request.text, mode: request.mode, provider: request.provider,
      sourcePreference: request.from || 'auto',
      targetPreference: request.targetPreference || $('target-language').value, result: state.result,
    };
    currentDirection.to = state.result.target || currentDirection.to;
    const detected = normalizeLanguage(state.result.detected);
    if ($('source-language').value === 'auto' && detected) currentDirection.detected = detected;
    renderSourceLanguage($('source-language').value === 'auto' ? detected : null);
    if ($('target-language').value === 'auto') $('target-language').options[0].textContent = `${LANGUAGES[currentDirection.to].label}（自动）`;
    $('translation-output').hidden = false;
    // 译文始终按纯文本显示，包括来自模型的 HTML 或脚本。
    result.textContent = state.result.text;
    result.lang = currentDirection.to;
    result.dir = currentDirection.to === 'ar' ? 'rtl' : 'auto';
    $('translation-output').lang = currentDirection.to;
    $('translation-output').dir = result.dir;
    $('copy-result').disabled = false;
    $('read-result').disabled = !speech.supported;
    $('previous-result-status').hidden = true;
    $('translation-status').textContent = state.restored ? '结果已恢复' : '翻译完成';
    $('result-detail').textContent = PROVIDERS[displayed.provider].name;
    renderAlternatives(state.result);
    if (!state.restored && currentDirection.from !== currentDirection.to) {
      markVerified(settings.provider, settings.providers[settings.provider]);
      renderProvider();
    }
  } else {
    $('error-state').hidden = false;
    $('translation-status').textContent = displayed ? '更新失败' : '未完成';
    if (displayed) showPrevious('更新失败，仍可阅读和复制');
    const isConfigError = state.error.code === 'configuration';
    $('error-title').textContent = isConfigError ? '配置后即可翻译' : '翻译未完成';
    $('error-message').textContent = state.error.message;
    $('error-settings').hidden = !PROVIDERS[settings.provider].fields.length || !['configuration', 'auth', 'quota', 'invalid'].includes(state.error.code);
    $('error-settings').textContent = isConfigError ? `配置${PROVIDERS[settings.provider].name}` : '服务设置';
    $('retry').hidden = ['configuration', 'too_long', 'empty', 'truncated'].includes(state.error.code);
  }
  document.querySelector('.result-body').classList.toggle('has-result', Boolean(displayed));
  rememberWorkspace();
}

function renderAlternatives(translation) {
  renderTermView(translation, isTermDisplay(), { speech, renderSpeech, toggleSpeech, copyText, provider: settings.provider });
}

const controller = new TranslationController(renderTranslation, translate);

function translateInput(force = false) {
  speech.stop();
  updateDirection();
  currentMode = resolveInputMode(input.value);
  rememberWorkspace();
  if (!ready || composing) return;
  if (!input.value.trim() || !currentDirection.detected) {
    controller.reset();
    $('empty-description').textContent = input.value.trim() ? '请输入包含文字的文本' : '自动识别原文，即贴即译';
    return;
  }
  controller.run({
    provider: settings.provider, config: settings.providers[settings.provider], text: input.value,
    from: currentDirection.from, to: currentDirection.to,
    mode: currentMode, targetPreference: $('target-language').value, automaticTarget: $('target-language').value === 'auto',
    ...(!isExtension && ['127.0.0.1', 'localhost'].includes(location.hostname) ? { dictionaryEndpoint: `${location.origin}/api/dictionary?text=${encodeURIComponent(input.value.trim())}` } : {}),
  }, { force });
}

input.addEventListener('input', event => {
  forgetUndo();
  if (composing || event.isComposing) { speech.stop(); updateDirection(); rememberWorkspace(); return; }
  translateInput();
});
input.addEventListener('compositionstart', () => { composing = true; speech.stop(); updateDirection(); controller.reset({ preserveResult: true }); });
input.addEventListener('compositionend', () => { composing = false; translateInput(); });
$('source-language').addEventListener('change', () => translateInput());
$('target-language').addEventListener('change', () => translateInput());
$('retry').addEventListener('click', () => translateInput(true));
$('clear-text').addEventListener('click', () => {
  undoWorkspace = snapshotWorkspace();
  clearTimeout(undoTimer); $('undo-clear').hidden = false;
  undoTimer = setTimeout(forgetUndo, 8000);
  speech.stop(); input.value = ''; composing = false; controller.reset(); updateDirection(); input.focus();
});
$('undo-clear').addEventListener('click', () => {
  const saved = undoWorkspace; forgetUndo();
  if (saved) restoreWorkspace(saved);
  input.focus();
});
function forgetUndo() { clearTimeout(undoTimer); undoWorkspace = null; $('undo-clear').hidden = true; }
function restoreWorkspace(saved) {
  if (saved.provider && Object.hasOwn(PROVIDERS, saved.provider)) settings.provider = saved.provider;
  renderProvider();
  input.value = saved.text; $('source-language').value = saved.source || 'auto'; $('target-language').value = saved.target;
  updateDirection();
  if (saved.displayed) {
    const previous = saved.displayed;
    renderTranslation({ status: 'success', restored: true, result: previous.result, request: { text: previous.sourceText, provider: previous.provider, mode: previous.mode, from: previous.sourcePreference || 'auto', targetPreference: previous.targetPreference } });
  }
  if (!saved.text.trim()) controller.reset();
  else if (!matchesWorkspace(saved.displayed, saved.text, saved.target, settings.provider, saved.source)) translateInput();
  rememberWorkspace();
}
for (const button of document.querySelectorAll('[data-provider]')) {
  button.addEventListener('click', async () => {
    if (!ready || settings.provider === button.dataset.provider) return;
    settings.provider = button.dataset.provider;
    renderProvider(); translateInput();
    try { await persist({ provider: settings.provider }); notice(''); }
    catch { notice('服务选择未能保存。当前仍可使用，重新打开页面后需再次选择。'); }
  });
}
$('copy-result').addEventListener('click', () => copyText(outputText()));
$('read-result').addEventListener('click', () => toggleSpeech(outputText(), 'result'));
$('read-source').addEventListener('click', () => toggleSpeech(input.value, 'source', normalizeLanguage(currentDirection.detected) || 'zh'));

async function copyText(text) {
  const version = copyVersion;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (version === copyVersion) toast('译文已复制');
  } catch { notice('未能写入剪贴板，请选中译文后手动复制。'); }
}

function toggleSpeech(text, key, language = displayed?.result.target || currentDirection.to) {
  if (speech.state.key === key) speech.stop();
  else speech.speak(text, language, key);
}

function renderSpeech(state) {
  for (const button of document.querySelectorAll('[data-speech-key]')) {
    const active = state.key === button.dataset.speechKey;
    const suffix = button.dataset.speechKey === 'source' ? '原文' : button.dataset.speechKind === 'example' ? `例句 ${button.dataset.speechLabel}` : ` ${button.dataset.speechLabel}`;
    const all = button.dataset.speechKey === 'result' && isTermDisplay() && buildTermEntries(displayed.result).length > 1;
    button.setAttribute('aria-label', active ? `停止朗读${button.dataset.speechKey === 'result' ? '' : suffix}` : `朗读${button.dataset.speechKey === 'result' ? all ? '全部译法' : '译文' : suffix}`);
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('use').setAttribute('href', active ? '#i-stop' : '#i-speaker');
    const label = button.querySelector('span');
    if (label) label.textContent = active ? '停止' : all ? '朗读全部' : '朗读';
  }
  $('speech-status').textContent = state.message || '';
  $('speech-status').dataset.status = state.status;
  $('speech-status').hidden = !$('speech-status').textContent;
}

const { openSettings, stopConnectionTest } = bindProviderSettings({
  getSettings: () => ready ? settings : null, persist, markVerified, isVerified,
  onSaved(saved) {
    settings = { ...saved, provider: settings.provider };
    renderProvider(); notice(''); toast('配置已保存'); translateInput();
  },
});

window.addEventListener('pagehide', () => { leaving = true; speech.stop(); controller.reset(); stopConnectionTest(); });
window.addEventListener('pageshow', event => {
  leaving = false;
  if (event.persisted && ready) {
    const saved = loadWorkspace();
    if (saved) restoreWorkspace(saved);
  }
});
window.addEventListener('hashchange', () => { if (location.hash === '#settings') openSettings(); });

async function init() {
  for (const [code, language] of Object.entries(LANGUAGES)) {
    for (const id of ['source-language', 'target-language']) {
      const option = document.createElement('option'); option.value = code; option.textContent = language.label;
      $(id).append(option);
    }
  }
  $('preview-note').hidden = isExtension;
  if (!isExtension) document.querySelector('.privacy-note span').textContent = '预览模式：Key 仅保留在当前页面，刷新即清除。';
  try { settings = await loadSettings(); }
  catch { notice('暂时无法读取已保存的配置，请重新打开扩展页面后重试。'); }
  ready = true; input.disabled = false; $('source-language').disabled = false;
  for (const button of document.querySelectorAll('[data-provider], #config-shortcut, #open-settings')) button.disabled = false;
  renderProvider();
  const saved = loadWorkspace();
  if (saved) restoreWorkspace(saved);
  else updateDirection();
  renderSpeech(speech.state);
  $('read-result').title = speech.supported ? '按朗读声音设置朗读' : '当前浏览器不支持系统朗读';
  $('read-source').title = $('read-result').title;
  if (location.hash === '#settings') openSettings();
  else input.focus();
}
init();
