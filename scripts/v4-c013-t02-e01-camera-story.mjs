import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/c013-t02-e01-interaction-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'4b28ed3a13ae34f7dc28e815db209a9494741ab7');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('scripts/')||p.startsWith('.github/workflows/')||p==='apps/singlefile-exporter/src/SingleFileApp.tsx'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
assert.equal(build.distSha256,'6f42fd50192ca4f26551cd512a8208cf2d10e44eec67d180e8ff2957d1776bed');
assert.equal(git('merge-base',source,'4b28ed3a13ae34f7dc28e815db209a9494741ab7'),'4b28ed3a13ae34f7dc28e815db209a9494741ab7');
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(git('diff','--name-only','4b28ed3a13ae34f7dc28e815db209a9494741ab7',source).split('\n').filter(Boolean).every(p=>p==='scripts/v4-c013-t02-e01-camera-story.mjs'||(p==='.github/workflows/v4-c013-t02-e01-camera-story.yml'||p==='.github/workflows/v4-c013-t02-e01-camera-story.yml')));
fs.mkdirSync(out,{recursive:true});
const groups={'em-electrostatic-field':['deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral']};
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
 window.__e01Paint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset.electroRendered||'null'),v=JSON.parse(c?.dataset.electroView||'null'),f=c&&frames.get(c.canvas??c);return s&&v&&f?{s,v,...f}:null};
}

const near=(a,b,tol=1.5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
const same=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
const coords=v=>{const ppm=.24*Math.min(v.width,v.height)*v.scale;return {ppm,xy:(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm})};};
function check(f){
 const {s,v,paths,texts}=f,{ppm,xy}=coords(v),fills=paths.filter(p=>p.op==='fill'),strokes=paths.filter(p=>p.op==='stroke');
 const arc=(p,x,y)=>p.points.some(a=>a.op==='arc'&&same(a,xy(x,y)));
 const line=(p,a,b)=>p.points.length===2&&same(p.points[0],a)&&same(p.points[1],b);
 const particle=fills.find(p=>['#4ade80','#166534'].includes(p.color)&&arc(p,s.px,s.py));
 assert.ok(particle,'actual trial-particle center mismatch '+JSON.stringify({state:s,expected:xy(s.px,s.py)}));
 const proof={particle:particle.points.find(p=>p.op==='arc'),ppm};
 if(s.mode==='deflection-tube'){
  const sign=Math.sign(s.uDeflectV),plates=[];
  for(const y of [-1,1]){
   const color=y===sign?['#38bdf8','#0369a1']:y===-sign?['#fbbf24','#92400e']:['#94a3b8','#64748b'];
   const plate=strokes.find(p=>color.includes(p.color)&&line(p,xy(-1,y),xy(1,y)));
   assert.ok(plate,'actual plate stroke/sign '+y);plates.push(plate);
  }
  assert.ok(strokes.some(p=>line(p,xy(-1.6,0),xy(2.7,0))),'actual axis endpoints missing');
  assert.ok(texts.some(x=>x.text.includes('− 极板'))&&texts.some(x=>x.text.includes('+ 极板')),'actual signed plate labels');
  proof.plates=plates;proof.plateWidth=2*ppm;proof.axis=[xy(-1.6,0),xy(2.7,0)];
 }else if(s.mode==='dipole-point-charges'){
  for(const [x,q] of [[-1.2,s.q1MicroC],[1.2,s.q2MicroC]]){
    const colors=q>0?['#be123c','#fb7185']:['#0369a1','#38bdf8'];
    assert.ok(fills.some(p=>colors.includes(p.color)&&arc(p,x,0)),'actual source charge center/sign');
  }
 }else{
   for(const [x,y] of [[-1.4,-.9],[.2,1.1],[1.5,-.7]])assert.ok(fills.some(p=>['#0f172a','#e2e8f0'].includes(p.color)&&arc(p,x,y)),'actual three point position');
   if(s.constructionDefined===1)assert.ok(strokes.some(p=>line(p,xy(s.constructionStartX,s.constructionStartY),xy(s.constructionEndX,s.constructionEndY))),'actual equipotential construction mismatch');
   else assert.ok(texts.some(t=>t.text.includes('全平面等势')),'zero-field caption missing');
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
 await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);
 await settle(page);
}
const read=page=>page.evaluate(()=>window.__e01Paint());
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
 await page.waitForFunction(()=>window.__e01Paint?.()?.s.t>0);await settle(page);
 const advanced=await read(page);assert.ok(closePose(pose(advanced.v),pose(zoom.v)),'manual camera seized on advance');
 row.checks.push({tag:'step',...check(advanced)});await photo(page,row,'step');
 await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);
 const resetPhysics=await read(page);assert.deepEqual(resetPhysics.s,first.s);
 await page.getByTestId('btn-reset-view').click();await settle(page);const reset=await read(page);
 assert.deepEqual(reset.s,first.s);assert.ok(closePose(pose(reset.v),pose(first.v)),JSON.stringify({initial:pose(first.v),restored:pose(reset.v)}));
 row.checks.push({tag:'reset-view',...check(reset)});await photo(page,row,'reset-view');
 });
 }else{
 await runCase(model,null,async(page,row)=>{
 await open(page,model,ids[0]);
 const menu=page.getByTestId('preset-select');const options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>({id:e.value,title:e.textContent.trim()})));
 assert.ok(options.length===9&&ids.every(id=>options.some(o=>o.id===id)),'actual preset inventory missing assigned ids');
 const expected={};
 for(const option of options){await selectPreset(page,option.id,true);await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);expected[option.id]=(await read(page)).s;}
 await hidePanel(page);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
 const hud=page.getByTestId('story-hud');await hud.waitFor();
 const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
 await page.getByTestId('story-progress').waitFor({state:'visible'});
 await beats.first().waitFor({state:'visible'});
 assert.equal(await beats.count(),options.length,'stock Story must expose all presets');
 row.inventory=options;
 for(let i=0;i<options.length;i++){
  const option=options[i];await beats.nth(i).click();
  await page.waitForFunction(({i,n,state})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.stringify(window.__e01Paint?.()?.s)===JSON.stringify(state),{i,n:options.length,state:expected[option.id]});
  await settle(page);const f=await read(page);assert.deepEqual(f.s,expected[option.id]);
  assert.ok((await page.getByTestId('story-caption').textContent())?.trim(),'missing caption');
  const result=check(f);const geom=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
   return {canvas:r.toJSON(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length)return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,...q.toJSON()}]:[];})};
  });
  row.checks.push({tag:option.id,...result,geom,caption:await page.getByTestId('story-caption').textContent()});await photo(page,row,'beat-'+i);
 }
 // Verify actual back navigation, not just a screenshot sequence.
 await beats.first().click();await page.waitForFunction(state=>JSON.stringify(window.__e01Paint?.()?.s)===JSON.stringify(state),expected[options[0].id]);await settle(page);
 await photo(page,row,'return-first');await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
 row.returned=true;
 });
 }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.equal(report.rows.length,mode.startsWith('camera')?4:1);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({model:r.model,preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
