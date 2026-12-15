import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { defaultUnifiedConfig } from '../src/config.js';
import { desktopState } from '../src/desktop.js';

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
async function fixture(t: TestContext) {
  const temp = await realpath(os.tmpdir());
  const dir = await mkdtemp(path.join(temp, 'webcodex-desktop-test-'));
  t.after(async () => {
    assert.equal(path.dirname(dir), temp);
    assert.ok(path.basename(dir).startsWith('webcodex-desktop-test-'));
    await rm(dir, { recursive: true, force: true, maxRetries: 4 });
  });
  const root = path.join(dir, '测试 workspace');
  await mkdir(root);
  const file = path.join(dir, '自定义 config.json');
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>(resolve => server.close(() => resolve()));
  const data = { ...defaultUnifiedConfig(root, file), server: { transport: 'http' },
    http: { port, bearerToken: 'synthetic-only-test-desktop-credential' } };
  await writeFile(file, JSON.stringify(data), { mode: 0o600 });
  return { file, data };
}

async function launch(t: TestContext) {
  const { file, data } = await fixture(t);
  const proc = spawn(process.execPath, [cli, 'desktop', '--config', file], { windowsHide: true, stdio: 'pipe' });
  const exit = once(proc, 'close');
  t.after(async () => {
    if (proc.exitCode === null) proc.stdin.end();
    const fallback = setTimeout(() => proc.kill(), 8000);
    try { await exit; } finally { clearTimeout(fallback); }
  });
  let diagnostics = '';
  proc.stderr.on('data', bytes => diagnostics += bytes);
  const output = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  const read = async (): Promise<string> => {
    const line = await output.next();
    assert.equal(line.done, false, 'Desktop process exited before replying');
    return line.value;
  };
  const ready = await read();
  assert.ok(/^ready http:\/\/127\.0\.0\.1:\d+\/#token=[a-zA-Z0-9_-]{43}$/.test(ready));
  const url = new URL(ready.slice(6));
  const send = async (command: string) => { proc.stdin.write(command + '\n'); return read(); };
  const finished = async () => {
    assert.equal((await exit)[0], 0);
    assert.ok(!diagnostics.includes('#token=') && !diagnostics.includes(data.http.bearerToken));
    await assert.rejects(fetch(url.origin));
  };
  return { proc, send, url, finished, data, file };
}

test('tray never labels a local HTTP or an unverified connection as a verified tunnel', () => {
  const state = { state: 'running' as const, managed: true, connected: true, connection_verified: true,
    active_jobs: 0, restart_required: false, configuration_status: 'current' as const };
  assert.equal(desktopState(state), 'connected');
  assert.equal(desktopState({ ...state, transport: 'http' }), 'local');
  assert.equal(desktopState({ ...state, connection_verified: false }), 'unverified');
  assert.equal(desktopState({ ...state, configuration_status: 'unavailable' }), 'unavailable');
  assert.equal(desktopState({ ...state, state: 'external' }), 'external');
});

test('desktop launch opens only a local panel, service actions share ownership, quit releases it', { timeout: 45000 }, async t => {
  const { url, send, finished } = await launch(t);
  assert.equal((await fetch(url.origin)).status, 200);
  assert.equal(await send('status'), 'status stopped idle');
  assert.equal(await send('invalid --apply unexpected private text'), 'error INVALID_ARGUMENT');
  let state = await send('start');
  for (let i = 0; i < 100 && state !== 'status local managed'; i++) { await delay(100); state = await send('status'); }
  assert.equal(state, 'status local managed');
  assert.equal(await send('stop'), 'status stopped idle');
  assert.equal(await send('quit'), 'bye');
  await finished();
});

test('loss of the tray closes the isolated panel even without an explicit quit', { timeout: 25000 }, async t => {
  const { proc, finished } = await launch(t);
  proc.stdin.end();
  await finished();
});

test('repair CLI defaults to diagnostics and preserves custom paths and config bytes', { timeout: 25000 }, async t => {
  const { file, data } = await fixture(t);
  const bytes = JSON.stringify({ ...data, gitPath: path.join(path.dirname(file), 'missing-git.exe') });
  await writeFile(file, bytes);
  const proc = spawn(process.execPath, [cli, 'repair', '--config', file], { windowsHide: true });
  let output = '';
  proc.stdout.on('data', b => output += b);
  assert.equal((await once(proc, 'close'))[0], 1);
  const report = JSON.parse(output);
  assert.equal(report.apply, false);
  assert.equal(report.ok, false);
  assert.ok(report.tools.some((item: { tool: string }) => item.tool === 'git'));
  assert.equal(await readFile(file, 'utf8'), bytes);
  assert.ok(!output.includes(data.http.bearerToken));
});
