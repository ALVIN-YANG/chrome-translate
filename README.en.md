<h1 align="center"><img src="public/icons/128.png" width="36" alt="Translation extension icon" align="absmiddle"> Chrome Translate</h1>

<p align="center"><strong>Translate text, look up pronunciations and read bilingual webpages.</strong><br>15 languages. No API key needed to start.</p>

<p align="center">
  <a href="README.md">中文</a> ·
  <a href="#install">Install</a> ·
  <a href="#bilingual-webpages">Web</a> ·
  <a href="#voices">Voices</a> ·
  <a href="docs/免费模型说明.md">Free&nbsp;options</a>
</p>

<p align="center">
  <a href="docs/assets/workspace.webp"><img src="docs/assets/workspace.webp" width="768" alt="Epoch in the text workspace with British and American IPA on the left and meanings, examples and playback controls on the right"></a>
</p>

<p align="center"><sub><a href="#text-workspace-and-providers">Text workspace</a> · v0.9.1 · Preset translations · Click to enlarge</sub></p>

## Install

Requires **Chrome 120 or later**. Microsoft translation and local system voices are enabled by default.

- **Download a build.** Extract `translate-chrome-*.zip` from [Releases](https://github.com/ALVIN-YANG/chrome-translate/releases/latest) into a permanent folder. For the IPA and DeepSeek voice features shown here, choose v0.9.0 or later. If unavailable, build from source below.
- **Build the current code.** With Node.js 22 or later, run `npm ci` and `npm run build` at the repository root. Load the resulting `dist/` directory. GitHub’s “Code → Download ZIP” provides the source.

Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the folder directly containing `manifest.json`. Refresh an English article and press <kbd>Alt</kbd> + <kbd>A</kbd>. On macOS, use <kbd>Option</kbd> for <kbd>Alt</kbd>.

To update, replace or rebuild the files in the same folder, reload the extension, then refresh the workspace and webpages. Keep the folder in place.

## Bilingual webpages

**Click the floating button** to translate the article. Click again to restore the original. Hover to reveal shortcuts for the text workspace and the **control panel**, or right-click the button to open the panel directly.

<p align="center">
  <a href="docs/assets/webpage.webp"><img src="docs/assets/webpage.webp" width="704" alt="The first starlight with inline Chinese translations and a floating control panel for provider, language, reading mode and style"></a>
</p>

| To do this | Use |
| --- | --- |
| Read an article in two languages | <kbd>Alt</kbd> + <kbd>A</kbd> or the round button on the page. Repeat to restore the original. |
| Change provider or target language | Choose in the panel, then click **翻译当前网页**. Changing either restores the original. Text goes to the new provider only when you start translation. |
| Read one paragraph | Enable Shift-hover in the control panel. With page translation off, hold <kbd>Shift</kbd> over a paragraph. Release to dismiss. |
| Include navigation and sidebars | <kbd>Alt</kbd> + <kbd>W</kbd> or **翻译整个页面** in the menu. |
| Hide the original | Switch between **双语对照** (bilingual) and **仅译文** (translation only) in the panel. Both modes and all four styles reuse existing translations. |

### Select, translate, listen

Select `epoch` and choose **翻译** to compare its meaning in astronomy with its use in machine learning. Choose **朗读** to hear the original directly. **Selecting text alone sends no request.**

<p align="center">
  <a href="docs/assets/popup.webp"><img src="docs/assets/popup.webp" width="280" alt="Toolbar with bilingual mode, quote styling and Shift-hover enabled"></a>
  <a href="docs/assets/selection.webp"><img src="docs/assets/selection.webp" width="338" alt="Lookup for epoch with British and American IPA, two meanings and bilingual examples"></a>
</p>

- **Pronunciation.** The built-in [IPA Dict](https://github.com/open-dict-data/ipa-dict) supplies British and American IPA for English words, including English translation candidates. IPA lookup runs locally.
- **Listening.** Play individual translations and examples. Pause, resume or stop the selected original. Changing the selection cancels playback. Press <kbd>Esc</kbd> to stop or close the panel.
- **Copying.** Select the text you need, copy one meaning or copy them all. The context menu also supports selection and page translation.

<details>
<summary>Page coverage, caching and shortcuts</summary>

The extension prioritizes paragraphs near the viewport and continues as you scroll. Translations appear below the originals. Translation-only mode hides simple paragraphs once translated and leaves originals with links, code or controls visible. Code blocks, forms, inputs, editable areas and explicitly excluded content are skipped.

New or edited paragraphs are translated once stable. The extension reuses results after a site rerenders and offers a retry if conflicts persist. Switching styles or reopening translation on the same page reuses the in-memory cache. Changing providers or target languages, reloading or navigating requires another explicit start. In-page anchor jumps keep translations.

Only regular HTTP/HTTPS text pages are supported. PDFs, images, subtitles, subframes and site Shadow DOM are outside the current scope. Browser pages, the extension marketplace and local files cannot be injected. Drag the floating button or use the arrow keys to adjust its saved position. The menu has separate toggles for the floating button and selection toolbar. Edit shortcuts at `chrome://extensions/shortcuts`.

</details>

## Voices

Local system voices are the default. For **DeepSeek**, save your API key once under **设置** in the text workspace, then choose DeepSeek in **朗读声音**. An existing translation key works automatically. You can keep another provider for translation.

<p align="center">
  <a href="docs/assets/voice-settings.webp"><img src="docs/assets/voice-settings.webp" width="520" alt="DeepSeek voice settings with Chinese Tide at 1.0×, English Stella at 0.9×, individual previews and a clear-cache button"></a>
</p>

- **Separate settings.** Choose Stella or Tide and a speed from 0.5× to 2.0× for each language. Preview and save. Originals, translations, examples and selections use the matching voice. Other languages use the Chinese settings.
- **Streaming.** Playback begins as audio arrives. [DeepSeek speech synthesis](https://api-docs.deepseek.com/guides/tts/) is billed by character, including new voice previews.
- **Local replay.** When playback ends, the button returns to **朗读**. DeepSeek reuses cached audio for the same key, voice, language and text, even after a speed change. Long passages are cached by segment. Incomplete segments require a new request. The cache holds up to 32 MiB for seven days. Clear it in voice settings.

<details>
<summary>System voices, Zhipu, Tencent Cloud, MiniMax and other speech services</summary>

System speech uses voices installed on the device. If a matching voice is missing, the extension displays a message and copying still works. Cloud charges, supported languages and voice availability depend on your account. See [free options and limits](docs/免费模型说明.md).

| Service | Setup |
| --- | --- |
| Zhipu GLM-TTS | Reuse the translation key and choose from seven voices. [Speech API](https://docs.bigmodel.cn/api-reference/模型-api/文本转语音) |
| Tencent Cloud | Activate speech in the [console](https://console.cloud.tencent.com/tts) and enter a sub-account SecretId and SecretKey. Choose from four Chinese voices. English uses WeJack. Claim the [free allowance](https://cloud.tencent.com/document/product/1073/34112) first. Charges can apply after expiry or exhaustion. |
| MiniMax | Enter an API key. Try `speech-2.8-turbo` with voice ID `Chinese (Mandarin)_Gentleman` or leave the ID empty for automatic Chinese and English voice selection. |
| SiliconFlow | Reuse a translation key or enter a separate speech key. |
| OpenAI, ElevenLabs and custom services | Enter the base URL, model and voice ID as needed. Supported protocols include OpenAI Audio Speech, MiniMax and ElevenLabs. |

Custom remote endpoints require HTTPS. Loopback services on `localhost` or `127.0.0.1` may use HTTP. Enter the base URL without credentials, query parameters or fragments. The extension appends the API path and rejects redirects.

</details>

## Text workspace and providers

Choose **打开翻译界面** in the toolbar and paste text to translate. Chinese defaults to English. Other languages default to Chinese. Use the selectors above the two columns to override either language.

Translation waits for IME confirmation. Play the original before the translation arrives. Editing the input or switching languages stops playback. New input cancels old requests. If a translation fails, the previous result stays labeled and available for copying or playback.

The toolbar reuses an open workspace tab. Refreshing restores the current session. Clearing the text gives you eight seconds to undo. Input is limited to 10,000 characters. Baidu also applies a 6,000-byte limit.

### Translation providers

| Provider | Credentials | Default use |
| --- | --- | --- |
| Microsoft | None | Keyless translation with Bing enrichment for short Chinese/English words |
| Baidu | App ID and secret | Official general text translation |
| Zhipu | API key | `glm-4.7-flash`, meanings and examples |
| SiliconFlow | API key | `tencent/Hunyuan-MT-7B`, dedicated translation |
| Gemini | Google AI Studio key | `gemini-3.1-flash-lite`, meanings and examples |
| DeepSeek | API key, editable model | `deepseek-flash`, meanings and examples |
| Kimi Coding Plan | Coding Plan key, editable model | `kimi-for-coding`, meanings |

Configure translation credentials from the workspace's **设置** (Settings) button. Failures do not trigger automatic retries or provider fallback. Microsoft uses a keyless Edge consumer endpoint without a third-party stability guarantee. Kimi's Coding Plan has its own permitted-use rules. Free tiers can have regional, quota, billing, and data-use restrictions. See the [provider notes](docs/免费模型说明.md), checked on 2026-12-28. Gemini's free tier may use content to improve Google's products.

The extension translates between Chinese, English, Japanese, Korean, French, German, Spanish, Portuguese, Russian, Italian, Arabic, Hindi, Thai, Vietnamese, and Indonesian. Arabic supports right-to-left reading. Short ambiguous input may need context. Generated meanings and examples can be inaccurate.

## Privacy

Text goes directly to the chosen translation or speech provider. Microsoft short-word enrichment also queries Bing Dictionary. Page URLs, cookies, and full HTML are not sent to translation providers.

Keys and preferences stay in trusted local extension storage without browser cloud sync. Content scripts receive public settings only. Workspace state uses tab `sessionStorage`. Browser session restoration may restore it. The extension has no translation-history database, relay backend, analytics, advertising, or remote scripts.

The extension requests `storage`, `contextMenus`, `offscreen`, and access to normal HTTP/HTTPS pages. No microphone, clipboard-read, `tabs`, or browsing-history permission is requested. Cached DeepSeek audio can reveal the words spoken. Incognito tabs skip the cache. Cloud audio is synthesized and played in a trusted offscreen document. Cancelling a request does not guarantee that server computation or billing stops. See [data and permissions](docs/隐私说明.md) and [SECURITY.md](SECURITY.md).

## Develop and verify

Use Node.js 22+.

```sh
git clone https://github.com/ALVIN-YANG/chrome-translate.git
cd chrome-translate
npm ci
npm run check
npx playwright install --no-shell chromium
npm run test:browser
npm run package
```

The browser suite extracts the actual ZIP and loads it in isolated Chromium profiles. It tests translation, copy, voice configuration compatibility, audio controls, CSP, keyboard access, and dynamic pages using fixture responses and a local test tone. It needs no real keys. Linux may require `--with-deps` for browser dependencies.

[GitHub Actions](https://github.com/ALVIN-YANG/chrome-translate/actions/workflows/check.yml) checks Node 22/24 and Chromium. ZIP and SHA-256 files go to `output/release/`. Failed browser checks preserve screenshots and traces. Controlled checks do not prove account authorization, translation quality, or human listening quality. See [validation notes](docs/验证记录.md).

`npm run dev` opens a workspace preview at `http://127.0.0.1:4173`. Selection and webpage translation require the installed extension. Preview keys stay in current-page memory and clear on refresh.

Run `node scripts/readme-screenshots.mjs` to generate the five WebP screenshots shared by both READMEs from the current `dist/`. It uses a temporary Chromium profile and preset responses without real credentials.

Model translation and cloud speech use [AI SDK](https://ai-sdk.dev/docs/introduction) providers plus a MiniMax SpeechModelV4 adapter. DeepSeek, Zhipu and Tencent Cloud speech use their native APIs, as do Microsoft and Baidu translation. Positioning uses [Floating UI](https://floating-ui.com/) and icons use [Lucide](https://lucide.dev/). Dependency licenses are included in the package.

## License

Source and documentation use the [MIT License](LICENSE). The separate British IPA wordlist uses GPL v3. See the [dataset licenses](public/IPA_LICENSES.txt). Provider accounts and APIs remain subject to their own terms.

[Report an issue](https://github.com/ALVIN-YANG/chrome-translate/issues/new/choose) · [Contributing](CONTRIBUTING.md) · [Code map](docs/架构说明.md) · [Release instructions](docs/发布说明.md) · [Roadmap](docs/路线图.md)
