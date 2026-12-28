import { translate, PROVIDERS } from './providers.js';
import { normalizeSettings, providerChanges } from './settings.js';
import { createIcon } from './icons.js';

const $ = id => document.getElementById(id);
const dialog = $('settings-dialog');

export function bindProviderSettings({ getSettings, persist, onSaved, verified, isVerified }) {
  let drafts, editingProvider, testAbort, testVersion = 0;

  function readDraft() {
    if (!drafts || !editingProvider) return;
    for (const field of PROVIDERS[editingProvider].fields) drafts[editingProvider][field.name] = $(`field-${field.name}`).value.trim();
  }

  function stopConnectionTest() {
    testVersion++;
    testAbort?.abort();
    $('test-connection').disabled = false;
    $('test-connection').textContent = '测试连接';
  }

  function connectionStatus(state, badge, message) {
    $('connection-status').dataset.state = state;
    $('connection-badge').textContent = badge;
    $('connection-message').textContent = message;
  }

  function showCurrentConnection() {
    if (isVerified(editingProvider, drafts[editingProvider])) connectionStatus('success', '已验证', '此配置已成功返回译文');
    else if (!PROVIDERS[editingProvider].fields.length) connectionStatus('idle', '免配置', '可以直接翻译，也可以先测试连接');
    else connectionStatus('idle', '待验证', '尚未验证此服务的翻译调用');
  }

  function renderFields() {
    const provider = PROVIDERS[editingProvider];
    const keyless = !provider.fields.length;
    $('service-description').textContent = provider.description;
    $('service-link').hidden = !provider.url;
    if (provider.url) {
      $('service-link').href = provider.url;
      $('service-link').querySelector('span').textContent = provider.link;
    } else $('service-link').removeAttribute('href');
    document.querySelector('.privacy-note').hidden = keyless;
    $('save-settings').textContent = keyless ? '完成' : '保存配置';
    $('connection-hint').textContent = keyless ? '测试连接会发送一次“Hello”翻译请求，无需账号或 Key。' : '测试连接会发送一次“Hello”翻译请求，并使用对应服务额度。';
    $('service-fields').replaceChildren();
    for (const field of provider.fields) {
      const group = document.createElement('div');
      const label = document.createElement('label');
      label.className = 'field-label'; label.htmlFor = `field-${field.name}`; label.textContent = field.label;
      const wrap = document.createElement('div');
      const fieldInput = document.createElement('input');
      fieldInput.id = `field-${field.name}`; fieldInput.name = field.name;
      fieldInput.className = 'field-input'; fieldInput.type = field.secret ? 'password' : 'text';
      fieldInput.autocomplete = 'off'; fieldInput.spellcheck = false;
      fieldInput.setAttribute('autocapitalize', 'off');
      fieldInput.placeholder = field.placeholder; fieldInput.value = drafts[editingProvider][field.name];
      fieldInput.maxLength = field.name === 'model' || field.name === 'region' ? 128 : 2048;
      wrap.append(fieldInput);
      if (field.secret) {
        wrap.className = 'input-wrap';
        const show = document.createElement('button');
        show.type = 'button'; show.className = 'icon-button'; show.setAttribute('aria-label', `显示${field.label}`); show.setAttribute('aria-pressed', 'false');
        show.append(createIcon('eye'));
        show.addEventListener('click', () => {
          const visible = fieldInput.type === 'password';
          fieldInput.type = visible ? 'text' : 'password';
          show.setAttribute('aria-label', `${visible ? '隐藏' : '显示'}${field.label}`); show.setAttribute('aria-pressed', String(visible));
        });
        wrap.append(show);
      }
      group.append(label, wrap);
      if (field.help) {
        const help = document.createElement('p'); help.className = 'field-help'; help.id = `help-${field.name}`; help.textContent = field.help;
        fieldInput.setAttribute('aria-describedby', help.id); group.append(help);
      }
      $('service-fields').append(group);
    }
    showCurrentConnection();
  }

  function openSettings() {
    if (dialog.open) return;
    const settings = getSettings();
    if (!settings) return;
    drafts = structuredClone(settings.providers);
    editingProvider = settings.provider;
    $('settings-provider').value = editingProvider;
    renderFields(); dialog.showModal();
  }
  for (const id of ['open-settings', 'config-shortcut', 'error-settings']) $(id).addEventListener('click', openSettings);
  $('close-settings').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    stopConnectionTest(); drafts = null; $('service-fields').replaceChildren();
    if (location.hash === '#settings') history.replaceState(null, '', location.pathname);
  });
  $('settings-provider').addEventListener('change', () => {
    stopConnectionTest(); readDraft(); editingProvider = $('settings-provider').value; renderFields();
  });
  $('service-fields').addEventListener('input', () => { stopConnectionTest(); readDraft(); showCurrentConnection(); });
  $('test-connection').addEventListener('click', async () => {
    readDraft(); stopConnectionTest();
    const version = testVersion;
    const provider = editingProvider;
    const config = structuredClone(drafts[provider]);
    testAbort = new AbortController();
    const signal = testAbort.signal;
    $('test-connection').disabled = true; $('test-connection').textContent = '测试中…';
    connectionStatus('loading', '测试中', '正在发送测试文本并等待译文');
    try {
      await translate({ provider, config, text: 'Hello', from: 'en', to: 'zh', signal, timeoutMs: 30000 });
      if (version !== testVersion) return;
      verified.set(provider, signature(config));
      connectionStatus('success', '已验证', PROVIDERS[provider].fields.length ? '测试翻译成功；保存后可使用这份配置' : '测试翻译成功，可直接使用');
    } catch (error) {
      if (version !== testVersion || signal.aborted) return;
      connectionStatus('error', '未通过', error.message || '连接未完成，请检查配置后重试。');
    } finally {
      if (version === testVersion) { $('test-connection').disabled = false; $('test-connection').textContent = '测试连接'; }
    }
  });
  $('settings-form').addEventListener('submit', async event => {
    event.preventDefault(); readDraft(); stopConnectionTest();
    const settings = getSettings();
    const next = normalizeSettings({ providers: drafts });
    $('save-settings').disabled = true;
    try {
      const saved = await persist({ providers: providerChanges(settings.providers, next.providers) });
      // 保存凭据不改变此标签页正在使用的服务，避免把原文改发到另一服务。
      dialog.close(); onSaved(saved);
    } catch { connectionStatus('error', '未保存', '无法保存配置，请检查浏览器存储后重试。'); }
    finally { $('save-settings').disabled = false; }
  });

  return { openSettings, stopConnectionTest };
}
