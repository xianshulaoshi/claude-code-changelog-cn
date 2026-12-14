// 亮点的简短题签只匹配原句。源文一旦变化就回退到新原文，不按版本或数组位置猜测。
const captions = new Map([
  ['macOS 沙箱新增 sandbox.allowNewRepositories，沙箱命令可在项目内克隆或新建 git 仓库', 'macOS 沙箱支持新建和克隆 Git 仓库'],
  ['修复长对话在大型 CLAUDE.md 变更后报 "Prompt is too long" 失败的问题', '修改 CLAUDE.md 后长对话不再报错'],
  ['修复按 Esc 中断 /compact、! 命令或 /rewind 后，Claude 常忽略你下一条消息的问题', '按 Esc 中断后不再漏掉下一条消息'],
  ['超过 5 万字符的后台 MCP 工具结果改为保存到文件，节省上下文占用', '后台 MCP 结果超 5 万字符自动存盘'],
  ['修复删除后台会话时误删其他会话正在使用的工作区及其未提交更改', '删除会话时保留其他会话的工作区'],
  ['新增工作流恢复功能：在 /workflows 中按 p 可续跑失败或中止的工作流，已完成的 Agent 不会重复执行', '在 `/workflows` 中按 `p` 恢复中断的工作流'],
  ['新增企业级登录：/login 支持 Vertex AI Workforce Identity 和 Microsoft Entra ID，替代 gcloud 或 az', '`/login` 新增企业身份登录方式'],
  ['修复 npm install 在 Node.js 18/20 上安装到 6 月旧版本 2.1.197 的问题', '修复 Node.js 18/20 安装旧版的问题'],
  ['全屏模式支持 Shift-click 选中文本，无需拖选，兼容传递该操作的终端', '全屏模式支持 `Shift +` 单击选中文本'],
  ['启动速度提升：提示符最多可提前 2 秒出现', '启动时提示符最多提前 2 秒出现'],
  ['/release-notes 更名为 /changelog，可搜索并显示上次更新以来的变更，旧名称仍可用', '`/release-notes` 更名为 `/changelog`'],
  ['大幅提升 compaction 速度：/compact、auto-compact 和 /rewind 直接生成摘要，不再先写草稿', '加速 `/compact` 和 `/rewind` 摘要生成'],
  ['修复单轮多次编辑大文件时内存增长超 1GB 的问题，涉及 desktop、VS Code 和 claude -p', '降低连续编辑大文件时的内存占用'],
  ['改进 auto mode：仅停止 Claude 自己启动的程序，避免误杀其他进程', '自动模式只停止自己启动的程序'],
]);

export function shortText(text) {
  return captions.get(text) || text;
}

const paths = {
  search: 'M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  menu: 'M3 7h18M3 17h18',
  x: 'M5 5l14 14M5 19 19 5',
  compare: 'M6 7v10m0 0c0-6 12 0 12-10M3.5 4.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0M15.5 4.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0M3.5 19.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0',
  up: 'm5 15 7-7 7 7', down: 'm5 9 7 7 7-7', right: 'm9 5 7 7-7 7',
  filter: 'M3 4h18v2l-7 8v7l-4-2v-5L3 6Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  moon: 'M21 14A9.5 9.5 0 0 1 10 3 9.5 9.5 0 1 0 21 14Z',
  feature: 'm12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10',
  fix: 'M9 6 6 3m9 3 3-3M6 10 2 7m4 7H2m5 4-4 3m15-11 4-3m-4 7h4m-5 4 4 3M6 12c0-9 12-9 12 0v3c0 8-12 8-12 0ZM6 11h12',
  improvement: 'm2 18 7-7 4 4L22 6m-6 0h6v6',
  change: 'm3 7 4-4m-4 4 4 4M3 7h18m0 10-4-4m4 4-4 4m4-4H3',
  other: 'M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z',
  list: 'M5 2h14v20H5Zm4 5h6m-6 5h6m-6 5h4',
  copy: 'M3 8h13v13H3Zm5-4V3h13v13h-1',
  github: 'M9 21v-3c-4 1-4-2-6-2m12 5v-3c0-1-.2-1.6-.7-2 3.8-.4 6.7-2.1 6.7-6 0-1.5-.5-2.7-1.5-3.7.2-.8.4-2-.3-3.3-1.1 0-2.3.6-3.6 1.4a12 12 0 0 0-7.2 0C7 3.6 6 3 4.8 3a5 5 0 0 0-.3 3.3A5 5 0 0 0 3 10c0 3.9 2.9 5.6 6.7 6-.5.4-.7 1-.7 2',
};

export function icon(name) {
  return `<svg aria-hidden="true" class="i i-${name}" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
}
