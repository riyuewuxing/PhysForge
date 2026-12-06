import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/c013-t02-q02-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'b362cdf3e272d6f33216b005ee18f0029df274ca');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('scripts/')||p.startsWith('.github/workflows/')||p==='apps/singlefile-exporter/src/SingleFileApp.tsx'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
assert.equal(build.distSha256,'400722c61f51cc3e5040eee10d9d6b45eb076c5a0b6e593296c025a4a86ddcbb');
assert.equal(git('merge-base',source,'389d9f22118f8bb25e094aa40e64db9af19dfde5'),'389d9f22118f8bb25e094aa40e64db9af19dfde5');
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(git('diff','--name-only','389d9f22118f8bb25e094aa40e64db9af19dfde5',source).split('\n').filter(Boolean).every(p=>p==='scripts/v4-c013-t02-q02-camera-story.mjs'||(p==='.github/workflows/v4-c013-t02-q02-camera-story.yml'||p==='.github/workflows/v4-c013-t02-q02-story-retry.yml')));
fs.mkdirSync(out,{recursive:true});
const groups={'em-wireframe-rotation':['dual-opposite-field-2x-emf','triangle-loop-linear-emf','rotating-rod-cutting','faraday-copper-disk','wireframe-offgrid-flux','disk-driven-power','disk-reverse-drive','circle-gradient-flux'],'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping']};
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,fn)=>{const original=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(original,this,args)}};
 const map=(c,x,y)=>{const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*b.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3){frames.set(c.canvas,{paths:[],texts:[],rects:[]});return}const f=frames.get(c.canvas);if(f)f.rects.push({a:map(c,x,y),b:map(c,x+w,y+h),color:typeof c.fillStyle==='string'?c.fillStyle:'gradient'})});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('arc',(c,[x,y,r,a,z])=>{const p=map(c,x,y),q=map(c,x+r,y);paths.get(c)?.push({op:'arc',...p,r:Math.hypot(q.x-p.x,q.y-p.y),a,z})});
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,width:c.lineWidth,dash:c.getLineDash(),points:p.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
 window.__q02Paint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),k=c?.dataset.wireRendered?'wire':'eddy',s=JSON.parse(c?.dataset[k+'Rendered']||'null'),v=JSON.parse(c?.dataset[k+'View']||'null'),f=c&&frames.get(c.canvas??c);return s&&v&&f?{s,v,...f}:null};
}
const near=(a,b,tol=1.5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
const samePoint=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
function coords(v){const ppm=.24*Math.min(v.width,v.height)*v.scale;return {ppm,xy:(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm})}}
function check(f){
 const {s,v,paths,texts,rects}=f,{xy,ppm}=coords(v),has=t=>texts.some(p=>p.text.includes(t)),strokes=paths.filter(p=>p.op==='stroke'),fills=paths.filter(p=>p.op==='fill');
 const arc=(p,x,y,r)=>p.points.some(a=>a.op==='arc'&&samePoint(a,xy(x,y))&&near(a.r,r*ppm));
 const line=(p,a,b)=>p.points.length===2&&samePoint(p.points[0],a)&&samePoint(p.points[1],b);
 const proof={mode:s.mode};
 if(s.mode==='wireframe-gravity-fall'){
  const L=s.loopSizeL,h=L/2,cy=s.centerY,gold=strokes.filter(p=>['#fbbf24','#92400e'].includes(p.color));
  const want=s.loopShape==='triangle'?[[0,cy+h],[-h,cy-h],[h,cy-h],[0,cy+h]]:[[-h,cy+h],[h,cy+h],[h,cy-h],[-h,cy-h],[-h,cy+h]];
  const found=gold.find(p=>s.loopShape==='circle'?arc(p,0,cy,h):p.points.length===want.length&&want.every(([x,y],i)=>samePoint(p.points[i],xy(x,y))));
  assert.ok(found,'actual fall conductor geometry '+s.loopShape);assert.ok(has('y='+cy.toFixed(3)+' m')&&has('Φ='+s.fluxWb.toFixed(3)+' Wb')&&has('ℰ='+s.emfV.toFixed(3)+' V'),'physical loop readouts');proof.conductor=found;
 }else if(['rotating-rod','faraday-disk'].includes(s.mode)){
  const L=s.loopSizeL,a=s.angleRad,rod=strokes.find(p=>['#fbbf24','#92400e'].includes(p.color)&&line(p,xy(0,0),xy(L*Math.cos(a),L*Math.sin(a))));
  assert.ok(rod,'actual rotating conductor geometry');assert.ok(has('L='+L.toFixed(2)+' m')&&has('ℰ='+s.emfV.toFixed(3)+' V')&&has('τ='+s.emTorqueNm.toFixed(3)+' N·m'),'rotor readouts');
  if(s.mode==='faraday-disk')assert.ok(strokes.some(p=>arc(p,0,0,L)),'actual disk radius');
  proof.conductor=rod;
 }else if(s.mode==='betatron-vortex'){
  const R=s.cylinderRadiusR,particle=fills.find(p=>['#4ade80','#166534'].includes(p.color)&&p.points.some(a=>a.op==='arc'&&samePoint(a,xy(s.px,s.py))));
  assert.ok(particle,'actual trial particle center');assert.ok(has('|E|='+s.eVortexMag.toFixed(3)+' V/m'),'actual local electric field readout');
  if(s.particleRadius<=4*R){assert.ok(strokes.some(p=>['#38bdf8','#0369a1'].includes(p.color)&&arc(p,0,0,R)),'actual cylinder boundary');assert.ok(has('R='+R.toFixed(2)+' m'))}
  if(s.eVortexMag>0){const a=xy(s.px,s.py),b=xy(s.px+.34*R*s.Ex/s.eVortexMag,s.py+.34*R*s.Ey/s.eVortexMag);assert.ok(strokes.some(p=>['#fbbf24','#92400e'].includes(p.color)&&line(p,a,b)),'actual E arrow direction')}
  proof.particle=particle;
 }else{
  const L=s.pendulumLengthL,portrait=v.width<=500&&v.height>=1.25*v.width,rods=[];
  for(const side of [-1,1]){const x=portrait?0:side*1.4*L,y=portrait?(side<0?1.75:-.95)*L:.5*L,theta=(side<0?s.solidAngleDeg:s.slottedAngleDeg)*Math.PI/180,a=xy(x,y),b=xy(x+L*Math.sin(theta),y-L*Math.cos(theta));const rod=strokes.find(p=>['#94a3b8','#475569'].includes(p.color)&&line(p,a,b));assert.ok(rod,'actual pendulum rod '+side);rods.push(rod);
    assert.ok(has('θ='+(theta*180/Math.PI).toFixed(1)+'°')&&has('Q/m='+(side<0?s.solidHeatSpecific:s.slottedHeatSpecific).toFixed(3)+' J/kg'),'actual pendulum values');
    const tl={x:b.x-.22*L*ppm,y:b.y-.15*L*ppm};assert.ok(rects.some(p=>p.color==='gradient'&&samePoint(p.a,tl)),'actual copper plate anchor '+side);
  }proof.rods=rods;
 }
 return {proof,state:s,viewport:v};
}

const report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'},site=await startDistServer();
const browser=await launchBrowser();
const cfg=mode.endsWith('phone')?{width:390,height:844}:{width:1440,height:900};
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const pose=v=>({scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY});
const closePose=(a,b)=>Object.keys(a).every(k=>Math.abs(a[k]-b[k])<.05);
async function open(page,model,preset){
 await page.goto(site.origin+'/PhysForge/?model='+model+(preset?'&preset='+preset:''),{waitUntil:'networkidle'});
 await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
 if(preset)await selectPreset(page,preset,true);
 await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);
 await settle(page);
}
const read=page=>page.evaluate(()=>window.__q02Paint());
async function photo(page,row,tag){const file=row.model+'-'+(row.preset||'deck')+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});}
async function hidePanel(page){if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle(page);}
async function runCase(model,preset,task){
 const row={model,preset,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
 const context=await browser.newContext({viewport:cfg,deviceScaleFactor:cfg.width===390?2:1,locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(install);
 const page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});
 try{await task(page,row);row.status='PASS_SCOPED';}
 catch(e){row.errors.push(String(e.stack||e));await photo(page,row,'HOLD').catch(()=>{});}
 finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
}
try{
 for(const [model,ids] of Object.entries(groups)){
 if(mode.startsWith('camera')){
 for(const preset of ids)await runCase(model,preset,async(page,row)=>{
 await open(page,model,preset);await hidePanel(page);
 const first=await read(page);row.checks.push({tag:'initial',...check(first)});await photo(page,row,'initial');
 const cv=page.getByTestId('simulation-canvas'),r=await cv.boundingBox();
 // Choose an actual unobstructed background point (not a draggable physical handle).
 let point=null;
 for(const [fx,fy] of [[.2,.3],[.75,.25],[.15,.45],[.6,.25],[.25,.6],[.7,.55]]){
   const x=r.x+r.width*fx,y=r.y+r.height*fy;
   if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='simulation-canvas',{x,y}))continue;
   await page.mouse.move(x,y);await settle(page);
   if(await cv.evaluate(c=>c.style.cursor)==='grab'){point={x,y};break;}
 }
 assert.ok(point,'no actual pan hit target');
 await page.mouse.down();await page.mouse.move(point.x+24,point.y+18,{steps:5});await page.mouse.up();await settle(page);
 const moved=await read(page);assert.deepEqual(moved.s,first.s,'pan mutated physics');
 assert.ok(Math.abs(moved.v.offsetX-first.v.offsetX-24)<1.5&&Math.abs(moved.v.offsetY-first.v.offsetY-18)<1.5,JSON.stringify({before:pose(first.v),after:pose(moved.v)}));
 row.checks.push({tag:'pan',...check(moved)});await photo(page,row,'pan');
 await page.mouse.move(point.x+24,point.y+18);await page.mouse.wheel(0,-100);await settle(page);
 const zoom=await read(page);assert.deepEqual(zoom.s,first.s);assert.ok(zoom.v.scale>moved.v.scale*1.05,'wheel did not zoom');
 row.checks.push({tag:'zoom',...check(zoom)});await photo(page,row,'zoom');
 // Actual play/step may change physics but may not seize manually owned camera.
 const step=page.getByTestId('btn-step');if(await step.isVisible())await step.click();else await page.getByRole('button',{name:'单步',exact:true}).click();
 await page.waitForFunction(()=>window.__q02Paint?.()?.s.t>0);await settle(page);
 const advanced=await read(page);assert.ok(closePose(pose(advanced.v),pose(zoom.v)),'manual camera seized on advance');
 row.checks.push({tag:'step',...check(advanced)});await photo(page,row,'step');
 await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);await settle(page);
 const resetPhysics=await read(page);assert.deepEqual(resetPhysics.s,first.s);
 await page.getByTestId('btn-reset-view').click();await settle(page);const reset=await read(page);
 assert.deepEqual(reset.s,first.s);assert.ok(closePose(pose(reset.v),pose(first.v)),JSON.stringify({initial:pose(first.v),restored:pose(reset.v)}));
 row.checks.push({tag:'reset-view',...check(reset)});await photo(page,row,'reset-view');
 });
 }else{
 await runCase(model,null,async(page,row)=>{
 await open(page,model,ids[0]);
 const menu=page.getByTestId('preset-select');const options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>({id:e.value,title:e.textContent.trim()})));
 assert.ok(options.length>=ids.length&&ids.every(id=>options.some(o=>o.id===id)),'actual preset inventory missing assigned ids');
 const expected={};
 for(const option of options){await selectPreset(page,option.id,true);await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);await settle(page);expected[option.id]=(await read(page)).s;}
 await hidePanel(page);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
 const hud=page.getByTestId('story-hud');await hud.waitFor();
 const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
 await page.getByTestId('story-progress').waitFor({state:'visible'});
 await beats.first().waitFor({state:'visible'});
 assert.equal(await beats.count(),options.length,'stock Story must expose all presets');
 row.inventory=options;
 for(let i=0;i<options.length;i++){
  const option=options[i];await beats.nth(i).click();
  await page.waitForFunction(({i,n,state})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(state),{i,n:options.length,state:expected[option.id]});
  await settle(page);const f=await read(page);assert.deepEqual(f.s,expected[option.id]);
  assert.ok((await page.getByTestId('story-caption').textContent())?.trim(),'missing caption');
  const result=check(f);const geom=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
   return {canvas:r.toJSON(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length)return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,...q.toJSON()}]:[];})};
  });
  row.checks.push({tag:option.id,...result,geom,caption:await page.getByTestId('story-caption').textContent()});await photo(page,row,'beat-'+i);
 }
 // Verify actual back navigation, not just a screenshot sequence.
 await beats.first().click();await page.waitForFunction(state=>JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(state),expected[options[0].id]);await settle(page);
 await photo(page,row,'return-first');await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
 row.returned=true;
 });
 }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.equal(report.rows.length,mode.startsWith('camera')?15:2);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({model:r.model,preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
