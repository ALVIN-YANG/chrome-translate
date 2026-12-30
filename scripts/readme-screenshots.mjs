// 只加载本地构建。文章和翻译返回值固定，截图中的控件、音标和排版均由扩展生成。
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const paragraphs = [
  ['The first starlight', '最初的星光'],
  ['The first stars lit up the darkness and marked a new epoch in the history of the universe.',
    '第一批恒星照亮了黑暗，开启了宇宙历史的新纪元。'],
  ['Light takes time to travel. When we look at a distant galaxy, we see it as it was long ago.',
    '光的传播需要时间。望向遥远的星系时，我们看到的是它很久以前的模样。'],
];
const translations = new Map(paragraphs);
const word = {
  translation: '纪元', context: '名词。历史上具有鲜明特征的一段时期。',
  example: '第一批恒星开启了一个新纪元。', exampleTranslation: 'The first stars marked a new epoch.',
  alternatives: [{ text: '训练轮次', context: '在机器学习中，指模型完整遍历一次训练集。',
    example: '我们把模型训练了十轮。', exampleTranslation: 'We trained the model for ten epochs.' }],
};

const article = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Orbit · Sky notes</title>
<style>
  body{margin:0;color:#182843;font:20px/1.6 Georgia,serif}
  section{position:relative;overflow:hidden;color:white;padding:30px 7% 15px;
    background:radial-gradient(ellipse at 80% 104%,#7198ee 0,#3455b2 31%,transparent 68%),linear-gradient(120deg,#101c42,#223679)}
  nav{font:600 12px system-ui;text-transform:uppercase;letter-spacing:.21em;color:#c2d5ff}
  h1{font:normal 48px/1.14 Georgia,serif;letter-spacing:-.02em;margin:23px 0 0}
  section::before,section::after{content:"";position:absolute;border-radius:50%}
  section::before{width:298px;height:298px;right:8%;top:25%;
    background:radial-gradient(circle at 72% 75%,#101c42 38%,#4353a8 65%,#9eccff 78%,#fff 85%);
    box-shadow:inset 4px 3px 6px #d3f4ff,0 -6px 30px #9cdeff75}
  section::after{width:520px;height:106px;right:-5%;top:42%;transform:rotate(-23deg);border:1px solid #d6edff94;mask-image:linear-gradient(transparent 26%,black 72%)}
  i{position:absolute;top:55px;right:13%;height:9px;width:9px;border-radius:50%;background:white;box-shadow:0 0 13px #fff}
  p{margin:28px 5%;max-width:calc(95% - 420px)}
  a{color:#245fd2;text-underline-offset:4px}
</style><body><main>
<section><i></i><nav>Orbit &nbsp; / &nbsp; Sky notes &nbsp; 01</nav><h1>${paragraphs[0][0]}</h1></section>
<p>${paragraphs[1][0].replace('epoch', '<span id="term">epoch</span>')}</p>
<p>${paragraphs[2][0].replace('distant galaxy', '<a href="#galaxy">distant galaxy</a>')}</p>
</main></body></html>`;

const dist = resolve('dist');
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true, deviceScaleFactor: 1, reducedMotion: 'reduce',
  viewport: { width: 994, height: 624 },
  args: ['--disable-gpu', `--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
context.setDefaultTimeout(8000);
// 用 Chromium 自带的编码器压缩截图，无需另装图片工具。
async function shot(page, name, region = page) {
  const png = await region.screenshot({ animations: 'disabled' });
  const webp = await page.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.8).split(',')[1];
  }, png.toString('base64'));
  await writeFile(`docs/assets/${name}.webp`, Buffer.from(webp, 'base64'));
}
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().version), version, '请先执行 npm run build');
  await context.route('**/*', route => route.request().url().startsWith('chrome-extension://') ? route.continue() : route.abort());
  await context.route('https://orbit.test/', route => route.fulfill({ contentType: 'text/html', body: article }));
  await context.route('https://orbit.test/notes', route => route.fulfill({ contentType: 'text/html',
    body: `<!doctype html><html lang="en"><style>body{margin:26px 0;background:#eff4fc;color:#182843;
      font:23px Georgia,serif;text-align:center}</style>The first stars marked a new <span id="term">epoch</span>.</html>` }));
  await context.route('https://edge.microsoft.com/translate/translatetext?*', route => route.fulfill({
    json: route.request().postDataJSON().map(text => ({
      detectedLanguage: { language: 'en' }, translations: [{ text: translations.get(text), to: 'zh-Hans' }],
    })),
  }));
  await context.route('https://api.deepseek.com/chat/completions', route => route.fulfill({
    json: { choices: [{ message: { content: JSON.stringify(word) }, finish_reason: 'stop' }] },
  }));
  const settings = (provider, floating = true) => worker.evaluate(({ provider, floating }) => chrome.storage.local.set({
    'translation-settings-v1': { provider, page: { style: 'quote', floating }, providers: { deepseek: { key: 'fixture' } } },
  }), { provider, floating });
  await settings('microsoft');
  const page = context.pages()[0];
  await page.goto('https://orbit.test/');
  await page.locator('.float').click();
  await page.mouse.move(0, 0);
  await page.locator('p [data-style=quote]').nth(1).waitFor();
  assert.deepEqual(await page.locator('[aria-label="译文"]').allTextContents(), [...translations.values()]);
  await page.locator('.float').hover();
  await page.getByRole('button', { name: '控制面板', exact: true }).click();
  await page.getByRole('dialog', { name: '网页翻译' }).getByRole('button', { name: '显示原文' }).waitFor();
  await page.mouse.move(0, 0);
  await shot(page, 'webpage');

  const app = await context.newPage();
  const open = file => app.goto(new URL(file, worker.url()).href);
  const [tab] = await worker.evaluate(url => chrome.tabs.query({ url }), page.url());
  await worker.evaluate(id => chrome.tabs.update(id, { active: true }), tab.id);
  await open('popup.html');
  await app.waitForFunction(() => !document.getElementById('translate').disabled);
  await app.locator('#hover').check();
  await app.mouse.move(0, 0);
  await shot(app, 'popup', app.locator('body'));

  await settings('deepseek', false);
  await page.setViewportSize({ width: 434, height: 584 });
  await page.goto('https://orbit.test/notes');
  await page.locator('[data-ct-owned="controls"]').waitFor({ state: 'attached' });
  await page.locator('#term').dblclick();
  const toolbar = page.getByRole('toolbar', { name: '划词操作' });
  await toolbar.getByRole('button', { name: '翻译选中文字' }).click();
  await page.mouse.move(0, 0);
  await page.locator('.source-ipa span').nth(1).waitFor();
  await page.getByText('训练轮次', { exact: true }).waitFor();
  const panel = page.locator('.panel');
  assert.ok(await panel.evaluate(el => el.scrollHeight === el.clientHeight));
  await shot(page, 'selection');

  await app.setViewportSize({ width: 1080, height: 804 });
  await open('index.html');
  await app.locator('#source-text').fill('Epoch');
  await app.locator('#source-ipa span').nth(1).waitFor();
  await app.getByText('训练轮次', { exact: true }).waitFor();
  await app.locator('#source-text').blur();
  await shot(app, 'workspace');
  await app.setViewportSize({ width: 812, height: 900 });
  await open('services.html');
  await app.locator('#service-provider').selectOption('deepseek');
  await app.getByText('已配置 DeepSeek Key，无需重复填写。').waitFor();
  await app.locator('#zh-voice').selectOption('tide');
  await app.locator('#en-speed').press('ArrowLeft');
  await app.locator('h1').click();
  assert.equal(await app.locator('#zh-value').textContent(), '1.0×');
  assert.equal(await app.locator('#en-value').textContent(), '0.9×');
  await shot(app, 'voice-settings');
} finally {
  await context.close();
}
