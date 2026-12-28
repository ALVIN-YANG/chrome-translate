import assert from 'node:assert/strict';

export default async function pronunciation(page) {
  const context = page.context(), worker = context.serviceWorkers()[0];
  const app = await context.newPage();
  await worker.evaluate(() => chrome.storage.local.set({
    'translation-settings-v1': { provider: 'deepseek', providers: { deepseek: { key: 'fixture' } } },
  }));
  await context.route('https://api.deepseek.com/chat/completions', async route => {
    const term = route.request().postDataJSON().messages.at(-1).content;
    const result = term.includes('纪元') ? { translation: 'epoch' } : {
      translation: '纪元', context: '名词。历史上一个重要时期的开端。',
      example: '这次发现开启了一个新纪元。', exampleTranslation: 'The discovery marked the start of a new epoch.',
      alternatives: [{ text: '训练轮次', context: '机器学习中，模型完整遍历一次训练集。',
        example: '我们训练了十轮。', exampleTranslation: 'We trained for ten epochs.' }],
    };
    await route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(result) }, finish_reason: 'stop' }] } });
  });
  await app.goto(await worker.evaluate(() => chrome.runtime.getURL('index.html')));
  const input = app.locator('#source-text'), ipa = app.locator('#source-ipa');
  await input.fill('Epoch');
  await ipa.locator('span').nth(1).waitFor();
  assert.match(await ipa.textContent(), /英.*ɛpɒk.*美.*ɛpək/);
  await app.locator('.alternative-example-translation').first().waitFor();
  await app.screenshot({ path: 'output/playwright/epoch.png', fullPage: true });
  for (const width of [320, 390, 768]) {
    await app.setViewportSize({ width, height: 810 });
    await app.evaluate(() => new Promise(requestAnimationFrame));
    assert.ok(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `查词页面在 ${width}px 出现横向溢出`);
    const bounds = await ipa.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
    if (width === 390) await app.screenshot({ path: 'output/playwright/epoch-narrow.png', fullPage: true });
  }
  await app.setViewportSize({ width: 1440, height: 980 });
  await app.reload();
  await ipa.locator('span').nth(1).waitFor();
  await app.locator('#source-language').selectOption('fr');
  assert.equal(await ipa.textContent(), '');
  await app.locator('#source-language').selectOption('auto');
  await input.fill('纪元');
  await app.locator('.alternative-entry .phonetics').first().waitFor();
  assert.equal(await ipa.textContent(), '');
  await input.fill('hello');
  await input.fill('hello world');
  await app.locator('#translation-status[data-status=success]').waitFor();
  assert.equal(await ipa.textContent(), '');
  await page.reload();
  await page.locator('.float').waitFor();
  await page.locator('#first').evaluate(el => { el.textContent = 'Epoch'; });
  await page.locator('#first').dblclick({ position: { x: 15, y: 15 } });
  await page.getByRole('button', { name: '翻译选中文字' }).click();
  await page.locator('.source-ipa span').nth(1).waitFor();
  await page.locator('.entry-text').first().waitFor();
  assert.match(await page.locator('.source-ipa').textContent(), /英.*ɛpɒk.*美.*ɛpək/);
  await page.locator('.panel').screenshot({ path: 'output/playwright/epoch-selection.png' });
  return { status: 'passed', mode: 'packaged-local-ipa', checks: ['DeepSeek 单词双音标', '恢复会话', '手选非英语隐藏', '英文候选音标', '快速改词', '划词音标'] };
}
