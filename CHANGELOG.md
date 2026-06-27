# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-06-27

### Added
- Initial release.
- ChatGPT support (`chatgpt.com`, `chat.openai.com`).
- Partial selection → Markdown conversion:
  - Bold (`**`), italic (`*`), strikethrough (`~~`).
  - Inline code (`` ` ``) and fenced code blocks with language detection.
  - Links (`[text](url)`).
  - Headings, paragraphs, ordered/unordered lists, blockquotes.
  - Tables (full-table Markdown; partial falls back to linear).
  - KaTeX / MathJax → `$…$` and `$$…$$`.
- Three clipboard formats written: `text/plain` (Markdown), `text/markdown`, `text/html`.
- "Partial bold keeps `**` markers" rule per user preference.
- Alt-key bypass for raw plain-text copy.
- Non-intrusive success toast.
- Popup with on/off toggle.
- Capture-phase listener with `stopImmediatePropagation` + `clearData` to override host-page copy handlers.
- Unit tests (jsdom) for the converter covering 12 edge cases.
- Manual fixture page (`test-fixtures.html`).

### Notes
- Only ChatGPT is supported in v0.1. Gemini / Grok / DeepSeek configs are scaffolded
  in `SITE_CONFIGS` but require real-site selector tuning before activation.