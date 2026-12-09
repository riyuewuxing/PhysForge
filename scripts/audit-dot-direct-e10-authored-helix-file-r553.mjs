
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,model='em-3d-magnetic-fields',preset='uniform-3d-helical-pitch';
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-e10-file-authored-helix');
fs.mkdirSync(out,{recursive:true});
const H=b=>createHash('sha256').update(b).digest('hex');
const report={source,model,preset,scope:'Only an existing ideal classroom uniform magnetic helix; true disconnected browser t=0 V-perp native grid and short physical readbacks. Prior Web native 3D ray proof not replayed; no device or operational trajectory.',frames:[],images:[],errors:[],status:'HOLD'};
const close=(a,b,k,t=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+': '+a+' != '+b);
const file=path.join(out,preset+'.html');
let browser,ctx;
try{
 const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',file],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr).slice(-1800));
 const raw=fs.readFileSync(file);assert.ok(raw.length<=2500000);report.artefact={file:path.basename(file),bytes:raw.length,sha256:H(raw)};
 browser=await launchBrowser();
 ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline:true,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url())});
 const canvas=p.getByTestId('sf-canvas'),read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.magneticRendered||'null'));
 async function snap(tag){const file=tag+'.png',buf=await p.screenshot({path:path.join(out,file)});report.images.push({file,bytes:buf.length,sha256:H(buf)});}
 await p.goto(pathToFileURL(file).href);
 await p.getByTestId('singlefile-shell').waitFor();
 assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
 assert.equal(new URL(p.url()).protocol,'file:');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.magneticRendered||'null')?.geometryType==='uniform-helix');
 const t=p.getByTestId('sf-toggle-parameters');if(await t.getAttribute('aria-expanded')!=='true')await t.click();
 const f=p.getByTestId('sf-param-vPerp');await f.waitFor({state:'visible'});
 const stock=await read();report.authored=stock;
 const input=await f.evaluate(e=>({value:Number(e.value),min:Number(e.min),max:Number(e.max),step:Number(e.step),valid:e.checkValidity()}));
 assert.deepEqual(input,{value:1.5,min:0,max:3,step:.1,valid:true},'actual browser native grid must represent author stock 1.5 without implicit snapping');
 close(stock.vPerp,1.5,'engine authored v perpendicular');close(stock.vParallel,1,'engine authored v axial');
 close(stock.bzT,2,'verified ideal static uniform B');
 await snap('authored-lattice');
 await p.evaluate(()=>{window.__heliUI=[];document.addEventListener('input',e=>{if(e.target?.getAttribute?.('data-testid')==='sf-param-vPerp')window.__heliUI.push({value:Number(e.target.value),trusted:e.isTrusted});},true)});
 await f.focus();await p.keyboard.press('ArrowRight');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.magneticRendered||'null')?.vPerp===1.6);
 const state=await read();report.edited=state;report.native=await p.evaluate(()=>window.__heliUI);
 assert.ok(report.native.some(x=>x.value===1.6&&x.trusted));close(state.t,0,'true initial-only edit');
 for(const k of ['x','y','z','vParallel','bzT'])close(state[k],stock[k],'unchanged prepared initial '+k);
 const step=p.getByRole('button',{name:'单步',exact:true});
 let prev=state;
 for(let i=0;i<5;i++){
  await step.click();await p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.magneticRendered||'null')?.t>t,prev.t);
  const r=await read();const x=r.t;
  assert.ok(x>0&&x<=.10&&!r.domainHalted);
  const omega=state.qOverM*state.bzT;
  close(r.vx,1.6*Math.cos(omega*x),'initial perpendicular velocity sine/cosine phase x',.003);
  close(r.vy,-1.6*Math.sin(omega*x),'initial perpendicular velocity sine/cosine phase y',.003);
  close(r.z,state.z+state.vz*x,'independent uniformly translating axis',1e-8);
  close(r.vz,state.vz,'independent constant axial speed',1e-8);
  close(r.ke,state.ke,'pure magnetic rotation does not change speed/kinetic energy',1e-9);
  close(r.vDotF,0,'pure magnetic work readback exact',1e-9);
  report.frames.push(r);prev=r;
 }
 await snap('real-offline-live-helix');
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(ctx)await ctx.close();if(browser)await browser.close();
}
console.log(JSON.stringify({status:report.status,error:report.error,source,frames:report.frames.length}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
