import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/ui-audit',hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.source,source);assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
fs.mkdirSync(out,{recursive:true});const {server,origin}=await startDistServer();let browser,ctx,page;
const report={source,build,rows:[],errors:[],external:[],files:[],status:'HOLD'};
const save=()=>{report.files=fs.readdirSync(out).filter(n=>n.endsWith('.png')).map(n=>({name:n,sha256:hash(fs.readFileSync(out+'/'+n))}));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));};
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
try{
 browser=await launchBrowser();ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const shot=async name=>page.screenshot({path:out+'/'+name+'.png'});
 const open=async(model,id)=>{await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(page,id,true);};
 const readB=()=>page.getByTestId('three-stage-container').evaluate(e=>({t:Number(e.dataset.b1RenderTime),primary:JSON.parse(e.dataset.b1RenderPrimary||'null'),exits:JSON.parse(e.dataset.b1RenderExits||'[]'),mode:e.dataset.b1RenderMode}));
 for(const id of ['halfspace-rotating-circles','circle-scaling-circles','misconception-lorentz-work']){
  const row={model:'builder-composite-em-field',id,status:'HOLD'};report.rows.push(row);
  try{
   await open(row.model,id);await page.getByTestId('btn-fullscreen-speech').click();const toggle=page.getByTestId('btn-view-3d-fullscreen');
   if((await toggle.textContent()).includes('3D 空间'))await toggle.click();
   await page.getByTestId('three-stage-container').waitFor();
   await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=three-stage-container]');return e?.dataset.morphT==='0'&&e.dataset.b1RenderPrimary&&Number(e.dataset.b1RenderTime)===0;});
   const init=await readB(),play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   row.initial=init;await shot(id+'-initial');await play.click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid=three-stage-container]')?.dataset.b1RenderTime)>.4);
   const middle=await readB();row.middle=middle;
   const speed=Math.hypot(init.primary.velocity.x,init.primary.velocity.y);
   near(Math.hypot(middle.primary.velocity.x,middle.primary.velocity.y),speed);
   await shot(id+'-moving');
   await page.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.b1RenderExits||'[]').length===n,id==='misconception-lorentz-work'?1:5,{timeout:30000});
   if(await play.getAttribute('aria-label')==='暂停')await play.click();
   await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=three-stage-container]');return Math.abs(Number(e.dataset.b1RenderTime)-Number(e.dataset.b1Time))<1e-8;});
   const late=await readB();row.late=late;near(Math.hypot(late.primary.velocity.x,late.primary.velocity.y),speed);
   if(id==='halfspace-rotating-circles'){
     // Entrance is at x=0 after straight flight from x=-.048 m.
     // Centre = (r sin α, y_entry-r cos α); second intersection
     // of the circle with x=0 is y_entry-2r cos α.
     const expected=Array.from({length:5},(_,i)=>{const a=(i-2)*20*Math.PI/180;return {x:0,y:.048*Math.tan(a)-2*1.1*Math.cos(a)};});
     row.expected=expected;for(const q of expected)assert.ok(late.exits.some(p=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6),JSON.stringify({q,actual:late.exits}));
   }else if(id==='circle-scaling-circles'){
     // Solve intersection of the field circle centred at zero and
     // the clockwise Larmor circle centred (-R,-r) analytically.
     const R=1.2,expected=Array.from({length:5},(_,i)=>{const r=1+.22*(i-2);return {x:-R+2*R*r*r/(r*r+R*R),y:-2*R*R*r/(r*r+R*R)};});
     row.expected=expected;for(const q of expected)assert.ok(late.exits.some(p=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6),JSON.stringify({q,actual:late.exits}));
   }else{
     const p=late.exits[0];assert.ok(Math.min(Math.abs(p.x),Math.abs(p.x-1.5),Math.abs(Math.abs(p.y)-1.2))<1e-6);
     near(.5*speed*speed,2);assert.ok(Math.hypot(late.primary.velocity.x-init.primary.velocity.x,late.primary.velocity.y-init.primary.velocity.y)>.1);
   }
   await shot(id+'-late');await page.getByTestId('fullscreen-controls').getByTestId('btn-reset').click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid=three-stage-container]')?.dataset.b1RenderTime)===0);
   assert.deepEqual((await readB()).primary,init.primary);row.reset=true;row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);await shot(id+'-HOLD').catch(()=>{});}finally{save();}
 }
 const row={model:'builder-custom-ode-lab',id:'harmonic-undamped',status:'HOLD'};report.rows.push(row);
 try{
  await open(row.model,row.id);const c=page.getByTestId('simulation-canvas'),play=page.getByTestId('topbar').getByTestId('btn-play-pause'),read=()=>c.evaluate(e=>JSON.parse(e.dataset.odeRendered||'null'));
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.odeRendered||'null')?.template==='harmonic-custom');
  const initial=await read();near(initial.x,1.5);near(initial.v,0);near(initial.energy,18);
  row.initial=initial;await shot(row.id+'-initial');await play.click();const samples=[];
  for(const target of [.2,.5,.8,1.2,1.6]){
    await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.odeRendered||'null')?.t>=t,target);
    const q=await read();near(q.x,1.5*Math.cos(4*q.t),1e-4);near(q.v,-6*Math.sin(4*q.t),1e-4);near(q.energy,18,1e-4);samples.push(q);
  }
  if(await play.getAttribute('aria-label')==='暂停')await play.click();row.samples=samples;await shot(row.id+'-late');await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.odeRendered||'null')?.t===0);
  assert.deepEqual(await read(),initial);row.reset=true;row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot(row.id+'-HOLD').catch(()=>{});}finally{save();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'));report.status='PASS_SCOPED';
}finally{save();await ctx?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));}
