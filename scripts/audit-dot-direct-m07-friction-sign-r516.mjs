import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='mech-conical-turntable',preset='turntable-friction-flip',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-m07-static-friction-sign'),html=path.join(out,preset+'.html'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,preset,scope:'Only classroom two-block stationary rotating-frame balance at t=0; both entered parameters remain strictly within feasible static friction. No breakout, flight, device operation, load construction or real apparatus.',status:'HOLD',rows:[]};
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7,label+': '+a+' vs '+b);
const law=w=>{const qa=.6*w*w,qb=3*w*w,fa=.3*9.8,fb=2*fa,min=Math.max(0,qa-fa,qb-fb),max=Math.min(qa+fa,qb+fb);
 return {min,max,T:min,fa:qa-min,fb:qb-min};};
function verify(s,w){
 const r=law(w);assert.ok(r.max>r.min);assert.equal(s.t,0);assert.equal(s.slippingOut,0);assert.equal(s.terminal,0);
 near(s.rA,.6,'radius A');near(s.rB,1.5,'radius B');near(s.relativeSpeed,0,'co-rotation');
 near(s.staticTMin,r.min,'independent feasible tension lower end');near(s.staticTMax,r.max,'independent tension upper end');
 near(s.tensionN,r.T,'actual classroom tension convention');near(s.frictionAN,r.fa,'sign of disk A friction');near(s.frictionBN,r.fb,'sign of disk B friction');
 return r;
}
const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-2000));
const raw=fs.readFileSync(html);report.html={file:path.basename(html),bytes:raw.length,sha256:sha(raw)};
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.turntableRendered||'null'));
  const group=p.getByTestId('direct-scalar-turntable-operating-conditions'),field=p.getByTestId('direct-scalar-value-omega');
  async function pic(tag){const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
  try{
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.turntableRendered||'null');return d?.t===0&&d.mode==='turntable-dual'&&d.frictionAN<0&&d.slippingOut===0;},id);
   const before=await read();row.authored=before;row.beforeOracle=verify(before,1.7);await pic('authored-friction-outward');
   await p.evaluate(()=>{window.__m07Omega=[];for(const type of ['click','keydown','input','submit'])document.addEventListener(type,e=>window.__m07Omega.push({type,trusted:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),key:e.key}),true);});
   await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),1.7,'actual authored local rate');
   await field.fill('1.5');await field.press('Enter');await field.waitFor({state:'hidden'});
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.turntableRendered||'null');return d?.t===0&&d.frictionAN>0&&d.slippingOut===0;},id);
   const edited=await read();row.edited=edited;row.afterOracle=verify(edited,1.5);
   for(const k of ['xA','yA','xB','yB','ropeLength'])near(edited[k],before[k],'geometry untouched '+k);
   row.native=await p.evaluate(()=>window.__m07Omega);assert.ok(row.native.some(e=>e.type==='input'&&e.trusted&&e.id==='direct-scalar-value-omega'));
   assert.ok(row.native.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id==='direct-scalar-value-omega'));
   await pic('native-static-friction-inward');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
