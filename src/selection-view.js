import { icon } from './icons.js';
import { detectLanguage, normalizeLanguage } from './language.js';
import { buildTermEntries } from './terms.js';
import { addTranslationIPA, showPronunciation } from './pronunciation-view.js';

export function renderSelection($, result, request, { read, copy }) {
  const container = $('.result');
  showPronunciation($('.source-ipa'), request.text, normalizeLanguage(result.detected) || detectLanguage(request.text));
  function control(label, action, type = 'speaker', key) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = icon(type);
    button.setAttribute('aria-label', label);
    if (key) { button.dataset.speech = key; button.dataset.label = label; }
    button.addEventListener('click', event => { if (event.isTrusted) action(event); });
    return button;
  }
  container.lang = result.target;
  container.replaceChildren();
  $('.read-all').disabled = false;
  $('.copy-all').disabled = false;
  if (request.mode !== 'term') { container.textContent = result.text; return; }
  const entries = buildTermEntries(result);
  entries.forEach((entry, index) => {
    const row = document.createElement('div'); row.className = 'entry';
    const line = document.createElement('div'); line.className = 'entry-line';
    const text = document.createElement('span'); text.className = 'entry-text'; text.dir = 'auto'; text.textContent = entry.text;
    const key = `term-${index}`;
    line.append(text, control(`朗读 ${entry.text}`, () => read(entry.text, result.target, key), 'speaker', key), control(`复制 ${entry.text}`, () => copy(entry.text), 'copy'));
    row.append(line);
    addTranslationIPA(row, entry.text, result.target);
    if (entry.context) { const context = document.createElement('div'); context.className = 'context'; context.textContent = entry.context; row.append(context); }
    if (entry.example) {
      const example = document.createElement('div'); example.className = 'example';
      const text = document.createElement('span'); text.className = 'example-text'; text.dir = 'auto'; text.textContent = entry.example;
      const key = `example-${index}`;
      example.append(text, control('朗读例句', () => read(entry.example, entry.exampleLanguage || detectLanguage(entry.example) || result.target, key), 'speaker', key));
      row.append(example);
      if (entry.exampleTranslation) { const translation = document.createElement('div'); translation.className = 'example-translation'; translation.textContent = entry.exampleTranslation; row.append(translation); }
    }
    container.append(row);
  });
}
