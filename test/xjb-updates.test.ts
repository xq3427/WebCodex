import assert from 'node:assert/strict';
import test from 'node:test';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { compareReleaseVersions, verifyXjbPreviewEnvelope, readWindowsUpdateArchive, fetchXjbBytes } from '../src/xjb-updates.js';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
const wire = Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'), raw]);
const key = 'ssh-ed25519 '+wire.toString('base64');
const version = '0.16.0-preview.21';
const release = { schema_version: 1, product: 'webcodex', channel: 'preview', publisher: 'WebCodex', version,
  sequence: 21, published_at: '2026-12-15T00:00:00.000Z', assets: [
    ['installer_zip','setup.zip'], ['installer_exe','setup.exe'], ['tray_exe','tray.exe'],
  ].map(([role,suffix]) => ({ role, name: 'WebCodex-'+version+'-'+suffix, path: 'releases/'+version+'/WebCodex-'+version+'-'+suffix, size_bytes: 12345, sha256: 'a'.repeat(64) })) };
function envelope(value: unknown) { const payload=Buffer.from(JSON.stringify(value));return Buffer.from(JSON.stringify({payload:payload.toString('base64'),signature:sign(null,payload,privateKey).toString('base64')})); }
test('signed XJB manifests verify full-sized payloads and reject tampering and foreign asset paths', () => {
  const bytes=envelope(release);assert.deepEqual(verifyXjbPreviewEnvelope(bytes,key),release);
  assert.throws(()=>verifyXjbPreviewEnvelope(bytes),{code:'UPDATE_SIGNATURE_INVALID'});
  const tampered=JSON.parse(bytes.toString());tampered.payload=Buffer.from(JSON.stringify({...release,sequence:22})).toString('base64');
  assert.throws(()=>verifyXjbPreviewEnvelope(Buffer.from(JSON.stringify(tampered)),key),{code:'UPDATE_SIGNATURE_INVALID'});
  assert.throws(()=>verifyXjbPreviewEnvelope(envelope({...release,assets:release.assets.map(a=>({...a,path:'../'+a.name}))}),key),{code:'UPDATE_FEED_INVALID'});
  assert.throws(()=>verifyXjbPreviewEnvelope(envelope({...release,product:'zhichi'}),key),{code:'UPDATE_FEED_INVALID'});
  assert.throws(()=>verifyXjbPreviewEnvelope(envelope({...release,assets:[release.assets[0],release.assets[0],release.assets[2]]}),key),{code:'UPDATE_FEED_INVALID'});
});
test('update versions compare numerical preview identifiers and final releases', () => {
  for(const [older,newer] of [['0.16.0-preview.9','0.16.0-preview.20'],['0.16.0-preview.21','0.16.0'],['0.16.0','0.17.0'],['0.16.0-a','0.16.0-b']]){
    assert.equal(compareReleaseVersions(older!,newer!),-1);assert.equal(compareReleaseVersions(newer!,older!),1);
  }
  assert.equal(compareReleaseVersions(version,version),0);
});
test('downloader rejects unrelated and insecure URLs before making requests',async()=>{
  for(const url of ['http://xjb.202381.xyz/zhichi-updates/webcodex/preview.json','https://example.com/zhichi-updates/webcodex/preview.json','https://xjb.202381.xyz/zhichi-updates/stable.json','https://xjb.202381.xyz/zhichi-updates/webcodex/preview.json?other=1'])await assert.rejects(fetchXjbBytes(new URL(url),16384),{code:'UPDATE_URL_INVALID'});
});
test('archive parser rejects invalid hashes and malformed headers',()=>{
  const zip=Buffer.alloc(30),hash=createHash('sha256').update(zip).digest('hex');
  assert.throws(()=>readWindowsUpdateArchive(zip,version,hash),{code:'UPDATE_ARCHIVE_INVALID'});
  assert.throws(()=>readWindowsUpdateArchive(zip,version,'0'.repeat(64)),{code:'UPDATE_ARCHIVE_INVALID'});
});

test('update downloads use CONNECT with certificate verification and bounded responses', async t => {
  const events: string[] = [];
  const raw = new PassThrough(), secure = Object.assign(new PassThrough(), { authorized: true });
  t.mock.method(http, 'request', (proxy: URL, options: http.RequestOptions) => {
    assert.equal(proxy.href, 'http://127.0.0.1:7890/');
    assert.equal(options.method, 'CONNECT'); assert.equal(options.path, 'xjb.202381.xyz:443');
    const request = Object.assign(new EventEmitter(), { end() { queueMicrotask(() => request.emit('connect', { statusCode: 200 }, raw, Buffer.alloc(0))); } });
    return request;
  });
  t.mock.method(tls, 'connect', (options: tls.ConnectionOptions) => {
    events.push('TLS'); assert.equal(options.socket, raw); assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.servername, 'xjb.202381.xyz');
    queueMicrotask(() => secure.emit('secureConnect')); return secure;
  });
  t.mock.method(https, 'get', (url: URL, options: https.RequestOptions, callback: (response: unknown) => void) => {
    events.push('GET'); assert.equal(url.hostname, 'xjb.202381.xyz'); assert.equal(options.rejectUnauthorized, true);
    assert.equal((options.agent as https.Agent).createConnection({}), secure);
    const response = Object.assign(new PassThrough(), { statusCode: 200, headers: { 'content-length': '4' }, complete: true });
    queueMicrotask(() => { callback(response); response.end('test'); });
    return new EventEmitter();
  });
  const url = new URL('https://xjb.202381.xyz/zhichi-updates/webcodex/preview.json');
  assert.equal((await fetchXjbBytes(url, 4, 'http://127.0.0.1:7890')).toString(), 'test');
  assert.deepEqual(events, ['TLS', 'GET']);
  await assert.rejects(fetchXjbBytes(url, 3, 'http://127.0.0.1:7890'), { code: 'UPDATE_SIZE_INVALID' });
});

test('update proxy errors stay private and redirects are not followed', async t => {
  const url = new URL('https://xjb.202381.xyz/zhichi-updates/webcodex/preview.json');
  for (const proxy of ['socks5://localhost:7890', 'http://user:private@localhost:7890', 'http://localhost:7890/path']) {
    await assert.rejects(fetchXjbBytes(url, 20, proxy), { code: 'UPDATE_PROXY_INVALID' });
  }
  let calls = 0;
  t.mock.method(https, 'get', (_url: URL, options: https.RequestOptions, callback: (response: unknown) => void) => {
    assert.equal(options.agent, false); calls++;
    const response = Object.assign(new PassThrough(), { statusCode: 302, headers: { location: 'https://example.com' } });
    queueMicrotask(() => callback(response)); return new EventEmitter();
  });
  await assert.rejects(fetchXjbBytes(url, 20, ''), { code: 'UPDATE_DOWNLOAD_FAILED' });
  assert.equal(calls, 1);
});
