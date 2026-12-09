import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='em-ac-generator-rms',preset='dc-ac-superposition',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-e07-synthetic-dc'),html=path.join(out,preset+'.html'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,preset,scope:'Only the independent synthetic offset-plus-sine classroom output: actual DC local input, separate reference-coil sinusoid and independent load RMS/heat. No claim about a DC coil or real hardware.',status:'HOLD',rows:[]};
const a=4*Math.PI,w=4*Math.PI,R=10,dc=6;
const expected=(t,D)=>{
 const s=Math.sin(w*t),e=a*s,u=D+e,rms=Math.sqrt(D*D+a*a/2),q=((D*D+a*a/2)*t+2*D*a*(1-Math.cos(w*t))/w-a*a*Math.sin(2*w*t)/(4*w))/R;
 return {sourceEmfV:e,uInstV:u,currentA:u/R,pInstW:u*u/R,jouleHeatJ:q,uRmsV:rms,pAvgW:rms*rms/R,fluxWb:.1*Math.cos(w*t)};
};
const near=(a,b,why,tol=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,why+': expected '+b+' got '+a);
const x=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
assert.ok(!x.error&&x.status===0,String(x.error||x.stderr||x.stdout).slice(-2000));
const raw=fs.readFileSync(html);report.html={file:path.basename(html),bytes:raw.length,sha256:sha(raw)};
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(10500);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.generatorRendered||'null'));
  const group=p.getByTestId('direct-scalar-generator-synthetic-offset'),field=p.getByTestId('direct-scalar-value-dcOffsetV'),play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
  async function shot(tag){const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
  function compare(k,d){
   for(const [key,val] of Object.entries(expected(k.t,d)))near(k[key],val,key+' versus independent symbolic control',3e-6);
  }
  try {
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered||'null');return d?.waveform==='dc-plus-sine'&&d.t===0&&d.uInstV===10;},id);
   const before=await read();compare(before,10);
   await p.evaluate(()=>{window.__syntheticOffset=[];for(const type of ['input','keydown','click','submit'])document.addEventListener(type,e=>window.__syntheticOffset.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),key:e.key}),true);});
   await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),10,'true native authored offset');
   await field.fill(String(dc));await field.press('Enter');await field.waitFor({state:'hidden'});
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered||'null');return d?.t===0&&d.uInstV===6;},id);
   const after=await read();compare(after,dc);
   near(after.sourceEmfV,before.sourceEmfV,'actual reference coil unchanged at t=0');near(after.fluxWb,before.fluxWb,'reference flux intact');
   row.native=await p.evaluate(()=>window.__syntheticOffset);assert.ok(row.native.some(e=>e.type==='input'&&e.id==='direct-scalar-value-dcOffsetV'&&e.trust));
   assert.ok(row.native.some(e=>e.type==='keydown'&&e.key==='Enter'&&e.trust));
   await shot('actual-native-synthetic-offset');
   const samples=[],deadline=Date.now()+9500;await play.click();
   while(Date.now()<deadline){
    const s=await read();if(s?.t>0&&s.t>(samples.at(-1)?.t??-1))samples.push(s);if(s?.t>=.56)break;await p.waitForTimeout(25);
   }
   await play.click();const final=await read();assert.ok(final.t>=.56&&samples.length>=9);
   await p.waitForTimeout(100);assert.equal((await read()).t,final.t);await group.waitFor({state:'hidden'});
   for(const s of [...samples,final]){compare(s,dc);near(s.uInstV-s.sourceEmfV,dc,'load bias separate from reference-coil emf');}
   assert.ok(samples.some(s=>s.uInstV<0)&&samples.some(s=>s.uInstV>0),'observed both signed output branches, not assumed from RMS');
   row.authored=before;row.edited=after;row.samples=samples;row.final=final;
   await shot('actual-synthetic-load-and-reference-coil');
   assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await shot('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
