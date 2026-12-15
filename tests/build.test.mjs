import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFrontMatter, renderMarkdown, wrapInsight, slugify, escapeHtml, inline, build } from '../build.mjs';

test('parseFrontMatter 读取字段、列表和正文', () => {
  const { data, body } = parseFrontMatter('---\ntitle: 标题\ntags: [记忆, 论文]\norder: 3\n---\n\n## 背景\n\n正文。\n');
  assert.equal(data.title, '标题');
  assert.deepEqual(data.tags, ['记忆', '论文']);
  assert.equal(data.order, '3');
  assert.equal(body, '## 背景\n\n正文。');
});

test('parseFrontMatter 没有 front matter 时原样返回', () => {
  const { data, body } = parseFrontMatter('只有正文');
  assert.deepEqual(data, {});
  assert.equal(body, '只有正文');
});

test('renderMarkdown 渲染标题、段落和目录', () => {
  const { html, headings } = renderMarkdown('## 背景\n\n第一段。\n\n## 问题\n\n第二段。');
  assert.match(html, /<h2 id="背景">背景<\/h2>/);
  assert.match(html, /<p>第一段。<\/p>/);
  assert.deepEqual(headings.map((h) => h.text), ['背景', '问题']);
});

test('renderMarkdown 处理行内标记并转义 HTML', () => {
  const { html } = renderMarkdown('这是 **加粗**、`code` 和 [链接](https://example.com?a=1&b=2)，以及 <script>。');
  assert.match(html, /<strong>加粗<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">链接<\/a>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('inline 支持五种颜色和嵌套', () => {
  assert.equal(inline('{gray:例子}'), '<span class="c-gray">例子</span>');
  assert.equal(inline('{red:核心}'), '<span class="c-red">核心</span>');
  assert.equal(inline('{orange:关键}'), '<span class="c-orange">关键</span>');
  assert.equal(inline('{green:甲}{blue:乙}'), '<span class="c-green">甲</span><span class="c-blue">乙</span>');
  assert.equal(inline('**{orange:相互依赖}**'), '<strong><span class="c-orange">相互依赖</span></strong>');
  assert.equal(inline('{gray:**加粗**}'), '<span class="c-gray"><strong>加粗</strong></span>');
  assert.equal(inline('1 < 2 & 3'), '1 &lt; 2 &amp; 3');
});

test('renderMarkdown 处理列表、引用、代码块和表格', () => {
  const list = renderMarkdown('- 一\n- 二\n  - 二之一\n').html;
  assert.match(list, /<ul><li>一<\/li><li>二<ul><li>二之一<\/li><\/ul><\/li><\/ul>/);
  const ordered = renderMarkdown('1. 一\n2. 二\n').html;
  assert.match(ordered, /<ol><li>一<\/li><li>二<\/li><\/ol>/);
  const quote = renderMarkdown('> 引用一句。').html;
  assert.match(quote, /<blockquote><p>引用一句。<\/p><\/blockquote>/);
  const code = renderMarkdown('```\na < b\n```').html;
  assert.match(code, /<pre><code>a &lt; b<\/code><\/pre>/);
  const table = renderMarkdown('| 列一 | 列二 |\n| --- | --- |\n| 甲 | 乙 |\n').html;
  assert.match(table, /<th>列一<\/th>/);
  assert.match(table, /<td>乙<\/td>/);
});

test('renderMarkdown 把独占一行的图片渲染成 figure，路径里的括号不影响', () => {
  const { html } = renderMarkdown('![](img/daily/20261209/02-1280X1280_(1).PNG)');
  assert.match(html, /<figure><img src="img\/daily\/20261209\/02-1280X1280_\(1\)\.PNG" alt="" loading="lazy"><\/figure>/);
});

test('renderMarkdown 重复标题得到不同 id', () => {
  const { headings } = renderMarkdown('## 关键点\n\n一。\n\n## 关键点\n\n二。');
  assert.deepEqual(headings.map((h) => h.id), ['关键点', '关键点-2']);
});

test('wrapInsight 把「启发」一节包成提示框', () => {
  const { html } = renderMarkdown('## 论文的方法\n\n方法。\n\n## 启发\n\n- 判断一');
  const wrapped = wrapInsight(html);
  assert.match(wrapped, /<section class="insight"><h2 id="启发">启发<\/h2>\s*<ul><li>判断一<\/li><\/ul><\/section>/);
  assert.match(wrapInsight('<h2 id="a">背景</h2><p>x</p>'), /^<h2 id="a">背景<\/h2><p>x<\/p>$/);
});

test('slugify 保留中文和数字', () => {
  assert.equal(slugify('对 MetaInfer 的启发'), '对-metainfer-的启发');
  assert.equal(slugify('  A/B  '), 'a-b');
});

test('escapeHtml 转义五个特殊字符', () => {
  assert.equal(escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});

test('build 生成首页、两个板块索引和每页 HTML', () => {
  const result = build();
  assert.equal(result.papers, 16, '论文板块应有 16 篇');
  assert.equal(result.daily, 19, '每日板块应有 19 篇');
});

test('build 生成根目录跳转页和 404 页', () => {
  build();
  const root = new URL('../docs/', import.meta.url).pathname;
  const stub = readFileSync(`${root}2026-12-14.html`, 'utf8');
  assert.match(stub, /http-equiv="refresh" content="0; url=daily\/2026-12-14\.html"/);
  assert.match(readFileSync(`${root}01-humanize.html`, 'utf8'), /url=papers\/01-humanize\.html/);
  assert.match(readFileSync(`${root}404.html`, 'utf8'), /<h1>页面不存在<\/h1>/);
});
