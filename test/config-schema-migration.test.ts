import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { z as z3 } from 'zod/v3';
import { configSchema } from '../src/config.js';
import { parseConfigText, serializeConfig } from '../src/config-format.js';
import { panelSchemaIssues, PANEL_ISSUE_MESSAGES, safePanelDetails } from '../src/panel-validation.js';

const workspace = { id: 'default', name: 'Workspace', root: '/workspace' };
const device = { id: '99873336-c231-47d9-a079-2cebff23c2fa', name: 'Device' };
const v1 = () => ({ version: 1 as const, stateDir: '/state', workspaces: [workspace], execution: {} });
const v2 = () => ({ version: 2 as const, device, workspaces: [{ root: '/workspace' }], execution: {} });

test('legacy minimal configurations still expand nested defaults after schema migration', () => {
  assert.equal(configSchema.safeParse({}).success, false);
  for (const format of ['json', 'toml'] as const) {
    const result = configSchema.parse(parseConfigText(serializeConfig(v1(), format), format));
    assert.equal(result.version, 1);
    assert.equal(result.execution.mode, 'disabled');
    assert.equal(result.execution.commandPolicy, 'allowlist');
    assert.deepEqual(result.execution.allowedExecutables, {});
    assert.equal(result.execution.maxConcurrent, 2);
    assert.deepEqual(result.fileWidget, { mode: 'automatic', compact: true, closeAfterSend: true });
    assert.equal(result.sessions.maxBytes, 33554432);
    assert.equal(result.sessions.retentionDays, 90);
    assert.deepEqual(result.diagnostics, { enabled: true, maxEvents: 1000 });
    assert.equal(result.limits.fileReadMaxBytes, 16777216);
    assert.deepEqual(result.http, { port: 8765 });
    assert.deepEqual(result.codexSessions, { enabled: false, home: null });
  }
});

test('portable configurations fill omitted and explicitly empty sections without enabling services', () => {
  const omitted = configSchema.parse(v2());
  const empty = configSchema.parse({ ...v2(), tunnel: {}, server: {}, http: {}, localPanel: {}, fileWidget: {}, sessions: {}, diagnostics: {}, limits: {}, tasks: {}, projectContext: {}, codexSessions: {}, fileBatches: {} });
  assert.deepEqual(empty, omitted);
  assert.equal(omitted.version, 2);
  if (omitted.version !== 2) throw new Error('Expected portable configuration');
  assert.equal(omitted.execution.mode, 'disabled');
  assert.equal(omitted.execution.stdinWriteTimeoutMs, 5000);
  assert.equal(omitted.execution.defaultWaitMs, 1000);
  assert.equal(omitted.tunnel.enabled, false);
  assert.equal(omitted.server.transport, 'stdio');
  assert.equal(omitted.http.bearerToken, '');
  assert.equal(omitted.localPanel.port, 8767);
  assert.equal(omitted.tasks.maxTrackedFiles, 20);
  assert.equal(omitted.projectContext.maxTotalBytes, 262144);
  assert.equal(omitted.codexSessions.maxWindowsPerRequest, 4);
  assert.equal(omitted.actionsProbe, undefined);
  assert.equal(omitted.nativeAttachment, undefined);
  const optional = configSchema.parse({ ...v2(), nativeAttachment: { browser: {} }, actionsProbe: {} });
  if (optional.version !== 2) throw new Error('Expected portable configuration');
  assert.equal(optional.nativeAttachment?.enabled, false);
  assert.equal(optional.nativeAttachment?.browser.engine, 'chromium');
  assert.equal(optional.nativeAttachment?.browser.channel, process.platform === 'win32' ? 'msedge' : 'chromium');
  assert.equal(optional.nativeAttachment?.maxFileBytes, 67108864);
  assert.equal(optional.actionsProbe?.enabled, false);
  assert.equal(optional.actionsProbe?.quickTunnel.startupTimeoutMs, 60000);
});

test('record schemas retain command definitions profiles environment and remote defaults', () => {
  const execution = { allowedExecutables: { simple: 'node', prefixed: { command: 'node', args: ['--version'] } }, env: { LANG: 'C' }, profiles: { test: { allowedExecutables: { node: 'node' }, env: { LANG: 'C' } } } };
  const remote = { host: 'example.test', user: 'user', identityFile: '/identity' };
  const parsed = configSchema.parse({ ...v2(), execution, remotes: { test: remote } });
  if (parsed.version !== 2) throw new Error('Expected portable configuration');
  assert.deepEqual(parsed.execution.allowedExecutables, execution.allowedExecutables);
  assert.deepEqual(parsed.execution.env, execution.env);
  assert.deepEqual(parsed.execution.profiles, execution.profiles);
  assert.deepEqual(parsed.remotes.test, { ...remote, port: 22, strictHostKeyChecking: true });
  assert.equal(configSchema.safeParse({ ...v2(), execution: { allowedExecutables: { broken: { command: 'node', args: [42] } } } }).success, false);
  assert.equal(configSchema.safeParse({ ...v2(), execution: { env: { LANG: 42 } } }).success, false);
});

test('device and workspace identities preserve the exact GUID format accepted by Zod 3', () => {
  const previous = z3.string().uuid();
  for (const id of ['11111111-1111-1111-1111-111111111111', 'ABCDEF00-ABC1-FED2-1234-ABCDEF012345', device.id,
    '00000000-0000-0000-0000-000000000000', '11111111222243338444555555555555', 'ABCDEF00-ABC1-FED2-1234-ABCDEF01234Z', '', 0]) {
    const accepted = previous.safeParse(id).success;
    const withDevice = configSchema.safeParse({ ...v2(), device: { ...device, id } });
    const withWorkspace = configSchema.safeParse({ ...v2(), workspaces: [{ ...workspace, uid: id }] });
    assert.equal(withDevice.success, accepted, 'device.id ' + id);
    assert.equal(withWorkspace.success, accepted, 'workspace.uid ' + id);
    if (withDevice.success && withDevice.data.version === 2) assert.equal(withDevice.data.device.id, id);
    if (withWorkspace.success && withWorkspace.data.version === 2) assert.deepEqual(withWorkspace.data.workspaces[0], { ...workspace, readOnly: false, uid: id });
  }
});

test('unknown configuration versions retain a safe issue even without union branch errors', () => {
  for (const version of [0, 'private-sentinel', undefined]) {
    const parsed = configSchema.safeParse({ ...v2(), version });
    if (parsed.success) throw new Error('Expected an unsupported configuration version');
    const issues = panelSchemaIssues(parsed.error.issues);
    assert.deepEqual(safePanelDetails({ issues }), { issues: [{ field: 'patch', message: PANEL_ISSUE_MESSAGES.invalid }], fields: ['patch'] });
  }
});

test('union diagnostics retain workspace parent paths without exposing parser text or submitted values', () => {
  const result = configSchema.safeParse({ ...v2(), workspaces: [{ id: 'default', root: { 'private-sentinel': 'submitted-secret' } }] });
  assert.equal(result.success, false);
  if (result.success) throw new Error('Expected invalid workspace');
  const issues = panelSchemaIssues(result.error.issues);
  assert.ok(issues.some(issue => issue.field === 'workspaces.0.root' && issue.message === PANEL_ISSUE_MESSAGES.path));
  assert.ok(issues.every(issue => issue.field.startsWith('workspaces.0')));
  assert.doesNotMatch(JSON.stringify(safePanelDetails({ issues })), /private-sentinel|submitted-secret|Invalid input/);
});

test('nested union diagnostics compose each relative path and reject symbol paths safely', () => {
  const schema = z.object({ patch: z.object({ workspaces: z.array(z.union([z.string(), z.object({ root: z.union([z.string(), z.boolean()]) })])) }) });
  const result = schema.safeParse({ patch: { workspaces: [{ root: 42 }] } });
  if (result.success) throw new Error('Expected invalid nested union');
  const issues = panelSchemaIssues(result.error.issues);
  assert.ok(issues.some(issue => issue.field === 'workspaces.0.root'));
  assert.ok(issues.every(issue => issue.field.startsWith('workspaces.0')));
  assert.deepEqual(panelSchemaIssues([{ code: 'custom', path: [Symbol('private-sentinel')], message: 'submitted-secret' }]), [{ field: 'patch', message: PANEL_ISSUE_MESSAGES.invalid }]);
});
