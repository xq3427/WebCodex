import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import path from 'node:path';
import { homedir } from 'node:os';
import { assertSafeConfigObject, configFormatForPath, parseConfigText } from './config-format.js';
import { configSchema, expandConfigPath } from './config.js';
import { AppError } from './errors.js';
import {
  inspectManagedSetupToolState, inspectSetupExecutable, inspectSetupExecutableSha256, installManagedSetupTool, managedSetupVersion, probeSetupExecutable,
  type SetupToolRecord, type SetupToolsDependencies, type ManagedSetupTool,
} from './setup-tools.js';
import type { AppConfig } from './types.js';

export type ToolRepairStatus = 'available' | 'custom' | 'missing' | 'repaired' | 'blocked' | 'failed';
export interface ToolRepairEntry {
  tool: 'node' | ManagedSetupTool;
  status: ToolRepairStatus;
  path?: string;
  version?: string;
  message?: string;
  action?: string;
}
export interface ToolRepairResult {
  ok: boolean;
  apply: boolean;
  tools: ToolRepairEntry[];
  error?: string;
}
export interface ToolRepairOptions {
  apply: boolean;
  proxyUrl?: string;
  onProgress?: (message: string) => void;
}
const error = (code: string, message: string) => new AppError(code, message);
const help = 'Review the selected paths or restore the verified installation, then run the check again. No configuration was changed.';

async function readOriginalConfig(configPath: string): Promise<Record<string, unknown>> {
  try {
    let parent = path.parse(path.resolve(configPath)).root;
    for (const part of path.dirname(path.resolve(configPath)).slice(parent.length).split(path.sep).filter(Boolean)) {
      parent = path.join(parent, part);
      const info = await lstat(parent);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error();
    }
    const before = await lstat(configPath, { bigint: true });
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1n || before.size > 1024n * 1024n) throw new Error();
    const handle = await open(configPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    let source: string;
    try {
      const opened = await handle.stat({ bigint: true });
      if (opened.ino !== before.ino || opened.size !== before.size || opened.mtimeNs !== before.mtimeNs) throw new Error();
      source = await handle.readFile('utf8');
      const after = await lstat(configPath, { bigint: true });
      if (!after.isFile() || after.nlink !== 1n || after.ino !== before.ino || after.size !== before.size || after.mtimeNs !== before.mtimeNs) throw new Error();
    } finally { await handle.close(); }
    const value: unknown = parseConfigText(source, configFormatForPath(configPath));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw error('REPAIR_CONFIG_UNREADABLE', 'The selected configuration could not be safely re-read. Check that it is a regular, readable JSON or TOML file, then run the check again.');
  }
}
function configuredPath(raw: unknown, key: string): string | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const value = (raw as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}
function addStatus(tools: ToolRepairEntry[], record: SetupToolRecord, status: ToolRepairStatus, message?: string): ToolRepairEntry {
  const entry: ToolRepairEntry = { tool: record.tool, status, path: record.executable, version: record.version, ...(message ? { message } : {}) };
  tools.push(entry);
  return entry;
}
function safeMessage(cause: unknown): string {
  if (cause instanceof AppError) return cause.message;
  return 'The tool check failed. Review local path permissions and try again.';
}

/** Check local tool health and, only with apply=true, restore missing installer-managed tools. */
export async function runToolRepair(
  configInput: AppConfig, options: ToolRepairOptions, deps: SetupToolsDependencies = {},
): Promise<ToolRepairResult> {
  let config = configInput;
  const tools: ToolRepairEntry[] = [];
  const result = (errorMessage?: string): ToolRepairResult => ({
    ok: !errorMessage && tools.every(tool => tool.status === 'available' || tool.status === 'custom' || tool.status === 'repaired'),
    apply: options.apply, tools, ...(errorMessage ? { error: errorMessage } : {}),
  });
  const progress = options.onProgress;
  const reportFailure = (tool: ManagedSetupTool, cause: unknown, blocked = false) => {
    tools.push({ tool, status: blocked ? 'blocked' : 'failed', message: safeMessage(cause), action: help });
  };
  try {
    const raw = await readOriginalConfig(config.configPath);
    // Validate the freshly read source without resolving `auto` through PATH: a
    // missing PATH tool is precisely one of the states the repair command must report.
    assertSafeConfigObject(raw);
    const parsed = configSchema.safeParse(raw);
    if (!parsed.success || raw.version !== config.version) throw error('REPAIR_CONFIG_UNREADABLE', 'The selected configuration is invalid or changed since it was loaded. Correct it, reload, and run the tool check again.');
    const context = { configDir: path.dirname(path.resolve(config.configPath)), userHome: homedir(), nodePath: process.execPath };
    if (parsed.data.version === 2) {
      const data = parsed.data;
      const nodePath = data.nodePath === 'auto' ? process.execPath : expandConfigPath(data.nodePath, context);
      context.nodePath = nodePath;
      config = { ...config, nodePath, toolsDir: expandConfigPath(data.toolsDir, context),
        gitPath: data.gitPath === 'auto' ? 'auto' : expandConfigPath(data.gitPath, context),
        rgPath: data.rgPath === 'auto' ? 'auto' : expandConfigPath(data.rgPath, context),
        tunnel: { ...data.tunnel, clientPath: data.tunnel.clientPath === 'auto' ? 'auto' : expandConfigPath(data.tunnel.clientPath, context) } };
    } else {
      const data = parsed.data;
      config = { ...config, rgPath: data.rgPath === 'rg' ? 'rg' : path.isAbsolute(data.rgPath) ? data.rgPath : 'invalid-relative-tool-path' };
    }
    const v2 = config.version === 2;
    const rawTunnel = raw.tunnel && typeof raw.tunnel === 'object' && !Array.isArray(raw.tunnel) ? raw.tunnel as Record<string, unknown> : {};
    const auto = (value: string | undefined, fallback: string) => value === undefined ? fallback : value;

    const nodePath = config.nodePath ?? process.execPath;
    const nodeVersion = await probeSetupExecutable(nodePath, deps);
    const nodeMatch = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(nodeVersion ?? '');
    const nodeOk = nodeMatch && (Number(nodeMatch[1]) > 22 || Number(nodeMatch[1]) === 22 && Number(nodeMatch[2]) >= 16);
    tools.push(nodeOk
      ? { tool: 'node', status: 'available', path: nodePath, version: nodeVersion, message: 'Using the selected Node.js runtime; it is not replaced by repair.' }
      : { tool: 'node', status: 'blocked', path: nodePath, version: nodeVersion, message: 'The selected Node.js runtime did not pass its version check.', action: 'Restore the configured Node.js path or install Node.js 22.16 or newer using your normal system method, then restart WebCodex.' });

    const toolsDir = config.toolsDir ?? path.join(path.dirname(config.configPath), 'tools');
    if (!path.isAbsolute(toolsDir)) throw error('REPAIR_TOOLS_PATH_INVALID', 'The configured tools directory is not absolute. Correct toolsDir in the configuration and retry.');
    const rawGit = v2 ? auto(configuredPath(raw, 'gitPath'), 'auto') : 'system';
    const rawRg = auto(configuredPath(raw, 'rgPath'), 'rg');
    const checkManaged = async (tool: ManagedSetupTool, selected?: string, version?: string) => {
      const state = await inspectManagedSetupToolState(toolsDir, tool, deps);
      if (state && (selected && path.resolve(state.record.executable) !== path.resolve(selected) || version && state.record.version !== version)) {
        throw error('SETUP_INSTALL_CONFLICT', 'The managed installation differs from the configured path or version. Review the selected path and restore its original installation.');
      }
      if (state && state.missingFiles.length === 0) { addStatus(tools, state.record, 'available'); return; }
      if (!options.apply) {
        tools.push({ tool, status: 'missing', ...(selected ? { path: selected } : {}), message: 'The installer-managed tool is missing.', action: 'Run the tool repair command with --apply to restore the verified managed tool.' });
        return;
      }
      progress?.(`${tool}: restoring the missing installer-managed tool.`);
      const restored = await installManagedSetupTool(tool, { toolsDir, proxyUrl: options.proxyUrl, onProgress: progress }, deps, version, selected);
      addStatus(tools, restored, 'repaired');
    };
    for (const tool of ['git', 'rg'] as const) {
      const selection = tool === 'git' ? rawGit : rawRg;
      const configPath = tool === 'git' ? config.gitPath : config.rgPath;
      const isAuto = selection === 'auto' || selection === tool || selection === 'system';
      const managedVersion = configPath ? managedSetupVersion(toolsDir, tool, configPath, deps) : undefined;
      if (managedVersion && !isAuto) {
        try { await checkManaged(tool, configPath, managedVersion); }
        catch (cause) { reportFailure(tool, cause, cause instanceof AppError && cause.code === 'SETUP_INSTALL_CONFLICT'); }
        continue;
      }
      if (!isAuto) {
        try {
          const version = await probeSetupExecutable(configPath, deps);
          if (!version || !(tool === 'git' ? /^git version / : /^ripgrep /).test(version)) throw error('REPAIR_CUSTOM_TOOL_MISSING', `The configured ${tool} path is unavailable. Repair will not replace a custom path.`);
          tools.push({ tool, status: 'custom', path: configPath, version, message: 'Using the configured tool path; repair will preserve it.' });
        } catch (cause) {
          tools.push({ tool, status: 'blocked', path: configPath, message: safeMessage(cause), action: `Correct ${tool} in the selected configuration or select auto before asking repair to manage it.` });
        }
        continue;
      }
      try {
        const system = await inspectSetupExecutable(tool, 'auto', deps);
        if (system) { addStatus(tools, system, 'available'); continue; }
        // auto Git/ripgrep resolve through PATH in the config loader. Installing
        // a portable copy cannot fix that selection without changing config.
        const managed = await inspectManagedSetupToolState(toolsDir, tool, deps);
        tools.push({ tool, status: 'missing', ...(managed ? { path: managed.record.executable } : {}),
          message: `The ${tool} auto selection is unavailable on PATH. Its configuration has been preserved.`,
          action: managed ? `Select the verified managed ${tool} path in the dashboard, then rerun repair if its files are missing.`
            : tool === 'git' && (deps.platform ?? process.platform) === 'darwin' ? 'Install Git with Homebrew (brew install git), then rerun the check.'
            : `Install ${tool} with your normal system package manager or choose an existing tool path in the dashboard, then rerun the check.` });
      } catch (cause) {
        reportFailure(tool, cause, cause instanceof AppError && cause.code === 'SETUP_INSTALL_CONFLICT');
      }
    }

    if (v2) {
      const selection = auto(configuredPath(rawTunnel, 'clientPath'), 'auto');
      const customPath = config.tunnel?.clientPath ?? selection;
      const managedVersion = selection !== 'auto' ? managedSetupVersion(toolsDir, 'tunnel', customPath, deps) : undefined;
      if (managedVersion) {
        try { await checkManaged('tunnel', customPath, config.tunnel?.clientVersion !== 'auto' ? config.tunnel?.clientVersion : managedVersion); }
        catch (cause) { reportFailure('tunnel', cause, cause instanceof AppError && cause.code === 'SETUP_INSTALL_CONFLICT'); }
      } else if (selection !== 'auto') {
        try {
          const expected = config.tunnel?.clientSha256;
          if (!expected || await inspectSetupExecutableSha256(customPath) !== expected.toLowerCase()) throw error('REPAIR_CUSTOM_TOOL_INVALID', 'The configured tunnel client checksum does not match. Restore the configured file; repair will not replace it.');
          const version = await probeSetupExecutable(customPath, deps);
          const pinned = config.tunnel?.clientVersion;
          const expectedVersion = pinned && pinned !== 'auto' ? new RegExp('^(?:tunnel-client\\s+(?:version\\s+)?)?v?' + pinned.replace(/^v/, '').replaceAll('.', '\\.') + '(?:[+\\s(]|$)', 'i') : /^(?:tunnel-client\s+(?:version\s+)?)?v?\d+\.\d+\.\d+(?:[+\s(]|$)/i;
          if (!version || !expectedVersion.test(version)) throw error('REPAIR_CUSTOM_TOOL_MISSING', 'The configured tunnel client path or version is unavailable. Repair will not replace a custom path.');
          tools.push({ tool: 'tunnel', status: 'custom', path: customPath, version, message: 'Using the configured tunnel client; repair will preserve its path and checksum.' });
        } catch (cause) {
          tools.push({ tool: 'tunnel', status: 'blocked', path: customPath, message: safeMessage(cause), action: 'Restore the configured tunnel client or select auto before asking repair to manage it.' });
        }
      } else {
        try {
          const state = await inspectManagedSetupToolState(toolsDir, 'tunnel', deps);
          if (!state) {
            tools.push({ tool: 'tunnel', status: 'missing', message: 'No previous installer-managed tunnel client was found, so repair will not install a new one.', action: 'Run the normal setup flow to install a tunnel client, or select an existing client path in the dashboard.' });
          } else await checkManaged('tunnel', state.record.executable, config.tunnel?.clientVersion !== 'auto' ? config.tunnel?.clientVersion : state.record.version);
        } catch (cause) { reportFailure('tunnel', cause, cause instanceof AppError && cause.code === 'SETUP_INSTALL_CONFLICT'); }
      }
    }
    return result();
  } catch (cause) {
    return result(safeMessage(cause));
  }
}
