import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findNpmCli } from '../scripts/package-release.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const windows = process.platform === 'win32';
const shell = windows ? 'powershell.exe' : '/bin/sh';
const script = windows ? 'install.ps1' : 'install.sh';

function run(executable, args, options = {}) {
  const result = spawnSync(executable, args, { encoding: 'utf8', windowsHide: true, timeout: 120_000, ...options });
  if (result.error) throw result.error;
  return result;
}

function runAsync(executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { windowsHide: true, ...options });
    let stdout = '';
    let stderr = '';
    const deadline = setTimeout(() => { child.kill(); reject(new Error('Installer exceeded the test deadline.')); }, 30_000);
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    child.once('error', error => { clearTimeout(deadline); reject(error); });
    child.once('exit', status => { clearTimeout(deadline); resolve({ status, stdout, stderr }); });
  });
}

async function downloadFixture(t, handleRequest) {
  const f = await fixture(t);
  const server = http.createServer(handleRequest);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const localOrigin = `http://127.0.0.1:${server.address().port}`;
  const installer = path.join(f.bundle, script);
  let text = await readFile(installer, 'utf8');
  // Only the fixture copy uses HTTP, short deadlines and an unavailable system
  // Node. The shipped installer always uses the official HTTPS source.
  if (windows) {
    text = text.replace(/    \$nodeCommand = Get-Command[^\n]+/, '    $nodeCommand = $null');
    text = text.replace('$downloadTimeoutSeconds = 600', '$downloadTimeoutSeconds = 1')
      .replace('$downloadIoTimeoutSeconds = 30', '$downloadIoTimeoutSeconds = 1')
      .replace('$downloadRetryDelaySeconds = 2', '$downloadRetryDelaySeconds = 0');
  } else {
    text = text.replace('node_exe=$(command -v node || true)', "node_exe=''")
      .replace('DOWNLOAD_MAX_SECONDS=600', 'DOWNLOAD_MAX_SECONDS=1')
      .replace('DOWNLOAD_CONNECT_SECONDS=20', 'DOWNLOAD_CONNECT_SECONDS=1')
      .replace('DOWNLOAD_IDLE_SECONDS=30', 'DOWNLOAD_IDLE_SECONDS=1')
      .replace('DOWNLOAD_RETRY_DELAY_SECONDS=2', 'DOWNLOAD_RETRY_DELAY_SECONDS=0')
      .replace("--proto '=https'", "--proto '=http,https'");
  }
  text = text.replaceAll('https://nodejs.org', localOrigin);
  await writeFile(installer, text);
  f.invokeAsync = () => runAsync(shell, windows
    ? ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', installer, '-InstallDir', f.installDir, '-NoPanel']
    : [installer, '--install-dir', f.installDir, '--no-panel'], { cwd: f.temporary, env: { ...f.env, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } });
  return f;
}

async function fixture(t, version = '0.0.0-install-test.1', withCli = true) {
  const temporary = await realpath(await mkdtemp(path.join(os.tmpdir(), 'webcodex-installer-')));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const bundle = path.join(temporary, "release bundle 中文's");
  const source = path.join(temporary, 'source');
  const packageRoot = path.join(source, 'package');
  const installDir = path.join(temporary, "installed app 中文's");
  const workspace = path.join(temporary, "workspace 中文's");
  await mkdir(path.join(packageRoot, 'dist', 'src'), { recursive: true });
  await mkdir(bundle);
  await cp(path.join(root, 'distribution'), bundle, { recursive: true });
  // Installer fixtures run independently of the host account's proxy settings.
  if (windows) {
    const scriptPath = path.join(bundle, 'install.ps1');
    const installer = await readFile(scriptPath, 'utf8');
    await writeFile(scriptPath, installer.replace('$settings = [Net.WebRequest]::DefaultWebProxy', '$settings = $null'));
  }
  await writeFile(path.join(packageRoot, 'package.json'), JSON.stringify({
    name: 'webcodex-mcp', version, type: 'module', bin: { 'webcodex-mcp': 'dist/src/cli.js' },
    scripts: { postinstall: 'node -e "require(\'fs\').writeFileSync(process.env.TEST_INSTALL_SCRIPT_MARKER,\'unexpected\')"' },
  }));
  if (withCli) await writeFile(path.join(packageRoot, 'dist', 'src', 'cli.js'), `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const args=process.argv.slice(2);
const config=args[args.indexOf('--config')+1];
if(!config)process.exit(9);
if(process.env.TEST_SETUP_TRACE)fs.appendFileSync(process.env.TEST_SETUP_TRACE,JSON.stringify(args)+'\\n');
if(args[0]==='setup'&&process.env.TEST_FAIL_SETUP_VERSION==='${version}'){
  console.error('Synthetic setup failed');
  process.exit(23);
}
if(args[0]==='setup'&&fs.existsSync(config)&&fs.readFileSync(config,'utf8').includes('synthetic_invalid_config')){
  console.error('Synthetic configuration is invalid');
  process.exit(24);
}
if(args[0]==='setup'&&!fs.existsSync(config))fs.writeFileSync(config,'synthetic_config = true\\n');
fs.writeFileSync(path.join(path.dirname(config),'last-call.json'),JSON.stringify(args));
console.log('Synthetic installer CLI completed');
`);
  const archiveName = `webcodex-mcp-${version}.tgz`;
  const archive = path.join(bundle, archiveName);
  const env = { ...process.env, npm_config_registry: 'http://127.0.0.1:9', npm_config_offline: 'true', npm_config_cache: path.join(temporary, 'cache'), TEST_INSTALL_SCRIPT_MARKER: path.join(temporary, 'lifecycle-script-ran'), WEBCODEX_INSTALL_NO_PAUSE: '1' };
  // Use Node's Unicode path handling: the system tar on some Windows runners
  // encodes the Chinese destination as question marks before opening the file.
  const packed = run(process.execPath, [await findNpmCli(), 'pack', '--json', '--ignore-scripts', '--offline', '--cache', env.npm_config_cache, '--pack-destination', bundle], { cwd: packageRoot, env });
  assert.equal(packed.status, 0, packed.stdout + packed.stderr);
  assert.equal(JSON.parse(packed.stdout)[0].filename, archiveName);
  const hash = createHash('sha256').update(await readFile(archive)).digest('hex');
  await writeFile(path.join(bundle, 'SHA256SUMS'), `${hash}  ${archiveName}\n`);
  const invoke = (target = installDir, { defaultWorkspace = false, extraArgs = [], noPanel = true } = {}) => run(shell, windows
    ? ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(bundle, script), '-InstallDir', target, ...(defaultWorkspace ? [] : ['-Workspace', workspace]), ...(noPanel ? ['-NoPanel'] : []), ...extraArgs]
    : [path.join(bundle, script), '--install-dir', target, ...(defaultWorkspace ? [] : ['--workspace', workspace]), ...(noPanel ? ['--no-panel'] : []), ...extraArgs], { cwd: temporary, env });
  return { temporary, bundle, source, installDir, workspace, archive, version, env, invoke };
}

test('installers verify local package and official portable runtime without global installation', async () => {
  const ps = await readFile(path.join(root, 'distribution/install.ps1'), 'utf8');
  const sh = await readFile(path.join(root, 'distribution/install.sh'), 'utf8');
  const cmd = await readFile(path.join(root, 'distribution/install.cmd'), 'utf8');
  for (const text of [ps, sh]) {
    assert.match(text, /SHA256SUMS/);
    assert.match(text, /SHASUMS256\.txt/);
    assert.match(text, /https:\/\/nodejs\.org\/dist/);
    assert.match(text, /22\.23\.2/);
    assert.match(text, /--omit=dev --ignore-scripts/);
    assert.doesNotMatch(text, /(?:npm(?:\.cmd)? install -g|Set-MpPreference|netsh|New-Service|Set-ExecutionPolicy|setx)/);
  }
  assert.match(cmd, /-File "%~dp0install\.ps1"/);
  assert.match(cmd, /exit \/b %WEBCODEX_INSTALL_EXIT%/);
});

test('native installer deploys a synthetic offline package, preserves config, reuses a release and starts its launcher', { timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const first = f.invoke();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.match(first.stdout, /Package checksum verified/);
  const config = path.join(f.installDir, 'config.toml');
  const initialArgs = JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8'));
  assert.deepEqual(initialArgs, ['setup', '--workspace', f.workspace, '--config', config, '--no-panel']);
  assert.equal(await readFile(config, 'utf8'), 'synthetic_config = true\n');
  assert.equal((await stat(f.workspace)).isDirectory(), true);
  await assert.rejects(stat(f.env.TEST_INSTALL_SCRIPT_MARKER), { code: 'ENOENT' });
  const installedCli = path.join(f.installDir, 'app', f.version, 'node_modules/webcodex-mcp/dist/src/cli.js');
  const initialMtime = (await stat(installedCli)).mtimeMs;
  await writeFile(config, 'existing_private_setting = "preserve exactly"\n');
  const repeat = f.invoke();
  assert.equal(repeat.status, 0, repeat.stdout + repeat.stderr);
  assert.match(repeat.stdout, /Reusing this verified release/);
  assert.equal((await stat(installedCli)).mtimeMs, initialMtime);
  assert.equal(await readFile(config, 'utf8'), 'existing_private_setting = "preserve exactly"\n');
  const launch = run(shell, windows
    ? ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(f.installDir, 'webcodex.ps1')]
    : [path.join(f.installDir, 'webcodex')], { env: f.env });
  assert.equal(launch.status, 0, launch.stdout + launch.stderr);
  assert.deepEqual(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8')), ['setup', '--config', config]);
  assert.deepEqual(await readdir(path.join(f.installDir, 'app')), [f.version]);
});

test('a modified setup archive fails its checksum before creating installation files', async t => {
  const f = await fixture(t);
  await writeFile(f.archive, 'modified package bytes');
  const result = f.invoke();
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /SHA-256 verification failed/);
  await assert.rejects(stat(f.installDir), { code: 'ENOENT' });
});

test('portable Node download retries an interrupted connection and still enforces its checksum', { timeout: 45_000 }, async t => {
  let manifests = 0;
  let archives = 0;
  let archiveName;
  const f = await downloadFixture(t, (request, response) => {
    if (request.url.endsWith('/SHASUMS256.txt')) {
      manifests++;
      if (manifests === 1) {
        response.writeHead(200, { 'Content-Length': 500, Connection: 'close' });
        response.end('incomplete');
      } else {
        const system = windows ? 'win' : process.platform === 'darwin' ? 'darwin' : 'linux';
        archiveName = `node-v22.23.2-${system}-${process.arch}.${windows ? 'zip' : 'tar.gz'}`;
        response.end(`${createHash('sha256').update('expected official archive bytes').digest('hex')}  ${archiveName}\n`);
      }
    } else {
      archives++;
      response.end('tampered archive');
    }
  });
  const result = await f.invokeAsync();
  assert.notEqual(result.status, 0);
  assert.equal(manifests, 2, result.stdout + result.stderr);
  assert.equal(archives, 1, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /SHA-256 verification failed/);
  assert.match(result.stdout + result.stderr, /attempt 2\/3/);
  assert.deepEqual(await readdir(path.join(f.installDir, 'runtime')), []);
  await assert.rejects(stat(path.join(f.installDir, 'app')), { code: 'ENOENT' });
});

test('portable Node download stops a stalled response, limits retries and removes partial files', { timeout: 45_000 }, async t => {
  let requests = 0;
  const f = await downloadFixture(t, (_request, response) => {
    requests++;
    response.writeHead(200, { 'Content-Length': 500 });
    response.write('partial');
    // Keep the connection open with an unfinished body until the installer
    // itself times out. Server teardown closes any remaining test sockets.
  });
  const started = Date.now();
  const result = await f.invokeAsync();
  assert.notEqual(result.status, 0);
  assert.equal(requests, 3, result.stdout + result.stderr);
  assert.ok(Date.now() - started < 15_000, 'A stalled download must fail within the configured bounded attempts.');
  assert.match(result.stdout + result.stderr, /after 3 attempts/);
  assert.match(result.stdout + result.stderr, /safely rerun this installer/);
  assert.match(result.stdout + result.stderr, /[Pp]roxy/);
  assert.deepEqual(await readdir(path.join(f.installDir, 'runtime')), []);
  await assert.rejects(stat(path.join(f.installDir, 'app')), { code: 'ENOENT' });
});

async function extractPortableFixture(f, entries, expectedRoot = 'node-v22.23.2-win-x64') {
  const installer = await readFile(path.join(root, 'distribution/install.ps1'), 'utf8');
  const mainOffset = installer.search(/\r?\ntry \{\r?\n    Write-Host/);
  assert.ok(mainOffset > 0, 'Installer functions must be available for the extraction harness.');
  const declarations = installer.slice(0, mainOffset);
  const helper = path.join(f.temporary, 'extract-runtime.ps1');
  const quote = value => "'" + value.replaceAll("'", "''") + "'";
  const destination = path.join(f.installDir, 'runtime', '.install-0123456789abcdef0123456789abcdef');
  const archive = path.join(f.temporary, 'runtime.zip');
  const statements = entries.map(entry => {
    const attributes = entry.attributes === undefined ? '' : '$entry.ExternalAttributes = ' + entry.attributes + ';';
    return '$entry = $zip.CreateEntry(' + quote(entry.name) + '); ' + attributes + ' $stream = $entry.Open(); $stream.WriteByte(65); $stream.Dispose();';
  }).join('\n');
  await writeFile(helper, '\uFEFF' + declarations + [
    '', '$null = [IO.Directory]::CreateDirectory(' + quote(destination) + ')',
    "$null = [Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem')",
    "$null = [Reflection.Assembly]::LoadWithPartialName('System.IO.Compression')",
    '$zip = [IO.Compression.ZipFile]::Open(' + quote(archive) + ', [IO.Compression.ZipArchiveMode]::Create)',
    'try { ' + statements + ' } finally { $zip.Dispose() }',
    'Expand-PortableNode ' + quote(archive) + ' ' + quote(destination) + ' ' + quote(expectedRoot),
    "Write-Output 'EXTRACTION_COMPLETE'", '',
  ].join('\n'));
  return { result: run(shell, ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', helper]), destination, declarations, quote };
}

test('Windows portable runtime extraction preserves and cleans nested files beyond MAX_PATH', { skip: !windows }, async t => {
  const f = await fixture(t);
  const name = 'node-v22.23.2-win-x64/' + 'nested-package/'.repeat(15) + 'marker.txt';
  const { result, destination, declarations, quote } = await extractPortableFixture(f, [{ name }]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const target = path.join(destination, ...name.split('/'));
  assert.ok(target.length > 260);
  assert.equal(await readFile(target, 'utf8'), 'A');
  const cleanup = path.join(f.temporary, 'cleanup-runtime.ps1');
  await writeFile(cleanup, '\uFEFF' + declarations + '\nRemove-Temporary ' + quote(destination) + ' ' + quote(path.dirname(destination)) + '\n');
  const removed = run(shell, ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', cleanup]);
  assert.equal(removed.status, 0, removed.stdout + removed.stderr);
  await assert.rejects(stat(destination), { code: 'ENOENT' });
});

test('Windows portable runtime extraction rejects traversal, path aliases and links before writing', { skip: !windows }, async t => {
  const f = await fixture(t);
  const rootName = 'node-v22.23.2-win-x64';
  const unsafe = [
    { name: rootName + '/../escaped.txt' },
    { name: '/absolute.txt' },
    { name: rootName + '/C:/drive.txt' },
    { name: rootName + '/name. /file.txt' },
    { name: rootName + '/NUL.txt' },
    { name: rootName + '/link', attributes: 0xa1ff0000 | 0 },
    { name: rootName + '/reparse', attributes: 0x400 },
  ];
  for (const [index, entry] of unsafe.entries()) {
    const sample = { ...f, temporary: path.join(f.temporary, String(index)), installDir: path.join(f.temporary, String(index), 'installed') };
    await mkdir(sample.temporary);
    const { result, destination } = await extractPortableFixture(sample, [{ name: rootName + '/safe.txt' }, entry]);
    assert.notEqual(result.status, 0, entry.name + '\n' + result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /portable Node archive contains/);
    assert.deepEqual(await readdir(destination), []);
  }
});

test('Linux rejects an incompatible glibc before downloading portable Node but reuses a compatible system Node', { skip: process.platform !== 'linux', timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const wrappers = path.join(f.temporary, 'platform wrappers');
  await mkdir(wrappers);
  const getconf = path.join(wrappers, 'getconf');
  const node = path.join(wrappers, 'node');
  await writeFile(getconf, '#!/bin/sh\nprintf \'%s\\n\' \'glibc 2.17\'\n');
  await writeFile(node, '#!/bin/sh\nexit 1\n');
  await chmod(getconf, 0o755);
  await chmod(node, 0o755);
  f.env.PATH = wrappers + path.delimiter + f.env.PATH;
  const incompatible = f.invoke();
  assert.notEqual(incompatible.status, 0);
  assert.match(incompatible.stdout + incompatible.stderr, /requires Linux with glibc 2\.28 or newer; detected: glibc 2\.17/);
  assert.doesNotMatch(incompatible.stdout + incompatible.stderr, /Downloading official portable Node/);
  await assert.rejects(stat(path.join(f.installDir, 'runtime')), { code: 'ENOENT' });
  await assert.rejects(stat(path.join(f.installDir, 'app')), { code: 'ENOENT' });
  await rm(node);
  const systemRuntime = f.invoke();
  assert.equal(systemRuntime.status, 0, systemRuntime.stdout + systemRuntime.stderr);
  assert.match(systemRuntime.stdout, /Using Node.js/);
  await assert.rejects(stat(path.join(f.installDir, 'runtime')), { code: 'ENOENT' });
});

test('an incomplete package fails and its temporary application staging directory is cleaned', { timeout: 180_000 }, async t => {
  const f = await fixture(t, '0.0.0-install-test.2', false);
  const result = f.invoke();
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /does not include the built WebCodex CLI/);
  assert.deepEqual(await readdir(path.join(f.installDir, 'app')), []);
  await assert.rejects(stat(path.join(f.installDir, 'config.toml')), { code: 'ENOENT' });
});

test('default workspace is separate from application and proxy is forwarded to setup', { timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const result = f.invoke(f.installDir, { defaultWorkspace: true, extraArgs: [windows ? '-Proxy' : '--proxy', 'http://127.0.0.1:9'] });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8')), [
    'setup', '--workspace', path.join(f.installDir, 'workspace'), '--config', path.join(f.installDir, 'config.toml'), '--no-panel', '--proxy', 'http://127.0.0.1:9',
  ]);
  assert.equal((await stat(path.join(f.installDir, 'workspace'))).isDirectory(), true);
});

test('fresh Windows setup uses a common Windows proxy only for downloads and respects bypasses', { skip: !windows, timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const source = await readFile(path.join(root, 'distribution/install.ps1'), 'utf8');
  const proxy = 'http://127.0.0.1:12345';
  const installer = path.join(f.bundle, 'install.ps1');
  const route = async (proxyExpression, directory, extraArgs = []) => {
    const target = path.join(f.temporary, directory);
    await writeFile(installer, source.replace('$settings = [Net.WebRequest]::DefaultWebProxy', '$settings = ' + proxyExpression));
    const result = f.invoke(target, { extraArgs });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /12345|proxy-secret/);
    assert.ok(!(await readFile(path.join(target, 'webcodex.ps1'), 'utf8')).includes(proxy));
    const args = JSON.parse(await readFile(path.join(target, 'last-call.json'), 'utf8'));
    return args.includes('--proxy') ? args[args.indexOf('--proxy') + 1] : undefined;
  };
  const common = "[Net.WebProxy]::new('" + proxy + "')";
  f.env.NO_PROXY = 'localhost,127.0.0.1';
  assert.equal(await route(common, 'common'), proxy);
  assert.equal(await route(common, 'explicit', ['-Proxy', 'http://127.0.0.1:9']), 'http://127.0.0.1:9');
  assert.equal(await route("[Net.WebProxy]::new('http://u:proxy-secret@127.0.0.1:12345')", 'protected'), undefined);
  assert.equal(await route("[Net.WebProxy]::new('" + proxy + "', $false, [string[]]@('^https://api[.]github[.]com'))", 'mixed'), undefined);
  f.env.NO_PROXY = 'localhost, .github.com';
  assert.equal(await route(common, 'bypassed'), undefined);
});

test('installing a new release preserves the old version and existing private configuration', { timeout: 180_000 }, async t => {
  const f = await fixture(t, '0.0.0-install-test.3');
  const initial = f.invoke();
  assert.equal(initial.status, 0, initial.stdout + initial.stderr);
  const oldCli = path.join(f.installDir, 'app', f.version, 'node_modules/webcodex-mcp/dist/src/cli.js');
  const oldMtime = (await stat(oldCli)).mtimeMs;
  await writeFile(path.join(f.installDir, 'config.toml'), 'existing_private_setting = "keep on upgrade"\n');
  const next = await fixture(t, '0.0.0-install-test.4');
  await rm(f.archive);
  await cp(next.archive, path.join(f.bundle, path.basename(next.archive)));
  await cp(path.join(next.bundle, 'SHA256SUMS'), path.join(f.bundle, 'SHA256SUMS'));
  const upgrade = f.invoke();
  assert.equal(upgrade.status, 0, upgrade.stdout + upgrade.stderr);
  assert.equal((await stat(oldCli)).mtimeMs, oldMtime);
  assert.equal(await readFile(path.join(f.installDir, 'config.toml'), 'utf8'), 'existing_private_setting = "keep on upgrade"\n');
  assert.deepEqual((await readdir(path.join(f.installDir, 'app'))).sort(), [f.version, next.version]);
  assert.match(await readFile(path.join(f.installDir, windows ? 'webcodex.ps1' : 'webcodex'), 'utf8'), /0\.0\.0-install-test\.4/);
});

test('an interrupted first setup publishes no launcher and a retry keeps the requested workspace and proxy', { timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const trace = path.join(f.temporary, 'attempts.jsonl');
  const config = path.join(f.installDir, 'config.toml');
  const proxy = 'http://127.0.0.1:9';
  const extraArgs = [windows ? '-Proxy' : '--proxy', proxy];
  const launchers = windows ? ['webcodex.ps1', 'start-webcodex.cmd'] : ['webcodex'];
  f.env.TEST_SETUP_TRACE = trace;
  f.env.TEST_FAIL_SETUP_VERSION = f.version;
  for (const noPanel of [false, true]) {
    const failed = f.invoke(f.installDir, { noPanel, extraArgs });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stdout + failed.stderr, /Synthetic setup failed/);
    for (const name of launchers) await assert.rejects(stat(path.join(f.installDir, name)), { code: 'ENOENT' });
    await assert.rejects(stat(config), { code: 'ENOENT' });
    assert.doesNotMatch(failed.stdout, /Start the management page later/);
  }
  delete f.env.TEST_FAIL_SETUP_VERSION;
  const retry = f.invoke(f.installDir, { noPanel: false, extraArgs });
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  const prepare = ['setup', '--workspace', f.workspace, '--config', config, '--no-panel', '--proxy', proxy];
  assert.deepEqual((await readFile(trace, 'utf8')).trim().split('\n').map(line => JSON.parse(line)),
    [prepare, prepare, prepare, ['setup', '--config', config]]);
  for (const name of launchers) assert.ok(!(await readFile(path.join(f.installDir, name), 'utf8')).includes(proxy));
});

test('a failed setup leaves previous launchers usable and a retry switches only after setup succeeds', { timeout: 180_000 }, async t => {
  const f = await fixture(t, '0.0.0-install-test.5');
  const trace = path.join(f.temporary, 'setup-calls.jsonl');
  f.env.TEST_SETUP_TRACE = trace;
  const initial = f.invoke(f.installDir, { noPanel: false });
  assert.equal(initial.status, 0, initial.stdout + initial.stderr);
  const config = path.join(f.installDir, 'config.toml');
  const calls = async () => (await readFile(trace, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(await calls(), [
    ['setup', '--workspace', f.workspace, '--config', config, '--no-panel'],
    ['setup', '--config', config],
  ], 'Prepare the configuration once, then open the dashboard with the saved configuration.');
  const launchers = (windows ? ['webcodex.ps1', 'start-webcodex.cmd'] : ['webcodex']).map(name => path.join(f.installDir, name));
  const readLaunchers = () => Promise.all(launchers.map(file => readFile(file)));
  const original = await readLaunchers();
  const next = await fixture(t, '0.0.0-install-test.6');
  next.env.TEST_SETUP_TRACE = trace;
  next.env.TEST_FAIL_SETUP_VERSION = next.version;
  const selected = path.join(f.installDir, 'other.toml');
  await writeFile(selected, 'existing = true\n');
  const extraArgs = [windows ? '-Config' : '--config', selected];
  for (const noPanel of [true, false]) {
    const failed = next.invoke(f.installDir, { noPanel, extraArgs });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stdout + failed.stderr, /Synthetic setup failed/);
    assert.deepEqual(await readLaunchers(), original);
  }
  assert.equal(await readFile(selected, 'utf8'), 'existing = true\n');
  const launch = windows
    ? run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '""' + launchers[1] + '""'], { env: next.env, windowsVerbatimArguments: true })
    : run(launchers[0], [], { env: next.env });
  assert.equal(launch.status, 0, launch.stdout + launch.stderr);
  assert.deepEqual((await calls()).at(-1), ['setup', '--config', config]);

  delete next.env.TEST_FAIL_SETUP_VERSION;
  await writeFile(trace, '');
  const retry = next.invoke(f.installDir, { noPanel: false, extraArgs });
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  assert.deepEqual(await calls(), [
    ['setup', '--workspace', next.workspace, '--config', selected, '--no-panel'],
    ['setup', '--config', selected],
  ]);
  assert.ok((await readFile(launchers[0], 'utf8')).includes(next.version));
});

test('Windows double-click entry point forwards quoted paths and returns installation failure', { skip: !windows, timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const command = `""${path.join(f.bundle, 'install.cmd')}" -InstallDir "${f.installDir}" -Workspace "${f.workspace}" -NoPanel"`;
  const invoke = () => run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { env: f.env, windowsVerbatimArguments: true });
  const success = invoke();
  assert.equal(success.status, 0, success.stdout + success.stderr);
  assert.equal(await readFile(path.join(f.installDir, 'config.toml'), 'utf8'), 'synthetic_config = true\n');
  await writeFile(f.archive, 'changed original bytes');
  const failure = invoke();
  assert.notEqual(failure.status, 0);
  assert.match(failure.stdout + failure.stderr, /SHA-256 verification failed/);
});

test('Windows installed launcher preserves failures and pauses only for an interactive error', { skip: !windows, timeout: 180_000 }, async t => {
  const f = await fixture(t);
  const installed = f.invoke();
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  const cli = path.join(f.installDir, 'app', f.version, 'node_modules/webcodex-mcp/dist/src/cli.js');
  await writeFile(cli, "console.log('Launcher diagnostic retained'); process.exit(process.argv[2] === 'fail' ? 37 : 0);\n");
  const launch = (argument, skipPause) => run(process.env.ComSpec || 'cmd.exe', [
    '/d', '/s', '/c', `""${path.join(f.installDir, 'start-webcodex.cmd')}" ${argument}"`,
  ], { env: { ...f.env, WEBCODEX_LAUNCH_NO_PAUSE: skipPause ? '1' : '0' }, input: '\r\n', windowsVerbatimArguments: true });
  const interactiveFailure = launch('fail', false);
  const automatedFailure = launch('fail', true);
  assert.equal(interactiveFailure.status, 37, interactiveFailure.stdout + interactiveFailure.stderr);
  assert.equal(automatedFailure.status, 37, automatedFailure.stdout + automatedFailure.stderr);
  assert.match(interactiveFailure.stdout, /Launcher diagnostic retained/);
  // PAUSE adds a localized prompt. Compare output rather than hard-code the
  // language configured on the Windows machine running this regression.
  assert.ok(interactiveFailure.stdout.length > automatedFailure.stdout.length, 'An interactive failure must retain its window with PAUSE.');
  const interactiveSuccess = launch('success', false);
  const automatedSuccess = launch('success', true);
  assert.equal(interactiveSuccess.status, 0, interactiveSuccess.stdout + interactiveSuccess.stderr);
  assert.equal(automatedSuccess.status, 0, automatedSuccess.stdout + automatedSuccess.stderr);
  assert.equal(interactiveSuccess.stdout, automatedSuccess.stdout, 'A successful command must not pause.');
});

test('an existing JSON configuration is preserved and selected by setup and the launcher', { timeout: 180_000 }, async t => {
  const f = await fixture(t);
  await mkdir(f.installDir);
  const config = path.join(f.installDir, 'config.json');
  const bytes = '{"existing_private_setting":"preserve this JSON"}\n';
  await writeFile(config, bytes);
  const result = f.invoke();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(await readFile(config, 'utf8'), bytes);
  await assert.rejects(stat(path.join(f.installDir, 'config.toml')), { code: 'ENOENT' });
  assert.deepEqual(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8')), [
    'setup', '--workspace', f.workspace, '--config', config, '--no-panel',
  ]);
  const launch = run(shell, windows
    ? ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(f.installDir, 'webcodex.ps1')]
    : [path.join(f.installDir, 'webcodex')], { env: f.env });
  assert.equal(launch.status, 0, launch.stdout + launch.stderr);
  assert.deepEqual(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8')), ['setup', '--config', config]);
  assert.equal(await readFile(config, 'utf8'), bytes);
});

test('two existing config formats require explicit selection before application installation', { timeout: 180_000 }, async t => {
  const f = await fixture(t);
  await mkdir(f.installDir);
  const json = path.join(f.installDir, 'config.json');
  const toml = path.join(f.installDir, 'config.toml');
  const jsonBytes = '{"existing_private_setting":"JSON"}\n';
  const tomlBytes = 'existing_private_setting = "TOML"\n';
  await writeFile(json, jsonBytes);
  await writeFile(toml, tomlBytes);
  const refused = f.invoke();
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout + refused.stderr, /Both config.json and config.toml exist/);
  await assert.rejects(stat(path.join(f.installDir, 'app')), { code: 'ENOENT' });
  await assert.rejects(stat(path.join(f.installDir, 'last-call.json')), { code: 'ENOENT' });
  assert.equal(await readFile(json, 'utf8'), jsonBytes);
  assert.equal(await readFile(toml, 'utf8'), tomlBytes);
  const selected = f.invoke(f.installDir, { extraArgs: [windows ? '-Config' : '--config', path.relative(f.temporary, json)] });
  assert.equal(selected.status, 0, selected.stdout + selected.stderr);
  assert.deepEqual(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8')), [
    'setup', '--workspace', f.workspace, '--config', json, '--no-panel',
  ]);
  assert.equal(await readFile(json, 'utf8'), jsonBytes);
  assert.equal(await readFile(toml, 'utf8'), tomlBytes);
  const repeat = f.invoke();
  assert.equal(repeat.status, 0, repeat.stdout + repeat.stderr);
  assert.equal(JSON.parse(await readFile(path.join(f.installDir, 'last-call.json'), 'utf8'))[4], json, 'A successful explicit selection resolves future ambiguity.');
});

const selectionFilename = '.webcodex-config-path';
const configFlag = windows ? '-Config' : '--config';
const launcherNames = windows ? ['webcodex.ps1', 'start-webcodex.cmd'] : ['webcodex'];
const selectionBytes = config => `webcodex-config-path-v1\n${config}\n`;
const launcherBytes = f => Promise.all(launcherNames.map(name => readFile(path.join(f.installDir, name))));

for (const format of ['json', 'toml']) {
  test(`external ${format.toUpperCase()} selection survives a repeat, upgrade and explicit switch`, { timeout: 180_000 }, async t => {
    const f = await fixture(t, '0.0.0-install-test.10');
    const config = path.join(f.temporary, `external config 中文's.${format}`);
    const bytes = format === 'json' ? '{"deviceId":"same-device","token":"synthetic-private-token"}\n' : 'device_id = "same-device"\ntoken = "synthetic-private-token"\n';
    await writeFile(config, bytes);
    const first = f.invoke(f.installDir, { extraArgs: [configFlag, path.relative(f.temporary, config)] });
    assert.equal(first.status, 0, first.stdout + first.stderr);
    const record = path.join(f.installDir, selectionFilename);
    assert.equal(await readFile(record, 'utf8'), selectionBytes(config));
    const repeat = f.invoke();
    assert.equal(repeat.status, 0, repeat.stdout + repeat.stderr);
    const next = await fixture(t, '0.0.0-install-test.11');
    const upgrade = next.invoke(f.installDir);
    assert.equal(upgrade.status, 0, upgrade.stdout + upgrade.stderr);
    assert.deepEqual(JSON.parse(await readFile(path.join(f.temporary, 'last-call.json'), 'utf8')), [
      'setup', '--workspace', next.workspace, '--config', config, '--no-panel',
    ]);
    assert.equal(await readFile(config, 'utf8'), bytes, 'Device identity and credentials must survive byte for byte.');
    for (const name of ['config.json', 'config.toml']) await assert.rejects(stat(path.join(f.installDir, name)), { code: 'ENOENT' });
    const switched = path.join(f.temporary, `selected other 中文's.${format}`);
    await writeFile(switched, bytes);
    // A deliberate selection takes priority even if the old record is damaged.
    await writeFile(record, 'invalid selection record\n');
    const change = next.invoke(f.installDir, { extraArgs: [configFlag, switched] });
    assert.equal(change.status, 0, change.stdout + change.stderr);
    assert.equal(await readFile(record, 'utf8'), selectionBytes(switched));
    const afterChange = next.invoke(f.installDir);
    assert.equal(afterChange.status, 0, afterChange.stdout + afterChange.stderr);
    assert.equal(JSON.parse(await readFile(path.join(f.temporary, 'last-call.json'), 'utf8'))[4], switched);
    assert.ok((await readFile(path.join(f.installDir, launcherNames[0]), 'utf8')).includes(next.version));
  });
}

test('legacy launcher selection is read as literal data and an unknown launcher requires explicit selection', { timeout: 180_000 }, async t => {
  const f = await fixture(t, '0.0.0-install-test.12');
  const config = path.join(f.temporary, "legacy external 中文's.toml");
  await writeFile(config, 'device_id = "legacy-device"\n');
  const first = f.invoke(f.installDir, { extraArgs: [configFlag, config] });
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const record = path.join(f.installDir, selectionFilename);
  await rm(record);
  const next = await fixture(t, '0.0.0-install-test.13');
  const upgrade = next.invoke(f.installDir);
  assert.equal(upgrade.status, 0, upgrade.stdout + upgrade.stderr);
  assert.equal(await readFile(record, 'utf8'), selectionBytes(config));
  assert.equal(JSON.parse(await readFile(path.join(f.temporary, 'last-call.json'), 'utf8'))[4], config);

  await rm(record);
  const marker = path.join(f.temporary, 'untrusted-launcher-executed');
  const malicious = windows ? `Set-Content -LiteralPath '${marker.replaceAll("'", "''")}' -Value unexpected\n` : `touch '${marker.replaceAll("'", "'\\''")}'\n`;
  await writeFile(path.join(f.installDir, launcherNames[0]), malicious);
  const old = await launcherBytes(f);
  const refused = next.invoke(f.installDir);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout + refused.stderr, /previous launcher configuration could not be identified/);
  assert.match(refused.stdout + refused.stderr, /[Cc]onfig PATH/);
  assert.deepEqual(await launcherBytes(f), old);
  await assert.rejects(stat(marker), { code: 'ENOENT' });
  await assert.rejects(stat(record), { code: 'ENOENT' });
});

test('missing, moved or invalid retained configuration preserves launchers and supports an explicit retry', { timeout: 180_000 }, async t => {
  const f = await fixture(t, '0.0.0-install-test.14');
  const config = path.join(f.temporary, "external original 中文's.json");
  const bytes = '{"deviceId":"original-device"}\n';
  await writeFile(config, bytes);
  const initial = f.invoke(f.installDir, { extraArgs: [configFlag, config] });
  assert.equal(initial.status, 0, initial.stdout + initial.stderr);
  const record = path.join(f.installDir, selectionFilename);
  const original = await launcherBytes(f);
  const next = await fixture(t, '0.0.0-install-test.15');
  await rm(config);
  const missing = next.invoke(f.installDir);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stdout + missing.stderr, /previous configuration is missing/);
  assert.match(missing.stdout + missing.stderr, /[Cc]onfig PATH/);
  await assert.rejects(stat(path.join(f.installDir, 'app', next.version)), { code: 'ENOENT' });
  assert.deepEqual(await launcherBytes(f), original);
  assert.equal(await readFile(record, 'utf8'), selectionBytes(config));

  for (const invalidRecord of ['broken\n', `webcodex-config-path-v1\nrelative.toml\n`, selectionBytes(config) + 'unexpected extra data\n']) {
    await writeFile(record, invalidRecord);
    const invalid = next.invoke(f.installDir);
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stdout + invalid.stderr, /saved configuration selection is invalid/);
    assert.deepEqual(await launcherBytes(f), original);
    assert.equal(await readFile(record, 'utf8'), invalidRecord);
  }
  await writeFile(record, selectionBytes(config));
  await writeFile(config, 'synthetic_invalid_config\n');
  const corrupt = next.invoke(f.installDir);
  assert.notEqual(corrupt.status, 0);
  assert.match(corrupt.stdout + corrupt.stderr, /Synthetic configuration is invalid/);
  assert.match(corrupt.stdout + corrupt.stderr, /[Cc]onfig PATH/);
  assert.deepEqual(await launcherBytes(f), original);
  assert.equal(await readFile(record, 'utf8'), selectionBytes(config));
  await rm(config);
  const moved = path.join(f.temporary, "moved configuration 中文's.json");
  await writeFile(moved, bytes);
  next.env.TEST_FAIL_SETUP_VERSION = next.version;
  const failed = next.invoke(f.installDir, { extraArgs: [configFlag, moved] });
  assert.notEqual(failed.status, 0);
  assert.deepEqual(await launcherBytes(f), original);
  assert.equal(await readFile(record, 'utf8'), selectionBytes(config));
  delete next.env.TEST_FAIL_SETUP_VERSION;
  const retry = next.invoke(f.installDir, { extraArgs: [configFlag, moved] });
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  assert.equal(await readFile(record, 'utf8'), selectionBytes(moved));
  const rerun = next.invoke(f.installDir);
  assert.equal(rerun.status, 0, rerun.stdout + rerun.stderr);
  assert.equal(await readFile(moved, 'utf8'), bytes);
  assert.equal(JSON.parse(await readFile(path.join(f.temporary, 'last-call.json'), 'utf8'))[4], moved);
});
