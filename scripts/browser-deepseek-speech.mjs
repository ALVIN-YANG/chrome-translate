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
    const tencent = request.url === 'https://tts.tencentcloudapi.com/';
    const zhipu = request.url === 'https://open.bigmodel.cn/api/paas/v4/audio/speech';
    if (!tencent && !zhipu && request.url !== 'https://api.deepseek.com/v1/tools/tts') {
      return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    }
    const auth = request.headers.Authorization || request.headers.authorization;
    const authorized = tencent ? auth?.startsWith('TC3-HMAC-SHA256 Credential=fixture-id/')
      : auth === (zhipu ? 'Bearer fixture-glm-key' : 'Bearer fixture-speech-key');
    calls.push({ ...JSON.parse(request.postData), authorized });
    const pcm = calls.at(-1).format === 'pcm';
    const wav = silence().subarray(pcm ? 44 : 0).toString('base64');
    return send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: tencent ? 'application/json' : pcm ? 'audio/pcm' : 'audio/wav' }],
      body: tencent ? Buffer.from(JSON.stringify({ Response: { Audio: wav } })).toString('base64') : wav });
  }));
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  await ready;
  await page.goto(await worker.evaluate(() => chrome.runtime.getURL('services.html')));
  await page.locator('#service-provider').selectOption('deepseek');
  await page.locator('#preset-settings').waitFor();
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
  assert.equal(await page.locator('#zh-voice').inputValue(), 'stella');
  await page.locator('#zh-voice').selectOption('tide');
  await page.locator('#zh-speed').press('ArrowRight');
  assert.equal(await page.locator('#zh-value').textContent(), '1.1×');
  await page.locator('#en-speed').press('ArrowLeft');
  assert.equal(await page.locator('#en-value').textContent(), '0.9×');
  await page.locator('#preview-zh').click();
  await page.locator('#service-status').filter({ hasText: '已开始试听' }).waitFor();
  assert.equal(calls[0].voice_id, 'tide');
  assert.equal(calls[0].format, 'pcm');
  const playerStatus = () => worker.evaluate(() => chrome.runtime.sendMessage({target:'offscreen', type:'ct:audio-status'}));
  for (const status of ['paused', 'speaking']) {
    const state = await worker.evaluate(() => chrome.runtime.sendMessage({target:'offscreen', type:'ct:audio-pause'}));
    assert.equal(state.status, status);
  }
  await page.waitForFunction(async () => (await chrome.runtime.sendMessage({target:'offscreen', type:'ct:audio-status'})).status === 'idle');
  await page.locator('#preview-zh').click();
  await page.locator('#service-status').filter({ hasText: '已开始试听' }).waitFor();
  assert.equal((await playerStatus()).cached, true);
  assert.equal(calls.length, 1);
  await page.locator('#clear-cache').click();
  await page.getByText('本机语音缓存已清空。').waitFor();
  await page.locator('#preview-zh').click();
  await page.locator('#service-status').filter({hasText:'流式播放'}).waitFor();
  assert.equal(calls.length, 2);
  await page.locator('#preview-en').click();
  await page.locator('#service-status').filter({hasText:'已开始试听英文'}).waitFor();
  assert.equal(calls.at(-1).voice_id, 'stella');
  assert.match(calls.at(-1).text, /epoch/);
  await page.locator('#save-service').click();
  await page.getByText('设置已保存，下一次朗读时生效。').waitFor();
  await page.reload();
  await page.locator('#zh-voice').waitFor();
  assert.equal(await page.locator('#zh-voice').inputValue(), 'tide');
  assert.equal(await page.locator('#zh-speed').inputValue(), '1.1');
  assert.equal(await page.locator('#en-voice').inputValue(), 'stella');
  assert.equal(await page.locator('#en-speed').inputValue(), '0.9');
  const storage = await worker.evaluate(() => chrome.storage.local.get('selection-services-v1'));
  assert(!JSON.stringify(storage).includes('fixture-speech-key'));
  await page.screenshot({ path: 'output/playwright/deepseek-speech.png', fullPage: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 850});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({path: 'output/playwright/deepseek-' + width + '.png', fullPage:true});
  }
  await page.setViewportSize({width:1440, height:980});
  await context.route('https://edge.microsoft.com/translate/translatetext?*', route => route.fulfill({ json: [
    { detectedLanguage: { language: 'en' }, translations: [{ text: '朗读原文。' }] },
  ] }));
  await app.locator('#source-text').fill('Read the source.');
  await app.locator('#translation-status[data-status=success]').waitFor();
  const finished = async button => {
    await app.locator('#speech-status[data-status=idle]').waitFor({ state: 'attached' });
    assert.equal(await button.getAttribute('aria-pressed'), 'false', '自然结束后应释放当前朗读按钮');
    assert.equal(await button.locator('use').getAttribute('href'), '#i-speaker');
    assert.equal(await button.locator('span').textContent(), '朗读');
  };
  const replay = async button => {
    const before = calls.length;
    await button.click();
    await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
    assert.equal((await playerStatus()).cached, true);
    await finished(button);
    assert.equal(calls.length, before, '重播相同内容不重复合成');
  };
  const beforeReading = calls.length;
  await app.locator('#read-source').click();
  await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
  assert.equal(calls.at(-1).text, 'Read the source.');
  assert.equal(calls.at(-1).voice_id, 'stella');
  await finished(app.locator('#read-source'));
  await replay(app.locator('#read-source'));
  await app.locator('#read-result').click();
  await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
  assert.equal(calls.at(-1).text, '朗读原文。');
  assert.equal(calls.at(-1).voice_id, 'tide');
  await finished(app.locator('#read-result'));
  await replay(app.locator('#read-result'));
  assert.equal(calls.length - beforeReading, 2, '中英文各播两次，各只合成一次');
  await app.reload();
  await replay(app.locator('#read-source'));
  assert(calls.every(call => call.authorized));
  const select = page.locator('#service-provider');
  const preview = async () => {
    await page.locator('#test-service').click();
    await page.locator('#service-status').filter({ hasText: '已开始试听' }).waitFor();
    assert(calls.at(-1).authorized);
  };
  await select.selectOption('zhipu');
  await page.locator('#preset-settings').waitFor();
  await page.locator('#save-service').click();
  await page.getByText('请先在翻译设置中保存 智谱 API Key。', { exact: true }).waitFor();
  const [settings] = await Promise.all([context.waitForEvent('page'), page.locator('#preset-settings').click()]);
  await settings.locator('#settings-provider').selectOption('zhipu');
  await settings.locator('#field-key').fill('fixture-glm-key');
  await settings.locator('#save-settings').click();
  await settings.locator('#settings-dialog').waitFor({ state: 'hidden' });
  await settings.close();
  await page.bringToFront();
  await page.getByText('已配置 智谱 Key，无需重复填写。').waitFor();
  await page.locator('#preset-voice').selectOption('xiaochen');
  await preview();
  assert.equal(calls.at(-1).model, 'glm-tts');
  assert.equal(calls.at(-1).voice, 'xiaochen');
  assert.equal(calls.at(-1).speed, 1, 'DeepSeek 语速独立，不影响其他服务');
  await select.selectOption('tencent');
  await page.locator('#save-service').click();
  await page.getByText('请填写腾讯云 SecretId 和 SecretKey。', { exact: true }).waitFor();
  await page.locator('#tencent-id').fill('fixture-id');
  await page.locator('#tencent-key').fill('fixture-secret');
  await page.locator('#preset-voice').selectOption('101004');
  await page.locator('#save-service').click();
  await page.getByText('设置已保存，下一次朗读时生效。').waitFor();
  await page.reload();
  await page.locator('#tencent-fields').waitFor();
  assert.equal(await page.locator('#preset-voice').inputValue(), '101004');
  assert.equal(await page.locator('#tencent-key').getAttribute('type'), 'password');
  assert.equal(await page.locator('#service-key').inputValue(), '');
  await page.screenshot({ path: 'output/playwright/tencent-speech.png', fullPage: true });
  await preview();
  assert.equal(calls.at(-1).VoiceType, 101004);
  await app.locator('#read-source').click();
  await app.locator('#speech-status[data-status=speaking]').waitFor({ state: 'attached' });
  assert.equal(calls.at(-1).VoiceType, 101050);
  assert.equal(calls.at(-1).Text, 'Read the source.');
  assert(calls.at(-1).authorized);
  await finished(app.locator('#read-source'));
  return { status: 'passed', mode: 'controlled-pcm-wav', checks: ['流式 PCM 播放与暂停恢复', '重播命中缓存', '清空缓存后重新合成', '中英文独立音色、语速和试听', '320 和 390 像素无横向溢出', '缺少 Key 阻止保存', 'DeepSeek 和智谱复用翻译配置', '腾讯云签名和音色切换', '音色试听与保存', '独立页原文译文播放', '自然结束恢复朗读按钮', '中英文各播两次只合成两次', '刷新后重播命中缓存'] };
}
