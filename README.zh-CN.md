# LLM Copy as Markdown

> 🌐 **语言切换**: [English](README.md) · [简体中文](README.zh-CN.md)

一款 Chrome 扩展，让你在 LLM 回答中**选中任意一部分文字**，复制时自动带上 Markdown 格式 —— 加粗、斜体、链接、代码块、公式都完整保留。

> 复制完整回答各家大模型网站都支持。本扩展解决的是它们都没做好的事：**只复制一部分**也能带上格式。

![version](https://img.shields.io/badge/version-0.1.0-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![platform](https://img.shields.io/badge/platform-Chrome-yellow)

## 支持的平台（v0.1）

- [x] **ChatGPT**（`chatgpt.com`、`chat.openai.com`）— 已实测可用
- [ ] Gemini（`gemini.google.com`）— 配置已写好，待真实站点调参
- [ ] Grok（`grok.com`）— 配置已写好，待真实站点调参
- [ ] DeepSeek（`chat.deepseek.com`）— 配置已写好，待真实站点调参

## 安装方法

### 从源码加载（开发者模式）

1. clone 本仓库或下载 ZIP 解压。
2. 打开 `chrome://extensions/`，右上角开启 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择本目录。
4. 打开支持的网站，选中回答中的一段文字，按 `Ctrl+C`（macOS 用 `⌘+C`）。
5. 粘贴到任何支持 Markdown 的编辑器（Typora、VS Code、Obsidian 等）。

按住 **Alt** 再复制可以绕过转换，直接复制纯文本。

## 工作原理

```
copy 事件（捕获阶段）
   │
   ├─ Selection.getRangeAt(0) → DOM Range
   ├─ processNode(root, range)  ← content.js 里的递归 DOM 遍历器
   │     ├─ Range 与 <strong> 相交？ → 输出 **…**
   │     ├─ Range 与 <em> 相交？    → 输出 *…*
   │     ├─ Range 与 <a> 相交？     → 输出 [文本](href)
   │     ├─ Range 在 <pre><code> 内？ → 输出带语言标记的代码块
   │     └─ 公式节点？              → 输出 $…$ 或 $$…$$
   ├─ stopImmediatePropagation + clearData
   │     （覆盖网页本身注册的 copy 监听器）
   └─ event.clipboardData.setData:
         text/plain    ← Markdown
         text/markdown ← Markdown
         text/html     ← 富文本（粘到 Notion/Word 时保留样式）
```

### 关于"只选加粗文字的一部分"

选中 `**he[llo wo]rld**`（即只选了 "llo wo"）会得到 `**llo wo**`。我们保留 `**` 标记的原因是：

- 用户的意图是"复制这段加粗文本"——标记是唯一能传达"原文是加粗"的信息。
- 大多数 Markdown 编辑器对 `**llo wo**` 都能正确渲染。
- 如果用户不想要标记，按住 Alt 即可复制纯文本。

实现细节见 [`content.js`](content.js) 里的 `processNode` / `emitStackBoundary` / `openMarker` / `closeMarker`。

## 边界情况与设计决策

| 场景 | 行为 |
|---|---|
| 选区完全在 `<strong>` 内部（例如粗体中间） | `**llo wo**` |
| 选区从 `<strong>` 内开始，延伸到外面 | `**llo wo**` + 后续纯文本 |
| 选区跨越多个段落 | 中间用 `\n\n` 分隔 |
| 行内代码里包含反引号 `` ` `` | 用双反引号围栏 |
| 不在 `<pre>` 里的多行 `<code>` | 用三反引号围栏 |
| 完整选中的表格 | Markdown 表格；部分选中则退化为线性文本 |
| KaTeX 块级公式 vs 行内公式 | `$$ … $$` vs `$ … $` |
| 空选区 / 折叠选区 | 走浏览器默认行为 |
| 按住 Alt 复制 | 纯文本（不转换） |
| 在不支持的网站上 | 走浏览器默认行为 |

## 目录结构

```
LLM-copy-as-markdown/
├── manifest.json              MV3 清单
├── content.js                 转换器 + 监听器（单文件，经典脚本）
├── background.js              Service Worker（仅初始化）
├── popup.html / popup.js      启用/禁用开关
├── test/
│   └── converter.test.mjs     jsdom 单元测试
├── test-fixtures.html         浏览器手工测试样例
├── README.md                  英文版（默认）
├── README.zh-CN.md            简体中文（本文档）
├── icons/                     （待办 — 当前用 Chrome 默认图标）
├── CHANGELOG.md
├── LICENSE                    MIT
└── package.json
```

## 开发

```
npm install
npm test
```

测试套件用 jsdom 运行 12 个用例，覆盖：部分加粗、中间加粗、嵌套强调、代码块、链接、列表、公式。

手工测试用例见 [`test-fixtures.html`](test-fixtures.html)。本地测试需要临时在 `manifest.json` 的 `host_permissions` 和 `content_scripts.matches` 中加入 `file:///*`。

## 添加新平台

1. 用 DevTools → Elements 看一下目标站点的实际 DOM 结构。
2. 在 [`content.js`](content.js) 的 `SITE_CONFIGS` 里加一项：
   - `math.inline` / `math.block` CSS 选择器
   - `codeLanguage(el)` 函数（从 class 正则提取语言）
3. 在 `manifest.json` 的 `host_permissions` 和 `content_scripts.matches` 里加上对应的 host 模式。

核心转换器只依赖标准语义标签（`<strong>`、`<em>`、`<code>`、`<a>`、`<pre>`、`<ul>/<ol>`、`<h1>`–`<h6>`、`<blockquote>`、`<table>`、`<br>`、`<hr>`），所以大多数站点只要调好公式和代码语言钩子就能直接用。

## 路线图

- [ ] Gemini / Grok / DeepSeek — 调选择器，扩展 `host_permissions`
- [ ] 智能转义用户文本里的 Markdown 特殊字符
- [ ] 引用 / 脚注支持
- [ ] 图标集（当前用 Chrome 默认图标）
- [ ] 设置页（每站点开关、是否写 HTML）
- [ ] Firefox 移植（manifest v3 在 Firefox 109+ 上可直接用）

## 许可证

MIT © 2026 S0uth3rnSp4rk