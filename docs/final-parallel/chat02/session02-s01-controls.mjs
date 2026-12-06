import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',out='artifacts/chat02-session02-s01-controls';
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json')),product='56037d63b0362f2b55cbd8b2a153ba0c0892d1c4';
assert.equal(build.source,product);assert.equal(build.distSha256,'3c394adfcd2490d1059a6383eba0e034de7789ef207bc85cc512beefb28d3dae');
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat02/')||p.startsWith('.github/workflows/v4-final-chat02-')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),sha(fs.readFileSync(p))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(root))));assert.equal(build.indexSha256,sha(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const report={source,build,rows:[],errors:[],external:[]},save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const model='stse-tokamak-magnetic-mirror',ids=['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement'];
const site=await startDistServer(),browser=await launchBrowser();
function install(){
 const P=CanvasRenderingContext2D.prototype,A=P.arc,M=P.moveTo,L=P.lineTo,F=P.fillRect,frames=new WeakMap();
 const coord=(ctx,x,y)=>{const m=ctx.getTransform(),c=ctx.canvas,r=c.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*r.width/c.width,y:(m.b*x+m.d*y+m.f)*r.height/c.height}};
 P.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3)frames.set(c,{arcs:[],dash:[]});return F.call(this,x,y,w,h,...a)};
 P.arc=function(x,y,r,...a){const f=frames.get(this.canvas);if(f&&this.fillStyle==='#f59e0b'&&this.strokeStyle==='#ffffff')f.arcs.push({...coord(this,x,y),r});return A.call(this,x,y,r,...a)};
 P.moveTo=function(x,y){const f=frames.get(this.canvas);if(f&&this.strokeStyle==='#f59e0b'&&this.getLineDash().length)f.start=coord(this,x,y);return M.call(this,x,y)};
 P.lineTo=function(x,y){const f=frames.get(this.canvas);if(f&&f.start&&this.strokeStyle==='#f59e0b'&&this.getLineDash().length)f.dash.push({a:f.start,b:coord(this,x,y)});return L.call(this,x,y)};
 window.__handle=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),f=frames.get(c);if(!f)return null;const h=f.arcs.at(-1);return h?{h,rail:f.dash.filter(d=>Math.hypot(d.b.x-h.x,d.b.y-h.y)<.1).at(-1)}:null};
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=p=>p.evaluate(()=>{const e=[...document.querySelectorAll('[data-testid=three-stage-container],[data-testid=simulation-canvas]')].find(x=>x.getClientRects().length&&x.dataset.s01Rendered);return e?{state:JSON.parse(e.dataset.s01Rendered),stage:e.dataset.testid,pose:JSON.parse(e.dataset.s01CameraPose||'null'),phase:e.dataset.s01OrbitPhase||null,vectors:e.dataset.s01VelocityVectors||null}:null});
const ready=p=>p.waitForFunction(()=>[...document.querySelectorAll('[data-testid=three-stage-container],[data-testid=simulation-canvas]')].some(x=>x.getClientRects().length&&x.dataset.s01Rendered),null,{timeout:15000});
const show=async p=>{if(!await p.getByTestId('right-control-panel').isVisible())await p.getByTestId('rail-btn-parameters').click()};
const hide=async p=>{if(await p.getByTestId('btn-close-parameter-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();await settle(p)};
const more=async p=>{const d=p.locator('details').filter({hasText:'更多参数与图层'});if(await d.count()&&!await d.first().evaluate(x=>x.open))await d.first().locator('summary').click()};
const shot=async(p,row,tag)=>{await ready(p);await settle(p);const f=await read(p),file=row.id+'--'+tag+'.png',buf=await p.getByTestId(f.stage).screenshot({path:out+'/'+file,animations:'disabled'});row.files.push({file,sha256:sha(buf),frame:f});return sha(buf)};
const changeStage=async(p,target)=>{await ready(p);if((await read(p)).stage===target)return;await p.getByTestId('btn-view-3d').click();await p.waitForFunction(t=>{const e=document.querySelector('[data-testid="'+t+'"]');return e?.getClientRects().length&&e.dataset.s01Rendered},target,{timeout:20000});await settle(p)};
try{
for(const id of ids){
 const row={id,status:'HOLD',files:[],checks:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});
 try{
 await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await show(p);await selectPreset(p,id,true);await hide(p);await ready(p);
 await changeStage(p,'three-stage-container');const initial=(await read(p)).state;assert.equal(initial.t,0);row.initial=initial;
 await shot(p,row,'initial-3d');
 for(const label of ['3D 线圈 / 真空室骨架','3D 空间磁感线','速度及平行/垂直分量']){
   await show(p);await more(p);const c=p.getByRole('checkbox',{name:label,exact:true});const was=await c.isChecked();
   await hide(p);const before=await shot(p,row,'layer-before-'+row.checks.length);
   await show(p);await more(p);await c.setChecked(!was);await hide(p);
   const after=await shot(p,row,'layer-changed-'+row.checks.length);assert.notEqual(after,before,label);assert.deepEqual((await read(p)).state,initial);
   await show(p);await more(p);await c.setChecked(was);await hide(p);const restored=await shot(p,row,'layer-restored-'+row.checks.length);
   assert.notEqual(restored,after,label);assert.deepEqual((await read(p)).state,initial);row.checks.push({layer:label,original:was,statePreserved:true});
 }
 const stage=p.getByTestId('three-stage-container'),b=await stage.boundingBox(),before=(await read(p)).pose;assert.ok(before);
 const x=b.x+b.width*.52,y=b.y+b.height*.43;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+75,y+40,{steps:8});await p.mouse.up();await p.waitForTimeout(700);await settle(p);
 const rotated=(await read(p)).pose;assert.notDeepEqual(rotated,before);assert.deepEqual((await read(p)).state,initial);await shot(p,row,'orbit');
 await p.mouse.wheel(0,-240);await p.waitForTimeout(700);await settle(p);const zoomed=(await read(p)).pose;assert.notDeepEqual(zoomed,rotated);assert.deepEqual((await read(p)).state,initial);await shot(p,row,'zoom');
 await p.getByTestId('btn-reset-view').click();await p.waitForTimeout(700);await settle(p);const reset=(await read(p)).pose;assert.notDeepEqual(reset,zoomed);assert.deepEqual((await read(p)).state,initial);await shot(p,row,'camera-reset');row.checks.push({orbit:true,zoom:true,reset:true,statePreserved:true,before,rotated,zoomed,reset});
 await changeStage(p,'simulation-canvas');assert.deepEqual((await read(p)).state,initial);
 const key=id.startsWith('mirror')?'coilHalfSpanM':'majorRadiusM';await show(p);const slider=p.getByTestId('param-slider-'+key);const start=Number(await slider.inputValue());assert.ok(Number.isFinite(start));await hide(p);
 const canvas=p.getByTestId('simulation-canvas');await p.waitForFunction(()=>!!window.__handle()?.rail,null,{timeout:8000});const h=await p.evaluate(()=>window.__handle()),rect=await canvas.boundingBox();const dx=(h.h.x-h.rail.a.x)/start*.3;
 assert.ok(Math.abs(dx)>2);await p.mouse.move(rect.x+h.h.x,rect.y+h.h.y);await p.mouse.down();await p.mouse.move(rect.x+h.h.x+dx,rect.y+h.h.y,{steps:8});await p.mouse.up();await settle(p);
 await show(p);const moved=Number(await slider.inputValue());assert.ok(Math.abs(moved-start)>=.1-1e-6,JSON.stringify({start,moved,h,dx}));await hide(p);await shot(p,row,'drag-2d');
 await show(p);await selectPreset(p,id,true);await hide(p);await ready(p);assert.deepEqual((await read(p)).state,initial);row.checks.push({drag:key,start,moved,presetRestore:true});await shot(p,row,'drag-restored');
 await changeStage(p,'three-stage-container');await p.getByTestId('btn-step').click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.s01Rendered||'null')?.t>0);
 const stepped=(await read(p)).state;await p.waitForTimeout(250);assert.deepEqual((await read(p)).state,stepped);await shot(p,row,'one-step');
 await p.getByTestId('btn-reset').first().click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.s01Rendered||'null')?.t===0);assert.deepEqual((await read(p)).state,initial);row.checks.push({step:stepped.t,paused:true,reset:true});
 // Event pins only produce a marker after an actual event. Existing authored Story has a finite torus trajectory without escape.
 if(id.startsWith('mirror')){
   await p.getByTestId('btn-play-pause').first().click();
   await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.s01Rendered||'null');return id==='mirror-trapped-bounce'?s?.reflectionCount>0:s?.escaped===true},id,{timeout:25000});
   if(await p.getByTestId('btn-play-pause').first().getAttribute('aria-label')==='暂停')await p.getByTestId('btn-play-pause').first().click();
   await settle(p);const event=(await read(p)).state,before=await shot(p,row,'event-pin-on');await show(p);await more(p);const c=p.getByRole('checkbox',{name:'真实反射与越界点',exact:true});assert.ok(await c.isChecked());await c.uncheck();await hide(p);const off=await shot(p,row,'event-pin-off');assert.notEqual(off,before);assert.deepEqual((await read(p)).state,event);await show(p);await more(p);await c.check();await hide(p);await shot(p,row,'event-pin-restored');assert.deepEqual((await read(p)).state,event);row.checks.push({eventPin:true,event});
 }else row.checks.push({eventPin:'N/A finite verified torus no escape/reflection event'});
 row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await p.screenshot({path:out+'/'+id+'--HOLD.png'}).catch(()=>{})}finally{await ctx.close();save()}
}
assert.equal(report.rows.length,3);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'S01 control gate HOLD');
}finally{save();await browser.close();await new Promise(r=>site.server.close(r))}
