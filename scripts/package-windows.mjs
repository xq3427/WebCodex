import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { createReleasePackage } from './package-release.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Generate small, crisp 32-bit ICO images directly from the same W strokes.
// This keeps source checkouts free of binary build artifacts and extra dependencies.
function appIcon() {
  const sizes = [16, 32, 48, 64];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((n, i) => {
    const image = Buffer.alloc(40 + n * n * 4 + Math.ceil(n / 32) * 4 * n);
    image.writeUInt32LE(40); image.writeUInt32LE(n, 4); image.writeUInt32LE(2 * n, 8);
    image.writeUInt16LE(1, 12); image.writeUInt16LE(32, 14);
    const row = 6 + 16 * i;
    header[row] = header[row + 1] = n;
    header.writeUInt16LE(1, row + 4); header.writeUInt16LE(32, row + 6);
    header.writeUInt32LE(image.length, row + 8); header.writeUInt32LE(offset, row + 12);
    offset += image.length;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = Math.abs((x + 0.5) / n - 0.5), v = (y + 0.5) / n;
      if (Math.hypot(Math.max(0, u - 0.28), Math.max(0, Math.abs(v - 0.5) - 0.28)) > 0.215) continue;
      const ink = v >= 0.24 && v <= 0.76 && (Math.abs(u - (0.36 - 0.27 * v)) < 0.062 ||
        (v >= 0.36 && Math.abs(u - 0.38 * (v - 0.36)) < 0.062));
      image.writeUInt32LE(ink ? (u < 0.22 ? 0xff5ce3c5 : 0xfff0fffe) : 0xff14364d, 40 + ((n - y - 1) * n + x) * 4);
    }
    return image;
  });
  return Buffer.concat([header, ...images]);
}

export async function createWindowsPackage({ output } = {}) {
  if (process.platform !== 'win32') throw new Error('The Windows installer must be built on Windows with .NET Framework 4.8.');
  const compiler = ['Framework64', 'Framework'].map(dir => path.join(process.env.SystemRoot, 'Microsoft.NET', dir, 'v4.0.30319', 'csc.exe')).find(existsSync);
  if (!compiler) throw new Error('The Windows .NET Framework compiler was not found.');
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'webcodex-desktop-'));
  try {
    const staging = path.join(scratch, 'output');
    const release = await createReleasePackage({ output: staging, installer: true });
    const { version } = release;
    const target = path.resolve(output ?? path.join(root, 'release', version));
    const exe = 'WebCodex-' + version + '-setup.exe';
    const src = path.join(root, 'distribution', 'windows');
    const info = '[assembly:System.Reflection.AssemblyProduct("WebCodex")]\n' +
      '[assembly:System.Reflection.AssemblyInformationalVersion("' + version + '")]\n' +
      '[assembly:System.Reflection.AssemblyVersion("' + version.split('-')[0] + '")]\n';
    await writeFile(path.join(scratch, 'Version.cs'), info);
    await writeFile(path.join(scratch, 'icon.ico'), appIcon());
    const compile = async (file, name, args) => {
      const options = ['/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/utf8output', '/codepage:65001', '/win32icon:icon.ico',
        '/r:System.Windows.Forms.dll,System.Drawing.dll,Microsoft.CSharp.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll',
        '/out:' + name, ...args, 'Version.cs', path.join(src, file)];
      try { await run(compiler, options, { cwd: scratch, windowsHide: true, timeout: 60000 }); }
      catch (error) { throw new Error(file + ' compilation failed. ' + (error.stdout || error.stderr || error.message)); }
    };
    await compile('Tray.cs', 'WebCodex.exe', []);
    const tray = 'WebCodex-' + version + '-tray.exe';
    await copyFile(path.join(scratch, 'WebCodex.exe'), path.join(staging, tray), constants.COPYFILE_EXCL);
    await compile('Setup.cs', path.join('output', exe), ['/resource:output/' + release.installer.filename + ',WebCodex.zip', '/resource:WebCodex.exe,WebCodex.exe']);
    const bytes = await readFile(path.join(staging, exe));
    const digest = sha(bytes);
    const checks = await readFile(path.join(staging, 'SHA256SUMS'), 'utf8');
    await writeFile(path.join(staging, 'SHA256SUMS'), checks + digest + '  ' + exe + '\n' + sha(await readFile(path.join(staging, tray))) + '  ' + tray + '\n');
    const files = await readdir(staging);
    await mkdir(target, { recursive: true });
    if ((await lstat(target)).isSymbolicLink()) throw new Error('Release output cannot be a symbolic link.');
    for (const name of files) if (existsSync(path.join(target, name))) throw new Error('Release output already exists: ' + name);
    for (const name of files) await copyFile(path.join(staging, name), path.join(target, name), constants.COPYFILE_EXCL);
    return { output: target, version, exe, tray, sha256: digest, size_bytes: bytes.length, installer: release.installer, package: release.filename };
  } finally {
    if (path.dirname(scratch) !== path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('webcodex-desktop-')) throw new Error('Unexpected desktop staging directory.');
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { output: { type: 'string' } }, allowPositionals: false });
  console.log(JSON.stringify(await createWindowsPackage(values), null, 2));
}
