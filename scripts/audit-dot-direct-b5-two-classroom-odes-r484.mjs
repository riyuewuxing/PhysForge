import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='builder-custom-ode-lab';
assert.match(source??'',/^[a-f0-9]{40}$/);
const cases=[
 {preset:'nonlinear-duffing-expr',template:'custom-expr',x0:1,v0:0,A0:2.2,A:.6,D:.12,W:2.8,K:8,M:1},
 {preset:'lagrangian-driven-pendulum',template:'lagrangian-pendulum',x0:1.1,v0:0,A0:1.2,A:.6,D:.15,W:2.5,K:10,M:1},
];
const out=path.resolve('artifacts/dot-direct-b5-two-classroom-odes'),digest=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Only authored scalar Duffing and driven classroom pendulum presets; selects no user-written expression or orbital preset, no replay of harmonic stock.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,l,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,l+': '+a+' vs '+b);
function oracle(q,T,A){
  const pend=q.template==='lagrangian-pendulum',L=1;
  const f=(t,x,v)=>(pend?-(9.8/L)*Math.sin(x):-(q.K*x+2*x*x*x)/q.M)-q.D*v+A*Math.cos(q.W*t);
  let t=0,x=q.x0,v=q.v0;
  const n=Math.ceil(T/.0003),h=T/n;
  for(let i=0;i<n;i++){
    const a=f(t,x,v),v2=v+h*a/2,b=f(t+h/2,x+h*v/2,v2),v3=v+h*b/2,c=f(t+h/2,x+h*v2/2,v3),v4=v+h*c,d=f(t+h,x+h*v3,v4);
    x+=h*(v+2*v2+2*v3+v4)/6;v+=h*(a+2*b+2*c+d)/6;t+=h;
  }
  return {x,v,energy:pend?.5*q.M*L*L*v*v+q.M*9.8*L*(1-Math.cos(x)):.5*q.M*v*v};
}
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of cases){
  const html=path.join(out,q.preset+'.html'),exp=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!exp.error&&exp.status===0,String(exp.error||exp.stderr||exp.stdout).slice(-2000));
  const bytes=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:digest(bytes)});assert.ok(bytes.length<=2500000);
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas', row={preset:q.preset,host,status:'HOLD',events:[],images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(11000);
   p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const state=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.odeRendered||'null'));
   const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first(),chip=p.getByTestId('direct-scalar-b5-model-inputs'),field=p.getByTestId('direct-scalar-value-driveAmp');
   const keys=q.template==='lagrangian-pendulum'?['theta','omega','energy']:['x','v','kineticEnergy'];
   async function pic(tag){const file=q.preset+'-'+host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:digest(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,m})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.odeRendered||'null');return d?.template===m&&d.t===0;},{id,m:q.template});
    const before=await state();near(before[keys[0]],q.x0,'authored actual position');near(before[keys[1]],q.v0,'authored actual velocity');
    await p.evaluate(()=>{window.__odeLocalInput=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__odeLocalInput.push({type,trust:e.isTrusted,key:e.key,id:e.target?.getAttribute?.('data-testid')}),true);});
    await chip.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),q.A0,'authored local amplitude');
    await field.fill(String(q.A));await field.press('Enter');await field.waitFor({state:'hidden'});
    await chip.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),q.A,'local amplitude edit readback');await field.press('Escape');
    const edited=await state();assert.equal(edited.t,0);for(const k of keys)near(edited[k],before[k],'drive amplitude edit preserves initial condition '+k);
    row.events=await p.evaluate(()=>window.__odeLocalInput);for(const type of ['input','keydown'])assert.ok(row.events.some(e=>e.type===type&&e.trust&&e.id==='direct-scalar-value-driveAmp'));
    await pic('changed-drive-initial-state');
    await play.click();const samples=[],deadline=Date.now()+10000;
    while(Date.now()<deadline){
     const d=await state();if(d?.t>0&&d.t>(samples.at(-1)?.t??-1))samples.push(d);if(d?.t>=.85)break;
     await p.waitForTimeout(35);
    }
    assert.ok(samples.length>=6&&samples.at(-1).t>=.85,'actual rendered trajectory has independent in-window points');
    await play.click();const end=await state();await p.waitForTimeout(100);assert.equal((await state()).t,end.t);await chip.waitFor({state:'hidden'});
    const o=oracle(q,end.t,q.A),stock=oracle(q,end.t,q.A0);
    assert.ok(Math.hypot(end[keys[0]]-stock.x,end[keys[1]]-stock.v)>.08,'rendered solution distinguishes edited drive from original');
    const max={pos:0,vel:0,energy:0};
    for(const d of [...samples,end]){
     const target=oracle(q,d.t,q.A);
     max.pos=Math.max(max.pos,Math.abs(d[keys[0]]-target.x));
     max.vel=Math.max(max.vel,Math.abs(d[keys[1]]-target.v));
     max.energy=Math.max(max.energy,Math.abs(d[keys[2]]-target.energy));
    }
    near(max.pos,0,'independent fine-step max position error',4e-4);near(max.vel,0,'independent fine-step max velocity error',1e-3);near(max.energy,0,'independent fine-step max energy error',7e-3);
    row.final=end;row.reference=o;row.originalDriveAtSameTime=stock;row.maxError=max;row.rendered=samples;
    await pic('actual-driven-response');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
