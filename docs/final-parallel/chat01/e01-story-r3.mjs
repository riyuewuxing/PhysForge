import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/final-chat01-e01-story-r3-'+mode.replace(':','-');
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'c2154c33b340c8a82c5fe71399317066931ee84e');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||p==='.github/workflows/v4-final-chat01-e01-r3.yml'),'only audit changes may reuse product dist');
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
 if(s.mode!=='deflection-tube'){
  const contours=strokes.filter(p=>p.dash.length===2&&p.dash[0]===5&&p.dash[1]===4);
  if(s.mode==='uniform-three-point'&&s.Ex===0&&s.Ey===0)assert.equal(contours.length,0,'zero field must not invent contour');
  else{
   assert.ok(contours.length>0,'missing continuous equipotential paint');
   const runs=contours.flatMap(p=>{const a=[];let n=0;for(const q of p.points){if(q.op==='moveTo'){if(n)a.push(n);n=1;}else if(q.op==='lineTo')n++;}if(n)a.push(n);return a;});
   assert.ok(runs.some(n=>n>10)&&runs.every(n=>n>=2),'short dash subpaths');
   proof.continuousContours={paths:contours.length,longestPoints:Math.max(...runs)};
  }
 }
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
 
 if(s.mode==='uniform-three-point'){
   const labels=f.texts.filter(t=>/^(?:[ABCD] ?\(|E = )/.test(t.text));
   const markers=[proof.particle,...[[-1.4,-.9],[.2,1.1],[1.5,-.7]].map(([x,y])=>({...xy(x,y),r:Math.max(3,ppm*.025)}))];
   if(s.constructionDefined===1)markers.push({...xy(s.constructionEndX,s.constructionEndY),r:3});
   const overlap=(g,p)=>Math.max(g.a.x,g.b.x)>p.x-p.r+1&&Math.min(g.a.x,g.b.x)<p.x+p.r-1&&Math.max(g.a.y,g.b.y)>p.y-p.r+1&&Math.min(g.a.y,g.b.y)<p.y+p.r-1;
   assert.equal(labels.filter(t=>/^[ABC]\(/.test(t.text)).length,3,'missing point captions');
   assert.ok(labels.some(t=>t.text.startsWith('E = ')),'missing field caption');
   for(const g of labels)for(const p of markers)assert.ok(!overlap(g,p),'caption overlaps physical marker '+JSON.stringify({g,p,s}));
   if(Math.hypot(s.Ex,s.Ey)>1e-8){
     const end=xy(1.1*s.Ex/Math.hypot(s.Ex,s.Ey),1.1*s.Ey/Math.hypot(s.Ex,s.Ey)),start=xy(0,0);
     const shaft=strokes.find(p=>line(p,start,end));assert.ok(shaft,'missing true field-vector shaft');
     const e=labels.find(t=>t.text.startsWith('E = '));assert.ok(e);
     const n=Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/2);
     for(let i=0;i<=n;i++){const p={x:start.x+(end.x-start.x)*i/n,y:start.y+(end.y-start.y)*i/n,r:1.5};assert.ok(!overlap(e,p),'field-vector shaft intersects caption '+JSON.stringify({e,p}));}
   }
   proof.uniformMarkerClearance={labels,markers};
 }

 return {proof,state:s,viewport:v};
}
const report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'},site=await startDistServer();
const browser=await launchBrowser();
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const [size,theme]=mode.split(':');const cfg=sizes[size];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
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
 for(const [model,ids] of Object.entries(groups))await runCase(model,null,async(page,row)=>{
  await open(page,model,ids[0]);
  if(await page.locator('html').getAttribute('data-theme')!==theme){
   await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
   await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  }
  const menu=page.getByTestId('preset-select');const options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>({id:e.value,title:e.textContent.trim()})));
  assert.ok(options.length===9&&ids.every(id=>options.some(o=>o.id===id)),'actual preset inventory missing assigned ids');
  const expected={};
  for(const option of options.filter(o=>ids.includes(o.id))){
   await selectPreset(page,option.id,true);await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);expected[option.id]=(await read(page)).s;
  }
  await hidePanel(page);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
  const hud=page.getByTestId('story-hud');await hud.waitFor();
  const beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
  await page.getByTestId('story-progress').waitFor({state:'visible'});
  await beats.first().waitFor({state:'visible'});assert.equal(await beats.count(),options.length);
  row.inventory=options.filter(o=>ids.includes(o.id));
  const issues=[];
  for(let i=0;i<options.length;i++){
   const option=options[i];if(!ids.includes(option.id))continue;
   await beats.nth(i).click();
   await page.waitForFunction(({i,n,state})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.stringify(window.__e01Paint?.()?.s)===JSON.stringify(state),{i,n:options.length,state:expected[option.id]});
   await settle(page);const f=await read(page);assert.deepEqual(f.s,expected[option.id]);
   const caption=(await page.getByTestId('story-caption').textContent())?.trim();assert.ok(caption,'missing caption');
   const result=check(f);
   if(f.s.mode==='deflection-tube'&&f.v.width>500)assert.ok(result.proof.plateWidth>=.24*Math.min(f.v.width,f.v.height)*2*.85*1.20,'stock Story tube still undersized '+result.proof.plateWidth);
   const geom=await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
    return {canvas:r.toJSON(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,...q.toJSON()}]:[];})};
   });
   const rect=geom.canvas,overlap=(a,b)=>a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1;
   const bounds=(a,b)=>({left:rect.x+Math.min(a.x,b.x),right:rect.x+Math.max(a.x,b.x),top:rect.y+Math.min(a.y,b.y),bottom:rect.y+Math.max(a.y,b.y)});
   const safe=b=>b.left>=rect.x-1&&b.right<=rect.right+1&&b.top>=rect.y-1&&b.bottom<=rect.bottom+1&&!geom.masks.some(m=>overlap(b,m));
   const {xy}=coords(f.v),critical=f.s.mode==='dipole-point-charges'?[xy(-1.2,0),xy(1.2,0)]:f.s.mode==='uniform-three-point'?[xy(-1.4,-.9),xy(.2,1.1),xy(1.5,-.7)]:[xy(-1,1),xy(1,1),xy(-1,-1),xy(1,-1)];
   critical.push(result.proof.particle);
   const glyphs=f.texts.filter(t=>/^(q[₁₂]=|[ABC]\(|E = |[+−] 极板)/.test(t.text));const local=[];
   for(const p of critical){const b=bounds({x:p.x-3,y:p.y-3},{x:p.x+3,y:p.y+3});if(!safe(b))local.push({type:'critical marker',b});}
   for(const g of glyphs){const b=bounds(g.a,g.b);if(!safe(b))local.push({type:'glyph',text:g.text,b});}
   for(let j=0;j<glyphs.length;j++)for(let k=j+1;k<glyphs.length;k++)if(overlap(bounds(glyphs[j].a,glyphs[j].b),bounds(glyphs[k].a,glyphs[k].b)))local.push({type:'glyph overlap',a:glyphs[j].text,b:glyphs[k].text});
   row.checks.push({tag:option.id,...result,geom,caption,glyphs,issues:local});await photo(page,row,'beat-'+i);
   if(local.length)issues.push({preset:option.id,issues:local});
  }
  const first=options.findIndex(o=>ids.includes(o.id));await beats.nth(first).click();
  await page.waitForFunction(state=>JSON.stringify(window.__e01Paint?.()?.s)===JSON.stringify(state),expected[options[first].id]);await settle(page);
  await photo(page,row,'return-first-assigned');await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
  row.returned=true;assert.equal(row.checks.length,8);assert.deepEqual(issues,[],'actual Story visibility issues');
 });
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.equal(report.rows.length,1);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({model:r.model,preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
