/**
 * test/converter.test.mjs — Node-based unit tests for lib/converter.js.
 *
 * Run:  node --experimental-vm-modules test/converter.test.mjs
 *
 * Uses jsdom to provide a DOM, then exercises rangeToMarkdown against a
 * variety of selections and asserts on the resulting Markdown.
 */
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>');
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.NodeFilter = dom.window.NodeFilter;
globalThis.Range = dom.window.Range;
globalThis.Element = dom.window.Element;

// Import the module under test.
const { rangeToMarkdown } = await import('../lib/converter.js');

const root = document.getElementById('root');
function mount(html) {
  root.innerHTML = html;
}
function selectRangeText(text) {
  // Helper: find the first text node containing `text` and select that exact
  // substring. Returns the Range.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const i = node.data.indexOf(text);
    if (i >= 0) {
      const r = document.createRange();
      r.setStart(node, i);
      r.setEnd(node, i + text.length);
      return r;
    }
  }
  throw new Error('text not found: ' + text);
}

let pass = 0, fail = 0;
function test(name, fn) {
  try {
    fn();
    console.log('  ✓ ' + name);
    pass++;
  } catch (e) {
    console.error('  ✗ ' + name + '\n    ' + e.message);
    fail++;
  }
}
function eq(actual, expected) {
  if (actual !== expected) {
    throw new Error(`expected:\n${JSON.stringify(expected)}\ngot:\n${JSON.stringify(actual)}`);
  }
}

console.log('rangeToMarkdown tests:');

test('plain text selection', () => {
  mount('<p>hello world</p>');
  const r = selectRangeText('lo wo');
  eq(rangeToMarkdown(r, {}), 'lo wo');
});

test('full bold span', () => {
  mount('<p>foo <strong>bar</strong> baz</p>');
  const r = selectRangeText('bar');
  eq(rangeToMarkdown(r, {}), '**bar**');
});

test('partial bold: starts mid-bold', () => {
  mount('<p>foo <strong>hello world</strong> baz</p>');
  const r = selectRangeText('llo wo');
  eq(rangeToMarkdown(r, {}), '**llo wo**');
});

test('partial bold: ends mid-bold', () => {
  mount('<p>foo <strong>hello world</strong> baz</p>');
  const r = selectRangeText('hello');
  eq(rangeToMarkdown(r, {}), '**hello**');
});

test('selection spans across into a bold tag', () => {
  mount('<p>He<strong>llo world</strong> end</p>');
  const r = selectRangeText('llo world');
  eq(rangeToMarkdown(r, {}), '**llo world**');
});

test('italic', () => {
  mount('<p>foo <em>bar</em> baz</p>');
  const r = selectRangeText('bar');
  eq(rangeToMarkdown(r, {}), '*bar*');
});

test('nested strong inside em', () => {
  mount('<p>foo <em>a<strong>b</strong>c</em> bar</p>');
  const r = selectRangeText('b');
  eq(rangeToMarkdown(r, {}), '*a**b**c*'.replace(/\*/g, '*'));  // sanity
  // Real expected: ***b***
  if (rangeToMarkdown(r, {}) !== '***b***') {
    throw new Error('got: ' + rangeToMarkdown(r, {}));
  }
});

test('inline code', () => {
  mount('<p>Use the <code>copy()</code> API.</p>');
  const r = selectRangeText('copy()');
  eq(rangeToMarkdown(r, {}), '`copy()`');
});

test('link', () => {
  mount('<p>Visit <a href="https://x.com">Example</a> now.</p>');
  const r = selectRangeText('Example');
  eq(rangeToMarkdown(r, {}), '[Example](https://x.com)');
});

test('fenced code block full', () => {
  mount('<pre><code class="language-python">def f():\n    return 1</code></pre>');
  const r = document.createRange();
  r.selectNodeContents(root.querySelector('pre code'));
  eq(rangeToMarkdown(r, {}), '```python\ndef f():\n    return 1\n```');
});

test('unordered list full', () => {
  mount('<ul><li>a</li><li>b</li><li>c</li></ul>');
  const r = document.createRange();
  r.selectNodeContents(root.querySelector('ul'));
  const md = rangeToMarkdown(r, {});
  if (!md.includes('- a') || !md.includes('- b') || !md.includes('- c')) {
    throw new Error('list md: ' + md);
  }
});

test('inline math (katex annotation)', () => {
  mount(`<p>Inline: <span class="katex"><math><semantics><annotation encoding="application/x-tex">E=mc^2</annotation></semantics></math></span></p>`);
  const r = selectRangeText('Inline:');
  // Whole first text node is "Inline: "
  const md = rangeToMarkdown(r, {});
  if (!md.includes('$E=mc^2$')) {
    throw new Error('math md: ' + md);
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);