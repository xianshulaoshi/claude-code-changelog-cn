(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const { published, basePath: base, labels, latestView } = JSON.parse($('#page-data').textContent);
  const basePath = new URL(base, location.href).href;
  let navigate = href => location.assign(href);
  const mobile = matchMedia('(max-width: 760px)');
  const current = () => $('.version.current');
  const releases = all('.version');
  const finder = $('#finder');
  const input = $('#q');
  const menu = $('#menu');
  const topBar = $('.top');
  const picker = $('#version-picker');
  const month = $('#month');
  const scrollStart = () => window.scrollTo({ top: 0, behavior: 'instant' });
  const pressed = (buttons, selected) => buttons.forEach(b => b.setAttribute('aria-pressed', b === selected));

  function open(panel) {
    if (menu.open) menu.close();
    panel.showModal();
  }
  all('[data-open]').forEach(b => b.onclick = () => open(document.getElementById(b.dataset.open)));
  all('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  all('dialog').forEach(panel => panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close();
  }));
  all('.theme').forEach(b => b.onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = getComputedStyle(root).colorScheme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('ccch-theme-choice', root.dataset.theme); } catch {}
  });

  // 使用同一份亮点提供月份切换、专题入口和按类别筛选。
  if (month) {
    const stops = all('.stop');
    const views = all('[data-view]');
    const filters = all('[data-filter]');
    let filter = 'all';
    function filterStops() {
      let count = 0;
      for (const stop of stops) {
        if (month.value && stop.dataset.month !== month.value) {
          stop.hidden = true;
          continue;
        }
        const items = all('.brief', stop);
        for (const item of items) item.hidden = filter !== 'all' && item.dataset.type !== filter;
        stop.hidden = filter !== 'all' && !items.some(item => !item.hidden);
        if (!stop.hidden) count++;
      }
      $('#no-matches').hidden = !!count;
    }
    month.onchange = () => {
      if (published) location.assign(basePath + 'monthly/' + month.value + '.html');
      else filterStops();
    };
    function setView(topics) {
      $('#by-version').hidden = topics;
      $('#by-topic').hidden = !topics;
      $('#filter').hidden = topics;
      pressed(views, views[Number(topics)]);
    }
    views.forEach(b => b.onclick = () => setView(b.dataset.view === 'topics'));
    filters.forEach(b => b.onclick = () => {
      filter = b.dataset.filter;
      $('#filter span').textContent = filter === 'all' ? '筛选' : labels[filter];
      pressed(filters, b);
      filterStops();
      $('#filters').close();
    });
    all('[data-topics]').forEach(a => a.onclick = e => {
      if (document.body.classList.contains('page-version')) return;
      e.preventDefault();
      menu.close();
      setView(true);
      if (!published && location.hash) history.replaceState(null, '', location.pathname);
      document.body.classList.remove('selected');
      $('.timeline').scrollIntoView();
    });
    if (location.hash === '#topics') {
      setView(true);
      requestAnimationFrame(() => $('.timeline').scrollIntoView());
    }
    filterStops();
  }

  function details(section, type, expand = true) {
    $('.details', section).classList.toggle('open', expand);
    $('.toggle', section).setAttribute('aria-expanded', expand);
    if (!type) return;
    const buttons = all('[data-cat]', section);
    pressed(buttons, buttons.find(b => b.dataset.cat === type));
    all('.group', section).forEach(g => g.hidden = type !== 'all' && type !== g.dataset.group);
  }
  let fullPicker = false, versions;
  function fillPicker() {
    if (!published || fullPicker || !mobile.matches || !document.body.classList.contains('page-version')) return;
    if (versions) return;
    versions = readJson('versions-index').then(list => {
      const value = picker.value;
      picker.replaceChildren(...list.map(([v]) => new Option('v' + v, v, false, v === value)));
      fullPicker = true;
    }).catch(() => { versions = null; }); // 无网络时仍可使用静态选项。
  }
  function centerLink() {
    if (mobile.matches) return;
    const toc = $('#toc');
    const link = $('.active', toc);
    if (link) toc.scrollTop = link.offsetTop - toc.clientHeight / 3;
  }

  // 发布版直接复用独立 HTML。保留页头、搜索、画布和首页时间线，只切换阅读区和页面元数据。
  function enableReader() {
    const reader = $('.reader');
    const root = new URL('versions/', basePath).href;
    const firstPath = location.pathname;
    const parts = ['.summary', '.workspace', '.subnav', '#page-data'];
    const head = 'title, meta[name=description], meta[property^="og:"], meta[name^="twitter:"], link[rel=canonical], link[rel=prev], link[rel=next], script[type="application/ld+json"]';
    const cache = new Map();
    const first = snapshot(document);
    const latestPath = latestView && new URL($('.release-id').href).pathname;
    let path = firstPath, sequence = 0, warmTimer, hoverTimer;
    let lastQuery = location.search;
    const versionOf = url => url.href.startsWith(root) &&
      url.pathname.split('/').pop().match(/^(\d+(?:\.\d+)+(?:[-+][\w.+-]+)?)\.html$/)?.[1];
    // 导航后相对路径的基准从首页变成 versions/，常驻区域的链接须保持指向原处。
    all('.top a, #menu a, footer a').forEach(a => { a.href = a.href; });
    const progress = element('div');
    progress.className = 'reader-progress';
    progress.setAttribute('role', 'status');
    document.body.append(progress);

    function snapshot(doc) {
      return {
        home: doc.body.classList.contains('page-home'),
        nodes: Object.fromEntries(parts.map(selector => [selector, $(selector, doc)])),
        metadata: all(head, doc.head),
      };
    }

    // 预读和点击共享同一个请求。只缓存小量原始文本，避免保留数百个离屏 DOM。
    function load(url, priority) {
      const key = url.pathname;
      if (key === latestPath) return Promise.resolve(latestView);
      if (cache.has(key)) {
        const task = cache.get(key);
        cache.delete(key);
        cache.set(key, task);
        return task;
      }
      const task = fetch(key, { priority }).then(response => {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      });
      cache.set(key, task);
      if (cache.size > 10) cache.delete(cache.keys().next().value);
      task.catch(() => { if (cache.get(key) === task) cache.delete(key); });
      return task;
    }

    function warm(href) {
      if (!href || document.hidden || navigator.connection?.saveData ||
        /(^|-)2g$/.test(navigator.connection?.effectiveType)) return;
      const url = new URL(href, location.href);
      if (versionOf(url) && url.pathname !== path && url.pathname !== firstPath) load(url, 'low');
    }
    function warmNeighbors() {
      clearTimeout(warmTimer);
      warmTimer = setTimeout(() => {
        warm($('.pn [rel=next]')?.href);
        warm($('.pn [rel=prev]')?.href || $('.release-id').href);
      }, 180);
    }
    function targetLink(event) {
      const anchor = event.target.closest('a[href]');
      return anchor && !anchor.target && !anchor.hasAttribute('download') &&
        versionOf(new URL(anchor.href)) ? anchor : null;
    }
    document.addEventListener('pointerover', e => {
      clearTimeout(hoverTimer);
      const a = targetLink(e);
      if (a && e.pointerType === 'mouse') hoverTimer = setTimeout(() => warm(a.href), 80);
    });
    document.addEventListener('pointerdown', e => warm(targetLink(e)?.href), { passive: true });
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const a = targetLink(e);
      if (!a) return;
      e.preventDefault();
      navigate(a.href);
    });

    function swap(view) {
      // 首页原有的筛选、月份、展开状态和事件监听保留，后退时直接取回。
      const incoming = $('#version-picker', view.nodes['.summary']);
      const version = $('.version.current', view.nodes['.workspace']).dataset.version;
      const previousPicker = picker.cloneNode(!fullPicker);
      if (!fullPicker) picker.replaceChildren(...incoming.options);
      picker.replaceWith(previousPicker);
      incoming.replaceWith(picker);
      picker.value = version;
      parts.forEach(selector => $(selector).replaceWith(view.nodes[selector]));
      all(head, document.head).forEach(node => node.remove());
      document.head.append(...view.metadata);
      document.body.classList.toggle('page-home', view.home);
      document.body.classList.toggle('page-version', !view.home);
      all('#main > :not(.reader)').forEach(el => { el.hidden = !view.home; });
      all('.top nav a:first-child, #menu nav a:first-child').forEach(a => {
        if (view.home) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      fillPicker();
      centerLink();
    }

    async function visit(href, back = false) {
      const url = new URL(href, location.href);
      const id = ++sequence;
      const version = versionOf(url);
      clearTimeout(warmTimer);
      clearTimeout(hoverTimer);
      progress.textContent = '';
      const pending = setTimeout(() => {
        if (id !== sequence) return;
        progress.textContent = '正在打开 v' + version + '…';
        reader.setAttribute('aria-busy', 'true');
      }, 120);
      try {
        let view = first;
        if (url.pathname !== firstPath && url.pathname !== path) {
          const html = await load(url, 'high');
          if (id !== sequence) return;
          const doc = new DOMParser().parseFromString(html, 'text/html');
          if ($('.version.current', doc)?.dataset.version !== version) throw new Error('Wrong version');
          const slot = $('template[data-content]', doc);
          if (slot && url.pathname === latestPath) {
            const content = all('.version.current > div', first.nodes['.workspace']);
            slot.replaceWith(...content.map(node => node.cloneNode(true)));
            details($('.version.current', doc), 'all');
          }
          view = snapshot(doc);
        }
        if (finder.open) {
          finder.close();
          results.replaceChildren();
          preview.replaceChildren();
        }
        if (!back && url.href !== location.href) {
          history.replaceState({ ...history.state, y: scrollY }, '', location.href);
          history.pushState({ y: 0 }, '', url);
        }
        if (url.pathname !== path) swap(view);
        path = url.pathname;
        lastQuery = url.search;
        const query = url.searchParams.get('q');
        if (version && query) revealQuery(query, Number(url.hash.match(/^#match-(\d+)$/)?.[1] ?? -1));
        else {
          if (!$('#in-page').hidden) clearMarks();
          if (!back && version && view === first) details(current(), 'all');
          window.scrollTo({ top: back ? history.state?.y || 0 : 0, behavior: 'instant' });
        }
        warmNeighbors();
      } catch {
        if (id !== sequence) return;
        if (back || url.href === location.href) location.reload();
        else location.assign(url);
      } finally {
        clearTimeout(pending);
        if (id === sequence) {
          reader.removeAttribute('aria-busy');
          progress.textContent = '';
        }
      }
    }
    window.addEventListener('popstate', () => {
      if (location.pathname !== path || location.search !== lastQuery || location.hash.startsWith('#match-')) {
        visit(location.href, true);
      }
    });
    navigate = visit;
    warmNeighbors();
  }

  if (releases.length) {
    $('.reader').addEventListener('click', e => {
      const target = e.target.closest('button');
      if (!target) return;
      const section = current();
      if (target.matches('#jump')) {
        details(section, 'all');
        $('.detail-bar', section).scrollIntoView({ behavior: 'instant' });
      }
      if (target.matches('.toggle')) details(section, null, target.getAttribute('aria-expanded') !== 'true');
      if (target.dataset.cat) details(section, target.dataset.cat);
      if (target.dataset.step) step(Number(target.dataset.step));
      if (target.dataset.go) location.hash = releases[Number(target.dataset.go)].dataset.version;
    });
    picker.onchange = () => {
      if (published) navigate(versionUrl(picker.value));
      else location.hash = picker.value;
    };
    if (published && /^https?:$/.test(location.protocol)) enableReader();
    mobile.addEventListener('change', fillPicker);
    fillPicker();
    mobile.addEventListener('change', centerLink);
    centerLink();
    if (published && !document.body.classList.contains('page-version') && /^#v?\d+(?:\.\d+)+$/.test(location.hash)) {
      location.replace('versions/' + location.hash.replace(/^#v?/, '') + '.html' + location.search);
    }
    if (!published) {
      const toc = $('#toc');
      const nav = all('.toc a');
      function readHash() {
        $('#in-page').hidden = true;
        if (location.hash.startsWith('#search=')) {
          queueMicrotask(() => startSearch(new URLSearchParams(location.hash.slice(1)).get('search')));
          return;
        }
        const pos = releases.findIndex(v => v.dataset.version === location.hash.slice(1));
        document.body.classList.toggle('selected', pos >= 0);
        const i = Math.max(pos, 0);
        const section = releases[i];
        current().classList.remove('current');
        section.classList.add('current');
        $('.active', toc)?.classList.remove('active');
        nav[i].classList.add('active');
        const version = section.dataset.version;
        picker.value = version;
        const older = releases[i + 1]?.dataset.version;
        const hero = $('.release-id');
        hero.textContent = 'v' + version;
        hero.href = '#' + version;
        $('.eyebrow strong').textContent = i ? '历史版本' : '最新版本';
        $('.eyebrow .vdate')?.remove();
        const date = $('.vdate', section);
        if (date) $('.eyebrow').append(date.cloneNode(true));
        $('#jump').textContent = '查看 ' + all('.entries li', section).length + ' 条更新 ↓';
        $('#compare-link').hash = older ? older + '..' + version : '';
        $('#compare-link').lastChild.textContent = older ? '对比上一版' : '版本对比';
        all('[data-step]').forEach(b => b.disabled = !releases[i + Number(b.dataset.step)]);
        document.title = (pos >= 0 ? 'v' + version + ' · ' : '') + 'Claude Code 更新日志（中文版）';
        if (pos >= 0) details(section, 'all');
        centerLink();
        scrollStart();
      }
      window.addEventListener('hashchange', readHash);
      readHash();
    }
  }

  function step(delta) {
    if (!current() || !$('.reader').getClientRects().length) return;
    if (published) {
      const url = $(delta < 0 ? '.pn [rel=prev]' : '.pn [rel=next]')?.href;
      if (url) navigate(url);
    } else {
      const next = releases[Number(current().dataset.idx) + delta];
      if (next) location.hash = next.dataset.version;
    }
  }

  // 版本页手势不截获首页时间线、弹窗、横向滚动控件或文本选择。
  let gesture;
  document.addEventListener('touchstart', e => {
    gesture = null;
    if (e.touches.length !== 1 || !e.target.closest('.reader') ||
      e.target.closest('a,button,select,input,.tabs,summary')) return;
    gesture = { x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!gesture) return;
    const { x, y, time } = gesture;
    gesture = null;
    const dx = e.changedTouches[0].clientX - x;
    if (Date.now() - time < 800 && Math.abs(dx) > 64 &&
        Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - y) * 1.6 && !getSelection()?.toString()) step(dx < 0 ? 1 : -1);
  }, { passive: true });
  const topButton = $('#topBtn');
  let lastY = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if ((y < 500) !== topButton.hidden) topButton.hidden = y < 500;
    if (mobile.matches) {
      if (y < 90 || y < lastY - 4) topBar.classList.remove('hide');
      else if (y > lastY + 4) topBar.classList.add('hide');
    }
    lastY = y;
  }, { passive: true });
  topButton.onclick = () => window.scrollTo({ top: 0 });

  // 首次打开搜索才读全历史。单文件使用已有 DOM，不发索引请求。
  function localIndex() {
    return releases.map(el => ({
      version: el.dataset.version, date: $('time', el)?.dateTime,
      entries: [
        ...all('.group li', el).map(li => [li.closest('.group').dataset.group, li.textContent]),
        ...all('.brief', el).map(b => [b.dataset.type, $('p', b).textContent]),
      ],
    }));
  }
  async function readJson(file) {
    const res = await fetch(basePath + file + '.json');
    if (!res.ok) throw new Error(file);
    return res.json();
  }
  async function loadIndex() {
    if (!published) return localIndex();
    const [index, meta] = await Promise.all([readJson('search-index'), readJson('search-meta')]);
    return meta.map(([version, date, groups, highlights]) => {
      let n = 0;
      const entries = groups.flatMap(([type, count]) => {
        const start = n;
        n += count;
        return index[version].slice(start, n).map(t => [type, t]);
      });
      return { version, date, entries: entries.concat(highlights) };
    });
  }

  function element(tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  }
  function highlight(el, text, q) {
    let from = 0;
    const value = text.toLowerCase();
    if (q) {
      let at;
      while ((at = value.indexOf(q, from)) !== -1) {
        el.append(text.slice(from, at), element('mark', text.slice(at, at + q.length)));
        from = at + q.length;
      }
    }
    el.append(text.slice(from));
  }
  let index, loading, kind = 'all', matches = [], selected = 0, timer;
  const results = $('#results');
  const preview = $('#preview');
  const status = $('#status');
  const kinds = all('[data-kind]');
  const query = () => input.value.trim().toLowerCase();
  const versionUrl = v => published ? basePath + 'versions/' + encodeURIComponent(v) + '.html' : '#' + v;

  function renderPreview(i, scroll = false) {
    const hit = matches[i];
    if (!hit) return;
    results.children[selected]?.removeAttribute('aria-current');
    selected = i;
    const row = results.children[i];
    row.setAttribute('aria-current', 'true');
    if (scroll) row.scrollIntoView({ block: 'nearest' });
    const meta = element('div', (labels[hit.type] || '亮点') + '　v' + hit.version + '　' + (hit.date || ''));
    const title = element('h3');
    const copyText = plain(hit.text);
    highlight(title, shortTitle(copyText), query());
    const content = element('p');
    const link = element('a', '打开完整版本 ↗');
    link.href = published ? versionUrl(hit.version) + '?q=' + encodeURIComponent(input.value.trim()) + '#match-' + hit.entry : versionUrl(hit.version);
    link.onclick = e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); go(hit); } };
    preview.replaceChildren(meta, title);
    if (title.textContent !== copyText) {
      highlight(content, copyText.slice(title.textContent.length).replace(/^[。；，]/, ''), query());
      preview.append(content);
    }
    const code = hit.text.match(/\x60([^\x60]+)\x60/);
    if (code) {
      const copy = element('button', code[1] + '　⧉');
      copy.className = 'copy-code';
      copy.title = '复制代码';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(code[1]);
          copy.textContent = '已复制';
          setTimeout(() => { copy.textContent = code[1] + '　⧉'; }, 1300);
        } catch { window.prompt('复制代码', code[1]); }
      };
      preview.append(copy);
    }
    preview.append(link);
  }
  function plain(text) {
    return text.replace(/\x60([^\x60]+)\x60/g, '$1');
  }
  function shortTitle(text) {
    const part = text.split(/[。；，]/)[0];
    return part.length > 8 && part.length < 42 ? part : text;
  }
  function go(hit) {
    if (!hit) return;
    if (published) {
      const url = new URL(versionUrl(hit.version), location.href);
      url.searchParams.set('q', input.value.trim());
      url.hash = 'match-' + hit.entry;
      navigate(url.href);
    } else {
      finder.close();
      if (location.hash !== '#' + hit.version) location.hash = hit.version;
      setTimeout(() => revealQuery(input.value.trim(), hit.entry), 0);
    }
  }
  function addBatch() {
    const offset = results.querySelectorAll('[data-index]').length;
    $('#more-results')?.remove();
    matches.slice(offset, offset + 60).forEach((hit, j) => {
      const i = offset + j;
      const item = element('button');
      item.dataset.index = i;
      item.append(element('strong', 'v' + hit.version), element('small', hit.date?.slice(5).replace('-', '.') || ''));
      const line = element('span');
      const text = plain(hit.text);
      const pos = text.toLowerCase().indexOf(query());
      highlight(line, pos > 20 ? '…' + text.slice(pos - 12) : text, query());
      item.append(line);
      item.onclick = () => mobile.matches ? go(hit) : renderPreview(i);
      item.onfocus = () => renderPreview(i);
      results.append(item);
    });
    if (offset + 60 < matches.length) {
      const more = element('button', '加载更多');
      more.id = 'more-results';
      more.onclick = addBatch;
      results.append(more);
    }
  }
  function search() {
    timer = null;
    const q = query();
    if (!index || !finder.open) return;
    const rows = $('#sort').selectedIndex ? [...index].reverse() : index;
    matches = [];
    for (const { version, date, entries } of rows) {
      const whole = version.includes(q.replace(/^v(?=\d)/, ''));
      for (const [entry, [type, text]] of entries.entries()) {
        if (kind !== 'all' && kind !== type) continue;
        if (whole || plain(text).toLowerCase().includes(q)) matches.push({ version, date, text, type, entry });
      }
    }
    const versions = new Set(matches.map(m => m.version)).size;
    status.textContent = versions + ' 个版本 · ' + matches.length + ' 条结果';
    results.replaceChildren();
    results.scrollTop = 0;
    preview.replaceChildren();
    if (!matches.length) {
      results.append(element('p', '没有匹配的更新，请换个关键词或分类。'));
      return;
    }
    addBatch();
    renderPreview(0);
  }
  async function startSearch(value) {
    if (value !== undefined) input.value = value;
    if (!finder.open) open(finder);
    input.focus();
    if (index) return search();
    status.textContent = '正在加载版本索引…';
    try {
      index = await (loading ||= loadIndex());
      const count = index.reduce((n, row) => n + row.entries.length, 0);
      $('#scope').textContent = index.length + ' 个版本　/　' + count.toLocaleString('zh-CN') + ' 条明细与亮点';
      search();
    } catch {
      loading = null;
      status.textContent = '索引加载失败，请重试';
      const retry = element('button', '重新加载索引');
      retry.onclick = () => startSearch();
      results.replaceChildren(retry);
    }
  }
  all('[data-search]').forEach(b => b.onclick = () => startSearch());
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(search, 100); };
  $('#qc').onclick = () => { input.value = ''; search(); input.focus(); };
  $('#sort').onchange = search;
  kinds.forEach(b => b.onclick = () => { kind = b.dataset.kind; pressed(kinds, b); search(); });
  finder.addEventListener('keydown', e => {
    if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key) || e.isComposing ||
        !(e.target === input || e.target.hasAttribute('data-index'))) return;
    e.preventDefault();
    if (timer) { clearTimeout(timer); search(); }
    if (e.key === 'Enter') return go(matches[selected]);
    const i = selected + (e.key === 'ArrowDown' ? 1 : -1);
    if (i === results.querySelectorAll('[data-index]').length && matches[i]) addBatch();
    renderPreview(i, true);
  });
  document.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!$('dialog[open]') || finder.open) startSearch();
      return;
    }
    if ($('dialog[open]') || e.target.closest('input,select,textarea') || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  function clearMarks() {
    for (const mark of all('.version mark')) {
      const parent = mark.parentNode;
      mark.replaceWith(mark.textContent);
      parent.normalize();
    }
    $('#in-page').hidden = true;
  }
  function revealQuery(value, entry = -1) {
    const s = current();
    if (!s) return;
    const banner = $('#in-page');
    clearMarks();
    const q = value.toLowerCase();
    const nodes = [...all('.entries li', s), ...all('.brief p', s)];
    const targets = [];
    details(s, 'all');
    for (const node of nodes) {
      if (!q || !node.textContent.toLowerCase().includes(q)) continue;
      targets.push(node);
      const visible = node.closest('.uncut')?.querySelector('summary span') || node;
      for (const child of Array.from(visible.childNodes)) {
        if (!child.textContent.toLowerCase().includes(q)) continue;
        const frag = document.createDocumentFragment();
        highlight(frag, child.textContent, q);
        if (child.nodeType === 3) child.replaceWith(frag);
        else child.replaceChildren(frag);
      }
    }
    const target = nodes[entry] || targets[0];
    if (!target) return;
    const position = element('span');
    let at = targets.indexOf(target);
    function focusMatch(node) {
      const item = node.closest('details');
      if (item) item.open = true;
      (item || node).scrollIntoView({ block: 'center', behavior: 'instant' });
      position.textContent = value + '　' + (at + 1) + ' / ' + targets.length;
    }
    if (at >= 0) {
      const stepMatch = (text, direction) => {
        const b = element('button', text);
        b.onclick = () => {
          at = (at + direction + targets.length) % targets.length;
          focusMatch(targets[at]);
        };
        return b;
      };
      const clear = element('button', '清除');
      clear.onclick = () => {
        clearMarks();
        if (published) history.replaceState(history.state, '', location.pathname);
      };
      banner.replaceChildren(position, stepMatch('上一处', -1), stepMatch('下一处', 1), clear);
      banner.hidden = false;
    }
    focusMatch(target);
  }
  const q = new URL(location.href).searchParams.get('q');
  if (q && document.body.classList.contains('page-version')) revealQuery(q, Number(location.hash.match(/^#match-(\d+)$/)?.[1] ?? -1));
  else if (q) startSearch(q);
  const pv = $('#pv');
  if (pv) fetch(pv.dataset.ep).then(response => response.json()).then(d => {
    if (d.pv > 0) pv.textContent = ' · ' + d.pv + ' 次访问';
  }).catch(() => pv.remove());
})();
