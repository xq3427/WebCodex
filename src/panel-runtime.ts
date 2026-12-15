import { constants, type BigIntStats } from 'node:fs';
import { access, lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { request } from 'node:http';
import { AppError } from './errors.js';
import { validateConfig } from './config.js';
import { assertTunnelConfigRevision, readTunnelStatus, runTunnel, type TunnelProgressEvent, type TunnelRunOptions, type TunnelStatus } from './tunnel.js';
import type { AppConfig } from './types.js';

export interface PanelRuntimeSnapshot { config: AppConfig; revision: string }
export interface PanelRuntimeInspection { external: boolean; connected?: boolean; activeJobs: number | null; tunnel?: TunnelStatus }
export interface PanelTunnelHealth {
  state: string; mcp_ready?: boolean; poll_fresh?: boolean; poll_age_seconds?: number | null;
  successful_tool_calls?: number; last_error_category?: string; route_mode?: string;
}
export interface PanelRuntimeStatus {
  state: 'stopped' | 'starting' | 'running' | 'stopping' | 'failed' | 'external';
  managed: boolean;
  connected: boolean;
  active_jobs: number | null;
  restart_required: boolean;
  transport?: 'stdio' | 'http';
  phase?: 'checking' | 'doctor' | 'starting' | 'validated' | 'stopped';
  error_code?: string;
  started_at?: string;
  loaded_revision?: string;
  needs_one_time_handoff?: boolean;
  connection_verified: boolean;
  configuration_status: 'current' | 'changed' | 'unavailable';
  health_checked_at?: string;
  last_connected_at?: string;
  tunnel?: PanelTunnelHealth;
  reconnect?: { attempt: number; max_attempts: number; next_attempt_at: string };
}
export interface PanelRuntimeAction { action: 'start' | 'stop' | 'restart'; expected_revision?: string }
export interface PanelRuntimeOptions {
  load?: (configPath: string) => Promise<PanelRuntimeSnapshot>;
  run?: (config: AppConfig, options: TunnelRunOptions) => Promise<{ exit_code: number }>;
  inspect?: (config: AppConfig) => Promise<PanelRuntimeInspection>;
  shutdownTimeoutMs?: number;
  /** A finite budget for previously connected, owned stdio clients only. No business request is replayed. */
  reconnectDelaysMs?: readonly number[];
}

const tunnelStates = new Set(['disabled', 'invalid_control_file', 'not_running', 'launcher_unverified', 'stale_health_file',
  'unsafe_health_url', 'client_unverified', 'diagnostics_unavailable', 'endpoint_mismatch', 'local_unhealthy',
  'authentication_or_permission', 'rate_limited', 'network_timeout', 'poll_not_fresh', 'mcp_not_ready',
  'connected_tools_called', 'connected_no_tool_calls']);
const errorCategories = new Set(['authentication_or_permission', 'rate_limited', 'network_timeout', 'none_observed']);
const unverifiedTunnelStates = new Set(['diagnostics_unavailable', 'invalid_control_file', 'launcher_unverified',
  'stale_health_file', 'unsafe_health_url', 'client_unverified', 'endpoint_mismatch']);
/** Do not expose paths, arbitrary client text, identifiers or credentials through runtime health. */
function publicTunnelHealth(status: TunnelStatus): PanelTunnelHealth {
  const value: PanelTunnelHealth = { state: tunnelStates.has(status.state) ? status.state : 'diagnostics_unavailable' };
  for (const name of ['mcp_ready', 'poll_fresh'] as const) if (typeof status[name] === 'boolean') value[name] = status[name];
  if (status.poll_age_seconds === null || typeof status.poll_age_seconds === 'number' && Number.isFinite(status.poll_age_seconds) &&
      Math.abs(status.poll_age_seconds) <= Number.MAX_SAFE_INTEGER) value.poll_age_seconds = status.poll_age_seconds;
  if (Number.isSafeInteger(status.successful_tool_calls) && status.successful_tool_calls! >= 0) value.successful_tool_calls = status.successful_tool_calls;
  if (status.last_error_category && errorCategories.has(status.last_error_category)) value.last_error_category = status.last_error_category;
  if (['proxy', 'direct', 'unknown'].includes(status.route_mode ?? '')) value.route_mode = status.route_mode;
  return value;
}

const fail = (code: string) => new AppError(code, ({
  PANEL_EXTERNAL_SERVICE: 'An external launcher owns this connection. Stop it in its original terminal once before starting it from this panel.',
  PANEL_JOBS_ACTIVE: 'Wait for active jobs to finish before stopping or restarting the service.',
  PANEL_JOBS_UNVERIFIED: 'Active job status could not be verified. The owned service was left running.',
  PANEL_STOP_TIMEOUT: 'The owned service has not exited yet. No replacement service was started.',
  PANEL_CLOSED: 'This local service controller has been closed.',
  CONFIG_CONFLICT: 'The configuration changed. Reload the current revision before restarting.',
  PANEL_STATE_UNAVAILABLE: 'Local service ownership or recorded job state could not be verified.',
} as Record<string, string>)[code] ?? 'The local service action could not be completed.');
const knownCodes = new Set(['CONFIG_ERROR', 'CONFIG_CONFLICT', 'CONFIG_PATH_DENIED', 'TUNNEL_DISABLED', 'TUNNEL_TRANSPORT_INVALID',
  'TUNNEL_CONFIG_INVALID', 'TUNNEL_CLIENT_INVALID', 'TUNNEL_PATH_INVALID', 'TUNNEL_ALREADY_RUNNING', 'TUNNEL_CONTROL_UNAVAILABLE',
  'TUNNEL_START_FAILED', 'TUNNEL_DOCTOR_TIMEOUT', 'TUNNEL_DOCTOR_FAILED', 'TUNNEL_EXITED', 'TUNNEL_FAILED', 'TUNNEL_CANCELLED',
  'PANEL_SERVICE_START_FAILED', 'PANEL_SERVICE_EXITED', 'HTTP_START_FAILED',
  'PANEL_EXTERNAL_SERVICE', 'PANEL_JOBS_ACTIVE', 'PANEL_JOBS_UNVERIFIED', 'PANEL_STOP_TIMEOUT', 'PANEL_CLOSED', 'PANEL_STATE_UNAVAILABLE', 'INVALID_ARGUMENT']);
const codeOf = (error: unknown) => error instanceof AppError && knownCodes.has(error.code) ? error.code : 'PANEL_RUNTIME_FAILED';
const sameFile = (a: BigIntStats, b: BigIntStats) => a.ino === b.ino && a.birthtimeNs === b.birthtimeNs &&
  (a.dev === b.dev || process.platform === 'win32' && (a.dev === 0n || b.dev === 0n));

async function noLinkedParents(target: string) {
  if (!path.isAbsolute(target)) throw fail('PANEL_STATE_UNAVAILABLE');
  let current = path.parse(target).root;
  for (const component of target.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink()) throw fail('PANEL_STATE_UNAVAILABLE');
  }
}

async function httpReady(config: AppConfig): Promise<boolean> {
  return new Promise(resolve => {
    let settled = false, bytes = 0, text = '';
    const finish = (ready: boolean) => { if (!settled) { settled = true; clearTimeout(timer); resolve(ready); } };
    const req = request({ host: '127.0.0.1', port: config.http.port, path: '/healthz', method: 'GET', agent: false }, response => {
      if (response.statusCode !== 200) { response.resume(); finish(false); return; }
      response.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 1024) { req.destroy(); finish(false); } else text += chunk.toString('utf8');
      });
      response.once('end', () => { try { const value = JSON.parse(text); finish(value?.ok === true && value?.service === 'webcodex-mcp'); } catch { finish(false); } });
      response.once('error', () => finish(false));
    });
    const timer = setTimeout(() => { req.destroy(); finish(false); }, 1500);
    req.once('error', () => finish(false)); req.end();
  });
}

/** HTTP uses a private parent-child IPC channel so Windows can run normal service cleanup without a forced process kill. */
export async function runPanelHttp(config: AppConfig, options: TunnelRunOptions & { entryPoint?: string } = {}): Promise<{ exit_code: number }> {
  const cancelled = () => fail('TUNNEL_CANCELLED');
  if (options.signal?.aborted) throw cancelled();
  if (config.server?.transport !== 'http') throw fail('INVALID_ARGUMENT');
  const entryPoint = options.entryPoint ?? fileURLToPath(new URL('./cli.js', import.meta.url));
  await noLinkedParents(path.dirname(entryPoint));
  const entry = await lstat(entryPoint);
  if (!entry.isFile() || entry.isSymbolicLink() || entry.nlink !== 1) throw fail('PANEL_SERVICE_START_FAILED');
  let executable: string;
  try {
    const selected = config.nodePath || process.execPath;
    if (!path.isAbsolute(selected) || /\.(?:cmd|bat|ps1)$/i.test(selected) || /[\x00-\x1f\x7f]/.test(selected)) throw fail('PANEL_SERVICE_START_FAILED');
    executable = await realpath(selected);
    if (!(await lstat(executable)).isFile()) throw fail('PANEL_SERVICE_START_FAILED');
    await access(executable, constants.X_OK);
  } catch { throw fail('PANEL_SERVICE_START_FAILED'); }
  await assertTunnelConfigRevision(config.configPath, options.expectedConfigRevision);
  if (options.signal?.aborted) throw cancelled();
  const allowed = new Set(['PATH', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'PATHEXT', 'LANG', 'LC_ALL', 'TZ']);
  // HTTP-managed services must retain the same OpenSSH prerequisite as tunnels.
  if (process.platform === 'win32') allowed.add('PROGRAMDATA');
  const environment: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) if (allowed.has(name.toUpperCase()) && value !== undefined) environment[name] = value;
  if (options.expectedConfigRevision) environment.WEBCODEX_PANEL_CONFIG_REVISION = options.expectedConfigRevision;
  return new Promise((resolve, reject) => {
    let ready = false, stopSent = false, settled = false, reportedFailure: string | undefined;
    const child = spawn(executable, [entryPoint, 'serve', '--config', config.configPath, '--transport', 'http'], {
      cwd: path.dirname(config.configPath), env: environment, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const stop = () => {
      if (stopSent || !child.connected) return;
      stopSent = true;
      // Sending failure never forfeits ownership. stopOwned times out while retaining this run until the child actually exits.
      child.send({ type: 'webcodex_panel_shutdown' }, () => {});
    };
    const cleanup = () => { options.signal?.removeEventListener('abort', stop); };
    options.signal?.addEventListener('abort', stop, { once: true });
    if (options.signal?.aborted) stop();
    child.on('message', (message: unknown) => {
      if (!message || typeof message !== 'object') return;
      const notice = message as { type?: unknown; code?: unknown };
      if (notice.type === 'webcodex_panel_failed') {
        reportedFailure = typeof notice.code === 'string' && ['CONFIG_CONFLICT', 'CONFIG_ERROR', 'HTTP_START_FAILED', 'PANEL_RUNTIME_FAILED'].includes(notice.code)
          ? notice.code : 'PANEL_RUNTIME_FAILED';
        return;
      }
      if (notice.type !== 'webcodex_panel_ready') return;
      ready = true;
      // The first cancellation can arrive before the child's entry module installed its listener; repeat once at readiness.
      if (options.signal?.aborted) { stopSent = false; stop(); }
      else {
        try {
          options.onProgress?.({ type: 'phase', phase: 'starting' });
          options.onProgress?.({ type: 'status', status: { state: 'local_http_ready', connected: true, exit_code: 0 } });
        } catch { /* A status observer cannot control the managed process. */ }
      }
    });
    child.once('error', () => {
      if (settled || child.pid !== undefined) return;
      settled = true; cleanup(); reject(fail('PANEL_SERVICE_START_FAILED'));
    });
    child.once('close', code => {
      if (settled) return;
      settled = true; cleanup();
      if (options.signal?.aborted) reject(cancelled());
      else if (reportedFailure || code !== 0) reject(fail(reportedFailure ?? 'PANEL_SERVICE_EXITED'));
      else resolve({ exit_code: 0 });
    });
  });
}

/** Reads only the existence of a lock and aggregate job counts. No lease, migration, or job recovery is performed. */
export async function inspectPanelRuntime(config: AppConfig): Promise<PanelRuntimeInspection> {
  try { await noLinkedParents(config.stateDir); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { external: false, activeJobs: 0 };
    throw fail('PANEL_STATE_UNAVAILABLE');
  }
  let external = false;
  let observedTunnel: TunnelStatus | undefined;
  try {
    await noLinkedParents(path.join(config.stateDir, 'tunnel'));
    await lstat(path.join(config.stateDir, 'tunnel', 'launcher.lock'));
    // The tunnel layer already has a bounded, identity-checked abandoned-lock
    // recovery path. Let a managed start reach it only when the recorded PID is
    // definitely gone; malformed, inaccessible or live launchers stay external.
    observedTunnel = await readTunnelStatus(config, { timeoutMs: 1500 });
    external = observedTunnel.state !== 'not_running';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw fail('PANEL_STATE_UNAVAILABLE');
  }
  try {
    const daemonLock = await lstat(path.join(config.stateDir, 'daemon.lock'), { bigint: true });
    if (!daemonLock.isFile() || daemonLock.isSymbolicLink() || daemonLock.nlink !== 1n) throw fail('PANEL_STATE_UNAVAILABLE');
    const leasePath = path.join(config.stateDir, 'owner.sqlite');
    const leaseInfo = await lstat(leasePath, { bigint: true });
    if (!leaseInfo.isFile() || leaseInfo.isSymbolicLink() || leaseInfo.nlink !== 1n) throw fail('PANEL_STATE_UNAVAILABLE');
    let lease: DatabaseSync | undefined;
    try {
      lease = new DatabaseSync(leasePath);
      lease.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE; ROLLBACK;');
      // The diagnostic JSON survived a crash, but SQLite confirms no daemon
      // owns the state. StateStore will replace the record when startup begins.
    } catch {
      external = true;
    } finally {
      try { lease?.close(); } catch {}
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    try {
      await lstat(path.join(config.stateDir, 'daemon.lock'));
      // A diagnostic record without a verifiable SQLite lease is never safe to
      // recover automatically.
      external = true;
    } catch (lockError) {
      if ((lockError as NodeJS.ErrnoException).code !== 'ENOENT') throw fail('PANEL_STATE_UNAVAILABLE');
    }
  }
  let activeJobs: number | null = null;
  const database = path.join(config.stateDir, 'webcodex.sqlite');
  try {
    const before = await lstat(database, { bigint: true });
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1n) throw fail('PANEL_STATE_UNAVAILABLE');
    // Open with O_NOFOLLOW where available and confirm identity before the read-only SQLite connection.
    const handle = await open(database, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      if (!sameFile(before, await handle.stat({ bigint: true }))) throw fail('PANEL_STATE_UNAVAILABLE');
      const db = new DatabaseSync(database, { readOnly: true });
      try {
        db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=250');
        if (config.device && db.prepare("SELECT 1 FROM sqlite_master WHERE name='webcodex_state_identity'").get()) {
          const identity = db.prepare('SELECT device_id FROM webcodex_state_identity WHERE singleton=1').get();
          if (identity?.device_id !== config.device.id) throw fail('PANEL_STATE_UNAVAILABLE');
        }
        const table = db.prepare("SELECT 1 FROM sqlite_master WHERE name='webcodex_jobs'").get();
        const count = table ? Number(db.prepare("SELECT COUNT(*) AS count FROM webcodex_jobs WHERE status IN ('queued','running')").get()?.count) : 0;
        if (!Number.isSafeInteger(count) || count < 0 || !sameFile(before, await lstat(database, { bigint: true }))) throw fail('PANEL_STATE_UNAVAILABLE');
        activeJobs = count;
      } finally { db.close(); }
    } finally { await handle.close(); }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') activeJobs = 0;
    // A linked, changed, busy, or incompatible database must never become a false zero.
  }
  // An owned launcher's lock is external to this read-only inspector too. Always
  // observe health afresh; the manager separately tracks which run it owns.
  const tunnel = config.server?.transport === 'http' ? undefined : observedTunnel ?? await readTunnelStatus(config, { timeoutMs: 1500 });
  const connected = config.server?.transport === 'http' ? await httpReady(config) : tunnel?.connected === true;
  return { external, connected, activeJobs, ...(tunnel ? { tunnel } : {}) };
}

type OwnedRun = {
  config: AppConfig; revision: string; controller: AbortController; done: Promise<void>;
  state: PanelRuntimeStatus['state']; phase: PanelRuntimeStatus['phase']; connected: boolean; startedAt: string;
  everConnected: boolean; recoveryAllowed: boolean; health?: PanelTunnelHealth; healthObservedAt?: number; lastConnectedAt?: string;
  reconnect?: PanelRuntimeStatus['reconnect'];
};

/** A local panel owns only runs it created; an existing CLI launcher is never signalled or adopted. */
export class PanelRuntime {
  private readonly load: NonNullable<PanelRuntimeOptions['load']>;
  private readonly run: NonNullable<PanelRuntimeOptions['run']>;
  private readonly inspect: NonNullable<PanelRuntimeOptions['inspect']>;
  private readonly shutdownTimeoutMs: number;
  private readonly reconnectDelaysMs: readonly number[];
  private queue: Promise<unknown> = Promise.resolve();
  private pendingActions = new Map<string, Promise<{ ok: true; action: PanelRuntimeAction['action']; status: PanelRuntimeStatus }>>();
  private owned?: OwnedRun;
  private state: PanelRuntimeStatus['state'] = 'stopped';
  private errorCode?: string;
  private closed = false;
  private updating = false;
  get closedState(): boolean { return this.closed; }
  private lastConnectedAt?: string;

  constructor(private readonly configPath: string, options: PanelRuntimeOptions = {}) {
    this.load = options.load ?? loadPanelRuntimeSnapshot;
    this.run = options.run ?? ((config, launch) => config.server?.transport === 'http' ? runPanelHttp(config, launch) : runTunnel(config, launch));
    this.inspect = options.inspect ?? inspectPanelRuntime;
    this.shutdownTimeoutMs = options.shutdownTimeoutMs ?? 10000;
    if (!Number.isInteger(this.shutdownTimeoutMs) || this.shutdownTimeoutMs < 1 || this.shutdownTimeoutMs > 60000) throw fail('INVALID_ARGUMENT');
    this.reconnectDelaysMs = [...(options.reconnectDelaysMs ?? [1000, 3000, 10000])];
    if (this.reconnectDelaysMs.length > 3 || this.reconnectDelaysMs.some(delay => !Number.isInteger(delay) || delay < 1 || delay > 60000)) throw fail('INVALID_ARGUMENT');
  }

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation, operation);
    this.queue = result.catch(() => {});
    return result;
  }

  async status(): Promise<PanelRuntimeStatus> {
    const owned = this.owned;
    const base: PanelRuntimeStatus = { state: owned?.state ?? this.state, managed: Boolean(owned), connected: false,
      connection_verified: false, configuration_status: 'unavailable', active_jobs: null, restart_required: false,
      ...(this.errorCode ? { error_code: this.errorCode } : {}), ...(this.lastConnectedAt ? { last_connected_at: this.lastConnectedAt } : {}),
      ...(owned ? { phase: owned.phase, started_at: owned.startedAt, loaded_revision: owned.revision, transport: owned.config.server?.transport ?? 'stdio',
        ...(owned.reconnect ? { reconnect: { ...owned.reconnect } } : {}) } : {}) };
    let latest: PanelRuntimeSnapshot | undefined;
    try {
      latest = await this.load(this.configPath);
      base.configuration_status = owned && latest.revision !== owned.revision ? 'changed' : 'current';
      base.restart_required = base.configuration_status === 'changed';
    } catch (error) {
      base.error_code = codeOf(error);
      if (!owned) base.state = 'failed';
    }
    // An invalid disk edit does not invalidate the immutable configuration of
    // an already-owned process. Recheck that process; never reuse its old green light.
    const config = owned?.config ?? latest?.config;
    if (!config) return base;
    base.transport = config.server?.transport ?? 'stdio';
    try {
      const inspection = await this.inspect(config);
      // This observation started before the old run ended; use a fresh snapshot instead of reporting it as managed.
      if (owned !== this.owned) return this.status();
      base.active_jobs = inspection.activeJobs;
      base.health_checked_at = new Date().toISOString();
      base.connection_verified = typeof inspection.connected === 'boolean' && (!inspection.tunnel ||
        tunnelStates.has(inspection.tunnel.state) && !unverifiedTunnelStates.has(inspection.tunnel.state));
      if (inspection.tunnel) base.tunnel = publicTunnelHealth(inspection.tunnel);
      if (owned) {
        base.state = owned.state; base.phase = owned.phase;
        owned.connected = base.connection_verified && inspection.connected === true && owned.state !== 'stopping' && !owned.reconnect;
        owned.health = base.tunnel;
        owned.healthObservedAt = Date.now();
        base.connected = owned.connected;
        if (base.connected) { owned.everConnected = true; owned.lastConnectedAt = base.health_checked_at; }
        if (owned.reconnect) base.reconnect = { ...owned.reconnect };
      } else if (inspection.external) {
        base.state = 'external'; base.connected = base.connection_verified && inspection.connected === true; base.needs_one_time_handoff = true;
        delete base.error_code;
      } else if (base.state === 'external') {
        base.state = 'stopped'; this.state = 'stopped';
        delete base.error_code; this.errorCode = undefined;
      }
    } catch (error) {
      base.error_code = codeOf(error);
      base.connection_verified = false; base.connected = false;
      if (owned) { owned.connected = false; owned.health = undefined; owned.healthObservedAt = undefined; }
      if (!owned) base.state = 'failed';
    }
    if (base.connected) this.lastConnectedAt = base.health_checked_at;
    if (this.lastConnectedAt) base.last_connected_at = this.lastConnectedAt;
    return base;
  }

  action(input: PanelRuntimeAction): Promise<{ ok: true; action: PanelRuntimeAction['action']; status: PanelRuntimeStatus }> {
    if (!input || !['start', 'stop', 'restart'].includes(input.action) ||
      (input.expected_revision !== undefined && !/^[a-f0-9]{64}$/.test(input.expected_revision))) return Promise.reject(fail('INVALID_ARGUMENT'));
    const key = `${input.action}:${input.expected_revision ?? ''}`;
    const pending = this.pendingActions.get(key);
    if (pending) return pending;
    const operation = this.serialize(async () => {
      if (this.closed) throw fail('PANEL_CLOSED');
      if (this.updating) throw new AppError('UPDATE_IN_PROGRESS', 'An update is restarting the local service.');
      // An unrelated invalid edit must not prevent stopping the already-owned run with its original job configuration.
      if (input.action === 'stop' && this.owned && input.expected_revision === undefined) {
        await this.stopOwned();
        return { ok: true as const, action: input.action, status: await this.status() };
      }
      const latest = await this.load(this.configPath);
      this.assertRevision(input.expected_revision, latest.revision);
      if (input.action === 'start') {
        if (!this.owned) await this.start(latest);
      } else if (input.action === 'stop') {
        if (this.owned) await this.stopOwned();
        else await this.requireNoExternal(latest.config);
      } else {
        if (this.owned) await this.stopOwned();
        else await this.requireNoExternal(latest.config);
        const fresh = await this.load(this.configPath);
        // A configuration edited during shutdown needs a new explicit restart, even if no revision was supplied.
        this.assertRevision(latest.revision, fresh.revision);
        await this.start(fresh);
      }
      return { ok: true as const, action: input.action, status: await this.status() };
    }).catch(error => { if (error instanceof AppError && error.code === 'UPDATE_IN_PROGRESS') throw error; throw fail(codeOf(error)); });
    this.pendingActions.set(key, operation);
    void operation.finally(() => { if (this.pendingActions.get(key) === operation) this.pendingActions.delete(key); }).catch(() => {});
    return operation;
  }

  private assertRevision(expected: string | undefined, actual: string) {
    if (expected !== undefined && expected !== actual) throw fail('CONFIG_CONFLICT');
  }

  /** Hold service actions while an updater switches the installed runtime. */
  pauseForUpdate(): Promise<boolean> {
    return this.serialize(async () => {
      if (this.closed) throw fail('PANEL_CLOSED');
      if (this.updating) throw new AppError('UPDATE_IN_PROGRESS', 'An update is already in progress.');
      const wasRunning = Boolean(this.owned);
      if (wasRunning) await this.stopOwned();
      else {
        const latest = await this.load(this.configPath);
        const inspection = await this.inspect(latest.config);
        if (inspection.external) throw fail('PANEL_EXTERNAL_SERVICE');
        if (inspection.activeJobs === null) throw fail('PANEL_JOBS_UNVERIFIED');
        if (inspection.activeJobs > 0) throw fail('PANEL_JOBS_ACTIVE');
      }
      this.updating = true;
      return wasRunning;
    });
  }

  async resumeAfterUpdate(wasRunning: boolean): Promise<void> {
    await this.serialize(async () => { this.updating = false; });
    if (wasRunning) await this.action({ action: 'start' });
  }

  private async requireNoExternal(config: AppConfig) {
    if ((await this.inspect(config)).external) { this.state = 'external'; throw fail('PANEL_EXTERNAL_SERVICE'); }
  }

  private async start(snapshot: PanelRuntimeSnapshot) {
    await this.requireNoExternal(snapshot.config);
    const owned: OwnedRun = { config: structuredClone(snapshot.config), revision: snapshot.revision, controller: new AbortController(),
      done: Promise.resolve(), state: 'starting', phase: 'checking', connected: false, everConnected: false, recoveryAllowed: true, startedAt: new Date().toISOString() };
    this.owned = owned; this.state = 'starting'; this.errorCode = undefined;
    const progress = (event: TunnelProgressEvent) => {
      if (this.owned !== owned || owned.controller.signal.aborted) return;
      if (event.type === 'phase') {
        owned.phase = event.phase;
        if (event.phase === 'starting') owned.state = 'running';
      } else {
        owned.connected = event.status.connected === true;
        owned.health = publicTunnelHealth(event.status);
        owned.healthObservedAt = Date.now();
        if (owned.connected) { owned.everConnected = true; owned.lastConnectedAt = new Date().toISOString(); this.lastConnectedAt = owned.lastConnectedAt; }
      }
    };
    owned.done = Promise.resolve().then(async () => {
      let attempts = 0;
      while (true) {
        try {
          await this.run(owned.config, { signal: owned.controller.signal, registerSignalHandlers: false,
            expectedConfigRevision: owned.revision, onProgress: progress });
          return; // A clean or user-signalled exit is never an automatic restart request.
        } catch (error) {
          if (!await this.prepareReconnect(owned, error, attempts)) throw error;
          attempts++;
        }
      }
    })
      .then(() => { if (this.owned === owned) { this.state = 'stopped'; this.errorCode = undefined; } })
      .catch(error => {
        if (this.owned !== owned) return;
        const code = codeOf(error);
        if (owned.controller.signal.aborted && code === 'TUNNEL_CANCELLED') { this.state = 'stopped'; this.errorCode = undefined; }
        else { this.state = code === 'TUNNEL_ALREADY_RUNNING' ? 'external' : 'failed'; this.errorCode = code; }
      }).finally(() => { if (this.owned === owned) this.owned = undefined; });
  }

  private async prepareReconnect(owned: OwnedRun, error: unknown, attempt: number): Promise<boolean> {
    // Leave network recovery to the official client while it is alive. A
    // replacement is considered only after its owned run has fully exited.
    if (codeOf(error) !== 'TUNNEL_EXITED' || owned.config.server?.transport !== 'stdio' || !owned.everConnected ||
        this.closed || !owned.recoveryAllowed || owned.controller.signal.aborted || this.owned !== owned || attempt >= this.reconnectDelaysMs.length) return false;
    // Unknown/authorization/rate-limit failures are not evidence of a safe
    // transient disconnect. Do not restart on the strength of an old green light.
    if (owned.health?.last_error_category !== 'network_timeout' || owned.health.state !== 'network_timeout' ||
        owned.healthObservedAt === undefined || Date.now() - owned.healthObservedAt > 15000) return false;
    const verify = async () => {
      if (this.closed || !owned.recoveryAllowed || owned.controller.signal.aborted || this.owned !== owned) throw fail('TUNNEL_CANCELLED');
      const latest = await this.load(this.configPath);
      this.assertRevision(owned.revision, latest.revision);
      const inspection = await this.inspect(owned.config);
      if (inspection.external) throw fail('PANEL_EXTERNAL_SERVICE');
      if (inspection.activeJobs === null) throw fail('PANEL_JOBS_UNVERIFIED');
      if (inspection.activeJobs > 0) throw fail('PANEL_JOBS_ACTIVE');
      if (inspection.connected === true || inspection.tunnel?.last_error_category === 'authentication_or_permission' ||
          inspection.tunnel?.last_error_category === 'rate_limited') throw fail('PANEL_STATE_UNAVAILABLE');
      if (this.closed || !owned.recoveryAllowed || owned.controller.signal.aborted || this.owned !== owned) throw fail('TUNNEL_CANCELLED');
    };
    await verify();
    const delay = this.reconnectDelaysMs[attempt];
    owned.connected = false; owned.state = 'starting'; owned.phase = 'checking';
    owned.reconnect = { attempt: attempt + 1, max_attempts: this.reconnectDelaysMs.length, next_attempt_at: new Date(Date.now() + delay).toISOString() };
    await new Promise<void>(resolve => {
      const signal = owned.controller.signal;
      const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
      const timer = setTimeout(finish, delay);
      signal.addEventListener('abort', finish, { once: true });
      if (signal.aborted) finish();
    });
    await verify();
    owned.reconnect = undefined; owned.health = undefined; owned.healthObservedAt = undefined;
    return true;
  }

  private async stopOwned() {
    const owned = this.owned;
    if (!owned) return;
    // A rejected stop (for example while a job is active) still expresses that
    // this run must not be automatically replaced after it later exits.
    owned.recoveryAllowed = false;
    if (!owned.controller.signal.aborted && !owned.reconnect) {
      const inspection = await this.inspect(owned.config);
      if (this.owned !== owned) return;
      if (inspection.activeJobs === null) throw fail('PANEL_JOBS_UNVERIFIED');
      if (inspection.activeJobs > 0) throw fail('PANEL_JOBS_ACTIVE');
      owned.state = 'stopping'; owned.connected = false;
      owned.controller.abort();
    }
    // No child is running during backoff, so cancellation need not signal a
    // process or wait for jobs and can never start a replacement afterwards.
    if (owned.reconnect && !owned.controller.signal.aborted) { owned.state = 'stopping'; owned.controller.abort(); }
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([owned.done, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(fail('PANEL_STOP_TIMEOUT')), this.shutdownTimeoutMs); })]);
    } finally { clearTimeout(timer); }
  }

  close(): Promise<void> {
    return this.serialize(async () => {
      if (this.closed) return;
      await this.stopOwned();
      this.closed = true;
    });
  }
}

async function loadPanelRuntimeSnapshot(configPath: string): Promise<PanelRuntimeSnapshot> {
  // The configuration editor provides the same bounded, validated snapshot used for save/restart CAS.
  const { readConfigDocument } = await import('./config-admin.js');
  const document = await readConfigDocument(configPath);
  return { config: await validateConfig(document.raw, document.fullPath), revision: document.revision };
}
