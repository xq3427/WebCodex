import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { forbiddenPath, isReviewedSyntheticPdf, localLinks, readCandidate, scanText } from './audit-repository.mjs';

test('flags credential-like material but never returns the matched bytes', () => {
  const credential = 'sk-' + 'x'.repeat(40);
  const key = '-----BEGIN ' + 'PRIVATE KEY-----';
  const findings = scanText('examples/example.txt', 'first\n' + credential + '\n' + key);
  assert.deepEqual(findings.map(f => [f.rule, f.line]), [['credential-token', 2], ['private-key', 3]]);
  assert.ok(!JSON.stringify(findings).includes(credential));
  assert.ok(!JSON.stringify(findings).includes(key));
});

test('runtime and credentials are forbidden even when force-added to Git', () => {
  for (const file of ['.webcodex/state/db.sqlite', 'config.json', 'config.toml', '.env.production',
    'my.local.toml', 'private.pem', 'dist/src/cli.js', 'research/notes.md', 'experiments/draft.ts'])
    assert.equal(forbiddenPath(file), true, file);
  for (const file of ['examples/config.example.toml', 'examples/config.example.json',
    '.env.example', '.github/workflows/ci.yml', 'test/config.test.ts']) assert.equal(forbiddenPath(file), false, file);
});

test('local documentation links must exist and cannot expose private archives', () => {
  assert.equal(localLinks('README.md', '[docs](docs/README.md) [web](https://example.com) [a](#anchor)').length, 0);
  assert.equal(localLinks('README.md', '[missing](docs/missing-guide.md)').length, 1);
  assert.equal(localLinks('README.md', '[private](.webcodex/config.toml)').length, 1);
  assert.equal(localLinks('README.md', '[escape](../../outside.md)').length, 1);
});

test('synthetic fixture exemption is narrow and does not suppress other keys', () => {
  const synthetic = ['sk', 'synthetic-unified-config-never-output-123456'].join('-');
  assert.equal(scanText('test/unified-integration.test.ts', synthetic).length, 0);
  assert.equal(scanText('README.md', synthetic).length, 1);
  assert.equal(scanText('test/unified-integration.test.ts', 'sk-' + 'y'.repeat(40)).length, 1);
});

test('test files cannot bypass personal path or tunnel identity checks', () => {
  const personalPath = ['C:', 'Users', 'private-user', 'project'].join('\\');
  const tunnel = 'tunnel_' + 'a'.repeat(32);
  const network = 'https://' + ['172', '20', '40', '80'].join('.');
  const findings = scanText('test/example.test.ts', [personalPath, tunnel, network].join('\n'));
  assert.deepEqual(findings.map(({ rule, line }) => [rule, line]).sort(), [
    ['personal-windows-path', 1], ['live-tunnel-identity', 2], ['private-network-endpoint', 3],
  ].sort());
  assert.ok(!JSON.stringify(findings).includes(personalPath));
  assert.ok(!JSON.stringify(findings).includes(tunnel));
  for (const user of ['example', 'Public', 'Default'])
    assert.equal(scanText('test/example.test.ts', ['C:', 'Users', user, 'project'].join('\\')).length, 0);
});

test('binary exemption accepts only the reviewed synthetic PDF bytes', () => {
  const reviewed = readFileSync(new URL('../test/fixtures/webcodex-reading-check.pdf', import.meta.url));
  assert.equal(isReviewedSyntheticPdf(reviewed), true);
  assert.equal(isReviewedSyntheticPdf(Buffer.from('%PDF-1.7\nreplacement')), false);
  const changed = Buffer.from(reviewed);
  changed[changed.length - 1] ^= 1;
  assert.equal(isReviewedSyntheticPdf(changed), false);
  assert.equal(isReviewedSyntheticPdf(Buffer.concat([reviewed, Buffer.from('\nextra content')])), false);
});

test('candidate inspection and read failures use safe fixed findings without exception contents', () => {
  const secret = 'synthetic-sensitive-error-details';
  const ordinary = { size: 12, isFile: () => true, isSymbolicLink: () => false };
  for (const code of ['EACCES', 'EBUSY', 'EPERM', 'EIO']) {
    for (const phase of ['stat', 'read']) {
      const denied = () => { throw Object.assign(new Error(secret), { code, path: secret }); };
      const result = readCandidate('synthetic-candidate.txt', {
        lstatSync: phase === 'stat' ? denied : () => ordinary,
        readFileSync: denied,
      });
      assert.deepEqual(result, { rule: 'unreadable-candidate' });
      assert.ok(!JSON.stringify(result).includes(secret));
    }
  }
  assert.deepEqual(readCandidate('removed.txt', { lstatSync: () => { throw Object.assign(new Error(secret), { code: 'ENOENT' }); } }), { rule: 'missing-candidate' });
  assert.deepEqual(readCandidate('raced.txt', { lstatSync: () => ordinary, readFileSync: () => { throw Object.assign(new Error(secret), { code: 'ENOENT' }); } }), { rule: 'missing-candidate' });
  const bytes = Buffer.from('safe fixture');
  assert.deepEqual(readCandidate('readable.txt', { lstatSync: () => ordinary, readFileSync: () => bytes }), { bytes });
});

test('audit CLI fails closed with a safe finding for locked candidates including metadata', t => {
  const parent = realpathSync(tmpdir());
  const directory = mkdtempSync(path.join(parent, 'webcodex-audit-fixture-'));
  t.after(() => {
    const resolved = realpathSync(directory);
    assert.equal(path.dirname(resolved), parent);
    assert.ok(path.basename(resolved).startsWith('webcodex-audit-fixture-'));
    rmSync(resolved, { recursive: true, force: true });
  });
  mkdirSync(path.join(directory, 'scripts'));
  mkdirSync(path.join(directory, 'src'));
  mkdirSync(path.join(directory, 'docs'));
  copyFileSync(new URL('./audit-repository.mjs', import.meta.url), path.join(directory, 'scripts/audit-repository.mjs'));
  writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ type: 'module', version: '1.0.0', license: 'MIT' }));
  writeFileSync(path.join(directory, 'package-lock.json'), JSON.stringify({ version: '1.0.0', packages: { '': { version: '1.0.0', license: 'MIT' } } }));
  writeFileSync(path.join(directory, 'src/version.ts'), "export const VERSION = '1.0.0';\n");
  writeFileSync(path.join(directory, 'docs/tools.json'), JSON.stringify({ server: { version: '1.0.0' }, tools: [] }));
  writeFileSync(path.join(directory, 'LICENSE'), 'Synthetic MIT fixture\n');
  writeFileSync(path.join(directory, 'candidate.txt'), 'Safe synthetic candidate\n');
  execFileSync('git', ['init', '--quiet'], { cwd: directory, windowsHide: true });
  const script = path.join(directory, 'scripts/audit-repository.mjs');
  const baseline = spawnSync(process.execPath, [script], { cwd: directory, encoding: 'utf8', windowsHide: true });
  assert.equal(baseline.status, 0, baseline.stderr);
  assert.equal(JSON.parse(baseline.stdout).ok, true);
  const preload = path.join(directory, 'deny-read.mjs');
  for (const file of ['candidate.txt', 'package-lock.json']) {
    writeFileSync(preload, `import fs from 'node:fs';\nimport path from 'node:path';\nimport { syncBuiltinESMExports } from 'node:module';\nconst original = fs.readFileSync;\nfs.readFileSync = function(file, ...args) {\n  if (String(file) === path.join(process.cwd(), ${JSON.stringify(file)})) throw Object.assign(new Error('synthetic-sensitive-error-details'), { code: 'EBUSY' });\n  return original.call(this, file, ...args);\n};\nsyncBuiltinESMExports();\n`);
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, script], { cwd: directory, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic-sensitive-error-details|Error:|\bat file:/);
    assert.deepEqual(result.stderr.trim().split('\n').map(line => JSON.parse(line)), [{ file, rule: 'unreadable-candidate' }]);
    assert.deepEqual(JSON.parse(result.stdout), { ok: false, candidate_files: 8, findings: 1, scope: 'Git tracked and non-ignored untracked files; ignored local data was not scanned' });
  }
});
