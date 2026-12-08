import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='builder-custom-ode-lab',preset='kepler-elliptical-orbit',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-b5-ideal-central-conservation'),html=path.join(out,preset+'.html');
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source,model,preset,scope:'Only the authored abstract central-force classroom plot. Edits its native initial scalar and checks conservation by rendered state, no real-world trajectory/object/transfer or customizable equation is used.',status:'HOLD',rows:[]};
const near=(a,b,e,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,msg+' '+a+' != '+b);
try{
 const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-1800));
 const b=fs.readFileSync(html);report.html={file:path.basename(html),bytes:b.length,sha256:sha(b)};assert.ok(b.length<=2500000);
 const browser=await launchBrowser(),site=await startDistServer();
 try{
  for(const offline of [false,true]){
   const id=offline?'sf-canvas':'simulation-canvas',host=offline?'file':'web',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(9500);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const canvas=p.getByTestId(id),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.odeRendered||'null')),
    group=p.getByTestId('direct-scalar-b5-model-inputs'),field=p.getByTestId('direct-scalar-value-initialVel'),
    play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   async function snap(tag){const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
    await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.odeRendered||'null');return d?.template==='kepler-2d'&&d.t===0;},id);
    const start=await read();near(start.x,1.4,1e-7,'authored radius');near(start.vy,1.7,1e-7,'authored tangential input');
    await p.evaluate(()=>{window.__toyInitial=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__toyInitial.push({type,id:e.target?.getAttribute?.('data-testid'),key:e.key,trust:e.isTrusted}),true);});
    await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),1.7,1e-9,'actual local field');
    await field.fill('1.6');await field.press('Enter');await field.waitFor({state:'hidden'});
    const changed=await read();near(changed.x,1.4,1e-7,'radius preserved');near(changed.vy,1.6,1e-7,'actual edited rendered tangential value');
    row.native=await p.evaluate(()=>window.__toyInitial);
    assert.ok(row.native.some(e=>e.type==='input'&&e.id==='direct-scalar-value-initialVel'&&e.trust));
    assert.ok(row.native.some(e=>e.type==='keydown'&&e.key==='Enter'&&e.id==='direct-scalar-value-initialVel'&&e.trust));
    await snap('direct-new-initial-value');
    const e0=.5*1.6**2-6/1.4,l0=1.4*1.6;
    await play.click();const samples=[],deadline=Date.now()+9000;
    while(Date.now()<deadline){
     const s=await read();if(s?.t>0&&s.t>(samples.at(-1)?.t??-1))samples.push(s);if(s?.t>=.58)break;await p.waitForTimeout(40);
    }
    await play.click();const stop=await read();assert.ok(samples.length>=6&&stop.t>=.58);
    await p.waitForTimeout(100);assert.equal((await read()).t,stop.t);await group.waitFor({state:'hidden'});
    let energyMax=0,angularMax=0;
    for(const s of [...samples,stop]){
     const r=Math.hypot(s.x,s.y),energy=.5*(s.vx**2+s.vy**2)-6/r,l=s.x*s.vy-s.y*s.vx;
     assert.ok(r>.3&&s.insideCore===0,'uses only smooth external branch, no core boundary ambiguity');
     near(s.energy,energy,1e-7,'independent rendered energy');near(s.angularMomentum,l,1e-7,'independent rendered angular momentum');
     energyMax=Math.max(energyMax,Math.abs(energy-e0));angularMax=Math.max(angularMax,Math.abs(l-l0));
    }
    near(energyMax,0,4e-3,'integrator energy envelope');near(angularMax,0,1e-6,'angular invariant');
    row.invariants={expectedEnergy:e0,expectedAngular:l0,energyMax,angularMax};
    row.before=start;row.edited=changed;row.samples=samples;
    await snap('authored-central-force-conservation');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
 }finally{await browser.close();await new Promise(r=>site.server.close(r));}
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));
 if(report.status==='HOLD')process.exitCode=1;
}
