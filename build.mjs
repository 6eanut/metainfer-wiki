#!/usr/bin/env node
/**
 * metainfer-wiki 静态站点生成器。
 *
 * 零依赖：`node build.mjs` 读取 content 目录下的 Markdown，生成 docs 目录下的纯静态 HTML。
 * GitHub Pages 从 main 分支的 docs/ 目录发布，docs/.nojekyll 关闭 Jekyll 处理。
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(ROOT, 'content');
const OUT = join(ROOT, 'docs');

export const SITE = {
  title: 'MetaInfer Wiki',
  tagline: '论文分享与每日学习笔记',
  repo: 'https://github.com/6eanut/metainfer-wiki',
  description: 'MetaInfer 团队的论文分享与每日学习记录：每篇只讲思想，从背景到实验，再到对 MetaInfer 的启发。',
};

export const SECTIONS = {
  papers: {
    dir: 'papers',
    label: '论文分享',
    en: 'PAPER READING',
    intro: '论文阅读与分享活动的 16 篇论文。每篇按同一条线索展开：背景、问题、现有方法、现有方法的不足、论文的方法、实验与结果，最后是对 MetaInfer 的启发。',
  },
  daily: {
    dir: 'daily',
    label: '每日学习',
    en: 'DAILY LOG',
    intro: '每天学一点新东西的记录，按日期排列。内容有论文，也有课程讲义、开源项目和产品更新。',
  },
};

// ---------------------------------------------------------------- 基础工具

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

/** 解析 front matter（`---` 包裹的 key: value 行）与正文。 */
export function parseFrontMatter(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: {}, body: text.trim() };
  const data = {};
  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (/^\[.*\]$/.test(value)) {
      value = value.slice(1, -1).split(',').map((v) => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    } else {
      value = value.replace(/^["']|["']$/g, '');
    }
    data[key] = value;
  }
  return { data, body: text.slice(match[0].length).trim() };
}

// ---------------------------------------------------------------- Markdown

function inline(text) {
  const stash = [];
  const put = (html) => {
    stash.push(html);
    return `\u0000${stash.length - 1}\u0000`;
  };
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, (_, code) => put(`<code>${code}</code>`));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => put(`<img src="${src}" alt="${alt}" loading="lazy">`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const external = /^https?:/i.test(href);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return put(`<a href="${href}"${attrs}>${label}</a>`);
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => stash[Number(n)]);
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const indentOf = (line) => line.match(/^\s*/)[0].replace(/\t/g, '  ').length;

function parseList(lines, start) {
  const baseIndent = indentOf(lines[start]);
  const ordered = /^\s*\d+[.)]\s/.test(lines[start]);
  const items = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      const next = lines[i + 1];
      if (next && indentOf(next) >= baseIndent && LIST_RE.test(next)) {
        i += 1;
        continue;
      }
      break;
    }
    const m = line.match(LIST_RE);
    if (m && m[1].length === baseIndent) {
      items.push({ text: m[3], children: '' });
      i += 1;
      continue;
    }
    if (indentOf(line) > baseIndent && items.length > 0) {
      if (m) {
        const [html, next] = parseList(lines, i);
        items[items.length - 1].children += html;
        i = next;
      } else {
        items[items.length - 1].text += ` ${line.trim()}`;
        i += 1;
      }
      continue;
    }
    break;
  }
  const tag = ordered ? 'ol' : 'ul';
  const html = `<${tag}>` + items.map((it) => `<li>${inline(it.text)}${it.children}</li>`).join('') + `</${tag}>`;
  return [html, i];
}

const splitRow = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** 把 Markdown 正文渲染为 HTML，并返回二级标题列表（用于目录）。 */
export function renderMarkdown(source) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const headings = [];
  const usedIds = new Map();
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (/^```/.test(line)) {
      const body = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      let id = slugify(text);
      const seen = usedIds.get(id) || 0;
      usedIds.set(id, seen + 1);
      if (seen) id = `${id}-${seen + 1}`;
      if (level === 2) headings.push({ id, text });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      out.push('<hr>');
      i += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const body = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        body.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${renderMarkdown(body.join('\n')).html}</blockquote>`);
      continue;
    }
    if (/^\|/.test(line) && /^\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      const head = `<thead><tr>${header.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>`;
      const body = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      out.push(`<div class="table-wrap"><table>${head}${body}</table></div>`);
      continue;
    }
    if (LIST_RE.test(line)) {
      const [html, next] = parseList(lines, i);
      out.push(html);
      i = next;
      continue;
    }
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|>\s?|(-{3,}|\*{3,}|_{3,})$|\|)/.test(lines[i]) &&
      !LIST_RE.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return { html: out.join('\n'), headings };
}

/** 把「对 MetaInfer 的启发」一节包成独立的提示框。 */
export function wrapInsight(html) {
  const m = html.match(/<h2 id="([^"]+)">([^<]*MetaInfer[^<]*)<\/h2>/);
  if (!m) return html;
  const head = html.slice(0, m.index);
  const rest = html.slice(m.index + m[0].length);
  const next = rest.indexOf('<h2');
  const body = next === -1 ? rest : rest.slice(0, next);
  const tail = next === -1 ? '' : rest.slice(next);
  return `${head}<section class="insight"><h2 id="${m[1]}">${m[2]}</h2>${body}</section>${tail}`;
}

// ---------------------------------------------------------------- 内容读取

function readSection(key) {
  const dir = join(CONTENT, SECTIONS[key].dir);
  if (!existsSync(dir)) return [];
  const pages = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const { data, body } = parseFrontMatter(readFileSync(join(dir, file), 'utf8'));
      const rendered = renderMarkdown(body);
      const tags = Array.isArray(data.tags)
        ? data.tags
        : String(data.tags || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
      return {
        section: key,
        slug: basename(file, '.md'),
        title: data.title || basename(file, '.md'),
        en: data.en || '',
        date: data.date || '',
        venue: data.venue || '',
        link: data.link || '',
        linkLabel: data.linkLabel || '',
        summary: data.summary || '',
        tags,
        order: data.order ? Number(data.order) : null,
        kind: data.kind || '',
        html: wrapInsight(rendered.html),
        headings: rendered.headings,
      };
    });
  if (key === 'papers') {
    pages.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.slug.localeCompare(b.slug));
  } else {
    pages.sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));
  }
  return pages;
}

// ---------------------------------------------------------------- 模板

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23175d4e'/%3E%3Cg fill='none' stroke='%23cbd9af' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M32 20v10M32 30H18v6M32 30h14v6'/%3E%3C/g%3E%3Cg fill='%23fff'%3E%3Ccircle cx='32' cy='17' r='6'/%3E%3Ccircle cx='18' cy='41' r='6'/%3E%3Ccircle cx='46' cy='41' r='6'/%3E%3C/g%3E%3C/svg%3E";

function page({ title, description, root = '', active = '', breadcrumb, main, toc = [] }) {
  const nav = [
    { key: 'home', href: `${root}index.html`, label: '首页', count: '' },
    { key: 'papers', href: `${root}papers/index.html`, label: SECTIONS.papers.label, count: PAGE_COUNTS.papers },
    { key: 'daily', href: `${root}daily/index.html`, label: SECTIONS.daily.label, count: PAGE_COUNTS.daily },
  ];
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#175d4e">
<meta name="description" content="${escapeHtml(description)}">
<title>${escapeHtml(title)} · ${SITE.title}</title>
<link rel="icon" href="${ICON}">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<a class="skip-link" href="#main">跳至正文</a>
<input type="checkbox" id="nav-toggle" class="nav-toggle" aria-hidden="true">
<aside class="sidebar">
  <a href="${root}index.html" class="brand" aria-label="${SITE.title} 首页">
    <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" width="40" height="40"><g fill="none" stroke="#cbd9af" stroke-width="2" stroke-linecap="round"><path d="M20 11v7M20 18H10v6M20 18h10v6"/></g><g fill="#fff"><circle cx="20" cy="9" r="4"/><circle cx="10" cy="27" r="4"/><circle cx="30" cy="27" r="4"/></g></svg></span>
    <span><strong>MetaInfer</strong><small>WIKI</small></span>
  </a>
  <div class="edition">PAPER READING · DAILY LOG</div>
  <nav class="nav" aria-label="主导航">
    ${nav
      .map(
        (n) =>
          `<a class="nav-link${n.key === active ? ' active' : ''}" href="${n.href}">${n.label}${
            n.count === '' ? '' : `<span class="nav-count">${n.count}</span>`
          }</a>`,
      )
      .join('\n    ')}
  </nav>
  <div class="sidebar-note">
    <span class="eyebrow">ABOUT</span>
    <p>MetaInfer 团队的论文分享与每日学习记录。</p>
    <a href="${SITE.repo}" target="_blank" rel="noopener noreferrer">GitHub 仓库 ↗</a>
  </div>
</aside>
<label class="backdrop" for="nav-toggle" aria-hidden="true"></label>
<div class="workspace">
  <header class="topbar">
    <label class="menu-toggle" for="nav-toggle" aria-label="展开导航">☰</label>
    <div class="breadcrumb">${breadcrumb}</div>
  </header>
  <main id="main" tabindex="-1">
${main}
  </main>
  <footer class="site-footer">
    <span>${SITE.title} · ${SITE.tagline}</span>
    <a href="${SITE.repo}" target="_blank" rel="noopener noreferrer">在 GitHub 上编辑 ↗</a>
  </footer>
</div>
</body>
</html>
`;
}

function reader({ p, root, index, total, prev, next, section }) {
  const meta = [];
  if (p.venue) meta.push(`<span class="meta-item">${escapeHtml(p.venue)}</span>`);
  if (p.date) meta.push(`<span class="meta-item">${escapeHtml(p.date)}</span>`);
  if (p.link) {
    const label = p.linkLabel || (p.section === 'papers' ? '原文' : '来源');
    meta.push(`<a class="meta-link" href="${escapeHtml(p.link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a>`);
  }
  for (const t of p.tags) meta.push(`<span class="chip">${escapeHtml(t)}</span>`);
  const position = p.section === 'papers' ? `${String(index + 1).padStart(2, '0')} / ${total}` : p.date;
  const nav = `<nav class="lesson-bottom">
      ${prev ? `<a class="pager" href="${prev.slug}.html"><small>上一篇</small><span>${escapeHtml(prev.title)}</span></a>` : '<span></span>'}
      ${next ? `<a class="pager next" href="${next.slug}.html"><small>下一篇</small><span>${escapeHtml(next.title)}</span></a>` : '<span></span>'}
    </nav>`;
  const main = `    <div class="reader-layout">
      <article class="reader-body">
        <a class="back-link" href="index.html">← ${section.label}</a>
        <header class="page-header">
          <span class="eyebrow">${section.en} · ${escapeHtml(position)}</span>
          <h1>${escapeHtml(p.title)}</h1>
          ${p.en ? `<p class="en-title">${escapeHtml(p.en)}</p>` : ''}
          <div class="page-meta">${meta.join('')}</div>
        </header>
        ${p.summary ? `<p class="summary">${escapeHtml(p.summary)}</p>` : ''}
        ${p.html}
        ${nav}
      </article>
      ${tocFor(p)}
    </div>`;
  return page({
    title: p.title,
    description: p.summary || p.title,
    root,
    active: p.section,
    breadcrumb: `<a href="${root}index.html">首页</a><span>/</span><a href="index.html">${section.label}</a><span>/</span><strong>${escapeHtml(p.title)}</strong>`,
    main,
    toc: p.headings,
  });
}

function tocFor(p) {
  if (!p.headings.length) return '';
  return `<aside class="reader-sidebar">
        <div class="panel"><h3>本页目录</h3><nav class="toc">${p.headings
          .map((h) => `<a href="#${h.id}">${escapeHtml(h.text)}</a>`)
          .join('')}</nav></div>
      </aside>`;
}

function row(p, i) {
  const meta = [];
  if (p.venue) meta.push(`<span>${escapeHtml(p.venue)}</span>`);
  if (p.date) meta.push(`<span>${escapeHtml(p.date)}</span>`);
  for (const t of p.tags) meta.push(`<span>${escapeHtml(t)}</span>`);
  const lead = p.section === 'papers' ? String(i + 1).padStart(2, '0') : p.date.slice(5);
  return `        <a class="entry-row" href="${p.slug}.html">
          <span class="entry-index">${escapeHtml(lead)}</span>
          <span class="entry-info">
            <strong>${escapeHtml(p.title)}</strong>
            ${p.en ? `<span class="entry-en">${escapeHtml(p.en)}</span>` : ''}
            <span class="entry-summary">${escapeHtml(p.summary)}</span>
            <span class="entry-meta">${meta.join('')}</span>
          </span>
        </a>`;
}

function indexPage(key, pages) {
  const section = SECTIONS[key];
  let list;
  if (key === 'papers') {
    list = `<div class="entry-list">\n${pages.map((p, i) => row(p, i)).join('\n')}\n      </div>`;
  } else {
    const groups = new Map();
    pages.forEach((p, i) => {
      const month = p.date.slice(0, 7);
      if (!groups.has(month)) groups.set(month, []);
      groups.get(month).push(row(p, i));
    });
    list = [...groups.entries()]
      .reverse()
      .map(([month, rows]) => {
        const [y, m] = month.split('-');
        return `<h2 class="month-heading">${y} 年 ${Number(m)} 月</h2>\n      <div class="entry-list">\n${rows.join('\n')}\n      </div>`;
      })
      .join('\n      ');
  }
  const main = `    <div class="page-intro">
      <div>
        <span class="overline">${section.en}</span>
        <h1>${section.label}</h1>
        <p>${section.intro}</p>
      </div>
      <span class="source-tag">共 ${pages.length} 篇</span>
    </div>
    ${list}`;
  return page({
    title: section.label,
    description: section.intro,
    root: '../',
    active: key,
    breadcrumb: `<a href="../index.html">首页</a><span>/</span><strong>${section.label}</strong>`,
    main,
  });
}

const PAGE_COUNTS = { papers: 0, daily: 0 };

function homePage(papers, daily) {
  const latest = daily.slice(-5).reverse();
  const hero = `    <section class="home-hero">
      <div class="hero-copy">
        <span class="eyebrow">METAINFER WIKI</span>
        <h1>把读过的论文和每天的学习，写成一条能回看的线索。</h1>
        <p>每篇论文只讲思想：从背景和问题出发，看现有方法卡在哪里、论文换了一种什么思路、实验说明了什么，最后落到对 MetaInfer 的启发。</p>
        <div class="hero-actions">
          <a class="button" href="papers/index.html">读论文分享</a>
          <a class="button secondary" href="daily/index.html">看每日学习</a>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <svg viewBox="0 0 320 230" role="presentation">
          <g class="edges" fill="none" stroke="#91a88a" stroke-width="1.6" stroke-linecap="round">
            <path d="M160 40 C160 70, 96 66, 96 100"/>
            <path d="M160 40 C160 70, 224 66, 224 100"/>
            <path d="M96 128 C96 152, 60 150, 60 178"/>
            <path d="M96 128 C96 152, 132 150, 132 178"/>
            <path d="M224 128 C224 152, 224 150, 224 178"/>
          </g>
          <g class="nodes">
            <rect x="132" y="16" width="56" height="24" rx="5" class="node done"/>
            <rect x="68" y="100" width="56" height="24" rx="5" class="node done"/>
            <rect x="196" y="100" width="56" height="24" rx="5" class="node running"/>
            <rect x="32" y="178" width="56" height="24" rx="5" class="node"/>
            <rect x="104" y="178" width="56" height="24" rx="5" class="node"/>
            <rect x="196" y="178" width="56" height="24" rx="5" class="node ghost"/>
          </g>
        </svg>
        <span class="hero-caption">GOAL → GROW → RUN → REVIEW</span>
      </div>
    </section>
    <div class="stats-strip">
      <div class="stat"><strong>${papers.length}</strong><span>篇分享论文</span></div>
      <div class="stat"><strong>${daily.length}</strong><span>天学习记录</span></div>
      <div class="stat"><strong>2</strong><span>个板块</span></div>
      <div class="stat"><strong>${daily.length ? daily[daily.length - 1].date.slice(5) : '—'}</strong><span>最近更新</span></div>
    </div>`;
  const main = `${hero}
    <div class="home-columns">
      <section>
        <div class="section-heading"><h2>最近的学习记录<small>按日期倒序</small></h2><a class="text-link" href="daily/index.html">全部 ${daily.length} 天 →</a></div>
        <div class="entry-list compact">
${latest.map((p, i) => row(p, i)).join('\n')}
        </div>
        <div class="section-heading spaced"><h2>论文分享<small>活动期间的 16 篇</small></h2><a class="text-link" href="papers/index.html">全部 ${papers.length} 篇 →</a></div>
        <div class="entry-list compact">
${papers.slice(0, 6).map((p, i) => row(p, i)).join('\n')}
        </div>
      </section>
      <aside>
        <div class="panel">
          <h3>两个板块</h3>
          <a class="panel-link" href="papers/index.html"><strong>论文分享</strong><small>${SECTIONS.papers.intro}</small></a>
          <a class="panel-link" href="daily/index.html"><strong>每日学习</strong><small>${SECTIONS.daily.intro}</small></a>
        </div>
        <div class="panel note-panel">
          <h3>怎么读</h3>
          <p>每篇论文的最后一节「对 MetaInfer 的启发」是重点：它记录了这篇论文的想法能落到 MetaInfer 的哪个部件上。</p>
        </div>
      </aside>
    </div>`;
  return page({
    title: '首页',
    description: SITE.description,
    root: '',
    active: 'home',
    breadcrumb: `<strong>首页</strong>`,
    main,
  });
}

// ---------------------------------------------------------------- 构建

function write(relPath, content) {
  const target = join(OUT, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

export function build() {
  const papers = readSection('papers');
  const daily = readSection('daily');
  PAGE_COUNTS.papers = papers.length;
  PAGE_COUNTS.daily = daily.length;

  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  write('.nojekyll', '');
  copyFileSync(join(ROOT, 'static', 'style.css'), join(OUT, 'style.css'));

  for (const [key, pages] of [['papers', papers], ['daily', daily]]) {
    write(`${SECTIONS[key].dir}/index.html`, indexPage(key, pages));
    pages.forEach((p, i) => {
      const html = reader({
        p,
        root: '../',
        index: i,
        total: pages.length,
        prev: pages[i - 1] || null,
        next: pages[i + 1] || null,
        section: SECTIONS[key],
      });
      write(`${SECTIONS[key].dir}/${p.slug}.html`, html);
    });
  }
  write('index.html', homePage(papers, daily));
  return { papers: papers.length, daily: daily.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = build();
  console.log(`docs/ 已生成：论文分享 ${result.papers} 篇，每日学习 ${result.daily} 篇。`);
}
