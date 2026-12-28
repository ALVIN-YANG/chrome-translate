import { pageRpc } from './page-rpc.js';
import { lookupPronunciation } from './pronunciation.js';

const current = new WeakMap();

export async function showPronunciation(container, text, language) {
  const word = language === 'en' && !/[\r\n]/.test(text) ? text.trim().replaceAll('’', "'").toLowerCase() : '';
  if (current.get(container) === word) return;
  current.set(container, word);
  container.replaceChildren();
  if (!/^[a-z][a-z'-]{0,59}$/.test(word)) return;
  const data = globalThis.chrome?.runtime?.id
    ? await pageRpc('ct:pronunciation', { word }).catch(() => [])
    : await lookupPronunciation(word);
  if (current.get(container) !== word || !container.isConnected) return;
  for (const { region, ipa } of data) {
    const group = document.createElement('span');
    const label = document.createElement('small');
    label.textContent = region === 'UK' ? '英' : '美';
    label.lang = 'zh-CN';
    group.title = region === 'UK' ? '英式音标' : '美式音标';
    group.append(label, ipa);
    container.append(group);
  }
}

export function addTranslationIPA(row, text, target) {
  if (target !== 'en') return;
  const line = document.createElement('div');
  line.className = 'phonetics';
  row.append(line);
  showPronunciation(line, text, target);
}
