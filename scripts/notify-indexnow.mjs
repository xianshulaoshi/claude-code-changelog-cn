#!/usr/bin/env node
// 部署完成后主动向 IndexNow 推送最新 URL（Bing / Yandex / 依赖 Bing 索引的 AI 搜索引擎）
// 用法: node scripts/notify-indexnow.mjs [out/site/indexnow-urls.json]
import fs from 'node:fs';
import { INDEXNOW_KEY, SITE_URL } from './build-pages.mjs';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const urlsFile = process.argv[2] || 'out/site/indexnow-urls.json';

async function main() {
  if (!fs.existsSync(urlsFile)) {
    console.log(`IndexNow: 未找到 ${urlsFile}，跳过推送`);
    return;
  }
  const urlList = JSON.parse(fs.readFileSync(urlsFile, 'utf8'));
  if (!Array.isArray(urlList) || !urlList.length) {
    console.log('IndexNow: URL 列表为空，跳过推送');
    return;
  }

  const payload = {
    host: SITE_URL.host,
    key: INDEXNOW_KEY,
    keyLocation: new URL(`${INDEXNOW_KEY}.txt`, SITE_URL).href,
    urlList,
  };

  // GitHub Pages CDN 刚部署完可能存在几秒传播延迟，稍等片刻让 key 文件可被验证
  await new Promise((resolve) => setTimeout(resolve, 5000));

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (res.status === 200 || res.status === 202) {
    console.log(`IndexNow 推送成功（HTTP ${res.status}），已提交 ${urlList.length} 个最新 URL`);
    return;
  }
  const body = await res.text().catch(() => '');
  console.warn(`IndexNow 推送返回 HTTP ${res.status}（不阻断部署）: ${body.slice(0, 200)}`);
}

main().catch((err) => {
  console.warn(`IndexNow 推送异常（不阻断部署）: ${err.message}`);
});
