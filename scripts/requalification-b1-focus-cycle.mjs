import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-composite-em-field',out='artifacts/requalification-b1-focus-cycle',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const cases=[['circle-magnetic-focusing',[.12,.47,.7,.85,1.12]],['crossed-eb-cycloid',[.34,1.54,2.94,3.18,3.45]]];
const photos={},results={},errors=[],outside=[];
const near=(a,b,e=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const R=1.2,v0=2.4,w=2,enter=.04*R/v0;
const rays=Array.from({length:5},(_,i)=>{
 const y=(i-2)*.72*R/3,x=-Math.sqrt(R*R-y*y),angle=Math.acos(-y/R);
 return {x,y,angle,arrival:enter+angle/w};
});
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-composite-em-field');
 const stage=page.getByTestId('three-stage-container'),flat=page.getByTestId('simulation-canvas');
 const toggle=page.getByTestId('btn-view-3d-fullscreen'),play=page.locator('[data-testid=btn-play-pause]:visible');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>stage.evaluate(n=>({t:Number(n.dataset.b1RenderTime),n:Number(n.dataset.b1RenderCount),state:JSON.parse(n.dataset.b1RenderPrimary||'null'),exits:JSON.parse(n.dataset.b1RenderExits||'[]'),camera:JSON.parse(n.dataset.b1ScreenBounds||'null')}));
 for(const [id,times] of cases){
  const focus=id==='circle-magnetic-focusing';
  await selectPreset(page,id,true);await settle();
  await page.getByTestId('btn-fullscreen-speech').click();
  if((await toggle.textContent())?.includes('3D 空间'))await toggle.click();
  await stage.waitFor({state:'visible',timeout:25000});
  await page.waitForFunction(()=>{const n=document.querySelector('[data-testid=three-stage-container]');return n?.dataset.b1RenderTime==='0'&&Number(n.dataset.morphT)===0;});
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrB1Tick);window.pfrB1Data=[];const fn=()=>{
   const n=document.querySelector('[data-testid=three-stage-container]'),s=n?.dataset,v=window.pfrB1Data,t=Number(s?.b1RenderTime);
   if(s?.b1RenderPrimary&&Number.isFinite(t)&&t>(v.at(-1)?.t??-1))v.push({t,state:JSON.parse(s.b1RenderPrimary),exits:JSON.parse(s.b1RenderExits||'[]')});
   window.pfrB1Tick=requestAnimationFrame(fn);};fn();});
  const points=[],shot=async tail=>{const n=id+'-'+tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  await shot('initial');
  for(const t of times){
   await play.click();
   await page.waitForFunction(t=>Number(document.querySelector('[data-testid=three-stage-container]')?.dataset.b1RenderTime)>=t,t,{timeout:25000});
   await play.click();
   await page.waitForFunction(t=>{const s=document.querySelector('[data-testid=three-stage-container]')?.dataset;return Number(s?.b1RenderTime)>=t&&Math.abs(Number(s.b1Time)-Number(s.b1RenderTime))<1e-9;},t);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrB1Tick);return window.pfrB1Data;});
  assert.ok(trace.length>=8*times.at(-1),id+' insufficient rendered trajectory');
  const brackets=[];
  for(const [i,s] of trace.entries()){
   const {position:p,velocity:v,t}=s.state;near(s.t,t,2e-10);
   if(focus){
    near(Math.hypot(v.x,v.y),v0);const ray=rays[0];
    let x,y,vx,vy;
    if(t<enter){x=ray.x-v0*(enter-t);y=ray.y;vx=v0;vy=0;}
    else if(t<ray.arrival){const th=w*(t-enter);x=ray.x+R*Math.sin(th);y=ray.y-R+R*Math.cos(th);vx=v0*Math.cos(th);vy=-v0*Math.sin(th);}
    else{vx=v0*Math.cos(ray.angle);vy=-v0*Math.sin(ray.angle);x=vx*(t-ray.arrival);y=-R+vy*(t-ray.arrival);}
    for(const [a,b] of [[p.x,x],[p.y,y],[v.x,vx],[v.y,vy]])near(a,b);
    const expected=rays.filter(a=>t>=a.arrival+1e-8).length,maybe=rays.filter(a=>t>=a.arrival-1e-8).length;
    assert.ok(s.exits.length>=expected&&s.exits.length<=maybe,JSON.stringify({t,expected,maybe,actual:s.exits.length}));
    for(const point of s.exits){near(point.x,0);near(point.y,-R);}
    if(i&&s.exits.length>trace[i-1].exits.length){
     const q=trace[i-1];
     for(let j=q.exits.length;j<s.exits.length;j++){assert.ok(q.t<=rays[j].arrival+1e-8&&s.t>=rays[j].arrival-1e-8);brackets.push([q.t,rays[j].arrival,s.t]);}
    }
   }else{
    near(p.x,1.5*(t-Math.sin(2*t)/2));near(p.y,.75*(1-Math.cos(2*t)));near(v.x,1.5*(1-Math.cos(2*t)));near(v.y,1.5*Math.sin(2*t));
    near(.5*(v.x*v.x+v.y*v.y),3*p.y);assert.equal(s.exits.length,0);
    if(i&&trace[i-1].t<Math.PI&&s.t>=Math.PI)brackets.push([trace[i-1].t,Math.PI,s.t]);
   }
  }
  assert.equal(brackets.length,focus?5:1);
  const last=points.at(-1),axis=stage.locator('[data-magnetic-axis-widget]');
  if(focus){
   const before=await axis.getAttribute('data-axis-orientation'),box=await stage.locator('canvas').boundingBox();assert.ok(before&&box);
   await page.mouse.move(box.x+box.width*.49,box.y+box.height*.42);await page.mouse.down();
   await page.mouse.move(box.x+box.width*.59,box.y+box.height*.51,{steps:9});await page.mouse.up();
   await page.waitForFunction(s=>document.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation')!==s,before);
   assert.deepEqual((await read()).state,last.state);assert.equal(await stage.getAttribute('data-b1-auto-fit'),'false');await shot('orbit');
  }
  await toggle.click();await stage.waitFor({state:'detached',timeout:20000});await flat.waitFor({state:'visible'});
  await page.waitForFunction(t=>Math.abs(Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)-t)<1e-9,last.t);
  await shot('flat');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  if(focus){await page.getByTestId('btn-reset-view').click();await settle();}
  await page.locator('[data-testid=btn-reset]:visible').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time==='0');
  results[id]={points,trace,brackets};console.log(id,trace.length,JSON.stringify(brackets));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside,browser:browser.version()},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
