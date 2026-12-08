// lib/source.mjs 里 fetchReleaseDates 的单元测试：不联网（GitHub API 用假实现替换），用临时目录，不碰仓库里的 out/。
// 运行（仓库根目录）：node --test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fetchReleaseDates, RELEASE_DATES_FILE } from './source.mjs';

let dir;
test.before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-dates-')); });
test.after(() => { fs.rmSync(dir, { recursive: true, force: true }); });

/** 假的上游提交：added 是这次提交在 CHANGELOG.md 里新增的版本标题；空数组表示只是修订了已有条目 */
function commit(sha, added, authorDate = '2026-12-07T21:23:16Z') {
  const patch = added.length
    ? `@@ -1,3 +1,${added.length + 4} @@\n # Changelog\n \n${added.map((v) => `+## ${v}\n`).join('')}+- Added x\n`
    : '@@ -3,2 +3,3 @@\n ## 2.1.339\n \n+- Added another bullet\n';
  return { sha, commit: { author: { date: authorDate } }, files: [{ filename: 'CHANGELOG.md', patch }] };
}

/** 按时间从新到旧排列的提交 → 假的 GitHub API，并记录每次请求 */
function fakeGithub(commits, { fail = false } = {}) {
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const calls = [];
  const getJson = async (url) => {
    calls.push(url);
    if (fail) throw new Error('HTTP 403');
    const detail = url.match(/\/commits\/([0-9a-f]+)$/);
    if (detail) {
      if (!bySha.has(detail[1])) throw new Error('HTTP 404');
      return bySha.get(detail[1]);
    }
    return commits.map(({ sha, commit: { author } }) => ({ sha, commit: { author } }));
  };
  return { calls, getJson };
}

const file = () => path.join(dir, RELEASE_DATES_FILE);
const seed = (dates) => fs.writeFileSync(file(), JSON.stringify(dates, null, 2) + '\n');
const saved = () => JSON.parse(fs.readFileSync(file(), 'utf8'));
const versions = (...list) => list.map((version) => ({ version, entries: [] }));
const quiet = { log() {} };

test('全部版本都已有日期：不发任何请求，也不改文件', async () => {
  seed({ '2.1.337': '2026-12-04', '2.1.336': '2026-12-03' });
  const before = fs.readFileSync(file(), 'utf8');
  const gh = fakeGithub([commit('c0', ['2.1.339'])]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.337', '2.1.336'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.337': '2026-12-04', '2.1.336': '2026-12-03' });
  assert.deepEqual(gh.calls, []);
  assert.equal(fs.readFileSync(file(), 'utf8'), before);
});

test('来了新版本：沿提交历史从新到旧走，补齐日期就停', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([commit('c0', ['2.1.339']), commit('c1', ['2.1.337'], '2026-12-04T19:25:09Z'), commit('c2', ['2.1.336'])]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.339': '2026-12-07', '2.1.337': '2026-12-04' });
  // 1 次列提交 + 1 次看 c0 的 diff；已知版本所在的 c1、c2 不必再看
  assert.deepEqual(gh.calls, [
    'https://api.github.com/repos/anthropics/claude-code/commits?path=CHANGELOG.md&per_page=100',
    'https://api.github.com/repos/anthropics/claude-code/commits/c0',
  ]);
  assert.deepEqual(Object.keys(saved()), ['2.1.339', '2.1.337']); // 新版本排在最前，顺序同 changelog
});

test('只修订已有条目、没加新版本的提交会被跳过', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([commit('edit', []), commit('c0', ['2.1.339']), commit('c1', ['2.1.337'])]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.339': '2026-12-07', '2.1.337': '2026-12-04' });
  assert.equal(gh.calls.length, 3);
});

test('一次提交加了两个版本：两个都取这次提交的日期', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([commit('c0', ['2.1.338', '2.1.339']), commit('c1', ['2.1.337'])]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.338', '2.1.337'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.339': '2026-12-07', '2.1.338': '2026-12-07', '2.1.337': '2026-12-04' });
});

test('版本被删了又加回：以最后一次加入的提交为准，日期只往后更新', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([
    commit('c0', ['2.1.339', '2.1.336'], '2026-12-07T21:23:16Z'), // 2.1.336 被重新加回，日期跟着更新
    commit('c1', ['2.1.336'], '2026-12-08T10:00:00Z'), // 更早的提交：不能把日期改回旧的
    commit('c2', ['2.1.337']),
  ]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337', '2.1.336'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.339': '2026-12-07', '2.1.337': '2026-12-04', '2.1.336': '2026-12-07' });
});

test('GitHub 查询失败：不抛错，退回已知日期，新版本先不带日期并留下日志', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([commit('c0', ['2.1.339'])], { fail: true });
  const logs = [];
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, log: (m) => logs.push(m), getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.337': '2026-12-04' });
  assert.deepEqual(saved(), { '2.1.337': '2026-12-04' });
  assert.ok(logs.some((m) => m.includes('发布日期查询失败')));
  assert.ok(logs.some((m) => m.includes('没取到发布日期：2.1.339')));
});

test('提交里找不到 changelog 的新增标题：不编造日期', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub([{ sha: 'c0', commit: { author: { date: '2026-12-07T21:23:16Z' } }, files: [] }]);
  const logs = [];
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, log: (m) => logs.push(m), getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.337': '2026-12-04' });
  assert.ok(logs.some((m) => m.includes('没取到发布日期')));
});

test('上游已经删掉的版本：日期文件里顺手清掉', async () => {
  seed({ '2.1.337': '2026-12-04', '2.1.146': '2026-04-01' });
  const gh = fakeGithub([commit('c0', ['2.1.339']), commit('c1', ['2.1.337'])]);
  await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(Object.keys(saved()), ['2.1.339', '2.1.337']);
});

test('没有 dates.json（首次运行）：从零开始取，取不到的不带日期', async () => {
  const gh = fakeGithub([commit('c0', ['2.1.339']), commit('c1', ['2.1.337'])]);
  const dates = await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337', '2.1.336'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.deepEqual(dates, { '2.1.339': '2026-12-07', '2.1.337': '2026-12-07' });
  assert.deepEqual(Object.keys(saved()), ['2.1.339', '2.1.337']);
});

test('回看有上限：连续 30 个提交都没补齐就停，不会一路翻完整段历史', async () => {
  seed({ '2.1.337': '2026-12-04' });
  const gh = fakeGithub(Array.from({ length: 40 }, (_, i) => commit(`c${i}`, [])));
  await fetchReleaseDates({ versions: versions('2.1.339', '2.1.337'), outDir: dir, ...quiet, getJson: gh.getJson });
  assert.equal(gh.calls.length, 1 + 30);
});
