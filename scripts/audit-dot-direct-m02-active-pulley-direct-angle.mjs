#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './scripts/visual-audit.mjs';

const ROOT=process.cwd(),BASE='d7ae828c0dcf6321e5c5ea0e935ff74c4ef6f840';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const WEB_ONLY=process.argv.includes('--web-only'),MODEL='mech-dynamic-equilibrium',PRESET='active-pulley-symmetry',DATASET='equilibrium';
const VIEWPORT={width:1440,height:900},C={mass:2,start:45,target:60,g:9.8,radius:1.48};
const OUT=path.join(ROOT,'artifacts/dot-direct-m02-active-pulley'),HTML=path.join(OUT,'active-pulley-symmetry.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
 ['simulations/mech-dynamic-equilibrium/plugin.ts','87f1a31ff8b45b9187bf3bf74c08fbce2ae53f9e'],
 ['simulations/mech-dynamic-equilibrium/presets.ts','05a9a0d399732fc47b7b915aee114b8ca2be4c40'],
 ['simulations/mech-dynamic-equilibrium/engine.ts','1920d32059de8bbe4dbce4937f3d4d0d81aed3a2'],
 ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
 ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
 ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
 ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
 ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
 ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
 ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
 ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report={schema:'physforge.dot-direct.m02.active-pulley-one-stock.v1',base:BASE,source:SOURCE,model:MODEL,preset:PRESET,
 scope:'One distinct authored stock only, actual pull-angle edit 45 to 60 degrees on Web and disconnected file://, independent symmetric force oracle at t=0; not full model acceptance or physical-device touch.',
 pins:[],sourceGuards:null,offlineArtifact:null,hosts:[],network:[],pageErrors:[],completedAt:null,overall:'HOLD'};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,webContext=null,fileContext=null;
const blob=(rev,file)=>execFileSync('git',['rev-parse',rev+':'+file],{cwd:ROOT,encoding:'utf8'}).trim();
const source=(rev,file)=>execFileSync('git',['show',rev+':'+file],{cwd:ROOT,encoding:'utf8',maxBuffer:8*1024*1024});
const check=(r,name,ok,detail)=>{r.checks.push({name,pass:Boolean(ok),detail});assert.ok(ok,name+': '+JSON.stringify(detail));};
const rad=d=>d*Math.PI/180;
function oracle(deg){const t=rad(deg),mg=C.mass*C.g,T=mg/(2*Math.sin(t)),f1={x:-T*Math.cos(t),y:T*Math.sin(t)},f2={x:T*Math.cos(t),y:T*Math.sin(t)};return{mg,T,f1,f2,residual:Math.hypot(f1.x+f2.x,f1.y+f2.y-mg),lower:mg/2};}
const canvasSel=host=>host==='web'?'[data-testid="simulation-canvas"]':'[data-testid="sf-canvas"]';
async function state(page,host){return page.locator(canvasSel(host)).evaluate((c,k)=>{const p=x=>{try{return JSON.parse(x||'null')}catch{return null}};return{rendered:p(c.dataset[k+'Rendered']),viewport:p(c.dataset[k+'Viewport']),rect:c.getBoundingClientRect().toJSON()}},DATASET);}
async function waitState(page,host,deg){await page.waitForFunction(({sel,key,deg})=>{const c=document.querySelector(sel);try{const q=JSON.parse(c?.dataset[key+'Rendered']||'null');return q?.t===0&&q.angleDeg===deg&&q.solutionDefined===1&&Number.isFinite(q.force1)&&Number.isFinite(q.force2)}catch{return false}},{sel:canvasSel(host),key:DATASET,deg},{timeout:15000});return state(page,host);}
const world=deg=>({x:C.radius*Math.cos(rad(deg)),y:C.radius*Math.sin(rad(deg))});
function screen(v,r,p){const ppm=.24*Math.min(v.width,v.height)*v.scale;return{x:r.x+(.45*v.width+v.offsetX+p.x*ppm)*r.width/v.width,y:r.y+(.5*v.height+v.offsetY-p.y*ppm)*r.height/v.height};}
async function snap(page,host,label,row){const b=await page.screenshot({animations:'disabled'}),file=host+'-'+label+'.png';fs.writeFileSync(path.join(OUT,file),b);row.images.push({file,bytes:b.length,sha256:sha(b)});}
async function pageFor(host,origin){const ctx=host==='web'?webContext:fileContext,p=await ctx.newPage();p.setDefaultTimeout(16000);p.on('pageerror',e=>report.pageErrors.push(host+': '+e.message));p.on('console',m=>{if(m.type()==='error')report.pageErrors.push(host+': '+m.text())});if(host==='web'){await p.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle',timeout:30000});await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);await selectPreset(p,PRESET,true);}else{await p.goto(pathToFileURL(HTML).href,{waitUntil:'domcontentloaded',timeout:30000});const sh=p.getByTestId('singlefile-shell');await sh.waitFor({state:'visible',timeout:12000});assert.equal(await sh.getAttribute('data-model-id'),MODEL)}await p.getByTestId(host==='web'?'simulation-canvas':'sf-canvas').waitFor({state:'visible'});return p;}
async function runHost(host,origin){
 const row={host,status:'HOLD',checks:[],images:[],drag:null,before:null,after:null,error:null};report.hosts.push(row);let p=null;
 try{
  p=await pageFor(host,origin);const slider=k=>p.getByTestId((host==='web'?'param-slider-':'sf-param-')+k),mass=Number(await slider('mass').inputValue()),start=Number(await slider('sweepAngleDeg').inputValue());
  const sweep=p.getByText('连续准静态扫描',{exact:true}).locator('xpath=..').locator('input[type="checkbox"]'),sweepBefore=await sweep.isChecked();
  const selected=host==='web'?await p.getByTestId('preset-select').inputValue():PRESET;
  check(row,'authored active-pulley stock selected',selected===PRESET,{selected});
  check(row,'exact mass, initial angle and scan baseline',mass===C.mass&&start===C.start&&sweepBefore,{mass,start,sweep:sweepBefore,expected:{mass:C.mass,start:C.start,sweep:true}});
  let s=await waitState(p,host,C.start);row.before=s.rendered;
  const q=s.rendered,o=oracle(C.start);
  check(row,'stock is static at t=0 and solvable',q.t===0&&q.initialAngleDeg===C.start&&q.solutionDefined===1,{t:q.t,angle:q.angleDeg,initial:q.initialAngleDeg,solvable:q.solutionDefined});
  check(row,'authored stock tension independently matches',Math.abs(q.force1-o.T)<1e-6&&Math.abs(q.force2-o.T)<1e-6&&q.netResidualN<1e-10,{actual:{T1:q.force1,T2:q.force2,residual:q.netResidualN},expectedT:o.T});
  await snap(p,host,'before',row);
  const a=screen(s.viewport,s.rect,world(C.start)),b=screen(s.viewport,s.rect,world(C.target)),inside=x=>x.x>=s.rect.x&&x.x<=s.rect.x+s.rect.width&&x.y>=s.rect.y&&x.y<=s.rect.y+s.rect.height;
  check(row,'angle-handle start and target inside true canvas',inside(a)&&inside(b),{a,b,rect:s.rect});
  const hit=await p.evaluate(({x,y,sel})=>{const c=document.querySelector(sel),e=document.elementFromPoint(x,y);return{canvas:e===c,testId:e?.getAttribute('data-testid')||null}},{x:a.x,y:a.y,sel:canvasSel(host)});
  check(row,'native handle is not occluded',hit.canvas,{point:a,hit});
  const cv=p.locator(canvasSel(host));await cv.evaluate(c=>{window.__m02Trace=[];for(const t of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel'])c.addEventListener(t,e=>window.__m02Trace.push({type:t,trusted:e.isTrusted,pointerType:e.pointerType,target:e.target?.getAttribute('data-testid')||null}),true)});
  await p.mouse.move(a.x,a.y);await p.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).cursor==='pointer',canvasSel(host),{timeout:7000});
  row.drag={fromAngleDeg:C.start,toAngleDeg:C.target,startWorld:world(C.start),targetWorld:world(C.target),startScreen:a,targetScreen:b,input:'trusted Playwright browser mouse on real M02 rope-angle handle'};
  await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:12})}finally{await p.mouse.up()}
  await p.waitForFunction(({id,v})=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-v)<1e-9,{id:(host==='web'?'param-slider-':'sf-param-')+'sweepAngleDeg',v:C.target},{timeout:12000});
  s=await waitState(p,host,C.target);row.after=s.rendered;const after=s.rendered,expected=oracle(C.target);
  check(row,'native angle input and all rendered angle readbacks sync',Number(await slider('sweepAngleDeg').inputValue())===C.target&&after.angleDeg===C.target&&after.initialAngleDeg===C.target&&after.requestedInitialAngleDeg===C.target,{slider:Number(await slider('sweepAngleDeg').inputValue()),current:after.angleDeg,initial:after.initialAngleDeg,requested:after.requestedInitialAngleDeg});
  check(row,'equal rope tensions match T=mg/(2 sin theta)',Math.abs(after.force1-expected.T)<1e-6&&Math.abs(after.force2-expected.T)<1e-6,{T1:after.force1,T2:after.force2,expected:expected.T});
  check(row,'independent two-dimensional force balance closes',Math.abs(expected.f1.x+expected.f2.x)<1e-12&&Math.abs(expected.f1.y+expected.f2.y-expected.mg)<1e-12&&expected.residual<1e-10&&Math.abs(after.netResidualN-expected.residual)<1e-10,{expected,actualResidual:after.netResidualN});
  check(row,'mg/2 tension lower bound preserved',Math.abs(after.minPullForceN-expected.lower)<1e-6,{actual:after.minPullForceN,expected:expected.lower});
  check(row,'direct edit disables auto sweep but leaves t=0 balanced',!(await sweep.isChecked())&&after.t===0&&after.solutionDefined===1,{sweep:await sweep.isChecked(),t:after.t,solutionDefined:after.solutionDefined});
  check(row,'mass unchanged',Number(await slider('mass').inputValue())===C.mass,{mass:Number(await slider('mass').inputValue())});
  const trace=await p.evaluate(()=>window.__m02Trace||[]),down=trace.find(e=>e.type==='pointerdown'),up=trace.find(e=>e.type==='pointerup');
  check(row,'trusted canvas down/move/up evidence',Boolean(down?.trusted&&down.target===(host==='web'?'simulation-canvas':'sf-canvas')&&up?.trusted&&trace.some(e=>e.type==='pointermove'&&e.trusted)),{trace});
  row.forceOracle={thetaDeg:C.target,T1N:after.force1,T2N:after.force2,expectedTensionN:expected.T,F1:expected.f1,F2:expected.f2,G:{x:0,y:-expected.mg},expectedResidualN:expected.residual,renderedResidualN:after.netResidualN,lowerBoundN:after.minPullForceN};
  await snap(p,host,'after-angle-drag',row);row.status=row.checks.every(x=>x.pass)?'SCOPED_PASS':'HOLD';
 }catch(e){row.status='HOLD';row.error=String(e?.stack||e)}finally{if(p)await p.close().catch(()=>{})}
}
async function main(){
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'exact candidate source SHA');
 report.pins=PINS.map(([f,s])=>({path:f,expected:s,actual:blob('HEAD',f)}));for(const p of report.pins)assert.equal(p.actual,p.expected,'pinned model or host source changed: '+p.path);
 const plugin=source('HEAD','simulations/mech-dynamic-equilibrium/plugin.ts'),engine=source('HEAD','simulations/mech-dynamic-equilibrium/engine.ts'),presets=source('HEAD','simulations/mech-dynamic-equilibrium/presets.ts');
 report.sourceGuards={preset:presets.includes("id: 'active-pulley-symmetry'")&&presets.includes("mode: 'active-pulley-knot'")&&presets.includes('sweepAngleDeg: 45'),handle:plugin.includes("id:'pull-angle'")&&plugin.includes('sweepAngleDeg:boundedAngle')&&plugin.includes('autoSweep:false')&&plugin.includes("requiredLayer:'ropes'"),symmetry:engine.includes('direction1 = { x: -c, y: sn }; direction2 = { x: c, y: sn }'),formula:engine.includes('mag1 = mag2 = mg / (2 * sn)'),initialOnly:plugin.includes('getControlHandles:(s,p)=>s.t>0?[]:')};
 for(const[k,v]of Object.entries(report.sourceGuards))assert.ok(v,'M02 source contract failed '+k);
 if(!WEB_ONLY){const stdout=execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',HTML],{cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024}),bytes=fs.readFileSync(HTML);report.offlineArtifact={path:path.relative(ROOT,HTML),bytes:bytes.length,sha256:sha(bytes),builtFrom:SOURCE,preset:PRESET,stdout:stdout.trim().slice(-1000)}}
 browser=await launchBrowser();const started=await startDistServer();server=started.server;
 webContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await webContext.route('**/*',r=>{let u;try{u=new URL(r.request().url())}catch{return r.continue()}if(['http:','https:'].includes(u.protocol)&&u.origin!==started.origin){report.network.push({host:'web',url:u.href});return r.abort()}return r.continue()});
 if(!WEB_ONLY){fileContext=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});await fileContext.route('**/*',r=>{let u;try{u=new URL(r.request().url())}catch{return r.continue()}if(['http:','https:'].includes(u.protocol)){report.network.push({host:'file',url:u.href});return r.abort()}return r.continue()})}
 await runHost('web',started.origin);if(!WEB_ONLY)await runHost('file',started.origin);
 if(report.network.length)report.overall='HOLD_EXTERNAL_NETWORK';else if(report.pageErrors.length)report.overall='HOLD_BROWSER_ERRORS';else report.overall=report.hosts.length===(WEB_ONLY?1:2)&&report.hosts.every(h=>h.status==='SCOPED_PASS')?'PASS_SCOPED_M02_ACTIVE_PULLEY_ONE_STOCK':'HOLD_M02_ACTIVE_PULLEY_ONE_STOCK';
}
try{await main()}catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e)}finally{
 report.completedAt=new Date().toISOString();const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(OUT,'report.sha256'),sha(fs.readFileSync(file))+'  report.json\n');process.stdout.write(JSON.stringify(report,null,2)+'\n');
 if(fileContext)await fileContext.close().catch(()=>{});if(webContext)await webContext.close().catch(()=>{});if(browser)await browser.close().catch(()=>{});if(server)await new Promise(resolve=>server.close(resolve));if(report.overall!=='PASS_SCOPED_M02_ACTIVE_PULLEY_ONE_STOCK')process.exitCode=1;
}
