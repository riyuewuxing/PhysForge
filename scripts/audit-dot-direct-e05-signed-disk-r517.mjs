import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='em-wireframe-rotation';
assert.match(source??'',/^[a-f0-9]{40}$/);
const cases=[{preset:'disk-driven-power',sign:1},{preset:'disk-reverse-drive',sign:-1}];
const out=path.resolve('artifacts/dot-direct-e05-signed-disk'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});const report={source,model,scope:'Two ideal educational stationary-scale disk sign/power comparisons. Actual local angular rate with moving on-screen cutaway. No mechanical hardware guidance; no re-test of accepted radius change.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,k,e=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+': '+a+' vs '+b);
function compare(s,w){
 near(s.omegaRadS,w,'actual signed angular rate');
 const emf=w,I=emf/2,tau=-I,P=-tau*w;
 const b={emfV:emf,currentA:I,emTorqueNm:tau,drivePowerW:P,fluxWb:2*Math.PI,driveWorkJ:P*s.t,jouleHeatJ:P*s.t,energyResidualJ:0};
 for(const [k,v] of Object.entries(b))near(s[k],v,k+' independent ideal disk law',2e-6);
 return b;
}
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const q of cases){
  const html=path.join(out,q.preset+'.html'),ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',q.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-2000));const bytes=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:sha(bytes)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:q.preset,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(9800);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.wireRendered||'null'));
   const group=p.getByTestId('direct-scalar-rotation-rate'),field=p.getByTestId('direct-scalar-value-omegaRadS'),play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   async function pic(tag){const file=[q.preset,host,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,q.preset,true);}
    await p.waitForFunction(({id,w})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');return s?.mode==='faraday-disk'&&s.t===0&&s.omegaRadS===w;},{id,w:3*q.sign});
    const base=await read();compare(base,3*q.sign);
    await p.evaluate(()=>{window.__e05DiskRate=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__e05DiskRate.push({type,id:e.target?.getAttribute?.('data-testid'),key:e.key,trust:e.isTrusted}),true);});
    await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),3*q.sign,'authored native physical rate');
    await field.fill(String(2.5*q.sign));await field.press('Enter');await field.waitFor({state:'hidden'});
    await p.waitForFunction(({id,w})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.wireRendered||'null');return s?.t===0&&s.omegaRadS===w;},{id,w:2.5*q.sign});
    const initial=await read();compare(initial,2.5*q.sign);
    near(base.fluxWb,initial.fluxWb,'actual disk flux stays independent of shaft speed');
    row.native=await p.evaluate(()=>window.__e05DiskRate);assert.ok(row.native.some(e=>e.type==='input'&&e.trust&&e.id==='direct-scalar-value-omegaRadS'));
    assert.ok(row.native.some(e=>e.type==='keydown'&&e.trust&&e.key==='Enter'));
    await pic('true-local-rate-change');
    await play.click();const samples=[],deadline=Date.now()+9500;
    while(Date.now()<deadline){
     const f=await read();if(f?.t>0&&f.t>(samples.at(-1)?.t??-1))samples.push(f);if(f?.t>=.42)break;await p.waitForTimeout(25);
    }
    await play.click();const last=await read();assert.ok(last.t>=.42&&samples.length>=6);
    await p.waitForTimeout(105);near((await read()).t,last.t,'actual pause');
    for(const s of [...samples,last]){compare(s,2.5*q.sign);assert.ok(Math.sign(s.angleRad)===q.sign&&s.emTorqueNm*q.sign<0&&s.drivePowerW>0);}
    row.authored=base;row.edited=initial;row.last=last;row.samples=samples;
    await pic('signed-rate-and-power-equality');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
