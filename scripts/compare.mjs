import { esc, escAttr, fmtText } from '../lib/render-html.mjs';
import { shortText, icon } from '../lib/display.mjs';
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
  return { changes, counts: [...counts], total, text: '从 v' + from + ' 升级到 v' + to + '，共 ' + changes.length + ' 个版本、' + total + ' 条更新。' + detail + '。' };
}

function startComparison() {
  const rows = JSON.parse(document.getElementById('comparison-data').textContent);
  const form = document.getElementById('compare-form');
  const from = form.elements.namedItem('from');
  const to = form.elements.namedItem('to');
  const status = document.getElementById('comparison-summary');
  const results = document.getElementById('comparison-results');
  const track = document.getElementById('track');
  let drag;
  function show() {
    const found = range(rows, from.value, to.value);
    const stats = document.getElementById('stats');
    results.replaceChildren();
    stats.replaceChildren();
    if (!drag) track.replaceChildren();
    if (!found) {
      status.textContent = '请选择比当前版本更新的目标版本。';
      return;
    }
    status.textContent = found.text;
    const total = document.createElement('div');
    const number = document.createElement('strong');
    number.textContent = found.total;
    total.append(number, ' 条更新 · 跨 ' + found.changes.length + ' 个版本');
    const chart = document.createElement('div');
    const bar = document.createElement('div');
    const legend = document.createElement('div');
    bar.className = 'bar';
    legend.className = 'legend';
    for (const [name, n] of found.counts) {
      const part = document.createElement('span');
      const item = document.createElement('span');
      part.dataset.label = item.dataset.label = name;
      part.style.flex = n;
      const weight = Math.round(n * 100 / found.total);
      part.textContent = weight >= 7 ? weight + '%' : '';
      item.textContent = name + ' ' + n;
      bar.append(part);
      legend.append(item);
    }
    chart.append(bar, legend);
    stats.append(total, chart);
    const versions = [from.value, ...found.changes.map(r => r.version).reverse()];
    const step = Math.ceil((versions.length - 1) / 5);
    if (!drag) versions.forEach((version, i) => {
      if (i % step && i !== versions.length - 1) return;
      const point = document.createElement('a');
      point.href = 'versions/' + version + '.html';
      point.draggable = false;
      point.textContent = version;
      const row = rows.find(r => r.version === version);
      point.title = (row.date || '') + ' · ' + row.total + ' 条更新';
      track.append(point);
    });
    for (const row of found.changes) {
      const link = document.createElement('a');
      link.className = 'change-row';
      link.href = 'versions/' + row.version + '.html';
      for (const text of ['v' + row.version, row.date?.slice(5).replace('-', '.') || '', row.point, row.total + ' 条', '›']) {
        const span = document.createElement('span');
        span.textContent = text;
        link.append(span);
      }
      results.append(link);
    }
  }
  // 拖动时固定刻度，松开后把新区间写入可分享的地址。选择框也可以向外扩展区间。
  track.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary || !track.children.length) return;
    const first = track.firstElementChild.getBoundingClientRect();
    const last = track.lastElementChild.getBoundingClientRect();
    const left = first.left + first.width / 2;
    const right = last.left + last.width / 2;
    drag = {
      start: event.clientX, left, span: right - left, moved: false,
      control: event.clientX < (left + right) / 2 ? from : to,
      old: from.selectedIndex, recent: to.selectedIndex,
    };
  });
  track.addEventListener('pointermove', event => {
    if (!drag || !(event.buttons & 1)) return;
    if (!drag.moved && Math.abs(event.clientX - drag.start) < 6) return;
    if (!drag.moved) track.setPointerCapture(event.pointerId);
    drag.moved = true;
    const percent = Math.max(0, Math.min(1, (event.clientX - drag.left) / drag.span));
    const i = Math.round(drag.old - percent * (drag.old - drag.recent));
    const index = drag.control === from ? Math.max(drag.recent + 1, i) : Math.min(drag.old - 1, i);
    form.style.setProperty('--position', 100 * percent + '%');
    if (drag.control.selectedIndex !== index) {
      drag.control.selectedIndex = index;
      show();
    }
  });
  window.addEventListener('pointerup', () => {
    const moved = drag?.moved;
    drag = null;
    if (!moved) return;
    form.style.removeProperty('--position');
    form.requestSubmit();
  });
  window.addEventListener('pointercancel', () => {
    if (!drag) return;
    drag = null;
    form.style.removeProperty('--position');
    restore();
  });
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
  form.addEventListener('change', () => form.requestSubmit());
  const button = document.getElementById('share');
  button.addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = from.value + '..' + to.value;
    try {
      await navigator.clipboard.writeText(url.href);
      button.textContent = '已复制';
      setTimeout(() => { button.textContent = '复制链接'; }, 1600);
    } catch {
      window.prompt('复制对比链接', url.href);
    }
  });
  restore();
  form.hidden = false;
}

export function renderComparison(data) {
  const rows = data.map(r => ({
    version: r.version, date: r.date, total: r.total,
    counts: r.groups.map(g => [g.label, g.count]),
    point: stripMd(shortText(r.highlights[0]?.text || r.entries[0])),
  }));
  const to = rows[0].version;
  const from = rows[Math.min(3, rows.length - 1)].version;
  const initial = range(rows, from, to);
  const options = selected => rows.map(r =>
    `<option value="${escAttr(r.version)}"${r.version === selected ? ' selected' : ''}>v${esc(r.version)}</option>`).join('');
  const lead = '选择已安装版本和目标版本，查看升级会带来哪些变化。统计包含目标版本，排除已安装版本。每版展示一条要点，点击版本号可查看全部明细。';
  return {
    title: 'Claude Code 版本对比｜升级变化、新功能与修复汇总', description: lead,
    page: 'compare', heading: 'Claude Code 版本对比', lead,
    breadcrumbs: [{ href: './', label: '首页' }, { href: 'compare.html', label: '版本对比' }],
    bodyHtml: `<div class="compare-title"><h2>版本对比</h2><button id="share">${icon('copy')}复制链接</button></div>
    <form id="compare-form" hidden>
      <label>已安装版本<select name="from">${options(from)}</select></label>
      <div class="art" aria-hidden="true"><canvas></canvas><div class="mascot"></div></div>
      <label>目标版本<select name="to">${options(to)}</select></label>
      <button class="sr" type="submit">对比更新</button>
    </form>
    <nav id="track" aria-label="区间版本"></nav>
    <div class="glass compare-board">
    <div id="stats"></div>
    <p id="comparison-summary" role="status">${esc(initial?.text || '暂无可对比版本。')}</p>
    <h2>版本明细</h2>
    <div id="comparison-results">${(initial?.changes || []).map(r =>
      `<article class="card"><h2 class="section-heading"><a href="versions/${escAttr(r.version)}.html">v${esc(r.version)} · ${r.total} 条更新${r.date ? ' · ' + r.date : ''}</a></h2><p>${fmtText(r.point)}</p></article>`
    ).join('')}</div>
    <p class="muted">统计包含目标版本，不含已安装版本。</p></div>
    <script id="comparison-data" type="application/json">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>
    <script>(() => { ${range.toString()}; (${startComparison.toString()})(); })();</script>`,
  };
}
