import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/final-chat01-e01-interactions-r3-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'c2154c33b340c8a82c5fe71399317066931ee84e');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||p==='.github/workflows/v4-final-chat01-e01-r3.yml'||p==='.github/workflows/v4-final-chat01-e01-complement.yml'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
assert.equal(source,process.env.GITHUB_SHA);
fs.mkdirSync(out,{recursive:true});
const groups={'em-electrostatic-field':['equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential','deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral']};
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
 const model='em-electrostatic-field',ids=groups[model];
 if(mode==='layers'){
  for(const preset of ids)await runCase(model,preset,async(page,row)=>{
   await open(page,model,preset);
   const panel=page.getByTestId('right-control-panel');
   if(!await panel.isVisible())await page.getByTestId('rail-btn-parameters').click();
   const detail=panel.locator('details').filter({hasText:'图层'});
   if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
   await settle(page);
   const initial=await read(page),cv=page.getByTestId('simulation-canvas');
   const labels=['电场线及电场方向','试探粒子及轨迹'];
   if(initial.s.mode==='dipole-point-charges')labels.push('等势线（虚线）','电势剖面（坐标见图）');
   if(initial.s.mode==='uniform-three-point'&&initial.s.constructionDefined===1)labels.push('等势线（虚线）');
   for(const label of labels){
    const box=panel.getByRole('checkbox',{name:label,exact:true});await box.scrollIntoViewIfNeeded();assert.ok(await box.isChecked());
    await page.mouse.move(10,10);await settle(page);const before=await cv.evaluate(e=>e.toDataURL());
    await box.uncheck();await page.mouse.move(10,10);await settle(page);const hidden=await cv.evaluate(e=>e.toDataURL());
    assert.deepEqual((await read(page)).s,initial.s);assert.notEqual(hidden,before,label+' did not change actual raster');
    await box.check();await page.mouse.move(10,10);await settle(page);const restored=await cv.evaluate(e=>e.toDataURL());
    assert.deepEqual((await read(page)).s,initial.s);assert.equal(restored,before,label+' did not restore original raster');
    row.checks.push({label,before:hash(before),hidden:hash(hidden),restored:hash(restored)});
   }
   await hidePanel(page);await photo(page,row,'layers-restored');assert.deepEqual((await read(page)).s,initial.s);
  });
 }else{
  await runCase(model,'equal-same-sign-charges',async(page,row)=>{
   await open(page,model,row.preset);await hidePanel(page);
   const first=await read(page),cv=page.getByTestId('simulation-canvas'),r=await cv.boundingBox();
   row.checks.push({tag:'initial',...check(first)});await photo(page,row,'initial');
   let point=null;for(const [fx,fy] of [[.15,.12],[.75,.15],[.15,.45],[.6,.25],[.25,.6],[.7,.55]]){
    const x=r.x+r.width*fx,y=r.y+r.height*fy;
    if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='simulation-canvas',{x,y}))continue;
    await page.mouse.move(x,y);await settle(page);if(await cv.evaluate(c=>c.style.cursor)==='grab'){point={x,y};break;}
   }
   assert.ok(point,'no actual pan hit target');
   await page.mouse.down();await page.mouse.move(point.x+20,point.y+14,{steps:5});await page.mouse.up();await settle(page);
   const moved=await read(page);assert.deepEqual(moved.s,first.s);assert.ok(Math.abs(moved.v.offsetX-first.v.offsetX-20)<1.5&&Math.abs(moved.v.offsetY-first.v.offsetY-14)<1.5);
   await page.mouse.wheel(0,-100);await settle(page);const zoom=await read(page);assert.ok(zoom.v.scale>moved.v.scale*1.05);assert.deepEqual(zoom.s,first.s);await photo(page,row,'manual-zoom');
   const step=page.getByTestId('btn-step');if(await step.isVisible())await step.click();else await page.getByRole('button',{name:'单步',exact:true}).click();
   await page.waitForFunction(()=>window.__e01Paint?.()?.s.t>0);await settle(page);const advanced=await read(page);
   assert.ok(closePose(pose(advanced.v),pose(zoom.v)),'automatic fit stole manual ownership');await photo(page,row,'manual-step');
   await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);
   await page.getByTestId('btn-reset-view').click();await settle(page);const reset=await read(page);assert.deepEqual(reset.s,first.s);assert.ok(closePose(pose(reset.v),pose(first.v)),'reset did not restore automatic camera');await photo(page,row,'reset-view');
   row.checks.push({tag:'manual',first:pose(first.v),moved:pose(moved.v),zoom:pose(zoom.v),advanced:pose(advanced.v),reset:pose(reset.v)});
  });
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.equal(report.rows.length,mode==='layers'?8:1);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
