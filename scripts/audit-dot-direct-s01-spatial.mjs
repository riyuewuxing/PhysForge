import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/dot-direct-s01-spatial';fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const site=await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',hasTouch:true,serviceWorkers:'block'});
const page=await ctx.newPage();page.setDefaultTimeout(12000);
page.on('pageerror',e=>report.errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url());});
const stage=page.getByTestId('three-stage-container'),arm=page.getByTestId('s01-spatial-pick');
async function shot(file){
 const b=await page.screenshot({path:out+'/'+file});
 report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z, mag=a=>Math.hypot(a.x,a.y,a.z);
const near=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,'expected '+b+' got '+a);
try{
 await page.goto(site.origin+'/PhysForge/?model=stse-tokamak-magnetic-mirror');
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='stse-tokamak-magnetic-mirror');
 await page.getByTestId('preset-select').selectOption('mirror-trapped-bounce');
 if(!await stage.count())await page.getByTestId('btn-view-3d').click();
 await stage.waitFor();await arm.waitFor();await arm.tap();
 await page.waitForFunction(()=>{
  const e=document.querySelector('[data-testid="three-stage-container"]');
  const q=JSON.parse(e?.dataset.s01ParticleProjection||'null'),r=JSON.parse(e?.dataset.s01Rendered||'null');
  return q?.visible&&!q.occluded&&q.radiusPx>1.5&&r?.t===0&&r.mode==='magnetic-mirror';
 });
 const start=await stage.evaluate(e=>({p:JSON.parse(e.dataset.s01ParticleProjection),r:e.querySelector('canvas').getBoundingClientRect().toJSON(),state:JSON.parse(e.dataset.s01Rendered)}));
 const x=start.r.x+start.p.x,y=start.r.y+start.p.y;
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,{x,y}),'CANVAS');
 await page.touchscreen.tap(x,y);
 const selected=page.getByTestId('s01-spatial-selected');await selected.getByText('磁镜粒子初始条件',{exact:true}).waitFor();
 const field=page.getByTestId('s01-spatial-value-pitchAngleDeg');
 near(Number(await field.inputValue()),52);
 await page.waitForFunction(()=>{const d=document.querySelector('[data-testid="s01-spatial-overlay"]')?.dataset;return d?.overlap==='0'&&Number(d.vectorObstacles)>=2;});
 await shot('mirror-mesh-selected.png');
 await field.fill('60');await field.locator('xpath=..').getByRole('button',{name:'应用'}).tap();
 await selected.waitFor({state:'hidden'});
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="param-slider-pitchAngleDeg"]')?.value)===60);
 const f=await page.waitForFunction(()=>{
  const q=JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01Rendered||'null');
  if(q?.t!==0)return false;
  const {velocity:v,bField:b}=q,s=Math.hypot(v.x,v.y,v.z),m=Math.hypot(b.x,b.y,b.z);
  return Math.abs((v.x*b.x+v.y*b.y+v.z*b.z)/(s*m)-.5)<1e-8?q:false;
 });
 const after=await f.jsonValue();
 assert.deepEqual(after.position,start.state.position);
 assert.deepEqual(after.bField,start.state.bField);
 near(mag(after.velocity),2);
 const parallel=dot(after.velocity,after.bField)/mag(after.bField),perp=Math.sqrt(mag(after.velocity)**2-parallel**2);
 near(parallel,1);near(perp,Math.sqrt(3));
 await shot('mirror-60-degree-result.png');
 const play=page.getByTestId('btn-play-pause').first();await play.click();
 await arm.waitFor({state:'hidden'});
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01Rendered||'null')?.t>.02);
 await play.click();await arm.waitFor({state:'hidden'});
 report.rows.push({model:'stse-tokamak-magnetic-mirror',preset:'mirror-trapped-bounce',input:'browser-native touch, raycaster mesh hit',point:{x,y},speed:mag(after.velocity),pitchDeg:60,parallel,perp,positionUnchanged:true,localFieldUnchanged:true,initialOnly:true,status:'PASS_SCOPED'});
 assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);try{await shot('mirror-HOLD.png');}catch{}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();await new Promise(r=>site.server.close(r));}
