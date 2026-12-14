# claude-code-changelog — Claude Code 更新日志中文版生成器

**🌐 在线预览：[Claude Code 更新日志中文版在线查看](https://xianshulaoshi.github.io/claude-code-changelog-cn/)**（GitHub Pages 自动发布，每半小时追新，覆盖全部 450+ 历史版本与 AI 亮点总结）

[版本对比](https://xianshulaoshi.github.io/claude-code-changelog-cn/compare.html) · [全部版本归档](https://xianshulaoshi.github.io/claude-code-changelog-cn/archive.html) · [MCP 时间线](https://xianshulaoshi.github.io/claude-code-changelog-cn/topics/mcp.html) · [命令变更](https://xianshulaoshi.github.io/claude-code-changelog-cn/topics/commands.html) · [Windows 修复](https://xianshulaoshi.github.io/claude-code-changelog-cn/topics/windows.html)

自动抓取 Claude Code 官方 Changelog，用 LLM 翻译成中文，并在**每个版本最上方**提炼「✨ 本版亮点」（🚀 新功能 / 🔧 改进 / 🐛 关键修复），下方保留该版本**全部更新明细**的中文翻译，并按类别归组（🚀 新功能 / 🔧 改进 / 🔄 变更 / 🐛 修复，组内保持官方原顺序）。

零依赖，仅需 Node.js ≥ 18 和一个 Anthropic 兼容的 LLM API。

## 快速开始

```bash
node cli.mjs              # 抓取并翻译最近 10 个版本
node cli.mjs --latest     # 只要最新 1 个版本
node cli.mjs --all        # 全部 440+ 个版本（量大，慎用）
node cli.mjs --since 2.1.320   # 从 2.1.320 到最新
node cli.mjs --versions 2.1.327,2.1.325   # 指定版本
```

每次运行产出两个文件（`--no-html` 可跳过网页）：

- `out/versions/<版本号>.md` — Markdown 中文版，**每个版本一个独立文件**
- `out/index.html` 是可直接打开的单文件网页，样式、脚本和插图均已内嵌。宽屏默认显示黑橙版本阅读器，窄屏默认显示冰晶蓝时间线，可手动切换明暗主题。用 `⌘ K` 或 `Ctrl K` 检索版本、亮点和明细，方向键选择结果，回车定位原文。离线版的对比和归档链接指向线上站点。

再次运行时自动**增量更新**：已翻译过的版本直接读缓存（`out/cache.json`），只为新版本调用 LLM。

只改了网页样式想本地重渲（不抓取、不调 LLM）：

```bash
node scripts/rebuild-html.mjs --docs   # 从 docs/versions 的 Markdown 重建 docs/index.html
node scripts/build-pages.mjs           # 生成多页站点 out/site，包含 lib/web 中的静态资源
node scripts/rebuild-html.mjs   # 复用 out/raw/CHANGELOG.md + out/cache.json 重建 out/index.html
```

## 输出示例

```markdown
## 2.1.327

**✨ 本版亮点**

- 🚀 **新功能**：新增 claude mcp add-json 从 stdin 读取服务器配置，令牌不再出现在命令行中
- 🔧 **改进**：显著提升会话首条 Bash 命令、Windows 启动及 PowerShell 工具的速度
- 🐛 **关键修复**：修复远程 MCP 服务器在 VPN 中断等长时间故障后无法重连的问题

**📋 更新明细**（共 173 条，按类别归组）

**🚀 新功能**（N 条）

- 新增 `claude mcp add-json <name> -`，可从 stdin 读取服务器 JSON……
- 在 `/status` 中增加列表，显示损坏的 agent、skill、command……
- [VSCode] 在资源管理器右键菜单中新增 "Claude Code: Add to Chat"……

**🔧 改进**（N 条）

- 提升会话首条 Bash 命令的速度：shell 启动文件现在可提前运行……

**🔄 变更**（N 条）

- 变更 `ExitWorktree`：移除可能包含未保存工作的 worktree 前会先询问……

**🐛 修复**（N 条）

- 修复较长时间断网（如 VPN 断开）后远程 MCP 服务器保持断连的问题……
```

## LLM 配置

按以下优先级取值（也可用命令行参数覆盖）：

| 命令行参数 | 环境变量 | 默认值 |
|---|---|---|
| `--base-url` | `ANTHROPIC_BASE_URL` | `https://api.anthropic.com` |
| `--api-key` | `ANTHROPIC_API_KEY` 或 `ANTHROPIC_AUTH_TOKEN` | —（必填） |
| `--model` | `CHANGELOG_TRANSLATOR_MODEL` 或 `ANTHROPIC_DEFAULT_HAIKU_MODEL` | `claude-haiku-4-5` |

任何 Anthropic Messages API 兼容网关均可使用（如 Claude Code 代理、公司内部 LLM 网关等）。

示例：

```bash
# 用官方 API
node cli.mjs --base-url https://api.anthropic.com --api-key sk-ant-xxx

# 用其他模型
node cli.mjs --model glm-4.7
```

## 全部参数

| 参数 | 说明 | 默认 |
|---|---|---|
| `--limit <N>` | 翻译/输出最近 N 个版本 | 10 |
| `--all` | 输出全部版本 | — |
| `--latest` | 仅最新 1 个版本 | — |
| `--versions <v1,v2>` | 指定版本列表 | — |
| `--since <x.y.z>` | 从该版本到最新 | — |
| `--concurrency <N>` | 版本间并发翻译数 | 3 |
| `--source <url>` | 自定义 changelog URL（可多次） | GitHub raw + jsDelivr ×2 |
| `--out <dir>` | 输出目录 | `./out` |
| `--no-html` | 不生成网页版 | 默认生成 |
| `--force` | 忽略缓存全部重翻 | — |
| `--stdout` | 输出到标准输出（不写文件） | — |
| `--quiet` | 静默模式 | — |

## 部署到 GitHub Pages

仓库：<https://github.com/xianshulaoshi/claude-code-changelog-cn>

- `docs/` 保存离线单文件网页和每个版本的 Markdown。`.github/workflows/deploy.yml` 运行 `scripts/build-pages.mjs` 生成轻量化发布目录 `out/site/`：
  - 首页（`index.html`）输出最新版完整内容和近期亮点，时间线按月份或专题切换。版本选择使用 `versions-index.json`，跨版本检索按需读取 `search-index.json` 和 `search-meta.json`，旧版 `#版本号` 书签仍可直接跳转。
  - 独立版本页（`versions/<版本号>.html`）拥有独立 `<h1>`、含核心亮点的 `<title>` / `<meta description>`、默认展开的完整更新明细、语义化 `rel="prev/next"` 导航与 `TechArticle` + `BreadcrumbList` 结构化数据；
  - 版本对比（`compare.html`）支持分享版本区间。月度页汇总分类与相关专题。专题按年份分开，最新年份保留原网址，往年使用 `topics/<slug>-YYYY.html`，全部匹配明细均写入静态 HTML。专题规则与精选节点位于 `scripts/topics.mjs`。
  - 版本发布时间来自上游日志。页面 `dateModified` 与站点地图 `lastmod` 使用中文 Markdown 和页面模板的 Git 修改日期，缺少完整历史时省略。`scripts/seo.mjs` 提供标题、摘要及日期逻辑。
  - 自动生成全站地图（`sitemap.xml`）、入口页地图（`sitemap-sections.xml`，用于单独观察归档和专题等页面的发现情况）和 RSS（`feed.xml`），部署后通过 `scripts/notify-indexnow.mjs` 向 IndexNow 推送最新 URL。
- 本地可用 `node scripts/build-pages.mjs [输出目录]` 生成发布制品（默认 `out/site`）。
- 上线后，在对应项目的 Google Search Console 和 Bing Webmaster Tools 提交 [sitemap.xml](https://xianshulaoshi.github.io/claude-code-changelog-cn/sitemap.xml)。检查读取状态、发现数量和网页索引记录。提交不保证收录。
- 站点位于项目子目录，爬虫只认主机根路径 `/robots.txt`。本项目不在子目录生成无效规则。若可管理根站，将 `Sitemap: https://xianshulaoshi.github.io/claude-code-changelog-cn/sitemap.xml` 合并到根站配置。现有 Markdown 供云函数探活，站内链接与站点地图只指向 HTML，搜索参数页沿用干净 URL 的 canonical。

## 自动更新（新版本 → 翻译 → 发布，全自动）

翻译缓存 `out/cache.json` 随仓库提交：增量更新时**只对新版本调用 LLM**，历史 440+ 版本零成本复用。门禁脚本 `scripts/check-new.mjs` 对比上游 changelog 与本地 docs：上游出现了 `docs/versions` 里还没有的版本、或最新版本缺发布日期时才触发更新。改了日期来源、模板之类需要全量重新出页面时，手动跳过检测跑一次：`gh workflow run update.yml -f force=true`（渲染结果没有变化就不会产生提交）。

### 方案 A：SCF 定时触发 + GitHub Actions 执行（推荐，零服务器常驻）

执行链路：**腾讯云函数（香港区，每半小时）→ `workflow_dispatch` 触发 `update.yml` → 检测新版本 → GLM 翻译 → 提交推送 → `deploy.yml` 自动发布 Pages**。翻译走智谱 Anthropic 兼容网关（`https://open.bigmodel.cn/api/anthropic` + `glm-5.3`），每版本约 1~5 次调用，成本不到一分钱；云函数每月花费约 ¥0.1。

**为什么需要云函数当闹钟**：GitHub Actions 的 `schedule` 能用，但稀疏又不准时。2026-11-19 首日观察约 4 小时一窗未发，当时按「不派发」处理；2026-11-24 复查更正——那只是新注册 schedule 的早期延迟。复查数据（`gh api repos/xianshulaoshi/claude-code-changelog-cn/actions/runs?event=schedule`）：cron `13,43 * * * *` 每天应跑 48 班，实际 4.5 天只跑了 16 班（约 3.6 班/天），相邻两班间隔 4～12 小时（中位约 7 小时），没有一班落在 :13/:43。也就是说，只靠 schedule 的话，新版本从发布到被检测到平均要等 3～4 小时，最长 12 小时。云函数每半小时一班，把检测延迟压到 30 分钟以内；而且它门禁里的线上探测，是目前唯一会在部署失败后自动补派发的环节（见下文「部署失败自愈」）——schedule 触发的 `update.yml` 只做仓库侧检测。另一现实约束：手头的腾讯云 CVM 出不了境（直连不了 `api.github.com`），本机又非常开——香港区云函数同时满足「网络可达 + 不依赖任何常开机器」。`update.yml` 里保留的 schedule cron 作为备份，与云函数的派发共用同一个 `concurrency` 组，不会冲突。若不想使用腾讯云，cron-job.org 等境外免费定时服务同样可行（支持 POST + 自定义 Header，PAT 会存于第三方，务必只用最小权限细粒度 PAT）。

云函数真实代码在 [`scf-trigger/`](scf-trigger/)（`index.py` + `deploy.sh`，部署模式同 `pv-counter/`），每次执行三步：

1. **门禁**（`GATE=0` 可关）：对比上游官方 changelog、仓库 `docs` 与线上站点，判定本次做什么——
   - 上游 changelog 有 docs 里还没有的版本、或缺发布日期 → 触发 `update.yml`（重新翻译）；
   - 仓库已最新，但线上站点的最新版本页缺失、或与仓库内容不一致 → 只触发 `deploy.yml`（补部署，见下）；
   - 仓库与线上都已是最新 → 零成本跳过（省 ~95% 无效 runner 启动）。

   任一查询失败一律放行触发（fail-open，宁多跑不漏更新）。**「有没有新版本」只认上游 changelog**——和 `check-new.mjs`、站点正文、发布日期是同一个源，整条链路不依赖 npm。原先只看 npm `latest` 是不行的：官方分阶段发版，新版本先挂在 npm `next` 标签上，CHANGELOG.md 更新之后 npm `latest` 可能晚几小时才跟上（2026-12-07 的 v2.1.339 就晚了 5 小时以上），那段时间门禁一直判 skip，站点只能干等间隔十几小时的 GitHub schedule。读上游 changelog 的最新版本号时用 Range 只取文件开头 4 KB，读到第一个 `## x.y.z` 标题为止。
2. **自愈 enable**：幂等 `PUT /repos/.../actions/workflows/<目标 workflow>/enable`——防 GitHub 对 60 天无仓库活动的 workflow 整体自动禁用（含 `workflow_dispatch`），导致 dispatch 403。
3. **dispatch**：`POST .../dispatches`（`ref=main`），非 204 主动抛错，配合云监控告警即可发现断链。

**部署失败自愈（两层）**：更新链路的两级门禁（云函数、`check-new.mjs`）原本只看仓库，`deploy.yml` 一旦失败，仓库已经是「最新」，就再没有东西会重试部署——2026-11-23 的 v2.1.331 就是这样：翻译推送成功，链式部署却在 `actions/deploy-pages` 报 `No artifacts named "github-pages"`（GitHub 侧瞬时故障），站点在 2.1.330 卡了 4 个多小时。现在有两层兜底：

- **就地重试**：`deploy.yml` 的部署步骤最多尝试 3 次、间隔 30s，某次成功后其余尝试跳过，全部失败才让 job 失败。
- **定时补派发**：云函数门禁发现线上没跟上，就直接派发 `deploy.yml`（重复部署幂等）。探测方式是比对线上 `/versions/<最新版本>.md` 与仓库同名文件是否逐字节一致。**只覆盖最新版本页**——只改了 `index.html`、版本文件没变的提交（如手动改样式）不在兜底范围内，这类提交请留意 push 触发的那次部署是否成功。

**自测**：改过门禁或 `deploy.yml` 的重试编排后跑一遍——在仓库根目录执行 `python3 -B -m unittest discover -s scf-trigger -p 'test_*.py'`。`scf-trigger/test_index.py` 覆盖门禁三态、fail-open、派发目标与真实请求形态，只用标准库；`scf-trigger/test_deploy_workflow.py` 读取 `deploy.yml` 的真实结构，对每次部署尝试的所有结果组合求值其中的条件表达式，另需 `pip3 install pyyaml`。两者都不发真实网络请求，也不会派发任何 workflow。发布日期的解析（`lib/source.mjs` 的 `fetchReleaseDates`）另有一组单测，同样不联网：`npm test`（即 `node --test`，用例在 `lib/source.test.mjs`）。

部署（需 [tccli](https://cloud.tencent.com/document/product/440/34065)，`TX_*` 建议用仅授权 SCF 的子账号密钥）：

```bash
cd scf-trigger
TX_SID=xxx TX_SKEY=yyy ./deploy.sh                          # 仅更新代码（保留线上已有 GH_PAT）
GH_PAT=github_pat_xxx TX_SID=xxx TX_SKEY=yyy ./deploy.sh    # 首次创建 / 轮换 PAT
```

或在控制台手建（腾讯云控制台 → 云函数 SCF → 中国香港）：

| 项 | 值 |
|---|---|
| 函数名 / 运行环境 | `changelog-trigger` / Python 3.13（控制台可选运行时；代码零依赖、兼容 3.6+） |
| 入口 / 规格 | `index.main_handler` / 128MB、超时 60s |
| 触发器 | 定时触发 `every-30min`（每半小时，北京时间 :00/:30） |
| 环境变量 | `GH_PAT` = GitHub 细粒度 PAT（本仓库 Actions 读写 +（建议）Contents 只读）；`REPO` / `WORKFLOW` / `BRANCH` / `GATE` / `DEPLOY_WORKFLOW` / `SITE` 可选，默认见 `index.py` 头注 |

一次性配置：① 仓库 **Settings → Secrets → Actions** 添加 `GLM_API_KEY`（智谱 API Key）；② GitHub 建细粒度 PAT（仅本仓库、Actions 读写，建议再勾 Contents:只读——门禁靠它比对 docs 版本，缺了门禁退化为每次必触发；有效期创建时自选——预设 7/30/60/90 天，可自定义最长 366 天，个人仓库可不设过期，本文按 90 天示例，到期 regenerate 后更新云函数环境变量）；③ 部署云函数（上节一条命令）。如需换模型/网关，改 workflow 里的环境变量即可。方案 A **不使用** `update.env`——密钥存于 GitHub Secret（只写不可读）与云函数环境变量；注意后者是**明文存储**：控制台「函数配置」和 `GetFunction` 接口都能直接看到 `GH_PAT`，别给他人开这台函数的查看权限，PAT 务必保持最小授权。

**失效可见性（重要）**：本链路唯一的告警源就是云函数自身——PAT 到期、账号欠费、触发器误删时，每次 dispatch 得到 401/403 却不留痕（不产生 GitHub run、不发通知）。两个低成本兜底：给函数配**云监控告警**（SCF 控制台 → 告警配置，对「调用错误」告警；`index.py` 对非 204 会主动抛错）；站点页眉的「生成于 <时间>」就是肉眼 canary，几天不动即链路已断。部署环节是例外，它失败得并不安静：`deploy.yml` 三次重试都没过时，云函数每半小时会补派发一次，Actions 页上就会持续出现红色的 `deploy.yml`（事件 `workflow_dispatch`）运行记录，线上恢复后自动消失。

### 方案 B：服务器 cron（不想碰云函数/PAT 的替代，需一台能连 GitHub 与 LLM 网关的常开机器）

```bash
# 服务器上（需 Node ≥ 18、git 推送权限）：
git clone git@github.com:xianshulaoshi/claude-code-changelog-cn.git
cd claude-code-changelog-cn
cp update.env.example update.env && vim update.env    # 填 ANTHROPIC_AUTH_TOKEN 等

# crontab -e：每小时检测一次，日志落 out/update.log
0 * * * * cd /path/to/claude-code-changelog-cn && ./update.sh >> out/update.log 2>&1
```

`update.sh`：拉取远端 → 门禁检测 → `cli.mjs --all` 增量翻译 → 同步 `docs/` → 提交推送。自带 flock 防重叠、翻译失败不部署（下次自动重试）、`--dry-run` 演练模式。

**关于 `update.env`**：cron 没有交互终端，没法手动 `export`，所以用这个本地文件承载 LLM 密钥配置（`ANTHROPIC_BASE_URL` / `ANTHROPIC_AUTH_TOKEN` / `CHANGELOG_TRANSLATOR_MODEL`），`update.sh` 启动时自动加载。它已被 `.gitignore` 覆盖，**永远不会进仓库**；仓库里只有占位符模板 `update.env.example`。同一套配置在方案 A 中的等价物是 GitHub Secret `GLM_API_KEY`。本机手动跑 `./update.sh` 时若嫌每次敲环境变量麻烦，也可以创建一份。

### 方案 C：本机手动

```bash
./update.sh        # 增量更新到最新版本并部署（全量收录）
./deploy.sh 30     # 手动更新最近 30 个版本并部署（首页展示这 30 个版本，归档保留已有历史版本）
```

## 工作原理

```
GitHub raw / jsDelivr 抓取 CHANGELOG.md（多源容错 + 本地缓存兜底）
        ↓
解析为「版本 → 更新条目」结构（443 个版本 / 近万条）
        ↓
逐版本调用 LLM（并发 3）：
  · 条目 ≤ 100：一次调用完成翻译 + 亮点提炼
  · 条目 > 100：50 条一组并发分块翻译，并行单独提炼亮点
  · 容错：JSON 修复、截断自动对半拆分、失败重试
        ↓
缓存到 out/cache.json（逐版本落盘，可随时中断续跑）
        ↓
渲染 out/versions/<版本号>.md（每版本一个文件：顶部亮点 + 归类明细）
        ↓
渲染 out/CHANGELOG.zh-CN.html（单文件网页：搜索 / 导航 / 折叠 / 明暗主题）
```

- 亮点提炼基于该版本**全部英文原文**（信息最全），翻译与提炼互不影响。
- 各版本**发布时间**取自上游 changelog 的提交历史。CHANGELOG.md 本身不带日期，一个版本的发布日期就是最后一次把 `## x.y.z` 加进文件的那次提交的 author 日期（UTC 日），与官方文档页显示的日期一致（2026-12-08 用全部 454 个版本核对过）。已知日期随仓库提交在 `out/dates.json`，历史 450+ 版本零成本复用，只为还没有日期的版本查 GitHub API（新版本通常 1～3 次请求；设了 `GITHUB_TOKEN` / `GH_TOKEN` 就带上，避开匿名限流）。查询失败时新版本先不带日期，下次运行自动补上。不取 npm 的发布时间：它比 changelog 早几小时，跨过 UTC 零点日期就偏一天，个别版本还根本没发到 npm。
- **明细归类**为纯规则实现（`lib/categorize.mjs`）：按英文原文的动词前缀（Added/Improved/Changed/Fixed…，自动剥离 `VSCode:`、`[VSCode]` 等作用域前缀）归类，再 1:1 映射回中文条目——无需 LLM、全量版本即时生效，未命中规则的约 2% 落入「📌 其他」。
- 翻译失败的单个版本会在输出中保留英文原文并标记，不影响其他版本。
- 网络请求优先用 Node 内置 fetch，失败自动退回 curl（自动遵循代理环境变量）。
