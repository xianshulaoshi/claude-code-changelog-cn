import fs from 'node:fs';
import path from 'node:path';
import { cmpVersion } from '../lib/parse.mjs';

const siteUrl = new URL('https://xianshulaoshi.github.io/claude-code-changelog-cn/');
const sourceUrl = 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md';
const homeTitle = 'Claude Code 更新日志中文版 | 最新版本与历史记录';
const archiveTitle = 'Claude Code 历史版本更新日志（中文版）';
const output = process.argv[2] || 'out/site';

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function inlineMarkdown(text) {
  return escapeHtml(text).replace(/`([^`]+)`|\*\*([^*]+)\*\*/g,
    (_, code, bold) => code ? `<code>${code}</code>` : `<strong>${bold}</strong>`);
}

function metadata(title, description, relativeUrl = '') {
  const canonical = escapeHtml(new URL(relativeUrl, siteUrl).href);
  return `<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${canonical}">`;
}

function page(head, body, prefix = '') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
<link rel="stylesheet" href="${prefix}archive.css">
</head>
<body>
${body}
</body>
</html>
`;
}

// 渲染 lib/render.mjs 生成的段落格式。上游条目始终按文本转义。
function renderBody(blocks) {
  return blocks.map((block) => {
    if (block.startsWith('- ')) {
      const items = block.slice(2).split(/\n- /);
      return `<ul>\n${items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('\n')}\n</ul>`;
    }
    const heading = block.match(/^\*\*([^\n]+?)\*\*(.*)$/);
    if (heading) {
      const level = /^✨ 本版亮点$|^📋 更新明细$/.test(heading[1]) ? 'h2' : 'h3';
      return `<${level}>${inlineMarkdown(heading[1] + heading[2])}</${level}>`;
    }
    return `<p>${inlineMarkdown(block.replace(/^_|_$/g, ''))}</p>`;
  }).join('\n');
}

const releases = fs.readdirSync('docs/versions')
  .filter((file) => /^\d+(?:\.\d+)+(?:[-+][0-9A-Za-z.+-]+)?\.md$/.test(file))
  .sort((a, b) => cmpVersion(b.slice(0, -3), a.slice(0, -3)))
  .map((file) => {
    const version = file.slice(0, -3);
    const [, summary, ...blocks] = fs.readFileSync(path.join('docs/versions', file), 'utf8').trim().split(/\r?\n\r?\n/);
    const date = summary?.match(/🗓 (\d{4}-\d{2}-\d{2}) 发布/)?.[1];
    const firstItem = blocks.find((block) => block.startsWith('- '))?.split('\n')[0].slice(2);
    const title = `Claude Code v${version} 更新日志（中文版）`;
    const highlight = firstItem?.replace(/^.+? \*\*[^*]+\*\*：/, '').replace(/`|\*\*/g, '');
    const excerpt = Array.from(highlight || '查看发布记录与 Anthropic 官方原文。');
    const description = `${title}。${date ? `${date} 发布。` : ''}${excerpt.slice(0, 85).join('')}${excerpt.length > 85 ? '…' : ''}`;
    return { version, file: `${version}.html`, title, description, summary, blocks, date, hasDetails: Boolean(firstItem) };
  });

const latest = releases[0];
if (!latest) throw new Error('docs/versions 中没有版本记录');

const home = fs.readFileSync('docs/index.html', 'utf8');
const mainTag = '<main id="main">';
if (!home.includes(mainTag) || !/<title>[^<]+<\/title>/.test(home)) {
  throw new Error('首页模板缺少 <main id="main"> 或 <title>');
}

// 使用新的输出目录，避免发布旧版本的生成文件或修改 docs 源文件。
fs.mkdirSync(output);
fs.cpSync('docs', output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.html'), home
  .replace(/<title>[^<]+<\/title>/, () => metadata(homeTitle,
    `查看 Claude Code 最新版本 v${latest.version} 及历史版本的中文更新日志，包含版本亮点、新功能、改进、修复和 Anthropic 官方原文。`))
  .replace(mainTag, `${mainTag}
    <nav aria-label="更新日志页面">
      <a href="versions/${latest.file}">最新版本 v${latest.version} 更新日志</a> · <a href="archive.html">全部历史版本</a>
    </nav>`));

fs.writeFileSync(path.join(output, 'archive.html'), page(
  metadata(archiveTitle, '按版本号查阅 Claude Code 历史版本的中文发布说明，了解各版本的新功能、改进、变更与修复。', 'archive.html'),
  `<nav aria-label="站点导航"><a href="./">Claude Code 更新日志首页</a></nav>
<main>
<h1>${archiveTitle}</h1>
<ol class="archive">
${releases.map(({ file, version, date }) => `<li><a href="versions/${file}">Claude Code v${version} 更新日志</a>${date ? ` <time datetime="${date}">${date}</time>` : ''}</li>`).join('\n')}
</ol>
</main>`));

function releaseLink(release) {
  return release ? `<a href="${release.file}">v${release.version} 更新日志</a>` : '';
}

for (const [index, release] of releases.entries()) {
  const { version, file, title, description, summary, blocks } = release;
  const original = `${sourceUrl}#${version.replace(/[^A-Za-z0-9-]/g, '').toLowerCase()}`;
  fs.writeFileSync(path.join(output, 'versions', file), page(
    metadata(title, description, `versions/${file}`),
    `<nav aria-label="站点导航"><a href="../">更新日志首页</a> · <a href="../archive.html">全部历史版本</a></nav>
<main>
<article>
<h1>${title}</h1>
${summary ? `<p>${escapeHtml(summary.replace(/^> /, ''))}</p>` : ''}
<p><a href="${original}">Anthropic 官方英文原文</a></p>
${renderBody(blocks)}
</article>
<nav aria-label="相邻版本">${[releaseLink(releases[index - 1]), releaseLink(releases[index + 1])].filter(Boolean).join(' · ')}</nav>
</main>`, '../'));
}

const urls = ['', 'archive.html', ...releases.filter(({ hasDetails }) => hasDetails).map(({ file }) => `versions/${file}`)];
fs.writeFileSync(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${escapeHtml(new URL(url, siteUrl).href)}</loc></url>`).join('\n')}
</urlset>
`);

fs.writeFileSync(path.join(output, 'archive.css'), `:root { color-scheme: light dark; }
body { max-width: 50rem; margin: 2rem auto; padding: 0 1rem; font: 1rem/1.65 system-ui, sans-serif; overflow-wrap: anywhere; }
nav, li { margin-block: .4rem; }
h1, h2, h3 { line-height: 1.3; }
time { font-variant-numeric: tabular-nums; }
code { background: color-mix(in srgb, currentColor 10%, transparent); padding: .1em .25em; }
`);

console.log(`生成 ${releases.length} 个独立版本页，sitemap 收录 ${urls.length} 个网址 → ${output}`);
