import { cleanText } from './page-segments.js';
import { normalizeLanguage } from './language.js';

const css = `
:host{display:block!important;margin:.42em 0 .58em!important;padding:0!important;border:0!important;background:transparent!important;font-size:1em!important;line-height:1.65!important;color:inherit!important}
:host([data-only]){margin:0!important;line-height:inherit!important}
span{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
:host([data-style="highlight"]) span{background:rgba(255,197,42,.24);border-radius:.16em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
:host([data-style="underline"]) span{text-decoration:underline dashed color-mix(in srgb,currentColor 50%,transparent);text-underline-offset:.22em;text-decoration-thickness:1px}
:host([data-style="quote"]) span{display:block;border-inline-start:3px solid #6798ef;padding-inline-start:.7em}
`;

export function createTranslation(record, target) {
  const text = record.results.map(part => part.text).join('\n');
  if (cleanText(text) === record.text || record.results.every(part => normalizeLanguage(part.detected) === target)) return null;
  const doc = record.element.ownerDocument;
  const host = doc.createElement('span');
  host.dataset.ctOwned = 'translation';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = css;
  const translation = doc.createElement('span');
  translation.textContent = text;
  translation.lang = target;
  translation.dir = 'auto';
  translation.setAttribute('aria-label', '译文');
  shadow.append(style, translation);
  return host;
}

// 仅折叠简单的文字段落。含链接、代码、控件或其他未翻译内容时，仍保留原文。
function canCollapse({ element, host, text }) {
  if (element.closest('a,button,[role=button],[role=link],[contenteditable],[onclick]') || element.matches('body,main,article,section,[role],[tabindex]')) return false;
  if (cleanText(element.textContent) !== text) return false;
  return [...element.querySelectorAll('*')].every(child => child === host ||
    (child.matches('b,i,s,em,strong,small,mark,span,u,br,sub,sup') &&
     !child.matches('[role],[tabindex],[onclick],[contenteditable],[hidden],[aria-hidden],[translate],.notranslate,[data-ct-owned]')));
}

export function restoreOriginal(record) {
  const { original, element } = record;
  if (original?.parentNode === element) original.replaceWith(...original.childNodes);
  record.original = null;
  record.host?.removeAttribute('data-only');
}

export function applyReading(record, { mode, style }) {
  const { host, element } = record;
  if (!host || host.parentNode !== element) return;
  if (host.dataset.style !== style) host.dataset.style = style;
  if (mode !== 'only') {
    if (record.original) restoreOriginal(record);
    return;
  }
  if (record.original || !canCollapse(record)) return;
  const original = element.ownerDocument.createElement('span');
  original.dataset.ctOriginal = '';
  original.style.setProperty('display', 'none', 'important');
  // 保留原节点和事件，关闭时就地还原，站点替换掉的原文不再插回。
  original.append(...[...element.childNodes].filter(node => node !== host));
  element.prepend(original);
  record.original = original;
  host.toggleAttribute('data-only', true);
}
