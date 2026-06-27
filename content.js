/* content.js — single-file build, classic script (no ES modules). */
(function () {
  'use strict';

  // ---- selectors ----
  var SITE_CONFIGS = {
    'chatgpt.com': {
      name: 'ChatGPT',
      math: {
        inline: '.katex:not(.katex-display) [data-latex]',
        block: '.katex-display, .katex.katex-display',
        fallbackAttr: ['data-latex', 'aria-label']
      },
      codeLanguage: function (el) {
        var m = (el && el.className || '').match(/language-([\w-]+)/);
        return m ? m[1] : '';
      }
    },
    'chat.openai.com': 'chatgpt.com',
    'gemini.google.com': {
      name: 'Gemini',
      math: { inline: 'mjx-container[display="false"]', block: 'mjx-container[display="true"]' },
      codeLanguage: function (el) {
        var m = (el && el.className || '').match(/lang-([\w-]+)/);
        return m ? m[1] : '';
      }
    },
    'grok.com': {
      name: 'Grok',
      math: { inline: '.katex [data-latex]', block: '.katex-display' },
      codeLanguage: function (el) {
        var m = (el && el.className || '').match(/language-([\w-]+)/);
        return m ? m[1] : '';
      }
    },
    'chat.deepseek.com': {
      name: 'DeepSeek',
      math: { inline: '.katex [data-latex]', block: '.katex-display' },
      codeLanguage: function (el) {
        var m = (el && el.className || '').match(/language-([\w-]+)/);
        return m ? m[1] : '';
      }
    }
  };

  function getSiteConfig(host) {
    var cfg = SITE_CONFIGS[host];
    if (typeof cfg === 'string') cfg = SITE_CONFIGS[cfg];
    return cfg || {
      name: 'Generic',
      math: {
        inline: '.katex [data-latex], mjx-container[display="false"]',
        block: '.katex-display, mjx-container[display="true"]'
      },
      codeLanguage: function (el) {
        var m = (el && el.className || '').match(/language-([\w-]+)/);
        return m ? m[1] : '';
      }
    };
  }

  function matchesSite(host) { return !!getSiteConfig(host); }

  // ---- toast ----
  var toastEl = null;
  var toastTimer = null;
  function showToast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = '__llmcmd_t__';
      toastEl.style.cssText =
        'position:fixed;right:16px;bottom:16px;z-index:2147483647;' +
        'background:rgba(32,33,35,0.92);color:#fff;' +
        'font:13px/1 -apple-system,Segoe UI,Roboto,sans-serif;' +
        'padding:8px 12px;border-radius:8px;' +
        'box-shadow:0 6px 20px rgba(0,0,0,0.25);' +
        'pointer-events:none;opacity:0;transition:opacity .15s ease;';
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = '1';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 1100);
  }

  // ---- converter ----
  var INLINE_TAGS = {
    strong: '**', b: '**', em: '*', i: '*', del: '~~', s: '~~', code: '`', span: null
  };

  function elTag(n) { return n && n.nodeType === 1 ? n.tagName.toLowerCase() : null; }
  function isElement(n) { return !!(n && n.nodeType === 1); }
  function isText(n) { return !!(n && n.nodeType === 3); }

  function rangeIntersects(range, node) {
    try { return range.intersectsNode(node); } catch (e) { return false; }
  }
  function rangeFullyContains(range, node) {
    if (!node) return false;
    var nr = document.createRange();
    try {
      nr.selectNodeContents(node);
      return range.compareBoundaryPoints(Range.START_TO_START, nr) <= 0 &&
             range.compareBoundaryPoints(Range.END_TO_END, nr) >= 0;
    } catch (e) { return false; }
    finally { if (nr.detach) nr.detach(); }
  }
  function sliceText(node, range) {
    if (node === range.startContainer && node === range.endContainer)
      return node.data.slice(range.startOffset, range.endOffset);
    if (node === range.startContainer) return node.data.slice(range.startOffset);
    if (node === range.endContainer) return node.data.slice(0, range.endOffset);
    return node.data;
  }
  function slicePre(node, range) {
    if (rangeFullyContains(range, node)) return node.textContent;
    var buf = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) buf.push(sliceText(n, range));
    return buf.join('');
  }
  function isDescendantOf(node, anc) {
    var n = node;
    while (n && n !== anc) n = n.parentNode;
    return n === anc;
  }
  function ancestorStack(root, container) {
    var stack = [], n = container;
    while (n && n !== root) {
      if (isElement(n)) stack.unshift(n);
      n = n.parentNode;
    }
    return stack;
  }
  function openMarker(el) {
    var t = el.tagName.toLowerCase();
    if (t === 'strong' || t === 'b') return '**';
    if (t === 'em' || t === 'i') return '*';
    if (t === 'del' || t === 's') return '~~';
    if (t === 'code') return '`';
    if (t === 'a') return '[';
    return '';
  }
  function closeMarker(el) {
    var t = el.tagName.toLowerCase();
    if (t === 'strong' || t === 'b') return '**';
    if (t === 'em' || t === 'i') return '*';
    if (t === 'del' || t === 's') return '~~';
    if (t === 'code') return '`';
    if (t === 'a') return '](' + (el.getAttribute('href') || '') + ')';
    return '';
  }

  function processChildren(parent, range, ctx) {
    var kids = parent.childNodes, out = '';
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      var ints = rangeIntersects(range, c);
      if (!ints && range.startContainer !== c && isDescendantOf(range.startContainer, c)) {
        out += emitStackBoundary(parent, c, range, ctx, true);
        continue;
      }
      if (!ints && range.endContainer !== c && isDescendantOf(range.endContainer, c)) {
        out += emitStackBoundary(parent, c, range, ctx, false);
        continue;
      }
      if (!ints) continue;
      out += processNode(c, range, ctx);
    }
    return out;
  }

  function emitStackBoundary(parent, child, range, ctx) {
    var stack = ancestorStack(parent, child);
    var out = '';
    for (var i = 0; i < stack.length; i++) out += openMarker(stack[i]);
    out += processNode(child, range, ctx, true);
    for (var j = stack.length - 1; j >= 0; j--) out += closeMarker(stack[j]);
    return out;
  }

  function processNode(node, range, ctx, forced) {
    if (isText(node)) return sliceText(node, range);
    if (!isElement(node)) return '';
    var tag = elTag(node);

    if (tag === 'br') return '  \n';
    if (tag === 'hr') return '\n\n---\n\n';
    if (tag === 'pre') return handlePre(node, range, ctx);

    if (tag === 'a') {
      var href = node.getAttribute('href') || '';
      var inner = processChildren(node, range, ctx);
      if (!inner) return '';
      return '[' + inner + '](' + href + ')';
    }

    if (Object.prototype.hasOwnProperty.call(INLINE_TAGS, tag)) {
      if (!forced && !rangeIntersects(range, node)) return '';

      if (tag === 'code') {
        var txt = slicePre(node, range);
        if (txt.indexOf('\n') < 0) {
          if (txt.indexOf('`') >= 0) return '`` ' + txt + ' ``';
          return '`' + txt + '`';
        }
        return '\n\n```\n' + txt + '\n```\n\n';
      }

      var inner2 = processChildren(node, range, ctx);
      if (!inner2.trim()) return '';
      var wrap = INLINE_TAGS[tag];
      if (typeof wrap !== 'string') return inner2;
      return wrap + inner2 + wrap;
    }

    var hm = tag.match(/^h([1-6])$/);
    if (hm) {
      var inner3 = processChildren(node, range, ctx).trim();
      if (!inner3) return '';
      var lvl = parseInt(hm[1], 10);
      var heads = '';
      for (var k = 0; k < lvl; k++) heads += '#';
      return '\n\n' + heads + ' ' + inner3 + '\n\n';
    }

    if (tag === 'p' || tag === 'div') {
      return '\n\n' + processChildren(node, range, ctx).trim() + '\n\n';
    }
    if (tag === 'ul' || tag === 'ol') return handleList(node, range, ctx, tag === 'ol');
    if (tag === 'blockquote') {
      var inner4 = processChildren(node, range, ctx).trim();
      if (!inner4) return '';
      return '\n\n' + inner4.split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
    }
    if (tag === 'table') return handleTable(node, range, ctx);

    if (ctx.cfg && ctx.cfg.math && isMathNode(node, ctx.cfg.math))
      return handleMath(node, ctx.cfg.math);

    return processChildren(node, range, ctx);
  }

  function handlePre(pre, range, ctx) {
    var code = pre.querySelector('code');
    var lang = '';
    if (ctx.cfg && ctx.cfg.codeLanguage) lang = ctx.cfg.codeLanguage(code || pre) || '';
    var text = slicePre(code || pre, range).replace(/\n+$/, '');
    if (!text.trim()) return '';
    return '\n\n```' + lang + '\n' + text + '\n```\n\n';
  }

  function handleList(ul, range, ctx, ordered) {
    var items = Array.prototype.filter.call(ul.children, function (c) {
      return c.tagName === 'LI' && rangeIntersects(range, c);
    });
    var out = '\n\n';
    items.forEach(function (li, idx) {
      var marker = ordered ? (idx + 1) + '. ' : '- ';
      var inner = processChildren(li, range, ctx).trim();
      inner = inner.replace(/\n/g, '\n' + ' '.repeat(marker.length));
      out += marker + inner + '\n';
    });
    return out + '\n';
  }

  function handleTable(table, range, ctx) {
    if (!rangeFullyContains(range, table)) return processChildren(table, range, ctx);
    var rows = Array.prototype.map.call(table.querySelectorAll('tr'), function (tr) {
      return Array.prototype.map.call(tr.children, function (c) {
        return processChildren(c, range, ctx).trim().replace(/\|/g, '\\|');
      });
    });
    if (!rows.length) return '';
    var maxCols = 0;
    for (var i = 0; i < rows.length; i++) if (rows[i].length > maxCols) maxCols = rows[i].length;
    rows.forEach(function (r) { while (r.length < maxCols) r.push(''); });
    var out = '\n\n';
    var header = rows[0];
    out += '| ' + header.join(' | ') + ' |\n';
    out += '| ' + header.map(function () { return '---'; }).join(' | ') + ' |\n';
    for (var j = 1; j < rows.length; j++) out += '| ' + rows[j].join(' | ') + ' |\n';
    return out + '\n';
  }

  function isMathNode(node, mc) {
    try {
      if (mc.inline && node.matches && node.matches(mc.inline)) return 'inline';
      if (mc.block && node.matches && node.matches(mc.block)) return 'block';
    } catch (e) {}
    var cls = node.className || '';
    if (typeof cls === 'string') {
      if (/katex/.test(cls)) return cls.indexOf('display') >= 0 ? 'block' : 'inline';
      if (/mjx-container|mathjax/.test(cls)) return 'block';
    }
    return null;
  }

  function handleMath(node, mc) {
    var tex = '';
    var ann = node.querySelector && node.querySelector('annotation[encoding="application/x-tex"]');
    if (ann) tex = ann.textContent;
    if (!tex && mc.fallbackAttr) {
      for (var i = 0; i < mc.fallbackAttr.length; i++) {
        var v = node.getAttribute && node.getAttribute(mc.fallbackAttr[i]);
        if (v) { tex = v; break; }
      }
    }
    if (!tex) tex = node.textContent || '';
    tex = tex.trim();
    if (!tex) return '';
    var isBlock = (node.classList && node.classList.contains('katex-display')) ||
                  node.getAttribute('display') === 'true' ||
                  /\\\[|\\begin/.test(tex);
    return isBlock ? '\n\n$$\n' + tex + '\n$$\n\n' : '$' + tex + '$';
  }

  function rangeToMarkdown(range, cfg) {
    if (!range) return '';
    var ctx = { cfg: cfg };
    var out = processNode(range.commonAncestorContainer, range, ctx);
    out = out.replace(/\n{3,}/g, '\n\n').trim();
    return out;
  }

  function rangeToHTML(range) {
    if (!range) return '';
    try {
      var frag = range.cloneContents();
      var w = document.createElement('div');
      w.appendChild(frag);
      return w.innerHTML;
    } catch (e) { return ''; }
  }

  // ---- bootstrap ----
  var enabled = true;
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local &&
        typeof chrome.storage.local.get === 'function') {
      chrome.storage.local.get(['llmcmd_enabled'], function (res) {
        try { enabled = res.llmcmd_enabled !== false; } catch (e) {}
      });
    }
  } catch (e) {}

  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(function (msg) {
        if (msg && msg.type === 'LLMCMD_SET_ENABLED') enabled = !!msg.value;
      });
    }
  } catch (e) {}

  function onCopy(event) {
    try {
      if (!enabled) return;
      if (!matchesSite(location.hostname)) return;
      if (event.altKey) return;
      var sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      var range = sel.getRangeAt(0);
      if (range.collapsed) return;
      if (!range.toString().trim()) return;
      var cfg = getSiteConfig(location.hostname);
      var md = rangeToMarkdown(range, cfg);
      if (!md || !md.trim()) return;

      // CRITICAL: capture-phase listeners see the data the page has set;
      // we clear it before preventDefault so our values win. Without this,
      // Chromium uses the page's text/plain (which is HTML-encoded text).
      event.stopImmediatePropagation();

      var html = rangeToHTML(range);
      var cd = event.clipboardData;

      // Clear whatever the page already wrote, then write ours.
      try { cd.clearData(); } catch (e) {}

      // Some browsers / event phases ignore setData after stopImmediatePropagation,
      // so we set on the DataTransfer object itself and rely on preventDefault
      // so the browser does NOT synthesize its own text/plain fallback.
      event.preventDefault();
      cd.setData('text/plain', md);
      cd.setData('text/markdown', md);
      if (html) cd.setData('text/html', html);

      showToast('✓ Markdown');
      try { console.log('[llmcmd] copied MD:\n' + md); } catch (e) {}
    } catch (err) {
      try { console.warn('[llmcmd]', err); } catch (e) {}
    }
  }

  document.addEventListener('copy', onCopy, true);

  // Defensive: if a script error happens later, surface it but don't crash.
  try {
    console.log('[llmcmd] content script loaded for', location.hostname);
  } catch (e) {}

})();