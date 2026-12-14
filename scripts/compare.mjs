import { esc, escAttr, fmtText } from '../lib/render-html.mjs';
import { stripMd } from './seo.mjs';

// 版本按从新到旧排列，升级时包含目标版，排除当前已安装的版本。
export function range(rows, from, to) {
  const older = rows.findIndex(r => r.version === from);
  const newer = rows.findIndex(r => r.version === to);
  if (older < 0 || newer < 0 || older <= newer) return null;
  const changes = rows.slice(newer, older);
  const total = changes.reduce((n, r) => n + r.total, 0);
  const counts = new Map();
  for (const r of changes) {
    for (const [label, n] of r.counts) counts.set(label, (counts.get(label) || 0) + n);
  }
  const detail = [...counts].map(([label, n]) => label + ' ' + n + ' 条').join('、');
  return { changes, text: '从 v' + from + ' 升级到 v' + to + '，共 ' + changes.length + ' 个版本、' + total + ' 条更新。' + detail + '。' };
}

function startComparison() {
  const rows = JSON.parse(document.getElementById('comparison-data').textContent);
  const form = document.getElementById('compare-form');
  const from = form.elements.namedItem('from');
  const to = form.elements.namedItem('to');
  const status = document.getElementById('comparison-summary');
  const results = document.getElementById('comparison-results');
  function show() {
    const found = range(rows, from.value, to.value);
    results.replaceChildren();
    if (!found) {
      status.textContent = '请选择比当前版本更新的目标版本。';
      return;
    }
    status.textContent = found.text;
    for (const row of found.changes) {
      const article = document.createElement('article');
      article.className = 'card';
      const heading = document.createElement('h2');
      heading.className = 'section-heading';
      const link = document.createElement('a');
      link.href = 'versions/' + row.version + '.html';
      link.textContent = 'v' + row.version + ' · ' + row.total + ' 条更新' + (row.date ? ' · ' + row.date : '');
      heading.append(link);
      const text = document.createElement('p');
      text.textContent = row.point;
      article.append(heading, text);
      results.append(article);
    }
  }
  function restore() {
    const [a, b] = location.hash.slice(1).split('..');
    if (rows.some(r => r.version === a) && rows.some(r => r.version === b)) {
      from.value = a;
      to.value = b;
    } else {
      form.reset();
    }
    show();
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const hash = '#' + from.value + '..' + to.value;
    if (hash === location.hash) show();
    else location.hash = hash;
  });
  window.addEventListener('hashchange', restore);
  if (location.hash) restore();
  form.hidden = false;
}

export function renderComparison(data) {
  const rows = data.map(r => ({
    version: r.version, date: r.date, total: r.total,
    counts: r.groups.map(g => [g.label, g.count]),
    point: stripMd(r.highlights[0]?.text || r.entries[0]),
  }));
  const to = rows[0].version;
  const from = rows[Math.min(3, rows.length - 1)].version;
  const initial = range(rows, from, to);
  const options = selected => rows.map(r =>
    `<option value="${escAttr(r.version)}"${r.version === selected ? ' selected' : ''}>v${esc(r.version)}</option>`).join('');
  const lead = '选择已安装版本和目标版本，查看升级会带来哪些变化。统计包含目标版本，排除已安装版本。每版展示一条要点，点击版本号可查看全部明细。';
  return {
    title: 'Claude Code 版本对比｜升级变化、新功能与修复汇总', description: lead,
    heading: 'Claude Code 版本对比', lead,
    breadcrumbs: [{ href: './', label: '首页' }, { href: 'compare.html', label: '版本对比' }],
    bodyHtml: `<section class="card">
      <form id="compare-form" hidden>
        <label>已安装版本<select name="from">${options(from)}</select></label>
        <label>目标版本<select name="to">${options(to)}</select></label>
        <button class="btn" type="submit">对比更新</button>
      </form>
      <p id="comparison-summary" role="status">${esc(initial?.text || '暂无可对比版本。')}</p>
    </section>
    <div id="comparison-results">${(initial?.changes || []).map(r =>
      `<article class="card"><h2 class="section-heading"><a href="versions/${escAttr(r.version)}.html">v${esc(r.version)} · ${r.total} 条更新${r.date ? ' · ' + r.date : ''}</a></h2><p>${fmtText(r.point)}</p></article>`
    ).join('')}</div>
    <script id="comparison-data" type="application/json">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>
    <script>(() => { ${range.toString()}; (${startComparison.toString()})(); })();</script>`,
  };
}
