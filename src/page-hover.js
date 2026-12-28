import { PageQueue } from './page-queue.js';
import { hoverBlock, hoverSegment, splitPageText } from './page-segments.js';
import { createTranslation, applyReading } from './page-render.js';

export function bindPageHover(page, settings, notify) {
  let pointer, element, timer, host, source;
  const observer = new MutationObserver(() => {
    if ((host && host.parentElement !== element) || hoverSegment(element)?.text !== source) stop();
  });
  const queue = new PageQueue(page.queue.translateBatch, ({ record, index }, result) => {
    record.results[index] = result;
    if (record.chunks.some((_, i) => !record.results[i])) return;
    if (hoverSegment(element)?.text !== record.text) return stop();
    host = createTranslation(record, queue.context.target);
    if (!host) return;
    element.append(host);
    applyReading({ element, host }, { mode: 'bilingual', style: settings().page.style });
  }, error => { stop(); notify(error.message); });
  queue.cache = page.queue.cache;

  function stop() {
    clearTimeout(timer);
    queue.stop();
    observer.disconnect();
    host?.remove();
    element = host = null;
  }
  function currentBlock() {
    return pointer && hoverBlock(document.elementFromPoint(pointer.x, pointer.y));
  }
  function consider(event) {
    if (!event.isTrusted) return;
    const enabled = settings().page.hover && !page.active;
    if (event.type === 'pointermove') {
      if (!enabled || event.pointerType !== 'mouse') return;
      pointer = { x: event.clientX, y: event.clientY, down: event.buttons };
    }
    if (!enabled || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        !pointer || pointer.down || document.activeElement?.closest('input,textarea,[contenteditable]') ||
        !document.getSelection()?.isCollapsed || (event.type === 'keydown' && event.key !== 'Shift')) {
      if (element) stop();
      return;
    }
    const next = currentBlock();
    if (next === element) return;
    stop();
    if (!next) return;
    element = next;
    timer = setTimeout(() => {
      if (currentBlock() !== next || page.active) return stop();
      const record = hoverSegment(next);
      if (!record) return stop();
      const { provider, page: prefs } = settings();
      source = record.text;
      observer.observe(element, { childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ['translate', 'hidden', 'aria-hidden', 'contenteditable'] });
      queue.start({ provider, target: prefs.target });
      record.results = [];
      record.chunks = splitPageText(record.text);
      record.chunks.forEach((text, index) => queue.add({ text, id: index, record, index }));
    }, 280);
  }
  document.addEventListener('pointermove', consider, { passive: true });
  document.addEventListener('keydown', consider, true);
  document.addEventListener('keyup', event => { if (event.key === 'Shift') stop(); }, true);
  document.addEventListener('pointerdown', () => { pointer = null; stop(); }, true);
  document.addEventListener('pointerout', event => { if (!event.relatedTarget) { pointer = null; stop(); } });
  window.addEventListener('blur', () => { pointer = null; stop(); });
  return stop;
}
