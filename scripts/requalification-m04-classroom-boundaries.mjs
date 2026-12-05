import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='mech-projectile-coupling',out='artifacts/requalification-m04-classroom-boundaries',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
const runtimeDiff=git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).filter(s=>s!=='CHAT_SESSION_HANDOFF.md'&&s!=='simulations/coordinate-alignment.test.ts'&&!/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s));
assert.deepEqual(runtimeDiff,[],'archive must be rebuilt if runtime code differs from the harness checkout');
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const cases=[
 ['flat-throw-onto-37deg','incline'],['semicircle-trough-hit','lower-trough'],
 ['oblique-safety-envelope','floor'],['oblique-escape-rim','rim'],
];
const close=(a,b,tol)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,JSON.stringify({a,b,tol}));
const photos={},rows={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 // App hydration and preset inventory are asynchronous, especially on loaded
 // public runners. A count immediately after navigation is not a readiness gate.
 await page.waitForFunction(({model,ids})=>{
   const shell=document.querySelector('[data-testid="app-shell"]');
   const select=document.querySelector('[data-testid="preset-select"]');
   const actual=Array.from(select?.querySelectorAll('option[value]:not([value=""])')??[],o=>o.value);
   return shell?.dataset.modelId===model&&ids.every(id=>actual.includes(id));
 },{model,ids:cases.map(([id])=>id)},{timeout:20000});
 const select=page.getByTestId('preset-select');
 if(!await select.isVisible()){
   await page.getByTestId('btn-tools-menu').click();
   await page.getByTestId('btn-tools-parameter-panel').click();
 }
 await select.waitFor({state:'visible'});
 assert.deepEqual((await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value))).sort(),cases.map(([id])=>id).sort(),'M04 stock inventory mismatch');
 const canvas=page.getByTestId('simulation-canvas');
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.projectileRendered||'null'));
 const pic=async(id,tag)=>{const f=id+'-'+tag+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));return f;};
 for(const [id,type] of cases){
  await select.selectOption(id);assert.equal(await select.inputValue(),id);
  await page.waitForFunction(()=>{
    const rendered=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.projectileRendered||'null');
    return rendered&&rendered.t===0&&rendered.terminal===0;
  },null,{timeout:12000});
  await settle();const first=await read();assert.equal(first.t,0);assert.equal(first.terminal,0);
  // A short flight at full playback speed can yield too few rendered samples
  // under shared CI load. Sample the same physics at a slower UI playback rate.
  const rate=type==='rim'?'0.25':'1';
  const speed=page.getByRole('combobox',{name:'播放倍速',exact:true});
  await speed.selectOption(rate);assert.equal(await speed.inputValue(),rate);
  const frames=[await pic(id,'initial')];
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  await page.evaluate(()=>{
   window.pfM04Trace=[];const f=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset.projectileRendered||'null'),o=window.pfM04Trace;
     if(s&&(!o.length||o.at(-1).t!==s.t||o.at(-1).terminal!==s.terminal))o.push(s);
     if(!s?.terminal)window.pfM04RAF=requestAnimationFrame(f);
   };f();
  });
  await visible('btn-play-pause').click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.projectileRendered||'null')?.terminal===1);
  await settle();const event=await read();frames.push(await pic(id,'terminal-fullscreen'));
  const all=await page.evaluate(()=>{cancelAnimationFrame(window.pfM04RAF);return window.pfM04Trace;});
  const lastNonterminal=all.findLast(x=>x.terminal===0);
  // A tolerance-resolved rim event can change only the terminal flag at the
  // same floating-point time as the last nonterminal sample. Preserve a
  // strictly earlier physical sample and explicitly verify the tied state.
  const before=all.findLast(x=>x.terminal===0&&x.t<event.t);
  const diagnostic={id,type,rate,first,before,lastNonterminal,event,all,frames};
  fs.writeFileSync(out+'/'+id+'-trace.json',JSON.stringify(diagnostic,null,2)+'\n');
  console.log('M04_BOUNDARY_TRACE '+JSON.stringify({id,rate,frames:all.length,before:before?.t,event:event.t,gap:before?event.t-before.t:null}));
  assert.ok(all.length>20&&before&&before.t<event.t&&event.t-before.t<.11,JSON.stringify({id,rate,samples:all.length,before:before?.t,event:event.t,gap:before?event.t-before.t:null}));
  assert.deepEqual(all.at(-1),event,'terminal event must be present in the rendered trace');
  assert.ok(lastNonterminal&&lastNonterminal.t<=event.t);
  if(lastNonterminal.t===event.t){
   assert.equal(type,'rim','same-time flag transition is only allowed for the exact rim event');
   assert.deepEqual({...lastNonterminal,terminal:1},event,'same-time transition must not change kinematic or energy state');
   close(event.x,2,1e-12);
  }
  assert.equal(event.landed,type==='rim'?0:1);
  if(type==='incline'){
   const tan=Math.tan(37*Math.PI/180);
   assert.ok(before.y+tan*before.x>0);
   close(event.y+tan*event.x,0,1e-6);
   close(event.t,2*first.vx*tan/9.8,1e-7);
  }else if(type==='lower-trough'){
   const R=2.5,wall=s=>(s.x-R)**2+s.y*s.y-R*R;
   assert.ok(before.y<0&&wall(before)<0&&event.y<0);
   close(wall(event),0,1e-6);
  }else if(type==='rim'){
   assert.ok(before.x<2&&before.y>0&&event.y>0);
   close(event.x,2,1e-6);close(event.t,2/first.vx,1e-7);assert.ok(!('impactTime' in event));
  }else{
   assert.ok(before.y>0);close(event.y,0,1e-6);
   for(const s of all)assert.ok(s.y<=first.speed**2/(2*9.8)-9.8*s.x*s.x/(2*first.speed**2)+1e-6);
   assert.ok(event.kineticEnergy<first.kineticEnergy);
  }
  if(type!=='rim')close(event.impactTime,event.t,1e-7);
  await page.waitForTimeout(160);assert.deepEqual(await read(),event);
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual(await read(),event);
  frames.push(await pic(id,'terminal-workbench'));
  rows[id]={type,first,before,event,all,frames};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
