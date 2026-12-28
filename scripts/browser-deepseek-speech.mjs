import assert from 'node:assert/strict';

function silence() {
  const wav = Buffer.alloc(44 + 48000 * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  return wav;
}

export default async function deepseekSpeech(page) {
  const context = page.context(), worker = context.serviceWorkers()[0], calls = [];
  // Chrome 的 offscreen 文档不在 Playwright 普通页面路由内，单独拦截其请求。
  await worker.evaluate(() => chrome.offscreen.createDocument({
    url: 'offscreen.html', reasons: ['BLOBS'], justification: '测试播放 WAV',
  }));
  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const { targetId } = targetInfos.find(target => target.url === new URL('offscreen.html', worker.url()).href);
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId });
  let sequence = 0;
  const send = (method, params) => cdp.send('Target.sendMessageToTarget', {
    sessionId, message: JSON.stringify({ id: ++sequence, method, params }),
  });
  const ready = new Promise((resolve, reject) => cdp.on('Target.receivedMessageFromTarget', event => {
    if (event.sessionId !== sessionId) return;
    const message = JSON.parse(event.message);
    if (message.id === 1) return message.error ? reject(new Error(message.error.message)) : resolve();
    if (message.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = message.params;
    if (request.url !== 'https://api.deepseek.com/v1/tools/tts') return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    calls.push({ ...JSON.parse(request.postData), authorized: (request.headers.Authorization || request.headers.authorization) === 'Bearer fixture-speech-key' });
    return send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'audio/wav' }], body: silence().toString('base64') });
  }));
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  await ready;
  await page.goto(await worker.evaluate(() => chrome.runtime.getURL('services.html')));
  await page.locator('#service-provider').selectOption('deepseek');
  await page.locator('#deepseek-settings').waitFor();
  await page.locator('#save-service').click();
  await page.getByText('请先在翻译设置中保存 DeepSeek API Key。', { exact: true }).waitFor();
  assert.equal(calls.length, 0);
  const app = await context.newPage();
  await app.goto(await worker.evaluate(() => chrome.runtime.getURL('index.html#settings')));
  await app.locator('#settings-provider').selectOption('deepseek');
  await app.locator('#field-key').fill('fixture-speech-key');
  await app.locator('#save-settings').click();
  await app.locator('#settings-dialog').waitFor({ state: 'hidden' });
  await page.reload();
  await page.locator('#service-provider').selectOption('deepseek');
  await page.getByText('已配置 DeepSeek Key，无需重复填写。').waitFor();
  assert.equal(await page.locator('#cloud-fields').isVisible(), false);
  assert.equal(await page.locator('#deepseek-voice').inputValue(), 'stella');
  await page.locator('#deepseek-voice').selectOption('tide');
  await page.locator('#service-speed').press('ArrowRight');
  assert.equal(await page.locator('#speed-value').textContent(), '1.1×');
  await page.locator('#test-service').click();
  await page.locator('#service-status').filter({ hasText: '已开始试听' }).waitFor();
  assert.equal(calls[0].voice_id, 'tide');
  await page.locator('#save-service').click();
  await page.getByText('设置已保存，下一次朗读时生效。').waitFor();
  await page.reload();
  await page.locator('#deepseek-voice').waitFor();
  assert.equal(await page.locator('#deepseek-voice').inputValue(), 'tide');
  assert.equal(await page.locator('#service-speed').inputValue(), '1.1');
  const storage = await worker.evaluate(() => chrome.storage.local.get('selection-services-v1'));
  assert(!JSON.stringify(storage).includes('fixture-speech-key'));
  await page.screenshot({ path: 'output/playwright/deepseek-speech.png', fullPage: true });
  await context.route('https://edge.microsoft.com/translate/translatetext?*', route => route.fulfill({ json: [
    { detectedLanguage: { language: 'en' }, translations: [{ text: '朗读原文。' }] },
  ] }));
  await app.locator('#source-text').fill('Read the source.');
  await app.locator('#translation-status[data-status=success]').waitFor();
  await app.locator('#read-source').click();
  await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
  assert.equal(calls.at(-1).text, 'Read the source.');
  await app.locator('#read-result').click();
  await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
  assert.equal(calls.at(-1).text, '朗读原文。');
  assert(calls.every(call => call.authorized && call.voice_id === 'tide'));
  return { status: 'passed', mode: 'controlled-wav', checks: ['缺少 Key 阻止保存', '复用翻译配置', '音色试听与保存', '独立页原文译文播放'] };
}
