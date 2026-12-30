<h1 align="center"><img src="public/icons/128.png" width="36" alt="翻译插件图标" align="absmiddle"> Chrome Translate</h1>

<p align="center"><strong>粘贴文本即译，划词查音标，双语读网页。</strong><br>支持 15 种语言，翻译和朗读默认无需 Key。</p>

<p align="center">
  <a href="README.en.md">English</a> ·
  <a href="#安装">安装</a> ·
  <a href="#网页双语">网页双语</a> ·
  <a href="#朗读声音">朗读声音</a> ·
  <a href="docs/免费模型说明.md">免费方案</a>
</p>

<p align="center">
  <a href="docs/assets/workspace.webp"><img src="docs/assets/workspace.webp" width="768" alt="独立翻译页查询 Epoch，左栏显示英美音标，右栏按语境列出词义、例句和朗读按钮"></a>
</p>

<p align="center"><sub><a href="#独立文本翻译">翻译主界面</a> · v0.9.1 · 预设译文 · 点击放大</sub></p>

## 安装

适用于 **Chrome 120 及以上版本**。默认使用微软翻译和设备上的系统声音。

- **直接安装**　从 [Releases](https://github.com/ALVIN-YANG/chrome-translate/releases/latest) 下载 `translate-chrome-*.zip`，解压到固定文件夹。如需图中的英美音标和 DeepSeek 朗读，请选择 v0.9.0 或以上版本。如果尚未发布，可按下方说明构建。
- **使用当前源码**　安装 Node.js 22 或以上版本，在仓库根目录执行 `npm ci` 和 `npm run build`，加载生成的 `dist/`。GitHub 的 “Code → Download ZIP” 下载的是源码。

在 `chrome://extensions` 开启「开发者模式」，点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的文件夹。刷新一篇已打开的英文文章，按 <kbd>Alt</kbd> + <kbd>A</kbd> 试读。macOS 用 <kbd>Option</kbd> 代替 <kbd>Alt</kbd>。

更新时在原目录覆盖文件或重新构建，点击扩展的「重新加载」，再刷新网页和独立翻译页。请保留安装目录。

## 网页双语

**单击悬浮球**翻译正文，再点一次恢复原文。悬停时，点外链箭头打开独立翻译页，点调节按钮打开**控制面板**。也可以右键单击悬浮球直接打开面板。

<p align="center">
  <a href="docs/assets/webpage.webp"><img src="docs/assets/webpage.webp" width="704" alt="「最初的星光」逐段显示中英对照，右侧悬浮球展开控制面板，可切换服务、目标语言、阅读模式和译文样式"></a>
</p>

| 想做什么 | 操作 |
| --- | --- |
| 对照读正文 | 按 <kbd>Alt</kbd> + <kbd>A</kbd> 或点网页右侧的圆形按钮，再操作一次恢复原文 |
| 更换服务或目标语言 | 在控制面板中选择，点「翻译当前网页」开始。切换时先恢复原文，确认前不会把正文发给新服务 |
| 只看一段 | 在控制面板开启「Shift 悬停翻译」，关闭整页翻译后按住 <kbd>Shift</kbd> 悬停，松开即收起 |
| 连导航和侧栏一起翻译 | 按 <kbd>Alt</kbd> + <kbd>W</kbd> 或选择「翻译整个页面」 |
| 临时隐藏原文 | 在控制面板切换「双语对照」和「仅译文」，可选默认、高亮、下划线、引用线四种样式。切换时复用已有译文 |

### 划词翻译与朗读

选中 `epoch`，点「翻译」就能对比文章里的「纪元」和机器学习里的「训练轮次」。点「朗读」可以直接听原文。**仅选中文字不会发起请求。**

<p align="center">
  <a href="docs/assets/popup.webp"><img src="docs/assets/popup.webp" width="280" alt="网页翻译菜单，双语对照、引用线和 Shift 悬停已启用"></a>
  <a href="docs/assets/selection.webp"><img src="docs/assets/selection.webp" width="338" alt="选中 epoch 后查到英美音标、纪元和训练轮次两种词义及双语例句"></a>
</p>

- **查读音**　英文单词的英式、美式音标来自内置的 [IPA Dict](https://github.com/open-dict-data/ipa-dict)。中译英时也会为收录的单词标注音标，查询音标无需联网。
- **听例句**　译法和例句可以单独朗读，原文朗读支持暂停、继续和停止。换选区会取消旧朗读，按 <kbd>Esc</kbd> 可停止或关闭浮层。
- **复制译文**　可选中文字、复制单项或全部译法。也可以通过右键菜单翻译选中文字或当前网页。

<details>
<summary>网页翻译范围、缓存与快捷键</summary>

默认先处理视口附近的正文，随滚动继续。译文显示在原文下方。「仅译文」只折叠已翻译成功的简单段落，带链接、代码和交互控件的段落保留原文。表单、输入框、可编辑区域、代码块和标记为不翻译的内容会跳过。

新增或修改的正文稳定后会继续翻译。网站反复重绘时会尝试复用结果，持续冲突时暂停并提供重试。切换样式或在同一页重新开启可复用内存中的译文。切换服务、目标语言、刷新或跳转后需要重新开启，同页锚点跳转保留翻译。

支持普通 HTTP/HTTPS 网页的文字，暂不处理 PDF、图片、视频字幕、子框架或网站的 Shadow DOM。浏览器内置页、扩展商店和本地文件不支持注入。右侧按钮可拖动或用方向键微调，位置自动保存。划词和悬浮按钮可分别关闭，快捷键可在 `chrome://extensions/shortcuts` 修改。

</details>

## 朗读声音

默认使用设备本地声音。要用 **DeepSeek**，在独立翻译页的「设置」保存一次 API Key，然后打开「朗读声音」，选择 DeepSeek。已有 Key 可直接复用，翻译仍可用其他服务。

<p align="center">
  <a href="docs/assets/voice-settings.webp"><img src="docs/assets/voice-settings.webp" width="520" alt="DeepSeek 朗读设置，中文用暗潮 1.0 倍速，英文用海星 0.9 倍速，可分别试听和清空本机缓存"></a>
</p>

- **分语言设置**　中文和英文可分别选海星（女声）或暗潮（男声），各自调节 0.5–2.0 倍语速。试听后保存，原文、译文、例句和划词都会按语言切换。其他语言沿用中文设置。
- **流式播放**　收到首批音频即可开播。[DeepSeek 语音合成](https://api-docs.deepseek.com/zh-cn/guides/tts/)按字符计费，首次试听也会计费。
- **本机缓存**　DeepSeek 朗读结束后，按钮会恢复为「朗读」。同一 Key、音色、语言和文字命中缓存时，重播不会再请求合成，改语速也能复用。长文按段缓存，合成中断的片段需要重新请求。缓存上限 32 MiB，保留 7 天，可在此页清空。

<details>
<summary>系统声音、智谱、腾讯云、MiniMax 和其他语音服务</summary>

系统朗读只用设备上的本地声音。如果没有安装匹配的声音，插件会提示，仍可复制译文。云端服务的费用、可用语言和音色受账号权限影响，详见[免费方案与限制](docs/免费模型说明.md)。

| 服务 | 配置 |
| --- | --- |
| 智谱 GLM-TTS | 复用智谱翻译 Key，可选彤彤、小陈等七种音色。[查看语音服务](https://docs.bigmodel.cn/api-reference/模型-api/文本转语音) |
| 腾讯云精品音色 | 在[控制台](https://console.cloud.tencent.com/tts)开通语音合成，填写子账号 SecretId 和 SecretKey。中文可选四种音色，英文自动用 WeJack。[免费资源包](https://cloud.tencent.com/document/product/1073/34112)需领取，过期或用尽后可能收费 |
| MiniMax | 填写 API Key。温润男声可用模型 `speech-2.8-turbo` 和音色 ID `Chinese (Mandarin)_Gentleman`，音色留空时按中英文自动选择 |
| 硅基流动 | 复用翻译 Key 或单独填写 |
| OpenAI、ElevenLabs、自定义服务 | 支持 OpenAI Audio Speech、MiniMax 或 ElevenLabs 协议，根据服务填写基础地址、模型和音色 ID |

自定义远程地址须使用 HTTPS，`localhost` 或 `127.0.0.1` 可用 HTTP。填写基础地址即可，插件会补全 API 路径。地址不能包含账户、查询参数或片段。

</details>

## 独立文本翻译

从工具栏点「打开翻译界面」，粘贴文本即可翻译。中文默认译为英文，其他语言默认译为中文。也可以在两栏顶部手动指定语言。

输入法选字期间不会发送请求。原文可以先朗读，修改文字或切换语言会停止播放。新输入会取消旧请求，翻译失败时会标明并保留上次结果，仍可复制和朗读。

再次打开会优先回到已有翻译页。刷新可恢复当前标签页的内容，清空后有 8 秒可以撤销。单次最多 10,000 个字符，百度另有 6,000 字节限制。

## 翻译服务

在独立页右上角「设置」填写凭据，使用「测试连接」检查。服务手动切换，失败时不会自动转发给另一家服务，也不自动重试。

| 服务 | 配置 | 用途 |
| --- | --- | --- |
| 微软翻译 | 无需 Key | 文本翻译，中英短词可补充必应词义 |
| 百度翻译 | APP ID、密钥 | 官方通用文本翻译，返回主译文 |
| 智谱 | API Key | `glm-4.7-flash`，支持词义候选和例句 |
| 硅基流动 | API Key | `tencent/Hunyuan-MT-7B`，专门翻译文本 |
| Gemini | Google AI Studio Key | `gemini-3.1-flash-lite`，支持词义候选和例句 |
| DeepSeek | API Key、模型 | 默认 `deepseek-flash`，支持词义候选和例句 |
| Kimi Coding Plan | Coding Plan Key、模型 | 默认 `kimi-for-coding`，支持词义候选 |

智谱、硅基流动和 Gemini 的免费模型仍需注册账号，可能有地区、额度和限流限制。免费政策核查于 2026-12-28，后续以厂商为准。申请入口及来源见 [免费模型说明](docs/免费模型说明.md)。Gemini 免费层内容可能用于改进 Google 产品，请勿输入敏感文本。

微软使用 Edge 的免 Key 接口，其长期稳定性没有第三方使用承诺。Kimi Code 面向个人编程场景，翻译用途需符合账号规则。权限拒绝时直接提示，不伪装客户端。

支持中文、英语、日语、韩语、法语、德语、西班牙语、葡萄牙语、俄语、意大利语、阿拉伯语、印地语、泰语、越南语和印尼语。短文本可能有歧义，可补充上下文。阿拉伯语支持从右向左阅读。词义候选和模型生成的例句也可能不准确，没有可靠候选时不强行凑数。

## 数据与权限

- 文字直接发送给当前选择的翻译或语音服务。微软中英短词补充还会查询必应。不会向翻译服务发送网页 URL、Cookie 或整份 HTML。
- Key 和偏好保存在本机 `chrome.storage.local`，不进行浏览器云端同步。普通网页脚本只收到服务名称、是否已配置及非敏感偏好，不能读取 Key。
- 独立页内容保存在标签页 `sessionStorage`，不含 Key。浏览器恢复标签页时可能恢复。项目不建立翻译历史库。
- DeepSeek 缓存的音频可还原朗读内容。无痕标签页跳过缓存，普通窗口可在朗读设置中手动清空。
- 云端音频在可信 offscreen 文档合成和播放。请求 `storage`、`contextMenus`、`offscreen` 及普通网页访问权限，不请求麦克风、剪贴板读取或浏览记录权限。
- 没有自建中转后端、统计 SDK、广告或远程脚本。取消请求不保证服务商停止计算或计费。

更多说明见 [数据与权限](docs/隐私说明.md)。安全漏洞请通过 [SECURITY.md](SECURITY.md) 私密报告，公开 Issue 中不要粘贴凭据或私人原文。

## 开发与验证

需要 Node.js 22 或更新版本。

```sh
git clone https://github.com/ALVIN-YANG/chrome-translate.git
cd chrome-translate
npm ci
npm run check
npx playwright install --no-shell chromium
npm run test:browser
npm run package
```

`npm run check` 执行 Node 测试并构建 `dist/`。浏览器检查使用 Playwright 自带 Chromium，在隔离配置中加载实际 ZIP，覆盖翻译、复制、声音配置兼容、音频控制、严格 CSP、键盘和动态正文。测试只使用受控响应与本机测试音，不需要真实 Key。Linux 可加 `--with-deps` 安装浏览器依赖。

[GitHub Actions](https://github.com/ALVIN-YANG/chrome-translate/actions/workflows/check.yml) 检查 Node.js 22/24 和 Chromium。失败保留截图与 trace，构建包包含第三方许可证。ZIP 与 SHA-256 输出在 `output/release/`。受控检查不代表真实账号权限、翻译质量或人工听感验收，历史证据见 [验证记录](docs/验证记录.md)。

```sh
npm run dev
```

打开 `http://127.0.0.1:4173` 可预览独立页。划词和网页翻译需要加载真实扩展。网页预览中的 Key 只保留在当前页面内存，刷新即清除。

运行 `node scripts/readme-screenshots.mjs` 可从当前 `dist/` 生成中英文 README 共用的五张 WebP 截图。脚本使用临时 Chromium 配置和固定响应，无需真实 Key。

模型翻译与云端语音使用 [AI SDK](https://ai-sdk.dev/docs/introduction) 及其官方 provider，MiniMax TTS 使用 SpeechModelV4 适配器。DeepSeek、智谱和腾讯云朗读以及微软与百度翻译使用各自协议。定位使用 [Floating UI](https://floating-ui.com/)，图标使用 [Lucide](https://lucide.dev/)。

## 贡献与许可

源码和文档采用 [MIT License](LICENSE)，依赖保留各自许可证。独立的英式音标词表沿用 GPL v3，详见[词表许可](public/IPA_LICENSES.txt)。服务商 API、账号与模型权限遵循各自条款。

[反馈问题](https://github.com/ALVIN-YANG/chrome-translate/issues/new/choose) · [贡献指南](CONTRIBUTING.md) · [代码入口](docs/架构说明.md) · [发布说明](docs/发布说明.md) · [路线图](docs/路线图.md)
