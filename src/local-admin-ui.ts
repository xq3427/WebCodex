import { VERSION } from './version.js';
import { PANEL_FIELD_RANGES, PANEL_SAFE_ISSUE_MESSAGES } from './panel-validation.js';

/** Local-only control center. Runtime config values are inserted as text; secrets are write-only. */
export function renderLocalAdmin(options: { updates?: boolean } = {}): string {
  return String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>WebCodex · 控制中心</title>
<style>
:root{
  color-scheme:light;
  --bg:#f4f6fb;
  --surface:#ffffff;
  --surface-2:#f8fafd;
  --sidebar:#fbfcfe;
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
  --ok-dot:#10b981;
  --violet-ink:#6d28d9;
  --violet-bg:#f5f3ff;
  --violet-line:#ddd6fe;
  --warn-ink:#b45309;
  --warn-bg:#fffbeb;
  --warn-line:#fde68a;
  --warn-dot:#f59e0b;
  --err-ink:#be123c;
  --err-bg:#fff1f2;
  --err-line:#fecdd3;
  --err-dot:#f43f5e;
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
button,a,input,select,textarea{-webkit-tap-highlight-color:transparent}
button,a{touch-action:manipulation}
button{cursor:pointer}
button:disabled{cursor:not-allowed;opacity:.48}
a{color:var(--accent);text-decoration:none;transition:color .16s var(--ease)}
a:hover{color:var(--accent-hover);text-decoration:underline}
svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
input,select,textarea{color:var(--ink);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px 11px;width:100%;min-width:0;min-height:36px;font-size:13px;box-shadow:inset 0 1px 1px rgba(15,23,42,.02);transition:border-color .16s var(--ease),box-shadow .16s var(--ease),background-color .16s var(--ease)}
input:hover:not(:disabled),select:hover:not(:disabled),textarea:hover:not(:disabled){border-color:var(--border-hover)}
input:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring);outline:none}
input[readonly],textarea[readonly]{background:var(--surface-2);color:var(--ink-2)}
input::placeholder,textarea::placeholder{color:#94a3b8}
textarea{resize:vertical;min-height:76px}
input[type=number],.num{font-variant-numeric:tabular-nums}
[hidden]{display:none!important}

.layout{display:grid;grid-template-columns:228px minmax(0,1fr);min-height:100vh}
.sidebar{position:fixed;inset:0 auto 0 0;width:228px;background:var(--sidebar);border-right:1px solid var(--line);padding:18px 12px 16px;display:flex;flex-direction:column;gap:4px;z-index:5}
.brand{display:flex;align-items:center;gap:10px;padding:2px 8px 16px;margin-bottom:6px;border-bottom:1px solid var(--line-soft)}
.logo{width:32px;height:32px;border-radius:9px;background:var(--accent);color:#fff;display:grid;place-items:center;flex-shrink:0;box-shadow:0 2px 8px rgba(37,99,235,.28),inset 0 1px 0 rgba(255,255,255,.22)}
.logo svg{width:18px;height:18px;stroke-width:2.2}
.brand-name{font-size:15.5px;font-weight:680;letter-spacing:-.02em;color:var(--ink)}
.nav-label{font-size:11px;font-weight:600;color:#94a3b8;padding:10px 10px 4px;letter-spacing:.04em}
.nav{display:grid;gap:3px}
.nav button,.nav a{display:flex;align-items:center;gap:10px;padding:9px 11px;color:var(--ink-2);background:transparent;border:0;border-radius:9px;text-align:left;text-decoration:none;font-size:13px;font-weight:500;transition:background-color .16s var(--ease),color .16s var(--ease),box-shadow .16s var(--ease)}
.nav button svg,.nav a svg{color:#64748b;transition:color .16s var(--ease)}
.nav button:hover,.nav a:hover{background:#eef2f7;color:var(--ink);text-decoration:none}
.nav button:hover svg,.nav a:hover svg{color:var(--ink-2)}
.nav button[aria-current=page]{background:var(--accent-soft);color:var(--accent-hover);font-weight:600;box-shadow:inset 0 0 0 1px rgba(37,99,235,.15)}
.nav button[aria-current=page] svg{color:var(--accent)}
.nav-divider{height:1px;background:var(--line-soft);margin:10px 8px 4px}
.sidebar-bottom{margin-top:auto;padding:12px 10px 2px;border-top:1px solid var(--line-soft)}
.local-label{font-size:12.5px;color:var(--ink-2);display:flex;align-items:center;gap:9px;font-weight:520}

.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#94a3b8;flex-shrink:0;transition:background-color .2s var(--ease),box-shadow .2s var(--ease)}
.dot[data-state=ok]{background:var(--ok-dot);box-shadow:0 0 0 3px rgba(16,185,129,.2)}
.dot[data-state=warning]{background:var(--warn-dot);box-shadow:0 0 0 3px rgba(245,158,11,.2)}
.dot[data-state=error]{background:var(--err-dot);box-shadow:0 0 0 3px rgba(244,63,94,.2)}

.main{grid-column:2;min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:4;height:56px;display:flex;justify-content:space-between;align-items:center;padding:0 28px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.86);backdrop-filter:blur(12px);gap:12px}
.breadcrumbs{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.breadcrumbs strong{color:var(--ink);font-weight:600}
.top-actions{display:flex;align-items:center;gap:10px}
.version{background:var(--surface-2);border:1px solid var(--line);padding:3px 9px;border-radius:999px;font-size:11.5px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.update-meta-row{display:flex;justify-content:space-between;gap:24px;padding:6px 0}.dialog-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:24px}#update-details{display:block}#update-message{margin-top:16px}

.btn{display:inline-flex;justify-content:center;align-items:center;gap:6px;border:1px solid var(--border);background:var(--surface);color:var(--ink);height:34px;padding:0 14px;border-radius:var(--radius-sm);font-size:13px;font-weight:540;white-space:nowrap;line-height:1;box-shadow:var(--shadow-sm);transition:background-color .16s var(--ease),border-color .16s var(--ease),color .16s var(--ease),box-shadow .16s var(--ease),transform .12s var(--ease)}
.btn svg{width:15px;height:15px}
.btn:hover:not(:disabled){background:#f8fafc;border-color:var(--border-hover);box-shadow:0 2px 6px rgba(15,23,42,.06)}
.btn:active:not(:disabled){transform:translateY(.5px)}
.btn.primary{background:var(--accent);color:#fff;border-color:var(--accent);box-shadow:0 1px 2px rgba(37,99,235,.22),inset 0 1px 0 rgba(255,255,255,.18)}
.btn.primary:hover:not(:disabled){background:var(--accent-hover);border-color:var(--accent-hover);box-shadow:0 4px 12px -2px rgba(37,99,235,.36),inset 0 1px 0 rgba(255,255,255,.16)}
.btn.ghost{background:transparent;border-color:transparent;color:var(--ink-2);box-shadow:none}
.btn.ghost:hover:not(:disabled){background:#eef2f7;color:var(--ink);box-shadow:none}
.btn.danger{color:var(--err-ink);background:var(--err-bg);border-color:var(--err-line);box-shadow:none}
.btn.danger:hover:not(:disabled){background:#ffe4e6;border-color:#fda4af}
.btn.small{height:30px;padding:0 11px;font-size:12.5px}

.content{width:100%;max-width:1180px;margin:0 auto;padding:24px 28px 96px}
[data-page]:not([hidden]){animation:pageIn .18s var(--ease)}
@keyframes pageIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.page-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;gap:12px;min-height:34px}
.page-heading h1{font-size:20px;letter-spacing:-.02em;margin:0;font-weight:660;line-height:1.3;color:var(--ink)}
.heading-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}

.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;background:#f1f5f9;border:1px solid rgba(15,23,42,.08);color:var(--ink-2);font-size:12px;font-weight:550;white-space:nowrap;line-height:1.35}
.pill[data-state=ok]{color:var(--ok-ink);background:var(--ok-bg);border-color:var(--ok-line)}
.pill[data-state=warning]{color:var(--warn-ink);background:var(--warn-bg);border-color:var(--warn-line)}
.pill[data-state=error]{color:var(--err-ink);background:var(--err-bg);border-color:var(--err-line)}

.notice{display:flex;align-items:center;gap:10px;padding:11px 15px;border:1px solid var(--accent-border);border-radius:10px;background:var(--accent-soft);color:#1e40af;font-size:13px;margin-bottom:18px;overflow-wrap:anywhere;box-shadow:var(--shadow-sm)}
.notice[data-state=ok]{border-color:var(--ok-line);background:var(--ok-bg);color:var(--ok-ink)}
.notice[data-state=loading]{border-color:var(--line);background:var(--surface);color:var(--ink-2)}
.notice[data-state=error]{border-color:var(--err-line);background:var(--err-bg);color:var(--err-ink)}
.notice[data-state=warning]{border-color:var(--warn-line);background:var(--warn-bg);color:var(--warn-ink)}
.notice svg{width:16px;height:16px;flex-shrink:0}
.notice[data-state=loading] svg{animation:spin .9s linear infinite}
.grow{flex:1;min-width:0}

.validation-summary{border:1px solid var(--err-line);border-radius:10px;padding:14px 16px;margin-bottom:18px;background:var(--err-bg);color:var(--err-ink);overflow-wrap:anywhere;box-shadow:var(--shadow-sm)}
.validation-summary strong{font-size:13.5px;display:block}
.validation-summary p{margin:3px 0 8px;font-size:12.5px;color:#9f1239}
.validation-summary ul{padding-left:18px;margin:0;display:grid;gap:3px}
.validation-summary button{border:0;background:none;color:var(--err-ink);text-align:left;font-size:12.5px;padding:3px 0;text-decoration:underline;text-underline-offset:3px;white-space:normal;overflow-wrap:anywhere}
.field-error{color:var(--err-ink)!important;font-size:12px;line-height:1.45;display:block;flex-basis:100%;margin-top:2px}
[aria-invalid=true]{border-color:var(--err-dot)!important;box-shadow:0 0 0 3px rgba(244,63,94,.14)}
[aria-invalid=true]+.switch-track{outline:2px solid var(--err-dot);outline-offset:2px}

.setup-guide{display:flex;align-items:center;justify-content:space-between;gap:14px 18px;flex-wrap:wrap;margin-bottom:18px;background:var(--accent-soft);border:1px solid var(--accent-border);border-radius:var(--radius);padding:14px 18px;color:#1e3a8a}
.setup-guide div{flex:1 1 260px}
.setup-guide strong{font-size:14px;display:block;font-weight:620}
.setup-guide p{margin:2px 0 0;font-size:12.5px;color:#1d4ed8}
.setup-help{margin:0 0 16px;font-size:13px;color:var(--ink-2);overflow-wrap:anywhere}
.setup-help a{color:var(--accent);font-weight:550;text-decoration:underline;text-underline-offset:3px}

.card{border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow);overflow:hidden;transition:box-shadow .2s var(--ease),border-color .2s var(--ease)}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line-soft);background:var(--surface)}
.card-head h2{font-size:14px;font-weight:630;margin:0;color:var(--ink);display:flex;gap:9px;align-items:center}
.card-head p{font-size:12px;color:var(--muted);margin:2px 0 0}
.card-body{padding:18px}
.space-top{margin-top:18px}
.stack{display:grid;gap:18px;align-content:start}
.grid-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}
.grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.overview-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:18px;align-items:start}

.icon-chip{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;flex-shrink:0;background:var(--accent-soft);color:var(--accent)}
.icon-chip svg{width:15px;height:15px}
.icon-chip.green{background:var(--ok-bg);color:var(--ok-ink)}
.icon-chip.violet{background:var(--violet-bg);color:var(--violet-ink)}
.icon-chip.amber{background:var(--warn-bg);color:var(--warn-ink)}

.runtime-card{border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow);overflow:hidden}
.runtime-top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 20px;flex-wrap:wrap}
.runtime-leading{display:flex;align-items:center;gap:14px;min-width:0;flex:1 1 280px}
.runtime-badge-icon{width:42px;height:42px;border-radius:11px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;flex-shrink:0;box-shadow:inset 0 0 0 1px rgba(37,99,235,.14)}
.runtime-badge-icon svg{width:20px;height:20px}
.runtime-top h2{margin:0;font-size:16px;font-weight:650;color:var(--ink);line-height:1.35}
.runtime-top p{margin:3px 0 0;font-size:12.5px;color:var(--muted)}
.runtime-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0}
.runtime-meta{display:flex;align-items:center;gap:20px;flex-wrap:wrap;padding:11px 20px;border-top:1px solid var(--line-soft);background:var(--surface-2);font-size:12.5px;color:var(--muted)}
.runtime-meta span{display:inline-flex;align-items:center;gap:7px}
.runtime-meta strong{font-weight:580;color:var(--ink-2)}
.runtime-detail{padding:11px 20px;border-top:1px solid var(--warn-line);background:var(--warn-bg);color:var(--warn-ink);font-size:12.5px;line-height:1.55;overflow-wrap:anywhere}

.stat{padding:16px 18px;display:flex;align-items:center;gap:14px}
.stat-icon{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;flex-shrink:0;background:var(--accent-soft);color:var(--accent)}
.stat-icon svg{width:19px;height:19px}
.stat-icon.green{background:var(--ok-bg);color:var(--ok-ink)}
.stat-icon.violet{background:var(--violet-bg);color:var(--violet-ink)}
.stat-body{min-width:0}
.stat-title{font-size:12px;color:var(--muted);font-weight:520}
.stat-value{font-size:21px;font-weight:680;line-height:1.25;color:var(--ink);font-variant-numeric:tabular-nums;margin-top:2px}
.stat-value small{font-size:12px;font-weight:450;margin-left:5px;color:var(--muted)}
.stat-sub{font-size:12px;color:var(--muted);margin-top:2px}

.quick-workspaces{display:grid}
.workspace-row{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid var(--line-soft);transition:background-color .14s var(--ease)}
.workspace-row:hover{background:var(--surface-2)}
.workspace-row:last-child{border-bottom:0}
.folder-icon{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);flex-shrink:0}
.workspace-row strong{font-size:13px;display:block;font-weight:600;color:var(--ink)}
.workspace-row .path{display:block;color:var(--muted);font-size:12px;overflow-wrap:anywhere;margin-top:2px}
.empty{text-align:center;color:var(--muted);font-size:13px;padding:24px 18px}

.field{display:flex;flex-direction:column;gap:6px}
.field>label,.field-label{font-size:12.5px;color:var(--ink-2);font-weight:580}
.field small,.help{font-size:12px;line-height:1.5;color:var(--muted);display:block;margin:0}
.field-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:15px}
.field.full{grid-column:1/-1}
.input-unit{display:flex;align-items:stretch;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);box-shadow:inset 0 1px 1px rgba(15,23,42,.02);overflow:hidden;transition:border-color .16s var(--ease),box-shadow .16s var(--ease)}
.input-unit:hover{border-color:var(--border-hover)}
.input-unit:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring)}
.input-unit input{border:0;border-radius:0;box-shadow:none;flex:1;min-width:0;background:transparent}
.input-unit input:focus{box-shadow:none}
.input-unit input[aria-invalid=true]{box-shadow:none}
.input-unit:has(input[aria-invalid=true]){border-color:var(--err-dot);box-shadow:0 0 0 3px rgba(244,63,94,.14)}
.unit-tag{display:inline-flex;align-items:center;padding:0 11px;font-size:12px;font-weight:560;color:var(--muted);background:var(--surface-2);border-left:1px solid var(--line);user-select:none;flex-shrink:0}
.preset-row{display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap}
.preset-row .field{flex:1 1 200px}
.mono{font-family:ui-monospace,"Cascadia Mono",SFMono-Regular,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}

.meta-row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:9px 0;font-size:13px;border-bottom:1px solid var(--line-soft)}
.meta-row:first-child{padding-top:0}
.meta-row:last-child{border-bottom:0;padding-bottom:0}
.meta-row>span{color:var(--muted);flex-shrink:0}
.meta-row>strong{font-weight:560;text-align:right;color:var(--ink);overflow-wrap:anywhere}

.feature{display:flex;align-items:center;gap:13px;padding:15px 18px;border-bottom:1px solid var(--line-soft)}
.feature:last-child{border-bottom:0}
.feature h3{font-size:13.5px;margin:0;font-weight:620;color:var(--ink)}
.feature p{font-size:12px;color:var(--muted);margin:2px 0 0;line-height:1.45}
.feature-symbol{width:36px;height:36px;background:var(--accent-soft);border-radius:9px;color:var(--accent);display:grid;place-items:center;flex-shrink:0}
.feature-symbol.violet{background:var(--violet-bg);color:var(--violet-ink)}
.feature-symbol.green{background:var(--ok-bg);color:var(--ok-ink)}
.feature-extra{padding:14px 18px;background:var(--surface-2);border-bottom:1px solid var(--line-soft)}
.feature-extra:last-child{border-bottom:0}
.legacy-execution{padding:11px 18px;background:var(--warn-bg);border-bottom:1px solid var(--warn-line);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.legacy-execution p{font-size:12.5px;color:var(--warn-ink);margin:0}

.switch{position:relative;display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--ink-2);flex-shrink:0;flex-wrap:wrap}
.switch input{position:absolute;opacity:0;width:40px;height:22px;padding:0;margin:0;min-height:0;cursor:pointer}
.switch-track{pointer-events:none;width:38px;height:22px;border-radius:999px;background:#cbd5e1;transition:background-color .2s var(--ease);position:relative;display:inline-block}
.switch-track::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.24);transition:transform .2s var(--ease)}
.switch input:checked+.switch-track{background:var(--accent)}
.switch input:checked+.switch-track::after{transform:translateX(16px)}
.switch input:focus-visible+.switch-track{outline:2px solid var(--accent);outline-offset:2px}
.switch input:disabled+.switch-track{opacity:.45}
.switch-text{min-width:38px}

.workspace-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.workspace-edit-head{padding:14px 18px;display:flex;align-items:center;gap:11px;border-bottom:1px solid var(--line-soft);background:var(--surface)}
.workspace-edit-head h2{font-size:14px;margin:0;font-weight:630;overflow-wrap:anywhere;color:var(--ink)}
.workspace-id{font-size:11.5px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}
.workspace-edit-body{padding:18px;display:grid;gap:13px}
.workspace-options{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:11px;border-top:1px solid var(--line-soft)}
.workspace-options>span{font-size:13px;color:var(--ink-2)}
.remove-workspace{padding:10px 18px;background:var(--surface-2);display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--line-soft);font-size:12px;color:var(--muted)}
.add-workspace{min-height:124px;border:1.5px dashed rgba(37,99,235,.28);border-radius:var(--radius);background:rgba(255,255,255,.72);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--accent);transition:background-color .18s var(--ease),border-color .18s var(--ease),transform .18s var(--ease)}
.add-workspace:hover:not(:disabled){background:var(--accent-soft);border-color:var(--accent);transform:translateY(-1px)}
.add-workspace svg{width:22px;height:22px}
.add-workspace strong{font-size:13.5px;font-weight:600}

.secret-row{display:flex;align-items:center;gap:8px}
.secret-row input{flex:1}
.secret-state{font-size:11.5px;color:var(--muted);font-weight:500;margin-left:8px}

.access-card .card-body{display:grid;gap:14px}
.access-actions{display:flex;gap:10px;flex-wrap:wrap}
.access-explain{font-size:12.5px;color:var(--ink-2);line-height:1.55;padding:10px 14px;border-radius:9px;background:var(--surface-2);border:1px solid var(--line-soft)}
.access-summary{display:grid;gap:8px}
.access-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 14px;border:1px solid var(--line);border-radius:9px;background:var(--surface);font-size:13px;transition:background-color .14s var(--ease)}
.access-row:hover{background:var(--surface-2)}
.access-row strong{font-weight:600;color:var(--ink)}
.access-row span{color:var(--ink-2);text-align:right;overflow-wrap:anywhere}

.status-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.status-cell{padding:12px 14px;border:1px solid var(--line-soft);border-radius:10px;background:var(--surface-2)}
.status-cell span{font-size:11.5px;color:var(--muted);display:block}
.status-cell strong{font-size:13.5px;font-weight:620;color:var(--ink);display:block;margin-top:3px}

.savebar{position:fixed;bottom:0;left:228px;right:0;background:rgba(255,255,255,.92);backdrop-filter:blur(12px);border-top:1px solid var(--line);box-shadow:0 -4px 18px rgba(15,23,42,.04);z-index:4;padding:11px 28px;display:flex;justify-content:space-between;gap:12px;align-items:center}
.save-state{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--ink-2);min-width:0}
.save-state svg{color:var(--ok-dot);width:17px;height:17px}
.save-state strong{font-weight:620;color:var(--ink);display:block;line-height:1.35}
.save-state small{display:block;font-size:11.5px;color:var(--muted)}
.save-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}

.toast{position:fixed;right:24px;bottom:74px;max-width:min(420px,calc(100vw - 24px));background:#0f172a;color:#f8fafc;padding:11px 16px;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.24);z-index:20;font-size:13px;overflow-wrap:anywhere;display:flex;align-items:flex-start;gap:12px;animation:pageIn .18s var(--ease)}
.toast[data-state=error]{background:#9f1239}
.toast button{color:inherit;background:none;border:0;font-size:17px;line-height:1;padding:0 2px;opacity:.82}
.toast button:hover{opacity:1}

.dialog{border:1px solid var(--line);border-radius:14px;padding:0;max-width:480px;width:calc(100% - 24px);color:var(--ink);box-shadow:0 20px 56px rgba(15,23,42,.24)}
.dialog::backdrop{background:rgba(15,23,42,.42);backdrop-filter:blur(3px)}
.dialog-body{padding:22px}
.dialog-head{display:flex;align-items:center;gap:11px;margin-bottom:10px}
.dialog-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--warn-bg);color:var(--warn-ink);border:1px solid var(--warn-line);flex-shrink:0}
.dialog h2{font-size:16.5px;margin:0;font-weight:650}
.dialog p{font-size:13px;color:var(--ink-2);margin:0 0 12px}
.dialog ul{font-size:12.5px;color:var(--ink);padding-left:18px;margin:0;line-height:1.65;display:grid;gap:5px;overflow-wrap:anywhere}
.dialog-footer{border-top:1px solid var(--line-soft);padding:13px 22px;display:flex;justify-content:flex-end;gap:8px;background:var(--surface-2)}

.verify-box{margin-top:12px;display:grid;gap:8px}
@keyframes spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

@media(max-width:980px){
  .overview-split,.workspace-grid,.grid-2{grid-template-columns:1fr}
}
@media(max-width:820px){
  .layout{display:block}
  .sidebar{position:sticky;top:0;width:100%;height:auto;border-right:0;border-bottom:1px solid var(--line);padding:10px 14px;gap:8px;background:rgba(251,252,254,.94);backdrop-filter:blur(10px)}
  .brand{padding:0 2px 6px;margin:0;border-bottom:0;justify-content:space-between}
  .nav-label,.nav-divider,.sidebar-bottom{display:none}
  .nav-bar{display:flex;flex-wrap:wrap;gap:5px}
  .nav{display:flex;flex-wrap:wrap;gap:5px}
  .nav button,.nav a{padding:6px 10px;white-space:nowrap;font-size:12.5px;border-radius:8px}
  .topbar{position:static;height:48px;padding:0 16px}
  .content{padding:18px 16px 124px}
  .savebar{left:0;padding:11px 16px;flex-direction:column;align-items:stretch;gap:8px}
  .save-actions{justify-content:stretch;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
  .toast{bottom:124px;right:12px}
}
@media(max-width:560px){
  .grid-3{grid-template-columns:1fr}
  .field-grid{grid-template-columns:1fr}
  .field.full{grid-column:auto}
  .status-grid{grid-template-columns:1fr}
  .runtime-actions{width:100%}
  .runtime-actions .btn{flex:1}
}
</style>
</head>
<body>
<div class="layout">
<aside class="sidebar" aria-label="主导航">
  <div class="brand"><div class="logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 7 4 10 5-8 5 8 4-10M3 7h4m10 0h4"/></svg></div><div class="brand-name">WebCodex</div></div>
  <div class="nav-bar">
    <div class="nav-label">管理</div>
    <nav class="nav">
      <button type="button" data-nav="overview" aria-current="page" aria-label="概览"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>概览</span></button>
      <button type="button" data-nav="workspaces" aria-label="工作区"><svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 9h18"/></svg><span>工作区</span></button>
      <button type="button" data-nav="features" aria-label="功能与权限"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-5 9-8 10-3-1-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-6"/></svg><span>功能与权限</span></button>
      <button type="button" data-nav="connection" aria-label="连接设置"><svg viewBox="0 0 24 24"><path d="m10 13 4-4M8 15l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 3 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 1)"/></svg><span>连接设置</span></button>
      <button type="button" data-nav="advanced" aria-label="高级设置"><svg viewBox="0 0 24 24"><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg><span>高级设置</span></button>
    </nav>
    <div class="nav-divider"></div>
    <div class="nav-label">浏览</div>
    <nav class="nav"><a href="/files" aria-label="文件与会话"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6M8 13h8m-8 4h5"/></svg><span>文件与会话</span></a></nav>
  </div>
  <div class="sidebar-bottom"><div class="local-label"><span id="local-dot" class="dot"></span><span id="local-status">正在连接本机</span></div></div>
</aside>
<div class="main">
  <header class="topbar">
    <div class="breadcrumbs"><span>控制中心</span><span aria-hidden="true">/</span><strong id="breadcrumb">概览</strong></div>
    <div class="top-actions"><span id="version" class="version">${VERSION}</span><button id="update-check" type="button" class="btn small" ${options.updates ? '' : 'hidden'}>检查更新</button><button id="refresh" type="button" class="btn small"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/></svg>刷新</button></div>
  </header>
  <main class="content" id="main-content">
  <div id="global-notice" class="notice" data-state="loading" role="status" aria-live="polite"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg><span id="notice-text" class="grow">正在读取本机配置与运行状态…</span></div>
  <section id="validation-summary" class="validation-summary" role="alert" aria-live="assertive" aria-labelledby="validation-heading" hidden><strong id="validation-heading">请修正以下设置</strong><p>点击条目跳转对应字段；当前未保存、未重启。</p><ul id="validation-list"></ul></section>

  <section data-page="overview" aria-labelledby="overview-heading">
    <div class="page-heading"><h1 id="overview-heading">概览</h1><div class="heading-actions"><span id="overview-draft" class="pill">配置已同步</span></div></div>
    <section id="setup-guide" class="setup-guide" aria-labelledby="setup-heading" hidden>
      <div><strong id="setup-heading">尚未配置官方隧道</strong><p>在连接设置中启用隧道并填写 Tunnel ID 与 API key，保存后启动服务。</p></div>
      <button type="button" class="btn primary small" id="setup-connection" data-goto="connection">前往连接设置</button>
    </section>
    <section class="runtime-card" aria-labelledby="runtime-heading">
      <div class="runtime-top">
        <div class="runtime-leading">
          <div class="runtime-badge-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M16 7h2m-2 10h2"/></svg></div>
          <div class="grow"><h2 id="runtime-heading">正在获取服务状态</h2><p id="runtime-subtitle">检查本机启动器与 MCP 隧道</p></div>
        </div>
        <div class="runtime-actions">
          <button id="runtime-start" class="btn primary" type="button" disabled><svg viewBox="0 0 24 24"><path d="m8 4 12 8-12 8V4Z"/></svg>启动服务</button>
          <button id="runtime-restart" class="btn" type="button" disabled><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/></svg>重启</button>
          <button id="runtime-stop" class="btn danger" type="button" disabled>停止</button>
        </div>
      </div>
      <div class="runtime-meta">
        <span><span id="runtime-dot" class="dot"></span><strong id="runtime-state">尚未确认</strong></span>
        <span>设备 <strong id="summary-device">—</strong></span>
        <span>最近检查 <strong id="runtime-updated" class="num">—</strong></span>
      </div>
      <div id="runtime-detail" class="runtime-detail" hidden></div>
    </section>

    <div class="grid-3 space-top">
      <div class="card stat">
        <div class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg></div>
        <div class="stat-body"><div class="stat-title">工作区</div><div class="stat-value"><span id="stat-workspaces">—</span><small>个</small></div><div id="stat-workspace-sub" class="stat-sub">等待配置</div></div>
      </div>
      <div class="card stat">
        <div class="stat-icon green" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-5 9-8 10-3-1-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-6"/></svg></div>
        <div class="stat-body"><div class="stat-title">命令执行</div><div class="stat-value" id="stat-execution">—</div></div>
      </div>
      <div class="card stat">
        <div class="stat-icon violet" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-7M3 3v6h6m3-2v5l3 2"/></svg></div>
        <div class="stat-body"><div class="stat-title">Codex 会话</div><div class="stat-value" id="stat-codex">—</div></div>
      </div>
    </div>

    <div class="overview-split space-top">
      <div class="stack">
        <section class="card" aria-labelledby="evidence-heading">
          <div class="card-head"><h2 id="evidence-heading"><span class="icon-chip green" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg></span>连接证据</h2><button id="copy-verification" class="btn small" type="button">复制只读测试</button></div>
          <div class="card-body">
            <div class="meta-row"><span>本机服务</span><strong id="evidence-local">尚未检查</strong></div>
            <div class="meta-row"><span>隧道轮询</span><strong id="evidence-poll">尚未检查</strong></div>
            <div class="meta-row"><span>本次调用</span><strong id="evidence-calls">点击“复制只读测试”开始验证</strong></div>
            <div class="meta-row"><span>目标工作区</span><strong id="evidence-workspaces">等待配置</strong></div>
            <div class="meta-row"><span>配置状态</span><strong id="evidence-config">尚未检查</strong></div>
            <div class="verify-box">
              <p id="verification-note" class="help">粘贴到启用 WebCodex 的 ChatGPT 对话，核对回执中的设备与版本。</p>
              <textarea id="verification-request" class="mono" rows="3" aria-label="只读连接测试语句" readonly hidden></textarea>
            </div>
          </div>
        </section>
        <section class="card" aria-labelledby="overview-workspaces-heading">
          <div class="card-head"><h2 id="overview-workspaces-heading"><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg></span>工作区列表</h2><button class="btn ghost small" data-goto="workspaces" type="button">管理工作区</button></div>
          <div id="overview-workspaces" class="quick-workspaces"><div class="empty">正在载入目录…</div></div>
        </section>
      </div>
      <div class="stack">
        <section class="card" aria-labelledby="device-config-heading">
          <div class="card-head"><h2 id="device-config-heading"><span class="icon-chip violet" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg></span>设备与配置</h2></div>
          <div class="card-body">
            <div id="device-field"></div>
            <div class="space-top">
              <div class="meta-row"><span>设备标识</span><strong id="device-id" class="mono">—</strong></div>
              <div class="meta-row"><span>配置格式</span><strong id="config-format">—</strong></div>
              <div class="meta-row"><span>配置文件</span><strong id="config-file" class="mono">—</strong></div>
            </div>
          </div>
        </section>
        <section class="card" aria-labelledby="permission-preset-heading">
          <div class="card-head"><h2 id="permission-preset-heading"><span class="icon-chip amber" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-5 9-8 10-3-1-8-5-8-10V6l8-3Z"/></svg></span>权限预设</h2></div>
          <div class="card-body">
            <div class="preset-row">
              <div class="field"><label for="permission-preset">预设模式</label><select id="permission-preset" data-editor="true"><option value="custom">保留自定义</option><option value="read">仅查看（只读）</option><option value="edit">编辑文件（禁用命令）</option><option value="commands">允许本机命令</option></select></div>
              <button id="apply-permission-preset" type="button" class="btn" data-editor="true">应用到草稿</button>
            </div>
            <p class="help space-top">允许本机命令时，程序以当前系统账户权限运行（非沙箱）。应用仅更新草稿，保存并重启后生效。</p>
          </div>
        </section>
      </div>
    </div>
  </section>

  <section data-page="workspaces" aria-labelledby="workspaces-heading" hidden>
    <div class="page-heading"><h1 id="workspaces-heading">工作区</h1><div class="heading-actions"><button id="add-workspace" class="btn primary" type="button"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>添加工作区</button></div></div>
    <div id="workspace-editors" class="workspace-grid"></div>
  </section>

  <section data-page="features" aria-labelledby="features-heading" hidden>
    <div class="page-heading"><h1 id="features-heading">功能与权限</h1></div>
    <section class="card access-card">
      <div class="card-head"><h2><span class="icon-chip green" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-5 9-8 10-3-1-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-6"/></svg></span>完全本机访问</h2><span id="full-access-status" class="pill">等待配置</span></div>
      <div class="card-body">
        <div class="access-actions">
          <button id="enable-full-access" class="btn primary" type="button" data-editor="true">一键完全开放</button>
          <button id="access-check" class="btn" type="button">检测实际权限</button>
        </div>
        <div class="access-explain">命令以当前系统账户权限运行（非沙箱，不触发 UAC，受系统文件权限约束）。权限检测会在可写工作区创建、读回并删除临时文件。</div>
        <div id="access-results" class="access-summary"><div class="empty">尚未运行权限检测</div></div>
      </div>
    </section>
    <div class="grid-2 space-top">
      <section class="card">
        <div class="card-head"><h2><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 7 5 5-5 5m9 0h7"/></svg></span>执行与会话</h2></div>
        <div id="feature-execution"></div>
        <div class="feature-extra"><p class="help">开启后可运行当前账户有权执行的命令，不受沙箱隔离；工作区只读保护不隔离已启动进程。</p></div>
        <div id="feature-codex"></div>
        <div id="codex-fields" class="feature-extra"></div>
      </section>
      <div class="stack">
        <section class="card">
          <div class="card-head"><h2><span class="icon-chip violet" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg></span>运行诊断</h2></div>
          <div id="feature-diagnostics"></div>
          <div id="diagnostic-fields" class="feature-extra"></div>
        </section>
        <section class="card">
          <div class="card-head"><h2><span class="icon-chip amber" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6"/></svg></span>文件组件</h2></div>
          <div class="card-body"><div id="widget-fields" class="field-grid"></div></div>
        </section>
      </div>
    </div>
  </section>

  <section data-page="connection" aria-labelledby="connection-heading" hidden>
    <div class="page-heading"><h1 id="connection-heading">连接设置</h1></div>
    <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m10 13 4-4M8 15l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 3 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 1)"/></svg></span>官方 MCP 隧道</h2><div id="tunnel-toggle"></div></div>
        <div class="card-body">
          <p class="setup-help">在 OpenAI 平台管理<a href="https://platform.openai.com/settings/organization/tunnels" target="_blank" rel="noopener noreferrer">隧道</a>与<a href="https://platform.openai.com/settings/organization/api-keys" target="_blank" rel="noopener noreferrer">API key</a>。</p>
          <div id="tunnel-fields" class="field-grid"></div>
          <div id="tunnel-secret" class="space-top"></div>
        </div>
      </section>
      <div class="stack">
        <section class="card">
          <div class="card-head"><h2><span class="icon-chip violet" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/></svg></span>传输与本机接口</h2></div>
          <div class="card-body">
            <div id="transport-fields" class="field-grid"></div>
            <div id="http-secret" class="space-top"></div>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2><span class="icon-chip green" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>当前运行信息</h2><button class="btn small" id="connection-refresh" type="button">刷新</button></div>
          <div class="card-body">
            <div class="status-grid">
              <div class="status-cell"><span>服务状态</span><strong id="connection-runtime">—</strong></div>
              <div class="status-cell"><span>控制方式</span><strong id="connection-owner">—</strong></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </section>

  <section data-page="advanced" aria-labelledby="advanced-heading" hidden>
    <div class="page-heading"><h1 id="advanced-heading">高级设置</h1></div>
    <div id="advanced-sections" class="stack"></div>
  </section>
  </main>

  <footer class="savebar">
    <div class="save-state"><svg id="save-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg><div><strong id="save-summary">等待载入配置</strong><small id="save-note">更改先保留在本页草稿</small></div></div>
    <div class="save-actions">
      <button id="discard" type="button" class="btn ghost discard-button" disabled>撤销更改</button>
      <button id="validate" type="button" class="btn" disabled>检查配置</button>
      <button id="save" type="button" class="btn" disabled>保存配置</button>
      <button id="save-restart" type="button" class="btn primary" disabled><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/></svg>保存并重启</button>
    </div>
  </footer>
</div></div>

<div id="toast" class="toast" role="status" aria-live="polite" hidden><span id="toast-text" class="grow"></span><button id="toast-close" type="button" aria-label="关闭通知">×</button></div>
<dialog id="update-dialog" class="dialog" aria-labelledby="update-heading"><div class="dialog-body"><div class="dialog-head"><h2 id="update-heading">WebCodex 在线升级</h2><button id="update-close" class="icon-btn" type="button" aria-label="关闭">×</button></div><p id="update-message" role="status">正在连接 XJB 更新源…</p><div id="update-details" class="runtime-meta"></div><div class="dialog-actions"><button id="update-cancel" class="btn" type="button">稍后</button><button id="update-install" class="btn primary" type="button" disabled>下载并安装</button></div></div></dialog>
<dialog id="confirm-dialog" class="dialog" aria-labelledby="dialog-heading">
  <div class="dialog-body">
    <div class="dialog-head"><div class="dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v5c0 5-5 9-8 10-3-1-8-5-8-10V6l8-3Z"/><path d="M12 8v5m0 3h.01"/></svg></div><h2 id="dialog-heading">确认配置变更</h2></div>
    <p id="dialog-description"></p>
    <ul id="dialog-changes"></ul>
  </div>
  <div class="dialog-footer"><button id="dialog-cancel" type="button" class="btn">取消</button><button id="dialog-confirm" type="button" class="btn primary">确认</button></div>
</dialog>
<script>
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const array = value => Array.isArray(value) ? value : [];
  const clone = value => JSON.parse(JSON.stringify(value));
  const get = (value, path, fallback) => { let result = value; for (const key of path.split('.')) { if (result == null) return fallback; result = result[key]; } return result === undefined ? fallback : result; };
  const set = (value, path, next) => { const keys = path.split('.'); let cursor = value; keys.slice(0,-1).forEach(key => { if (!cursor[key] || typeof cursor[key] !== 'object') cursor[key] = {}; cursor = cursor[key]; }); cursor[keys[keys.length-1]] = next; };
  const make = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = String(text); if (className) node.className = className; return node; };
  const put = (id, value) => { $(id).textContent = value === undefined || value === null || value === '' ? '—' : String(value); };
  const svg = name => { const node = document.createElementNS('http://www.w3.org/2000/svg','svg'); node.setAttribute('viewBox','0 0 24 24'); node.setAttribute('aria-hidden','true'); const p = document.createElementNS('http://www.w3.org/2000/svg','path'); const icons = { folder:'M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', terminal:'m4 7 5 5-5 5m9 0h7', history:'M3 12a9 9 0 1 0 3-7M3 3v6h6m3-2v5l3 2', activity:'M3 12h4l3-8 4 16 3-8h4', plus:'M12 5v14M5 12h14', lock:'M6 10h12v11H6V10Zm2 0V7a4 4 0 0 1 8 0v3' }; p.setAttribute('d',icons[name] || icons.folder); node.append(p); return node; };
  const storageKey = 'webcodex.local-panel.token.v1';
  const state = { token:'',baseline:null,draft:null,revision:'',readOnly:{},secretStatus:{},secrets:{},busy:false,page:'overview',runtime:{},runtimeLoaded:false,runtimeSequence:0,accessCheck:null,configPath:'',format:'',restartRequired:false,reloadRequired:false,loadSequence:0,errors:[],pendingFocus:null,verificationStartedAt:0,update:null,updating:false };
  const controls=new Map();
  const safeIssueMessages=new Set(${JSON.stringify(PANEL_SAFE_ISSUE_MESSAGES)});
  const fieldRanges=${JSON.stringify(PANEL_FIELD_RANGES)};
  const titles = { overview:'概览',workspaces:'工作区',features:'功能与权限',connection:'连接设置',advanced:'高级设置' };
  const knownErrors = { CONFIG_CONFLICT:'配置已被外部修改，请撤销草稿并重新载入。', CONFIG_LOCKED:'另一个配置操作正在进行，请稍后重试。', CONFIG_ERROR:'配置未通过校验，请检查标出的字段。', CONFIG_VALIDATION_ERROR:'配置未通过校验，请检查字段值。', PANEL_CONFIG_INVALID:'配置未通过校验。', CONFIG_PATH_DENIED:'路径不符合本机访问策略。', CONFIG_EDIT_UNSUPPORTED:'当前 TOML 结构不支持保留注释编辑，未保存。请简化配置文件结构。', CONFIG_MIGRATION_REQUIRED:'控制中心需要第 2 版统一配置，请先完成迁移。', PANEL_EXTERNAL_SERVICE:'服务由外部终端启动，请先在原窗口停止后再由此管理。', PANEL_RUNTIME_EXTERNAL:'服务由外部终端启动，请先在原窗口停止后再由此管理。', PANEL_JOBS_ACTIVE:'存在活动作业，请等作业结束后再停止或重启。', PANEL_JOBS_UNVERIFIED:'无法确认活动作业状态，已保留当前服务。', PANEL_STOP_TIMEOUT:'服务尚未停止，未启动新进程，请稍后刷新。', PANEL_STATE_UNAVAILABLE:'无法验证启动器或作业状态，请检查诊断。', PANEL_EXECUTABLE_ARGS_PROTECTED:'旧版程序包含固定参数，请在本机配置文件中修改后重载。', WORKTREE_AUTHORIZATION_REQUIRED:'关联 Git worktree 需先通过本机 workspace 命令登记。', TUNNEL_DISABLED:'官方隧道未启用，请在连接设置启用并保存，或改用 HTTP 传输。', TUNNEL_ALREADY_RUNNING:'该隧道已有运行中的启动器，请检查原终端。', PANEL_RUNTIME_BUSY:'服务正在切换状态，请稍后重试。', PANEL_BUSY:'本机正在处理另一个请求，请稍后重试。', PANEL_ACTION_DENIED:'当前状态不支持此操作，请刷新状态。' };
  let toastTimer; let dialogResolve;
  function toast(message, error=false) { clearTimeout(toastTimer); put('toast-text',message); $('toast').dataset.state=error?'error':'ok'; $('toast').hidden=false; toastTimer=setTimeout(()=>{$('toast').hidden=true;},error?10000:5000); }
  function notice(message, kind='ok') { put('notice-text',message); $('global-notice').dataset.state=kind; $('global-notice').hidden=!message; }
  function dirtyDiff(before,after) { if (JSON.stringify(before)===JSON.stringify(after)) return undefined; if (Array.isArray(after)||after===null||typeof after!=='object') return after; const out={}; for(const key of Object.keys(after)) { const next=dirtyDiff(object(before)[key],after[key]); if(next!==undefined) out[key]=next; } return Object.keys(out).length?out:undefined; }
  function patch() { return state.baseline&&state.draft ? dirtyDiff(state.baseline,state.draft)||{} : {}; }
  function isDirty() { return Object.keys(patch()).length>0 || Object.keys(state.secrets).length>0; }
  function dirtyChanged() { const count=Object.keys(patch()).length+Object.keys(state.secrets).length; const dirty=count>0; put('save-summary',dirty?'有 '+count+' 组未保存更改':state.restartRequired?'配置已保存，等待重启':'所有更改已保存'); put('save-note',dirty?'草稿未保存，服务权限未变更':state.restartRequired?'重启后生效':'与磁盘配置同步'); put('overview-draft',dirty?'有未保存更改':state.restartRequired?'重启后生效':'配置已同步'); $('overview-draft').dataset.state=dirty||state.restartRequired?'warning':'ok'; $('discard').disabled=state.busy||!dirty; $('validate').disabled=state.busy||!state.draft; $('save').disabled=state.busy||!dirty; refreshRuntimeButtons(); }
  function edit(path,value) { if(!state.draft) return; set(state.draft,path,value); clearErrors(path); dirtyChanged(); }
  function busy(value) { state.busy=value; $('refresh').disabled=value; $('update-check').disabled=value; $('connection-refresh').disabled=value; $('access-check').disabled=value||!state.draft; $('add-workspace').disabled=value||!state.draft; document.querySelectorAll('[data-editor]').forEach(node=>{node.disabled=value;}); dirtyChanged(); if(!value&&state.pendingFocus){const issue=state.pendingFocus;state.pendingFocus=null;focusIssue(issue);} }
  function fail(error) { let message=error&&error.safe?error.message:'无法完成本机请求，请确认服务运行后重试。';if(error&&error.validation){showErrors(array(error.issues));message=state.errors.length?'发现 '+state.errors.length+' 项配置问题，未保存、未重启。':'配置未通过校验，服务未提供可定位的字段，未保存、未重启。';if(error.code&&Object.hasOwn(knownErrors,error.code))message+=' ['+error.code+']';} toast(message,true); notice(message,'error'); }
  async function api(route,body,isCurrent=()=>true) {
    if(!state.token) throw Object.assign(new Error('面板凭据已失效，请运行 panel 命令重新打开链接。'),{safe:true});
    const url=new URL(route,location.origin); if(url.origin!==location.origin||!url.pathname.startsWith('/api/')||url.hash||url.username||url.password) throw new Error('Invalid local route');
    const controller=new AbortController(); const timeout=setTimeout(()=>controller.abort(),35000);
    try { const response=await fetch(url.href,{method:body===undefined?'GET':'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+state.token,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      let result={}; try{result=object(await response.json());}catch{}
      if(!isCurrent())throw new Error('Superseded local response');
      if(response.status===401){state.token='';try{sessionStorage.removeItem(storageKey);}catch{}$('local-dot').dataset.state='error';put('local-status','需要重新连接');throw Object.assign(new Error('面板凭据已失效，请从本机重新打开面板。'),{safe:true});}
      if(!response.ok||result.ok===false){const err=object(result.error);const code=typeof err.code==='string'?err.code:'';const issues=normalizeIssues(err,result);const validation=issues.length>0||['PANEL_CONFIG_INVALID','CONFIG_ERROR','CONFIG_VALIDATION_ERROR','CONFIG_PATH_DENIED'].includes(code);const suffix=code?' ['+code+']':'';const serverMessage=typeof err.message==='string'&&err.message.length>0&&err.message.length<=240?err.message:'';const message=knownErrors[code]||serverMessage||'本机服务拒绝了此操作，请检查配置后重试。';throw Object.assign(new Error(message+suffix),{safe:true,code,issues,validation});}
      return result;
    }finally{clearTimeout(timeout);}
  }
  function navigate(page) { if(!Object.hasOwn(titles,page)) return; state.page=page; document.querySelectorAll('[data-page]').forEach(node=>{node.hidden=node.dataset.page!==page;});document.querySelectorAll('[data-nav]').forEach(node=>{if(node.dataset.nav===page) node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');});put('breadcrumb',titles[page]);window.scrollTo({top:0,behavior:'instant'}); }
  function pageFor(path){if(path==='device.name')return 'overview';if(path.startsWith('workspaces'))return 'workspaces';if(/^(?:tunnel|http|server|secrets)(?:\.|$)/.test(path))return 'connection';if(['execution.mode','execution.commandPolicy','codexSessions.enabled','codexSessions.home','diagnostics.enabled','diagnostics.maxEvents'].includes(path)||path.startsWith('fileWidget.'))return 'features';return 'advanced';}
  function registerControl(path,label,input,box){const error=make('small',undefined,'field-error');error.id=input.id+'-error';error.hidden=true;box.append(error);const workspace=/^workspaces\.(\d+)\./.exec(path);controls.set(path,{input,error,label:workspace?'第 '+(Number(workspace[1])+1)+' 个工作区 · '+label:label,page:pageFor(path),describedBy:input.getAttribute('aria-describedby')||''});}
  function normalizeIssues(error,result){const details=object(error.details);const candidates=[...array(error.issues),...array(error.fields),...array(details.issues),...array(details.fields),...array(result.issues)];const found=new Map();const groups={device:'设备设置',workspaces:'工作区设置',execution:'命令执行设置',codexSessions:'Codex 会话设置',diagnostics:'诊断设置',tunnel:'隧道设置',server:'传输设置',http:'HTTP 设置',localPanel:'面板设置',limits:'文件读写限制',binaryInputs:'分块写回限制',fileImports:'文件导入限制',fileBatches:'批量文件限制',tasks:'任务限制',projectContext:'项目上下文限制',fileWidget:'文件组件设置',secrets:'访问密钥'};
    for(const raw of candidates){const entry=object(raw);let field=typeof raw==='string'?raw:typeof entry.field==='string'?entry.field:typeof entry.path==='string'?entry.path:Array.isArray(entry.path)&&entry.path.every(part=>typeof part==='string'||Number.isInteger(part))?entry.path.join('.'):'';if(field.length>160)continue;field=field.replace(/^patch\./,'');let target=field,label;const aliases={'execution.commandPolicy':'execution.mode','tunnel.apiKey':'secrets.tunnelApiKey','http.bearerToken':'secrets.httpBearerToken'};if(Object.hasOwn(aliases,field))target=aliases[field];if(/^execution\.executables(?:\.(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])(?:\.(?:alias|command|prefix_arg_count))?)?$/.test(field)||/^workspaces\.(?:[0-9]|[12][0-9]|3[01])\.executionProfile$/.test(field)){target='execution.mode';label='旧版执行配置（需检查本机配置文件）';}if(!controls.has(target)){const group=Object.hasOwn(groups,field)?field:/^workspaces\.(?:[0-9]|[12][0-9]|3[01])$/.test(field)?field:null;if(!group)continue;target=[...controls.keys()].find(key=>key.startsWith(group+'.'));if(!target)continue;label=Object.hasOwn(groups,field)?groups[field]:'第 '+(Number(field.split('.')[1])+1)+' 个工作区';}const control=controls.get(target);if(found.has(field))continue;found.set(field,{field,target,label:label||control.label,page:control.page,message:safeIssueMessages.has(entry.message)?entry.message:'请检查此项的格式、类型和允许值。'});if(found.size===24)break;}return [...found.values()];}
  function renderErrors(){for(const control of controls.values()){control.input.removeAttribute('aria-invalid');if(control.describedBy)control.input.setAttribute('aria-describedby',control.describedBy);else control.input.removeAttribute('aria-describedby');control.error.textContent='';control.error.hidden=true;}const list=$('validation-list');list.replaceChildren();for(const issue of state.errors){const control=controls.get(issue.target);if(control){control.input.setAttribute('aria-invalid','true');control.input.setAttribute('aria-describedby',[control.describedBy,control.error.id].filter(Boolean).join(' '));control.error.textContent=issue.message;control.error.hidden=false;}const item=make('li');const link=make('button',titles[issue.page]+' → '+issue.label+'：'+issue.message);link.type='button';link.addEventListener('click',()=>focusIssue(issue));item.append(link);list.append(item);}$('validation-summary').hidden=!state.errors.length;put('validation-heading','请修正以下 '+state.errors.length+' 项设置');}
  function focusIssue(issue){const control=controls.get(issue.target);if(!control)return;navigate(control.page);control.input.focus({preventScroll:true});control.input.scrollIntoView({block:'center',behavior:'smooth'});}
  function showErrors(issues){state.errors=issues;renderErrors();if(issues.length){if(state.busy)state.pendingFocus=issues[0];else focusIssue(issues[0]);}}
  function clearErrors(path){state.errors=path?state.errors.filter(issue=>issue.field!==path&&issue.target!==path&&!issue.field.startsWith(path+'.')&&!path.startsWith(issue.field+'.')):[];if(!path)state.pendingFocus=null;renderErrors();if(!state.errors.length&&$('global-notice').dataset.state==='error')$('global-notice').hidden=true;}
  function renderExecution(){const input=feature('feature-execution','execution.mode','本机命令执行','允许运行当前账户有权执行的本机命令','terminal',{map:['trusted-host','disabled'],default:'disabled',tone:'green'});input.addEventListener('change',()=>{if(input.checked){set(state.draft,'execution.commandPolicy','all');clearErrors('execution.commandPolicy');dirtyChanged();}renderExecution();});if(get(state.draft,'execution.mode','disabled')==='trusted-host'&&get(state.draft,'execution.commandPolicy','allowlist')!=='all'){const note=make('div',undefined,'legacy-execution');note.append(make('p','当前为旧版受限执行设置，可关闭或改为统一开启。'));const adopt=make('button','改为统一开启','btn small');adopt.type='button';adopt.dataset.editor='true';adopt.disabled=state.busy;adopt.addEventListener('click',()=>{edit('execution.mode','trusted-host');edit('execution.commandPolicy','all');renderExecution();});note.append(adopt);$('feature-execution').append(note);}renderErrors();}
  function fullAccessConfigured(value=state.draft){const workspaces=array(object(value).workspaces).filter(w=>w.enabled!==false);return workspaces.length>0&&workspaces.every(w=>w.readOnly!==true)&&get(value,'execution.mode','disabled')==='trusted-host'&&get(value,'execution.commandPolicy','allowlist')==='all';}
  function renderAccessSummary(){const configured=fullAccessConfigured();put('full-access-status',configured?'已配置':'未完全开放');$('full-access-status').dataset.state=configured?'ok':'warning';const host=$('access-results');if(!state.accessCheck){host.replaceChildren(make('div','尚未运行权限检测','empty'));return;}host.replaceChildren();const result=object(state.accessCheck),execution=object(result.execution);const command=make('div',undefined,'access-row');const commandLabel=execution.status==='ready'?'已开放，子进程启动通过':execution.status==='process-failed'?'子进程启动失败':'未完全开放 · '+(execution.command_policy||execution.status||'未知');const commandPill=make('span',commandLabel+(execution.error_code?' ['+execution.error_code+']':''),'pill');commandPill.dataset.state=execution.status==='ready'?'ok':execution.status==='process-failed'?'error':'warning';command.append(make('strong','本机命令'),commandPill);host.append(command);for(const item of array(result.workspaces)){const row=make('div',undefined,'access-row');const labels={passed:'写入、读回、删除通过',disabled:'已停用','read-only':'配置为只读',unavailable:'目录不可用','os-write-denied':'系统账户拒绝写入','write-failed':'写入失败','cleanup-failed':'临时文件删除失败'};const pill=make('span',(labels[item.status]||'状态未知')+(item.error_code?' ['+item.error_code+']':''),'pill');pill.dataset.state=item.status==='passed'?'ok':['read-only','disabled'].includes(item.status)?'warning':'error';row.append(make('strong',item.name||item.workspace_id||'工作区'),pill);host.append(row);}}
  function enableFullAccess(){if(state.busy||!state.draft)return;set(state.draft,'execution.mode','trusted-host');set(state.draft,'execution.commandPolicy','all');array(state.draft.workspaces).forEach(w=>{if(w.enabled!==false)w.readOnly=false;});state.accessCheck=null;renderExecution();renderWorkspaces();renderAccessSummary();dirtyChanged();toast('已写入草稿，请保存并重启生效');}
  async function checkAccess(){if(state.busy||!state.draft)return;busy(true);$('access-results').replaceChildren(make('div','正在检测权限…','empty'));try{const result=await api('/api/access-check',{});state.accessCheck=result;renderAccessSummary();const passed=result.full_access_ready===true;notice(passed?'权限检测通过。':'权限检测发现受限或不可写项，请查看下方结果。',passed?'ok':'warning');toast(passed?'权限检测通过':'检测发现阻塞项',!passed);}catch(error){renderAccessSummary();fail(error);}finally{busy(false);}}
  function formatScaled(raw,scale){if(raw===null||raw===undefined||raw==='')return '';const n=Number(raw)/scale;if(!Number.isFinite(n))return '';if(Number.isInteger(n))return String(n);return String(Number(n.toFixed(scale>=60000?2:3)));}
  function formatBound(raw,scale,unit){const v=formatScaled(raw,scale);return v+' '+unit;}
  function field(parent,path,label,options={}) {
    const scale=options.scale||1;const unit=options.unit||'';
    if(options.number&&Object.hasOwn(fieldRanges,path)){
      const bounds=fieldRanges[path];
      const rangeText=unit?(bounds[0]/scale<0.01?'上限 '+formatBound(bounds[1],scale,unit):'范围 '+formatScaled(bounds[0],scale)+'–'+formatBound(bounds[1],scale,unit)):'范围 '+bounds[0]+'–'+bounds[1];
      options={...options,min:bounds[0]/scale,max:bounds[1]/scale,help:(options.help?options.help+' · ':'')+rangeText};
    }
    const box=make('div',undefined,'field'+(options.full?' full':'')); const id='field-'+path.replace(/[^a-zA-Z0-9_-]/g,'-'); const title=make('label',label);title.htmlFor=id;box.append(title);let input;
    if(options.options){input=make('select');for(const item of options.options){const opt=make('option',item[1]);opt.value=item[0];input.append(opt);}}else{input=make('input');input.type=options.number?'number':'text';input.autocomplete='off';input.spellcheck=false;if(options.number){input.step=scale>1?'any':'1';if(options.min!==undefined)input.min=String(scale>1?Number(options.min.toFixed(4)):options.min);if(options.max!==undefined)input.max=String(scale>1?Number(options.max.toFixed(4)):options.max);}if(options.placeholder)input.placeholder=options.placeholder;}
    input.id=id; input.dataset.editor='true'; input.disabled=state.busy; const rawValue=get(state.draft,path,options.default===undefined?'':options.default);input.value=rawValue===null?'':(options.number&&scale>1?formatScaled(rawValue,scale):String(rawValue));if(options.mono)input.classList.add('mono');
    input.addEventListener('input',()=>{let value=input.value;if(options.number){if(value==='')value=null;else{const parsed=Number(value);value=scale>1&&Number.isFinite(parsed)?Math.round(parsed*scale):parsed;}}else if(options.nullable&&value==='')value=null;edit(path,value);});
    if(unit){const wrap=make('div',undefined,'input-unit');wrap.append(input,make('span',unit,'unit-tag'));box.append(wrap);}else{box.append(input);}
    if(options.help){const help=make('small',options.help);help.id=id+'-help';input.setAttribute('aria-describedby',help.id);box.append(help);}parent.append(box);registerControl(path,label,input,box);return input;
  }
  function toggle(parent,path,label,options={}) {const wrapper=make('label',undefined,'switch');const input=make('input');input.type='checkbox';input.dataset.editor='true';input.disabled=state.busy;input.setAttribute('aria-label',label);input.checked=options.map?get(state.draft,path,options.default)===options.map[0]:Boolean(get(state.draft,path,options.default));const track=make('span',undefined,'switch-track');track.setAttribute('aria-hidden','true');wrapper.append(input,track);if(options.text){const txt=make('span',input.checked?'已开启':'已关闭','switch-text');wrapper.append(txt);input.addEventListener('change',()=>{txt.textContent=input.checked?'已开启':'已关闭';});}input.addEventListener('change',()=>{edit(path,options.map?(input.checked?options.map[0]:options.map[1]):input.checked);});parent.append(wrapper);input.id='field-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');registerControl(path,label,input,wrapper);return input;}
  function feature(parentId,path,title,description,icon,options={}){const host=$(parentId);host.replaceChildren();const row=make('div',undefined,'feature');const symbol=make('div',undefined,'feature-symbol'+(options.tone?' '+options.tone:''));symbol.append(svg(icon));const words=make('div',undefined,'grow');words.append(make('h3',title));if(description)words.append(make('p',description));row.append(symbol,words);const input=toggle(row,path,title,options);host.append(row);return input;}
  function secret(parentId,key,title){const host=$(parentId);host.replaceChildren();const box=make('div',undefined,'field');const label=make('label',title);label.htmlFor='secret-'+key;const status=make('span',state.secretStatus[key]?'已配置':'未配置','secret-state');label.append(status);const row=make('div',undefined,'secret-row');const input=make('input');input.id='secret-'+key;input.type='password';input.autocomplete='new-password';input.spellcheck=false;input.dataset.editor='true';input.disabled=state.busy;input.placeholder=state.secretStatus[key]?'留空保留现有密钥':'输入密钥';input.value=typeof state.secrets[key]==='string'?state.secrets[key]:'';const clear=make('button','清除','btn small');clear.type='button';clear.dataset.editor='true';const help=make('small','留空保持不变，保存后不回显。');
    input.addEventListener('input',()=>{clearErrors('secrets.'+key);if(input.value)state.secrets[key]=input.value;else delete state.secrets[key];status.textContent=input.value?'将更新':state.secretStatus[key]?'已配置':'未配置';clear.textContent='清除';dirtyChanged();});
    clear.addEventListener('click',()=>{clearErrors('secrets.'+key);if(state.secrets[key]===null){delete state.secrets[key];status.textContent=state.secretStatus[key]?'已配置':'未配置';clear.textContent='清除';}else{state.secrets[key]=null;input.value='';status.textContent='保存时清除';clear.textContent='撤销清除';}dirtyChanged();});row.append(input,clear);box.append(label,row,help);host.append(box);registerControl('secrets.'+key,title,input,box);
  }
  function renderWorkspaces(){for(const key of controls.keys()){if(key.startsWith('workspaces.'))controls.delete(key);}const host=$('workspace-editors');host.replaceChildren();array(state.draft.workspaces).forEach((workspace,index)=>{const w=object(workspace);const card=make('section',undefined,'card');const head=make('div',undefined,'workspace-edit-head');const icon=make('div',undefined,'folder-icon');icon.append(svg('folder'));const names=make('div',undefined,'grow');const title=make('h2',w.name||'未命名工作区');names.append(title,make('div',w.id||'保存时生成','workspace-id'));head.append(icon,names);const badge=make('span',w.readOnly?'只读':'可读写','pill');badge.dataset.state=w.readOnly?'':'ok';head.append(badge);const body=make('div',undefined,'workspace-edit-body');const grid=make('div',undefined,'field-grid');const name=field(grid,'workspaces.'+index+'.name','工作区名称',{placeholder:'工作区名称'});name.addEventListener('input',()=>{title.textContent=name.value||'未命名工作区';});field(grid,'workspaces.'+index+'.onUnavailable','目录不可用时',{default:'error',options:[['error','报错并提示'],['skip','跳过']]});field(grid,'workspaces.'+index+'.root','本机目录',{full:true,mono:true,placeholder:'绝对路径或配置变量'});body.append(grid);const enabled=make('div',undefined,'workspace-options');enabled.append(make('span','启用'));toggle(enabled,'workspaces.'+index+'.enabled','启用 '+(w.name||'工作区'),{default:true,text:true});body.append(enabled);const readonly=make('div',undefined,'workspace-options');readonly.append(make('span','只读访问（禁止写入）'));const ro=toggle(readonly,'workspaces.'+index+'.readOnly',(w.name||'工作区')+' 只读访问',{default:false});ro.addEventListener('change',()=>{badge.textContent=ro.checked?'只读':'可读写';badge.dataset.state=ro.checked?'':'ok';});body.append(readonly);const footer=make('div',undefined,'remove-workspace');footer.append(make('span','移除配置不删除磁盘文件'));const remove=make('button','移除','btn ghost small');remove.type='button';remove.dataset.editor='true';remove.addEventListener('click',()=>{state.draft.workspaces.splice(index,1);clearErrors('workspaces');renderWorkspaces();dirtyChanged();toast('已从草稿移除工作区');});footer.append(remove);card.append(head,body,footer);host.append(card);});const add=make('button',undefined,'add-workspace');add.type='button';add.dataset.editor='true';add.append(svg('plus'),make('strong','添加工作区'));add.addEventListener('click',addWorkspace);host.append(add);renderErrors();}
  function addWorkspace(){if(!state.draft||state.busy)return;if(!Array.isArray(state.draft.workspaces))state.draft.workspaces=[];state.draft.workspaces.push({id:'ws_'+crypto.randomUUID().replace(/-/g,''),name:'新工作区',root:'',readOnly:false,enabled:true,onUnavailable:'error'});renderWorkspaces();dirtyChanged();const inputs=$('workspace-editors').querySelectorAll('input[id$="-name"]');if(inputs.length)inputs[inputs.length-1].focus();}
  const KB=1024, MB=1048576, SEC=1000, MIN=60000;
  const numericSections=[
    ['文件读写限制','green','folder',[
      ['limits.readMaxBytes','单次文本读取上限',65536,KB,'KB','单次读取文本文件的最大体积'],
      ['limits.fileReadMaxBytes','完整文件读取上限',16777216,MB,'MB','整文件读取或计算哈希的体积上限'],
      ['limits.writeMaxBytes','单次文本写入上限',1048576,MB,'MB','单次写入文本文件的最大体积'],
      ['limits.binaryWriteMaxBytes','二进制文件写入上限',33554432,MB,'MB','保存图片、PDF 等二进制文件的上限'],
      ['limits.inlineBinaryWriteMaxBytes','单次直接写回上限',262144,KB,'KB','不分块直接写回二进制文件的体积上限'],
      ['limits.fileTransferMaxBytes','原文件直传上限',4194304,MB,'MB','直接传给对话的原文件体积上限'],
      ['limits.searchMaxResults','搜索结果条数',100,1,'条','单次全文搜索最多返回的匹配结果'],
      ['limits.listMaxEntries','目录列表条数',200,1,'项','单次列出目录最多显示的文件与文件夹']]],
    ['大文件分块回写','','activity',[
      ['binaryInputs.chunkMaxBytes','单个分块大小',65536,KB,'KB','大文件分块写入时每次传输的块大小'],
      ['binaryInputs.maxSessions','并发接收文件数',4,1,'个','同时进行分块写入的文件数量上限'],
      ['binaryInputs.maxCacheBytes','分块缓存总量',67108864,MB,'MB','暂存未完成分块文件的总缓存上限'],
      ['binaryInputs.ttlMs','空闲过期时间',900000,MIN,'分钟','分块写入无操作后自动清理的时长']]],
    ['命令执行限制','amber','terminal',[
      ['execution.maxConcurrent','最大并发命令数',2,1,'个','同一时间最多运行的本机命令数'],
      ['execution.defaultTimeoutMs','默认命令超时',60000,SEC,'秒','未指定超时时单条命令的默认限时'],
      ['execution.maxTimeoutMs','最长命令超时',600000,SEC,'秒','单条命令允许设置的最长运行时限'],
      ['execution.maxOutputBytes','命令输出上限',5242880,MB,'MB','单条命令最多保留的日志输出体积'],
      ['execution.defaultWaitMs','默认等待时间',1000,SEC,'秒','启动命令后默认同步等待结果的时长'],
      ['execution.maxWaitMs','最大等待时间',20000,SEC,'秒','单次查询命令状态最多等待的时长'],
      ['execution.stdinMaxBytes','单次输入上限',65536,KB,'KB','单次向运行中命令写入内容的大小'],
      ['execution.stdinMaxTotalBytes','累计输入上限',1048576,MB,'MB','单条命令累计可接收的输入总量'],
      ['execution.stdinWriteTimeoutMs','输入写入超时',5000,SEC,'秒','向命令写入标准输入的超时时间']]],
    ['文件组件与任务快照','violet','folder',[
      ['limits.fileWidgetUploadMaxBytes','组件原文件上限',104857600,MB,'MB','文件组件允许上传的最大原文件体积'],
      ['limits.fileWidgetChunkMaxBytes','组件读取分块',65536,KB,'KB','组件从本机读取原文件的分块大小'],
      ['limits.fileWidgetCacheMaxBytes','组件缓存上限',33554432,MB,'MB','组件待传文件快照占用的缓存上限'],
      ['limits.fileWidgetTicketTtlMs','读取凭据有效期',300000,MIN,'分钟','组件临时读取凭据的有效时长'],
      ['fileBatches.maxFiles','单批文件数量',20,1,'个','单次批量读取最多包含的文件数'],
      ['fileBatches.maxTotalBytes','单批文本总量',4194304,MB,'MB','单次批量读取文本文件的总体积上限'],
      ['fileBatches.binaryMaxTotalBytes','单批二进制总量',134217728,MB,'MB','单次批量读取二进制文件的总体积上限'],
      ['tasks.maxSnapshotBytes','任务快照上限',16777216,MB,'MB','任务回滚快照允许占用的总大小']]],
    ['会话与项目上下文','violet','history',[
      ['codexSessions.maxWindowsPerRequest','单次历史扫描批次',4,1,'批','单次查询 Codex 历史最多扫描的窗口数'],
      ['codexSessions.maxRecordBytes','单条历史记录上限',1048576,KB,'KB','单条 Codex 会话记录的最大读取体积'],
      ['projectContext.maxDepth','目录扫描深度',32,1,'层','生成项目概览时的最大目录递归层数'],
      ['projectContext.maxFileBytes','单文件上下文上限',65536,KB,'KB','项目概览读取单个文件的最大体积'],
      ['projectContext.maxTotalBytes','上下文总量上限',262144,KB,'KB','项目概览汇总输出的总大小上限'],
      ['tasks.maxTasksPerWorkspace','每工作区任务数',100,1,'个','单个工作区最多保留的历史任务数'],
      ['tasks.maxRevisionsPerTask','每任务版本数',100,1,'个','单个任务最多保留的修改版本数'],
      ['tasks.maxTrackedFiles','单任务跟踪文件数',20,1,'个','单个任务最多关联跟踪的文件数'],
      ['fileImports.maxAttempts','链接导入重试次数',3,1,'次','下载导入远程文件失败时的重试次数'],
      ['fileImports.downloadTimeoutMs','链接导入超时',60000,SEC,'秒','下载导入远程文件的超时时长']]]
  ];
  function renderFields(){controls.clear();for(const id of ['device-field','codex-fields','diagnostic-fields','widget-fields','tunnel-fields','transport-fields','tunnel-toggle','advanced-sections'])$(id).replaceChildren();field($('device-field'),'device.name','设备名称',{placeholder:'设备名称'});renderExecution();feature('feature-codex','codexSessions.enabled','Codex 历史会话','只读读取本机历史会话','history',{default:false,tone:'violet'});field($('codex-fields'),'codexSessions.home','Codex 数据目录',{nullable:true,mono:true,placeholder:'D:/CodexData'});feature('feature-diagnostics','diagnostics.enabled','诊断记录','记录协议事件与错误码','activity',{default:true,tone:'violet'});field($('diagnostic-fields'),'diagnostics.maxEvents','最多保留事件数',{number:true,min:1,default:1000});field($('widget-fields'),'fileWidget.mode','组件交互模式',{full:true,default:'automatic',options:[['automatic','自动'],['manual','手动']]});const compact=make('div',undefined,'workspace-options field full');compact.append(make('span','紧凑布局'));toggle(compact,'fileWidget.compact','使用紧凑组件',{default:true});$('widget-fields').append(compact);const close=make('div',undefined,'workspace-options field full');close.append(make('span','发送后自动收起'));toggle(close,'fileWidget.closeAfterSend','发送后自动收起',{default:true});$('widget-fields').append(close);
    toggle($('tunnel-toggle'),'tunnel.enabled','启用官方 MCP 隧道',{default:false});field($('tunnel-fields'),'tunnel.id','Tunnel ID',{full:true,mono:true,placeholder:'tunnel_...'});field($('tunnel-fields'),'tunnel.clientPath','客户端路径',{full:true,mono:true,default:'auto',placeholder:'auto'});field($('tunnel-fields'),'tunnel.clientVersion','客户端版本',{default:'auto',placeholder:'auto'});field($('tunnel-fields'),'tunnel.clientSha256','客户端 SHA-256',{mono:true,nullable:true,placeholder:'可选 64 位哈希'});field($('tunnel-fields'),'tunnel.proxyUrl','代理地址',{full:true,mono:true,placeholder:'http://127.0.0.1:7890',help:'可选，不含用户名和密码'});secret('tunnel-secret','tunnelApiKey','OpenAI API key');field($('transport-fields'),'server.transport','默认 MCP 传输',{default:'stdio',options:[['stdio','stdio'],['http','HTTP 本机接口']]});field($('transport-fields'),'http.port','HTTP 端口',{number:true,min:1,max:65535,default:8765,help:'仅 HTTP 模式使用'});secret('http-secret','httpBearerToken','HTTP 访问令牌');
    const local=make('section',undefined,'card');const localHead=make('div',undefined,'card-head');const localTitle=make('h2');const localChip=make('span',undefined,'icon-chip');localChip.append(svg('terminal'));localTitle.append(localChip,make('span','本地控制中心与路径'));localHead.append(localTitle);const localBody=make('div',undefined,'card-body');const localGrid=make('div',undefined,'field-grid');field(localGrid,'localPanel.port','面板监听端口',{number:true,min:1,max:65535,default:8767,help:'修改后需重启并重新打开面板'});field(localGrid,'nodePath','Node.js 路径',{mono:true,default:'auto',placeholder:'auto',help:'填 auto 自动探测'});field(localGrid,'gitPath','Git 路径',{mono:true,default:'auto',placeholder:'auto',help:'填 auto 自动探测'});field(localGrid,'rgPath','ripgrep 路径',{mono:true,default:'auto',placeholder:'auto',help:'填 auto 自动探测'});field(localGrid,'toolsDir','工具存放目录',{mono:true,full:true,help:'修改后不会自动移动现有工具文件'});localBody.append(localGrid);local.append(localHead,localBody);$('advanced-sections').append(local);
    numericSections.forEach(section=>{const card=make('section',undefined,'card');const head=make('div',undefined,'card-head');const heading=make('h2');const chip=make('span',undefined,'icon-chip'+(section[1]?' '+section[1]:''));chip.append(svg(section[2]));heading.append(chip,make('span',section[0]));head.append(heading);const body=make('div',undefined,'card-body');const grid=make('div',undefined,'field-grid');section[3].forEach(item=>field(grid,item[0],item[1],{number:true,default:item[2],scale:item[3],unit:item[4],help:item[5]}));body.append(grid);card.append(head,body);$('advanced-sections').append(card);});renderWorkspaces();renderAccessSummary();
  }
  function renderOverview(){
    const c=state.baseline||{};
    const enabled=array(c.workspaces).filter(w=>w.enabled!==false), readOnly=enabled.length>0&&enabled.every(w=>w.readOnly===true), writable=enabled.every(w=>w.readOnly!==true), execution=get(c,'execution.mode','disabled');
    $('permission-preset').value=readOnly&&execution==='disabled'?'read':writable&&execution==='disabled'?'edit':writable&&execution==='trusted-host'&&get(c,'execution.commandPolicy','all')==='all'?'commands':'custom';
    $('setup-guide').hidden=get(c,'server.transport','stdio')!=='stdio'||!!(get(c,'tunnel.enabled',false)&&get(c,'tunnel.id','')&&state.secretStatus.tunnelApiKey);
    put('summary-device',get(c,'device.name','本机'));put('device-id',state.readOnly.device_id||get(c,'device.id','—'));put('config-file',state.configPath);put('config-format',String(state.format||'').toUpperCase());const workspaces=array(c.workspaces);put('stat-workspaces',workspaces.length);put('stat-workspace-sub',workspaces.filter(w=>w.enabled!==false).length+' 个已启用');put('stat-execution',get(c,'execution.mode','disabled')!=='trusted-host'?'已关闭':get(c,'execution.commandPolicy','allowlist')==='all'?'已开启':'旧版受限');put('stat-codex',get(c,'codexSessions.enabled',false)?'已开启':'已关闭');$('overview-workspaces').replaceChildren();if(!workspaces.length){$('overview-workspaces').append(make('div','尚未添加工作区','empty'));return;}workspaces.slice(0,4).forEach(w=>{const row=make('div',undefined,'workspace-row');const icon=make('div',undefined,'folder-icon');icon.append(svg('folder'));const words=make('div',undefined,'grow');words.append(make('strong',w.name||w.id||'工作区'),make('span',w.root||'未设置路径','path mono'));const badge=make('span',w.enabled===false?'已停用':w.readOnly?'只读':'可读写','pill');badge.dataset.state=w.enabled===false?'':w.readOnly?'':'ok';row.append(icon,words,badge);$('overview-workspaces').append(row);});if(workspaces.length>4)$('overview-workspaces').append(make('div','另有 '+(workspaces.length-4)+' 个工作区','empty'));}
  const runtimeLabels={stopped:'服务已停止',not_running:'服务未运行',running:'服务运行中',starting:'服务正在启动',stopping:'服务正在停止',restarting:'服务正在重启',external:'由原终端运行',external_running:'由原终端运行',failed:'服务启动失败',unknown:'运行状态待确认',connected:'隧道已连接',connected_waiting_calls:'隧道已连接',connected_tools_called:'隧道已连接',checking:'正在检查配置',doctor:'正在检查客户端',ready:'本机服务就绪'};
  function runtimeInfo(){const r=state.runtime;const raw=String(r.state||r.status||r.phase||'unknown');const owner=String(r.owner||r.ownership||'');const external=r.external===true||r.managed===false&&owner==='external'||owner==='external'||raw==='external'||raw==='external_running';const alive=r.running===true||['running','connected','connected_waiting_calls','connected_tools_called','ready'].includes(raw);const transition=['starting','stopping','restarting','checking','doctor'].includes(raw);return {raw,external,alive,transition};}
  function runtimeActionAllowed(action){
    if(!state.token||!state.runtimeLoaded)return false;
    const info=runtimeInfo(),actions=array(state.runtime.available_actions||state.runtime.actions);
    if(info.external||(actions.length&&!actions.includes(action)))return false;
    if(action==='stop')return (info.alive||info.transition)&&info.raw!=='stopping';
    return !state.reloadRequired&&!info.transition&&(action==='restart'||!info.alive);
  }
  function refreshRuntimeButtons(){
    for(const action of ['start','stop','restart'])$('runtime-'+action).disabled=state.busy||!runtimeActionAllowed(action);
    $('save-restart').disabled=!state.draft||$('runtime-restart').disabled;
  }
  function checkRuntimeAction(action){
    if(runtimeActionAllowed(action))return true;
    notice('服务状态已变化，操作已取消，请刷新状态后重试。','warning');return false;
  }
  function renderConnectionEvidence(){
    const r=state.runtime,t=object(r.tunnel),info=runtimeInfo(),verified=r.connected===true&&r.connection_verified!==false;
    put('evidence-local',info.alive||info.external?'进程已观测 · '+(info.external?'外部终端':'本地面板'):info.transition?'状态切换中':'未运行或待确认');
    const rateLimited=['rate_limited','rate_limit'].includes(t.state)||['rate_limited','rate_limit'].includes(t.last_error_category);
    const route=t.route_mode==='proxy'?'代理':t.route_mode==='direct'?'直连':'路径未确认';
    put('evidence-poll',r.transport==='http'?'HTTP 传输，未验证 ChatGPT 隧道':rateLimited?'本机健康检查观察到 429 限流 · '+route:t.poll_fresh===true&&verified?'轮询有效 · '+route+(Number.isFinite(t.poll_age_seconds)?' · '+t.poll_age_seconds+' 秒前':''):t.poll_fresh===false?'轮询未更新 · '+route:'轮询待确认 · '+route);
    const d=object(r.diagnostics);let calls='点击“复制只读测试”开始验证';
    if(state.verificationStartedAt){
      if(d.enabled===false)calls='诊断已关闭，无法确认请求是否到达';
      else if(d.available!==true)calls='诊断不可用，无法确认请求是否到达';
      else if(d.current_instance_only!==true)calls='实例身份未验证，请核对 ChatGPT 回执';
      else {const events=array(d.recent||d.events).filter(e=>e.method==='tools/call'&&Date.parse(e.started_at)>=state.verificationStartedAt);calls=['system_status','workspace_list'].map(tool=>{const e=events.find(item=>item.tool===tool);return tool+'：'+(!e?'尚未观测':e.outcome==='rejected'?'已拒绝'+(e.error_code?' ['+e.error_code+']':''):e.outcome==='responded'?'响应已发送':e.outcome==='received'?'已收到，等待响应':'响应未确认')+(e?' · '+e.started_at:'');}).join('；');}
    }
    put('evidence-calls',calls);
    const workspaces=array((state.baseline||{}).workspaces).filter(w=>w.enabled!==false);put('evidence-workspaces',workspaces.map(w=>(w.name||w.id)+'（'+(w.readOnly?'只读':'读写')+'）').join('、')||'没有已启用工作区');
    put('evidence-config',r.configuration_status==='unavailable'?'磁盘配置无法读取，运行中服务可能仍用旧配置':r.configuration_status==='changed'?'磁盘配置已变更，需重启生效':r.configuration_status==='current'?'与磁盘一致':'待确认');
  }
  async function copyVerification(){
    const prompt='使用 WebCodex 调用 system_status 和 workspace_list，告诉我设备名称、WebCodex 版本、工作区名称和读写权限。不要读取文件内容、修改文件或运行命令。';
    state.verificationStartedAt=Date.now();$('verification-request').value=prompt;$('verification-request').hidden=false;renderConnectionEvidence();
    try{if(typeof navigator==='undefined'||!navigator.clipboard)throw new Error('clipboard');await navigator.clipboard.writeText(prompt);put('verification-note','已复制（起点 '+new Date(state.verificationStartedAt).toLocaleTimeString('zh-CN')+'），请粘贴到 ChatGPT 对话并核对设备与版本。');}
    catch{$('verification-request').focus();$('verification-request').select();put('verification-note','测试语句已选中，请按 Ctrl+C 或 ⌘C 复制。');}
  }
  function applyPermissionPreset(){
    if(!state.draft||state.busy)return;const preset=$('permission-preset').value;if(!['read','edit','commands'].includes(preset))return;
    array(state.draft.workspaces).forEach(workspace=>{if(workspace.enabled!==false)workspace.readOnly=preset==='read';});
    set(state.draft,'execution.mode',preset==='commands'?'trusted-host':'disabled');if(preset==='commands')set(state.draft,'execution.commandPolicy','all');
    clearErrors('workspaces');clearErrors('execution');renderFields();dirtyChanged();toast('已应用到草稿，保存并重启后生效');
  }
  function renderRuntime(){
    const info=runtimeInfo(),r=state.runtime,t=object(r.tunnel),verified=r.connected===true&&r.connection_verified!==false,httpReady=r.transport==='http'&&verified;
    const waiting=['connected_no_tool_calls','connected_waiting_calls'].includes(t.state);
    let label=info.external?'发现已有启动器':httpReady?'本机 HTTP 已就绪':verified?(waiting?'隧道在线，等待 ChatGPT 首次调用':'隧道轮询已验证'):r.connection_verified===false&&info.alive?'连接待确认':info.raw==='running'?'本机已启动，等待连接':runtimeLabels[info.raw]||'运行状态待确认';
    put('runtime-heading',label);put('runtime-state',label);put('connection-runtime',label);put('connection-owner',info.external?'外部终端':r.managed===true||r.owner==='panel'||r.ownership==='panel'?'本地面板':'未启动');
    $('runtime-dot').dataset.state=info.external||r.configuration_status==='unavailable'?'warning':verified?'ok':['failed','error'].includes(info.raw)?'error':'warning';
    put('runtime-subtitle',info.external?'请先在原窗口停止后再由此管理。':httpReady?'本机 HTTP 接口已启动，尚未验证 ChatGPT 接入。':verified?'请复制只读测试，在 ChatGPT 核对设备与工作区；响应不代表已执行成功。':info.alive?'进程已启动，连接待确认。':info.transition?'状态切换中…':'服务未运行。');
    const detail=info.external?'检测到外部启动器锁。请先在原终端按 Ctrl+C 正常停止，再点击“启动服务”。':r.error_code?(knownErrors[r.error_code]||'请检查诊断后重试。')+' ['+r.error_code+']':typeof r.message==='string'?r.message:typeof r.note==='string'?r.note:'';
    put('runtime-detail',detail);$('runtime-detail').hidden=!detail;put('runtime-updated',r.health_checked_at||new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));
    if(r.managed===true&&typeof r.restart_required==='boolean')state.restartRequired=r.restart_required;renderConnectionEvidence();dirtyChanged();
  }
  function markRuntimeUnavailable(){state.runtimeLoaded=false;for(const id of ['runtime-heading','runtime-state','connection-runtime'])put(id,'运行状态已过期');for(const id of ['evidence-local','evidence-poll','evidence-calls'])put(id,'本轮检查失败，状态待确认');put('connection-owner','待确认');$('runtime-dot').dataset.state='warning';put('runtime-subtitle','无法刷新运行状态，尚未确认服务是否仍在运行。');put('runtime-detail','恢复本机连接前无法操作服务。');$('runtime-detail').hidden=false;$('local-dot').dataset.state='error';put('local-status',state.token?'本机连接中断':'需要重新连接');refreshRuntimeButtons();}
  function applyRuntimeResult(result){
    const runtime=object(result.status&&typeof result.status==='object'?result.status:result.runtime&&typeof result.runtime==='object'?result.runtime:result);
    if(typeof (runtime.state||runtime.status||runtime.phase)!=='string')throw new Error('Missing runtime status');
    state.runtime=runtime;state.runtimeLoaded=true;renderRuntime();$('local-dot').dataset.state='ok';put('local-status','本机已连接');
  }
  async function refreshRuntime(silent=false){
    const sequence=++state.runtimeSequence;
    try{
      const result=await api('/api/runtime',undefined,()=>sequence===state.runtimeSequence);
      if(sequence!==state.runtimeSequence)return false;
      applyRuntimeResult(result);return true;
    }catch(error){if(sequence!==state.runtimeSequence)return false;markRuntimeUnavailable();if(!silent)fail(error);return false;}
  }
  async function submitRuntimeAction(body){
    if(!checkRuntimeAction(body.action))return false;
    const sequence=++state.runtimeSequence;
    try{
      const result=await api('/api/runtime',body,()=>sequence===state.runtimeSequence);
      if(sequence!==state.runtimeSequence)return false;
      applyRuntimeResult(result);return true;
    }catch(error){
      if(sequence!==state.runtimeSequence)return false;
      if(!error?.safe||!error.code)markRuntimeUnavailable();
      throw error;
    }
  }
  function applyConfigResult(result){clearErrors();state.baseline=clone(object(result.values));state.draft=clone(state.baseline);state.accessCheck=null;state.revision=result.saved_revision||result.revision||'';state.secretStatus=object(result.secrets);state.secrets={};state.readOnly=object(result.read_only);state.configPath=result.config_path||'';state.format=result.format||'';if(result.server_version||typeof result.version==='string')put('version',result.server_version||result.version);renderFields();renderOverview();dirtyChanged();const issues=array(result.issues);if(issues.some(item=>item.code==='PANEL_PROXY_INVALID'))notice('已有代理地址不符合规则已隐藏，请在连接设置重新填写不含账号密码的地址。','warning');else $('global-notice').hidden=true;}
  async function loadConfig(){const sequence=++state.loadSequence;const result=await api('/api/config');if(sequence!==state.loadSequence)return;state.reloadRequired=false;applyConfigResult(result);}
  function requestBody(){
    const secrets=Object.fromEntries(Object.entries(state.secrets).map(([key,value])=>[key,typeof value==='string'?value.trim():value]));
    const candidate=patch();
    if(candidate && typeof candidate==='object' && candidate.tunnel && typeof candidate.tunnel==='object') {
      candidate.tunnel={...candidate.tunnel};
      for(const key of ['id','proxyUrl','clientPath','clientVersion']) if(typeof candidate.tunnel[key]==='string') candidate.tunnel[key]=candidate.tunnel[key].trim();
    }
    return {expected_revision:state.revision,patch:candidate,...(Object.keys(secrets).length?{secrets}:{})};
  }
  function permissionChanges(){const b=state.baseline||{},d=state.draft||{},out=[];if(get(d,'execution.mode','disabled')==='trusted-host'&&(get(b,'execution.mode','disabled')!=='trusted-host'||get(b,'execution.commandPolicy','allowlist')!==get(d,'execution.commandPolicy','allowlist')))out.push('开启本机命令执行：无需逐个放行程序，命令以当前账户权限运行（不是系统沙箱）。');if(!get(b,'codexSessions.enabled',false)&&get(d,'codexSessions.enabled',false))out.push('开启 Codex 会话读取（只读）。');if(get(b,'codexSessions.home',null)!==get(d,'codexSessions.home',null))out.push('更改 Codex 目录：'+(get(d,'codexSessions.home',null)||'自动发现'));array(d.workspaces).forEach(w=>{const old=array(b.workspaces).find(o=>w.id&&o.id===w.id);if(!old)out.push('新增工作区“'+(w.name||'未命名')+'”：'+w.root+'（'+(w.readOnly?'只读':'可读写')+'）');else{if(old.root!==w.root)out.push('更改“'+(w.name||w.id)+'”目录：'+w.root);if(old.readOnly&&!w.readOnly)out.push('开放“'+(w.name||w.id)+'”写入权限');if(old.enabled===false&&w.enabled!==false)out.push('启用工作区“'+(w.name||w.id)+'”');}});if(get(b,'server.transport','stdio')!=='http'&&get(d,'server.transport','stdio')==='http')out.push('切换默认传输为本机 HTTP 接口');if(!get(b,'tunnel.enabled',false)&&get(d,'tunnel.enabled',false))out.push('启用官方 MCP 隧道');if(state.secrets.tunnelApiKey===null)out.push('清除已保存的 OpenAI API key，隧道可能无法连接');if(state.secrets.httpBearerToken===null)out.push('清除 HTTP 访问令牌，HTTP 模式可能无法启动');return out;}
  function confirmAction(title,description,changes,button){put('dialog-heading',title);put('dialog-description',description);$('dialog-changes').replaceChildren(...changes.map(line=>make('li',line)));put('dialog-confirm',button);$('confirm-dialog').showModal();return new Promise(resolve=>{dialogResolve=resolve;});}
  async function validateConfig(){if(state.busy||!state.draft)return;clearErrors();busy(true);try{const result=await api('/api/config/validate',requestBody());notice('配置校验通过（未保存）。');toast('配置校验通过');return result;}catch(error){fail(error);}finally{busy(false);}}
  async function saveConfig(restart){if(state.busy||!state.draft)return;const changes=permissionChanges();if(restart)changes.push('重启会短暂中断连接，请确认无活动作业。');if(changes.length&&!await confirmAction(restart?'保存并重启服务':'确认权限变更','请核对以下权限或连接变更：',changes,restart?'确认保存并重启':'确认保存'))return;if(restart&&!checkRuntimeAction('restart'))return;clearErrors();++state.runtimeSequence;busy(true);try{await api('/api/config/validate',requestBody());if(isDirty()){const result=await api('/api/config/save',requestBody());state.restartRequired=result.restart_required!==false;applyConfigResult(result);if(result.changed_again||result.readback_verified===false||result.readback_error){state.reloadRequired=true;notice('配置已成功保存，但发生外部变更或回读未验证，本次不会自动重启，请点击刷新核对。','warning');toast('已保存，请刷新核对后再重启');return;}notice(state.restartRequired?'配置已保存，重启后生效。':'配置已保存。');toast('配置已保存');}if(restart){if(state.reloadRequired)throw Object.assign(new Error('请先刷新并核对磁盘配置后再重启。'),{safe:true});if(!await submitRuntimeAction({action:'restart',expected_revision:state.revision}))return;state.restartRequired=false;notice('已提交重启，正在检查运行状态…','loading');await refreshRuntime(true);} }catch(error){fail(error);}finally{busy(false);}}
  async function runtimeAction(action){if(state.busy)return;if(action!=='start'&&!await confirmAction(action==='stop'?'停止 MCP 服务':'重启 MCP 服务','此操作会中断当前连接。',['请确认没有正在执行的作业。',isDirty()?'未保存草稿不会应用，服务仍使用磁盘配置。':'服务将使用已保存配置。'],action==='stop'?'确认停止':'确认重启'))return;if(!checkRuntimeAction(action))return;busy(true);try{if(!await submitRuntimeAction({action,...(action==='stop'?{}:{expected_revision:state.revision})}))return;if(action!=='stop')state.restartRequired=false;notice(action==='stop'?'已提交停止请求…':'已提交'+(action==='start'?'启动':'重启')+'请求…','loading');await refreshRuntime(true);}catch(error){fail(error);}finally{busy(false);}}
  $('dialog-cancel').addEventListener('click',()=>{$('confirm-dialog').close();if(dialogResolve){dialogResolve(false);dialogResolve=undefined;}});$('dialog-confirm').addEventListener('click',()=>{$('confirm-dialog').close();if(dialogResolve){dialogResolve(true);dialogResolve=undefined;}});$('confirm-dialog').addEventListener('cancel',()=>{if(dialogResolve){dialogResolve(false);dialogResolve=undefined;}});
  $('copy-verification').addEventListener('click',copyVerification);
  const updateMessages={UPDATE_UNSUPPORTED:'在线升级仅支持 Windows 托盘安装版。',UPDATE_INSTALLATION_INVALID:'安装记录不匹配，请重新运行安装程序。',UPDATE_SIGNATURE_INVALID:'更新签名验证失败。',UPDATE_FEED_INVALID:'更新清单无效。',UPDATE_DOWNLOAD_FAILED:'无法连接更新源，请稍后重试。',UPDATE_DOWNLOAD_TIMEOUT:'下载超时，请稍后重试。',UPDATE_CHECKSUM_INVALID:'更新包校验失败，请重试。',UPDATE_RELEASE_CHANGED:'更新版本已变化，请重新检查。',UPDATE_ALREADY_PREPARED:'已有更新正在准备。',UPDATE_VERSION_CONFLICT:'更新目录已存在，请检查安装目录。',UPDATE_INSTALL_FAILED:'更新准备失败，请检查网络后重试。',UPDATE_INSTALL_TIMEOUT:'更新准备超时，请重试。',UPDATE_START_FAILED:'新版启动失败，已恢复原版本。',UPDATE_ROLLBACK_BLOCKED:'更新版本低于已验证版本。',UPDATE_IN_PROGRESS:'正在安装更新，请稍候。'};
  function updateMessage(error){return updateMessages[error?.code]||knownErrors[error?.code]||'更新未完成，请稍后重试。';}
  function closeUpdateDialog(){if(!state.updating&&$('update-dialog').open)$('update-dialog').close();}
  async function checkUpdate(){
    if(state.busy||!state.token)return;
    busy(true);state.update=null;$('update-cancel').disabled=false;$('update-close').disabled=false;
    $('update-install').disabled=true;$('update-details').replaceChildren();put('update-message','正在检查更新…');
    if(!$('update-dialog').open)$('update-dialog').showModal();
    try{
      const result=await api('/api/updates/check');state.update=result;
      put('update-message',!result.supported?'在线升级仅支持 Windows 托盘安装版。':result.available?'发现新版本 '+result.latest_version:'当前已是最新版本。');
      if(result.supported){
        const rows=[['当前版本',result.current_version],['最新版本',result.latest_version]];
        if(result.available)rows.push(['下载大小',(result.download_bytes/1048576).toFixed(1)+' MB']);
        $('update-details').replaceChildren(...rows.map(([name,value])=>{const row=make('div',undefined,'update-meta-row');row.append(make('span',name),make('strong',value));return row;}));
      }
      $('update-install').disabled=!result.supported||!result.available;
    }catch(error){put('update-message',updateMessage(error));}finally{busy(false);}
  }
  async function installUpdate(){
    const release=state.update;if(state.busy||!release?.available||!release.supported)return;
    if(isDirty()){put('update-message','请先保存或撤销未保存的更改。');return;}
    state.updating=true;busy(true);$('update-install').disabled=true;$('update-cancel').disabled=true;$('update-close').disabled=true;
    let prepared=false,committed=false;
    try{
      put('update-message','正在下载并准备更新…');
      let progress=await api('/api/updates/prepare',{version:release.latest_version,sequence:release.sequence});
      const deadline=Date.now()+15*60*1000;
      while(progress.state==='preparing'&&Date.now()<deadline){await new Promise(resolve=>setTimeout(resolve,1000));progress=await api('/api/updates/status');}
      if(progress.state!=='ready')throw Object.assign(new Error(),{code:progress.code||'UPDATE_INSTALL_TIMEOUT'});
      prepared=true;put('update-message','正在安装，即将重新打开面板…');
      await api('/api/updates/commit',{version:release.latest_version});
      committed=true;put('update-message','正在重新启动，配置和工作区已保留。');
    }catch(error){
      if(prepared)await api('/api/updates/cancel',{version:release.latest_version}).catch(()=>{});
      put('update-message',updateMessage(error));
    }finally{
      if(!committed){state.updating=false;busy(false);$('update-cancel').disabled=false;$('update-close').disabled=false;$('update-install').disabled=false;}
    }
  }
  $('update-check').addEventListener('click',checkUpdate);$('update-install').addEventListener('click',installUpdate);
  $('update-cancel').addEventListener('click',closeUpdateDialog);$('update-close').addEventListener('click',closeUpdateDialog);
  $('update-dialog').addEventListener('cancel',event=>{if(state.updating)event.preventDefault();});
  $('apply-permission-preset').addEventListener('click',applyPermissionPreset);
  document.querySelectorAll('[data-nav]').forEach(node=>node.addEventListener('click',()=>navigate(node.dataset.nav)));document.querySelectorAll('[data-goto]').forEach(node=>node.addEventListener('click',()=>navigate(node.dataset.goto)));$('add-workspace').addEventListener('click',addWorkspace);$('enable-full-access').addEventListener('click',enableFullAccess);$('access-check').addEventListener('click',checkAccess);$('toast-close').addEventListener('click',()=>{$('toast').hidden=true;});$('validate').addEventListener('click',validateConfig);$('save').addEventListener('click',()=>saveConfig(false));$('save-restart').addEventListener('click',()=>saveConfig(true));$('runtime-start').addEventListener('click',()=>runtimeAction('start'));$('runtime-stop').addEventListener('click',()=>runtimeAction('stop'));$('runtime-restart').addEventListener('click',()=>runtimeAction('restart'));
  $('discard').addEventListener('click',async()=>{if(state.busy)return;if(!await confirmAction('撤销未保存更改','将丢弃当前草稿并重新读取磁盘配置。',['未保存的密钥输入也会清空。'],'撤销并重载'))return;busy(true);try{await loadConfig();toast('已重新载入磁盘配置');}catch(error){fail(error);}finally{busy(false);}});
  const refresh=async()=>{if(state.busy)return;busy(true);try{if(!await refreshRuntime())return;if(!isDirty())await loadConfig();else toast('运行状态已刷新，草稿已保留');}catch(error){fail(error);}finally{busy(false);}};$('refresh').addEventListener('click',refresh);$('connection-refresh').addEventListener('click',()=>refreshRuntime());
  window.addEventListener('beforeunload',event=>{if(isDirty()){event.preventDefault();event.returnValue='';}});
  (async()=>{try{const params=new URLSearchParams(location.hash.slice(1));const incoming=params.get('token');history.replaceState(null,'',location.pathname+location.search);if(incoming){state.token=incoming;try{sessionStorage.setItem(storageKey,incoming);}catch{}}else{try{state.token=sessionStorage.getItem(storageKey)||'';}catch{}}if(!/^[A-Za-z0-9._~-]{32,512}$/.test(state.token)){state.token='';try{sessionStorage.removeItem(storageKey);}catch{}}if(!state.token)throw Object.assign(new Error('请在本机运行 WebCodex panel 命令打开带临时凭据的链接。'),{safe:true});busy(true);await loadConfig();await refreshRuntime();}catch(error){fail(error);}finally{busy(false);}setInterval(()=>{if(!state.busy&&state.token&&document.visibilityState==='visible')void refreshRuntime(true);},7000);})();
})();
</script>
</body>
</html>`;
}
