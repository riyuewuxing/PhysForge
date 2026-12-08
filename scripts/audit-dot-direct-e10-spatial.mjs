import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/dot-direct-e10-spatial';
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const site=await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url());});
async function shot(file){const b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});}
try {
 await p.goto(site.origin+'/PhysForge/?model=em-3d-magnetic-fields');
 await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields');
 await p.getByTestId('preset-select').selectOption('uniform-3d-helical-pitch');
 const stage=p.getByTestId('three-stage-container');
 if(!await stage.count())await p.getByTestId('btn-view-3d').click();
 await stage.waitFor();
 const arm=p.getByTestId('e10-spatial-pick');await arm.tap();
 await p.waitForFunction(()=>{
  const e=document.querySelector('[data-testid="three-stage-container"]');
  const q=JSON.parse(e?.dataset.e10ParticleProjection||'null');
  return q?.visible&&!q.occluded&&q.radiusPx>2&&Number(e?.dataset.simTime)===0;
 });
 const sample=await stage.evaluate(e=>({p:JSON.parse(e.dataset.e10ParticleProjection),r:e.querySelector('canvas').getBoundingClientRect().toJSON()}));
 const x=sample.r.x+sample.p.x,y=sample.r.y+sample.p.y;
 assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,{x,y}),'CANVAS');
 await p.touchscreen.tap(x,y);
 const selected=p.getByTestId('e10-spatial-selected');await selected.getByText('粒子初始条件',{exact:true}).waitFor();
 await p.waitForFunction(()=>{const d=document.querySelector('[data-testid="e10-spatial-overlay"]')?.dataset;return d?.overlap==='0'&&Number(d.vectorObstacles)>=2;});
 await shot('e10-actual-ray-pick.png');
 const field=p.getByTestId('e10-spatial-value-vPerp');await field.fill('1.8');
 await field.locator('xpath=..').getByRole('button',{name:'应用'}).tap();
 const get=(name)=>p.getByTestId('param-slider-'+name).inputValue();
 const v=Number(await get('vPerp')),vz=Number(await get('vParallel'));
 assert.equal(v,1.8);
 await p.waitForFunction(target=>Math.abs(Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.speed)-target)<1e-7,Math.hypot(v,vz));
 report.rows.push({object:'actual sphere ray intersection',point:{x,y},vPerp:v,vParallel:vz,independentSpeed:Math.hypot(v,vz)});
 await shot('e10-actual-value-result.png');
 const play=p.getByTestId('btn-play-pause').first();await play.click();
 await arm.waitFor({state:'hidden'});
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.simTime)>.05);
 await play.click();await arm.waitFor({state:'hidden'});
 report.rows.push({constraint:'initial-only arm absent while running or paused late',status:'PASS_SCOPED'});
 assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);try{await shot('e10-HOLD.png');}catch{}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();await new Promise(r=>site.server.close(r));}
