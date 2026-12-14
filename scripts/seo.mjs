import { execFileSync } from 'node:child_process';
import path from 'node:path';

export function stripMd(text) {
  return String(text || '').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

// 编辑选题保留具体的命令、报错及平台。此处只放有版本正文可核对的短标题。
const headlines = new Map([
  ['2.1.346', 'macOS 沙箱支持在项目内新建 Git 仓库'],
  ['2.1.345', '/workflows 支持续跑中断的工作流'],
  ['2.1.341', '/compact 和 /rewind 加快摘要生成'],
  ['2.1.340', '修复 Apple 芯片 Mac 上 Intel Linux 容器崩溃'],
  ['2.1.339', 'Bedrock、Vertex 和 Foundry 新增 Haiku 5.5 选项'],
  ['2.1.337', '/plugin install 支持通过 Git 地址安装插件'],
  ['2.1.336', '修复大批量修改代码时的卡顿'],
  ['2.1.335', '新增 claude mcp add --web 命令'],
  ['2.1.334', '/model 支持按名称或 ID 搜索模型'],
  ['2.1.333', '/code-review 支持读取 REVIEW.md'],
  ['2.1.332', '支持加载来自 MCP 服务器的 Skills（测试版）'],
  ['2.1.327', 'claude mcp add-json 支持从标准输入读取配置'],
  ['2.1.322', 'Vertex 多区域支持快速模式'],
  ['2.1.278', 'Auto Mode 分类器默认在服务端运行'],
  ['2.1.276', '修复使用代理或网关时请求返回 400 的问题'],
  ['2.1.270', '修复只读 Git 命令意外要求授权的问题'],
  ['2.1.266', '修复自定义认证配置下的网关登录报错'],
  ['2.1.245', '修复 Linux 在 glibc 2.44 下的启动崩溃'],
  ['2.1.243', '大幅缩减原生安装与自动更新的下载体积'],
  ['2.1.237', '新增简洁输出风格 Concise'],
  ['2.1.236', '新增 ANTHROPIC_DEFAULT_MODEL 默认模型设置'],
  ['2.1.231', '修复 MCP OAuth 登录失败'],
  ['2.1.215', '/verify 和 /code-review 改为手动调用'],
  ['2.1.204', '修复无界面会话中的 SessionStart 事件流'],
  ['2.1.201', '调整 Sonnet 5 会话中的系统提醒'],
  ['2.1.185', '流式响应停滞的提示阈值延长至 20 秒'],
  ['2.1.175', '新增 enforceAvailableModels 托管设置'],
  ['2.1.170', '推出 Claude Fable 5'],
  ['2.1.158', 'Bedrock、Vertex 与 Foundry 支持自动模式'],
  ['2.1.148', '修复 Bash 工具始终返回退出码 127 的问题'],
  ['2.1.147', '/simplify 更名为 /code-review'],
  ['2.1.132', '支持关闭全屏渲染以保留终端滚动记录'],
  ['2.1.123', '修复禁用实验功能时 OAuth 401 重试循环'],
  ['2.1.112', '修复自动模式下 Opus 4.7 暂不可用的报错'],
  ['2.1.96', '修复 Bedrock 缺少认证头导致的 403 错误'],
  ['2.1.89', 'PreToolUse 钩子新增 defer 决策'],
  ['2.1.77', '/fork 更名为 /branch，旧名称仍可用'],
  ['2.1.56', '修复 VS Code 扩展找不到 openLast 命令的崩溃'],
  ['2.1.55', '修复 Windows 上 BashTool 的 EINVAL 错误'],
  ['2.1.52', '修复 Windows 上 VS Code 扩展启动崩溃'],
  ['2.1.49', '新增 --worktree 参数与子代理工作树隔离'],
  ['2.1.18', '使用 /keybindings 自定义键盘快捷键'],
  ['2.1.4', '新增禁用后台任务的环境变量'],
  ['2.0.42', 'SubagentStop 钩子新增子代理标识和记录路径'],
  ['2.0.25', '移除旧版 SDK 入口，迁移至 Claude Agent SDK'],
  ['1.0.109', 'SDK 新增 --include-partial-messages 参数'],
  ['1.0.72', '/permissions 支持为指定工具设置每次确认'],
  ['1.0.53', '@ 引用文件的行数上限提升到 2000 行'],
  ['1.0.40', '修复设置 NODE_EXTRA_CA_CERTS 后的证书错误'],
  ['1.0.38', '正式发布 Hooks 功能'],
  ['1.0.37', '调整代理认证请求头的设置方式'],
  ['1.0.23', '发布 TypeScript SDK'],
  ['1.0.22', 'SDK 将 total_cost 更名为 total_cost_usd'],
  ['1.0.1', '新增关闭交错思考的环境变量'],
  ['0.2.125', '调试日志开关改为 ANTHROPIC_LOG=debug'],
  ['0.2.107', 'CLAUDE.md 支持通过 @ 路径导入其他文件'],
  ['0.2.49', 'MCP 服务器作用域改名为 local 和 user'],
  ['0.2.44', '新增思考模式，支持先规划再执行'],
  ['0.2.36', '支持从 Claude Desktop 导入 MCP 服务器'],
]);

function sentences(r) {
  const items = r.highlights.length ? r.highlights.map(h => h.text) : r.entries;
  return items.map(stripMd).filter(Boolean);
}

export function buildVersionTitle(r) {
  const base = `Claude Code v${r.version} 更新日志`;
  // 不按字符数截断标识符。优先用一条完整的亮点，找不到时使用有意义的统计。
  const text = headlines.get(r.version) || sentences(r)
    .map(s => s.split(/[。；]/)[0].trim())
    .find(s => s.length >= 4 && s.length <= 42 && !/…|\.\.\.|https?:\/\//.test(s));
  if (text) return `${base}｜${text}`;
  const counts = r.groups.slice(0, 3).map(g => `${g.count} 项${g.label}`).join('、');
  return `${base}（中文版）${counts ? '｜' + counts : ''}`;
}

export function buildVersionDescription(r) {
  const prefix = `Claude Code v${r.version} 中文更新日志${r.date ? '（版本发布于 ' + r.date + '）' : ''}，共 ${r.total} 条更新。`;
  const points = [];
  for (const s of sentences(r)) {
    const line = s.replace(/[。；]+$/, '');
    if (!line || line.endsWith('…') || points.includes(line)) continue;
    if (prefix.length + [...points, line].join('。').length > 150) continue;
    points.push(line);
    if (points.length === 2) break;
  }
  return prefix + (points.length ? points.join('。') : '查看该版本的分类明细与 Anthropic 英文原文') + '。';
}

// 软件版本的发布日期可能远早于本站上线。仅使用可核对的内容和模板提交日期。
export function contentDates(docsDir) {
  const files = new Map();
  const sources = ['scripts/build-pages.mjs', 'scripts/seo.mjs', 'scripts/topics.mjs',
    'scripts/compare.mjs', 'lib/render-html.mjs', 'lib/display.mjs', 'lib/web/site.css', 'lib/web/site.js', 'lib/web/waves.js', 'docs/share.png'];
  const cwd = path.resolve(docsDir, '..');
  if (path.basename(docsDir) === 'docs') {
    try {
      const run = (...args) => execFileSync('git', args, {
        cwd, encoding: 'utf8', stdio: 'pipe', maxBuffer: 16 * 1024 * 1024,
      }).trim();
      if (run('rev-parse', '--is-shallow-repository') === 'false') {
        const log = run('log', '--format=%cs', '--name-only', '--', ...sources, 'docs/versions');
        let date;
        for (const line of log.split('\n')) {
          if (/^\d{4}-\d\d-\d\d$/.test(line)) date = line;
          else if (line && !files.has(line)) files.set(line, date);
        }
      }
    } catch {
      // 打包的源码或无 Git 环境仍可离线构建，不推断页面日期。
    }
  }
  const templateDate = sources.map(file => files.get(file)).filter(Boolean).sort().at(-1);
  return releases => [templateDate, ...releases.map(r => files.get(`docs/versions/${r.version}.md`))]
    .filter(Boolean).sort().at(-1);
}
