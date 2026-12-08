import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='mech-vertical-circular';
assert.match(source??'',/^[a-f0-9]{40}$/);
const fixtures=[{preset:'inner-loop-critical',tag:'critical-top',factor:5},{preset:'inner-loop-side-turn',tag:'side-turn',factor:2}];
const g=9.8,R=1.6,m=1.5,out=path.resolve('artifacts/dot-direct-m06-critical-side'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,scope:'Two benign classroom inner-loop critical contact controls only. Edits mass, not launch conditions or energy. No free-flight, release trajectory, real apparatus or hardware configuration.',status:'HOLD',rows:[],exports:[]};
const near=(a,b,e,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+': '+a+' vs '+b);
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const p0 of fixtures){
  const html=path.join(out,p0.preset+'.html'), exp=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',p0.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!exp.error&&exp.status===0,String(exp.error||exp.stderr||exp.stdout).slice(-2100));
  const b=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:b.length,sha256:sha(b)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,preset:p0.preset,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),page=await ctx.newPage();
   page.setDefaultTimeout(10500);page.on('pageerror',e=>row.errors.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const read=()=>page.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.verticalRendered||'null'));
   const group=page.getByTestId('direct-scalar-m06-contact-mass'),field=page.getByTestId('direct-scalar-value-mass'),play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
   async function snap(tag){const file=[p0.tag,host,tag].join('-')+'.png',b=await page.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await page.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(page,p0.preset,true);}
    const v0=Math.sqrt(p0.factor*g*R);
    await page.waitForFunction(({id,v0})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.verticalRendered||'null');return s?.mode==='inner-loop'&&s.t===0&&Math.abs(s.speed-v0)<1e-9;},{id,v0});
    const before=await read();near(before.normalForceN,(p0.factor+1)*g,1e-6,'authored bottom constraint');
    await page.evaluate(()=>{window.__contactMass=[];for(const type of ['click','input','keydown','submit'])document.addEventListener(type,e=>window.__contactMass.push({type,trust:e.isTrusted,key:e.key,id:e.target?.getAttribute?.('data-testid')}),true);});
    await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),1,1e-8,'native authored mass');
    await field.fill('1.5');await field.press('Enter');await field.waitFor({state:'hidden'});
    const initial=await read();near(initial.normalForceN,m*(p0.factor+1)*g,1e-6,'actual normal force reflects native mass');
    near(initial.speed,v0,1e-9,'mass does not change requested speed');near(initial.t,0,1e-9,'initial time preserved');near(initial.y,-R,1e-9,'untouched actual radius');
    row.native=await page.evaluate(()=>window.__contactMass);assert.ok(row.native.some(e=>e.type==='input'&&e.trust&&e.id==='direct-scalar-value-mass'));
    assert.ok(row.native.some(e=>e.type==='keydown'&&e.trust&&e.key==='Enter'));
    await snap('native-mass-and-unmodified-contact-threshold');
    const samples=[],deadline=Date.now()+9500;
    await play.click();
    let bracket;
    while(Date.now()<deadline){
     const f=await read(),prev=samples.at(-1);
     if(f?.t>0&&f.t>(prev?.t??-1)){
      samples.push(f);
      if(prev&&(p0.factor===5?prev.x>0&&f.x<=0&&f.y>R*.9:prev.vy>0&&f.vy<=0&&Math.abs(f.y)<.15)){
       bracket=[prev,f];break;
      }
     }
     await page.waitForTimeout(12);
    }
    assert.ok(bracket&&samples.length>=10,'actual rendered frames bracket the expected critical contact event');
    await play.click();const stop=await read();await page.waitForTimeout(100);near((await read()).t,stop.t,1e-10,'real paused time frozen');
    const E0=m*g*R*(p0.factor/2-1);
    let maxEnergyError=0,minNormal=Infinity;
    for(const f of [...samples,stop]){
     assert.equal(f.derailed,0,'must stay on the classroom constraint at all captured frames');
     near(Math.hypot(f.x,f.y),R,4e-7,'actual constraint radius');
     near(f.normalForceN,m*(f.speed*f.speed/R-g*f.y/R),1e-6,'signed independent normal constraint');
     maxEnergyError=Math.max(maxEnergyError,Math.abs(f.energy-E0));
     minNormal=Math.min(minNormal,f.normalForceN);
    }
    near(maxEnergyError,0,2e-6,'energy preserved on the ideal contact segment');
    assert.ok(minNormal<.12&&minNormal>=-1e-7,'normal force approaches zero without negative required unilateral contact');
    if(p0.factor===2)assert.ok(bracket.some(f=>f.speed<.22),'side-point speed approaches zero before reversal');
    row.authored=before;row.initial=initial;row.bracket=bracket;row.samples=samples;row.maxEnergyError=maxEnergyError;row.minNormal=minNormal;
    await snap('actual-boundary-bracket-no-release');
    assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
