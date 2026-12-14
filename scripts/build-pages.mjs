import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CATS } from '../lib/categorize.mjs';
import { cmpVersion } from '../lib/parse.mjs';
import {
  CHIP,
  esc,
  escAttr,
  fmtText,
  renderTimeline,
  ghSrcUrl,
  renderCollectionPage,
  renderViewer,
} from '../lib/render-html.mjs';
import { TYPE_META } from '../lib/render.mjs';

import { stripMd, buildVersionTitle, buildVersionDescription, contentDates } from './seo.mjs';
import { createTopics, renderTopicPages, renderMonthlySummary } from './topics.mjs';
import { renderComparison } from './compare.mjs';

export const SITE_URL = new URL('https://xianshulaoshi.github.io/claude-code-changelog-cn/');
export const SITE_NAME = 'Claude Code 更新日志中文版';
export const INDEXNOW_KEY = 'c1a0de7c0de4c4a9e109c9b8f3a2e6d1';

const HOME_TITLE = 'Claude Code 更新日志中文版（Changelog）｜最新版本与历史更新';
const COVER = new URL('share.png', SITE_URL).href;
const categoryHeadings = new Map(Object.entries(CATS).map(([key, { icon, label }]) =>
  [`**${icon} ${label}**`, key]));
const highlightTypes = new Map(Object.entries(TYPE_META).map(([type, { icon, label }]) =>
  [`${icon} **${label}**`, type]));

function serializeJsonLd(graph) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c');
}

function buildMetadata({
  title,
  description,
  relativeUrl = '',
  ogType = 'website',
  prevUrl = null,
  nextUrl = null,
  jsonLd = null,
}) {
  const canonical = new URL(relativeUrl, SITE_URL).href;
  const feedUrl = new URL('feed.xml', SITE_URL).href;
  const lines = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${escAttr(description)}">`,
    `<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">`,
    `<link rel="canonical" href="${escAttr(canonical)}">`,
    `<link rel="alternate" type="application/rss+xml" title="${escAttr(SITE_NAME)} RSS" href="${escAttr(feedUrl)}">`,
  ];
  if (prevUrl) lines.push(`<link rel="prev" href="${escAttr(new URL(prevUrl, SITE_URL).href)}">`);
  if (nextUrl) lines.push(`<link rel="next" href="${escAttr(new URL(nextUrl, SITE_URL).href)}">`);
  lines.push(
    `<meta property="og:site_name" content="${escAttr(SITE_NAME)}">`,
    `<meta property="og:locale" content="zh_CN">`,
    `<meta property="og:type" content="${escAttr(ogType)}">`,
    `<meta property="og:title" content="${escAttr(title)}">`,
    `<meta property="og:description" content="${escAttr(description)}">`,
    `<meta property="og:url" content="${escAttr(canonical)}">`,
    `<meta property="og:image" content="${COVER}">`,
    `<meta property="og:image:alt" content="${SITE_NAME}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${COVER}">`,
    `<meta name="twitter:image:alt" content="${SITE_NAME}">`,
    `<meta name="twitter:title" content="${escAttr(title)}">`,
    `<meta name="twitter:description" content="${escAttr(description)}">`,
  );
  if (jsonLd) {
    lines.push(`<script type="application/ld+json">${serializeJsonLd(jsonLd)}</script>`);
  }
  return lines.join('\n');
}

function breadcrumbJsonLd(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: new URL(item.url, SITE_URL).href,
    })),
  };
}

function readRelease(versionsDir, file, offline) {
  const version = file.slice(0, -3);
  // docs/versions 由 lib/render.mjs 生成，类别已按上游英文原文分好。
  const [, summary, ...blocks] = fs.readFileSync(path.join(versionsDir, file), 'utf8').trimEnd().split(/\r?\n\r?\n/);
  const date = summary?.match(/🗓 (\d{4}-\d{2}-\d{2}) 发布/)?.[1] || null;
  const highlights = [];
  const groups = [];
  for (const [index, heading] of blocks.entries()) {
    const key = categoryHeadings.get(heading.split('（')[0]);
    if (!key && heading !== '**✨ 本版亮点**') continue;
    const entries = (blocks[index + 1] || '').split(/\r?\n/).filter((line) => line.startsWith('- '))
      .map((line) => line.slice(2));
    if (key) {
      groups.push({ key, label: CATS[key].label, entries, count: entries.length });
    } else {
      for (const entry of entries) {
        const delimiter = entry.indexOf('：');
        const type = highlightTypes.get(entry.slice(0, delimiter));
        highlights.push(type ? { type, text: entry.slice(delimiter + 1) } : { type: 'other', text: entry });
      }
    }
  }
  const entries = groups.flatMap((group) => group.entries);
  const translated = entries.length > 0 && !blocks.some((block) => block.startsWith('**📋 更新明细**') && block.includes('未翻译'));
  const unique = offline ? highlights : highlights.filter(h => !entries.some(e => stripMd(e) === stripMd(h.text)));
  return { version, date, entries, groups, highlights: unique, translated, total: entries.length };
}

function groupByMonth(data) {
  const map = new Map();
  for (const r of data) {
    const key = r.date ? r.date.slice(0, 7) : 'undated';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${y} 年 ${Number(m)} 月`;
}

function toRssDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toUTCString();
}

function escapeXml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildRssFeed(data, latestDate) {
  const items = data.slice(0, 30).map((r) => {
    const link = new URL(`versions/${r.version}.html`, SITE_URL).href;
    const title = buildVersionTitle(r);
    const bullets = (r.highlights.length
      ? r.highlights.map((h) => `<li><strong>${esc((CHIP[h.type] || CHIP.other).label)}</strong>：${fmtText(h.text)}</li>`)
      : r.entries.slice(0, 6).map((e) => `<li>${fmtText(e)}</li>`)
    ).join('');
    const htmlDesc = `<p>Claude Code v${esc(r.version)}（${r.date ? `${esc(r.date)} 发布，` : ''}共 ${r.total} 条更新）</p><ul>${bullets}</ul><p><a href="${escAttr(link)}">查看完整中文更新明细 →</a></p>`;
    return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      ${toRssDate(r.date) ? `<pubDate>${toRssDate(r.date)}</pubDate>` : ''}
      <description><![CDATA[${htmlDesc}]]></description>
    </item>`;
  }).join('\n');

  const feedUrl = new URL('feed.xml', SITE_URL).href;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${escapeXml(SITE_URL.href)}</link>
    <description>${escapeXml('自动同步 Anthropic 官方 Claude Code 更新日志，提供中文翻译与 AI 亮点提炼。')}</description>
    <language>zh-CN</language>
    ${toRssDate(latestDate) ? `<lastBuildDate>${toRssDate(latestDate)}</lastBuildDate>` : ''}
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}

export function readReleases(docsDir, { offline = false } = {}) {
  const versionsDir = path.join(docsDir, 'versions');
  return fs.readdirSync(versionsDir)
    .filter((file) => /^\d+(?:\.\d+)+(?:[-+][0-9A-Za-z.+-]+)?\.md$/.test(file))
    .map((file) => readRelease(versionsDir, file, offline))
    .sort((a, b) => cmpVersion(b.version, a.version));
}

export function buildSite({ docsDir = 'docs', output = 'out/site' } = {}) {
  const data = readReleases(docsDir);
  const latest = data[0];
  if (!latest) throw new Error('docs/versions 中没有版本记录');

  const savedHome = fs.readFileSync(path.join(docsDir, 'index.html'), 'utf8');
  const savedMetadata = savedHome.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/);
  const { generatedAt } = JSON.parse(savedMetadata?.[1] || '{}');
  const modified = contentDates(docsDir);
  const siteDate = modified(data);
  const topics = createTopics(data);
  const TOPICS = topics.map(({ topic }) => topic);
  const compareLink = { href: 'compare.html', label: '版本对比' };

  const monthsMap = groupByMonth(data);
  const datedMonths = Array.from(monthsMap.keys()).filter((k) => k !== 'undated').sort().reverse();
  const latestMonth = datedMonths[0] || null;

  function timeline(ym, base, list) {
    const topicLinks = topics.flatMap(({ topic, byVersion }) => {
      const hits = list.filter(r => r.date?.startsWith(ym)).map(r => byVersion.get(r.version)).filter(Boolean);
      if (!hits.length) return [];
      const count = hits.reduce((sum, hit) => sum + hit.count, 0);
      return [{ href: hits[0].href.replace('../', base), label: topic.shortLabel + ' · ' + count + ' 条' }];
    });
    return renderTimeline({ list, months: datedMonths, active: ym, latest: latest.version, base, topicLinks });
  }

  const homeQuickLinks = [
    compareLink,
    { href: 'archive.html', label: `📚 全部 ${data.length} 版归档` },
    ...(latestMonth ? [{ href: `monthly/${latestMonth}.html`, label: `🗓 ${formatMonthLabel(latestMonth)}汇总` }] : []),
    ...TOPICS.map((t) => ({ href: `topics/${t.slug}.html`, label: t.shortLabel })),
    { href: 'feed.xml', label: '📡 RSS 订阅' },
  ];

  // 使用新的输出目录，避免发布旧的生成文件或修改 docs 源文件。
  fs.mkdirSync(output, { recursive: true });
  // 保留验证文件、分享封面和供云函数检查线上版本的 Markdown。
  fs.cpSync(docsDir, output, { recursive: true });
  fs.cpSync(new URL('../lib/web/', import.meta.url), path.join(output, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(output, 'versions'), { recursive: true });
  fs.mkdirSync(path.join(output, 'monthly'), { recursive: true });
  fs.mkdirSync(path.join(output, 'topics'), { recursive: true });

  const viewer = { data, generatedAt, published: true };

  // 1. 轻量化首页（仅渲染最新版本卡片 + 近期 12 版亮点速览，不再内嵌 450+ 隐藏版本）
  const homeDesc = `Claude Code 更新日志中文版（Changelog）最新收录 v${latest.version}${latest.date ? '（' + latest.date + '）' : ''}，覆盖 ${data.length} 个版本。按版本对比升级变化，查阅中文明细、功能时间线、月度汇总和官方英文原文。`;
  const home = {
    ...viewer,
    quickLinks: homeQuickLinks,
    timeline: timeline(latestMonth, './', data.slice(0, Math.max(13, monthsMap.get(latestMonth)?.length || 0))),
    metadata: buildMetadata({
      title: HOME_TITLE,
      description: homeDesc,
      relativeUrl: '',
      ogType: 'website',
      jsonLd: [
        {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: SITE_URL.href,
          inLanguage: 'zh-CN',
          description: homeDesc,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_URL.href}?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'CollectionPage',
          name: HOME_TITLE,
          url: SITE_URL.href,
          dateModified: siteDate,
          inLanguage: 'zh-CN',
          description: homeDesc,
        },
      ],
    }),
  };

  // 2. 独立版本页（versions/<ver>.html）：独立 H1、默认展开明细、结构化数据、语义 prev/next
  for (const [activeIndex, release] of data.entries()) {
    const title = buildVersionTitle(release);
    const description = buildVersionDescription(release);
    const file = `versions/${release.version}.html`;
    const prev = data[activeIndex - 1];
    const next = data[activeIndex + 1];
    const relatedLinks = [
      ...(release.date ? [{ href: `../monthly/${release.date.slice(0, 7)}.html`, label: formatMonthLabel(release.date.slice(0, 7)) + '汇总' }] : []),
      ...topics.flatMap(t => t.byVersion.get(release.version) || [])
        .sort((a, b) => Number(b.featured) - Number(a.featured) || b.count - a.count).slice(0, 3),
      ...(next ? [{ href: `../compare.html#${next.version}..${release.version}`, label: '与上一版对比' }] : []),
    ];

    const versionPage = {
      ...viewer,
      activeIndex,
      relatedLinks,
      metadata: buildMetadata({
        title,
        description,
        relativeUrl: file,
        ogType: 'article',
        prevUrl: prev ? `versions/${prev.version}.html` : null,
        nextUrl: next ? `versions/${next.version}.html` : null,
        jsonLd: [
          {
            '@type': 'TechArticle',
            headline: title,
            description,
            url: new URL(file, SITE_URL).href,
            mainEntityOfPage: new URL(file, SITE_URL).href,
            dateModified: modified([release]),
            inLanguage: 'zh-CN',
            isBasedOn: { '@type': 'CreativeWork', url: ghSrcUrl(release.version), inLanguage: 'en',
              author: { '@type': 'Organization', name: 'Anthropic' } },
            publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL.href },
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL.href },
            about: {
              '@type': 'SoftwareApplication',
              name: 'Claude Code',
              applicationCategory: 'DeveloperApplication',
              operatingSystem: 'macOS, Linux, Windows',
              softwareVersion: release.version,
            },
          },
          breadcrumbJsonLd([
            { name: '首页', url: '' },
            { name: '全部版本归档', url: 'archive.html' },
            { name: `v${release.version}`, url: file },
          ]),
        ],
      }),
    };
    fs.writeFileSync(path.join(output, file), renderViewer(versionPage));
    // 首页已有最新版正文。只附带切换到独立页需要的标题、链接和页面元数据。
    if (!activeIndex) home.latestView = renderViewer({ ...versionPage, fragment: true });
  }
  fs.writeFileSync(path.join(output, 'index.html'), renderViewer(home));

  // 3. 完整版本归档页（archive.html）：替代原 meta refresh 重定向，作为全站 450+ 版本 2-click 索引枢纽
  const archiveQuickLinks = [
    compareLink,
    ...datedMonths.slice(0, 8).map((ym) => ({ href: `monthly/${ym}.html`, label: formatMonthLabel(ym) })),
    ...TOPICS.map((t) => ({ href: `topics/${t.slug}.html`, label: t.shortLabel })),
  ];
  const archiveGroups = [...datedMonths, ...(monthsMap.has('undated') ? ['undated'] : [])];
  const archiveBody = archiveGroups.map((key) => {
    const list = monthsMap.get(key);
    const label = key === 'undated' ? '更早版本' : formatMonthLabel(key);
    const headingLink = key === 'undated'
      ? `<h2>${esc(label)} <span class="muted">（${list.length} 个版本）</span></h2>`
      : `<h2><a href="monthly/${escAttr(key)}.html">${esc(label)}</a> <span class="muted">（${list.length} 个版本）</span></h2><a class="card-more" href="monthly/${escAttr(key)}.html">查看当月亮点汇总 →</a>`;
    const itemsHtml = list.map((r) => {
      const snippet = stripMd(r.highlights[0]?.text || r.entries[0] || '查看更新明细');
      return `<a class="archive-item" href="versions/${escAttr(r.version)}.html">
        <div class="archive-item-top"><span class="archive-item-ver">v${esc(r.version)}</span><span class="archive-item-meta">${r.date ? esc(r.date) + ' · ' : ''}${r.total} 条</span></div>
        <div class="archive-item-desc">${esc(snippet)}</div>
      </a>`;
    }).join('\n');
    return `    <section class="card">
      <div class="card-head">${headingLink}</div>
      <div class="archive-grid">${itemsHtml}</div>
    </section>`;
  }).join('\n');

  const archiveTitle = `Claude Code 全部历史版本归档（共 ${data.length} 版） - 中文更新日志`;
  const archiveDesc = `浏览 Claude Code 从最新 v${latest.version} 至历史全部 ${data.length} 个版本的中文更新日志目录，按月份归档，支持快速直达任意版本明细。`;
  fs.writeFileSync(path.join(output, 'archive.html'), renderCollectionPage({
    metadata: buildMetadata({
      title: archiveTitle,
      description: archiveDesc,
      relativeUrl: 'archive.html',
      jsonLd: [
        {
          '@type': 'CollectionPage',
          name: archiveTitle,
          description: archiveDesc,
          url: new URL('archive.html', SITE_URL).href,
          dateModified: siteDate,
          inLanguage: 'zh-CN',
        },
        breadcrumbJsonLd([
          { name: '首页', url: '' },
          { name: '全部版本归档', url: 'archive.html' },
        ]),
      ],
    }),
    page: 'archive',
    heading: `Claude Code 全部历史版本归档（共 ${data.length} 版）`,
    lead: `按发布月份整理的完整 Claude Code 中文更新日志目录，涵盖 v${latest.version} 至早期全部版本。`,
    breadcrumbs: [{ label: '首页', href: './' }, { label: '全部版本归档', href: 'archive.html' }],
    quickLinks: archiveQuickLinks,
    bodyHtml: archiveBody,
    basePath: './',
    summaryText: `最新版本 v${latest.version} · 共 ${data.length} 个版本 · ${datedMonths.length} 个月度汇总`,
  }));

  // 4. 月度更新汇总页（monthly/YYYY-MM.html）：承接「Claude Code 2026年12月更新」类高频搜索意图
  const monthlyUrls = [];
  for (const [mIdx, ym] of datedMonths.entries()) {
    const list = monthsMap.get(ym);
    const label = formatMonthLabel(ym);
    const totalMonthEntries = list.reduce((acc, r) => acc + r.total, 0);
    const file = `monthly/${ym}.html`;
    const lastmod = modified(list);
    monthlyUrls.push({ url: file, lastmod });

    const prevMonth = datedMonths[mIdx - 1];
    const nextMonth = datedMonths[mIdx + 1];
    const monthQuickLinks = [
      ...(prevMonth ? [{ href: `${prevMonth}.html`, label: `← ${formatMonthLabel(prevMonth)}` }] : []),
      ...(nextMonth ? [{ href: `${nextMonth}.html`, label: `${formatMonthLabel(nextMonth)} →` }] : []),
      { href: '../archive.html', label: '全部月份归档' },
    ];

    const bodyHtml = renderMonthlySummary(list, topics);
    const title = `Claude Code ${label}更新汇总｜${list.length} 个版本的亮点与修复`;
    const desc = `汇总 Claude Code ${label}发布的 ${list.length} 个版本（v${list[list.length - 1].version} ~ v${list[0].version}，共 ${totalMonthEntries} 条变更）的核心新功能、改进与关键修复。`;
    fs.writeFileSync(path.join(output, file), renderCollectionPage({
      metadata: buildMetadata({
        title,
        description: desc,
        relativeUrl: file,
        prevUrl: prevMonth ? `monthly/${prevMonth}.html` : null,
        nextUrl: nextMonth ? `monthly/${nextMonth}.html` : null,
        jsonLd: [
          {
            '@type': 'CollectionPage',
            name: title,
            description: desc,
            url: new URL(file, SITE_URL).href,
            dateModified: lastmod,
            inLanguage: 'zh-CN',
          },
          breadcrumbJsonLd([
            { name: '首页', url: '' },
            { name: '全部版本归档', url: 'archive.html' },
            { name: `${label}更新汇总`, url: file },
          ]),
        ],
      }),
      page: 'monthly',
      timeline: timeline(ym, '../', list),
      heading: `Claude Code ${label}更新汇总`,
      lead: `${label}共发布 ${list.length} 个版本（v${list[list.length - 1].version} → v${list[0].version}），累计 ${totalMonthEntries} 条更新明细。下方按时间倒序展示每版核心亮点。`,
      breadcrumbs: [
        { label: '首页', href: '../' },
        { label: '全部版本归档', href: '../archive.html' },
        { label: `${label}更新汇总`, href: `${ym}.html` },
      ],
      quickLinks: monthQuickLinks,
      bodyHtml,
      basePath: '../',
      summaryText: `${label} · ${list.length} 个版本 · ${totalMonthEntries} 条明细`,
    }));
  }

  const writeCollection = (file, { title, description, lastmod, breadcrumbs, ...page }) => {
    const metadata = buildMetadata({
      title, description, relativeUrl: file,
      jsonLd: [
        { '@type': 'CollectionPage', name: title, description, url: new URL(file, SITE_URL).href,
          dateModified: lastmod, inLanguage: 'zh-CN' },
        breadcrumbJsonLd(breadcrumbs.map(({ label, href }) => ({
          name: label, url: new URL(href, new URL(file, SITE_URL)).href,
        }))),
      ],
    });
    fs.writeFileSync(path.join(output, file), renderCollectionPage({ ...page, breadcrumbs, metadata }));
  };
  const topicUrls = renderTopicPages(topics, modified, writeCollection);
  writeCollection('compare.html', { ...renderComparison(data), lastmod: siteDate });

  // 6. 轻量版本目录索引 + 全历史搜索索引（前端按需加载）
  const versionsIndex = data.map(({ version, date, total }) => [version, date, total]);
  fs.writeFileSync(path.join(output, 'versions-index.json'), JSON.stringify(versionsIndex));

  // 索引保留原始大小写。分组长度与扁平明细对应，避免为每条记录重复保存类别。
  const searchIndex = Object.fromEntries(data.map(({ version, entries }) => [version, entries]));
  const searchMeta = data.map(({ version, date, groups, highlights }) => [
    version, date, groups.map(g => [g.key, g.count]), highlights.map(h => [h.type, h.text]),
  ]);
  fs.writeFileSync(path.join(output, 'search-meta.json'), JSON.stringify(searchMeta));
  fs.writeFileSync(path.join(output, 'search-index.json'), JSON.stringify(searchIndex));

  // Google 只读取主机根目录的 robots.txt，项目站通过 Search Console 提交主图。
  // 保留全量 sitemap，另列入口页，方便在 Search Console 单独观察专题及归档的发现情况。
  const sections = [
    { url: '', lastmod: siteDate },
    { url: 'archive.html', lastmod: siteDate },
    { url: 'compare.html', lastmod: siteDate },
    ...topicUrls,
    ...monthlyUrls,
  ];
  const sitemapEntries = [
    ...sections,
    ...data.filter(({ total }) => total).map(r => ({
      url: `versions/${r.version}.html`,
      lastmod: modified([r]),
    })),
  ];
  const sitemapXml = entries => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ url, lastmod }) =>
    `  <url><loc>${escapeXml(new URL(url, SITE_URL).href)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ''}</url>`
  ).join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(output, 'sitemap.xml'), sitemapXml(sitemapEntries));
  fs.writeFileSync(path.join(output, 'sitemap-sections.xml'), sitemapXml(sections));

  // 9. RSS 2.0 feed（feed.xml）
  fs.writeFileSync(path.join(output, 'feed.xml'), buildRssFeed(data, siteDate));

  // 10. IndexNow 验证密钥文件 + 待推送最新 URL 清单（供 deploy.yml 自动秒推 Bing/Yandex）
  fs.writeFileSync(path.join(output, `${INDEXNOW_KEY}.txt`), `${INDEXNOW_KEY}\n`);
  const indexNowUrls = [
    new URL('', SITE_URL).href,
    new URL('archive.html', SITE_URL).href,
    new URL('compare.html', SITE_URL).href,
    ...data.slice(0, 5).map(({ version }) => new URL(`versions/${version}.html`, SITE_URL).href),
    ...(latestMonth ? [new URL(`monthly/${latestMonth}.html`, SITE_URL).href] : []),
    ...TOPICS.map(({ slug }) => new URL(`topics/${slug}.html`, SITE_URL).href),
  ];
  fs.writeFileSync(path.join(output, 'indexnow-urls.json'), JSON.stringify(indexNowUrls, null, 2));

  return {
    versionsCount: data.length,
    monthlyCount: monthlyUrls.length,
    topicCount: topics.length,
    topicPageCount: topicUrls.length,
    sitemapCount: sitemapEntries.length,
    output,
  };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const output = process.argv[2] || 'out/site';
  const result = buildSite({ output });
  console.log(
    `构建完成：${result.versionsCount} 个版本页 + ${result.monthlyCount} 个月度汇总 + ${result.topicCount} 个专题（${result.topicPageCount} 页），` +
    `sitemap 共收录 ${result.sitemapCount} 个网址（另生成 RSS 和 IndexNow 清单）→ ${result.output}`
  );
}
