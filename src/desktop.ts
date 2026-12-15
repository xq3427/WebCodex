import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { AppError } from './errors.js';
import { loadConfig } from './config.js';
import { startManagedPanel } from './panel-launcher.js';
import type { PanelRuntimeStatus } from './panel-runtime.js';
import { runToolRepair } from './repair.js';
import type { AppConfig } from './types.js';

// Private inherited pipe. Only the initial line contains a URL.
export function desktopState(status: PanelRuntimeStatus): string {
  if (status.state === 'external') return 'external';
  if (status.configuration_status !== 'current') return status.configuration_status;
  if (status.reconnect) return 'reconnecting';
  if (status.connected && status.connection_verified) return status.transport === 'http' ? 'local' : 'connected';
  if (status.state === 'running') return 'unverified';
  return status.state;
}

export async function runDesktop(config: AppConfig) {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const lines = input[Symbol.asyncIterator]();
  const panel = await startManagedPanel(config, {
    port: 0, write: () => {}, updates: Boolean(process.env.WEBCODEX_DESKTOP_ROOT), desktopPid: process.ppid,
    autoStart: process.env.WEBCODEX_RESUME_SERVICE === '1',
    onUpdateStarted: () => { process.stdout.write('bye-update\n', () => process.exit(0)); },
  }).catch(error => { input.close(); throw error; });
  if (process.env.WEBCODEX_RESUME_SERVICE === '1') {
    try {
      const deadline = Date.now() + 45000;
      while (true) {
        const status = await panel.runtime.status();
        if (status.state === 'running' && status.connected) break;
        if (status.state === 'failed' || status.state === 'external' || status.state === 'stopped' || Date.now() > deadline) throw new AppError('UPDATE_START_FAILED', 'The service could not resume after updating.');
        await delay(100);
      }
    } catch (error) { await panel.close(); input.close(); throw error; }
  }
  const write = (message: string) => { if (process.stdout.writable) process.stdout.write(message + '\n'); };
  process.stdout.on('error', () => input.close());
  let closed = false;
  try {
    write('ready ' + panel.url);
    while (true) {
      const { value: command, done } = await lines.next();
      if (done) break;
      try {
        if (command === 'quit') {
          await panel.close();
          closed = true;
          write('bye');
          return;
        }
        if (command === 'repair') {
          const latest = await loadConfig(config.configPath, { workspaceDiagnostics: true });
          const result = await runToolRepair(latest, { apply: true });
          write(result.ok ? 'repaired' : 'error REPAIR_INCOMPLETE');
          continue;
        }
        if (command === 'shutdown-for-update') {
          await panel.close();
          closed = true;
          write('bye-update');
          return;
        }
        if (panel.updates && command === 'updates-check') { write('updates ' + JSON.stringify(await panel.updates.check())); continue; }
        if (panel.updates && command.startsWith('updates-prepare ')) { const item = JSON.parse(command.slice('updates-prepare '.length)); write('updates ' + JSON.stringify(await panel.updates.prepare(item))); continue; }
        if (panel.updates && command.startsWith('updates-cancel ')) { write('updates ' + JSON.stringify(await panel.updates.cancel(command.slice('updates-cancel '.length)))); continue; }
        if (panel.updates && command.startsWith('updates-commit ')) { const result = await panel.updates.commit(command.slice('updates-commit '.length)); write('updates ' + JSON.stringify(result)); continue; }
        if (command !== 'start' && command !== 'stop' && command !== 'status') {
          write('error INVALID_ARGUMENT');
          continue;
        }
        const status = command === 'status' ? await panel.runtime.status() : (await panel.runtime.action({ action: command })).status;
        write('status ' + desktopState(status) + (status.managed ? ' managed' : ' idle'));
      } catch (error) {
        const code = error instanceof AppError && /^(PANEL|TUNNEL|CONFIG|HTTP|UPDATE)_[A-Z_]{1,50}$/.test(error.code) ? error.code : 'FAILED';
        write('error ' + code);
      }
    }
  } finally {
    input.close();
    process.stdin.pause();
    // Respect the shutdown guard after the tray exits in the middle of a job.
    while (!closed) {
      try { await panel.close(); closed = true; }
      catch { await delay(5000); }
    }
  }
}
