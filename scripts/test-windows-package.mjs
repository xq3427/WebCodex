import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createWindowsPackage } from './package-windows.mjs';

const run = promisify(execFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const root = fileURLToPath(new URL('../', import.meta.url));

test('Windows installer round-trip, isolated setup, repeat upgrade and tray lifecycle', { skip: process.platform !== 'win32', timeout: 240000 }, async t => {
  const temp = await realpath(os.tmpdir());
  const scratch = await mkdtemp(path.join(temp, 'webcodex-exe-test-'));
  t.after(async () => {
    assert.equal(path.dirname(scratch), temp);
    assert.ok(path.basename(scratch).startsWith('webcodex-exe-test-'));
    await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
  });
  const output = path.join(scratch, '发布 目录');
  const report = await createWindowsPackage({ output });
  const exe = path.join(output, report.exe);
  const extracted = path.join(scratch, '安装包 文件');
  const options = { windowsHide: true, cwd: scratch, timeout: 45000 };
  assert.equal(digest(await readFile(exe)), report.sha256);
  const checksums = await readFile(path.join(output, 'SHA256SUMS'), 'utf8');
  assert.ok(checksums.includes(report.sha256 + '  ' + report.exe));
  await run(exe, ['--extract-only', extracted], options);
  await assert.rejects(run(exe, ['--extract-only', extracted], options), { code: 1 });
  assert.deepEqual((await readdir(extracted)).sort(), [...report.installer.files, 'WebCodex.exe'].sort());
  assert.deepEqual(await readFile(path.join(extracted, report.package)), await readFile(path.join(output, report.package)));
  for (const file of ['install.cmd', 'install.ps1']) {
    assert.deepEqual(await readFile(path.join(extracted, file)), await readFile(path.join(root, 'distribution', file)));
  }
  for (const record of (await readFile(path.join(extracted, 'SHA256SUMS'), 'utf8')).trim().split('\n')) {
    const [hash, name] = record.split('  ');
    assert.equal(digest(await readFile(path.join(extracted, name))), hash);
  }
  const install = path.join(scratch, '用户 A');
  const config = path.join(scratch, '外置 测试.json');
  const workspace = path.join(scratch, '空 工作区');
  await mkdir(workspace);
  const { defaultUnifiedConfig } = await import('../dist/src/config.js');
  const data = defaultUnifiedConfig(workspace, config);
  data.http.bearerToken = 'synthetic-test-only-for-extracted-candidate';
  const expected = JSON.stringify(data);
  await writeFile(config, expected, { mode: 0o600 });
  const script = path.join(extracted, 'install.ps1');
  const ps = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-InstallDir', install, '-NoPanel'];
  // Existing synthetic config avoids all first-run tool downloads and never opens a browser.
  await run(ps, [...args, '-Config', config], { ...options, timeout: 120000 });
  await run(ps, args, options);
  assert.equal(await readFile(config, 'utf8'), expected);
  const record = path.join(install, '.webcodex-config-path');
  assert.equal(await readFile(record, 'utf8'), 'webcodex-config-path-v1\n' + config + '\n');
  const tray = path.join(install, 'WebCodex.exe');
  await copyFile(path.join(extracted, 'WebCodex.exe'), tray);
  await run(tray, ['--check'], options);
  await writeFile(record, 'invalid-selection\n' + config + '\n');
  await assert.rejects(run(tray, ['--check'], options), { code: 1 });
  assert.equal(await readFile(config, 'utf8'), expected);
});
