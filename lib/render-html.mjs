// 渲染 HTML：
// 1. 离线单文件模式（published=false）：内嵌全量版本，双击即开，保留原有 hash 切换体验
// 2. 线上发布模式（published=true）：轻量化首页 + 独立版本页 + 归档/月度/专题聚合页，全面优化 SEO
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { icon, shortText } from './display.mjs';
import { groupByCategory } from './categorize.mjs';

// PV 统计端点（腾讯云 SCF 函数 URL，公开只读计数；留空则不渲染统计）
const PV_ENDPOINT = 'https://1451971551-0sblc81ss1.ap-guangzhou.tencentscf.com';

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
export function escAttr(s) { return esc(s); }

export const CHIP = {
  feature: { cls: 'chip-feature', ico: '🚀', label: '新功能' },
  improvement: { cls: 'chip-improve', ico: '🔧', label: '改进' },
  fix: { cls: 'chip-fix', ico: '🐛', label: '关键修复' },
  other: { cls: 'chip-other', ico: '⭐', label: '亮点' },
};
// 明细分组标题（与亮点区分：修复不带「关键」、其他用 📌）
export const GROUP_CHIP = {
  feature: CHIP.feature,
  improvement: CHIP.improvement,
  change: { cls: 'chip-change', ico: '🔄', label: '变更' },
  fix: { cls: 'chip-fix', ico: '🐛', label: '修复' },
  other: { cls: 'chip-other', ico: '📌', label: '其他' },
};

export function fmtText(s, B = '`') {
  return esc(s).replace(new RegExp(B + '([^' + B + ']+)' + B, 'g'), '<code>$1</code>');
}

/** 官方 CHANGELOG.md 中该版本标题的 GitHub 锚点（"2.1.327" → "21327"） */
const GH_CHANGELOG = 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md';
export function ghSrcUrl(version) {
  return `${GH_CHANGELOG}#${version.replace(/[^A-Za-z0-9-]/g, '').toLowerCase()}`;
}

export function renderHtml({ versions, translated, generatedAt = new Date(), source }) {
  const data = versions.map((v) => {
    const t = translated[v.version];
    const ok = !!(t && Array.isArray(t.entries) && t.entries.length);
    const entries = ok ? t.entries : v.entries;
    return {
      version: v.version,
      date: v.date || null,
      highlights: (t?.highlights || []).filter((h) => h.text),
      entries,
      // 用英文原文归类，1:1 映射回展示条目（未翻译版本直接按英文归类）
      groups: groupByCategory(v.entries, entries),
      translated: ok,
      total: v.entries.length,
    };
  });

  const p = (x) => String(x).padStart(2, '0');
  const generated = `${generatedAt.getFullYear()}-${p(generatedAt.getMonth() + 1)}-${p(generatedAt.getDate())} ${p(generatedAt.getHours())}:${p(generatedAt.getMinutes())}`;
  return renderViewer({ data, generatedAt: generated });
}

/** 线上页面侧边栏仅静态渲染最近 15 版 + 当前版本前后 5 版，避免每页重复 450+ 导航噪音 */
function curatedTocIndices(total, activeIdx) {
  const set = new Set();
  const recentLimit = Math.min(total, 15);
  for (let i = 0; i < recentLimit; i++) set.add(i);
  const start = Math.max(0, activeIdx - 5);
  const end = Math.min(total - 1, activeIdx + 5);
  for (let i = start; i <= end; i++) set.add(i);
  return Array.from(set).sort((a, b) => a - b);
}

const REPO = 'https://github.com/xianshulaoshi/claude-code-changelog-cn';
const SITE = 'https://xianshulaoshi.github.io/claude-code-changelog-cn/';
const json = obj => JSON.stringify(obj).replace(/</g, '\\u003c');
const asset = (file, encoding = 'utf8') => fs.readFileSync(new URL('./web/' + file, import.meta.url), encoding);
const jsFiles = ['site.js', 'waves.js'];
// 页面间可复用静态资源。仅当文件内容变化时才更新其缓存地址。
const webFiles = Object.fromEntries(['site.css', ...jsFiles].map(file => [
  file, file + '?v=' + createHash('sha256').update(asset(file)).digest('hex').slice(0, 12),
]));
const labels = { all: '全部', ...Object.fromEntries(Object.entries(GROUP_CHIP).map(([key, c]) => [key, c.label])) };
const links = items => items.map(l => `<a href="${escAttr(l.href)}">${esc(l.label.replace(/^[📚🗓📡] /u, ''))}</a>`).join('');
const dateOf = d => d.date ? `<time class="vdate" datetime="${escAttr(d.date)}">${esc(d.date.replaceAll('-', '.'))}</time>` : '';
const monthOf = d => d.date?.slice(0, 7) || 'undated';

function renderNav(base, published, page) {
  const root = published ? base : SITE;
  const home = published ? base : '#';
  const nav = [['最新动态', home, 'home'], ['版本对比', root + 'compare.html', 'compare'],
    ['归档', root + 'archive.html', 'archive'], ['专题', root + '#topics', 'topic']];
  const navHtml = nav.map(([title, href, key]) =>
    `<a href="${href}"${key === page ? ' aria-current="page"' : ''}${key === 'topic' ? ' data-topics' : ''}>${title}</a>`).join('');
  return `<header class="top"><div class="top-inner">
    <a class="brand" href="${home}"><i></i><strong>Claude Code</strong><span>更新日志</span></a>
    <nav aria-label="主导航">${navHtml}</nav>
    <div class="tools">
      <button data-search aria-label="搜索更新" aria-keyshortcuts="Meta+k Control+k">${icon('search')}<span>搜索更新…</span><kbd>⌘ K</kbd></button>
      <button class="theme" aria-label="切换明暗主题">${icon('sun')}${icon('moon')}</button>
      <a class="github" href="${REPO}" aria-label="GitHub 仓库">${icon('github')}</a>
      <button data-open="menu" aria-label="打开菜单">${icon('menu')}</button>
    </div>
  </div></header>
  <dialog id="menu" aria-label="网站导航" closedby="any"><div class="dialog-title">导航<button data-close aria-label="关闭">${icon('x')}</button></div>
    <nav>${navHtml}<a href="${REPO}">GitHub ↗</a><button class="theme">${icon('sun')}${icon('moon')}切换明暗主题</button></nav>
  </dialog>`;
}

function art() {
  return `<div class="art" aria-hidden="true"><canvas></canvas><div class="mascot"></div></div>`;
}

function searchDialog() {
  return `<dialog id="finder" aria-label="跨版本搜索">
    <div class="search-page">
      <div class="search-head">${art()}<h2>版本检索</h2><p id="scope"></p></div>
      <div class="glass search-panel">
        <div class="query">${icon('search')}<input id="q" autofocus type="search" autocomplete="off" aria-label="搜索版本或关键词" placeholder="搜索版本或关键词">
          <button id="qc" aria-label="清空搜索">${icon('x')}</button><button data-close aria-label="退出搜索">Esc</button></div>
        <div class="search-bar"><div class="tabs">${Object.entries(labels).map(([key,label]) => `<button data-kind="${key}" aria-pressed="${key === 'all'}">${label}</button>`).join('')}</div>
          <select id="sort" aria-label="结果排序"><option>最新优先</option><option>最早优先</option></select></div>
        <div class="matches"><div id="results" aria-label="搜索结果"></div><div id="preview"></div></div>
        <div class="search-foot"><span role="status" id="status"></span><span>↑ ↓ 选择　↵ 打开　Esc 退出</span></div>
      </div>
    </div>
  </dialog>`;
}

function shell({ page, metadata, body, basePath = './', published = true, payload = {} }) {
  // 发布版复用同一套静态文件；单文件导出将这些资源原样内嵌。
  const assets = basePath + 'assets/';
  const style = published ? `<link rel="stylesheet" href="${assets}${webFiles['site.css']}">`
    : '<style>' + asset('site.css').replace(/url\(([a-z]+\.webp)\)/g, (_, name) =>
      'url(data:image/webp;base64,' + asset(name, 'base64') + ')') + '</style>';
  const script = jsFiles.map(file => published ? `<script defer src="${assets}${webFiles[file]}"></script>` :
    `<script>${asset(file)}</script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
${metadata || '<title>Claude Code 更新日志（中文版）</title>'}
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.85em' font-size='95' fill='%23ff722e'>✳</text></svg>">
<script>try{const mode=localStorage.getItem('ccch-theme-choice');if(mode)document.documentElement.dataset.theme=mode}catch{}</script>
${style}
</head>
<body class="page-${page}">
<a class="skip" href="#main">跳到内容</a>
${renderNav(basePath, published, page)}
<main id="main">${body}</main>
<button id="topBtn" aria-label="回到顶部" hidden>${icon('up')}</button>
<footer>
  ${published ? `<nav><a href="${basePath}">最新版本</a><a href="${basePath}archive.html">历史归档</a><a href="${basePath}compare.html">版本对比</a><a href="${basePath}feed.xml">RSS 订阅</a></nav>` : ''}
  非官方中文整理 · AI 翻译与摘要 · <a href="${GH_CHANGELOG}" target="_blank" rel="noopener">Anthropic 英文原文</a> · <a href="${REPO}/issues">反馈翻译问题</a>
  ${PV_ENDPOINT ? `<span id="pv" data-ep="${PV_ENDPOINT}"></span>` : ''}
</footer>
${searchDialog()}
<script id="page-data" type="application/json">${json({ ...payload, published, basePath, labels })}</script>
${script}
</body></html>`.replace(/[ \t]+$/gm, '');
}

function highlights(d) {
  return d.highlights.length ? d.highlights : d.groups.slice(0, 1).flatMap(g =>
    g.entries.slice(0, 2).map(text => ({ type: g.key, text })));
}

function brief(h, compact) {
  const type = Object.hasOwn(GROUP_CHIP, h.type) ? h.type : 'other';
  const name = labels[type];
  const symbol = { feature: '+', improvement: '↑', fix: '✓', change: '⇄', other: '✦' }[type];
  const tag = compact ? `<i aria-label="${name}">${symbol}</i>` : `<b>${icon(type)}${name}</b>`;
  return `<details class="brief ${type}${shortText(h.text) === h.text ? ' uncut' : ''}" data-type="${type}"><summary>${tag}<span>${fmtText(shortText(h.text))}</span></summary>
    <p>${fmtText(h.text)}</p></details>`;
}

export function renderTimeline({ list, months, active, latest, topicLinks, base = './', published = true }) {
  const options = months.map(ym => {
    const [year,month] = ym.split('-');
    const text = month ? year + ' 年 ' + Number(month) + ' 月' : '日期待补';
    return `<option value="${ym}"${ym === active ? ' selected' : ''}>${text}</option>`;
  }).join('');
  const url = published ? base + 'versions/' : '#';
  const types = ['all', ...new Set(list.flatMap(d => highlights(d).map(h => h.type)))];
  return `<section class="timeline" aria-label="版本时间线">
    <div class="ice-head">
      <div class="ice-scene" aria-hidden="true"><i></i></div>
      <h2>版本时间线</h2>
      <div class="time-actions"><label><select aria-label="选择月份" id="month">${options}</select>${icon('down')}</label>
        <a href="${published ? base : SITE}compare.html">${icon('compare')}对比</a>
      </div>
    </div>
    <div class="switches"><button aria-pressed="true" data-view="versions">按版本</button>
      <button aria-pressed="false" data-view="topics">按专题</button>
      <button id="filter" data-open="filters">${icon('filter')}<span>筛选</span></button></div>
    <dialog id="filters" aria-label="筛选亮点" closedby="any">
      <div class="dialog-title">筛选亮点<button data-close aria-label="关闭">${icon('x')}</button></div>
      ${types.map(t => `<button data-filter="${escAttr(t)}" aria-pressed="${t === 'all'}">${esc(labels[t] || '其他')}</button>`).join('')}
    </dialog>
    <div id="by-topic" hidden>${links(topicLinks) || '<p>这个月暂无专题</p>'}</div>
    <div id="by-version">
      ${list.map(d => {
        const href = url + escAttr(d.version) + (published ? '.html' : '');
        return `<section class="stop${d.version === latest ? ' latest' : ''}" data-month="${monthOf(d)}">
          <h3><a href="${href}"><strong>v${esc(d.version)}</strong>${d.version === latest ? '<em>最新</em>' : ''}
          <small>${d.date ? d.date.slice(5).replace('-', '.') : ''}</small><span>${d.total} 条 ↗</span></a></h3>
          ${highlights(d).map(h => brief(h, true)).join('')}
        </section>`;
      }).join('')}
      <p id="no-matches" hidden>本月没有这类亮点，请切换筛选条件。</p>
    </div>
  </section>`;
}
// 首页与最新版详情共享亮点和明细。切换布局时可直接复用这些节点。
function renderContent(d, i, open) {
  return `<div class="high-head"><h3>${icon('other')}${d.highlights.length ? '本版亮点' : '更新速览'} <small>${String(highlights(d).length).padStart(2, '0')}</small></h3>
      <a href="${ghSrcUrl(d.version)}" target="_blank" rel="noopener">英文原文 ↗</a></div>
    <div class="highlights">${highlights(d).map(h => brief(h, false)).join('')}</div>
    <div class="detail-bar">
      <button class="toggle" aria-expanded="${open}" aria-controls="log-${i}">${icon('list')}更新明细 ${icon('down')}</button>
      <div class="tabs">
        <button data-cat="all" aria-pressed="true">全部 ${d.entries.length}</button>
        ${d.groups.map(g => `<button data-cat="${escAttr(g.key)}" aria-pressed="false">${esc(g.label)} ${g.count}</button>`).join('')}
      </div>
    </div>
    <div id="log-${i}">
      <div class="details${open ? ' open' : ''}">
        ${d.groups.map(g => `<section class="group" data-group="${escAttr(g.key)}"><h4>${esc(g.label)} <small>${g.count}</small></h4>
          <ul class="entries">${g.entries.map(e => `<li>${fmtText(e)}</li>`).join('')}</ul>
        </section>`).join('')}
      </div>
    </div>`;
}

function renderRelease(d, i, data, published, activeIdx, href, standalone, relatedLinks, fragment = false) {
  const previous = data[i - 1], next = data[i + 1];
  const open = published && standalone;
  const pager = (row, rel, arrow, direction) => {
    if (!row) return `<span class="muted">已是${rel === 'prev' ? '最新' : '最早'}版本</span>`;
    const text = rel === 'prev' ? arrow + ' v' + esc(row.version) : 'v' + esc(row.version) + ' ' + arrow;
    return published ? `<a class="btn pn-btn" href="${href(row.version)}" rel="${rel}">${text}</a>` :
      `<button class="btn pn-btn" data-go="${i + direction}">${text}</button>`;
  };
  return `<article class="version${i === activeIdx ? ' current' : ''}" data-version="${escAttr(d.version)}" data-idx="${i}">
    <header class="vhead">
      ${standalone ? `<h1>Claude Code <span class="ver-mono">v${esc(d.version)}</span> 更新日志</h1>` : `<h2>v${esc(d.version)}</h2>`}
      ${dateOf(d)}${!d.translated ? '<span>未翻译 · 保留原文</span>' : ''}
    </header>
    ${fragment ? '<template data-content></template>' : renderContent(d, i, open)}
    ${relatedLinks.length ? `<nav class="quick-nav related" aria-label="相关更新">${links(relatedLinks)}</nav>` : ''}
    <nav class="pn" aria-label="相邻版本导航">${pager(previous, 'prev', '←', -1)}${pager(next, 'next', '→', 1)}</nav>
  </article>`;
}

export function renderViewer({
  data, generatedAt, metadata, activeIndex = null, published = false,
  quickLinks = [], relatedLinks = [], timeline = '', latestView, fragment = false,
}) {
  const standalone = activeIndex !== null;
  const basePath = standalone ? '../' : './';
  const idx = activeIndex ?? 0;
  const current = data[idx];
  const href = v => published ? (standalone ? '' : 'versions/') + escAttr(v) + '.html' : '#' + escAttr(v);
  const tocIndices = published ? curatedTocIndices(data.length, idx) : data.map((_, i) => i);
  const toc = tocIndices.map(i => {
    const d = data[i];
    return `<li><a href="${href(d.version)}"${idx === i ? ' class="active"' : ''} data-ver="${escAttr(d.version)}" title="${escAttr(d.date)} · ${d.total} 条">v${esc(d.version)}<span>${esc(d.date?.slice(5))}</span></a></li>`;
  }).join('');
  const next = data[idx + 1];
  const compare = (published ? basePath : SITE) + 'compare.html';
  const counts = {
    versions: data.length,
    entries: data.reduce((n, d) => n + d.entries.length, 0),
    highlights: data.reduce((n, d) => n + d.highlights.length, 0),
  };
  if (!published) {
    const topics = ['MCP', 'VS Code', 'Hooks', 'Skills', 'Windows', '沙箱', '/compact', 'Agent'];
    timeline = renderTimeline({ list: data, months: [...new Set(data.map(monthOf))], active: monthOf(current),
      latest: current.version, published, topicLinks: topics.map(label => ({ label, href: '#search=' + encodeURIComponent(label) })) });
  }
  const sections = published ? renderRelease(current, idx, data, true, idx, href, standalone, relatedLinks, fragment)
    : data.map((d, i) => renderRelease(d, i, data, false, idx, href, false, [])).join('');
  const body = `
    ${standalone ? '' : '<div class="sr"><h1>Claude Code 更新日志中文版</h1></div>'}
    <div class="reader">
      <div class="release-hero">
        ${art()}
        <div class="summary">
          <div class="eyebrow"><strong>${idx === 0 ? '最新版本' : '历史版本'}</strong><span>/</span>${dateOf(current)}</div>
          <a class="release-id" href="${href(current.version)}">v${esc(current.version)}</a>
          <select id="version-picker" aria-label="切换版本">${tocIndices.map(i =>
            `<option value="${escAttr(data[i].version)}"${idx === i ? ' selected' : ''}>v${esc(data[i].version)}</option>`).join('')}</select>
          <div class="actions">
            <button id="jump">查看 ${current.total} 条更新 ↓</button>
            <a id="compare-link" href="${compare}${next ? '#' + escAttr(next.version) + '..' + escAttr(current.version) : ''}">${icon('change')}${next ? '对比上一版' : '版本对比'}</a>
          </div>
        </div>
      </div>
      <div class="glass workspace">
        <aside aria-label="版本导航">
          <div class="rail-title"><h3>版本导航 <small>${data.length}</small></h3>
            <button data-step="-1" aria-label="上一个版本" ${idx ? '' : 'disabled'}>${icon('up')}</button>
            <button data-step="1" aria-label="下一个版本" ${next ? '' : 'disabled'}>${icon('down')}</button>
          </div>
          <ol class="toc" id="toc">${toc}</ol>
          ${published ? `<a class="more" href="${basePath}archive.html">全部版本 ↗</a>` : ''}
        </aside>
        <div class="content"><div id="in-page" hidden></div>${sections}</div>
      </div>
      <div class="subnav">${published && !standalone ? `<a href="${href(current.version)}">查看独立版本页 ↗</a>` : ''}
        ${published && standalone ? '<a href="../">← 返回最新动态</a>' : ''}
        ${counts.versions} 个版本 · ${counts.entries} 条明细 · ${counts.highlights} 条亮点${generatedAt ? ' · ' + esc(generatedAt) : ''}
      </div>
    </div>
    ${timeline}
    ${quickLinks.length ? `<nav class="quick-nav shortcuts" id="topics" aria-label="快捷入口">${links(quickLinks)}</nav>` : ''}`;
  const payload = {
    latest: data[0].version, generatedAt, activeIndex, counts,
    prevHref: data[idx - 1] ? href(data[idx - 1].version) : null,
    nextHref: next ? href(next.version) : null,
    latestView,
  };
  if (fragment) {
    return `<head>${metadata}</head><body>${body}<script id="page-data" type="application/json">${json({ ...payload, published, basePath, labels })}</script></body>`;
  }
  return shell({ body, basePath, published, metadata, page: standalone ? 'version' : 'home', payload });
}

export function renderCollectionPage({
  metadata, heading, lead, breadcrumbs = [], quickLinks = [], bodyHtml,
  basePath = './', summaryText = '', timeline = '', page = 'topic',
}) {
  const crumb = breadcrumbs.map((b, i) => i === breadcrumbs.length - 1
    ? esc(b.label) : `<a href="${escAttr(b.href)}">${esc(b.label)}</a>`).join(' / ');
  const body = `<div class="collection">
    <div class="intro${page === 'compare' ? ' sr' : ''}">
      <nav class="breadcrumb" aria-label="面包屑导航">${crumb}</nav>
      <h1>${esc(heading)}</h1>
      <p>${esc(lead)}</p>
      ${quickLinks.length ? `<nav class="quick-nav" aria-label="相关导航">${links(quickLinks)}</nav>` : ''}
    </div>
    ${timeline}${bodyHtml}
    ${summaryText ? `<p class="muted">${esc(summaryText)}</p>` : ''}
  </div>`;
  return shell({ page, metadata, basePath, body });
}
