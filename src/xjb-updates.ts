import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto';
import https from 'node:https';
import http from 'node:http';
import tls from 'node:tls';
import { AppError } from './errors.js';

export const XJB_PREVIEW_FEED_URL='https://xjb.202381.xyz/zhichi-updates/webcodex/preview.json';
export const XJB_PREVIEW_PUBLIC_KEY='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJJKYBThDQFl4tzecE1mrQPk6IzOzkANOF9PAoyq7Qfy webcodex-xjb-webcodex-release-signing';
const ORIGIN='https://xjb.202381.xyz/zhichi-updates/webcodex/';
const FEED_LIMIT=16384,ASSET_LIMIT=268435456;
const VERSION_RE=/^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)?$/;
const ED25519_PREFIX=Buffer.from('302a300506032b6570032100','hex');
export interface XjbAsset{role:'installer_zip'|'installer_exe'|'tray_exe';name:string;path:string;size_bytes:number;sha256:string}
export interface XjbPreviewRelease{schema_version:1;product:'webcodex';channel:'preview';publisher:'WebCodex';version:string;sequence:number;published_at:string;assets:XjbAsset[]}
export interface XjbUpdateCheck{ok:true;supported:boolean;channel:'preview';current_version:string;available:boolean;latest_version?:string;sequence?:number;download_bytes?:number}
function record(value:unknown):value is Record<string,unknown>{return value!==null&&typeof value==='object'&&!Array.isArray(value)}
function exact(value:Record<string,unknown>,keys:string[]){return Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key))}
function sha(bytes:Buffer){return createHash('sha256').update(bytes).digest('hex')}
function error(code:string,message:string){return new AppError(code,message)}
function publicKey(value:string){const parts=value.trim().split(/\s+/),raw=Buffer.from(parts[1]??'','base64');if(parts[0]!=='ssh-ed25519'||raw.length!==51||raw.readUInt32BE(0)!==11||raw.toString('ascii',4,15)!=='ssh-ed25519'||raw.readUInt32BE(15)!==32)throw error('UPDATE_SIGNATURE_INVALID','XJB 更新公钥无效。');return createPublicKey({key:Buffer.concat([ED25519_PREFIX,raw.subarray(19)]),format:'der',type:'spki'})}
export function compareReleaseVersions(left:string,right:string):number{
  if(!VERSION_RE.test(left)||!VERSION_RE.test(right))throw error('UPDATE_FEED_INVALID','更新版本号无效。');
  const parse=(value:string)=>{const[base,label]=value.split('-',2);return{base:base.split('.').map(Number),label:label?.split('.')};},a=parse(left),b=parse(right);
  for(let i=0;i<3;i++)if(a.base[i]!==b.base[i])return a.base[i]!<b.base[i]!?-1:1;
  if(!a.label&&!b.label)return 0;if(!a.label)return 1;if(!b.label)return -1;
  for(let i=0;i<Math.min(a.label.length,b.label.length);i++){const x=a.label[i]!,y=b.label[i]!,xn=/^(?:0|[1-9][0-9]*)$/.test(x),yn=/^(?:0|[1-9][0-9]*)$/.test(y);if(xn&&yn&&Number(x)!==Number(y))return Number(x)<Number(y)?-1:1;if(xn!==yn)return xn?-1:1;if(x!==y)return x<y?-1:1;}
  return a.label.length===b.label.length?0:a.label.length<b.label.length?-1:1;
}
function validate(value:unknown):XjbPreviewRelease{
  if(!record(value)||!exact(value,['schema_version','product','channel','publisher','version','sequence','published_at','assets'])||value.schema_version!==1||value.product!=='webcodex'||value.channel!=='preview'||value.publisher!=='WebCodex'||typeof value.version!=='string'||!VERSION_RE.test(value.version)||!Number.isSafeInteger(value.sequence)||(value.sequence as number)<1||typeof value.published_at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.published_at)||!Array.isArray(value.assets)||value.assets.length!==3)throw error('UPDATE_FEED_INVALID','XJB 更新清单无效。');
  const names=new Map([['installer_zip','WebCodex-'+value.version+'-setup.zip'],['installer_exe','WebCodex-'+value.version+'-setup.exe'],['tray_exe','WebCodex-'+value.version+'-tray.exe']]),roles=new Set<string>();
  for(const asset of value.assets){if(!record(asset)||!exact(asset,['role','name','path','size_bytes','sha256'])||typeof asset.role!=='string'||!names.has(asset.role)||asset.name!==names.get(asset.role)||asset.path!=='releases/'+value.version+'/'+asset.name||typeof asset.size_bytes!=='number'||!Number.isSafeInteger(asset.size_bytes)||asset.size_bytes<1||asset.size_bytes>ASSET_LIMIT||typeof asset.sha256!=='string'||!/^[a-f0-9]{64}$/.test(asset.sha256)||roles.has(asset.role))throw error('UPDATE_FEED_INVALID','XJB 更新文件清单无效。');roles.add(asset.role);}
  if(roles.size!==3||!roles.has('installer_zip')||!roles.has('installer_exe')||!roles.has('tray_exe'))throw error('UPDATE_FEED_INVALID','XJB 更新清单缺少 Windows 安装文件。');return value as unknown as XjbPreviewRelease;
}
export function verifyXjbPreviewEnvelope(bytes:Buffer,key=XJB_PREVIEW_PUBLIC_KEY):XjbPreviewRelease{
  if(bytes.length<4||bytes.length>FEED_LIMIT)throw error('UPDATE_FEED_INVALID','XJB 更新清单大小无效。');let envelope:unknown;try{envelope=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw error('UPDATE_FEED_INVALID','XJB 更新清单无法解析。');}
  if(!record(envelope)||!exact(envelope,['payload','signature'])||typeof envelope.payload!=='string'||typeof envelope.signature!=='string'||!/^(?:[A-Za-z0-9+/]{4})+(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(envelope.payload)||!/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))throw error('UPDATE_SIGNATURE_INVALID','XJB 更新签名缺失或格式无效。');
  let payload:Buffer;try{payload=Buffer.from(envelope.payload,'base64');const signature=Buffer.from(envelope.signature,'base64');if(payload.length>12*1024||signature.length!==64||!verifySignature(null,payload,publicKey(key),signature))throw new Error();}catch{throw error('UPDATE_SIGNATURE_INVALID','XJB 更新签名验证失败。');}
  let decoded:unknown;try{decoded=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload));}catch{throw error('UPDATE_FEED_INVALID','XJB 更新清单内容无效。');}return validate(decoded);
}
function updateProxy(input: string | undefined): URL | undefined {
  if (!input) return;
  try {
    const proxy = new URL(input);
    if (!['http:', 'https:'].includes(proxy.protocol) || !proxy.hostname || proxy.username || proxy.password || proxy.pathname !== '/' || proxy.search || proxy.hash || /[\x00-\x20\x7f]/.test(input)) throw Error();
    return proxy;
  } catch { throw error('UPDATE_PROXY_INVALID', '更新代理地址无效。'); }
}
function connectUpdateProxy(proxy: URL, hostname: string, signal: AbortSignal): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const request = (proxy.protocol === 'https:' ? https : http).request(proxy, {
      method: 'CONNECT', path: hostname + ':443', headers: { Host: hostname + ':443' }, signal, agent: false,
    });
    request.once('error', reject);
    request.once('response', response => { response.destroy(); reject(error('UPDATE_DOWNLOAD_FAILED', '更新代理连接失败。')); });
    request.once('connect', (response, socket, head) => {
      if (response.statusCode !== 200 || head.length) { socket.destroy(); reject(error('UPDATE_DOWNLOAD_FAILED', '更新代理连接失败。')); return; }
      const secure = tls.connect({ socket, servername: hostname, rejectUnauthorized: true, ALPNProtocols: ['http/1.1'] });
      const abort = () => secure.destroy(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      secure.once('close', () => signal.removeEventListener('abort', abort));
      secure.once('error', reject);
      secure.once('secureConnect', () => {
        if (signal.aborted) abort();
        else if (!secure.authorized) { secure.destroy(); reject(error('UPDATE_DOWNLOAD_FAILED', '更新源证书校验失败。')); }
        else resolve(secure);
      });
      if (signal.aborted) abort();
    });
    request.end();
  });
}
export async function fetchXjbBytes(url: URL, max: number, proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy): Promise<Buffer> {
  const allowed = new URL(ORIGIN);
  if (url.protocol !== 'https:' || url.origin !== allowed.origin || !url.pathname.startsWith(allowed.pathname) || url.username || url.password || url.search || url.hash) throw error('UPDATE_URL_INVALID', 'XJB 更新地址无效。');
  if (!Number.isSafeInteger(max) || max < 1 || max > ASSET_LIMIT) throw error('UPDATE_SIZE_INVALID', '更新下载大小无效。');
  const proxy = updateProxy(proxyUrl), controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(error('UPDATE_DOWNLOAD_TIMEOUT', 'XJB 更新下载超时。')), 90000);
  let agent: https.Agent | undefined;
  try {
    if (proxy) {
      const secure = await connectUpdateProxy(proxy, url.hostname, controller.signal);
      agent = new https.Agent({ keepAlive: false, maxSockets: 1 });
      agent.createConnection = () => secure;
    }
    return await new Promise<Buffer>((resolve, reject) => {
      const request = https.get(url, { signal: controller.signal, agent: agent ?? false, rejectUnauthorized: true,
        headers: { Accept: 'application/octet-stream', 'Accept-Encoding': 'identity', 'User-Agent': 'WebCodex-Updater' } }, response => {
        response.once('error', reject);
        response.once('aborted', () => reject(error('UPDATE_DOWNLOAD_FAILED', 'XJB 更新下载中断。')));
        if (response.statusCode !== 200) { response.destroy(); reject(error('UPDATE_DOWNLOAD_FAILED', '无法从 XJB 下载更新。')); return; }
        const length = response.headers['content-length'];
        if (length !== undefined && (!/^(?:0|[1-9][0-9]*)$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) > max)) {
          reject(error('UPDATE_SIZE_INVALID', 'XJB 更新文件超过大小限制。')); response.destroy(); return;
        }
        let size = 0;
        const parts: Buffer[] = [];
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > max) { reject(error('UPDATE_SIZE_INVALID', 'XJB 更新文件超过大小限制。')); response.destroy(); }
          else parts.push(chunk);
        });
        response.once('end', () => {
          if (!response.complete || length !== undefined && Number(length) !== size) reject(error('UPDATE_DOWNLOAD_FAILED', 'XJB 更新文件未完整下载。'));
          else resolve(Buffer.concat(parts, size));
        });
      });
      request.once('error', reject);
    });
  } catch (cause) {
    if (controller.signal.aborted) throw controller.signal.reason;
    if (cause instanceof AppError) throw cause;
    throw error('UPDATE_DOWNLOAD_FAILED', '无法连接 XJB 更新源。');
  } finally { clearTimeout(timeout); agent?.destroy(); }
}
function crc32(bytes:Buffer){let value=0xffffffff;for(const byte of bytes){value^=byte;for(let bit=0;bit<8;bit++)value=value&1?0xedb88320^(value>>>1):value>>>1;}return(value^0xffffffff)>>>0;}
export function readWindowsUpdateArchive(bytes:Buffer,version:string,expected:string):Map<string,Buffer>{
  const invalid=()=>error('UPDATE_ARCHIVE_INVALID','Windows 更新 ZIP 结构或校验值无效。');if(!VERSION_RE.test(version)||bytes.length<22||bytes.length>ASSET_LIMIT||sha(bytes)!==expected)throw invalid();
  let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50&&i+22+bytes.readUInt16LE(i+20)===bytes.length){end=i;break;}
  if(end<0||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6)||bytes.readUInt16LE(end+20))throw invalid();const count=bytes.readUInt16LE(end+10),dirSize=bytes.readUInt32LE(end+12),dirStart=bytes.readUInt32LE(end+16);if(!count||count>12||bytes.readUInt16LE(end+8)!==count||dirStart+dirSize!==end)throw invalid();
  const files=new Map<string,Buffer>(),ranges:[number,number][]=[];let pos=dirStart,total=0;
  for(let i=0;i<count;i++){if(pos+46>end||bytes.readUInt32LE(pos)!==0x02014b50)throw invalid();const flags=bytes.readUInt16LE(pos+8),method=bytes.readUInt16LE(pos+10),crc=bytes.readUInt32LE(pos+16),compressed=bytes.readUInt32LE(pos+20),size=bytes.readUInt32LE(pos+24),nameSize=bytes.readUInt16LE(pos+28),extra=bytes.readUInt16LE(pos+30),comment=bytes.readUInt16LE(pos+32),attrs=bytes.readUInt32LE(pos+38),local=bytes.readUInt32LE(pos+42);if(flags!==0x800||method!==0||compressed!==size||extra||comment||attrs&0x400||((attrs>>>16)&0xf000)!==0x8000||pos+46+nameSize>end||local+30>dirStart)throw invalid();const raw=bytes.subarray(pos+46,pos+46+nameSize),name=new TextDecoder('utf-8',{fatal:true}).decode(raw),fold=name.toLowerCase();if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,180}$/.test(name)||name.endsWith('.')||name.endsWith(' ')||files.has(fold)||bytes.readUInt32LE(local)!==0x04034b50)throw invalid();const lf=bytes.readUInt16LE(local+6),lm=bytes.readUInt16LE(local+8),lc=bytes.readUInt32LE(local+14),ls=bytes.readUInt32LE(local+18),ln=bytes.readUInt16LE(local+26),le=bytes.readUInt16LE(local+28),dataStart=local+30+ln+le;if(lf!==flags||lm!==method||lc!==crc||ls!==size||bytes.readUInt32LE(local+22)!==size||ln!==nameSize||le!==0||!raw.equals(bytes.subarray(local+30,dataStart))||dataStart+size>dirStart)throw invalid();const data=bytes.subarray(dataStart,dataStart+size);if(crc32(data)!==crc)throw invalid();total+=size;if(total>1024*1024*1024)throw invalid();files.set(fold,Buffer.from(data));ranges.push([local,dataStart+size]);pos+=46+nameSize;}
  if(pos!==end)throw invalid();ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i]![0]<ranges[i-1]![1])throw invalid();const packageName='webcodex-mcp-'+version+'.tgz'.toLowerCase(),expectedNames=['readme-install.txt','sha256sums','install.cmd','install.ps1','install.sh',packageName].sort();if(JSON.stringify([...files.keys()].sort())!==JSON.stringify(expectedNames))throw invalid();
  const sums=files.get('sha256sums')!.toString('utf8').split(/\r?\n/).filter(Boolean);if(sums.length!==expectedNames.length-1)throw invalid();const verified=new Set<string>();for(const row of sums){const match=/^([a-f0-9]{64})  ([A-Za-z0-9][A-Za-z0-9_.-]{0,180})$/.exec(row);if(!match||match[2]==='SHA256SUMS'||verified.has(match[2]!.toLowerCase()))throw invalid();const bytes=files.get(match[2]!.toLowerCase());if(!bytes||sha(bytes)!==match[1])throw invalid();verified.add(match[2]!.toLowerCase());}if(verified.size!==expectedNames.length-1)throw invalid();return files;
}
