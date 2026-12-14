// 渲染 HTML：
// 1. 离线单文件模式（published=false）：内嵌全量版本，双击即开，保留原有 hash 切换体验
// 2. 线上发布模式（published=true）：轻量化首页 + 独立版本页 + 归档/月度/专题聚合页，全面优化 SEO
import { groupByCategory } from './categorize.mjs';

// PV 统计端点（腾讯云 SCF 函数 URL，公开只读计数；留空则不渲染统计）
const PV_ENDPOINT = 'https://1451971551-0sblc81ss1.ap-guangzhou.tencentscf.com';

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
export function escAttr(s) { return esc(s); }

export const CHIP = {
  feature: { cls: 'chip-feature', ico: '🚀', label: '新功能' },
  improvement: { cls: 'chip-improve', ico: '🔧', label: '改进' },
  fix: { cls: 'chip-fix', ico: '🐛', label: '关键修复' },
  other: { cls: 'chip-other', ico: '⭐', label: '亮点' },
};
// 明细分组标题（与亮点区分：修复不带「关键」、其他用 📌）
export const GROUP_CHIP = {
  feature: CHIP.feature,
  improvement: CHIP.improvement,
  change: { cls: 'chip-change', ico: '🔄', label: '变更' },
  fix: { cls: 'chip-fix', ico: '🐛', label: '修复' },
  other: { cls: 'chip-other', ico: '📌', label: '其他' },
};

export function fmtText(s, B = '`') {
  return esc(s).replace(new RegExp(B + '([^' + B + ']+)' + B, 'g'), '<code>$1</code>');
}

/** 官方 CHANGELOG.md 中该版本标题的 GitHub 锚点（"2.1.327" → "21327"） */
const GH_CHANGELOG = 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md';
export function ghSrcUrl(version) {
  return `${GH_CHANGELOG}#${version.replace(/[^A-Za-z0-9-]/g, '').toLowerCase()}`;
}

export function renderHtml({ versions, translated, generatedAt = new Date(), source }) {
  const data = versions.map((v) => {
    const t = translated[v.version];
    const ok = !!(t && Array.isArray(t.entries) && t.entries.length);
    const entries = ok ? t.entries : v.entries;
    return {
      version: v.version,
      date: v.date || null,
      highlights: (t?.highlights || []).filter((h) => h.text),
      entries,
      // 用英文原文归类，1:1 映射回展示条目（未翻译版本直接按英文归类）
      groups: groupByCategory(v.entries, entries),
      translated: ok,
      total: v.entries.length,
    };
  });

  const p = (x) => String(x).padStart(2, '0');
  const generated = `${generatedAt.getFullYear()}-${p(generatedAt.getMonth() + 1)}-${p(generatedAt.getDate())} ${p(generatedAt.getHours())}:${p(generatedAt.getMinutes())}`;
  return renderViewer({ data, generatedAt: generated });
}

/** 线上页面侧边栏仅静态渲染最近 15 版 + 当前版本前后 5 版，避免每页重复 450+ 导航噪音 */
function curatedTocIndices(total, activeIdx) {
  const set = new Set();
  const recentLimit = Math.min(total, 15);
  for (let i = 0; i < recentLimit; i++) set.add(i);
  const start = Math.max(0, activeIdx - 5);
  const end = Math.min(total - 1, activeIdx + 5);
  for (let i = start; i <= end; i++) set.add(i);
  return Array.from(set).sort((a, b) => a - b);
}

function renderMetaSummaryHtml({ latest, versionsCount, totalEntries, totalHighlights, generatedAt }) {
  const parts = [];
  if (latest) parts.push(['', `最新版本 <b>${esc(latest)}</b>`]);
  parts.push(['', `共 <b>${versionsCount}</b> 个版本`]);
  parts.push(['', `${totalEntries} 条明细`]);
  parts.push(['', `${totalHighlights} 条亮点`]);
  if (generatedAt) parts.push(['mp-gen', `生成于 ${esc(generatedAt)}`]);
  return parts.map(([cls, html]) => `<span${cls ? ` class="${cls}"` : ''}>${html}</span>`).join(' · ');
}

function renderHighlightsList(highlights) {
  if (!highlights.length) return '';
  return `        <div class="highlights">
          <h3>✨ 本版亮点</h3>
          <ul>
${highlights
  .map((h) => {
    const c = CHIP[h.type] || CHIP.other;
    return `            <li class="hl-${c.cls}"><span class="chip ${c.cls}"><span class="chip-ico">${c.ico} </span><span class="chip-txt">${c.label}</span></span><span class="hl-text" data-text="${escAttr(h.text)}">${fmtText(h.text)}</span></li>`;
  })
  .join('\n')}
          </ul>
        </div>`;
}

const SHARED_CSS = `
:root{
  --bg:#f6f6f7;--card:#ffffff;--text:#1b1b1f;--muted:#6e6e78;--border:#e4e4e9;
  --accent:#c96442;--soft:#faf8f6;
  --mark:#fde68a;--mark-text:#1b1b1f;
  --shadow:0 1px 2px rgba(20,20,25,.04),0 4px 16px rgba(20,20,25,.05);
}
html.dark{
  --bg:#141416;--card:#1e1e22;--text:#ececf1;--muted:#9b9ba6;--border:#2c2c33;
  --accent:#e08463;--soft:#232328;
  --mark:#8a5a17;--mark-text:#fdf6e3;
  --shadow:0 1px 2px rgba(0,0,0,.3),0 6px 20px rgba(0,0,0,.25);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--bg);color:var(--text);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  font-size:15px;line-height:1.65;transition:background .2s,color .2s}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88em;
  background:var(--soft);border:1px solid var(--border);border-radius:5px;padding:1px 5px;word-break:break-all}
mark{background:var(--mark);color:var(--mark-text);border-radius:3px;padding:0 1px}
a{color:var(--accent)}
.muted{color:var(--muted);font-weight:400}

/* ---- 顶部 ---- */
.top{position:sticky;top:0;z-index:50;background:color-mix(in srgb,var(--bg) 82%,transparent);
  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--border);
  transition:transform .25s ease}
.top.hide{transform:translateY(-102%)}
@media(min-width:720px){.top.hide{transform:none}}
.top-inner{max-width:1160px;margin:0 auto;padding:14px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.top h1,.top .brand{font-size:19px;font-weight:700;margin:0;letter-spacing:.2px;white-space:nowrap}
.home-link{color:inherit;text-decoration:none}
.top h1 .em,.top .brand .em{color:var(--accent)}
.meta{font-size:12.5px;color:var(--muted);width:100%;display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:-4px}
.spacer{flex:1}
.search{position:relative;flex:0 1 320px;min-width:180px}
.search input{width:100%;padding:8px 32px 8px 34px;border:1px solid var(--border);border-radius:10px;
  background:var(--card);color:var(--text);font-size:13.5px;outline:none;transition:border .15s}
.search input:focus{border-color:var(--accent)}
.search .icon{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:13px;pointer-events:none}
.search .clear{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;
  color:var(--muted);cursor:pointer;font-size:15px;padding:2px 6px;border-radius:6px;display:none}
.search .clear:hover{color:var(--text);background:var(--soft)}
/* 桌面端 .controls 拆开参与外层 flex 行；移动端整体作为第二行（见下方媒体查询） */
.controls{display:contents}
.sel{display:none;border:1px solid var(--border);background:var(--card);color:var(--text);
  border-radius:10px;padding:7px 10px;font-size:13px;max-width:46vw}
@media(max-width:999px){.sel{display:block}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;text-decoration:none;
  border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:10px;
  padding:8px 13px;font-size:13px;cursor:pointer;transition:.15s;white-space:nowrap}
.btn:hover:not(:disabled):not(.disabled){border-color:var(--accent);color:var(--accent)}
.btn:disabled,.btn.disabled{opacity:.45;cursor:default;pointer-events:none}
.search-info{display:none;padding:7px 20px;font-size:12.5px;color:var(--muted);
  max-width:1160px;margin:0 auto;flex-wrap:wrap;gap:6px;align-items:center}
body.searching .search-info{display:flex}
.chip-btn{border:1px solid var(--border);background:var(--card);color:var(--accent);border-radius:999px;
  font-size:12px;padding:2px 10px;cursor:pointer;text-decoration:none}
.chip-btn:hover{border-color:var(--accent)}
.chip-btn.active{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}

/* ---- 面包屑与引导区 ---- */
.breadcrumb{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12.5px;color:var(--muted);margin:0 0 12px}
.breadcrumb a{color:var(--muted);text-decoration:none}
.breadcrumb a:hover{color:var(--accent);text-decoration:underline}
.hero-intro{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px 24px;margin-bottom:20px;box-shadow:var(--shadow)}
.hero-intro h1{margin:0 0 8px;font-size:24px;line-height:1.3}
.hero-intro p{margin:0 0 12px;color:var(--muted);font-size:14px}
.quick-nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.quick-nav a{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;padding:4px 11px;border-radius:999px;
  border:1px solid var(--border);background:var(--soft);color:var(--text);text-decoration:none;transition:.15s}
.quick-nav a:hover{border-color:var(--accent);color:var(--accent)}
.quick-nav a[aria-current="page"]{color:var(--card);background:var(--text);border-color:var(--text)}
.year-nav,.related{margin:18px 0}
.section-heading{font-size:17px;margin:0 0 10px;line-height:1.5}
.card p:last-child,.milestones{margin-bottom:0}
.milestone{padding:12px 0;border-top:1px solid var(--border)}
.milestone dt{font-weight:600}
.milestone dt a{display:inline-block;min-width:76px;margin-right:8px}
.milestone dd{margin:4px 0 0;color:var(--muted);font-size:14px}
.topic-release{scroll-margin-top:150px}
.topic-release:target{border-color:var(--accent)}
.topic-release summary{cursor:pointer;color:var(--accent);padding:10px 0;font-size:14px}
.topic-release summary:hover{text-decoration:underline}
.topic-release details:not([open]) .collapse-label,.topic-release details[open] .expand-label{display:none}
.edition{color:var(--muted);font-size:12.5px;margin:12px 0}
.edition a{color:inherit}
#compare-form:not([hidden]){display:flex;align-items:flex-end;flex-wrap:wrap;gap:12px}
#compare-form label{flex:1 1 135px;font-size:13px;color:var(--muted)}
#compare-form select{width:100%;display:block;background:var(--soft);color:var(--text);padding:9px;font-size:16px;margin-top:4px;border:1px solid var(--border);border-radius:8px}
#compare-form .btn{min-height:40px;color:var(--card);background:var(--text)}
#comparison-summary{font-weight:500}
.card,.version,.hl-text,.hero-intro,.archive-item{min-width:0;overflow-wrap:anywhere}

/* ---- 布局 ---- */
.layout{max-width:1160px;margin:24px auto 80px;padding:0 20px;display:grid;grid-template-columns:1fr;gap:28px}
@media(min-width:1000px){.layout{grid-template-columns:230px minmax(0,1fr)}}
.layout-single{max-width:960px;margin:24px auto 80px;padding:0 20px}
.sidebar{display:none}
@media(min-width:1000px){.sidebar{display:block;position:sticky;top:118px;align-self:start;max-height:calc(100vh - 140px);overflow:auto}}
.sidebar h4{margin:2px 0 8px;font-size:12px;color:var(--muted);font-weight:600;letter-spacing:.5px}
.toc{list-style:none;margin:0;padding:0}
.toc a{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 10px;
  border-radius:8px;text-decoration:none;color:var(--muted);font-size:13px;border-left:2px solid transparent;cursor:pointer}
.toc a:hover{background:var(--soft);color:var(--text)}
.toc a.active{color:var(--accent);border-left-color:var(--accent);background:var(--soft);font-weight:600}
.toc-v{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
.toc-n{display:flex;align-items:center;gap:6px;flex-shrink:0}
.toc-date{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;font-weight:600;color:var(--text);opacity:.85}
.toc-cnt{font-size:10px;line-height:1.5;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:0 6px;white-space:nowrap}
.toc-more{display:flex;flex-direction:column;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border)}
.toc-more a,.toc-more button{font-size:12px;text-align:center;padding:6px 10px;border-radius:8px;
  border:1px solid var(--border);background:var(--card);color:var(--muted);text-decoration:none;cursor:pointer}
.toc-more a:hover,.toc-more button:hover{border-color:var(--accent);color:var(--accent)}

/* ---- 版本卡片（单页显示） ---- */
.version{display:none;background:var(--card);border:1px solid var(--border);border-radius:16px;
  padding:24px 26px;margin-bottom:26px;box-shadow:var(--shadow)}
.version.current{display:block}
.vhead{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px 14px;margin-bottom:6px}
.vhead h1,.vhead h2{margin:0;font-size:23px;line-height:1.3;letter-spacing:-.3px}
.vhead .ver-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.vhead h2.offline-ver::before{content:'v';color:var(--accent);font-weight:400;margin-right:1px}
.vdate{font-size:13.5px;color:var(--text);font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.3px}
.vsrc{font-size:12px;color:var(--muted);text-decoration:none;margin-left:-2px;padding:2px 8px;border-radius:7px;white-space:nowrap}
.vsrc:hover{color:var(--accent);background:var(--soft)}
.vhead .toggle{margin-left:auto;align-self:center;flex-shrink:0}
.vmeta{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.pill{font-size:11px;color:var(--muted);font-weight:400;border:1px solid var(--border);background:var(--soft);border-radius:999px;padding:1.5px 9px;white-space:nowrap}
.pill-warn{color:#b45309;border-color:#f59e0b66}
html.dark .pill-warn{color:#fbbf24}
.version h3{font-size:14px;margin:18px 0 10px;color:var(--muted);font-weight:600;letter-spacing:.3px}
.highlights ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.highlights li{display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-radius:10px;
  background:var(--soft);border:1px solid var(--border)}
.hl-text{flex:1;font-size:14.5px}
.chip{flex-shrink:0;font-size:12px;font-weight:600;border-radius:7px;padding:2px 9px;margin-top:1px;white-space:nowrap}
.chip-feature{color:#0e9f6e;background:rgba(14,159,110,.1)}
.chip-improve{color:#2563eb;background:rgba(37,99,235,.1)}
.chip-fix{color:#dc2626;background:rgba(220,38,38,.1)}
.chip-change{color:#b45309;background:rgba(180,83,9,.1)}
.chip-other{color:#7c3aed;background:rgba(124,58,237,.1)}

/* ---- 明细分组 ---- */
.group{margin-top:4px}
.group h4{display:flex;align-items:center;gap:8px;margin:16px 0 2px;font-size:13px;font-weight:600}
.group h4 .muted{font-size:11.5px;font-weight:400}

.details .entries{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:2px}
.details:not(.open) .entries, .details:not(.open) .group{display:none}
.entries li{position:relative;padding:5px 0 5px 20px;font-size:13.8px;color:var(--text)}
.entries li::before{content:'';position:absolute;left:4px;top:14px;width:5px;height:5px;border-radius:50%;
  background:var(--border)}
.version.untranslated .entries li{color:var(--muted)}
body.searching .details .entries{display:flex}
body.searching .details .group{display:block}
body.searching .details .group:not(:has(.entries li.hit)){display:none}
body.searching .version.current .entries li:not(.hit){display:none}
.entries li:has(> mark){background:linear-gradient(transparent 62%,var(--mark) 62%)}

.pn{display:flex;justify-content:space-between;gap:10px;margin-top:20px;flex-wrap:wrap}
.pn-btn{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13.5px}

/* ---- 首页近期版本速览 / 聚合卡片 ---- */
.digest{margin-top:26px}
.digest-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0 0 14px;flex-wrap:wrap}
.digest-head h2{margin:0;font-size:18px}
.digest-head a{font-size:13px;text-decoration:none}
.digest-head a:hover{text-decoration:underline}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px 20px;margin-bottom:14px;box-shadow:var(--shadow)}
.card-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 12px;margin-bottom:10px}
.card-head h2,.card-head h3{margin:0;font-size:17px}
.card-head h2 a,.card-head h3 a{text-decoration:none;color:var(--text)}
.card-head h2 a:hover,.card-head h3 a:hover{color:var(--accent)}
.card-more{margin-left:auto;font-size:12.5px;text-decoration:none;white-space:nowrap}
.card-more:hover{text-decoration:underline}
.archive-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
.archive-item{display:block;padding:12px 14px;border-radius:12px;border:1px solid var(--border);
  background:var(--soft);text-decoration:none;color:var(--text);transition:.15s}
.archive-item:hover{border-color:var(--accent)}
.archive-item-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:4px}
.archive-item-ver{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;color:var(--accent);font-size:14px}
.archive-item-meta{font-size:11.5px;color:var(--muted)}
.archive-item-desc{font-size:12.5px;color:var(--muted);line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
body.searching .digest,body.searching .hero-intro{display:none}

/* ---- 其他 ---- */
.empty{display:none;text-align:center;color:var(--muted);padding:26px 0 6px;font-size:14px}
body.searching .empty.empty-on{display:block}
.top-btn{position:fixed;right:22px;bottom:26px;width:42px;height:42px;border-radius:12px;z-index:60;
  border:1px solid var(--border);background:var(--card);color:var(--muted);font-size:17px;cursor:pointer;
  box-shadow:var(--shadow);opacity:0;pointer-events:none;transition:.2s}
.top-btn.show{opacity:1;pointer-events:auto}
.top-btn:hover{color:var(--accent);border-color:var(--accent)}
.kbd-hint{font-size:11.5px;color:var(--muted)}
footer{text-align:center;color:var(--muted);font-size:12.5px;padding:0 20px 40px;line-height:1.8}
.footer-links{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 14px;margin-bottom:6px}
.footer-links a{color:var(--muted);text-decoration:none}
.footer-links a:hover{color:var(--accent);text-decoration:underline}

/* ---- 移动端（≤719px）：紧凑吸顶两行 + 高密度内容 ---- */
.meta-body{display:none}
@media(max-width:719px){
  body{font-size:14.5px}
  /* 吸顶区：第一行 标题+主题，第二行(controls) 版本选择+搜索；meta 移出吸顶区 */
  .top-inner{padding:8px 12px;gap:6px}
  .top h1,.top .brand{order:1;flex:1 1 auto;min-width:0;font-size:16px;overflow:hidden;text-overflow:ellipsis}
  .top .spacer{display:none}
  .top #theme{order:2;flex:0 0 auto;width:37px;height:37px;padding:0;font-size:15px}
  .controls{order:3;display:flex;width:100%;gap:6px}
  .top-inner>a.btn{order:3;flex:1;padding:5px}
  #compare-form button{width:100%}
  .sel{flex:1 1 0;min-width:0;max-width:none;font-size:12.5px;height:37px;padding:0 8px}
  .search{flex:1.3 1 0;min-width:0}
  .search input{font-size:16px;height:37px;padding:0 30px 0 32px}  /* 16px 防 iOS 聚焦缩放 */
  .search .icon{font-size:14px}
  .top .meta{display:none}
  .search-info{padding:6px 12px;flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}
  .search-info::-webkit-scrollbar{display:none}
  .search-info > *{flex-shrink:0}
  /* meta 统计行：不吸顶，跟内容走 */
  .meta-body{display:block;font-size:11.5px;line-height:1.6;color:var(--muted);padding:0 4px 8px}
  .meta-body b{font-weight:600}
  .meta-body .mp-gen{display:none}
  /* 布局与卡片 */
  .layout,.layout-single{padding:0 10px;margin:10px auto 56px;gap:0}
  .hero-intro{padding:14px 14px;border-radius:12px;margin-bottom:12px}
  .hero-intro h1{font-size:19px}
  .version,.card{padding:14px 12px 12px;margin-bottom:12px;border-radius:12px}
  .vhead{gap:4px 10px;margin-bottom:2px}
  .vhead h1,.vhead h2{font-size:18px;letter-spacing:-.2px}
  .vdate{font-size:11.5px}
  .vsrc{font-size:11.5px;padding:4px 6px}
  .pill{font-size:10.5px;padding:1px 7px}
  .vhead .toggle{width:100%;margin:8px 0 0;min-height:40px;font-size:13.5px}
  .version h3{font-size:12.5px;margin:12px 0 6px}
  .highlights ul{gap:6px}
  .highlights li{display:block;padding:7px 10px 7px 11px;border-left:3px solid var(--border);border-radius:5px 9px 9px 5px}
  /* 标签改行内 emoji 前缀：文字隐藏，类别靠 emoji + 左侧色条，正文占满整行 */
  .highlights .chip{display:inline;background:none;padding:0;margin:0;font-size:13.8px;font-weight:400;color:inherit}
  .highlights .chip-txt{display:none}
  .hl-chip-feature{border-left-color:#0e9f6e}
  .hl-chip-improve{border-left-color:#2563eb}
  .hl-chip-fix{border-left-color:#dc2626}
  .hl-chip-other{border-left-color:#7c3aed}
  .hl-text{font-size:13.8px;line-height:1.55}
  .chip{font-size:11px;padding:1.5px 7px;border-radius:6px}
  .group h4{margin:12px 0 0;font-size:12.5px}
  .details .entries{gap:1px}
  .entries li{padding:4px 0 4px 15px;font-size:13.4px;line-height:1.58}
  .entries li::before{top:11px;left:1px}
  .pn{gap:8px;margin-top:14px}
  .pn-btn{flex:1 1 40%;min-width:0;min-height:40px;font-size:12.5px;overflow:hidden;text-overflow:ellipsis}
  /* 安全区 + 触控 */
  .top-btn{right:14px;bottom:calc(18px + env(safe-area-inset-bottom));width:44px;height:44px}
  footer{padding:0 16px calc(30px + env(safe-area-inset-bottom));font-size:11.5px}
}
@media print{.top,.sidebar,.top-btn,.toggle,.pn,.quick-nav,.breadcrumb{display:none!important}.details .entries{display:flex!important}.details .group{display:block!important}.version{display:none}.version.current{display:block;box-shadow:none}}
`;

const FAVICON = `<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⚡</text></svg>">`;

function renderFooter(published, basePath = './') {
  const links = published
    ? `<div class="footer-links"><a href="${escAttr(basePath)}">首页</a><a href="${escAttr(basePath)}archive.html">全部版本归档</a><a href="${escAttr(basePath)}compare.html">版本对比</a><a href="${escAttr(basePath)}topics/mcp.html">MCP 专题</a><a href="${escAttr(basePath)}topics/vscode.html">VS Code 专题</a><a href="${escAttr(basePath)}topics/hooks-skills.html">Hooks &amp; Skills</a><a href="${escAttr(basePath)}feed.xml">RSS 订阅</a><a href="https://github.com/xianshulaoshi/claude-code-changelog-cn" target="_blank" rel="noopener">GitHub 仓库</a></div>`
    : '';
  return `<footer>${links}<div>非官方中文整理 · AI 翻译与摘要 · <a href="${GH_CHANGELOG}" target="_blank" rel="noopener">Anthropic 英文原文</a> · <a href="https://github.com/xianshulaoshi/claude-code-changelog-cn/issues">反馈翻译问题</a>${PV_ENDPOINT ? ` · <span class="pv" id="pv" data-ep="${escAttr(PV_ENDPOINT)}"></span>` : ''}</div></footer>`;
}

export function renderViewer({
  data,
  generatedAt,
  metadata,
  activeIndex = null,
  published = false,
  quickLinks = [],
  relatedLinks = [],
}) {
  const standalone = activeIndex !== null;
  const isPublishedHome = published && !standalone;
  const basePath = standalone ? '../' : './';
  const totalEntries = data.reduce((a, d) => a + d.entries.length, 0);
  const totalHighlights = data.reduce((a, d) => a + d.highlights.length, 0);
  const versionHref = (version) => escAttr(published
    ? `${standalone ? '' : 'versions/'}${version}.html`
    : `#${version}`);

  const currentIdx = activeIndex ?? 0;
  const tocIndices = published ? curatedTocIndices(data.length, currentIdx) : data.map((_, i) => i);

  const toc = tocIndices
    .map((idx) => {
      const d = data[idx];
      return `        <li><a href="${versionHref(d.version)}"${idx === currentIdx ? ' class="active"' : ''} title="${escAttr(d.date ? d.version + ' · ' + d.date + ' · ' + d.total + ' 条' : d.version + ' · ' + d.total + ' 条')}"><span class="toc-v">${esc(d.version)}</span><span class="toc-n">${d.date ? `<span class="toc-date">${esc(d.date)}</span>` : ''}<span class="toc-cnt">${d.total}</span></span></a></li>`;
    })
    .join('\n');

  const options = tocIndices
    .map((idx) => {
      const d = data[idx];
      return `          <option value="${escAttr(d.version)}"${idx === currentIdx ? ' selected' : ''}>${esc(d.version)}（${d.entries.length} 条）</option>`;
    })
    .join('\n');

  const renderSection = (d, i) => {
    const hl = renderHighlightsList(d.highlights);
    // 独立版本页默认展开更新明细，确保搜索引擎和搜索访客直达全部长尾关键词；
    // 线上首页默认收起明细（附独立版本页直达链接），避免与最新版本页重复且保持首屏清爽。
    const open = published && standalone;
    const prev = data[i - 1];
    const next = data[i + 1];

    const headingHtml = published
      ? (standalone
        ? `<h1>Claude Code <span class="ver-mono">v${esc(d.version)}</span> 更新日志</h1>`
        : `<h2>最新版本 <a class="home-link ver-mono" href="${versionHref(d.version)}">v${esc(d.version)}</a></h2>`)
      : `<h2 class="offline-ver ver-mono">${esc(d.version)}</h2>`;

    const dateHtml = d.date
      ? `<time class="vdate" datetime="${escAttr(d.date)}">${published ? '版本发布于' : '🗓'} ${esc(d.date)}</time>`
      : '';

    const permalinkHtml = isPublishedHome
      ? `<a class="vsrc" href="${versionHref(d.version)}" title="查看 v${escAttr(d.version)} 独立完整页面">完整页面 →</a>`
      : '';

    const pnHtml = published
      ? `        <nav class="pn" aria-label="相邻版本导航">
          ${prev ? `<a class="btn pn-btn" href="${versionHref(prev.version)}" rel="prev">← v${esc(prev.version)}</a>` : '<span class="btn pn-btn disabled">← 已是最新版本</span>'}
          ${next ? `<a class="btn pn-btn" href="${versionHref(next.version)}" rel="next">v${esc(next.version)} →</a>` : '<span class="btn pn-btn disabled">已是最早版本 →</span>'}
        </nav>`
      : `        <div class="pn">
          <button class="btn pn-btn" data-go="${i - 1}"${prev ? '' : ' disabled'}>${prev ? '← ' + esc(prev.version) : '← 已是最新版本'}</button>
          <button class="btn pn-btn" data-go="${i + 1}"${next ? '' : ' disabled'}>${next ? esc(next.version) + ' →' : '已是最早版本 →'}</button>
        </div>`;

    return `      <article class="version${i === currentIdx ? ' current' : ''}${d.translated ? '' : ' untranslated'}" data-version="${escAttr(d.version)}" data-idx="${i}">
        <header class="vhead">
          ${headingHtml}
          ${dateHtml}
          <a class="vsrc" href="${escAttr(ghSrcUrl(d.version))}" target="_blank" rel="noopener" title="在 GitHub 查看该版本英文原文">原文 ↗</a>
          ${permalinkHtml}
          <div class="vmeta">
            <span class="pill">${d.total} 条明细</span>
            ${d.highlights.length ? `<span class="pill">${d.highlights.length} 条亮点</span>` : ''}
            <span class="pill">${i + 1} / ${data.length} 版</span>
            ${d.translated ? '' : '<span class="pill pill-warn">未翻译 · 保留原文</span>'}
          </div>
          <button class="btn toggle" type="button" aria-expanded="${open ? 'true' : 'false'}">${open ? '收起明细 ▴' : '展开明细 ▾'}</button>
        </header>
${standalone ? '        <p class="edition">英文原文由 Anthropic 发布，本站提供非官方 AI 翻译和摘要。<a href="https://github.com/xianshulaoshi/claude-code-changelog-cn/issues">反馈翻译问题</a></p>' : ''}
${hl}
        <div class="details${open ? ' open' : ''}">
          <h3>📋 更新明细 <span class="muted">（共 ${d.entries.length} 条，按类别归组）</span></h3>
${d.groups
  .map((g) => {
    const c = GROUP_CHIP[g.key] || GROUP_CHIP.other;
    return `          <div class="group" data-cat="${escAttr(g.key)}">
            <h4><span class="chip ${c.cls}">${c.ico} ${c.label}</span><span class="muted">${g.count} 条</span></h4>
            <ul class="entries">
${g.entries.map((e) => `              <li data-text="${escAttr(e)}">${fmtText(e)}</li>`).join('\n')}
            </ul>
          </div>`;
  })
  .join('\n')}
        </div>
${relatedLinks.length ? `        <nav class="quick-nav related" aria-label="相关更新">${relatedLinks.map(l => `<a href="${escAttr(l.href)}">${esc(l.label)}</a>`).join('')}</nav>` : ''}
${pnHtml}
      </article>`;
  };

  // 线上首页只渲染最新版本完整卡片 + 近期 12 版亮点速览，体积从 5MB 降至 ~80KB，同时消除全量重复内容
  const sections = published
    ? renderSection(data[currentIdx], currentIdx)
    : data.map((d, i) => renderSection(d, i)).join('\n');

  const metaSummaryHtml = renderMetaSummaryHtml({
    latest: data[0]?.version || '',
    versionsCount: data.length,
    totalEntries,
    totalHighlights,
    generatedAt,
  });

  const heroIntroHtml = isPublishedHome
    ? `    <section class="hero-intro">
      <h1>Claude Code 更新日志中文版</h1>
      <p>最新收录 v${esc(data[0].version)}${data[0].date ? '（' + esc(data[0].date) + '）' : ''}，共 ${data[0].total} 条更新。可检索 ${data.length} 个版本，按月份或功能查找变化。本站根据 Anthropic 官方 Changelog 自动生成中文翻译与 AI 摘要，属非官方整理。</p>
      ${quickLinks.length ? `<nav class="quick-nav" aria-label="快捷入口">${quickLinks.map((l) => `<a href="${escAttr(l.href)}">${esc(l.label)}</a>`).join('')}</nav>` : ''}
    </section>\n`
    : '';

  const breadcrumbHtml = published && standalone
    ? `    <nav class="breadcrumb" aria-label="面包屑导航"><a href="../">首页</a><span>/</span><a href="../archive.html">全部版本归档</a><span>/</span><span>v${esc(data[currentIdx].version)}</span></nav>\n`
    : '';

  const recentDigestHtml = isPublishedHome && data.length > 1
    ? `    <section class="digest" aria-label="近期版本亮点速览">
      <div class="digest-head">
        <h2>近期版本亮点速览</h2>
        <a href="archive.html">查看全部 ${data.length} 个历史版本 →</a>
      </div>
${data.slice(1, 13).map((d) => `      <article class="card">
        <div class="card-head">
          <h3><a href="${versionHref(d.version)}">Claude Code <span class="ver-mono">v${esc(d.version)}</span></a></h3>
          ${d.date ? `<time class="vdate" datetime="${escAttr(d.date)}">🗓 ${esc(d.date)}</time>` : ''}
          <span class="pill">${d.total} 条明细</span>
          <a class="card-more" href="${versionHref(d.version)}">查看完整更新明细 →</a>
        </div>
${d.highlights.length ? renderHighlightsList(d.highlights) : `<p class="muted" style="margin:0">${fmtText(d.entries[0] || '查看该版本完整更新记录。')}</p>`}
      </article>`).join('\n')}
    </section>\n`
    : '';

  const topBrandHtml = published
    ? `<div class="brand"><a class="home-link" href="${escAttr(basePath)}"><span class="em">Claude Code</span> 更新日志<span class="h1-sub"> · 中文版</span></a></div>`
    : `<h1><span class="em">Claude Code</span> 更新日志<span class="h1-sub"> · 中文版</span></h1>`;

  const tocMoreHtml = published
    ? `    <div class="toc-more">
      <button type="button" id="tocExpand">展开全部 ${data.length} 个版本</button>
      <a href="${escAttr(basePath)}archive.html">全部版本归档 →</a>
    </div>`
    : '';

  const payload = {
    latest: data[0]?.version || '',
    generatedAt,
    activeIndex: published ? currentIdx : null,
    published,
    basePath,
    prevHref: published && data[currentIdx - 1] ? `${standalone ? '' : 'versions/'}${data[currentIdx - 1].version}.html` : null,
    nextHref: published && data[currentIdx + 1] ? `${standalone ? '' : 'versions/'}${data[currentIdx + 1].version}.html` : null,
    counts: { versions: data.length, entries: totalEntries, highlights: totalHighlights },
  };

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
${metadata || '<title>Claude Code 更新日志（中文版）</title>'}
${FAVICON}
<style>${SHARED_CSS}</style>
</head>
<body>
<header class="top">
  <div class="top-inner">
    ${topBrandHtml}
    <div class="spacer"></div>
    <button class="btn" id="theme" type="button" title="切换明暗主题">🌙</button>
    <div class="controls">
      <select class="sel" id="sel" title="切换版本" aria-label="切换版本">
${options}
      </select>
      <div class="search">
        <span class="icon">🔍</span>
        <input id="q" type="search" placeholder="搜索更新内容（支持全历史版本）…" autocomplete="off" aria-label="搜索更新内容">
        <button class="clear" id="qc" type="button" title="清空">✕</button>
      </div>
    </div>
    <div class="meta" id="meta">${metaSummaryHtml}</div>
  </div>
  <div class="search-info" id="searchInfo"></div>
</header>

<div class="layout">
  <aside class="sidebar" aria-label="版本导航">
    <h4>版本导航 <span class="kbd-hint">← → 切换</span></h4>
    <ol class="toc" id="toc">
${toc}
    </ol>
${tocMoreHtml}
  </aside>
  <main id="main">
    <div class="meta-body" id="metaBody">${metaSummaryHtml}</div>
${heroIntroHtml}${breadcrumbHtml}${sections}
    <div class="empty" id="empty"></div>
${recentDigestHtml}  </main>
</div>

<button class="top-btn" id="topBtn" type="button" title="回到顶部">↑</button>
${renderFooter(published, basePath)}

<script id="page-data" type="application/json">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>
<script>
(function(){
  'use strict';
  var data = {};
  try { data = JSON.parse(document.getElementById('page-data').textContent); } catch (e) {}
  var published = !!data.published;
  var basePath = data.basePath || './';
  var inVersionsDir = basePath === '../';

  /* ---------- 主题 ---------- */
  var themeBtn = document.getElementById('theme');
  function applyTheme(t){
    document.documentElement.classList.toggle('dark', t === 'dark');
    themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
    try { localStorage.setItem('ccch-theme', t); } catch (e) {}
  }
  var saved = null;
  try { saved = localStorage.getItem('ccch-theme'); } catch (e) {}
  applyTheme(saved || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  themeBtn.addEventListener('click', function(){
    applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  });

  function escH(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  var BT = String.fromCharCode(96);
  function fmt(text, query){
    var t = escH(text);
    if (query) {
      var qe = escH(query).replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
      t = t.replace(new RegExp('(' + qe + ')', 'gi'), '<mark>$1</mark>');
    }
    return t.replace(new RegExp(BT + '([^' + BT + ']+' + BT + ')', 'g'), '<code>$1</code>');
  }

  /* ---------- 兼容旧版首页 #x.y.z 书签跳转 ---------- */
  if (published && !inVersionsDir && location.hash.length > 1) {
    var hashVer = decodeURIComponent(location.hash.slice(1)).replace(/^v/i, '');
    if (/^\\d+(?:\\.\\d+)+(?:[-+][0-9A-Za-z.+-]+)?$/.test(hashVer)) {
      location.replace('versions/' + encodeURIComponent(hashVer) + '.html');
      return;
    }
  }

  /* ---------- 版本导航与分页 ---------- */
  var secs = Array.prototype.slice.call(document.querySelectorAll('.version'));
  var curSec = secs[0];
  var curVersion = curSec ? curSec.getAttribute('data-version') : (data.latest || '');
  var idx = Number.isInteger(data.activeIndex) ? data.activeIndex : 0;
  var homeTitle = document.title;
  var sel = document.getElementById('sel');
  var tocEl = document.getElementById('toc');
  var tocExpandBtn = document.getElementById('tocExpand');
  var versions = Array.from(sel.options, function(option){ return option.value; });
  var allVersionsMeta = null;
  var versionsRequest = null;

  function versionUrl(ver, query){
    var path = (inVersionsDir ? '' : 'versions/') + ver + '.html';
    var url = new URL(path, location.href);
    if (query) url.searchParams.set('q', query);
    return url.href;
  }

  function loadAllVersions(expandSidebar){
    if (!published) return Promise.resolve();
    if (allVersionsMeta) {
      if (expandSidebar) renderFullSidebar();
      return Promise.resolve(allVersionsMeta);
    }
    if (!versionsRequest) {
      versionsRequest = fetch(basePath + 'versions-index.json').then(function(r){
        if (!r.ok) throw new Error('版本索引加载失败');
        return r.json();
      }).then(function(list){
        allVersionsMeta = list;
        versions = list.map(function(item){ return item[0]; });
        populateSelect(list);
        if (expandSidebar) renderFullSidebar();
        return list;
      }).catch(function(){ return null; });
    } else if (expandSidebar) {
      versionsRequest.then(function(){ if (allVersionsMeta) renderFullSidebar(); });
    }
    return versionsRequest;
  }

  function populateSelect(list){
    if (!sel || !list || !list.length) return;
    var frag = document.createDocumentFragment();
    list.forEach(function(item){
      var opt = document.createElement('option');
      opt.value = item[0];
      opt.textContent = item[0] + '（' + item[2] + ' 条）';
      if (item[0] === curVersion) opt.selected = true;
      frag.appendChild(opt);
    });
    sel.innerHTML = '';
    sel.appendChild(frag);
  }

  function renderFullSidebar(){
    if (!tocEl || !allVersionsMeta) return;
    var frag = document.createDocumentFragment();
    allVersionsMeta.forEach(function(item){
      var v = item[0], dt = item[1], cnt = item[2];
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = (inVersionsDir ? '' : 'versions/') + v + '.html';
      a.title = dt ? (v + ' · ' + dt + ' · ' + cnt + ' 条') : (v + ' · ' + cnt + ' 条');
      if (v === curVersion) a.className = 'active';
      a.innerHTML = '<span class="toc-v">' + escH(v) + '</span><span class="toc-n">' +
        (dt ? '<span class="toc-date">' + escH(dt) + '</span>' : '') +
        '<span class="toc-cnt">' + cnt + '</span></span>';
      li.appendChild(a);
      frag.appendChild(li);
    });
    tocEl.innerHTML = '';
    tocEl.appendChild(frag);
    if (tocExpandBtn) tocExpandBtn.remove();
  }

  if (published) {
    if (tocExpandBtn) {
      tocExpandBtn.addEventListener('click', function(){
        tocExpandBtn.textContent = '加载中…';
        loadAllVersions(true);
      });
    }
    if (sel) {
      sel.addEventListener('focus', function(){ loadAllVersions(false); }, { once: true });
      sel.addEventListener('touchstart', function(){ loadAllVersions(false); }, { once: true, passive: true });
    }
  }

  function setCurrentOffline(i, pushHash){
    if (!versions.length) return;
    if (i < 0) i = 0;
    if (i > versions.length - 1) i = versions.length - 1;
    idx = i;
    secs.forEach(function(s, j){ s.classList.toggle('current', j === idx); });
    sel.value = versions[idx];
    document.querySelectorAll('.toc a').forEach(function(a, j){
      a.classList.toggle('active', j === idx);
      if (j === idx && a.scrollIntoView) { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    });
    var q = document.getElementById('q');
    if (q && q.value.trim()) run(); else scrollTop();
    if (pushHash !== false && location.hash.slice(1) !== versions[idx]) location.hash = versions[idx];
    document.title = location.hash
      ? 'v' + versions[idx] + ' · Claude Code 更新日志（中文版）'
      : homeTitle;
  }

  function goVersionPublished(ver){
    if (!ver || ver === curVersion) return;
    var q = document.getElementById('q');
    location.assign(versionUrl(ver, q ? q.value.trim() : ''));
  }

  function applyHash(){
    var v = decodeURIComponent(location.hash.slice(1));
    var i = v ? versions.indexOf(v) : 0;
    setCurrentOffline(i < 0 ? 0 : i, false);
  }

  if (!published) {
    window.addEventListener('hashchange', applyHash);
    document.querySelectorAll('.toc a').forEach(function(a, i){
      a.addEventListener('click', function(e){
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); setCurrentOffline(i);
      });
    });
    document.querySelectorAll('.pn-btn').forEach(function(b){
      b.addEventListener('click', function(){ setCurrentOffline(parseInt(b.getAttribute('data-go'), 10)); });
    });
  }

  sel.addEventListener('change', function(){
    if (published) {
      goVersionPublished(sel.value);
    } else {
      var i = versions.indexOf(sel.value);
      if (i >= 0) setCurrentOffline(i);
    }
  });

  function stepDir(delta){
    if (published) {
      var href = delta < 0 ? data.prevHref : data.nextHref;
      if (!href) return;
      var q = document.getElementById('q');
      var target = new URL(href, location.href);
      if (q && q.value.trim()) target.searchParams.set('q', q.value.trim());
      location.assign(target.href);
    } else {
      setCurrentOffline(idx + delta);
    }
  }

  /* 键盘 ← →（输入框聚焦时忽略） */
  document.addEventListener('keydown', function(e){
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') stepDir(-1);
    if (e.key === 'ArrowRight') stepDir(1);
  });

  /* ---------- 明细折叠（按钮在版本标题行） ---------- */
  secs.forEach(function(sec){
    var d = sec.querySelector('.details');
    var btn = sec.querySelector('.toggle');
    if (!d || !btn) return;
    function sync(){
      var isOpen = d.classList.contains('open');
      btn.textContent = isOpen ? '收起明细 ▴' : '展开明细 ▾';
      btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    sync();
    btn.addEventListener('click', function(){ d.classList.toggle('open'); sync(); });
  });

  /* ---------- 搜索（本版过滤 + 跨版本命中提示） ---------- */
  var input = document.getElementById('q');
  var clearBtn = document.getElementById('qc');
  var info = document.getElementById('searchInfo');
  var empty = document.getElementById('empty');
  var timer = null;
  var searchIndex = null;
  var searchIndexRequest = null;
  var searchIndexFailed = false;

  function loadSearchIndex(){
    if (searchIndexRequest) return;
    searchIndexRequest = fetch(basePath + 'search-index.json').then(function(response){
      if (!response.ok) throw new Error('搜索索引加载失败');
      return response.json();
    }).then(function(index){ searchIndex = index; }, function(){ searchIndexFailed = true; }).then(run);
  }

  function hitsIn(sec, lq){
    var ver = (sec.getAttribute('data-version') || '').toLowerCase();
    if (ver.indexOf(lq) !== -1) return sec.querySelectorAll('.entries li').length;
    var n = 0;
    sec.querySelectorAll('.entries li').forEach(function(li){
      var raw = li.getAttribute('data-text') || '';
      if (raw.toLowerCase().indexOf(lq) !== -1) n++;
    });
    return n;
  }

  function run(){
    var query = input.value.trim();
    if (published) {
      var url = new URL(location.href);
      if ((url.searchParams.get('q') || '') !== query) {
        if (query) url.searchParams.set('q', query);
        else url.searchParams.delete('q');
        history.replaceState(null, '', url.href);
      }
    }
    clearBtn.style.display = query ? 'block' : 'none';
    document.body.classList.toggle('searching', !!query);
    empty.classList.remove('empty-on');
    if (!query) {
      secs.forEach(function(sec){
        sec.querySelectorAll('.entries li').forEach(function(li){
          li.classList.remove('hit'); li.style.display = '';
          li.innerHTML = fmt(li.getAttribute('data-text') || li.textContent, '');
        });
        sec.querySelectorAll('.hl-text').forEach(function(el){
          el.innerHTML = fmt(el.getAttribute('data-text') || el.textContent, '');
        });
      });
      info.textContent = '';
      return;
    }
    var lq = query.toLowerCase();
    var cur = published ? secs[0] : secs[idx];
    var curVer = (cur.getAttribute('data-version') || '').toLowerCase();
    var verMatch = curVer.indexOf(lq) !== -1;
    var hits = 0;
    cur.querySelectorAll('.entries li').forEach(function(li){
      var raw = li.getAttribute('data-text') || '';
      var hit = verMatch || raw.toLowerCase().indexOf(lq) !== -1;
      li.classList.toggle('hit', hit);
      li.style.display = hit ? '' : 'none';
      if (hit) { li.innerHTML = fmt(raw, verMatch ? '' : query); hits++; }
    });
    cur.querySelectorAll('.hl-text').forEach(function(el){
      var raw = el.getAttribute('data-text') || '';
      var hit = verMatch || raw.toLowerCase().indexOf(lq) !== -1;
      el.innerHTML = fmt(raw, hit && !verMatch ? query : '');
    });

    info.textContent = '';
    while (info.firstChild) info.removeChild(info.firstChild);
    function txt(t){ var s = document.createElement('span'); s.textContent = t; return s; }

    if (published && !searchIndex) loadSearchIndex();
    var searchVersions = published && searchIndex ? Object.keys(searchIndex) : versions;
    var all = searchVersions.map(function(version, i){
      var isCur = version === curVersion;
      var n = hits;
      if (!isCur) {
        if (published) {
          var entries = searchIndex && searchIndex[version] || [];
          n = version.toLowerCase().indexOf(lq) !== -1 ? entries.length
            : entries.filter(function(entry){ return entry.indexOf(lq) !== -1; }).length;
        } else {
          n = hitsIn(secs[i], lq);
        }
      }
      return { i: i, v: version, n: n, isCur: isCur };
    });
    var show = all.filter(function(a){ return a.n > 0 || a.isCur; });
    var CAP = 15;
    var list = show.slice(0, CAP);
    var rest = show.length - list.length;
    var curInList = list.some(function(a){ return a.isCur; });
    var curItem = all.find(function(a){ return a.isCur; });
    if (!curInList && curItem) { list.push(curItem); rest = Math.max(0, rest - 1); }

    if (!show.length) {
      info.textContent = '没有匹配 “' + query + '” 的内容';
    } else {
      var hitVers = show.filter(function(a){ return a.n > 0; }).length;
      info.appendChild(txt(hitVers + ' 个版本命中，当前：'));
      list.forEach(function(a){
        var b = document.createElement('button');
        b.className = 'chip-btn' + (a.isCur ? ' active' : '');
        b.type = 'button';
        b.textContent = a.v + (a.n ? ' · ' + a.n + ' 条' : ' · 0 条');
        if (a.isCur) b.title = '当前版本';
        b.addEventListener('click', function(){
          if (published) goVersionPublished(a.v);
          else setCurrentOffline(a.i);
        });
        info.appendChild(b);
      });
      if (rest > 0) info.appendChild(txt('…另有 ' + rest + ' 个版本'));
    }
    if (published && !searchIndex) info.appendChild(txt(searchIndexFailed ? '（其他版本暂无法搜索）' : '（正在搜索其他版本…）'));
    if (!hits) {
      empty.textContent = show.length > 1 ? '本版没有匹配，点击上方其他版本的标签切换' : '没有匹配 “' + query + '” 的内容';
      empty.classList.add('empty-on');
    }
  }
  input.addEventListener('input', function(){
    clearTimeout(timer); timer = setTimeout(run, 140);
  });
  input.addEventListener('keydown', function(e){
    if (e.key === 'Enter') { clearTimeout(timer); run(); }
  });
  clearBtn.addEventListener('click', function(){
    input.value = ''; run(); input.focus();
  });

  /* ---------- 回到顶部 ---------- */
  var topBtn = document.getElementById('topBtn');
  window.addEventListener('scroll', function(){
    topBtn.classList.toggle('show', window.scrollY > 600);
  }, { passive: true });
  topBtn.addEventListener('click', function(){
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  function scrollTop(){
    try { window.scrollTo({ top: 0, behavior: 'instant' }); }
    catch (e) { window.scrollTo(0, 0); }
  }

  /* ---------- 移动端：下滚收起吸顶栏，上滚即现 ---------- */
  var topBar = document.querySelector('.top');
  var lastY = window.scrollY, hideTick = false;
  window.addEventListener('scroll', function(){
    if (hideTick) return;
    hideTick = true;
    requestAnimationFrame(function(){
      hideTick = false;
      var y = window.scrollY;
      var qActive = document.activeElement === input || document.body.classList.contains('searching');
      if (y < 90 || qActive) topBar.classList.remove('hide');
      else if (y > lastY + 6) topBar.classList.add('hide');
      else if (y < lastY - 6) topBar.classList.remove('hide');
      lastY = y;
    });
  }, { passive: true });

  /* ---------- 移动端：左右滑动切换版本 ---------- */
  var tx = null, ty = 0, tt = 0;
  document.addEventListener('touchstart', function(e){
    if (e.touches.length !== 1) { tx = null; return; }
    var t = e.target;
    if (t && t.closest && t.closest('input,select,textarea,button,a,.search-info')) { tx = null; return; }
    tx = e.touches[0].clientX; ty = e.touches[0].clientY; tt = Date.now();
  }, { passive: true });
  document.addEventListener('touchend', function(e){
    if (tx == null) return;
    var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    tx = null;
    if (Date.now() - tt < 800 && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      stepDir(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  /* ---------- PV 统计 ---------- */
  var pvEl = document.getElementById('pv');
  if (pvEl) {
    fetch(pvEl.getAttribute('data-ep'))
      .then(function(r){ return r.json(); })
      .then(function(d){
        if (d && d.pv > 0) pvEl.textContent = '👁 本页已被访问 ' + d.pv + ' 次';
      })
      .catch(function(){ pvEl.remove(); });
  }

  /* 初始化 */
  if (published) {
    var initQ = new URL(location.href).searchParams.get('q') || '';
    if (initQ) {
      input.value = initQ;
      run();
    }
  } else {
    applyHash();
  }
})();
</script>
</body>
</html>
`;
}

/** 渲染归档页 / 月度汇总页 / 功能专题页等聚合页面（与主站共用样式和暗黑模式） */
export function renderCollectionPage({
  metadata,
  heading,
  lead,
  breadcrumbs = [],
  quickLinks = [],
  bodyHtml,
  basePath = './',
  summaryText = '',
}) {
  const crumbHtml = breadcrumbs.length
    ? `<nav class="breadcrumb" aria-label="面包屑导航">${breadcrumbs.map((b, idx) =>
        idx === breadcrumbs.length - 1
          ? `<span>${esc(b.label)}</span>`
          : `<a href="${escAttr(b.href)}">${esc(b.label)}</a><span>/</span>`
      ).join('')}</nav>`
    : '';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
${metadata}
${FAVICON}
<style>${SHARED_CSS}</style>
</head>
<body>
<header class="top">
  <div class="top-inner">
    <div class="brand"><a class="home-link" href="${escAttr(basePath)}"><span class="em">Claude Code</span> 更新日志<span class="h1-sub"> · 中文版</span></a></div>
    <div class="spacer"></div>
    <a class="btn" href="${escAttr(basePath)}">最新版本</a>
    <a class="btn" href="${escAttr(basePath)}archive.html">版本归档</a>
    <button class="btn" id="theme" type="button" title="切换明暗主题">🌙</button>
    ${summaryText ? `<div class="meta">${esc(summaryText)}</div>` : ''}
  </div>
</header>

<div class="layout-single">
  <main>
    ${crumbHtml}
    <section class="hero-intro">
      <h1>${esc(heading)}</h1>
      <p>${esc(lead)}</p>
      ${quickLinks.length ? `<nav class="quick-nav" aria-label="相关导航">${quickLinks.map((l) => `<a href="${escAttr(l.href)}">${esc(l.label)}</a>`).join('')}</nav>` : ''}
    </section>
${bodyHtml}
  </main>
</div>

<button class="top-btn" id="topBtn" type="button" title="回到顶部">↑</button>
${renderFooter(true, basePath)}

<script>
(function(){
  'use strict';
  var themeBtn = document.getElementById('theme');
  function applyTheme(t){
    document.documentElement.classList.toggle('dark', t === 'dark');
    if (themeBtn) themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
    try { localStorage.setItem('ccch-theme', t); } catch (e) {}
  }
  var saved = null;
  try { saved = localStorage.getItem('ccch-theme'); } catch (e) {}
  applyTheme(saved || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  if (themeBtn) themeBtn.addEventListener('click', function(){
    applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  });
  var topBtn = document.getElementById('topBtn');
  if (topBtn) {
    window.addEventListener('scroll', function(){ topBtn.classList.toggle('show', window.scrollY > 600); }, { passive: true });
    topBtn.addEventListener('click', function(){ window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }
  var pvEl = document.getElementById('pv');
  if (pvEl) {
    fetch(pvEl.getAttribute('data-ep')).then(function(r){ return r.json(); })
      .then(function(d){ if (d && d.pv > 0) pvEl.textContent = '👁 本页已被访问 ' + d.pv + ' 次'; })
      .catch(function(){ pvEl.remove(); });
  }
})();
</script>
</body>
</html>
`;
}
