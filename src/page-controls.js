import { computePosition, flip, offset, shift } from '@floating-ui/dom';
import { bindFloatingButton } from './floating-button.js';
import { icon } from './icons.js';
import { LANGUAGES } from './language.js';
import { pageRpc } from './page-rpc.js';
import selectCSS from '../public/select.css';
import css from './page-controls.css';

export const controlsMarkup = `
  <style>${selectCSS}${css}</style>
  <div class="float-tools" dir="ltr">
    <button class="float" type="button" aria-label="翻译当前网页" aria-pressed="false" title="翻译当前网页 · 可拖动，方向键微调 · Alt+A">${icon('translate-entry')}</button>
    <button class="quick control-toggle" type="button" aria-label="控制面板" aria-controls="page-controls" aria-expanded="false" aria-haspopup="dialog" hidden>${icon('settings')}</button>
    <button class="quick workspace-link" type="button" aria-label="打开独立翻译页" hidden>${icon('external')}</button>
  </div>
  <section id="page-controls" role="dialog" aria-label="网页翻译" dir="ltr" tabindex="-1" hidden>
    <header><span class="page-logo">${icon('translate-entry')}</span><strong>网页翻译</strong>
      <button class="configure" type="button" aria-label="翻译服务设置" title="翻译服务设置">设置</button>
      <button class="dismiss" type="button" aria-label="关闭控制面板">${icon('close')}</button>
    </header>
    <div class="page-fields">
      <label>翻译服务<select aria-label="翻译服务" name="provider"></select></label>
      <label>目标语言<select aria-label="目标语言" name="target"></select></label>
      <div class="reading-mode" role="group" aria-label="阅读模式">
        <button type="button" data-mode="bilingual">双语对照</button>
        <button type="button" data-mode="only" title="含链接、代码或控件的段落会保留原文">仅译文</button>
      </div>
      <select aria-label="译文样式" name="style">
        <option value="plain">默认样式</option><option value="highlight">高亮</option>
        <option value="underline">下划线</option><option value="quote">引用线</option>
      </select>
    </div>
    <div class="page-switches">
      <label title="关闭网页翻译后，按住 Shift 悬停翻译单段"><input type="checkbox" role="switch" name="hover">Shift 悬停翻译</label>
      <label><input type="checkbox" role="switch" name="selection">划词翻译</label>
    </div>
    <button class="page-primary" type="button"></button>
    <p role="status"></p>
    <footer>
      <button class="whole-page" type="button" title="包含导航和侧栏">${icon('translate')}翻译整个页面</button>
      <button class="workspace-link" type="button" aria-label="打开独立翻译页">${icon('external')}独立翻译页</button>
    </footer>
  </section>`;

// 网页也能访问开放的 shadow root，只有用户操作能修改偏好、启动翻译或打开扩展页。
export function bindPageControls(root, { position, onMove, toggle, start, applySettings, notify, onOpen }) {
  const $ = selector => root.querySelector(selector);
  const floating = $('.float'), rail = $('.float-tools'), trigger = $('.control-toggle');
  const panel = $('#page-controls'), shortcuts = [...rail.querySelectorAll('.quick')];
  const provider = $('select[name=provider]'), target = $('select[name=target]'), style = $('select[name=style]');
  const primary = $('.page-primary'), whole = $('.whole-page'), status = panel.querySelector('[role=status]');
  const modes = [...panel.querySelectorAll('[data-mode]')];
  const switches = [...panel.querySelectorAll('input')];
  let settings, state = { active: false }, pending = 0, hideTimer, placement = 0;

  function place() {
    if (floating.hidden || trigger.hidden) return;
    const { left, top, bottom } = floating.getBoundingClientRect();
    const above = top >= 48, below = bottom <= innerHeight - 48;
    rail.classList.toggle('near-left', left < innerWidth / 2);
    // 靠边时把两个快捷按钮放在同一侧，拖动后仍以原来的球为锚点。
    const offsets = [below ? 40 : -40, above ? (below ? -40 : -80) : 80];
    shortcuts.forEach((button, i) => {
      button.style.left = `${left}px`;
      button.style.top = `${top + offsets[i]}px`;
    });
    if (panel.hidden) return;
    const id = ++placement;
    computePosition(floating, panel, { strategy: 'fixed', placement: 'left',
      middleware: [offset(12), flip(), shift({ padding: 8, crossAxis: true })],
    }).then(({ x, y }) => {
      if (id !== placement || panel.hidden) return;
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
    });
  }
  function reveal() {
    clearTimeout(hideTimer);
    if (floating.hidden || floating.hasAttribute('data-dragging')) return;
    for (const button of shortcuts) button.hidden = false;
    place();
  }
  function hide() {
    clearTimeout(hideTimer);
    for (const button of shortcuts) button.hidden = true;
  }
  function leave() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (panel.hidden && !rail.matches(':hover') && !rail.querySelector(':focus-visible')) hide();
    }, 220);
  }
  function close(restore = false) {
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restore && !floating.hidden) floating.focus({ preventScroll: true });
    hide();
  }
  function open() {
    if (!panel.hidden) return close(true);
    onOpen();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    sync(settings);
    reveal();
    panel.focus({ preventScroll: true });
  }
  function render() {
    if (panel.hidden) return;
    const service = settings.services.find(item => item.id === settings.provider);
    const missing = !service.configured && !state.active;
    primary.disabled = pending > 0 || missing;
    primary.textContent = state.active ? '显示原文' : '翻译当前网页';
    whole.disabled = pending > 0 || missing || (state.active && state.scope === 'all' && !state.error);
    status.classList.toggle('warning', missing || Boolean(state.error));
    status.textContent = missing ? `请在设置中配置 ${service.name}。` : state.error ||
      (state.active ? `已翻译 ${state.translated} 段 · 滚动时继续翻译` : '自动识别原文，优先翻译正文');
  }
  function sync(next) {
    settings = next;
    floating.hidden = !settings.page.floating;
    if (floating.hidden) close();
    if (!provider.options.length) {
      for (const service of settings.services) provider.add(new Option(service.name, service.id));
      for (const [id, language] of Object.entries(LANGUAGES)) target.add(new Option(language.label, id));
    }
    provider.value = settings.provider;
    target.value = settings.page.target;
    style.value = settings.page.style;
    for (const button of modes) button.setAttribute('aria-pressed', String(settings.page.mode === button.dataset.mode));
    for (const input of switches) input.checked = settings.page[input.name];
    render();
  }
  function report(next) {
    if (state.active !== next.active) {
      floating.classList.toggle('active', next.active);
      floating.setAttribute('aria-pressed', String(next.active));
      floating.setAttribute('aria-label', next.active ? '显示原文' : '翻译当前网页');
    }
    state = next;
    floating.title = (state.active ? `显示原文 · 已翻译 ${state.translated} 段` : '翻译当前网页') + ' · 可拖动，方向键微调 · Alt+A';
    render();
  }
  async function save(field, value) {
    pending++;
    render();
    try {
      const next = await pageRpc('ct:page-preference', { field, value });
      applySettings({ ...settings, ...next });
    } catch (error) { sync(settings); notify(error.message); }
    finally { pending--; render(); }
  }
  const listen = (el, type, fn) => el.addEventListener(type, event => { if (event.isTrusted) fn(event); });
  for (const select of [provider, target, style]) {
    const field = select.name;
    listen(select, 'change', () => save(field, select.value));
  }
  for (const input of switches) {
    const field = input.name;
    // 脚本调用 checkbox.click() 也会产生浏览器派发的 change，需在点击时判断。
    input.addEventListener('click', event => {
      if (!event.isTrusted) return event.preventDefault();
      save(field, input.checked);
    });
  }
  for (const button of modes) {
    const value = button.dataset.mode;
    listen(button, 'click', () => save('mode', value));
  }
  function openTab(type) {
    close();
    pageRpc(type).catch(error => notify(error.message));
  }
  for (const button of root.querySelectorAll('.workspace-link')) listen(button, 'click', () => openTab('ct:open-page'));
  listen($('.configure'), 'click', () => openTab('ct:settings-open'));
  listen($('.dismiss'), 'click', () => close(true));
  listen(trigger, 'click', open);
  listen(floating, 'contextmenu', event => { event.preventDefault(); open(); });
  listen(floating, 'keydown', event => { if (event.key === 'Tab' && !event.shiftKey) reveal(); });
  // 下拉列表先消费 Escape，避免同一次按键抬起时又关闭外层面板。
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.querySelector('select:is(:open)')) {
      panel.addEventListener('keyup', up => up.stopPropagation(), { once: true });
    }
  });
  for (const button of [floating, primary]) listen(button, 'click', () => {
    if (pending) return;
    close();
    toggle();
  });
  listen(whole, 'click', () => { if (!pending) { close(); start('all'); } });
  rail.addEventListener('pointerenter', reveal);
  // 拖动松手或单击翻译后，指针可能仍在球上，不会再次触发 pointerenter。
  floating.addEventListener('pointermove', event => {
    if (!event.buttons && trigger.hidden) reveal();
  });
  rail.addEventListener('pointerleave', leave);
  rail.addEventListener('focusin', reveal);
  rail.addEventListener('focusout', leave);
  document.addEventListener('pointerdown', event => {
    if (trigger.hidden || event.composedPath().includes(rail) || event.composedPath().includes(panel)) return;
    close();
  }, true);
  document.addEventListener('focusin', event => {
    if (!panel.hidden && !event.composedPath().includes(root.host)) close();
  }, true);
  new ResizeObserver(place).observe(panel);
  bindFloatingButton(floating, { position,
    save: value => pageRpc('ct:floating-position-save', { position: value }).catch(error => notify(error.message)),
    onMove: () => { if (floating.hasAttribute('data-dragging')) close(); else place(); onMove(); },
  });
  return { sync, report, close, escape() {
    if (panel.hidden) return false;
    close(true);
    return true;
  } };
}
