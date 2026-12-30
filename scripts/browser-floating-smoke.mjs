import assert from 'node:assert/strict';

export default async function floatingEntry(page) {
  const context = page.context(), worker = context.serviceWorkers()[0], calls = [];
  await context.route('https://edge.microsoft.com/translate/translatetext?*', route => {
    const texts = JSON.parse(route.request().postData()); calls.push(texts);
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(texts.map(text => ({ detectedLanguage: { language: 'en' }, translations: [{ text: `中文译文：${text}` }] }))) });
  });
  const controls = page.locator('[data-ct-owned="controls"]'), button = controls.locator('.float');
  await button.waitFor();
  const geometry = await button.evaluate(el => ({ width: el.offsetWidth, height: el.offsetHeight, shadow: getComputedStyle(el).boxShadow, text: el.textContent, icons: el.querySelectorAll('svg').length }));
  assert.deepEqual(geometry, { width: 32, height: 32, shadow: 'none', text: '', icons: 1 }, '悬浮入口为 32px 无阴影图标，不显示“译”字');
  const translationIcon = await button.locator('svg').innerHTML();
  const outside = await button.boundingBox();
  assert.equal(await page.evaluate(({ x, y, height }) => Boolean(document.elementFromPoint(x - 3, y + height / 2)?.closest('[data-ct-owned="controls"]')), outside), false, '按钮外侧没有额外点击区域');
  assert.equal(calls.length, 0);
  const drag = async (dx, dy) => {
    const before = await button.boundingBox();
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY, selection: getSelection().toString() }));
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2); await page.mouse.down();
    await page.mouse.move(before.x + before.width / 2 + dx, before.y + before.height / 2 + dy, { steps: 8 }); await page.mouse.up();
    const after = await button.boundingBox(), viewport = page.viewportSize();
    assert(Math.abs(after.x - Math.max(8, Math.min(viewport.width - 8 - before.width, before.x + dx))) < 2);
    assert(Math.abs(after.y - Math.max(8, Math.min(viewport.height - 8 - before.height, before.y + dy))) < 2);
    assert.deepEqual(await page.evaluate(() => ({ x: scrollX, y: scrollY, selection: getSelection().toString() })), scroll, '拖动不滚动网页或选择正文');
    return { before, after };
  };
  const moved = await drag(-160, 90);
  assert(Math.abs(moved.after.x - moved.before.x + 160) < 2 && Math.abs(moved.after.y - moved.before.y - 90) < 2, '原生鼠标拖动改变位置');
  assert.equal(await button.getAttribute('aria-pressed'), 'false'); assert.equal(calls.length, 0, '拖动不会启动翻译');
  await worker.evaluate(async () => {
    for (let attempt = 0; attempt < 40; attempt++) {
      if ((await chrome.storage.local.get('floating-button-position-v1'))['floating-button-position-v1']) return;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error('拖动位置没有保存');
  });
  await page.reload(); await button.waitFor();
  const restored = await button.boundingBox();
  assert(Math.abs(restored.x - moved.after.x) < 2 && Math.abs(restored.y - moved.after.y) < 2, '刷新保留拖动位置');
  await button.click(); await page.locator('#first [data-ct-owned="translation"]').waitFor();
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  assert.equal(await button.locator('svg').innerHTML(), translationIcon, '开启翻译保留同一图标，不切换成眼睛');
  const activeCalls = calls.length;
  await drag(-40, -40);
  assert.equal(await button.getAttribute('aria-pressed'), 'true', '拖动开启状态不恢复原文');
  assert.equal(calls.length, activeCalls, '拖动已开启按钮不增加调用');
  await button.focus(); await page.keyboard.press('Enter');
  assert.equal(await button.getAttribute('aria-pressed'), 'false', '键盘仍可切换原文');
  const keyboardBefore = await button.boundingBox(); await page.keyboard.press('ArrowLeft');
  assert(Math.abs((await button.boundingBox()).x - keyboardBefore.x + 8) < 1, '聚焦后方向键可调整位置');
  for (const viewport of [{ width: 320, height: 480 }, { width: 1440, height: 980 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const rect = await button.boundingBox();
    assert(rect.x >= 8 && rect.y >= 8 && rect.x + rect.width <= viewport.width - 8 && rect.y + rect.height <= viewport.height - 8, '窗口变化后保持可见');
  }
  await drag(5000, 5000);
  const edge = await button.boundingBox(), viewport = page.viewportSize();
  assert(edge.x + edge.width <= viewport.width - 8 && edge.y + edge.height <= viewport.height - 8, '不能拖出屏幕');
  assert.equal(calls.length, activeCalls);
  await page.screenshot({ path: 'output/playwright/floating-drag.png' });

  const popupURL = await worker.evaluate(() => chrome.runtime.getURL('popup.html'));
  const indexURL = await worker.evaluate(() => chrome.runtime.getURL('index.html'));
  const popup = await context.newPage();
  try {
    await popup.goto(popupURL);
    const [articleTab] = await worker.evaluate(url => chrome.tabs.query({ url }), page.url());
    await worker.evaluate(tabId => chrome.tabs.update(tabId, { active: true }), articleTab.id);
    await popup.reload();
    await popup.waitForFunction(() => !document.getElementById('translate').disabled);
    const open = popup.getByRole('button', { name: '打开翻译界面', exact: true });
    assert.equal(await popup.locator('main > button').first().getAttribute('id'), 'open', '独立翻译入口在菜单第一项');
    await open.waitFor();
    assert.equal(await open.locator('[data-icon="translate-entry"] svg').innerHTML(), translationIcon, '菜单与悬浮入口使用同一翻译标识');
    const beforePages = await worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).filter(row => row.documentUrl.split(/[?#]/)[0] === chrome.runtime.getURL('index.html')).length);
    assert.equal(beforePages, 0);
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.locator('body').screenshot({ path: 'output/playwright/floating-popup.png' });
    const provider = popup.locator('#provider');
    const original = await provider.inputValue();
    await provider.click();
    await popup.locator('#provider:open').waitFor();
    await popup.screenshot({ path: 'output/playwright/popup-providers.png' });
    await popup.keyboard.press('Escape');
    await provider.selectOption('kimi');
    await popup.locator('#missing-key').waitFor();
    const spacing = await provider.evaluate(el => {
      const text = el.querySelector('selectedcontent');
      return { fits: text.scrollWidth <= text.clientWidth, right: el.getBoundingClientRect().right - text.getBoundingClientRect().right };
    });
    assert(spacing.fits && spacing.right >= 32, '最长服务名也需为下拉箭头保留独立空间');
    await provider.selectOption(original);
    const created = context.waitForEvent('page'); await open.click();
    const workspace = await created; await workspace.waitForURL(indexURL);
    await workspace.getByRole('textbox', { name: '输入要翻译的文本' }).waitFor();
    const again = await context.newPage();
    try {
      await again.goto(popupURL);
      const closed = again.waitForEvent('close');
      await again.getByRole('button', { name: '打开翻译界面', exact: true }).click(); await closed;
      assert.equal(await worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).filter(row => row.documentUrl.split(/[?#]/)[0] === chrome.runtime.getURL('index.html')).length), 1);
      assert.equal((await worker.evaluate(async () => chrome.tabs.query({ active: true, currentWindow: true })))[0].url, indexURL, '再次打开复用并激活已有翻译页');
    } finally { if (!again.isClosed()) await again.close(); }
    await workspace.close();
  } finally { if (!popup.isClosed()) await popup.close(); }
  await controlPanel(page, controls, worker, calls, indexURL);
  return { status: 'passed', mode: 'native-pointer-keyboard-and-extension-popup', checks: ['32px无阴影纯图标', '启停保持同一翻译图标', '菜单与悬浮图标一致', '点击区域不外扩', '拖动改变位置', '拖动不翻译', '拖动不滚屏或选择正文', '刷新恢复位置', '普通点击仍翻译', '开启时拖动不关闭或重发', '键盘Enter切换', '方向键移动', '窄窗口保持可见', '屏幕边缘限制', '服务名和箭头间距', '菜单首项打开独立页', '重复打开复用原页',
    '悬停和开关面板不翻译', '面板翻译后收起', '双语和仅译文就地切换', '切换服务保存并恢复原文不转发', '窄屏面板可见并打开独立页'] };
}

async function controlPanel(page, controls, worker, calls, indexURL) {
  await page.reload(); // 清空上一轮的段落缓存，让意外翻译也能被检测到。
  const floating = controls.locator('.float'), first = page.locator('#first');
  const translation = first.locator('[data-ct-owned="translation"]');
  const button = (root, name) => root.getByRole('button', { name, exact: true });
  const entry = button(controls, '控制面板');
  const panel = controls.getByRole('dialog', { name: '网页翻译', exact: true });
  const open = async () => { await floating.hover(); await entry.click(); await panel.waitFor(); };
  assert.equal(await floating.getAttribute('aria-pressed'), 'false');
  assert.equal(await translation.count(), 0);
  const before = calls.length;
  // 未配置的服务可能在发出 HTTP 请求前失败，直接记录本场景发往后台的翻译请求。
  const requests = await worker.evaluateHandle(() => {
    const providers = [];
    chrome.runtime.onMessage.addListener(message => {
      if (message.type === 'ct:page-translate') providers.push(message.provider);
    });
    return providers;
  });
  await floating.hover();
  await button(controls, '打开独立翻译页').waitFor();
  await entry.waitFor();
  assert.equal(await panel.isVisible(), false);
  for (const close of [() => page.keyboard.press('Escape'), () => page.mouse.click(1, 1), () => entry.click()]) {
    await open();
    await close();
    await panel.waitFor({ state: 'hidden' });
  }
  await open();
  await page.mouse.move(1, 1);
  assert.notEqual(await panel.getAttribute('aria-modal'), 'true');
  const select = name => panel.getByRole('combobox', { name, exact: true });
  for (const name of ['翻译服务', '目标语言', '译文样式']) {
    assert.equal(await select(name).evaluate(el => el.localName), 'select');
  }
  await select('目标语言').click();
  await page.keyboard.press('Escape');
  assert(await panel.isVisible(), '第一次 Esc 只关闭下拉选项');
  await button(panel, '翻译当前网页').evaluate(el => el.click());
  assert.equal(await floating.getAttribute('aria-pressed'), 'false', '页面模拟点击不能发起翻译');
  const hover = panel.locator('input[name=hover]');
  await hover.evaluate(el => el.click());
  assert.equal(await hover.isChecked(), false, '页面模拟点击不能开启悬停翻译');
  assert.deepEqual(await requests.jsonValue(), [], '悬停及开关面板不触发翻译');
  assert.equal(calls.length, before);
  await button(panel, '翻译当前网页').click();
  await panel.waitFor({ state: 'hidden' });
  await translation.waitFor();
  const node = await translation.elementHandle(), translated = calls.length;
  assert(translated > before, '点击主按钮后才请求翻译');
  const sent = await requests.jsonValue();
  await open();
  await button(panel, '显示原文').waitFor();
  await button(panel, '仅译文').click();
  await first.locator('[data-only]').waitFor();
  assert.equal(await first.locator('[data-ct-original]').isVisible(), false);
  await button(panel, '双语对照').click();
  await first.locator('[data-only]').waitFor({ state: 'detached' });
  await select('译文样式').click();
  await select('译文样式').locator('option[value=quote]').click();
  await first.locator('[data-style=quote]').waitFor();
  assert(await node.evaluate(el => el.isConnected), '切换阅读模式保留同一译文节点');

  const provider = select('翻译服务');
  for (const expected of ['kimi', 'microsoft']) {
    await provider.click();
    await provider.locator(`option[value="${expected}"]`).click();
    await worker.evaluate(async expected => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const settings = await chrome.storage.local.get('translation-settings-v1');
        if (settings['translation-settings-v1']?.provider === expected) return;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      throw new Error(`翻译服务没有保存为 ${expected}`);
    }, expected);
    await translation.waitFor({ state: 'detached' });
    await button(panel, '翻译当前网页').waitFor();
    assert.equal(await provider.inputValue(), expected);
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 320, height: 480 });
  await open();
  const launch = button(panel, '打开独立翻译页');
  await launch.hover();
  const rect = await panel.boundingBox();
  assert(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 320 && rect.y + rect.height <= 480, '窄屏贴边时面板在视口内');
  const [workspace] = await Promise.all([page.context().waitForEvent('page'), launch.click()]);
  try { await workspace.waitForURL(indexURL); } finally { await workspace.close(); }
  assert.deepEqual(await requests.jsonValue(), sent, '切换阅读模式和服务不重发或转发原文');
  assert.equal(calls.length, translated);
}
