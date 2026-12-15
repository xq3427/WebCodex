import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { defaultUnifiedConfig, validateConfig } from '../src/config.js';
import { serializeConfig } from '../src/config-format.js';
import { runToolRepair } from '../src/repair.js';
import type { SetupToolsDependencies } from '../src/setup-tools.js';

async function fixture(t: test.TestContext, format: 'json' | 'toml' = 'json') {
  const root = await mkdtemp(path.join(os.tmpdir(), 'webcodex-repair-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const configPath = path.join(root, 'config.' + format);
  const git = path.join(root, 'custom git.exe'), rg = path.join(root, 'custom rg.exe'), tunnel = path.join(root, 'custom tunnel.exe');
  const raw = { ...defaultUnifiedConfig(root, configPath), gitPath: git, rgPath: rg, tunnel: { enabled: false, id: '', apiKey: '', proxyUrl: '', clientPath: tunnel, clientVersion: 'auto', clientSha256: '0'.repeat(64) } };
  if (format === 'toml') raw.tunnel.enabled = false;
  const bytes = serializeConfig(raw, format);
  await writeFile(configPath, bytes);
  const config = await validateConfig(raw, configPath);
  let downloads = 0;
  const deps: SetupToolsDependencies = { platform: 'win32', arch: 'x64', env: { PATH: '' },
    probe: async file => file === process.execPath ? process.version : undefined,
    download: async () => { downloads++; throw new Error('No download is expected.'); },
  };
  return { root, configPath, config, raw, bytes, deps, downloads: () => downloads };
}

for (const format of ['json', 'toml'] as const) test('repair protects missing custom paths in ' + format + ' without creating managed directories', async t => {
  const f = await fixture(t, format);
  for (const apply of [false, true]) {
    const result = await runToolRepair(f.config, { apply }, f.deps);
    assert.equal(result.ok, false);
    assert.equal(result.tools.find(tool => tool.tool === 'node')?.status, 'available');
    for (const tool of ['git', 'rg', 'tunnel']) assert.equal(result.tools.find(entry => entry.tool === tool)?.status, 'blocked');
    assert.equal(await readFile(f.configPath, 'utf8'), f.bytes);
    await assert.rejects(readFile(path.join(f.root, 'tools', 'tunnel-client', 'install.json')), { code: 'ENOENT' });
    assert.equal(f.downloads(), 0);
  }
});

test('repair does not fall back to managed tools when a selected custom executable fails', async t => {
  const f = await fixture(t);
  const wrong = path.join(f.root, 'tools', 'git');
  await mkdir(wrong, { recursive: true });
  await writeFile(path.join(wrong, 'personal.txt'), 'keep this file');
  const result = await runToolRepair(f.config, { apply: true }, f.deps);
  assert.equal(result.tools.find(tool => tool.tool === 'git')?.status, 'blocked');
  assert.equal(await readFile(path.join(wrong, 'personal.txt'), 'utf8'), 'keep this file');
  assert.equal(await readFile(f.configPath, 'utf8'), f.bytes);
  assert.equal(f.downloads(), 0);
});

test('repair refuses malformed or linked selected configurations without writes', async t => {
  const f = await fixture(t);
  for (const bytes of ['{bad', '{"version":2,"version":2}']) {
    await writeFile(f.configPath, bytes);
    const result = await runToolRepair(f.config, { apply: true }, f.deps);
    assert.equal(result.ok, false);
    assert.ok(result.error);
    assert.equal(result.tools.length, 0);
    assert.equal(await readFile(f.configPath, 'utf8'), bytes);
  }
  const linked = path.join(f.root, 'linked.json');
  try { await symlink(f.configPath, linked); }
  catch (cause) { if (['EPERM', 'EACCES'].includes((cause as NodeJS.ErrnoException).code ?? '')) return; throw cause; }
  const result = await runToolRepair({ ...f.config, configPath: linked }, { apply: true }, f.deps);
  assert.equal(result.ok, false);
  assert.ok(result.error);
  assert.equal(f.downloads(), 0);
});

test('repair reads a current custom selection and does not act on an obsolete managed path', async t => {
  const f = await fixture(t);
  const managed = path.join(f.root, 'tools', 'git', 'v2.55.0.windows.5-win32-x64', 'bin', 'cmd', 'git.exe');
  const stale = { ...f.config, gitPath: managed };
  const result = await runToolRepair(stale, { apply: true }, f.deps);
  assert.equal(result.tools.find(tool => tool.tool === 'git')?.path, f.config.gitPath);
  assert.equal(result.tools.find(tool => tool.tool === 'git')?.status, 'blocked');
  assert.equal(f.downloads(), 0);
  assert.equal(await readFile(f.configPath, 'utf8'), f.bytes);
});

test('repair resolves path variables from the current config before evaluating custom paths', async t => {
  const f = await fixture(t);
  const raw = { ...f.raw, gitPath: '${configDir}/custom git.exe' };
  const bytes = serializeConfig(raw, 'json');
  await writeFile(f.configPath, bytes);
  const result = await runToolRepair(f.config, { apply: true }, f.deps);
  assert.equal(result.tools.find(tool => tool.tool === 'git')?.path, path.join(f.root, 'custom git.exe'));
  assert.equal(result.tools.find(tool => tool.tool === 'git')?.status, 'blocked');
  assert.equal(await readFile(f.configPath, 'utf8'), bytes);
  assert.equal(f.downloads(), 0);
});

async function customFixture(t: test.TestContext, format: 'json' | 'toml' = 'json') {
  const f = await fixture(t, format);
  const contents = new Map([
    [f.config.gitPath!, 'synthetic custom Git'],
    [f.config.rgPath, 'synthetic custom ripgrep'],
    [f.config.tunnel!.clientPath, 'synthetic custom tunnel client'],
  ]);
  for (const [file, bytes] of contents) await writeFile(file, bytes);
  const raw = { ...f.raw, tunnel: { ...f.raw.tunnel, clientVersion: 'v0.0.23',
    clientSha256: createHash('sha256').update(contents.get(f.config.tunnel!.clientPath)!).digest('hex') } };
  const bytes = serializeConfig(raw, format);
  await writeFile(f.configPath, bytes);
  const config = await validateConfig(raw, f.configPath);
  const versions = new Map([
    [process.execPath, process.version], [f.config.gitPath!, 'git version 2.55.0.windows.5'],
    [f.config.rgPath, 'ripgrep 15.2.0'], [f.config.tunnel!.clientPath, 'tunnel-client version 0.0.23'],
  ]);
  const probes: string[] = [];
  const deps = { ...f.deps, probe: async (file: string) => { probes.push(file); return versions.get(file); } };
  return { ...f, raw, config, bytes, contents, versions, probes, deps };
}

for (const format of ['json', 'toml'] as const) test('repair preserves working custom tools in ' + format + ' during checks and apply', async t => {
  const f = await customFixture(t, format);
  for (const apply of [false, true]) {
    const result = await runToolRepair(f.config, { apply }, f.deps);
    assert.equal(result.ok, true, JSON.stringify(result));
    for (const tool of ['git', 'rg', 'tunnel']) {
      const entry = result.tools.find(item => item.tool === tool);
      assert.equal(entry?.status, 'custom');
      assert.ok(f.contents.has(entry.path!));
    }
    assert.equal(await readFile(f.configPath, 'utf8'), f.bytes);
    for (const [file, bytes] of f.contents) assert.equal(await readFile(file, 'utf8'), bytes);
    await assert.rejects(lstat(path.join(f.root, 'tools')), { code: 'ENOENT' });
    assert.equal(f.downloads(), 0);
  }
});

for (const invalid of ['checksum', 'version'] as const) test('repair blocks a custom tunnel client with an invalid ' + invalid + ' without replacing it', async t => {
  const f = await customFixture(t);
  const executable = f.config.tunnel!.clientPath;
  if (invalid === 'checksum') await writeFile(executable, 'changed custom tunnel client');
  else f.versions.set(executable, 'tunnel-client version 0.0.24');
  const original = await readFile(executable);
  const result = await runToolRepair(f.config, { apply: true }, f.deps);
  assert.equal(result.ok, false);
  assert.equal(result.tools.find(tool => tool.tool === 'tunnel')?.status, 'blocked');
  if (invalid === 'checksum') assert.ok(!f.probes.includes(executable), 'A checksum mismatch must be rejected before executing the client.');
  assert.deepEqual(await readFile(executable), original);
  assert.equal(await readFile(f.configPath, 'utf8'), f.bytes);
  await assert.rejects(lstat(path.join(f.root, 'tools')), { code: 'ENOENT' });
  assert.equal(f.downloads(), 0);
});
