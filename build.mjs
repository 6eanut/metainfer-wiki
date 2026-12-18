#!/usr/bin/env node
/**
 * metainfer-wiki 静态站点生成器（像素风）。
 *
 * 零依赖：`node build.mjs` 读取 content 目录下的 Markdown，生成 docs 目录下的纯静态 HTML。
 * GitHub Pages 从 main 分支的 docs/ 目录发布，docs/.nojekyll 关闭 Jekyll 处理。
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(ROOT, 'content');
const OUT = join(ROOT, 'docs');
const STATIC = join(ROOT, 'static');

export const SITE = {
  title: 'MetaInfer Wiki',
  tagline: '论文分享与每日学习笔记',
  repo: 'https://github.com/6eanut/metainfer-wiki',
  description: 'MetaInfer 团队的论文分享与每日学习记录：16 篇分享论文和 19 天学习笔记，每篇只讲思想，最后落到和 MetaInfer 的关系。',
};

export const SECTIONS = {
  papers: {
    dir: 'papers',
    label: '论文分享',
    en: 'PAPER READING',
    intro: '论文阅读与分享活动的 16 篇论文。每篇按同一条线索展开：背景、问题、现有方法的局限、论文的方法、实验评估，最后是启发。',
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

const INLINE_SOURCE = '`([^`]+)`|\\[([^\\]]+)\\]\\(([^)\\s]+)\\)|\\*\\*(.+?)\\*\\*|\\{(gray|red|orange|green|blue):(.+?)\\}';

/** 行内标记：行内代码、链接、加粗、五种颜色（可嵌套）。 */
export function inline(text) {
  let out = '';
  let pos = 0;
  for (const m of text.matchAll(new RegExp(INLINE_SOURCE, 'g'))) {
    out += escapeHtml(text.slice(pos, m.index));
    if (m[1] !== undefined) {
      out += `<code>${escapeHtml(m[1])}</code>`;
    } else if (m[2] !== undefined) {
      const external = /^https?:/i.test(m[3]);
      const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      out += `<a href="${escapeHtml(m[3])}"${attrs}>${inline(m[2])}</a>`;
    } else if (m[4] !== undefined) {
      out += `<strong>${inline(m[4])}</strong>`;
    } else {
      out += `<span class="c-${m[5]}">${inline(m[6])}</span>`;
    }
    pos = m.index + m[0].length;
  }
  return out + escapeHtml(text.slice(pos));
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const IMAGE_RE = /^!\[([^\]]*)\]\((.+)\)$/;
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
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    const image = trimmed.match(IMAGE_RE);
    if (image) {
      out.push(`<figure><img src="${escapeHtml(image[2])}" alt="${escapeHtml(image[1])}" loading="lazy"></figure>`);
      i += 1;
      continue;
    }
    if (/^```/.test(trimmed)) {
      const body = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = trimmed.match(/^(#{1,4})\s+(.+?)\s*#*$/);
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
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr>');
      i += 1;
      continue;
    }
    if (/^>\s?/.test(trimmed)) {
      const body = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        body.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${renderMarkdown(body.join('\n')).html}</blockquote>`);
      continue;
    }
    if (/^\|/.test(trimmed) && /^\|?[\s:|-]+\|[\s:|-]*$/.test((lines[i + 1] || '').trim())) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i].trim())) {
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
      !/^(#{1,4}\s|```|>\s?|(-{3,}|\*{3,}|_{3,})$|\|)/.test(lines[i].trim()) &&
      !IMAGE_RE.test(lines[i].trim()) &&
      !LIST_RE.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return { html: out.join('\n'), headings };
}

/** 把最后一节「启发」包成独立的提示框。 */
export function wrapInsight(html) {
  const m = html.match(/<h2 id="([^"]+)">启发<\/h2>/);
  if (!m) return html;
  const head = html.slice(0, m.index);
  const rest = html.slice(m.index + m[0].length);
  const next = rest.indexOf('<h2');
  const body = next === -1 ? rest : rest.slice(0, next);
  const tail = next === -1 ? '' : rest.slice(next);
  return `${head}<section class="insight"><h2 id="${m[1]}">启发</h2>${body}</section>${tail}`;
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

// ---------------------------------------------------------------- 像素图标

const px = (cells, fill) =>
  `<svg class="px-icon" viewBox="0 0 ${cells[0].length} ${cells.length}" shape-rendering="crispEdges" aria-hidden="true">${cells
    .map((row, y) =>
      [...row]
        .map((ch, x) => (ch === '#' ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>` : ''))
        .join(''),
    )
    .join('')}</svg>`;

const ICONS = {
  home: px(['..####..', '.######.', '########', '#.####.#', '#.####.#', '#.####.#', '########'], 'currentColor'),
  papers: px(['#######.', '#.....#.', '#.###.#.', '#.....#.', '#.###.#.', '#.....#.', '#######.'], 'currentColor'),
  daily: px(['#.#.#.#.', '########', '#......#', '#.####.#', '#......#', '#.####.#', '########'], 'currentColor'),
  doc: px(['######..', '#....#..', '#.##.###', '#....#..', '#.##.#..', '#....#..', '######..'], 'currentColor'),
};

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'%3E%3Crect width='8' height='8' fill='%231f1b2e'/%3E%3Crect x='3' y='1' width='2' height='2' fill='%23ffd23f'/%3E%3Crect x='1' y='5' width='2' height='2' fill='%231f8a5b'/%3E%3Crect x='5' y='5' width='2' height='2' fill='%23d6453d'/%3E%3Crect x='3' y='3' width='1' height='1' fill='%23fbf3dc'/%3E%3Crect x='4' y='3' width='1' height='1' fill='%23fbf3dc'/%3E%3Crect x='2' y='4' width='1' height='1' fill='%23fbf3dc'/%3E%3Crect x='5' y='4' width='1' height='1' fill='%23fbf3dc'/%3E%3C/svg%3E";

const DAG_ART = `<svg class="dag-art" viewBox="0 0 64 44" shape-rendering="crispEdges" role="presentation">
  <g fill="#1f1b2e">
    <rect x="31" y="10" width="2" height="4"/><rect x="19" y="14" width="12" height="2"/><rect x="33" y="14" width="12" height="2"/>
    <rect x="19" y="16" width="2" height="4"/><rect x="43" y="16" width="2" height="4"/>
    <rect x="9" y="26" width="10" height="2"/><rect x="19" y="28" width="2" height="2"/><rect x="9" y="30" width="2" height="2"/>
    <rect x="43" y="26" width="2" height="6"/><rect x="31" y="30" width="12" height="2"/>
  </g>
  <g stroke="#1f1b2e" stroke-width="2">
    <rect x="24" y="2" width="16" height="8" fill="#ffd23f"/>
    <rect x="12" y="20" width="16" height="6" fill="#1f8a5b"/>
    <rect x="36" y="20" width="16" height="6" fill="#fbf3dc"/>
    <rect x="2" y="32" width="14" height="8" fill="#fbf3dc"/>
    <rect x="18" y="32" width="10" height="8" fill="#fbf3dc" stroke-dasharray="2 2"/>
    <rect x="44" y="32" width="16" height="8" fill="#d6453d" class="blink"/>
  </g>
</svg>`;

// ---------------------------------------------------------------- 模板

const PAGE_COUNTS = { papers: 0, daily: 0 };

function page({ title, description, root = '', active = '', breadcrumb, main, toc = [] }) {
  const nav = [
    { key: 'home', href: `${root}index.html`, label: '首页', icon: ICONS.home, count: '' },
    { key: 'papers', href: `${root}papers/index.html`, label: SECTIONS.papers.label, icon: ICONS.papers, count: PAGE_COUNTS.papers },
    { key: 'daily', href: `${root}daily/index.html`, label: SECTIONS.daily.label, icon: ICONS.daily, count: PAGE_COUNTS.daily },
  ];
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#1f8a5b">
<meta name="description" content="${escapeHtml(description)}">
<title>${escapeHtml(title)} · ${SITE.title}</title>
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<a class="skip-link" href="#main">跳至正文</a>
<input type="checkbox" id="nav-toggle" class="nav-toggle" aria-hidden="true">
<aside class="sidebar">
  <a href="${root}index.html" class="brand" aria-label="${SITE.title} 首页">
    <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 8 8" shape-rendering="crispEdges"><rect x="3" y="0" width="2" height="2" fill="#ffd23f"/><rect x="0" y="6" width="2" height="2" fill="#1f8a5b"/><rect x="6" y="6" width="2" height="2" fill="#d6453d"/><rect x="3" y="2" width="1" height="1" fill="#fbf3dc"/><rect x="4" y="2" width="1" height="1" fill="#fbf3dc"/><rect x="2" y="3" width="1" height="1" fill="#fbf3dc"/><rect x="5" y="3" width="1" height="1" fill="#fbf3dc"/><rect x="1" y="4" width="1" height="1" fill="#fbf3dc"/><rect x="6" y="4" width="1" height="1" fill="#fbf3dc"/><rect x="0" y="5" width="1" height="1" fill="#fbf3dc"/><rect x="7" y="5" width="1" height="1" fill="#fbf3dc"/></svg></span>
    <span><strong>MetaInfer</strong><small>WIKI</small></span>
  </a>
  <div class="edition">PAPER READING · DAILY LOG</div>
  <nav class="nav" aria-label="主导航">
    ${nav
      .map(
        (n) =>
          `<a class="nav-link${n.key === active ? ' active' : ''}" href="${n.href}">${n.icon}<span>${n.label}</span>${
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
    <label class="menu-toggle" for="nav-toggle" aria-label="展开导航">≡</label>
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
  const position = p.section === 'papers' ? `NO.${String(index + 1).padStart(2, '0')}` : p.date;
  const nav = `<nav class="lesson-bottom">
      ${prev ? `<a class="pager" href="${prev.slug}.html"><small>← 上一篇</small><span>${escapeHtml(prev.title)}</span></a>` : '<span></span>'}
      ${next ? `<a class="pager next" href="${next.slug}.html"><small>下一篇 →</small><span>${escapeHtml(next.title)}</span></a>` : '<span></span>'}
    </nav>`;
  const body = p.html.replace(/src="img\//g, `src="${root}img/`);
  const main = `    <div class="reader-layout">
      <article class="reader-body">
        <a class="back-link" href="index.html">← ${section.label}</a>
        <header class="page-header">
          <span class="eyebrow">${section.en} · ${escapeHtml(position)}</span>
          <h1>${escapeHtml(p.title)}</h1>
          ${p.en ? `<p class="en-title">${escapeHtml(p.en)}</p>` : ''}
          <div class="page-meta">${meta.join('')}</div>
        </header>
        ${body}
        ${nav}
      </article>
      ${
        p.headings.length
          ? `<aside class="reader-sidebar"><div class="panel"><h3>本页目录</h3><nav class="toc">${p.headings
              .map((h) => `<a href="#${h.id}">${escapeHtml(h.text)}</a>`)
              .join('')}</nav></div></aside>`
          : ''
      }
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

function row(p, i) {
  const lead = p.section === 'papers' ? String(i + 1).padStart(2, '0') : p.date.slice(5);
  return `        <a class="entry-row" href="${p.slug}.html">
          <span class="entry-index">${escapeHtml(lead)}</span>
          <span class="entry-info">
            <strong>${escapeHtml(p.title)}</strong>
            ${p.summary ? `<span class="entry-summary">${escapeHtml(p.summary)}</span>` : ''}
            <span class="entry-meta">${p.venue ? `<span>${escapeHtml(p.venue)}</span>` : ''}${p.date && p.section === 'papers' ? `<span>${escapeHtml(p.date)}</span>` : ''}${p.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</span>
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

function homePage(papers, daily) {
  const latest = daily.slice(-5).reverse();
  const hero = `    <section class="home-hero">
      <div class="hero-copy">
        <span class="eyebrow">METAINFER WIKI</span>
        <h1>把读过的论文和每天的学习，写成一条能回看的线索。</h1>
        <p>每篇只讲思想：从背景和问题出发，看现有方法卡在哪里、论文换了一种什么思路、实验说明了什么，最后落到启发。</p>
        <div class="hero-actions">
          <a class="button" href="papers/index.html">读论文分享</a>
          <a class="button secondary" href="daily/index.html">看每日学习</a>
        </div>
      </div>
      <div class="hero-art">${DAG_ART}<span class="hero-caption">GOAL → GROW → RUN → REVIEW</span></div>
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
          <a class="panel-link" href="papers/index.html"><strong>${ICONS.papers}论文分享</strong><small>${SECTIONS.papers.intro}</small></a>
          <a class="panel-link" href="daily/index.html"><strong>${ICONS.daily}每日学习</strong><small>${SECTIONS.daily.intro}</small></a>
        </div>
        <div class="panel note-panel">
          <h3>怎么读</h3>
          <p>每篇的最后一节「启发」是重点：前几条是判断，后面写这条想法和 MetaInfer 的关系。</p>
        </div>
      </aside>
    </div>`;
  return page({
    title: '首页',
    description: `MetaInfer 团队的论文分享与每日学习记录：${papers.length} 篇分享论文和 ${daily.length} 天学习笔记，每篇只讲思想，最后落到和 MetaInfer 的关系。`,
    root: '',
    active: 'home',
    breadcrumb: `<strong>首页</strong>`,
    main,
  });
}

// ---------------------------------------------------------------- 构建

/** 根目录下的跳转页：让 /2026-12-14.html 这类手输或旧地址也能打开。 */
function redirectPage(target, title) {
  const url = escapeHtml(target);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=${url}">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<link rel="canonical" href="${url}">
<script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>
</head>
<body>
<p>页面已移到 <a href="${url}">${url}</a>。</p>
</body>
</html>
`;
}

function notFoundPage() {
  const main = `    <div class="panel not-found">
      <span class="eyebrow">404</span>
      <h1>页面不存在</h1>
      <p>这个地址没有对应的页面。每篇笔记都在「每日学习」或「论文分享」目录下，例如 <code>daily/2026-12-14.html</code>。</p>
      <div class="hero-actions">
        <a class="button" href="index.html">回首页</a>
        <a class="button secondary" href="daily/index.html">每日学习</a>
        <a class="button secondary" href="papers/index.html">论文分享</a>
      </div>
    </div>`;
  return page({
    title: '页面不存在',
    description: '这个地址没有对应的页面。',
    root: '',
    active: '',
    breadcrumb: '<strong>页面不存在</strong>',
    main,
  });
}

function write(relPath, content) {
  const target = join(OUT, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) copyDir(src, dst);
    else copyFileSync(src, dst);
  }
}

export function build() {
  const papers = readSection('papers');
  const daily = readSection('daily');
  PAGE_COUNTS.papers = papers.length;
  PAGE_COUNTS.daily = daily.length;

  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  write('.nojekyll', '');
  if (existsSync(STATIC)) copyDir(STATIC, OUT);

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
      write(`${p.slug}.html`, redirectPage(`${SECTIONS[key].dir}/${p.slug}.html`, p.title));
    });
  }
  write('index.html', homePage(papers, daily));
  write('404.html', notFoundPage());
  return { papers: papers.length, daily: daily.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = build();
  console.log(`docs/ 已生成：论文分享 ${result.papers} 篇，每日学习 ${result.daily} 篇。`);
}
