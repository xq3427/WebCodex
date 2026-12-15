import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { defaultUnifiedConfig } from '../dist/src/config.js';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('compiled tray speaks only through its private pipe and opens no user session during checks', { skip: process.platform !== 'win32', timeout: 90000 }, async t => {
  const system = process.env.SystemRoot;
  const compiler = [path.join(system, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), path.join(system, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')].find(existsSync);
  assert.ok(compiler, 'Windows .NET Framework compiler should be installed on the supported CI runner');
  const temp = await realpath(os.tmpdir());
  const base = await mkdtemp(path.join(temp, 'webcodex-tray-test-'));
  t.after(async () => {
    assert.equal(path.dirname(base), temp);
    assert.ok(path.basename(base).startsWith('webcodex-tray-test-'));
    await rm(base, { recursive: true, force: true, maxRetries: 4 });
  });
  const directory = path.join(base, '用户 配置');
  await mkdir(directory);
  const tray = path.join(directory, 'WebCodex.exe');
  const runtimeDirectory = path.join(directory, 'Node 运行时');
  const app = path.join(directory, '应用 程序');
  const runtime = path.join(runtimeDirectory, 'node.exe');
  const cli = path.join(app, 'dist', 'src', 'cli.js');
  const cfg = path.join(directory, '私有配置.json');
  const srcNode = process.execPath;
  await mkdir(runtimeDirectory);
  await copyFile(srcNode, runtime, constants.COPYFILE_EXCL);
  // Keep the real installed filenames and ESM/dependency layout. Spaces and
  // Unicode belong in their parent paths, not in node.exe or cli.js themselves.
  await mkdir(app);
  await cp(path.join(root, 'dist'), path.join(app, 'dist'), { recursive: true });
  await copyFile(path.join(root, 'package.json'), path.join(app, 'package.json'), constants.COPYFILE_EXCL);
  await cp(path.join(root, 'node_modules'), path.join(app, 'node_modules'), { recursive: true });
  await writeFile(path.join(directory, '.webcodex-runtime'), runtime + '\n' + cli + '\n', { encoding: 'utf8' });
  const workspace = path.join(directory, 'empty workspace');
  await mkdir(workspace);
  const raw = defaultUnifiedConfig(workspace, cfg);
  raw.server.transport = 'http';
  raw.http.bearerToken = 'synthetic-tray-test-secret-only-long-enough';
  await writeFile(cfg, JSON.stringify(raw), { encoding: 'utf8' });
  await writeFile(path.join(directory, '.webcodex-config-path'), 'webcodex-config-path-v1\n' + cfg + '\n', { encoding: 'utf8' });
  const version = '[assembly:System.Reflection.AssemblyInformationalVersion("test")]\n';
  await writeFile(path.join(directory, 'Version.cs'), version);
  await run(compiler, ['/nologo','/target:winexe','/platform:anycpu','/utf8output','/codepage:65001',
    '/r:System.Windows.Forms.dll,System.Drawing.dll,Microsoft.CSharp.dll', '/out:' + tray,
    'Version.cs', path.join(root, 'distribution/windows/Tray.cs')], { cwd: directory, windowsHide: true, timeout: 45000 });
  const { stdout, stderr } = await run(tray, ['--check'], { cwd: directory, windowsHide: true, timeout: 30000 });
  assert.equal(stdout, '');
  assert.equal(stderr, '');
  await writeFile(path.join(directory, '.webcodex-config-path'), 'bad-selection\n' + cfg + '\n', { encoding: 'utf8' });
  await assert.rejects(run(tray, ['--check'], { cwd: directory, windowsHide: true, timeout: 10000 }), { code: 1 });
  assert.equal(await readFile(cfg, 'utf8'), JSON.stringify(raw));
  assert.equal(digest(await readFile(cli)), digest(await readFile(path.join(root, 'dist/src/cli.js'))));
});
