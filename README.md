# LLM Copy as Markdown

> 🌐 **Languages**: [English](README.md) · [简体中文](README.zh-CN.md)

A Chrome extension that lets you **select any portion of an LLM's response and copy it as Markdown** — with bold, italic, links, code blocks, and math preserved.

> Full-message copy is something every LLM site already supports. This extension's
> job is the missing feature: **partial** selection with formatting intact.

![version](https://img.shields.io/badge/version-0.1.0-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![platform](https://img.shields.io/badge/platform-Chrome-yellow)

## Supported sites (v0.1)

- [x] **ChatGPT** (`chatgpt.com`, `chat.openai.com`) — tested
- [ ] Gemini (`gemini.google.com`) — config scaffolded
- [ ] Grok (`grok.com`) — config scaffolded
- [ ] DeepSeek (`chat.deepseek.com`) — config scaffolded

## Installation

### From source (developer mode)

1. Clone this repo or download as ZIP and unzip.
2. Open `chrome://extensions/` and enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Open a supported site, select a portion of an answer, press `Ctrl+C` (or `⌘+C`).
5. Paste into any Markdown-aware editor (Typora, VS Code, Obsidian, …).

Hold **Alt** while copying to bypass the converter and get raw text.

## How it works

```
copy event (capture phase)
   │
   ├─ Selection.getRangeAt(0) → DOM Range
   ├─ processNode(root, range)  ← recursive DOM walker in content.js
   │     ├─ Range intersects <strong>? → emit **…**
   │     ├─ Range intersects <em>?     → emit *…*
   │     ├─ Range intersects <a>?       → emit [text](href)
   │     ├─ Range inside <pre><code>?   → fenced block with language
   │     └─ Math node?                  → $…$ or $$…$$
   ├─ stopImmediatePropagation + clearData
   │     (override any host-page copy handler)
   └─ event.clipboardData.setData:
         text/plain    ← Markdown
         text/markdown ← Markdown
         text/html     ← rich-text (preserves styling in Notion/Word)
```

### The "partial bold" question

Selecting `**he[llo wo]rld**` (only "llo wo" inside a bold span) yields
`**llo wo**`. We keep the `**` markers because:

- The user's intent is "copy this bold text" — the markers are the only
  signal that the source was bold.
- Most Markdown editors render `**llo wo**` correctly.
- If the user wants raw text they can hold `Alt` while copying.

The rule is implemented in [`processNode`](content.js) / `emitStackBoundary` /
`openMarker` / `closeMarker`.

## Edge cases & design decisions

| Case | Behavior |
|---|---|
| Selection only inside `<strong>` (e.g. middle of bold) | `**llo wo**` |
| Selection starts inside `<strong>`, ends outside | `**llo wo**` + rest plain |
| Selection across multiple paragraphs | Joined with `\n\n` |
| Inline code with `` ` `` inside | Double-backtick fences |
| Multi-line `<code>` not in `<pre>` | Triple-backtick fence |
| Fully-selected table | Markdown table; otherwise linear |
| KaTeX block vs inline math | `$$ … $$` vs `$ … $` |
| Empty / collapsed selection | Default browser behavior |
| Alt held while copying | Plain text (no conversion) |
| Selection outside any supported site | Default browser behavior |

## Project layout

```
LLM-copy-as-markdown/
├── manifest.json              MV3 manifest
├── content.js                 Bundled converter + listener (single file, classic script)
├── background.js              Service worker (init only)
├── popup.html / popup.js      Enable/disable toggle
├── test/
│   └── converter.test.mjs     jsdom-based unit tests
├── test-fixtures.html         Manual browser fixtures
├── README.md                  English (this file)
├── README.zh-CN.md            简体中文
├── icons/                     (TODO — extension currently uses default Chrome icon)
├── CHANGELOG.md
├── LICENSE                    MIT
└── package.json
```

## Development

```
npm install
npm test
```

The test suite uses jsdom to exercise `rangeToMarkdown` against 12 fixture cases
covering partial-bold, mid-bold, nested emphasis, code blocks, links, lists,
and math.

Manual fixtures are in [`test-fixtures.html`](test-fixtures.html). To run them
locally you must temporarily add `file:///*` to `host_permissions` and
`content_scripts.matches` in `manifest.json` — see source comments.

## Adding a new site

1. Inspect the site's rendered DOM (DevTools → Elements → select a response).
2. Add an entry to `SITE_CONFIGS` in [`content.js`](content.js):
   - `math.inline` / `math.block` CSS selectors
   - `codeLanguage(el)` extractor (regex over `class`)
3. Add the host pattern to `manifest.json → host_permissions` and
   `content_scripts.matches`.

The core converter only relies on standard semantic tags (`<strong>`,
`<em>`, `<code>`, `<a>`, `<pre>`, `<ul>/<ol>`, `<h1>`–`<h6>`, `<blockquote>`,
`<table>`, `<br>`, `<hr>`), so most sites work out of the box once the math
and code-language hooks are tuned.

## Roadmap

- [ ] Gemini / Grok / DeepSeek — tune selectors, expand `host_permissions`
- [ ] Smart escaping of Markdown special chars in user text
- [ ] Cite / footnote handling
- [ ] Icon set (currently uses Chrome's default extension icon)
- [ ] Settings page (per-site toggles, write HTML on/off)
- [ ] Firefox port (manifest.json v3 works as-is in Firefox 109+)

## License

MIT © 2026 S0uth3rnSp4rk