import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-composite-em-field',out='artifacts/requalification-b1-boundaries',dist='apps/web/dist';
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
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const d=Math.PI/180;
const specs=[
  {id:'halfspace-rotating-circles',mode:'half-space',n:5,mass:1,speed:2.2,B:2,R:1.2,angle:-40*d,x0:-.048,
    point:i=>{const a=(i-2)*20*d;return {x:0,y:.048*Math.tan(a)-2*1.1*Math.cos(a)};}},
  {id:'circle-scaling-circles',mode:'circular',n:5,mass:1,speed:1.12,B:2,R:1.2,angle:0,x0:-1.344,entryX:-1.2,
    point:i=>{const R=1.2,r=(2*(1+.22*(i-2)))/2;return {x:-R+2*R*r*r/(R*R+r*r),y:-2*R*R*r/(R*R+r*r)};}},
  {id:'misconception-lorentz-work',mode:'rectangular',n:1,mass:1,speed:2,B:2.4,R:1.5,angle:15*d,x0:-.225,
    point:()=>{const a=15*d,r=2/2.4,entY=.225*Math.tan(a);const cos=Math.cos(a)+(-1.2-entY)/r;
      return {x:r*(Math.sin(a)+Math.sqrt(1-cos*cos)),y:-1.2};}},
];
const report={},images={},errors=[],external=[];
let browser;
try{
  browser=await launchBrowser();
  const c=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  const page=await c.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-composite-em-field'&&document.querySelector('[data-testid=preset-select] option[value=misconception-lorentz-work]'));
  const shot=async name=>{const p=name+'.png';images[p]=digest(await page.screenshot({path:out+'/'+p}));};
  const stage=page.getByTestId('three-stage-container'),canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  const read=()=>stage.evaluate(e=>({t:Number(e.dataset.b1RenderTime),primary:JSON.parse(e.dataset.b1RenderPrimary??'null'),
    exits:JSON.parse(e.dataset.b1RenderExits??'[]'),mode:e.dataset.b1RenderMode,bounds:JSON.parse(e.dataset.b1ScreenBounds??'null')}));
  const pauseWhen=async rule=>{
    assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
    await page.waitForFunction(({t,n})=>{
      const s=document.querySelector('[data-testid=three-stage-container]'),tt=Number(s?.dataset.b1RenderTime),ex=JSON.parse(s?.dataset.b1RenderExits??'[]');
      if(!s||!((n===undefined||ex.length===n)&&(t===undefined||tt>=t)))return false;
      [...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(e=>e.getBoundingClientRect().width>0)?.click();
      return true;
    },rule,{timeout:20000});
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await page.waitForFunction(()=>{
      const s=document.querySelector('[data-testid=three-stage-container]');
      return s?.dataset.b1RenderTime!==undefined&&Math.abs(Number(s.dataset.b1RenderTime)-Number(s.dataset.b1Time))<1e-8;
    });
    return read();
  };
  for(const p of specs){
    await selectPreset(page,p.id,true);
    await page.getByTestId('btn-fullscreen-speech').click();
    const toggle=page.getByTestId('btn-view-3d-fullscreen');
    if((await toggle.textContent())?.includes('3D 空间'))await toggle.click();
    try{await stage.waitFor({state:'visible',timeout:14000});}catch(e){await shot(p.id+'-stage-unavailable');throw e;}
    await page.waitForFunction(mode=>{
      const s=document.querySelector('[data-testid=three-stage-container]');
      return s?.dataset.b1RenderMode===mode&&s.dataset.morphT==='0'&&s.dataset.b1RenderTime==='0';
    },p.mode);
    const initial=await read();assert.equal(initial.exits.length,0);
    close(initial.primary.position.x,p.x0,2e-8);
    const entry=( (p.entryX??0)-p.x0)/(p.speed*Math.cos(p.angle));
    const atInitialV=initial.primary.velocity;
    close(Math.hypot(atInitialV.x,atInitialV.y),p.speed,1e-8);
    await shot(p.id+'-before-entry');
    const inside=await pauseWhen({t:entry+.15});
    assert.equal(inside.exits.length,0);
    const {x,y}=inside.primary.position;
    assert.ok(p.mode==='circular'?Math.hypot(x,y)<p.R:x>0);
    const phi=p.angle-p.B*(inside.t-entry),vi=inside.primary.velocity;
    close(vi.x,p.speed*Math.cos(phi),2e-7);close(vi.y,p.speed*Math.sin(phi),2e-7);
    await shot(p.id+'-inside-field');
    const post=await pauseWhen({n:p.n});
    assert.equal(post.exits.length,p.n);
    for(let i=0;i<post.exits.length;i++){
      const a=post.exits[i],b=p.point(i);
      close(Math.hypot(a.x-b.x,a.y-b.y),0,2e-6);
    }
    await shot(p.id+'-exit-pins');
    const late=await pauseWhen({t:post.t+.25});
    const v=post.primary.velocity,w=late.primary.velocity,dt=late.t-post.t;
    for(const s of [initial,inside,post,late]){
      const u=s.primary.velocity;
      close(.5*p.mass*(u.x*u.x+u.y*u.y),.5*p.mass*p.speed*p.speed,2e-7);
    }
    close(Math.hypot(w.x-v.x,w.y-v.y),0,2e-7);
    close(late.primary.position.x,post.primary.position.x+v.x*dt,2e-7);
    close(late.primary.position.y,post.primary.position.y+v.y*dt,2e-7);
    await shot(p.id+'-field-free');
    await toggle.click();await stage.waitFor({state:'detached',timeout:14000});await canvas.waitFor({state:'visible'});
    await page.waitForFunction(t=>Math.abs(Number(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b1Time)-t)<1e-8,late.t);
    await shot(p.id+'-paused-flat');
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    report[p.id]={entryTheory:entry,initial,inside,post,late};
  }
  assert.equal(Object.keys(images).length,15);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),report,images,errors,external},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
