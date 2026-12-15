import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { copyFile, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { defaultUnifiedConfig } from '../dist/src/config.js';
import { VERSION } from '../dist/src/version.js';
import { runXjbUpdateRunner } from '../dist/src/xjb-updater-runtime.js';
import { readWindowsUpdateArchive } from '../dist/src/xjb-updates.js';
import { installerZip } from './package-release.mjs';

const exec=promisify(execFile),project=fileURLToPath(new URL('../',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const compiler=path.join(process.env.SystemRoot??'C:/Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const pair=generateKeyPairSync('ed25519'),wire=Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020','hex'),pair.publicKey.export({type:'spki',format:'der'}).subarray(-32)]);
const publicKey='ssh-ed25519 '+wire.toString('base64');
function signed(value){const payload=Buffer.from(JSON.stringify(value));return Buffer.from(JSON.stringify({payload:payload.toString('base64'),signature:sign(null,payload,pair.privateKey).toString('base64')}));}
async function fixture(t){
  const temp=await realpath(os.tmpdir()),scratch=await mkdtemp(path.join(temp,'webcodex-online-test-'));
  t.after(async()=>{assert.equal(path.dirname(scratch),temp);assert.match(path.basename(scratch),/^webcodex-online-test-/);await rm(scratch,{recursive:true,force:true,maxRetries:4});});
  const root=path.join(scratch,'中文 用户 安装'),stage=path.join(root,'.webcodex-update-12345678-1234-4123-8123-123456789abc');
  await mkdir(stage,{recursive:true});
  const old='0.16.0-preview.0',version=VERSION;
  const app=path.join(root,'app',version),pkg=path.join(app,'node_modules/webcodex-mcp');
  await mkdir(pkg,{recursive:true});await cp(path.join(project,'dist'),path.join(pkg,'dist'),{recursive:true});
  await copyFile(path.join(project,'package.json'),path.join(pkg,'package.json'));
  await cp(path.join(project,'node_modules'),path.join(app,'node_modules'),{recursive:true,force:true});
  const oldCli=path.join(root,'app',old,'node_modules/webcodex-mcp/dist/src/cli.js');await mkdir(path.dirname(oldCli),{recursive:true});await writeFile(oldCli,'// Previous isolated installation\n');
  const runtime=process.execPath+'\n'+oldCli+'\n';await writeFile(path.join(root,'.webcodex-runtime'),runtime);
  await writeFile(path.join(root,'webcodex.ps1'),'previous-launcher\n');
  const workspace=path.join(scratch,'保留 工作区'),config=path.join(scratch,'外置 config.json');await mkdir(workspace);
  const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  const port=server.address().port;await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  const raw=defaultUnifiedConfig(workspace,config);raw.http.bearerToken='synthetic-online-upgrade-secret-only';raw.server.transport='http';raw.http.port=port;
  const configBytes=JSON.stringify(raw);await writeFile(config,configBytes);
  await writeFile(path.join(root,'.webcodex-config-path'),'webcodex-config-path-v1\n'+config+'\n');
  const source=path.join(scratch,'Headless.cs'),headless=path.join(scratch,'Headless.exe');
  // The test tray validates the real new CLI, then writes the same receipt as
  // the product tray without opening a browser or interacting with the desktop.
  await writeFile(source,String.raw`using System; using System.IO; using System.Diagnostics;
class Headless { static int Main(string[] args) {
  var rows=File.ReadAllLines(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".webcodex-runtime"));
  var config=File.ReadAllLines(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".webcodex-config-path"))[1];
  var info=new ProcessStartInfo(rows[0],"\""+rows[1]+"\" desktop --config \""+config+"\"") { UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true };
  bool resume=args.Length==1&&args[0]=="--resume-service";
  info.EnvironmentVariables["WEBCODEX_RESUME_SERVICE"]=resume?"1":"0";info.EnvironmentVariables.Remove("WEBCODEX_DESKTOP_ROOT");
  using(var child=Process.Start(info)) {
    child.BeginErrorReadLine();var line=child.StandardOutput.ReadLine();if(line==null||!line.StartsWith("ready http://127.0.0.1:"))return 2;
    if(resume){child.StandardInput.WriteLine("status");if(child.StandardOutput.ReadLine()!="status local managed")return 4;File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"resume-observed"),"running\n");}
    var receipt=Environment.GetEnvironmentVariable("WEBCODEX_UPDATE_RECEIPT");if(!String.IsNullOrEmpty(receipt))File.WriteAllText(receipt,"ready\n");
    child.StandardInput.WriteLine("quit");child.StandardInput.Close();if(!child.WaitForExit(10000)){child.Kill();return 3;}return child.ExitCode;
  }
} }`);
  await exec(compiler,['/nologo','/target:exe','/out:'+headless,source],{windowsHide:true});
  await copyFile(headless,path.join(root,'WebCodex.exe'));
  const archiveFiles=new Map([['install.cmd',Buffer.from('unused')],['install.ps1',Buffer.from('unused')],['install.sh',Buffer.from('unused')],['webcodex-mcp-'+version+'.tgz',Buffer.from('synthetic-package-verified-by-marker')],['README-INSTALL.txt',Buffer.from('test')]]);
  archiveFiles.set('SHA256SUMS',Buffer.from([...archiveFiles].map(([name,bytes])=>hash(bytes)+'  '+name+'\n').join('')));
  const archive=installerZip(archiveFiles);readWindowsUpdateArchive(archive,version,hash(archive));
  await writeFile(path.join(app,'.webcodex-package.sha256'),hash(archiveFiles.get('webcodex-mcp-'+version+'.tgz'))+'\n');
  const trayBytes=await readFile(headless),setup=Buffer.from('synthetic-setup-not-executed');
  const inputs=[['installer_zip','setup.zip',archive],['installer_exe','setup.exe',setup],['tray_exe','tray.exe',trayBytes]];
  const release={schema_version:1,product:'webcodex',channel:'preview',publisher:'WebCodex',version,sequence:22,published_at:'2026-12-15T00:00:00.000Z',assets:inputs.map(([role,suffix,bytes])=>({role,name:'WebCodex-'+version+'-'+suffix,path:'releases/'+version+'/WebCodex-'+version+'-'+suffix,size_bytes:bytes.length,sha256:hash(bytes)}))};
  for(let i=0;i<inputs.length;i++)await writeFile(path.join(stage,release.assets[i].name),inputs[i][2]);
  const feed=signed(release),context=path.join(stage,'context.json');
  // The old tray has exited before the runner receives this captured context.
  const dead=spawn(process.execPath,['-e','process.exit(0)'],{windowsHide:true});await once(dead,'close');
  const c={schema:1,installRoot:root,stage,version,trayPid:dead.pid,wasRunning:false,feed:feed.toString('base64')};await writeFile(context,JSON.stringify(c));
  return{scratch,root,stage,app,config,configBytes,runtime,release,inputs,feed,context,c,headless};
}

test('signed runner switches a Unicode installation and starts the new real desktop CLI',{skip:process.platform!=='win32',timeout:90000},async t=>{
  const f=await fixture(t);await runXjbUpdateRunner(f.context,{publicKey});
  const result=JSON.parse(await readFile(path.join(f.root,'.webcodex-update-result.json'),'utf8'));assert.equal(result.ok,true);
  assert.match(await readFile(path.join(f.root,'.webcodex-runtime'),'utf8'),new RegExp(VERSION.replaceAll('.','\\.')));
  assert.equal(await readFile(f.config,'utf8'),f.configBytes);
  assert.equal(JSON.parse(await readFile(path.join(f.root,'.webcodex-update-state.json'),'utf8')).sequence,22);
});

test('runner resumes a previously running service before accepting the new desktop readiness',{skip:process.platform!=='win32',timeout:90000},async t=>{
  const f=await fixture(t);
  await writeFile(f.context,JSON.stringify({...f.c,wasRunning:true}));
  await runXjbUpdateRunner(f.context,{publicKey});
  assert.equal(await readFile(path.join(f.root,'resume-observed'),'utf8'),'running\n');
  assert.equal(JSON.parse(await readFile(path.join(f.root,'.webcodex-update-result.json'),'utf8')).ok,true);
  assert.equal(await readFile(f.config,'utf8'),f.configBytes);
  await delay(1000);
});

test('runner restores the previous tray and launcher after a replacement cannot start',{skip:process.platform!=='win32',timeout:90000},async t=>{
  const f=await fixture(t),bad=Buffer.from('verified-but-not-a-Windows-executable');
  const asset=f.release.assets.find(a=>a.role==='tray_exe');asset.size_bytes=bad.length;asset.sha256=hash(bad);await writeFile(path.join(f.stage,asset.name),bad);
  await writeFile(f.context,JSON.stringify({...f.c,feed:signed(f.release).toString('base64')}));
  // The restored test tray validates the restored old CLI. Give that CLI the
  // real built entry so rollback can finish without touching the user's app.
  const oldDir=path.dirname(f.runtime.trim().split('\n')[1]);await cp(path.join(project,'dist/src'),oldDir,{recursive:true});
  const oldPkg=path.resolve(oldDir,'../..');await copyFile(path.join(project,'package.json'),path.join(oldPkg,'package.json'));
  await cp(path.join(project,'node_modules'),path.join(oldPkg,'node_modules'),{recursive:true});
  // The restored tray closes the real desktop without writing an update receipt.
  await assert.rejects(runXjbUpdateRunner(f.context,{publicKey}));
  assert.equal(await readFile(path.join(f.root,'.webcodex-runtime'),'utf8'),f.runtime);
  assert.equal(await readFile(path.join(f.root,'webcodex.ps1'),'utf8'),'previous-launcher\n');
  assert.equal(hash(await readFile(path.join(f.root,'WebCodex.exe'))),hash(await readFile(f.headless)));
  assert.equal(await readFile(f.config,'utf8'),f.configBytes);
  assert.equal(JSON.parse(await readFile(path.join(f.root,'.webcodex-update-result.json'),'utf8')).restored,true);
  await delay(1500);
});
