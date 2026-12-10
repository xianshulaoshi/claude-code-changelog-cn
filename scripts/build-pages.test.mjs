import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderHtml } from '../lib/render-html.mjs';
import { buildSite, INDEXNOW_KEY, SITE_URL } from './build-pages.mjs';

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

    // 4. robots.txt / sitemap.xml / feed.xml / IndexNow / SCF 探活兼容性
    const robots = fs.readFileSync(path.join(outDir, 'robots.txt'), 'utf8');
    assert.match(robots, /Sitemap: https:\/\/xianshulaoshi\.github\.io\/claude-code-changelog-cn\/sitemap\.xml/);
    assert.match(robots, /Disallow: .*\/versions\/\*\.md/);
    assert.match(robots, /Disallow: \/\*\?q=/);

    const sitemap = fs.readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8');
    const urlCount = (sitemap.match(/<url>/g) || []).length;
    const lastmodCount = (sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length;
    assert.equal(urlCount, lastmodCount, 'sitemap 中每个 URL 都应有合法 lastmod');
    assert.match(sitemap, /archive\.html<\/loc>/);
    assert.match(sitemap, /topics\/mcp\.html<\/loc>/);
    assert.match(sitemap, /monthly\/\d{4}-\d{2}\.html<\/loc>/);
    assert.doesNotMatch(sitemap, /\.md<\/loc>/, 'sitemap 不应收录 .md 源文件');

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
});
