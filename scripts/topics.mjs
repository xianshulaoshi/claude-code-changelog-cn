import { esc, escAttr, fmtText } from '../lib/render-html.mjs';

// 每条路标都对应已发布的一版。版本号用于回到完整日志，不把「首次匹配」推断为首次支持。
const definitions = [
  {
    slug: 'mcp', shortLabel: 'MCP 专题', name: 'MCP（Model Context Protocol）',
    lead: '按版本查找 MCP 服务器的接入方式、认证、远程连接和工具调用变化。',
    pattern: /\bmcp\b|model context protocol/i,
    highlights: [
      ['2.1.335', '如何把远程 MCP 添加为连接器？', '付费计划新增 `claude mcp add --web`，可在终端添加 claude.ai 连接器。'],
      ['2.1.327', '何时支持从标准输入读取配置？', '`claude mcp add-json <name> -` 可以从标准输入读取服务器 JSON，令牌无需写进命令行。'],
      ['0.2.54', '哪个版本增加了 SSE 传输？', '这一版新增 MCP SSE 传输支持。'],
    ],
  },
  {
    slug: 'vscode', shortLabel: 'VS Code 专题', name: 'VS Code 扩展',
    lead: '查看插件的会话历史、快捷键、权限提示、编辑器交互和性能变化。',
    pattern: /\bvs\s?code\b|visual studio code/i,
    highlights: [
      ['2.1.346', '确认操作后 diff 中的编辑消失？', '修复在终端回答 Yes 后，VS Code 差异视图中的修改被丢弃的问题。'],
      ['2.1.341', '重载窗口会丢失正在输入的文字？', '修复重开会话或将 Claude 标签页移动到其他窗口时输入框内容丢失的问题。'],
    ],
  },
  {
    slug: 'hooks-skills', shortLabel: 'Hooks 与 Skills', name: 'Hooks、Skills 与插件',
    lead: '查看钩子事件、技能加载、插件安装和配置变动。',
    pattern: /\b(hooks?|skills?|plugins?|pretooluse|posttooluse|sessionstart|sessionend)\b|插件|钩子|技能/i,
    highlights: [
      ['2.1.337', '怎样从 Git 仓库安装插件？', '`/plugin install` 新增对 Git 地址和 owner/repo 的支持。'],
      ['2.1.332', 'MCP 服务器能提供技能吗？', '此版开始测试从 MCP 服务器加载 Skills，可在斜杠菜单中按 server:skill 查找。'],
      ['1.0.38', 'Hooks 何时正式发布？', '在工作流的关键节点自动执行自定义命令的 Hooks 功能正式发布。'],
    ],
  },
  {
    slug: 'sandbox', shortLabel: '沙箱与权限', name: 'Sandbox 沙箱与权限',
    lead: '查看沙箱隔离、凭据保护、文件夹信任、权限审批和企业托管设置的更新。',
    pattern: /\b(sandbox|sandboxed|permissions?|security|trust|managed settings)\b|沙箱|权限|凭据|凭证|信任|托管设置/i,
    highlights: [
      ['2.1.346', 'macOS 沙箱何时支持新建仓库？', '新增 `sandbox.allowNewRepositories`，开启后可以在项目内克隆或新建 Git 仓库。'],
      ['2.1.345', '管理员能否统一控制沙箱排除项？', '新增托管设置 `sandbox.allowManagedExcludedCommandsOnly`，可限定仅管理员有权排除命令。'],
    ],
  },
  {
    slug: 'auto-mode', shortLabel: 'Auto Mode 与 Agent', name: 'Auto Mode、子代理与 Worktree',
    lead: '跟踪自动模式、子代理、后台任务及 Git Worktree 协同开发的变化。',
    pattern: /\b(auto[- ]?mode|sub[- ]?agents?|agents?|worktrees?|background tasks?)\b|auto\s?模式|自动模式|子代理|智能体|后台任务|后台代理|工作树/i,
    highlights: [
      ['2.1.345', '怎样给运行中的子代理发消息？', '多数新建的云端和 Remote Control 会话在子代理面板增加了消息框。远程控制需 v2.1.339 或更高版本。'],
      ['2.1.341', '自动模式会停止哪些程序？', '此版调整了自动模式的行为，只停止 Claude 自己启动的程序。'],
    ],
  },
  {
    slug: 'performance', shortLabel: '性能优化', name: '性能、上下文压缩与内存',
    lead: '查询 /compact、自动压缩、启动速度、内存占用和卡顿问题的改动。',
    pattern: /\b(compact|compaction|memory|startup|latency|freeze|hang)\b|上下文压缩|自动压缩|压缩上下文|内存|性能|速度|提速|卡顿|卡死|启动|延迟|无响应/i,
    highlights: [
      ['2.1.341', '哪一版加快了上下文压缩？', '`/compact`、自动压缩和 `/rewind` 改为直接生成摘要，省去撰写草稿的步骤。'],
      ['2.1.336', '大批量修改代码时卡住？', '此版修复编辑数千行时界面冻结的问题，超长 diff 改为显示行数统计。'],
    ],
  },
  {
    slug: 'windows', shortLabel: 'Windows 修复', name: 'Windows 与 WSL',
    lead: '按版本查询 Windows、PowerShell、Git Bash 和 WSL 的兼容性改进与问题修复。',
    pattern: /\b(windows|wsl2?|powershell|git bash|win32|crlf)\b/i,
    highlights: [
      ['2.1.345', '中文命令输出乱码在哪版修复？', 'Windows 端修复了中文、日语和韩语命令输出乱码，也改善了 PowerShell 下载和压缩速度。'],
      ['2.1.340', '本地 Python MCP 工具启动 Git 时卡住？', '此版修复 Windows 上本地 Python MCP 工具启动其他程序时卡住的问题。'],
    ],
  },
  {
    slug: 'commands', shortLabel: '命令变更', name: '斜杠命令与 CLI 命令变更',
    lead: '查看命令的新增、更名、移除和行为调整。旧命令能否继续使用，以对应版本的说明为准。',
    pattern: /^(?=.*(?:更名|改名|重命名|支持|新增|调整|移除|弃用|更改|变更|改为))(?=.*(?:^|[\s`（(])(?:\/[a-z][\w-]*\b|claude\s+(?:--?[\w-]+|(?:mcp|plugin|auth|update|doctor|install|agents|config|remote-control)\b)))/i,
    highlights: [
      ['2.1.345', '找不到 /release-notes？', '新命令为 `/changelog`，可搜索上次更新以来的变化，原名称仍可用。'],
      ['2.1.333', '代码审查如何使用仓库规则？', '`/code-review` 开始读取默认分支根目录的 REVIEW.md。'],
      ['2.1.147', '/simplify 后来叫什么？', '命令更名为 `/code-review`，同时移除了原来的清理和修复行为。'],
      ['2.1.77', '/fork 改名了吗？', '此版将 `/fork` 重命名为 `/branch`，并保留原名作为别名。'],
    ],
  },
];

// 每个主题的主地址展示最近一年，往年各有独立网址。保留无日期版本。
export function createTopics(data) {
  return definitions.flatMap(topic => {
    const groups = new Map();
    const byVersion = new Map();
    for (const r of data) {
      const entries = r.entries.filter(e => topic.pattern.test(e));
      if (!entries.length) continue;
      const year = r.date?.slice(0, 4) || 'undated';
      if (!groups.has(year)) groups.set(year, []);
      groups.get(year).push({ r, entries });
    }
    if (!groups.size) return [];
    const years = [...groups.keys()].sort().reverse().filter(y => y !== 'undated');
    if (groups.has('undated')) years.push('undated');
    const pages = years.map((year, index) => {
      const file = `${topic.slug}${index ? '-' + year : ''}.html`;
      const items = groups.get(year);
      for (const { r, entries } of items) {
        byVersion.set(r.version, {
          href: `../topics/${file}#v${r.version}`,
          label: `${topic.shortLabel} · ${entries.length} 条`, count: entries.length,
          featured: topic.highlights.some(([v]) => v === r.version),
        });
      }
      return { file, items, label: year === 'undated' ? '日期待补' : year + ' 年' };
    });
    return [{ topic, pages, byVersion }];
  });
}

function renderHighlights(topic, byVersion) {
  const items = topic.highlights.filter(([v]) => byVersion.has(v)).map(([v, q, a]) =>
    `<div class="milestone"><dt><a class="ver-mono" href="../versions/${v}.html">v${v}</a> ${esc(q)}</dt><dd>${fmtText(a)}</dd></div>`);
  return items.length ? `<section class="card"><h2 class="section-heading">关键版本与常见问题</h2><dl class="milestones">${items.join('')}</dl></section>` : '';
}

function renderMatches({ r, entries }) {
  const url = `../versions/${escAttr(r.version)}.html`;
  const list = rows => `<ul class="entries">${rows.map(e => `<li>${fmtText(e)}</li>`).join('')}</ul>`;
  return `<article class="card topic-release" id="v${escAttr(r.version)}">
    <div class="card-head">
      <h2><a href="${url}">Claude Code <span class="ver-mono">v${esc(r.version)}</span></a></h2>
      ${r.date ? `<time class="vdate" datetime="${r.date}">${r.date}</time>` : ''}
      <span class="pill">${entries.length} 条相关更新</span>
      <a class="card-more" href="${url}">查看完整版本 →</a>
    </div>
    <div class="details open">${list(entries.slice(0, 6))}
    ${entries.length > 6 ? `<details><summary><span class="expand-label">展开其余 ${entries.length - 6} 条更新</span><span class="collapse-label">收起更多更新</span></summary>${list(entries.slice(6))}</details>` : ''}</div>
  </article>`;
}

export function renderTopicPages(topics, modified, write) {
  const urls = [];
  for (const { topic, pages, byVersion } of topics) {
    const total = [...byVersion.values()].reduce((sum, v) => sum + v.count, 0);
    for (const [index, { file, items, label }] of pages.entries()) {
      const count = items.reduce((n, row) => n + row.entries.length, 0);
      const heading = `Claude Code ${topic.name}更新记录${index ? '（' + label + '）' : ''}`;
      const lead = `${topic.lead} 共 ${byVersion.size} 个版本、${total} 条记录。本页收录${label}的 ${items.length} 个版本、${count} 条记录。`;
      const lastmod = modified(items.map(i => i.r));
      const url = 'topics/' + file;
      urls.push({ url, lastmod });
      const years = pages.map(p => `<a href="${p.file}"${p.file === file ? ' aria-current="page"' : ''}>${p.label} · ${p.items.length} 版</a>`).join('');
      write(url, {
        heading, title: heading + '｜中文更新日志', description: lead, lead, lastmod, basePath: '../',
        breadcrumbs: [{ href: '../', label: '首页' }, { href: pages[0].file, label: topic.shortLabel },
          ...(index ? [{ href: file, label }] : [])],
        quickLinks: topics.filter(t => t.topic !== topic).map(t => ({ href: t.pages[0].file, label: t.topic.shortLabel })),
        bodyHtml: `${index ? '' : renderHighlights(topic, byVersion)}
          <nav class="quick-nav year-nav" aria-label="按年份浏览">${years}</nav>${items.map(renderMatches).join('\n')}`,
        summaryText: `${topic.shortLabel} · ${label} · ${count} 条更新`,
      });
    }
  }
  return urls;
}

export function renderMonthlySummary(list, topics) {
  const totals = new Map();
  for (const r of list) for (const g of r.groups) totals.set(g.label, (totals.get(g.label) || 0) + g.count);
  const counts = [...totals].map(([label, n]) => `${label} ${n} 条`).join('、');
  const leaders = topics.map(({ topic, byVersion }) => ({
    topic, rows: list.map(r => byVersion.get(r.version)).filter(Boolean),
  })).filter(t => t.rows.length).map(({ topic, rows }) => ({
    topic, href: rows[0].href, count: rows.reduce((n, row) => n + row.count, 0),
  })).sort((a, b) => b.count - a.count).slice(0, 3);
  const links = leaders.map(t => `<a href="${escAttr(t.href)}">${esc(t.topic.shortLabel)}（${t.count} 条）</a>`);
  return `<section class="card"><h2 class="section-heading">本月更新分布</h2><p>${esc(counts)}。</p>
    ${links.length ? `<p>涉及较多的专题有 ${links.join('、')}。同一条记录可能涉及多个专题。</p>` : ''}</section>`;
}
