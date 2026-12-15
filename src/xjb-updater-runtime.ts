import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { AppError } from './errors.js';
import { VERSION } from './version.js';
import type { PanelRuntime } from './panel-runtime.js';
import { compareReleaseVersions, fetchXjbBytes, readWindowsUpdateArchive, verifyXjbPreviewEnvelope,
  XJB_PREVIEW_FEED_URL, type XjbPreviewRelease, type XjbUpdateCheck } from './xjb-updates.js';

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const fail = (code: string, message: string) => new AppError(code, message);
const codeOf = (e: unknown) => e instanceof AppError && /^(UPDATE|PANEL|CONFIG)_[A-Z_]+$/.test(e.code) ? e.code : 'UPDATE_INSTALL_FAILED';
const base = new URL('./', XJB_PREVIEW_FEED_URL);
type Progress = { state: 'idle' | 'preparing' | 'ready' | 'restarting' | 'failed'; version?: string; code?: string };
type Prepared = { stage: string; target: string; node: string; config: string; release: XjbPreviewRelease; envelope: Buffer };
export interface XjbUpdateOptions { download?: typeof fetchXjbBytes; publicKey?: string }

async function ordinary(file: string, max = 4096) {
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > max) throw fail('UPDATE_INSTALLATION_INVALID', '安装文件无效。');
  return readFile(file);
}
async function directories(root: string) {
  let current = path.parse(root).root;
  for (const name of root.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, name);
    const stat = await lstat(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw fail('UPDATE_INSTALLATION_INVALID', '安装目录无效。');
  }
}
async function optional(file: string) {
  try { return await ordinary(file, 65536); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw e; }
}
async function atomic(file: string, bytes: Buffer | string) {
  const temp = file + '.new.' + randomUUID();
  try { await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 }); await rename(temp, file); }
  finally { await rm(temp, { force: true }).catch(() => {}); }
}
async function history(root: string, release: XjbPreviewRelease) {
  const bytes = await optional(path.join(root, '.webcodex-update-state.json'));
  if (!bytes) return;
  let prior: { sequence?: unknown; version?: unknown };
  try { prior = JSON.parse(bytes.toString('utf8')); } catch { throw fail('UPDATE_STATE_INVALID', '升级历史记录无效。'); }
  if (!prior || typeof prior.sequence !== 'number' || !Number.isSafeInteger(prior.sequence) || typeof prior.version !== 'string') throw fail('UPDATE_STATE_INVALID', '升级历史记录无效。');
  if (release.sequence < prior.sequence || compareReleaseVersions(release.version, prior.version) < 0) throw fail('UPDATE_ROLLBACK_BLOCKED', '更新版本低于已验证版本。');
}
function run(command: string, args: string[], cwd: string, timeout = 60000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true, shell: false, stdio: 'ignore' });
    let settled = false;
    const finish = (error?: Error) => { if (settled) return; settled = true; clearTimeout(timer); error ? reject(error) : resolve(); };
    const timer = setTimeout(() => { child.kill(); finish(fail('UPDATE_INSTALL_TIMEOUT', '更新准备超时，请重试。')); }, timeout);
    child.once('error', () => finish(fail('UPDATE_INSTALL_FAILED', '无法运行更新程序。')));
    child.once('close', code => finish(code === 0 ? undefined : fail('UPDATE_INSTALL_FAILED', '更新准备失败，请检查网络后重试。')));
  });
}
function launch(command: string, args: string[], cwd: string, env = process.env) {
  const child = spawn(command, args, { cwd, env, windowsHide: true, detached: true, stdio: 'ignore' });
  child.unref();
  return new Promise<typeof child>((resolve, reject) => { child.once('spawn', () => resolve(child)); child.once('error', reject); });
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function receipt(file: string, timeout: number, child?: Awaited<ReturnType<typeof launch>>) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if ((await optional(file))?.toString('utf8') === 'ready\n') return;
    if (child && (child.exitCode !== null || child.signalCode !== null)) break;
    await delay(100);
  }
  throw fail('UPDATE_START_FAILED', '新版程序未能启动，正在恢复原版本。');
}
function cliAt(root: string, version: string) { return path.join(root, 'app', version, 'node_modules', 'webcodex-mcp', 'dist', 'src', 'cli.js'); }
async function configSelection(root: string) {
  const rows = (await ordinary(path.join(root, '.webcodex-config-path'))).toString('utf8').trimEnd().split(/\r?\n/);
  if (rows.length !== 2 || rows[0] !== 'webcodex-config-path-v1' || !path.isAbsolute(rows[1]!) || /[\x00-\x1f"]/.test(rows[1]!)) throw fail('UPDATE_INSTALLATION_INVALID', '配置路径无效。');
  return rows[1]!;
}

export class XjbUpdates {
  private readonly root: string;
  private progress: Progress = { state: 'idle' };
  private prepared?: Prepared;
  private preparation?: Promise<void>;
  private closing = false;
  private readonly download: typeof fetchXjbBytes;
  constructor(private readonly runtime: PanelRuntime, root: string, private readonly trayPid: number,
    private readonly onUpdateStarted?: () => void, private readonly options: XjbUpdateOptions = {}) {
    this.root = path.resolve(root); this.download = options.download ?? fetchXjbBytes;
  }
  status() { return { ok: true as const, ...this.progress }; }
  private async installation() {
    if (process.platform !== 'win32' || !process.env.WEBCODEX_DESKTOP_ROOT || path.resolve(process.env.WEBCODEX_DESKTOP_ROOT) !== this.root) throw fail('UPDATE_UNSUPPORTED', '在线升级仅支持 Windows 托盘安装版。');
    await directories(this.root);
    const rows = (await ordinary(path.join(this.root, '.webcodex-runtime'))).toString('utf8').trimEnd().split(/\r?\n/);
    const node = path.resolve(process.execPath), entry = path.resolve(process.argv[1] || '');
    if (rows.length !== 2 || path.resolve(rows[0]!) !== node || path.resolve(rows[1]!) !== entry || !entry.startsWith(path.join(this.root, 'app') + path.sep) || !alive(this.trayPid)) throw fail('UPDATE_INSTALLATION_INVALID', '当前程序与安装记录不匹配。');
    await ordinary(path.join(this.root, 'WebCodex.exe'), 16 * 1024 * 1024);
    return node;
  }
  private async release() {
    const envelope = await this.download(new URL(XJB_PREVIEW_FEED_URL), 16384);
    const release = verifyXjbPreviewEnvelope(envelope, this.options.publicKey);
    await history(this.root, release);
    return { envelope, release };
  }
  async check(): Promise<XjbUpdateCheck> {
    await this.installation();
    const { release } = await this.release();
    return { ok: true, supported: true, channel: 'preview', current_version: VERSION,
      available: compareReleaseVersions(release.version, VERSION) > 0, latest_version: release.version,
      sequence: release.sequence, download_bytes: release.assets.reduce((sum, asset) => sum + asset.size_bytes, 0) };
  }
  async prepare(input: { version: string; sequence: number }) {
    if (!input || Object.keys(input).length !== 2 || typeof input.version !== 'string' || !Number.isSafeInteger(input.sequence)) throw fail('UPDATE_REQUEST_INVALID', '请选择更新版本。');
    if (this.closing || ['preparing', 'ready', 'restarting'].includes(this.progress.state)) throw fail('UPDATE_ALREADY_PREPARED', '更新正在准备或安装。');
    this.progress = { state: 'preparing', version: input.version };
    this.preparation = this.prepareFiles(input).catch(e => { this.progress = { state: 'failed', version: input.version, code: codeOf(e) }; });
    return this.status();
  }
  private async prepareFiles(input: { version: string; sequence: number }) {
    const node = await this.installation(), { envelope, release } = await this.release();
    if (release.version !== input.version || release.sequence !== input.sequence || compareReleaseVersions(release.version, VERSION) <= 0) throw fail('UPDATE_RELEASE_CHANGED', '更新版本已变化，请重新检查。');
    const state = await this.runtime.status();
    if (state.state === 'external') throw fail('PANEL_EXTERNAL_SERVICE', '请先在原窗口停止服务。');
    if (state.active_jobs === null) throw fail('PANEL_JOBS_UNVERIFIED', '无法确认作业状态。');
    if (state.active_jobs > 0) throw fail('PANEL_JOBS_ACTIVE', '请等待当前作业完成。');
    await directories(path.join(this.root, 'app'));
    const id = randomUUID(), stage = path.join(this.root, '.webcodex-update-' + id), staging = path.join(this.root, 'app', '.update-' + id), target = path.join(this.root, 'app', release.version);
    if (await lstat(target).catch(e => e.code === 'ENOENT' ? undefined : Promise.reject(e))) throw fail('UPDATE_VERSION_CONFLICT', '更新目录已经存在，请检查安装目录。');
    let installed = false;
    try {
      await mkdir(stage, { mode: 0o700 });
      const downloaded = await Promise.all(release.assets.map(async asset => {
        const bytes = await this.download(new URL(asset.path, base), asset.size_bytes);
        if (bytes.length !== asset.size_bytes || hash(bytes) !== asset.sha256) throw fail('UPDATE_CHECKSUM_INVALID', '更新包校验失败。');
        return [asset.name, bytes] as const;
      }));
      for (const [name, bytes] of downloaded) await writeFile(path.join(stage, name), bytes, { flag: 'wx', mode: 0o600 });
      const zip = release.assets.find(a => a.role === 'installer_zip')!;
      const files = readWindowsUpdateArchive(new Map(downloaded).get(zip.name)!, release.version, zip.sha256);
      const bundle = path.join(stage, 'bundle'); await mkdir(bundle);
      for (const [name, bytes] of files) await writeFile(path.join(bundle, name), bytes, { flag: 'wx', mode: 0o600 });
      const packageName = 'webcodex-mcp-' + release.version + '.tgz', packageHash = hash(files.get(packageName.toLowerCase())!);
      const npm = path.join(path.dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js');
      await ordinary(npm, 1024 * 1024);
      await mkdir(staging);
      await run(node, [npm, 'install', '--prefix', staging, path.join(bundle, packageName.toLowerCase()), '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline'], this.root, 12 * 60000);
      const metadata = JSON.parse((await ordinary(path.join(staging, 'node_modules/webcodex-mcp/package.json'), 65536)).toString('utf8'));
      if (metadata.name !== 'webcodex-mcp' || metadata.version !== release.version) throw fail('UPDATE_PACKAGE_INVALID', '更新包版本不匹配。');
      const config = await configSelection(this.root), cli = path.join(staging, 'node_modules/webcodex-mcp/dist/src/cli.js');
      await run(node, [cli, 'config', 'validate', '--config', config], this.root);
      await writeFile(path.join(staging, '.webcodex-package.sha256'), packageHash + '\n', { flag: 'wx', mode: 0o600 });
      await rename(staging, target); installed = true;
      if (this.closing) throw fail('UPDATE_CANCELLED', '更新准备已取消。');
      this.prepared = { stage, target, node, config, release, envelope };
      this.progress = { state: 'ready', version: release.version };
    } catch (e) {
      await rm(staging, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
      if (installed) await rm(target, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
      await rm(stage, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
      throw e;
    }
  }
  async cancel(version: string) {
    const prepared = this.prepared;
    if (this.progress.state !== 'ready' || !prepared || prepared.release.version !== version) throw fail('UPDATE_NOT_PREPARED', '没有对应的待安装更新。');
    this.prepared = undefined;
    await rm(prepared.target, { recursive: true, force: true, maxRetries: 3 });
    await rm(prepared.stage, { recursive: true, force: true, maxRetries: 3 });
    this.progress = { state: 'idle' };
    return this.status();
  }
  async commit(version: string) {
    const p = this.prepared;
    if (this.progress.state !== 'ready' || !p || p.release.version !== version || this.closing) throw fail('UPDATE_NOT_PREPARED', '没有对应的待安装更新。');
    this.progress = { state: 'restarting', version };
    let paused = false, wasRunning = false;
    try {
      await run(p.node, [cliAt(this.root, version), 'config', 'validate', '--config', p.config], this.root);
      wasRunning = await this.runtime.pauseForUpdate(); paused = true;
      const context = { schema: 1, installRoot: this.root, stage: p.stage, version, trayPid: this.trayPid, wasRunning, feed: p.envelope.toString('base64') };
      const file = path.join(p.stage, 'context.json');
      await writeFile(file, JSON.stringify(context), { flag: 'wx', mode: 0o600 });
      const child = await launch(p.node, [path.join(p.target, 'node_modules/webcodex-mcp/dist/src/update-runner.js'), file], p.stage);
      try { await receipt(path.join(p.stage, 'runner-ready'), 20000, child); }
      catch (e) { try { child.kill(); } catch {} throw e; }
      this.prepared = undefined;
      setTimeout(() => this.onUpdateStarted?.(), 1200).unref();
      return this.status();
    } catch (e) {
      if (paused) await this.runtime.resumeAfterUpdate(wasRunning).catch(() => {});
      this.progress = { state: 'ready', version };
      await rm(path.join(p.stage, 'context.json'), { force: true }).catch(() => {});
      await rm(path.join(p.stage, 'previous-WebCodex.exe'), { force: true }).catch(() => {});
      await rm(path.join(p.stage, 'runner-ready'), { force: true }).catch(() => {});
      throw e;
    }
  }
  async shutdown() {
    this.closing = true;
    if (this.progress.state === 'restarting') return;
    await this.preparation;
    if (this.prepared) await this.cancel(this.prepared.release.version);
  }
}

export async function runXjbUpdateRunner(contextPath: string, options: { publicKey?: string } = {}) {
  if (process.platform !== 'win32') throw fail('UPDATE_UNSUPPORTED', '更新程序仅支持 Windows。');
  const c = JSON.parse((await ordinary(contextPath, 32768)).toString('utf8'));
  const keys = ['schema', 'installRoot', 'stage', 'version', 'trayPid', 'wasRunning', 'feed'];
  if (!c || Object.keys(c).length !== keys.length || !keys.every(key => Object.hasOwn(c, key)) || c.schema !== 1 || typeof c.installRoot !== 'string' || typeof c.stage !== 'string' || typeof c.version !== 'string' || typeof c.feed !== 'string' || typeof c.wasRunning !== 'boolean' || !Number.isSafeInteger(c.trayPid) || c.trayPid < 1) throw fail('UPDATE_CONTEXT_INVALID', '升级上下文无效。');
  const root = path.resolve(c.installRoot), stage = path.resolve(c.stage), release = verifyXjbPreviewEnvelope(Buffer.from(c.feed, 'base64'), options.publicKey);
  if (release.version !== c.version || path.dirname(stage) !== root || !/^\.webcodex-update-[a-f0-9-]{36}$/.test(path.basename(stage)) || path.resolve(contextPath) !== path.join(stage, 'context.json')) throw fail('UPDATE_CONTEXT_INVALID', '升级路径无效。');
  await directories(stage); await directories(path.join(root, 'app', release.version)); await history(root, release);
  const config = await configSelection(root), tray = path.join(root, 'WebCodex.exe');
  const previous = new Map<string, Buffer | undefined>();
  const names = ['.webcodex-runtime', 'webcodex.ps1', '.webcodex-update-state.json'];
  for (const name of names) previous.set(name, await optional(path.join(root, name)));
  const oldRuntime = previous.get('.webcodex-runtime')?.toString('utf8').trimEnd().split(/\r?\n/);
  if (!oldRuntime || oldRuntime.length !== 2 || path.resolve(oldRuntime[0]!) !== path.resolve(process.execPath) || !path.resolve(oldRuntime[1]!).startsWith(path.join(root, 'app') + path.sep) || path.resolve(oldRuntime[1]!) === cliAt(root, release.version)) throw fail('UPDATE_CONTEXT_INVALID', '升级启动记录无效。');
  const backup = path.join(stage, 'previous-WebCodex.exe');
  await ordinary(tray, 16 * 1024 * 1024); await copyFile(tray, backup, constants.COPYFILE_EXCL);
  let switched = false;
  let child: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    for (const asset of release.assets) {
      const bytes = await ordinary(path.join(stage, asset.name), 268435456);
      if (bytes.length !== asset.size_bytes || hash(bytes) !== asset.sha256) throw fail('UPDATE_CHECKSUM_INVALID', '更新包校验失败。');
    }
    const zip = release.assets.find(a => a.role === 'installer_zip')!;
    const files = readWindowsUpdateArchive(await readFile(path.join(stage, zip.name)), release.version, zip.sha256);
    const packageHash = hash(files.get(('webcodex-mcp-' + release.version + '.tgz').toLowerCase())!);
    if ((await ordinary(path.join(root, 'app', release.version, '.webcodex-package.sha256'))).toString('utf8').trim() !== packageHash) throw fail('UPDATE_PACKAGE_INVALID', '更新安装记录不匹配。');
    await run(process.execPath, [cliAt(root, release.version), 'config', 'validate', '--config', config], root);
    await writeFile(path.join(stage, 'runner-ready'), 'ready\n', { flag: 'wx', mode: 0o600 });
    const deadline = Date.now() + 45000;
    while (alive(c.trayPid) && Date.now() < deadline) await delay(100);
    if (alive(c.trayPid)) throw fail('UPDATE_TRAY_BUSY', '请关闭旧托盘后重试。');
    const quote = (s: string) => "'" + s.replace(/'/g, "''") + "'";
    const cli = cliAt(root, release.version);
    const launcher = "$ErrorActionPreference = 'Stop'\n$env:PATH = " + quote(path.dirname(process.execPath) + ';') + ' + $env:PATH\n' +
      "if ($args.Count -eq 0) { $args = @('setup') }\n& " + quote(process.execPath) + ' ' + quote(cli) + ' @args --config ' + quote(config) + '\nexit $LASTEXITCODE\n';
    const trayAsset = release.assets.find(a => a.role === 'tray_exe')!;
    await rename(tray, path.join(stage, 'retired-WebCodex.exe')); switched = true;
    await copyFile(path.join(stage, trayAsset.name), tray, constants.COPYFILE_EXCL);
    await atomic(path.join(root, 'webcodex.ps1'), '\uFEFF' + launcher);
    await atomic(path.join(root, '.webcodex-runtime'), process.execPath + '\n' + cli + '\n');
    child = await launch(tray, c.wasRunning ? ['--resume-service'] : [], root,
      { ...process.env, WEBCODEX_UPDATE_RECEIPT: path.join(stage, 'new-ready') });
    await receipt(path.join(stage, 'new-ready'), 60000, child);
    await atomic(path.join(root, '.webcodex-update-state.json'), JSON.stringify({ version: release.version, sequence: release.sequence }) + '\n');
    await atomic(path.join(root, '.webcodex-update-result.json'), JSON.stringify({ ok: true, version: release.version }) + '\n');
    await rm(stage, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  } catch (e) {
    if (child && child.exitCode === null && child.signalCode === null) {
      try { child.kill(); } catch {}
      await delay(1000);
    }
    if (switched) {
      for (const [name, bytes] of previous) {
        if (bytes) await atomic(path.join(root, name), bytes);
        else await rm(path.join(root, name), { force: true });
      }
      await rm(tray, { force: true, maxRetries: 4, retryDelay: 500 });
      await copyFile(backup, tray, constants.COPYFILE_EXCL);
    }
    await atomic(path.join(root, '.webcodex-update-result.json'), JSON.stringify({ ok: false, version: release.version, code: codeOf(e), restored: true }) + '\n');
    if (!alive(c.trayPid)) await launch(tray, c.wasRunning ? ['--resume-service'] : [], root, { ...process.env, WEBCODEX_UPDATE_RECEIPT: '' });
    throw e;
  }
}
