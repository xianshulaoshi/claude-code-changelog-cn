import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { range } from './compare.mjs';
import { createTopics } from './topics.mjs';
import { buildVersionTitle, buildVersionDescription } from './seo.mjs';
import { renderHtml } from '../lib/render-html.mjs';
import { buildSite, INDEXNOW_KEY, SITE_URL } from './build-pages.mjs';

function checkPages(dir, sitemap) {
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const titles = new Set(), descriptions = new Set(), anchors = new Set(), links = new Map();
  const topicRows = new Map();
  for (const url of urls) {
    assert.ok(url.startsWith(SITE_URL.href));
    const file = url.slice(SITE_URL.href.length) || 'index.html';
    const html = fs.readFileSync(path.join(dir, file), 'utf8');
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && desc, file);
    assert.doesNotMatch(title, /…/, file);
    assert.doesNotMatch(desc, /…$/, file);
    titles.add(title);
    descriptions.add(desc);
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], url, file);
    assert.equal(html.match(/<h1>/g)?.length, 1, file);
    assert.ok(html.includes(`property="og:image" content="${SITE_URL}share.png"`));
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
    const paths = [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(m => new URL(m[1], url).href);
    links.set(url, paths.filter(u => u.startsWith(SITE_URL.href) && !u.endsWith('/feed.xml')));
    if (file.startsWith('topics/')) {
      for (const m of html.matchAll(/\bid="([^"]+)"/g)) anchors.add(url + '#' + m[1]);
      const slug = file.match(/topics\/(.*?)(?:-\d{4}|-undated)?\.html$/)[1];
      topicRows.set(slug, (topicRows.get(slug) || 0) + (html.match(/<li>/g) || []).length);
      if (file === 'topics/commands.html') assert.match(html, /\/simplify 后来叫什么/);
      if (file === 'topics/hooks-skills.html') assert.match(html, /Hooks 何时正式发布/);
    }
  }
  assert.equal(titles.size, urls.length);
  assert.equal(descriptions.size, urls.length);
  const reachable = new Set([SITE_URL.href]);
  for (const url of reachable) {
    for (const dest of links.get(url)) {
      const [target, fragment] = dest.split('#');
      assert.ok(links.has(target), `${url} → ${target} 未出现在 sitemap 中`);
      if (fragment && target.includes('/topics/')) assert.ok(anchors.has(dest), dest);
      reachable.add(target);
    }
  }
  assert.equal(reachable.size, urls.length);
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'search-index.json'), 'utf8'));
  const topics = createTopics(Object.entries(index).map(([version, entries]) => ({ version, entries })));
  for (const { topic, byVersion } of topics) {
    const expected = [...byVersion.values()].reduce((sum, v) => sum + v.count, 0);
    assert.equal(topicRows.get(topic.slug), expected, topic.slug + ' 的明细不可截断');
  }
}

test('中文匹配、命令更名和未知日期', () => {
  const entries = ['子代理的消息框', '自动模式已更新', '后台任务运行', '上下文压缩优化', '将 `/old` 更名为 `/new`'];
  const topics = createTopics([{ version: '1.0.0', entries }]);
  const matches = name => topics.find(t => t.topic.slug === name).pages[0].items[0].entries;
  assert.deepEqual(matches('auto-mode'), entries.slice(0, 3));
  assert.deepEqual(matches('performance'), [entries[3]]);
  assert.deepEqual(matches('commands'), [entries[4]]);
});

test('元数据不截断配置键，区间统计排除起点并包含目标版', () => {
  const r = { version: '2.1.147', total: 1, groups: [], highlights: [], entries: ['更新'] };
  assert.match(buildVersionTitle(r), /\/simplify 更名为 \/code-review/);
  const long = { ...r, version: '99.1.1', entries: ['新增 very.long.' + 'token'.repeat(45)] };
  assert.doesNotMatch(buildVersionTitle(long), /…|very\.long/);
  assert.doesNotMatch(buildVersionDescription(long), /…|very\.long/);
  const rows = ['2.1.10', '2.1.7', '2.1.2'].map(version => ({ version, total: 7, counts: [['改进', 7]] }));
  const diff = range(rows, '2.1.2', '2.1.10');
  assert.deepEqual(diff.changes, rows.slice(0, 2));
  assert.match(diff.text, /改进 14 条/);
  assert.equal(range(rows, '2.1.10', '2.1.2'), null);
  assert.equal(range(rows, '2.1.10', '2.1.10'), null);
  assert.equal(range(rows, '2.1.1', '2.1.7'), null);
});

test('buildSite 生成轻量化首页、SEO 独立版本页与完整索引产物', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccch-site-test-'));
  try {
    const outDir = path.join(tmpDir, 'site');
    const result = buildSite({ docsDir: 'docs', output: outDir });

    assert.ok(result.versionsCount > 100, '应收录全部历史版本');
    assert.ok(result.monthlyCount >= 1, '应生成月度汇总页');
    assert.ok(result.topicCount >= 4, '应生成热门功能专题页');

    // 1. 首页体积与结构断言（原 5.08 MB -> 应远小于 150 KB）
    const homeHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
    const homeSizeKB = Buffer.byteLength(homeHtml, 'utf8') / 1024;
    for (const asset of ['site.css', 'site.js', 'waves.js', 'ice.webp', 'ember.webp']) {
      assert.ok(fs.statSync(path.join(outDir, 'assets', asset)).size > 0, asset);
    }
    assert.match(homeHtml, /assets\/site\.js\?v=[a-f0-9]{12}/);
    assert.match(homeHtml, /class="timeline"/);
    assert.match(homeHtml, /data-view="topics"/);
    assert.match(homeHtml, /id="finder"/);
    const search = JSON.parse(fs.readFileSync(path.join(outDir, 'search-index.json')));
    const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'search-meta.json')));
    assert.equal(meta.length, result.versionsCount);
    for (const [version, , sizes] of meta) {
      assert.equal(sizes.reduce((sum, [, n]) => sum + n, 0), search[version].length);
    }
    assert.ok(homeSizeKB < 150, `首页体积过大: ${homeSizeKB.toFixed(1)} KB`);
    assert.equal((homeHtml.match(/<article class="version\b/g) || []).length, 1, '首页只应包含 1 个主版本卡片，避免重复全量版本');
    assert.equal((homeHtml.match(/<h1[\s>]/g) || []).length, 1, '首页应且仅有一个 h1');
    assert.match(homeHtml, /<h1>Claude Code 更新日志中文版<\/h1>/);
    assert.match(homeHtml, /<link rel="canonical" href="https:\/\/xianshulaoshi\.github\.io\/claude-code-changelog-cn\/">/);
    assert.match(homeHtml, /<link rel="alternate" type="application\/rss\+xml"/);
    assert.match(homeHtml, /<meta property="og:title"/);
    assert.match(homeHtml, /<meta name="twitter:card"/);

    // 校验首页 JSON-LD 可合法解析
    const homeLdMatch = homeHtml.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
    assert.ok(homeLdMatch, '首页缺少 JSON-LD');
    const homeLd = JSON.parse(homeLdMatch[1]);
    assert.ok(homeLd['@graph'].some((n) => n['@type'] === 'WebSite' && n.potentialAction?.['@type'] === 'SearchAction'));

    // 首页侧边栏静态链接数受控，避免每页 450+ 链接稀释权重
    const tocLinksHome = homeHtml.match(/<ol class="toc" id="toc">([\s\S]*?)<\/ol>/)?.[1].match(/<li>/g)?.length || 0;
    assert.ok(tocLinksHome > 0 && tocLinksHome <= 30, `首页侧边栏静态链接应受控，实际 ${tocLinksHome}`);

    // 2. 独立版本页断言
    const versionsIndex = JSON.parse(fs.readFileSync(path.join(outDir, 'versions-index.json'), 'utf8'));
    assert.equal(versionsIndex.length, result.versionsCount);
    const latestVer = versionsIndex[0][0];
    // 最新版可直接打开，首页中只保存一份完整明细。
    const homeData = JSON.parse(homeHtml.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/)[1]);
    assert.ok(homeData.latestView.includes(`data-version="${latestVer}"`));
    assert.match(homeData.latestView, /<template data-content><\/template>/);
    assert.doesNotMatch(homeData.latestView, /class="entries"/);
    assert.match(homeData.latestView, /aria-label="相关更新"/);
    assert.ok(homeData.latestView.includes(`href="${SITE_URL}versions/${latestVer}.html"`));
    const latestHtml = fs.readFileSync(path.join(outDir, 'versions', `${latestVer}.html`), 'utf8');
    assert.equal((latestHtml.match(/<h1[\s>]/g) || []).length, 1, '版本页应且仅有一个 h1');
    assert.match(latestHtml, new RegExp(`<h1>Claude Code <span class="ver-mono">v${latestVer.replaceAll('.', '\\.')}</span> 更新日志</h1>`));
    assert.match(latestHtml, /<div class="details open">/, '独立版本页应默认展开更新明细');
    assert.match(latestHtml, /<a class="btn pn-btn"[^>]+rel="next"/, '应使用语义化 a[rel=next] 链接');
    assert.match(latestHtml, /<time class="vdate" datetime="\d{4}-\d{2}-\d{2}">/);
    const verLdMatch = latestHtml.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
    assert.ok(verLdMatch, '版本页缺少 JSON-LD');
    const verLd = JSON.parse(verLdMatch[1]);
    assert.ok(verLd['@graph'].some((n) => n['@type'] === 'TechArticle'));
    assert.ok(verLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList'));

    // 3. 归档页、月度页、专题页断言
    const archiveHtml = fs.readFileSync(path.join(outDir, 'archive.html'), 'utf8');
    assert.doesNotMatch(archiveHtml, /http-equiv="refresh"/, 'archive.html 不应再是 meta refresh 重定向');
    assert.match(archiveHtml, new RegExp(`versions/${latestVer.replaceAll('.', '\\.')}\\.html`));

    const mcpHtml = fs.readFileSync(path.join(outDir, 'topics', 'mcp.html'), 'utf8');
    assert.match(mcpHtml, /<h1>Claude Code MCP/);

    // 4. 目录下的 robots 不控制这个项目，直接提交 sitemap。
    assert.ok(!fs.existsSync(path.join(outDir, 'robots.txt')));
    assert.ok(fs.existsSync(path.join(outDir, 'share.png')));
    const sitemap = fs.readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8');
    const urlCount = (sitemap.match(/<url>/g) || []).length;
    const lastmodCount = (sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length;
    assert.equal(urlCount, result.sitemapCount);
    assert.equal((sitemap.match(/<lastmod>/g) || []).length, lastmodCount);
    assert.ok(lastmodCount === 0 || lastmodCount === urlCount);
    assert.match(sitemap, /compare\.html<\/loc>/);
    assert.match(sitemap, /topics\/windows\.html<\/loc>/);
    assert.match(sitemap, /topics\/commands\.html<\/loc>/);
    assert.match(sitemap, /topics\/mcp-2025\.html<\/loc>/);
    assert.match(verLdMatch[1], /"isBasedOn"/);
    const article = verLd['@graph'].find(n => n['@type'] === 'TechArticle');
    assert.equal(article.author, undefined);
    assert.equal(article.datePublished, undefined);
    assert.equal(article.isBasedOn.author.name, 'Anthropic');
    assert.match(latestHtml, /aria-label="相关更新"/);
    assert.match(latestHtml, /href="\.\.\/monthly\//);
    checkPages(outDir, sitemap);

    assert.match(sitemap, /archive\.html<\/loc>/);
    assert.match(sitemap, /topics\/mcp\.html<\/loc>/);
    assert.match(sitemap, /monthly\/\d{4}-\d{2}\.html<\/loc>/);
    assert.doesNotMatch(sitemap, /\.md<\/loc>/, 'sitemap 不应收录 .md 源文件');
    const sections = fs.readFileSync(path.join(outDir, 'sitemap-sections.xml'), 'utf8');
    assert.match(sections, /archive\.html<\/loc>/);
    assert.doesNotMatch(sections, /\/versions\//);
    assert.equal((sections.match(/<url>/g) || []).length, result.monthlyCount + result.topicPageCount + 3);

    const feed = fs.readFileSync(path.join(outDir, 'feed.xml'), 'utf8');
    assert.match(feed, /<rss version="2\.0"/);
    assert.ok((feed.match(/<item>/g) || []).length >= 10);

    assert.equal(fs.readFileSync(path.join(outDir, `${INDEXNOW_KEY}.txt`), 'utf8').trim(), INDEXNOW_KEY);
    const indexNowUrls = JSON.parse(fs.readFileSync(path.join(outDir, 'indexnow-urls.json'), 'utf8'));
    assert.ok(indexNowUrls.includes(SITE_URL.href));
    assert.ok(indexNowUrls.some((u) => u.endsWith(`versions/${latestVer}.html`)));

    // 确认 SCF 线上探活依赖的 versions/<latest>.md 以及 GSC 验证文件完好保留
    assert.equal(
      fs.readFileSync(path.join(outDir, 'versions', `${latestVer}.md`), 'utf8'),
      fs.readFileSync(path.join('docs', 'versions', `${latestVer}.md`), 'utf8'),
      '必须保留 versions/*.md 以兼容 SCF 门禁探活'
    );
    assert.ok(fs.existsSync(path.join(outDir, 'google6bbc83ca478f70af.html')), '必须保留 Google Search Console 验证文件');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('renderHtml 离线单文件模式保持兼容（含全量版本与 hash 导航）', () => {
  const html = renderHtml({
    versions: [
      { version: '2.1.2', date: '2026-12-09', entries: ['Added foo'] },
      { version: '2.1.1', date: '2026-12-08', entries: ['Fixed bar'] },
    ],
    translated: {
      '2.1.2': { highlights: [{ type: 'feature', text: '新增 foo' }], entries: ['新增 foo'] },
      '2.1.1': { highlights: [{ type: 'fix', text: '修复 bar' }], entries: ['修复 bar'] },
    },
  });
  assert.equal((html.match(/<article class="version\b/g) || []).length, 2);
  assert.match(html, /href="#2\.1\.2"/);
  assert.match(html, /href="#2\.1\.1"/);
  assert.match(html, /<button class="btn pn-btn"/);
  assert.match(html, /data:image\/webp;base64,/);
  assert.doesNotMatch(html, /<script.*? src=/);
  assert.match(html, /data-month="2026-12"/);
});
