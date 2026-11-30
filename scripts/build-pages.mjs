import fs from 'node:fs';
import path from 'node:path';
import { CATS } from '../lib/categorize.mjs';
import { cmpVersion } from '../lib/parse.mjs';
import { renderViewer } from '../lib/render-html.mjs';
import { TYPE_META } from '../lib/render.mjs';

const siteUrl = new URL('https://xianshulaoshi.github.io/claude-code-changelog-cn/');
const homeTitle = 'Claude Code 更新日志中文版 | 最新版本与历史记录';
const output = process.argv[2] || 'out/site';
const categoryHeadings = new Map(Object.entries(CATS).map(([key, { icon, label }]) =>
  [`**${icon} ${label}**`, key]));
const highlightTypes = new Map(Object.entries(TYPE_META).map(([type, { icon, label }]) =>
  [`${icon} **${label}**`, type]));

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function metadata(title, description, relativeUrl = '') {
  return `<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(new URL(relativeUrl, siteUrl).href)}">`;
}

function readRelease(file) {
  const version = file.slice(0, -3);
  // docs/versions 由 lib/render.mjs 生成，类别已按上游英文原文分好。
  const [, summary, ...blocks] = fs.readFileSync(path.join('docs/versions', file), 'utf8').trimEnd().split(/\r?\n\r?\n/);
  const date = summary?.match(/🗓 (\d{4}-\d{2}-\d{2}) 发布/)?.[1];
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

const data = fs.readdirSync('docs/versions')
  .filter((file) => /^\d+(?:\.\d+)+(?:[-+][0-9A-Za-z.+-]+)?\.md$/.test(file))
  .map(readRelease)
  .sort((a, b) => cmpVersion(b.version, a.version));
const latest = data[0];
if (!latest) throw new Error('docs/versions 中没有版本记录');

const savedHome = fs.readFileSync('docs/index.html', 'utf8');
const savedMetadata = savedHome.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/);
const { latestNpm, generatedAt } = JSON.parse(savedMetadata?.[1] || '{}');
const viewer = { data, latestNpm, generatedAt, published: true };

// 使用新的输出目录，避免发布旧的生成文件或修改 docs 源文件。
fs.mkdirSync(output);
fs.cpSync('docs', output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.html'), renderViewer({
  ...viewer,
  metadata: metadata(homeTitle,
    `查看 Claude Code 最新版本 v${latest.version} 及历史版本的中文更新日志，包含版本亮点、新功能、改进、修复和 Anthropic 官方原文。`),
}));

// 保留已发布的归档地址，历史版本在原有前端的版本导航中浏览。
fs.writeFileSync(path.join(output, 'archive.html'), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=./">
<link rel="canonical" href="${escapeHtml(siteUrl.href)}">
<title>${homeTitle}</title>
</head>
<body><a href="./">返回 Claude Code 更新日志</a></body>
</html>
`);

for (const [activeIndex, release] of data.entries()) {
  const { version, date, highlights, entries } = release;
  const title = `Claude Code v${version} 更新日志（中文版）`;
  const lead = highlights[0]?.text || entries[0] || '查看发布记录与 Anthropic 官方原文。';
  const excerpt = Array.from(lead.replace(/\x60|\*\*/g, ''));
  const description = `${title}。${date ? `${date} 发布。` : ''}${excerpt.slice(0, 85).join('')}${excerpt.length > 85 ? '…' : ''}`;
  const file = `versions/${version}.html`;
  fs.writeFileSync(path.join(output, file), renderViewer({
    ...viewer, activeIndex, metadata: metadata(title, description, file),
  }));
}

// 独立版本地址的跨版本搜索按需读取同一份索引。
const searchIndex = Object.fromEntries(data.map(({ version, entries }) =>
  [version, entries.map((entry) => entry.toLowerCase())]));
fs.writeFileSync(path.join(output, 'search-index.json'), JSON.stringify(searchIndex));

const urls = ['', ...data.filter(({ total }) => total).map(({ version }) => `versions/${version}.html`)];
fs.writeFileSync(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${escapeHtml(new URL(url, siteUrl).href)}</loc></url>`).join('\n')}
</urlset>
`);

console.log(`使用统一界面生成 ${data.length} 个版本地址，sitemap 收录 ${urls.length} 个网址 → ${output}`);
