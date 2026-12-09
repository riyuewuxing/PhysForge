import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='mech-spring-separation',source=process.env.GITHUB_SHA;assert.match(source??'',/^[a-f0-9]{40}$/);
const fixtures=[{preset:'external-pull-early-sep',x:1,F:12},{preset:'spring-recontact',x:1.2,F:0},{preset:'spring-initial-release',x:.4,F:30}];
const out=path.resolve('artifacts/dot-direct-m09-local-stiffness'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Ordinary ideal classroom spring and blocks; edits initial stiffness and verifies true t=0 positive contact or unavailable initial contact. Never advances or simulates a release, no actual apparatus.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,k,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+' '+a+' expected '+b);
function verify(s,q,k){
 assert.equal(s.t,0);near(s.s1,-q.x,'initial compression kept');near(s.v1,0,'at rest v1');near(s.v2,0,'at rest v2');
 const required=(2*k*q.x-q.F)/3,normal=Math.max(0,required);
 near(s.normalForceN,normal,'actual nonnegative unilateral normal force');assert.equal(s.separated,required<0?1:0);
 if(required<0)near(s.separationTime,0,'authored no-contact branch classified without advancing');
 near(s.springEnergy,.5*k*q.x*q.x,'independent elastic potential');
 return {required,normal,elasticPotential:.5*k*q.x*q.x};
}
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of fixtures){
  const html=path.join(out,q.preset+'.html'),res=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!res.error&&res.status===0,String(res.error||res.stderr||res.stdout).slice(-2000));
  const b=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:b.length,sha256:sha(b)});
  for(const offline of [false,true]){
    const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,status:'HOLD',images:[],errors:[]};report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
    p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
    const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.springRendered||'null'));
    const group=p.getByTestId('direct-scalar-m09-spring-stiffness'),field=p.getByTestId('direct-scalar-value-springK');
    async function pic(tag){const file=[q.preset,host,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
    try{
     await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
     if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
     await p.waitForFunction(({id,x})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.springRendered||'null');return d?.t===0&&Math.abs(d.s1+x)<1e-9;},{id,x:q.x});
     const before=await read();row.before=before;row.beforeOracle=verify(before,q,30);
     await p.evaluate(()=>{window.__m09Stiffness=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__m09Stiffness.push({type,trust:e.isTrusted,key:e.key,id:e.target?.getAttribute?.('data-testid')}),true);});
     await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),30,'authored local stiffness');
     await field.fill('35');await field.press('Enter');await field.waitFor({state:'hidden'});
     await p.waitForFunction(({id,x})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.springRendered||'null');return s?.t===0&&Math.abs(s.springEnergy-.5*35*x*x)<1e-7;},{id,x:q.x});
     const after=await read();row.after=after;row.afterOracle=verify(after,q,35);
     for(const k of ['t','s1','s2','v1','v2','gravityEnergy'])near(after[k],before[k],'local stiffness does not change '+k);
     near(after.energy-before.energy,.5*5*q.x*q.x,'independent energy increase excludes acceleration or motion');
     row.native=await p.evaluate(()=>window.__m09Stiffness);assert.ok(row.native.some(e=>e.type==='input'&&e.trust&&e.id==='direct-scalar-value-springK'));assert.ok(row.native.some(e=>e.type==='keydown'&&e.trust&&e.key==='Enter'));
     await pic('actual-local-spring-stiffness');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
    }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
    finally{await ctx.close();}
  }
 }
 if(report.rows.length===6&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
