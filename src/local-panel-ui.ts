/** Static local UI. Credentials and all machine-specific values arrive at runtime. */
export function renderLocalPanel(): string {
  return String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>WebCodex · 文件与会话</title>
<style>
:root{
  color-scheme:light;
  --bg:#f4f6fb;
  --surface:#ffffff;
  --surface-2:#f8fafd;
  --ink:#0f172a;
  --ink-2:#334155;
  --muted:#64748b;
  --line:rgba(15,23,42,.08);
  --line-soft:rgba(15,23,42,.055);
  --border:rgba(15,23,42,.13);
  --border-hover:rgba(15,23,42,.24);
  --accent:#2563eb;
  --accent-hover:#1d4ed8;
  --accent-soft:#eff6ff;
  --accent-border:#bfdbfe;
  --accent-ring:rgba(37,99,235,.16);
  --ok-ink:#047857;
  --ok-bg:#ecfdf5;
  --ok-line:#a7f3d0;
  --violet-ink:#6d28d9;
  --violet-bg:#f5f3ff;
  --warn-ink:#b45309;
  --warn-bg:#fffbeb;
  --warn-line:#fde68a;
  --err-ink:#be123c;
  --err-bg:#fff1f2;
  --err-line:#fecdd3;
  --radius:12px;
  --radius-sm:8px;
  --ease:cubic-bezier(.22,1,.36,1);
  --shadow:0 1px 2px rgba(15,23,42,.04),0 4px 16px -4px rgba(15,23,42,.05);
  --shadow-sm:0 1px 2px rgba(15,23,42,.04);
  font-family:"Inter",system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  font-size:13.5px;
  line-height:1.55;
  color:var(--ink);
  background:var(--bg);
  -webkit-font-smoothing:antialiased;
}
*{box-sizing:border-box}
body{margin:0}
button,input,select,textarea{font:inherit}
button,select{cursor:pointer}
svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
button{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--ink);height:34px;padding:0 13px;font-size:13px;font-weight:540;line-height:1;white-space:nowrap;box-shadow:var(--shadow-sm);transition:background-color .16s var(--ease),border-color .16s var(--ease),color .16s var(--ease),box-shadow .16s var(--ease),transform .12s var(--ease)}
button:hover:not(:disabled){background:#f8fafc;border-color:var(--border-hover);box-shadow:0 2px 6px rgba(15,23,42,.06)}
button:active:not(:disabled){transform:translateY(.5px)}
button:disabled,select:disabled,input:disabled{cursor:not-allowed;opacity:.48}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff;box-shadow:0 1px 2px rgba(37,99,235,.22),inset 0 1px 0 rgba(255,255,255,.18)}
button.primary:hover:not(:disabled){background:var(--accent-hover);border-color:var(--accent-hover);box-shadow:0 4px 12px -2px rgba(37,99,235,.36)}
button.small{height:30px;padding:0 11px;font-size:12.5px}
button.link{border:0;height:auto;padding:0;color:var(--accent);background:none;text-align:left;white-space:normal;overflow-wrap:anywhere;font-weight:560;box-shadow:none}
button.link:hover:not(:disabled){background:none;color:var(--accent-hover);text-decoration:underline;box-shadow:none}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
.nav-back{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--ink-2);height:30px;padding:0 11px;font-size:12.5px;font-weight:520;text-decoration:none;box-shadow:var(--shadow-sm);transition:background-color .16s var(--ease),border-color .16s var(--ease),color .16s var(--ease)}
.nav-back:hover{background:#f8fafc;color:var(--ink);border-color:var(--border-hover);text-decoration:none}
input,select,textarea{border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--ink);padding:7px 11px;min-height:34px;font-size:13px;max-width:100%;box-shadow:inset 0 1px 1px rgba(15,23,42,.02);transition:border-color .16s var(--ease),box-shadow .16s var(--ease)}
input:hover:not(:disabled),select:hover:not(:disabled),textarea:hover:not(:disabled){border-color:var(--border-hover)}
input:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring);outline:none}
input[readonly],textarea[readonly]{background:var(--surface-2);color:var(--ink-2)}
input:focus-visible,select:focus-visible,button:focus-visible,textarea:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
textarea{resize:vertical;width:100%}
[hidden]{display:none!important}

.topbar{position:sticky;top:0;z-index:4;min-height:56px;background:rgba(255,255,255,.86);backdrop-filter:blur(12px);border-bottom:1px solid var(--line);padding:9px 28px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:11px}
.mark{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--accent);color:#fff;font-size:14.5px;font-weight:700;flex-shrink:0;box-shadow:0 2px 8px rgba(37,99,235,.26),inset 0 1px 0 rgba(255,255,255,.22)}
.topbar h1{font-size:15.5px;font-weight:660;margin:0;color:var(--ink);letter-spacing:-.015em}
.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

.shell{max-width:1200px;margin:0 auto;padding:22px 28px 40px}
.badge,.pill{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;background:#f1f5f9;border:1px solid rgba(15,23,42,.08);color:var(--ink-2);font-size:12px;font-weight:550;white-space:nowrap;line-height:1.35}
.badge[data-state="ok"],.pill[data-state="ok"]{background:var(--ok-bg);border-color:var(--ok-line);color:var(--ok-ink)}
.badge[data-state="warning"],.pill[data-state="warning"]{background:var(--warn-bg);border-color:var(--warn-line);color:var(--warn-ink)}
.badge[data-state="error"],.pill[data-state="error"]{background:var(--err-bg);border-color:var(--err-line);color:var(--err-ink)}
.pill[data-state="info"]{background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-hover)}

.notice{border:1px solid var(--accent-border);background:var(--accent-soft);padding:11px 15px;border-radius:10px;margin-bottom:18px;color:#1e40af;font-size:13px;overflow-wrap:anywhere;box-shadow:var(--shadow-sm)}
.notice[data-state="ok"]{border-color:var(--ok-line);background:var(--ok-bg);color:var(--ok-ink)}
.notice[data-state="error"]{border-color:var(--err-line);background:var(--err-bg);color:var(--err-ink)}
.muted{color:var(--muted);font-size:12.5px}

.grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}
.card{border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow);overflow:hidden;margin-bottom:18px}
.grid>.card{margin-bottom:0}
.card-head{display:flex;justify-content:space-between;align-items:center;padding:13px 18px;border-bottom:1px solid var(--line-soft);background:var(--surface);gap:12px}
.card-head h2{font-size:14px;font-weight:630;margin:0;color:var(--ink);display:flex;align-items:center;gap:9px}
.card-body{padding:18px}
.section-gap{margin-top:18px}

.icon-chip{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;flex-shrink:0;background:var(--accent-soft);color:var(--accent)}
.icon-chip.green{background:var(--ok-bg);color:var(--ok-ink)}
.icon-chip.violet{background:var(--violet-bg);color:var(--violet-ink)}
.icon-chip.amber{background:var(--warn-bg);color:var(--warn-ink)}

.facts{display:grid;grid-template-columns:88px minmax(0,1fr);gap:9px 14px;margin:0;font-size:13px}
.facts dt{color:var(--muted);font-weight:500}
.facts dd{margin:0;color:var(--ink);overflow-wrap:anywhere}
.mono{font-family:ui-monospace,"Cascadia Mono",SFMono-Regular,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}

.table-wrap{overflow:auto}
table{width:100%;border-collapse:collapse;text-align:left;font-size:13px;font-variant-numeric:tabular-nums}
th{color:var(--muted);font-weight:580;font-size:12px;white-space:nowrap;background:var(--surface-2);border-bottom:1px solid var(--line-soft)}
th,td{padding:10px 16px;border-bottom:1px solid var(--line-soft);vertical-align:middle}
tbody tr{transition:background-color .14s var(--ease)}
tbody tr:hover{background:#f8fafd}
tbody tr:last-child td{border-bottom:0}
td{overflow-wrap:anywhere}
td small{display:block;color:var(--muted);margin-top:2px;font-size:11.5px}
.empty{padding:24px 18px;margin:0;text-align:center;color:var(--muted);font-size:13px}

.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:11px 18px;background:var(--surface-2);border-bottom:1px solid var(--line-soft)}
.toolbar label{font-size:12px;font-weight:560;color:var(--ink-2)}
.toolbar select{min-width:104px;max-width:210px;height:31px;min-height:31px;padding:4px 9px;font-size:12.5px}
.path-form{display:flex;align-items:center;gap:7px;flex:1;min-width:220px}
.path-form input{flex:1;min-width:120px;height:31px;min-height:31px;padding:5px 10px}

.file-layout{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(300px,1fr)}
.file-list{min-height:132px;max-height:420px;overflow:auto}
.file-detail{background:var(--surface-2);border-left:1px solid var(--line-soft);padding:18px}
.file-detail h3{font-size:14px;font-weight:630;margin:0 0 10px;color:var(--ink);overflow-wrap:anywhere}
.file-detail .facts{grid-template-columns:64px minmax(0,1fr);font-size:12.5px}
.field-label{display:block;color:var(--ink-2);font-size:12px;font-weight:580;margin:13px 0 5px}
.attachment-note{font-size:12px;color:var(--ink-2);border-top:1px solid var(--line-soft);margin-top:14px;padding-top:11px;line-height:1.55}
.footnote{margin:10px 0 0;font-size:12px;color:var(--muted);line-height:1.5;overflow-wrap:anywhere}
.feedback{font-size:12.5px;color:var(--ok-ink);margin:9px 0 0;overflow-wrap:anywhere}
.feedback:empty{display:none}
.feedback.card-body{margin:0;padding:10px 18px;border-top:1px solid var(--line-soft);background:var(--surface-2)}
.feedback[data-state="error"]{color:var(--err-ink)}
.verify-actions{display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap}

.session-list{list-style:none;padding:0;margin:0}
.session-list li{padding:12px 18px;border-bottom:1px solid var(--line-soft);display:grid;gap:4px;transition:background-color .14s var(--ease)}
.session-list li:hover{background:var(--surface-2)}
.session-list li:last-child{border-bottom:0}
.session-title{font-weight:600;color:var(--ink);overflow-wrap:anywhere}
.session-meta{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
.tight{margin:0}
.log-output{white-space:pre-wrap;max-height:240px;overflow:auto;margin:8px 0 0;padding:12px 14px;border-radius:var(--radius-sm);border:1px solid var(--line);background:var(--surface-2);color:var(--ink)}
.footer{margin-top:6px;color:var(--muted);font-size:12px;text-align:right;font-variant-numeric:tabular-nums}

@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media(max-width:900px){
  .grid,.file-layout{grid-template-columns:1fr}
  .file-detail{border-left:0;border-top:1px solid var(--line-soft)}
  .shell{padding:16px}
  .topbar{padding:9px 16px}
  .path-form{flex-basis:100%}
}
@media(max-width:560px){
  .facts{grid-template-columns:76px minmax(0,1fr)}
  .path-form{flex-wrap:wrap}
  .path-form input{min-width:100%;order:-1}
}
</style>
</head>
<body>
<header class="topbar">
  <div class="brand">
    <div class="mark" aria-hidden="true">W</div>
    <h1>文件与会话</h1>
    <a id="back-admin" class="nav-back" href="/" hidden>← 返回控制中心</a>
  </div>
  <div class="actions">
    <span class="badge">只读</span>
    <span id="connection" class="badge" aria-live="polite">等待连接</span>
    <button id="refresh" class="primary small" type="button">刷新状态</button>
  </div>
</header>
<main class="shell">
  <div id="notice" class="notice" role="status" aria-live="polite">正在连接本机服务…</div>
  <div class="grid">
    <section class="card" aria-labelledby="device-heading">
      <div class="card-head"><h2 id="device-heading"><span class="icon-chip violet" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg></span>当前设备</h2><span id="version" class="badge">版本 —</span></div>
      <div class="card-body">
        <dl class="facts">
          <dt>设备名称</dt><dd id="device-name">—</dd>
          <dt>设备 ID</dt><dd id="device-id" class="mono">—</dd>
          <dt>执行权限</dt><dd id="execution-mode">—</dd>
          <dt>配置文件</dt><dd id="config-path" class="mono">—</dd>
        </dl>
      </div>
    </section>
    <section class="card" aria-labelledby="tunnel-heading">
      <div class="card-head"><h2 id="tunnel-heading"><span class="icon-chip green" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m10 13 4-4M8 15l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 3 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 1)"/></svg></span>官方 MCP 隧道</h2><span id="tunnel-health" class="badge">尚未检查</span></div>
      <div class="card-body">
        <dl class="facts">
          <dt>启动阶段</dt><dd id="tunnel-phase">—</dd>
          <dt>健康状态</dt><dd id="tunnel-state">—</dd>
          <dt>传输响应</dt><dd id="tunnel-calls">—</dd>
          <dt>只读验证</dt><dd id="verification-status">点击下方按钮开始</dd>
        </dl>
        <p id="tunnel-note" class="footnote">以实际调用结果为准。</p>
        <div class="verify-actions"><button id="copy-verification" class="small" type="button">复制只读测试</button></div>
        <textarea id="verification-request" class="mono section-gap" rows="3" readonly hidden aria-label="只读连接测试语句"></textarea>
        <p id="verification-note" class="footnote">粘贴到 ChatGPT 对话，核对设备、版本与工作区。</p>
      </div>
    </section>
  </div>

  <section class="card section-gap" aria-labelledby="workspace-heading">
    <div class="card-head"><h2 id="workspace-heading"><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg></span>工作区</h2><span id="workspace-count" class="badge">0 个</span></div>
    <div class="table-wrap"><table><thead><tr><th>名称 / ID</th><th>本机目录</th><th>权限</th><th>状态</th></tr></thead><tbody id="workspace-rows"></tbody></table></div>
    <p id="workspace-empty" class="empty">等待工作区信息</p>
  </section>

  <section class="card" aria-labelledby="files-heading">
    <div class="card-head"><h2 id="files-heading"><span class="icon-chip amber" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6M8 13h8m-8 4h5"/></svg></span>原文件浏览</h2><button id="files-refresh" class="small" type="button" disabled>刷新目录</button></div>
    <div class="toolbar">
      <label for="workspace">工作区</label>
      <select id="workspace" disabled aria-label="选择工作区"></select>
      <form id="path-form" class="path-form">
        <button id="parent" class="small" type="button" disabled>上一级</button>
        <input id="directory" value="" placeholder="相对路径（留空为根目录）" aria-label="工作区内的相对路径" autocomplete="off" spellcheck="false" disabled>
        <button id="browse" class="small" type="submit" disabled>打开目录</button>
        <button id="inspect-path" class="small" type="button" disabled>查看文件</button>
      </form>
    </div>
    <div class="file-layout">
      <div>
        <div class="file-list">
          <table><thead><tr><th>名称</th><th>类型</th><th>大小</th></tr></thead><tbody id="file-rows"></tbody></table>
          <p id="file-empty" class="empty">选择可用工作区后浏览文件</p>
        </div>
        <p id="files-feedback" class="feedback card-body" aria-live="polite"></p>
      </div>
      <aside class="file-detail">
        <h3 id="file-name">文件信息</h3>
        <p id="file-placeholder" class="muted tight">选择文件查看元信息。</p>
        <div id="file-info" hidden>
          <dl class="facts">
            <dt>大小</dt><dd id="file-size">—</dd>
            <dt>格式</dt><dd id="file-mime">—</dd>
            <dt>SHA-256</dt><dd id="file-hash" class="mono">—</dd>
          </dl>
          <label class="field-label" for="file-absolute">完整路径</label>
          <textarea id="file-absolute" class="mono" rows="3" readonly spellcheck="false"></textarea>
          <div class="actions section-gap">
            <button id="copy-path" class="small primary" type="button" disabled>复制完整路径</button>
            <button id="reveal" class="small" type="button" disabled>打开所在目录</button>
          </div>
        </div>
        <p id="file-feedback" class="feedback" aria-live="polite"></p>
        <div class="attachment-note">此面板不会自动上传；请在 ChatGPT 网页点击附件按钮并粘贴完整路径选择原文件。</div>
      </aside>
    </div>
  </section>

  <div class="grid">
    <section class="card" aria-labelledby="jobs-heading">
      <div class="card-head"><h2 id="jobs-heading"><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 7 5 5-5 5m9 0h7"/></svg></span>作业记录</h2><span id="job-count" class="badge">0 项</span></div>
      <div class="toolbar">
        <label for="job-workspace">工作区</label>
        <select id="job-workspace" aria-label="筛选作业工作区"></select>
        <label for="job-status">状态</label>
        <select id="job-status"><option value="all">全部</option><option value="failed">失败或超时</option></select>
        <button id="jobs-refresh" class="small" type="button">刷新</button>
        <button id="jobs-previous" class="small" type="button" disabled>上一页</button>
        <button id="jobs-next" class="small" type="button" disabled>下一页</button>
      </div>
      <div class="table-wrap"><table><thead><tr><th>作业 / 程序</th><th>工作区</th><th>状态</th><th>退出码</th></tr></thead><tbody id="job-rows"></tbody></table></div>
      <p id="job-empty" class="empty">暂无作业记录</p>
      <div id="job-output-box" class="card-body" hidden>
        <p id="job-output-title" class="muted tight"></p>
        <pre id="job-output" class="mono log-output"></pre>
      </div>
      <p id="job-feedback" class="feedback card-body" aria-live="polite"></p>
    </section>

    <section class="card" aria-labelledby="codex-heading">
      <div class="card-head"><h2 id="codex-heading"><span class="icon-chip violet" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-7M3 3v6h6m3-2v5l3 2"/></svg></span>Codex 会话</h2><div class="actions"><button id="sessions-refresh" class="small" type="button" disabled>刷新列表</button><button id="sessions-next" class="small" type="button" hidden disabled>下一页</button></div></div>
      <ul id="session-rows" class="session-list"></ul>
      <p id="session-empty" class="empty">等待会话索引</p>
      <div id="handoff-preview" class="card-body" hidden>
        <label for="handoff-request" class="field-label">接续请求（粘贴到 ChatGPT 对话）</label>
        <textarea id="handoff-request" class="mono" rows="5" readonly></textarea>
      </div>
      <p id="session-feedback" class="feedback card-body" aria-live="polite"></p>
    </section>
  </div>

  <section class="card section-gap" aria-labelledby="diagnostics-heading">
    <div class="card-head"><h2 id="diagnostics-heading"><span class="icon-chip green" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg></span>诊断摘要</h2><span id="diagnostics-state" class="badge">尚未检查</span></div>
    <div class="table-wrap"><table><thead><tr><th>时间</th><th>方法 / 工具</th><th>结果</th><th>阶段 / 错误代码</th></tr></thead><tbody id="diagnostic-rows"></tbody></table></div>
    <p id="diagnostic-empty" class="empty">暂无诊断记录</p>
  </section>
  <footer class="footer"><span id="updated">尚未刷新</span></footer>
</main>
<script>
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const storageKey = 'webcodex.local-panel.token.v1';
  const state = { token: '', deviceId: '', workspace: '', path: '', file: null, statusRevision: 0, filesRevision: 0, infoRevision: 0, sessionsRevision: 0, jobRevision: 0, verificationStartedAt: 0, diagnostics: {}, jobListRevision: 0, jobOffset: 0, nextJobOffset: null, codexEnabled: false, nextSessionCursor: '' };
  const text = (value, fallback = '—') => typeof value === 'string' && value.length ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : fallback;
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const list = value => Array.isArray(value) ? value : [];
  const put = (id, value) => { $(id).textContent = text(value); };
  const make = (tag, value, className) => { const result = document.createElement(tag); if (value !== undefined) result.textContent = text(value, ''); if (className) result.className = className; return result; };
  const pill = (value, kind = '') => { const node = make('span', value, 'pill'); if (kind) node.dataset.state = kind; return node; };
  const message = (id, value, error = false) => { const node = $(id); node.textContent = value === '' ? '' : text(value, ''); node.dataset.state = error ? 'error' : 'ok'; };
  const clear = id => $(id).replaceChildren();
  const issue = (message, code) => Object.assign(new Error(message), { panelMessage: true, code });
  const explain = error => error && error.panelMessage === true ? error.message : '无法连接本机服务，请确认服务运行后重试。';
  const bytes = value => {
    if (!Number.isSafeInteger(value) || value < 0) return '—';
    if (value < 1024) return value + ' B';
    const unit = value >= 1073741824 ? 1073741824 : value >= 1048576 ? 1048576 : 1024;
    return (value / unit).toFixed(1) + (unit === 1073741824 ? ' GiB' : unit === 1048576 ? ' MiB' : ' KiB');
  };
  const labels = { available: '可用', disabled: '已禁用', missing: '目录不存在', inaccessible: '无法访问', blocked: '访问受限', identity_mismatch: '目录身份变化', restart_required: '需要重启服务', queued: '排队中', running: '运行中', succeeded: '已成功', completed: '已完成', failed: '失败', cancelled: '已取消', timed_out: '已超时', unknown: '状态未知', checking: '检查配置', doctor: '检查客户端', starting: '正在启动', validated: '配置已验证', stopped: '已停止', connected_waiting_calls: '隧道在线，等待 ChatGPT 首次调用', connected_no_tool_calls: '隧道在线，等待 ChatGPT 首次调用', connected_tools_called: '隧道在线，已有传输响应', connected: '已连接', poll_not_fresh: '等待有效轮询', rate_limited: '健康检查限流（429）', mcp_not_ready: '本机 MCP 未就绪', authentication_or_permission: '认证或权限失败', network_timeout: '网络超时', local_unhealthy: '本机健康检查未通过', diagnostics_unavailable: '诊断暂不可用', not_running: '未运行', received: '已接收', responded: '已响应', rejected: '已拒绝', unconfirmed: '结果未确认', response_sent: '响应已发送' };
  const label = value => Object.hasOwn(labels, value) ? labels[value] : text(value);
  const cells = (target, values) => { const row = make('tr'); for (const value of values) { const cell = make('td'); if (value && typeof value === 'object') cell.append(value); else cell.textContent = text(value); row.append(cell); } $(target).append(row); return row; };
  const titleCell = (title, detail) => { const node = make('div', title); if (detail) node.append(make('small', detail, 'mono')); return node; };
  if (location.pathname === '/files') $('back-admin').hidden = false;
  function forgetToken() {
    state.token = ''; try { sessionStorage.removeItem(storageKey); } catch {}
    state.file = null; $('copy-path').disabled = true; $('reveal').disabled = true;
    message('connection', '需要重新连接', true);
    message('notice', '凭据已失效，请通过本机启动命令重新打开面板链接。', true);
  }
  async function api(route, body) {
    if (!state.token) throw issue('请通过本机启动命令打开带临时凭据的面板链接。');
    const url = new URL(route, location.origin);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/') || url.username || url.password || url.hash) throw issue('请求地址不属于当前本机面板。');
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url.href, { method: body === undefined ? 'GET' : 'POST', mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + state.token, Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      if (response.status === 401) { forgetToken(); throw issue('凭据已失效，请从本机重新打开面板。'); }
      if (!response.ok) {
        if (['/api/files', '/api/file-info', '/api/reveal'].includes(url.pathname)) {
          const known = {
            INVALID_ARGUMENT: '请输入工作区内的相对路径（不含盘符或上级目录）。',
            WORKSPACE_NOT_FOUND: '所选工作区不存在，请刷新状态。',
            WORKSPACE_DISABLED: '此工作区已停用。',
            WORKSPACE_UNAVAILABLE: '工作区目录不可用，请确认磁盘或网络目录已连接后刷新。',
            WORKSPACE_RESTART_REQUIRED: '工作区目录身份已变化，请重载面板后重试。',
            WORKSPACE_IDENTITY_MISMATCH: '工作区目录与登记身份不一致，请刷新配置。',
            PATH_DENIED: '路径不受支持或属于受保护目录。',
            NOT_FOUND: '文件或目录不存在，请刷新后重试。',
            NOT_DIRECTORY: '路径中的某一项不是目录。',
            ACCESS_DENIED: '当前操作系统账户无权访问此路径。',
            FILE_CHANGED: '文件在读取期间发生变化，请重新选择。',
            FILE_BUSY: '文件正被占用，请稍后重试。',
            REVEAL_UNAVAILABLE: '无法打开文件管理器，请复制完整路径手动打开。',
            PANEL_BUSY: '本机正在处理其他请求，请稍后重试。'
          };
          let code; try { code = object(object(await response.json()).error).code; } catch {}
          if (typeof code === 'string' && Object.hasOwn(known, code)) throw issue(known[code], code);
        }
        if (url.pathname === '/api/codex/sessions') {
          const known = { HISTORY_INDEX_CHANGED: '会话索引已更新，请点击“刷新列表”重新加载。',
            INVALID_CURSOR: '会话分页已失效，请点击“刷新列表”重新加载。',
            CODEX_SESSIONS_DISABLED: '本机未启用 Codex 会话读取。',
            HISTORY_PATH_DENIED: 'Codex 会话目录不可读取，请检查访问权限。',
            NOT_FOUND: 'Codex 会话目录已不存在，请检查配置路径。',
            HISTORY_SCAN_LIMIT: '会话索引扫描达到本机预算，请检查扫描配置。',
            PANEL_BUSY: '本机正在处理其他请求，请稍后重试。' };
          let code; try { code = object(object(await response.json()).error).code; } catch {}
          if (typeof code === 'string' && Object.hasOwn(known, code)) throw issue(known[code], code);
        }
        throw issue(response.status === 403 ? '本机访问策略拒绝了此操作。' : response.status === 404 ? '目标不存在，请刷新后重试。' : '本机服务暂时无法完成操作，请重试。');
      }
      const result = await response.json();
      if (!state.token) throw issue('凭据已失效，请从本机重新打开面板。');
      if (object(result).ok === false) throw issue('本机服务未完成操作，请刷新后重试。');
      return object(result);
    } catch (error) {
      if (controller.signal.aborted) throw issue('请求超时，请确认服务状态后重试。');
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function resetFile() {
    state.infoRevision++; state.file = null; $('file-info').hidden = true; $('file-placeholder').hidden = false;
    $('copy-path').disabled = true; $('reveal').disabled = true; $('file-absolute').value = '';
    put('file-name', '文件信息'); message('file-feedback', '');
  }
  function renderWorkspaces(workspaces) {
    clear('workspace-rows'); clear('workspace');
    const rows = list(workspaces).slice(0, 500);
    let chosen = '';
    for (const entry of rows) {
      const workspace = object(entry); const id = text(workspace.workspace_id ?? workspace.id, ''); if (!id) continue;
      const health = object(workspace.health); const healthState = health.status ?? workspace.status ?? (workspace.enabled === false ? 'disabled' : undefined);
      const permitted = workspace.enabled !== false && health.available !== false && !['disabled','missing','inaccessible','blocked','identity_mismatch','restart_required'].includes(healthState);
      const readOnly = workspace.read_only ?? workspace.readOnly;
      const permission = readOnly === true ? pill('只读', 'info') : readOnly === false ? pill('读写', 'ok') : pill('未知');
      const healthBadge = pill(label(healthState), permitted ? 'ok' : healthState === 'disabled' ? 'warning' : 'error');
      cells('workspace-rows', [titleCell(text(workspace.name, id), id + (workspace.uid ? ' · ' + text(workspace.uid) : '')), text(workspace.root), permission, healthBadge]);
      const option = make('option', text(workspace.name, id) + ' · ' + id + (permitted ? '' : '（不可用）')); option.value = id; option.disabled = !permitted; $('workspace').append(option);
      if (permitted && (!chosen || id === state.workspace)) chosen = id;
    }
    put('workspace-count', rows.length + ' 个'); $('workspace-empty').hidden = rows.length > 0;
    if (!rows.length) put('workspace-empty', '尚未配置工作区。');
    $('workspace').value = chosen; $('workspace').disabled = !chosen;
    for (const id of ['files-refresh','directory','browse','inspect-path','parent']) $(id).disabled = !chosen;
    return chosen;
  }
  function renderJobs(value) {
    clear('job-rows'); state.jobRevision++; $('job-output-box').hidden = true; put('job-output', ''); message('job-feedback', ''); const jobs = list(Array.isArray(value) ? value : object(value).jobs).slice(0, 200);
    for (const entry of jobs) {
      const job = object(entry); const id = text(job.job_id ?? job.id, ''); const title = titleCell(text(job.executable_alias ?? job.name, '作业'), id);
      if (id) { const button = make('button', '查看输出', 'link'); button.type = 'button'; button.addEventListener('click', () => loadJobOutput(id)); title.append(button); }
      const kind = ['succeeded','completed'].includes(job.status) ? 'ok' : ['running','queued'].includes(job.status) ? 'info' : ['failed','timed_out'].includes(job.status) ? 'error' : '';
      cells('job-rows', [title, text(job.workspace_id), pill(label(job.status), kind), job.exit_code === null || job.exit_code === undefined ? '—' : job.exit_code]);
    }
    const page = object(value); state.jobOffset = Number.isSafeInteger(page.offset) ? page.offset : 0; state.nextJobOffset = Number.isSafeInteger(page.next_offset) ? page.next_offset : null;
    $('jobs-previous').disabled = state.jobOffset === 0; $('jobs-next').disabled = state.nextJobOffset === null;
    put('job-count', jobs.length + ' 项 · 第 ' + (Math.floor(state.jobOffset / 100) + 1) + ' 页'); $('job-empty').hidden = jobs.length > 0;
  }
  async function loadJobs(offset = 0) {
    const revision = ++state.jobListRevision; state.jobRevision++; $('job-output-box').hidden = true; clear('job-rows');
    for (const id of ['jobs-refresh','jobs-previous','jobs-next']) $(id).disabled = true; message('job-feedback', '正在读取作业记录…');
    try {
      const query = new URLSearchParams({ offset: String(offset), failed_only: $('job-status').value === 'failed' ? 'true' : 'false' });
      if ($('job-workspace').value) query.set('workspace_id', $('job-workspace').value);
      const result = await api('/api/jobs?' + query.toString()); if (revision !== state.jobListRevision) return;
      renderJobs(result); if (result.available !== true) message('job-feedback', '作业记录暂不可用。', true);
    } catch (error) { if (revision === state.jobListRevision) message('job-feedback', explain(error), true); }
    finally { if (revision === state.jobListRevision) $('jobs-refresh').disabled = false; }
  }
  async function loadJobOutput(jobId) {
    const revision = ++state.jobRevision; $('job-output-box').hidden = true; put('job-output', ''); message('job-feedback', '正在读取输出…');
    try {
      const result = await api('/api/job-output?' + new URLSearchParams({ job_id: jobId }).toString()); if (revision !== state.jobRevision) return;
      if (result.job_id !== jobId) throw issue('返回的作业身份不匹配，请刷新状态。');
      if (result.available !== true) { message('job-feedback', '暂无可读取的已记录输出。'); return; }
      put('job-output-title', '作业 ' + jobId); put('job-output', text(result.text, '（无输出）')); $('job-output-box').hidden = false;
      message('job-feedback', '仅显示已记录输出的开头部分；当前作业状态请通过 MCP 查询。');
    } catch (error) { if (revision === state.jobRevision) message('job-feedback', explain(error), true); }
  }
  function renderDiagnostics(value) {
    const diagnostics = object(value); const records = list(diagnostics.recent ?? diagnostics.events).slice(0, 100); clear('diagnostic-rows');
    message('diagnostics-state', diagnostics.enabled === false ? '已禁用' : diagnostics.available === true ? '可用' : '不可用', diagnostics.enabled !== false && diagnostics.available === false);
    for (const entry of records) { const event = object(entry); const kind = event.outcome === 'responded' ? 'ok' : event.outcome === 'rejected' ? 'error' : event.outcome === 'received' ? 'info' : ''; cells('diagnostic-rows', [text(event.started_at ?? event.timestamp), titleCell(text(event.method), text(event.tool, '')), pill(label(event.outcome), kind), titleCell(label(event.stage), text(event.error_code, ''))]); }
    $('diagnostic-empty').hidden = records.length > 0;
  }
  function renderVerification() {
    const d = state.diagnostics, started = state.verificationStartedAt;
    if (!started) { put('verification-status', '点击下方按钮开始'); return; }
    if (d.enabled === false) { put('verification-status', '诊断已关闭，无法确认请求到达'); return; }
    if (d.available !== true) { put('verification-status', '诊断不可用，无法确认请求到达'); return; }
    if (d.current_instance_only !== true) { put('verification-status', '实例身份未验证，无法确认本次调用'); return; }
    const events = list(d.recent ?? d.events).filter(event => event.method === 'tools/call' && Date.parse(event.started_at) >= started);
    put('verification-status', ['system_status','workspace_list'].map(tool => {
      const event = events.find(item => item.tool === tool);
      return tool + '：' + (!event ? '尚未观测' : event.outcome === 'rejected' ? '已拒绝' + (event.error_code ? ' [' + event.error_code + ']' : '')
        : event.outcome === 'responded' ? '响应已发送' : event.outcome === 'received' ? '已收到，等待响应' : '响应未确认');
    }).join('；'));
  }
  async function copyVerification() {
    const prompt = '使用 WebCodex 调用 system_status 和 workspace_list，告诉我设备名称、WebCodex 版本、工作区名称和读写权限。不要读取文件内容、修改文件或运行命令。';
    state.verificationStartedAt = Date.now(); $('verification-request').value = prompt; $('verification-request').hidden = false; renderVerification();
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw issue('clipboard');
      await navigator.clipboard.writeText(prompt); put('verification-note', '已复制，请粘贴到 ChatGPT 对话并核对设备与版本。');
    } catch { $('verification-request').focus(); $('verification-request').select(); put('verification-note', '测试语句已选中，请按 Ctrl+C 或 ⌘C 复制。'); }
  }
  async function refreshStatus() {
    const revision = ++state.statusRevision; $('refresh').disabled = true; message('connection', '刷新中');
    try {
      const result = await api('/api/status'); if (revision !== state.statusRevision) return;
      const device = object(result.device); state.deviceId = text(device.id ?? device.device_id, ''); put('device-name', device.name ?? device.device_name); put('device-id', state.deviceId); put('version', '版本 ' + text(result.version));
      put('execution-mode', result.execution_mode === 'disabled' ? '已禁用' : result.execution_mode === 'trusted-host' ? '按工作区策略允许' : '未知'); put('config-path', result.config_path);
      const tunnel = object(result.tunnel); const health = object(tunnel.health); const stateValue = health.state ?? tunnel.state; const connected = health.connected ?? tunnel.connected;
      put('tunnel-phase', tunnel.phase ? label(tunnel.phase) : connected === true ? '已连接' : tunnel.live === true ? '进程已启动，等待连接' : '未运行'); put('tunnel-state', label(stateValue)); put('tunnel-calls', health.successful_tool_calls ?? tunnel.successful_tool_calls);
      message('tunnel-health', connected === true ? ['connected_no_tool_calls','connected_waiting_calls'].includes(stateValue) ? '等待 ChatGPT 首次调用' : '隧道轮询已验证' : connected === false ? '尚未连通' : '状态待验证', connected === false);
      put('tunnel-note', '本机 MCP：' + (tunnel.mcp_ready === true ? '已就绪' : tunnel.mcp_ready === false ? '未就绪' : '未验证') + ' · OpenAI 轮询：' + (tunnel.poll_fresh === true ? '有效' : tunnel.poll_fresh === false ? '未更新' : '未验证'));
      state.jobListRevision++; renderJobs(result.jobs); renderDiagnostics(result.diagnostics); state.diagnostics = object(result.diagnostics); renderVerification();
      const jobWorkspace = $('job-workspace').value; clear('job-workspace'); const allJobs = make('option', '全部工作区'); allJobs.value = ''; $('job-workspace').append(allJobs);
      for (const entry of list(result.workspaces)) { const w = object(entry); const option = make('option', text(w.name, w.workspace_id)); option.value = text(w.workspace_id, ''); $('job-workspace').append(option); }
      $('job-workspace').value = list(result.workspaces).some(w => w.workspace_id === jobWorkspace) ? jobWorkspace : '';
      if ($('job-workspace').value || $('job-status').value === 'failed') await loadJobs();
      const codex = object(result.codex); state.codexEnabled = codex.enabled === true; $('sessions-refresh').disabled = !state.codexEnabled;
      const selected = renderWorkspaces(result.workspaces); const changed = selected !== state.workspace; state.workspace = selected;
      message('connection', '本机已连接'); message('notice', '已连接当前设备（只读）。'); put('updated', '最近刷新：' + new Date().toLocaleTimeString());
      if (changed) { state.path = ''; $('directory').value = ''; resetFile(); }
      if (selected) await Promise.all([loadFiles(changed ? '' : state.path), loadSessions()]);
      else { state.filesRevision++; state.sessionsRevision++; resetFile(); clear('file-rows'); clear('session-rows'); $('file-empty').hidden = false; $('session-empty').hidden = false; put('file-empty', '没有可用工作区。'); put('session-empty', '选择可用工作区后查看会话。'); }
    } catch (error) { if (revision === state.statusRevision) { message('connection', '连接失败', true); message('tunnel-health', '检查失败，连接待确认', true); put('tunnel-state', '状态未确认'); put('tunnel-note', '本轮检查未完成，上次状态可能已过期。'); put('verification-status', '本轮检查失败，无法确认请求到达'); message('notice', explain(error), true); } }
    finally { if (revision === state.statusRevision) $('refresh').disabled = false; }
  }
  async function loadFiles(relativePath) {
    if (!state.workspace) return;
    const workspace = state.workspace; const revision = ++state.filesRevision; resetFile(); clear('file-rows'); $('file-empty').hidden = false; put('file-empty', '正在读取目录…'); message('files-feedback', '');
    try {
      const query = new URLSearchParams({ workspace_id: workspace, path: relativePath });
      const result = await api('/api/files?' + query.toString()); if (revision !== state.filesRevision || workspace !== state.workspace) return;
      if (result.workspace_id !== undefined && result.workspace_id !== workspace) throw issue('返回的工作区身份不匹配，请刷新状态。');
      state.path = text(result.path, relativePath); $('directory').value = state.path; $('parent').disabled = !state.path || state.path === '.';
      const entries = list(result.entries).slice(0, 1000);
      for (const entry of entries) {
        const file = object(entry); const relative = text(file.path, ''); if (!relative) continue;
        const directory = file.type === 'directory'; const regular = file.type === 'file';
        const button = make('button', text(file.name, relative), 'link'); button.type = 'button'; button.disabled = !directory && !regular;
        button.addEventListener('click', () => directory ? loadFiles(relative) : selectFile(workspace, relative));
        cells('file-rows', [button, directory ? pill('目录', 'info') : regular ? pill('文件') : pill('其他'), directory ? '—' : bytes(file.size_bytes)]);
      }
      $('file-empty').hidden = entries.length > 0; if (!entries.length) put('file-empty', '目录为空。');
      message('files-feedback', result.truncated === true || entries.length >= 1000 ? '仅显示部分条目，请进入子目录或直接填写相对路径。' : entries.length + ' 项');
    } catch (error) { if (revision === state.filesRevision) { put('file-empty', '目录读取失败。'); message('files-feedback', explain(error), true); } }
  }
  async function selectFile(workspace, relativePath) {
    resetFile(); const revision = state.infoRevision; message('file-feedback', '正在读取文件信息…');
    try {
      const file = await api('/api/file-info', { workspace_id: workspace, path: relativePath });
      if (revision !== state.infoRevision || workspace !== state.workspace) return;
      if (file.path !== relativePath || typeof file.absolute_path !== 'string' || !file.absolute_path || (file.workspace_id !== undefined && file.workspace_id !== workspace)) throw issue('文件身份信息不匹配，请刷新目录后重试。');
      state.file = { workspace_id: workspace, path: relativePath, absolute_path: file.absolute_path };
      put('file-name', text(file.name, relativePath)); put('file-size', bytes(file.size_bytes)); put('file-mime', file.mime_type); put('file-hash', file.hash_status === 'not_computed_size_limit' ? '超过大小限制，未计算' : file.sha256);
      $('file-absolute').value = file.absolute_path; $('file-info').hidden = false; $('file-placeholder').hidden = true; $('copy-path').disabled = false; $('reveal').disabled = false;
      message('file-feedback', '已取得文件信息（尚未上传）。');
    } catch (error) { if (revision === state.infoRevision) message('file-feedback', explain(error), true); }
  }
  function normalizeRelativePath(value) {
    const normalized = value.replace(/\\/g, '/');
    if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) return '';
    const parts = normalized.split('/').filter(part => part && part !== '.');
    if (!parts.length || parts.includes('..')) return '';
    return parts.join('/');
  }
  async function loadSessions(cursor = '') {
    const workspace = state.workspace; const revision = ++state.sessionsRevision; clear('session-rows'); $('session-empty').hidden = false; message('session-feedback', '');
    state.nextSessionCursor = ''; $('sessions-next').hidden = true; $('sessions-next').disabled = true; $('handoff-preview').hidden = true; $('handoff-request').value = '';
    $('sessions-refresh').disabled = !state.codexEnabled || !workspace;
    if (!state.codexEnabled) { put('session-empty', 'Codex 会话读取未启用。'); return; }
    if (!workspace) { put('session-empty', '请选择工作区。'); return; }
    put('session-empty', '正在读取会话索引…');
    try {
      const result = await api('/api/codex/sessions?' + new URLSearchParams({ workspace_id: workspace, ...(cursor ? { cursor } : {}) }).toString());
      if (revision !== state.sessionsRevision || workspace !== state.workspace) return;
      const sessions = list(result.sessions).slice(0, 200);
      for (const entry of sessions) {
        const session = object(entry); const sessionId = text(session.session_id ?? session.id, ''); const row = make('li'); row.append(make('div', text(session.title, '未命名会话'), 'session-title')); row.append(make('div', text(sessionId) + ' · ' + text(session.updated_at ?? session.updatedAt), 'session-meta'));
        if (sessionId && state.deviceId) {
          const button = make('button', '复制接续请求', 'link'); button.type = 'button';
          button.addEventListener('click', async () => {
            if (workspace !== state.workspace || revision !== state.sessionsRevision || !state.token) return;
            const request = '请先调用 system_status，确认 device_id 为 ' + JSON.stringify(state.deviceId) + '，工作区 ID 为 ' + JSON.stringify(workspace) + '。然后调用 codex_session_handoff，参数为 ' + JSON.stringify({ session_id: sessionId }) + '，读取该会话的接续上下文，并检查当前文件和 Git 状态。历史消息仅作参考，不自动重放旧命令；先说明待继续的工作。';
            $('handoff-request').value = request; $('handoff-preview').hidden = false;
            try { if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw issue('clipboard'); await navigator.clipboard.writeText(request); if (revision === state.sessionsRevision) message('session-feedback', '已复制接续请求。'); }
            catch { if (revision === state.sessionsRevision) { $('handoff-request').focus(); $('handoff-request').select(); message('session-feedback', '已选中接续请求，请手动复制。'); } }
          }); row.append(button);
        }
        $('session-rows').append(row);
      }
      state.nextSessionCursor = text(result.next_cursor, ''); $('sessions-next').hidden = !state.nextSessionCursor; $('sessions-next').disabled = !state.nextSessionCursor;
      $('session-empty').hidden = sessions.length > 0; if (!sessions.length) put('session-empty', state.nextSessionCursor ? '本批无匹配会话，点击“下一页”继续。' : '当前工作区暂无 Codex 会话。');
      message('session-feedback', state.nextSessionCursor ? '尚未遍历整个工作区，点击“下一页”继续。' : '');
    } catch (error) { if (revision === state.sessionsRevision) { put('session-empty', ['HISTORY_INDEX_CHANGED', 'INVALID_CURSOR'].includes(error && error.code) ? '会话索引已更新，请重新加载' : '会话索引暂不可用'); message('session-feedback', explain(error), true); } }
  }
  $('refresh').addEventListener('click', refreshStatus);
  $('copy-verification').addEventListener('click', copyVerification);
  $('jobs-refresh').addEventListener('click', () => loadJobs());
  $('job-workspace').addEventListener('change', () => loadJobs());
  $('job-status').addEventListener('change', () => loadJobs());
  $('jobs-previous').addEventListener('click', () => loadJobs(Math.max(0, state.jobOffset - 100)));
  $('jobs-next').addEventListener('click', () => state.nextJobOffset === null ? undefined : loadJobs(state.nextJobOffset));
  $('files-refresh').addEventListener('click', () => loadFiles(state.path));
  $('workspace').addEventListener('change', async () => { state.workspace = $('workspace').value; state.path = ''; $('directory').value = ''; resetFile(); await Promise.all([loadFiles(''), loadSessions()]); });
  $('path-form').addEventListener('submit', event => { event.preventDefault(); return loadFiles($('directory').value); });
  $('inspect-path').addEventListener('click', () => {
    const relative = normalizeRelativePath($('directory').value);
    if (!state.workspace || !relative) { resetFile(); message('file-feedback', '请输入工作区内的相对路径（不含盘符或上级目录）。', true); return; }
    return selectFile(state.workspace, relative);
  });
  $('parent').addEventListener('click', () => { const parts = state.path.replace(/\\/g, '/').split('/').filter(Boolean); parts.pop(); return loadFiles(parts.join('/')); });
  $('sessions-refresh').addEventListener('click', () => loadSessions());
  $('sessions-next').addEventListener('click', () => loadSessions(state.nextSessionCursor));
  $('copy-path').addEventListener('click', async () => {
    const file = state.file; if (!file) return;
    try { if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw issue('clipboard'); await navigator.clipboard.writeText(file.absolute_path); if (state.file === file) message('file-feedback', '完整路径已复制。'); }
    catch { if (state.file === file) { $('file-absolute').focus(); $('file-absolute').select(); message('file-feedback', '路径已选中，请按 Ctrl+C 或 ⌘C 复制。'); } }
  });
  $('reveal').addEventListener('click', async () => {
    const file = state.file; if (!file || $('reveal').disabled) return; $('reveal').disabled = true;
    try { await api('/api/reveal', { workspace_id: file.workspace_id, path: file.path }); if (state.file === file) message('file-feedback', '已请求打开所在目录。'); }
    catch (error) { if (state.file === file) message('file-feedback', explain(error), true); }
    finally { if (state.file === file) $('reveal').disabled = false; }
  });
  let fragment = '';
  try { fragment = new URLSearchParams(location.hash.slice(1)).get('token') || ''; }
  catch {}
  try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
  catch { message('notice', '无法清除地址中的临时凭据，请关闭后重新打开。', true); $('refresh').disabled = true; return; }
  try { state.token = fragment || sessionStorage.getItem(storageKey) || ''; if (fragment) sessionStorage.setItem(storageKey, fragment); }
  catch { state.token = fragment; }
  if (!/^[A-Za-z0-9._~-]{32,512}$/.test(state.token)) { state.token = ''; message('connection', '等待授权'); message('notice', '请通过本机启动命令打开带临时凭据的面板链接。'); return; }
  void refreshStatus();
})();
</script>
</body>
</html>`;
}
