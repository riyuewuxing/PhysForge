import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='builder-mechanics-lab',preset='newtons-cradle-chain';
const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-b4-cradle-local-rest'),html=path.join(out,preset+'.html');
fs.mkdirSync(out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source,model,preset,status:'HOLD',scope:'Four equal disks on a classroom guide, not a pendulum. Reuses the original exact elastic rail-exit and presentation witness; checks new local restitution input, short pre-exit conservation and actual dissipative contrast only.',priorReceipt:'docs/v4-b4-cradle-dot-strict-cloud-closure.json',rows:[]};
const near=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+': '+a+' vs '+b);
async function main(){
 const e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!e.error&&e.status===0,String(e.error||e.stderr||e.stdout).slice(-2300));
 const h=fs.readFileSync(html);report.html={file:path.basename(html),bytes:h.length,sha256:sha(h)};
 assert.ok(h.length<=2500000,'strict raw HTML cap: '+h.length);
 const site=await startDistServer(),browser=await launchBrowser();
 try{
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
   const row={host,status:'HOLD',images:[],native:[],errors:[],phases:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   async function snap(tag){const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   const cv=p.getByTestId(id), state=()=>cv.evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
   const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   const reset=offline?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset').first();
   const group=p.getByTestId('direct-scalar-cradle-track-contact'), field=p.getByTestId('direct-scalar-value-restitution');
   const seed=()=>p.waitForFunction(id=>{const o=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b4Rendered||'null');return o?.t===0&&o?.scenario==='newtons-cradle'&&o?.primaryVx===3;},id);
   async function run(e){
    const samples=[]; await play.click(); const until=Date.now()+10000;
    while(Date.now()<until){
     const s=await state();
     if(s?.t>0&&s.t>(samples.at(-1)?.t??-1))samples.push(s);
     if(s?.t>=.95)break;
     await p.waitForTimeout(32);
    }
    assert.ok(samples.length>=5&&samples.at(-1).t>=.95,'real rendered contact timeline advances');
    await play.click();
    const stopped=await state();await p.waitForTimeout(100);assert.equal((await state()).t,stopped.t,'paused canvas freezes');
    assert.equal(stopped.rapierActive,1,'real rigid body backend is active');
    near(stopped.totalMomentumX,3,.12,'isolated track horizontal momentum');
    await group.waitFor({state:'hidden'});
    row.phases.push({restitution:e,stopped,samples});return stopped;
   }
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
    await seed();const baseline=await state();
    near(baseline.kineticEnergy,4.5,1e-9,'one 1 kg disk at 3 m/s at rest sample');
    near(baseline.totalMomentumX,3,1e-9,'sum of four authored longitudinal momenta');
    await snap('initial-classroom-track');
    const elastic=await run(1);
    assert.ok(elastic.lastBallVx>2.6&&elastic.kineticEnergy>3.9,'elastic control transfers most initial energy to the final ball');
    await snap('elastic-transfer');
    await reset.click();await seed();
    await p.evaluate(()=>{window.__cradleEvents=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__cradleEvents.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),key:e.key}),true);});
    await group.click();await field.waitFor({state:'visible'});assert.equal(Number(await field.inputValue()),1);
    await field.fill('0.25');await field.press('Enter');await field.waitFor({state:'hidden'});
    await group.click();await field.waitFor({state:'visible'});assert.equal(Number(await field.inputValue()),.25);await field.press('Escape');
    row.native=await p.evaluate(()=>window.__cradleEvents);
    assert.ok(row.native.some(e=>e.trust&&e.type==='click'&&e.id==='direct-scalar-cradle-track-contact'));
    assert.ok(row.native.some(e=>e.trust&&e.type==='input'&&e.id==='direct-scalar-value-restitution'));
    assert.ok(row.native.some(e=>e.trust&&e.type==='keydown'&&e.key==='Enter'&&e.id==='direct-scalar-value-restitution'));
    const edited=await state();
    for(const k of ['t','kineticEnergy','totalMomentumX','primaryX','primaryVx','lastBallVx'])near(edited[k],baseline[k],1e-8,'editing contact leaves initial kinematics '+k);
    const dissipative=await run(.25);
    assert.ok(dissipative.kineticEnergy<elastic.kineticEnergy-.25,'actual contact dissipation lowers kinetic energy');
    assert.ok(dissipative.lastBallVx<elastic.lastBallVx-.15,'actual final disk is slower in dissipative contact');
    await snap('dissipative-transfer');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
 }finally{await browser.close();await new Promise(r=>site.server.close(r));}
 assert.ok(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'),'both independent hosts must pass');
 const [a,b]=report.rows;for(let i=0;i<2;i++){near(a.phases[i].stopped.lastBallVx,b.phases[i].stopped.lastBallVx,.25,'cross-host final ball speed');near(a.phases[i].stopped.kineticEnergy,b.phases[i].stopped.kineticEnergy,.5,'cross-host energy');}
 report.status='PASS_SCOPED';
}
try{await main()}catch(e){report.error=String(e.stack??e);console.error(e);process.exitCode=1}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>({host:r.host,status:r.status,error:r.error}))));}
