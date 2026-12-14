#!/usr/bin/env node
// 本地快速重建 index.html：复用 out/raw/CHANGELOG.md + out/cache.json，不抓取、不调 LLM
// 用法: node scripts/rebuild-html.mjs [--out out] 或 --docs 从已发布的版本 Markdown 重建离线单文件
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseChangelog } from '../lib/parse.mjs';
import { renderHtml, renderViewer } from '../lib/render-html.mjs';
import { readReleases } from './build-pages.mjs';

const { values } = parseArgs({ options: { out: { type: 'string' }, docs: { type: 'boolean' } } });
if (values.docs) {
  const dir = values.out || 'docs';
  const file = path.join(dir, 'index.html');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const metadata = previous.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/);
  const { generatedAt } = JSON.parse(metadata?.[1] || '{}');
  const data = readReleases(dir, { offline: true });
  if (!data.length) throw new Error('找不到离线版本内容');
  fs.writeFileSync(file, renderViewer({ data, generatedAt }));
  console.log(`已从 ${data.length} 份版本记录重建 ${file}`);
  process.exit(0);
}
const outDir = values.out || 'out';

const rawMd = fs.readFileSync(path.join(outDir, 'raw', 'CHANGELOG.md'), 'utf8');
const versions = parseChangelog(rawMd);
let releaseDates = {};
try { releaseDates = JSON.parse(fs.readFileSync(path.join(outDir, 'dates.json'), 'utf8')); } catch {}
for (const v of versions) v.date = releaseDates[v.version] || null;

const cache = JSON.parse(fs.readFileSync(path.join(outDir, 'cache.json'), 'utf8'));
const html = renderHtml({ versions, translated: cache, generatedAt: new Date() });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
console.log(`重建完成: ${versions.length} 个版本 → ${path.join(outDir, 'index.html')} (${(html.length / 1024 / 1024).toFixed(1)} MB)`);
