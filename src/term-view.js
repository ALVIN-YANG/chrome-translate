import { createIcon } from './icons.js';
import { buildTermEntries } from './terms.js';
import { addTranslationIPA } from './pronunciation-view.js';
const $ = id => document.getElementById(id);
const result = $('result-text');

export function renderAlternatives(translation, terms, { speech, renderSpeech, toggleSpeech, copyText, provider }) {
  result.hidden = terms;
  $('alternatives-panel').hidden = !terms;
  const candidates = terms ? buildTermEntries(translation) : [];
  $('copy-result').querySelector('span').textContent = candidates.length > 1 ? '复制全部译法' : '复制译文';
  if (!terms) { $('alternatives-list').replaceChildren(); $('alternatives-status').textContent = ''; $('dictionary-link').hidden = true; renderSpeech(speech.state); return; }
  const target = translation.target;
  const list = $('alternatives-list');
  const existing = new Map([...list.children].map(row => [row.dataset.candidate, row]));
  const retained = new Set();
  $('dictionary-link').hidden = !translation.dictionaryUrl;
  if (translation.dictionaryUrl) $('dictionary-link').href = translation.dictionaryUrl;
  for (const candidate of candidates) {
    const candidateKey = JSON.stringify([target, candidate.text, candidate.context || '', candidate.example || '', candidate.exampleLanguage || target, candidate.exampleTranslation || '', candidate.source || '', candidate.sourceUrl || '']);
    if (existing.has(candidateKey)) { retained.add(existing.get(candidateKey)); continue; }
    const row = document.createElement('article');
    row.className = 'alternative-entry';
    row.dataset.candidate = candidateKey;
    const heading = document.createElement('div'); heading.className = 'alternative-heading';
    const title = document.createElement('span'); title.className = 'alternative-text'; title.textContent = candidate.text;
    title.lang = target; title.dir = target === 'ar' ? 'rtl' : 'auto';
    const actions = document.createElement('div'); actions.className = 'alternative-actions';
    const read = document.createElement('button');
    read.type = 'button'; read.className = 'icon-button speech-button'; read.disabled = !speech.supported;
    read.dataset.speechKey = `candidate:${candidate.text}`; read.dataset.speechLabel = candidate.text;
    read.title = '按朗读声音设置朗读'; read.append(createIcon('speaker'));
    read.addEventListener('click', () => toggleSpeech(candidate.text, read.dataset.speechKey, target));
    const copy = document.createElement('button');
    copy.type = 'button'; copy.className = 'icon-button'; copy.title = '复制此译法';
    copy.setAttribute('aria-label', `复制 ${candidate.text}`); copy.append(createIcon('copy'));
    copy.addEventListener('click', () => copyText(candidate.text));
    actions.append(read, copy); heading.append(title, actions);
    const context = document.createElement('span'); context.className = 'alternative-context'; context.textContent = candidate.context || '可选译法';
    context.lang = 'zh-CN'; context.dir = 'auto';
    row.append(heading);
    addTranslationIPA(row, candidate.text, target);
    row.append(context);
    if (candidate.example) {
      const exampleLanguage = candidate.exampleLanguage || target;
      const exampleRow = document.createElement('div'); exampleRow.className = 'alternative-example-row';
      const example = document.createElement('span'); example.className = 'alternative-example'; example.textContent = `例：${candidate.example}`;
      example.lang = exampleLanguage; example.dir = exampleLanguage === 'ar' ? 'rtl' : 'auto';
      const readExample = document.createElement('button');
      readExample.type = 'button'; readExample.className = 'icon-button speech-button example-speech'; readExample.disabled = !speech.supported;
      readExample.dataset.speechKey = `example:${candidate.text}:${candidate.example}`;
      readExample.dataset.speechLabel = candidate.text; readExample.dataset.speechKind = 'example';
      readExample.title = '朗读例句'; readExample.append(createIcon('speaker'));
      readExample.addEventListener('click', () => toggleSpeech(candidate.example, readExample.dataset.speechKey, exampleLanguage));
      exampleRow.append(example, readExample); row.append(exampleRow);
      if (candidate.exampleTranslation) {
        const explanation = document.createElement('span'); explanation.className = 'alternative-example-translation'; explanation.textContent = candidate.exampleTranslation; row.append(explanation);
        explanation.lang = target === 'zh' ? 'en' : 'zh-CN'; explanation.dir = 'auto';
      }
    }
    if (candidate.source) {
      const source = document.createElement('span'); source.className = 'alternative-source'; source.textContent = candidate.source; row.append(source);
      source.lang = 'zh-CN'; source.dir = 'auto';
    }
    list.append(row); retained.add(row);
  }
  // 词典晚到只追加新词义，保留原有文本节点，避免打断选中复制。
  for (const row of [...list.children]) if (!retained.has(row)) row.remove();
  renderSpeech(speech.state);
  const messages = {
    loading: '正在查找词典候选…',
    unavailable: '词典暂时不可用，已保留当前译文和可用的术语补充。',
    empty: provider === 'baidu' ? '当前服务只返回一项译文；可补充上下文，或切换其他服务查询词义。' : '当前只返回一项译文，可补充上下文进一步确定词义。',
    ready: '',
  };
  $('alternatives-status').textContent = messages[translation.candidateStatus] || '';
  if (!candidates.length && translation.candidateStatus === 'ready') $('alternatives-status').textContent = '当前只查到一个可靠译法，可以补充上下文进一步确定词义。';
}
