// 抓取 Claude Code 官方 Changelog：多源尝试 + 本地缓存兜底；各版本发布日期取自它的提交历史
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);

export const DEFAULT_SOURCES = [
  'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md',
  'https://cdn.jsdelivr.net/gh/anthropics/claude-code@main/CHANGELOG.md',
  'https://fastly.jsdelivr.net/gh/anthropics/claude-code@main/CHANGELOG.md',
];

const UA = 'claude-code-changelog-cn/1.0';

/** GET 文本。优先 Node fetch；失败时退回 curl（自动读取代理环境变量）。 */
export async function httpGetText(url, timeoutMs = 30000) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': UA },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    const secs = String(Math.ceil(timeoutMs / 1000));
    const { stdout } = await execFileP(
      'curl',
      ['-sL', '--max-time', secs, '-A', UA, '-w', '\n%{http_code}', url],
      { maxBuffer: 32 * 1024 * 1024, timeout: timeoutMs + 5000 }
    );
    const idx = stdout.lastIndexOf('\n');
    const code = stdout.slice(idx + 1).trim();
    const body = stdout.slice(0, idx);
    if (code === '200' && body) return body;
    throw new Error(`HTTP ${code || 'unknown'}`);
  }
}

/** GET JSON。 */
export async function httpGetJson(url, timeoutMs = 15000) {
  const text = await httpGetText(url, timeoutMs);
  return JSON.parse(text);
}

function looksLikeChangelog(text) {
  return typeof text === 'string' && /^#\s+changelog/i.test(text.trim()) && /^##\s+\d/m.test(text);
}

/** 依次尝试多个源抓取 changelog，成功后写入本地缓存；全部失败时读上次缓存。 */
export async function fetchChangelog({ sources = DEFAULT_SOURCES, outDir = 'out', log = () => {} } = {}) {
  const errors = [];
  for (const url of sources) {
    try {
      log(`抓取: ${url}`);
      const text = await httpGetText(url, 30000);
      if (!looksLikeChangelog(text)) throw new Error('返回内容不是有效的 Changelog');
      try {
        fs.mkdirSync(path.join(outDir, 'raw'), { recursive: true });
        fs.writeFileSync(path.join(outDir, 'raw', 'CHANGELOG.md'), text);
      } catch { /* 缓存写入失败不影响主流程 */ }
      return { text, source: url };
    } catch (e) {
      errors.push(`${url} → ${e.message}`);
    }
  }
  // 兜底：使用上次抓取的本地缓存
  const cachePath = path.join(outDir, 'raw', 'CHANGELOG.md');
  if (fs.existsSync(cachePath)) {
    const text = fs.readFileSync(cachePath, 'utf8');
    if (looksLikeChangelog(text)) {
      log('所有在线源均失败，使用本地缓存的 changelog');
      return { text, source: cachePath };
    }
  }
  throw new Error(`所有数据源抓取失败:\n  ${errors.join('\n  ')}`);
}

// ---------- 发布日期：取自上游 changelog 的提交历史 ----------
// CHANGELOG.md 本身不带日期，但每个版本都是被某次提交加进文件的：一个版本的发布日期，就是最后一次
// 把 `## x.y.z` 加进文件的那次提交的 author 日期（UTC 日）。这与官方文档页
// code.claude.com/docs/en/changelog 显示的日期一致（2026-12-08 用全部 454 个版本逐个核对过）。
// 不取 npm 的发布时间：它比 changelog 早几小时，跨过 UTC 零点日期就偏一天，个别版本还根本没发到 npm。
export const UPSTREAM_REPO = 'anthropics/claude-code';
export const RELEASE_DATES_FILE = 'dates.json';
const GITHUB_API = 'https://api.github.com';
const MAX_COMMITS = 30; // 每次运行最多回看这么多提交；正常发版回看 1 个就够
const ADDED_HEADING = /^\+## (\d+(?:\.\d+)+)\s*$/gm;

/** GitHub API 请求头。API 要求带 User-Agent；设了 GITHUB_TOKEN / GH_TOKEN 就带上，避开匿名 60 次/小时的限额。 */
function githubHeaders() {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': UA, 'x-github-api-version': '2022-11-28' };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

/** GET JSON（GitHub API）。失败不退回 curl：限流时换个客户端重发只会再扣一次配额。 */
async function githubGetJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: githubHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * 各版本发布日期：{ 版本号: 'YYYY-MM-DD' }，顺序同传入的 versions（新 → 旧）。
 * 已知日期存放在 <outDir>/dates.json（随仓库提交，历史版本零成本复用），只为还没有日期的版本查 GitHub：
 * 沿 CHANGELOG.md 的提交历史从新到旧走，逐个提交看 diff 里新增了哪些 `## x.y.z`，全部补齐就停。
 * 新版本通常 1～3 次请求。查询失败不抛错：退回已知日期，没取到的版本这次先不带日期，下次运行再补。
 */
export async function fetchReleaseDates({ versions, outDir = 'out', log = () => {}, getJson = githubGetJson }) {
  const file = path.join(outDir, RELEASE_DATES_FILE);
  let dates = {};
  try { dates = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* 还没有这个文件 */ }
  let result = pick(dates, versions);
  if (versions.every((v) => result[v.version])) return result;

  const wanted = versions.map((v) => v.version);
  try {
    const api = `${GITHUB_API}/repos/${UPSTREAM_REPO}/commits`;
    const commits = await getJson(`${api}?path=CHANGELOG.md&per_page=100`);
    for (const c of (Array.isArray(commits) ? commits : []).slice(0, MAX_COMMITS)) {
      const detail = await getJson(`${api}/${c.sha}`);
      const changelogPatch = (detail.files || []).find((f) => f.filename === 'CHANGELOG.md')?.patch || '';
      const added = [...changelogPatch.matchAll(ADDED_HEADING)].map((m) => m[1]);
      const day = String(c.commit?.author?.date || '').slice(0, 10);
      // 从新到旧走，所以只在日期更新时覆盖：同一版本被删了又加回时，以最后一次加入的提交为准
      for (const v of added) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && (!dates[v] || dates[v] < day)) dates[v] = day;
      }
      if (wanted.every((v) => dates[v])) break;
    }
  } catch (e) {
    log(`发布日期查询失败（${e.message}），先用已知日期，下次运行再补`);
  }

  result = pick(dates, versions);
  const unresolved = wanted.filter((v) => !result[v]);
  if (unresolved.length) log(`有 ${unresolved.length} 个版本没取到发布日期：${unresolved.join('、')}`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(result, null, 2) + '\n');
    fs.renameSync(`${file}.tmp`, file);
  } catch { /* 写不进文件不影响本次输出 */ }
  return result;
}

/** 只保留当前 changelog 里还有的版本（上游删掉的版本顺手清掉），按 changelog 顺序排列。 */
function pick(dates, versions) {
  return Object.fromEntries(versions.flatMap((v) => (dates[v.version] ? [[v.version, dates[v.version]]] : [])));
}
