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
  renderCollectionPage,
  renderViewer,
} from '../lib/render-html.mjs';
import { TYPE_META } from '../lib/render.mjs';

export const SITE_URL = new URL('https://xianshulaoshi.github.io/claude-code-changelog-cn/');
export const SITE_NAME = 'Claude Code 更新日志中文版';
export const INDEXNOW_KEY = 'c1a0de7c0de4c4a9e109c9b8f3a2e6d1';

const HOME_TITLE = 'Claude Code 更新日志中文版 | 最新版本亮点与全历史记录';
const categoryHeadings = new Map(Object.entries(CATS).map(([key, { icon, label }]) =>
  [`**${icon} ${label}**`, key]));
const highlightTypes = new Map(Object.entries(TYPE_META).map(([type, { icon, label }]) =>
  [`${icon} **${label}**`, type]));

const TOPICS = [
  {
    slug: 'mcp',
    shortLabel: 'MCP 专题',
    title: 'Claude Code MCP 更新记录（中文版）',
    heading: 'Claude Code MCP（Model Context Protocol）更新记录',
    lead: '按时间倒序汇总 Claude Code 历次版本中与 MCP 服务器、远程连接、认证与工具调用相关的全部功能更新与修复。',
    pattern: /\bmcp\b|model context protocol/i,
  },
  {
    slug: 'vscode',
    shortLabel: 'VS Code 专题',
    title: 'Claude Code VS Code 插件更新记录（中文版）',
    heading: 'Claude Code VS Code 扩展更新记录',
    lead: '汇总 Claude Code VS Code 扩展的界面交互、会话历史、快捷键、权限提示与性能优化更新日志。',
    pattern: /\bvs\s?code\b|vscode/i,
  },
  {
    slug: 'hooks-skills',
    shortLabel: 'Hooks & Skills',
    title: 'Claude Code Hooks、Skills 与插件更新记录（中文版）',
    heading: 'Claude Code Hooks、Skills 与插件系统更新记录',
    lead: '追踪 Claude Code Hooks 钩子、Skills 技能与 `/plugin` 插件生态的新增能力、配置变更与问题修复。',
    pattern: /\b(hooks?|skills?|plugins?|\/plugin|pretooluse|posttooluse)\b|插件|钩子/i,
  },
  {
    slug: 'sandbox',
    shortLabel: 'Sandbox 安全',
    title: 'Claude Code Sandbox 沙箱与安全权限更新记录（中文版）',
    heading: 'Claude Code Sandbox 沙箱与安全权限更新记录',
    lead: '汇总 Claude Code 沙箱隔离、凭证保护、文件夹信任、权限审批及企业托管（managed settings）相关更新。',
    pattern: /\b(sandbox|sandboxed|permission|security|trust|managed)\b|沙箱|权限|凭据|凭证|信任/i,
  },
  {
    slug: 'auto-mode',
    shortLabel: 'Auto Mode & Agent',
    title: 'Claude Code Auto Mode、Subagent 与 Worktree 更新记录（中文版）',
    heading: 'Claude Code Auto Mode、Agent 与 Worktree 更新记录',
    lead: '追踪 Claude Code Auto Mode 自动模式、Subagent 子代理、后台任务及 Git Worktree 协同开发的演进记录。',
    pattern: /\b(auto[- ]?mode|subagents?|agents?|worktree)\b/i,
  },
  {
    slug: 'performance',
    shortLabel: '性能优化',
    title: 'Claude Code 性能优化、Compaction 与内存修复记录（中文版）',
    heading: 'Claude Code 性能优化、Compaction 与内存修复记录',
    lead: '汇总 Claude Code 上下文压缩（`/compact` / auto-compact）、启动速度、内存占用与卡顿挂起修复记录。',
    pattern: /\b(compact|compaction|memory|startup|latency|freeze|hang)\b|内存|性能|速度|提速|卡顿|卡死|启动/i,
  },
];

function stripMd(text) {
  return String(text || '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text, maxChars) {
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  let cut = chars.slice(0, maxChars).join('');
  // 避免在英文单词/标识符正中间硬截断
  if (/[A-Za-z0-9/_-]$/.test(cut) && /^[A-Za-z0-9/_-]/.test(chars[maxChars] || '')) {
    const trimmed = cut.replace(/[A-Za-z0-9/_-]+$/, '');
    if (Array.from(trimmed).length >= Math.floor(maxChars * 0.6)) cut = trimmed;
  }
  cut = cut.replace(/[，、：；,;:\s-]+$/, '');
  return `${cut}…`;
}

function buildVersionTitle(release) {
  const base = `Claude Code v${release.version} 更新日志`;
  const lead = stripMd(release.highlights[0]?.text || release.entries[0] || '');
  if (!lead) return `${base}（中文版）`;
  // 优先截取第一个完整分句（冒号/句号/分号前如果已有足够信息，直接取该短语，不出现二次冒号或截断）
  const beforeColon = lead.split(/[：:。；]/)[0].trim();
  const phrase = Array.from(beforeColon).length >= 6 ? beforeColon : lead.split(/[。；]/)[0].trim();
  const snippet = truncateText(phrase, 24);
  return `${base}：${snippet}（中文版）`;
}

function buildVersionDescription(release) {
  const prefix = `Claude Code v${release.version} 中文更新日志${release.date ? `（${release.date} 发布，共 ${release.total} 条更新）` : `（共 ${release.total} 条更新）`}：`;
  const points = (release.highlights.length
    ? release.highlights.slice(0, 2).map((h) => stripMd(h.text))
    : release.entries.slice(0, 2).map(stripMd)
  ).filter(Boolean);
  const body = points.join('；') || '查看版本亮点、新功能、改进、修复及 Anthropic 官方英文原文。';
  return truncateText(`${prefix}${body}`, 155);
}

function serializeJsonLd(graph) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c');
}

function buildMetadata({
  title,
  description,
  relativeUrl = '',
  ogType = 'website',
  publishedTime = null,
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
  );
  if (publishedTime && ogType === 'article') {
    lines.push(`<meta property="article:published_time" content="${escAttr(publishedTime)}">`);
  }
  lines.push(
    `<meta name="twitter:card" content="summary">`,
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

function readRelease(versionsDir, file) {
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
      groups.push({ key, entries, count: entries.length });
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
  return { version, date, entries, groups, highlights, translated, total: entries.length };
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

function renderHighlightItemsHtml(highlights) {
  if (!highlights.length) return '';
  return `<div class="highlights"><ul>${highlights.map((h) => {
    const c = CHIP[h.type] || CHIP.other;
    return `<li class="hl-${c.cls}"><span class="chip ${c.cls}"><span class="chip-ico">${c.ico} </span><span class="chip-txt">${c.label}</span></span><span class="hl-text">${fmtText(h.text)}</span></li>`;
  }).join('')}</ul></div>`;
}

function toRssDate(dateStr) {
  if (!dateStr) return new Date().toUTCString();
  const d = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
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
      <pubDate>${escapeXml(toRssDate(r.date))}</pubDate>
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
    <lastBuildDate>${escapeXml(toRssDate(latestDate))}</lastBuildDate>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}

export function buildSite({ docsDir = 'docs', output = 'out/site' } = {}) {
  const versionsDir = path.join(docsDir, 'versions');
  const data = fs.readdirSync(versionsDir)
    .filter((file) => /^\d+(?:\.\d+)+(?:[-+][0-9A-Za-z.+-]+)?\.md$/.test(file))
    .map((file) => readRelease(versionsDir, file))
    .sort((a, b) => cmpVersion(b.version, a.version));

  const latest = data[0];
  if (!latest) throw new Error('docs/versions 中没有版本记录');

  const savedHome = fs.readFileSync(path.join(docsDir, 'index.html'), 'utf8');
  const savedMetadata = savedHome.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/);
  const { generatedAt } = JSON.parse(savedMetadata?.[1] || '{}');
  const fallbackDate = latest.date || (generatedAt ? generatedAt.slice(0, 10) : new Date().toISOString().slice(0, 10));

  const monthsMap = groupByMonth(data);
  const datedMonths = Array.from(monthsMap.keys()).filter((k) => k !== 'undated').sort().reverse();
  const latestMonth = datedMonths[0] || null;

  const homeQuickLinks = [
    { href: 'archive.html', label: `📚 全部 ${data.length} 版归档` },
    ...(latestMonth ? [{ href: `monthly/${latestMonth}.html`, label: `🗓 ${formatMonthLabel(latestMonth)}汇总` }] : []),
    ...TOPICS.map((t) => ({ href: `topics/${t.slug}.html`, label: t.shortLabel })),
    { href: 'feed.xml', label: '📡 RSS 订阅' },
  ];

  // 使用新的输出目录，避免发布旧的生成文件或修改 docs 源文件。
  fs.mkdirSync(output, { recursive: true });
  // 保留 docs 下全部已有文件（含 GSC 验证文件与 versions/*.md，后者供云函数门禁做线上同步探活；
  // robots.txt 会屏蔽 *.md 抓取以避免重复收录）。
  fs.cpSync(docsDir, output, { recursive: true });
  fs.mkdirSync(path.join(output, 'versions'), { recursive: true });
  fs.mkdirSync(path.join(output, 'monthly'), { recursive: true });
  fs.mkdirSync(path.join(output, 'topics'), { recursive: true });

  const viewer = { data, generatedAt, published: true };

  // 1. 轻量化首页（仅渲染最新版本卡片 + 近期 12 版亮点速览，不再内嵌 450+ 隐藏版本）
  const homeDesc = `查看 Claude Code 最新版本 v${latest.version}${latest.date ? `（${latest.date}）` : ''} 及全部 ${data.length} 个历史版本的中文更新日志，包含 AI 本版亮点提炼、功能分类明细、月度汇总与全历史检索。`;
  fs.writeFileSync(path.join(output, 'index.html'), renderViewer({
    ...viewer,
    quickLinks: homeQuickLinks,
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
          dateModified: fallbackDate,
          inLanguage: 'zh-CN',
          description: homeDesc,
        },
      ],
    }),
  }));

  // 2. 独立版本页（versions/<ver>.html）：独立 H1、默认展开明细、结构化数据、语义 prev/next
  for (const [activeIndex, release] of data.entries()) {
    const title = buildVersionTitle(release);
    const description = buildVersionDescription(release);
    const file = `versions/${release.version}.html`;
    const prev = data[activeIndex - 1];
    const next = data[activeIndex + 1];
    const pubDate = release.date || fallbackDate;

    fs.writeFileSync(path.join(output, file), renderViewer({
      ...viewer,
      activeIndex,
      metadata: buildMetadata({
        title,
        description,
        relativeUrl: file,
        ogType: 'article',
        publishedTime: release.date,
        prevUrl: prev ? `versions/${prev.version}.html` : null,
        nextUrl: next ? `versions/${next.version}.html` : null,
        jsonLd: [
          {
            '@type': 'TechArticle',
            headline: `Claude Code v${release.version} 更新日志（中文版）`,
            description,
            url: new URL(file, SITE_URL).href,
            mainEntityOfPage: new URL(file, SITE_URL).href,
            datePublished: pubDate,
            dateModified: pubDate,
            inLanguage: 'zh-CN',
            author: { '@type': 'Organization', name: 'Anthropic' },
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
    }));
  }

  // 3. 完整版本归档页（archive.html）：替代原 meta refresh 重定向，作为全站 450+ 版本 2-click 索引枢纽
  const archiveQuickLinks = [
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
          dateModified: fallbackDate,
          inLanguage: 'zh-CN',
        },
        breadcrumbJsonLd([
          { name: '首页', url: '' },
          { name: '全部版本归档', url: 'archive.html' },
        ]),
      ],
    }),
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
    const lastmod = list[0]?.date || fallbackDate;
    monthlyUrls.push({ url: file, lastmod });

    const prevMonth = datedMonths[mIdx - 1];
    const nextMonth = datedMonths[mIdx + 1];
    const monthQuickLinks = [
      ...(prevMonth ? [{ href: `${prevMonth}.html`, label: `← ${formatMonthLabel(prevMonth)}` }] : []),
      ...(nextMonth ? [{ href: `${nextMonth}.html`, label: `${formatMonthLabel(nextMonth)} →` }] : []),
      { href: '../archive.html', label: '全部月份归档' },
    ];

    const bodyHtml = list.map((r) => `    <article class="card">
      <div class="card-head">
        <h2><a href="../versions/${escAttr(r.version)}.html">Claude Code <span class="ver-mono">v${esc(r.version)}</span></a></h2>
        ${r.date ? `<time class="vdate" datetime="${escAttr(r.date)}">🗓 ${esc(r.date)}</time>` : ''}
        <span class="pill">${r.total} 条明细</span>
        <a class="card-more" href="../versions/${escAttr(r.version)}.html">查看完整更新明细 →</a>
      </div>
      ${r.highlights.length
        ? renderHighlightItemsHtml(r.highlights)
        : `<ul class="entries" style="list-style:none;padding:0;margin:0">${r.entries.slice(0, 4).map((e) => `<li>${fmtText(e)}</li>`).join('')}</ul>`}
    </article>`).join('\n');

    const title = `Claude Code ${label}更新汇总（共 ${list.length} 个版本亮点） - 中文版`;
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

  // 5. 热门功能专题聚合页（topics/<slug>.html）：零 LLM 成本，承接非版本号功能词搜索
  const topicUrls = [];
  for (const topic of TOPICS) {
    const matchedReleases = [];
    let totalMatchedEntries = 0;
    for (const r of data) {
      const matchedEntries = r.entries.filter((e) => topic.pattern.test(e));
      const matchedHighlights = r.highlights.filter((h) => topic.pattern.test(h.text));
      if (matchedEntries.length || matchedHighlights.length) {
        totalMatchedEntries += matchedEntries.length || matchedHighlights.length;
        matchedReleases.push({ release: r, matchedEntries, matchedHighlights });
      }
    }
    if (!matchedReleases.length) continue;

    const file = `topics/${topic.slug}.html`;
    const lastmod = matchedReleases[0].release.date || fallbackDate;
    topicUrls.push({ url: file, lastmod });

    const rendered = matchedReleases.slice(0, 60);
    const bodyHtml = rendered.map(({ release: r, matchedEntries, matchedHighlights }) => {
      const entriesList = (matchedEntries.length ? matchedEntries : matchedHighlights.map((h) => h.text))
        .slice(0, 12);
      return `    <article class="card">
      <div class="card-head">
        <h2><a href="../versions/${escAttr(r.version)}.html">Claude Code <span class="ver-mono">v${esc(r.version)}</span></a></h2>
        ${r.date ? `<time class="vdate" datetime="${escAttr(r.date)}">🗓 ${esc(r.date)}</time>` : ''}
        <span class="pill">命中 ${matchedEntries.length || matchedHighlights.length} 条</span>
        <a class="card-more" href="../versions/${escAttr(r.version)}.html">查看该版本完整日志 →</a>
      </div>
      <div class="details open"><ul class="entries">${entriesList.map((e) => `<li>${fmtText(e)}</li>`).join('')}</ul></div>
    </article>`;
    }).join('\n');

    const desc = `${topic.lead} 共收录 ${matchedReleases.length} 个相关版本、${totalMatchedEntries} 条中文更新记录，持续自动同步至最新 v${latest.version}。`;
    const otherTopicLinks = TOPICS.map((t) => ({
      href: `${t.slug}.html`,
      label: t.slug === topic.slug ? `✓ ${t.shortLabel}` : t.shortLabel,
    }));

    fs.writeFileSync(path.join(output, file), renderCollectionPage({
      metadata: buildMetadata({
        title: topic.title,
        description: desc,
        relativeUrl: file,
        jsonLd: [
          {
            '@type': 'CollectionPage',
            name: topic.title,
            description: desc,
            url: new URL(file, SITE_URL).href,
            dateModified: lastmod,
            inLanguage: 'zh-CN',
          },
          breadcrumbJsonLd([
            { name: '首页', url: '' },
            { name: topic.shortLabel, url: file },
          ]),
        ],
      }),
      heading: topic.heading,
      lead: `${topic.lead} 当前共覆盖 ${matchedReleases.length} 个版本、${totalMatchedEntries} 条相关更新${matchedReleases.length > rendered.length ? `（本页展示最近 ${rendered.length} 个相关版本）` : ''}。`,
      breadcrumbs: [{ label: '首页', href: '../' }, { label: topic.shortLabel, href: `${topic.slug}.html` }],
      quickLinks: otherTopicLinks,
      bodyHtml,
      basePath: '../',
      summaryText: `${topic.shortLabel} · ${matchedReleases.length} 个相关版本 · ${totalMatchedEntries} 条记录`,
    }));
  }

  // 6. 轻量版本目录索引 + 全历史搜索索引（前端按需加载）
  const versionsIndex = data.map(({ version, date, total }) => [version, date, total]);
  fs.writeFileSync(path.join(output, 'versions-index.json'), JSON.stringify(versionsIndex));

  const searchIndex = Object.fromEntries(data.map(({ version, entries }) =>
    [version, entries.map((entry) => entry.toLowerCase())]));
  fs.writeFileSync(path.join(output, 'search-index.json'), JSON.stringify(searchIndex));

  // 7. robots.txt（声明 sitemap，屏蔽原始 .md 重复源与站内搜索参数页）
  const sitePath = SITE_URL.pathname.replace(/\/+$/, '');
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    `Disallow: ${sitePath}/versions/*.md`,
    'Disallow: /*?q=',
    '',
    `Sitemap: ${new URL('sitemap.xml', SITE_URL).href}`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(output, 'robots.txt'), robotsTxt);

  // 8. sitemap.xml（含真实 <lastmod>，涵盖首页 / 归档 / 专题 / 月度 / 版本页）
  const sitemapEntries = [
    { url: '', lastmod: fallbackDate },
    { url: 'archive.html', lastmod: fallbackDate },
    ...topicUrls,
    ...monthlyUrls,
    ...data.filter(({ total }) => total).map(({ version, date }) => ({
      url: `versions/${version}.html`,
      lastmod: date || fallbackDate,
    })),
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries.map(({ url, lastmod }) =>
    `  <url><loc>${escapeXml(new URL(url, SITE_URL).href)}</loc><lastmod>${escapeXml(lastmod)}</lastmod></url>`
  ).join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(output, 'sitemap.xml'), sitemapXml);

  // 9. RSS 2.0 feed（feed.xml）
  fs.writeFileSync(path.join(output, 'feed.xml'), buildRssFeed(data, fallbackDate));

  // 10. IndexNow 验证密钥文件 + 待推送最新 URL 清单（供 deploy.yml 自动秒推 Bing/Yandex）
  fs.writeFileSync(path.join(output, `${INDEXNOW_KEY}.txt`), `${INDEXNOW_KEY}\n`);
  const indexNowUrls = [
    new URL('', SITE_URL).href,
    new URL('archive.html', SITE_URL).href,
    ...data.slice(0, 5).map(({ version }) => new URL(`versions/${version}.html`, SITE_URL).href),
    ...(latestMonth ? [new URL(`monthly/${latestMonth}.html`, SITE_URL).href] : []),
    ...topicUrls.map(({ url }) => new URL(url, SITE_URL).href),
  ];
  fs.writeFileSync(path.join(output, 'indexnow-urls.json'), JSON.stringify(indexNowUrls, null, 2));

  return {
    versionsCount: data.length,
    monthlyCount: monthlyUrls.length,
    topicCount: topicUrls.length,
    sitemapCount: sitemapEntries.length,
    output,
  };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const output = process.argv[2] || 'out/site';
  const result = buildSite({ output });
  console.log(
    `构建完成：${result.versionsCount} 个版本页 + ${result.monthlyCount} 个月度汇总 + ${result.topicCount} 个专题页，` +
    `sitemap 共收录 ${result.sitemapCount} 个网址（含 robots.txt / feed.xml / IndexNow）→ ${result.output}`
  );
}
