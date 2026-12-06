import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],root='apps/web/dist',out='artifacts/final-chat01-e01-complement-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
assert.equal(source,process.env.GITHUB_SHA);
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,'c2154c33b340c8a82c5fe71399317066931ee84e');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||['.github/workflows/v4-final-chat01-e01-r3.yml','.github/workflows/v4-final-chat01-e01-complement.yml'].includes(p)));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const tube=['deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral'];
const nontube=['equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential'];
const ids=['mid','large'].includes(mode)?[nontube[0],...tube]:tube;
const cfg=mode==='phone'?{width:390,height:844}:mode==='compact'?{width:1024,height:571}:mode==='mid'?{width:1280,height:720}:mode==='desktop'?{width:1920,height:1080}:mode==='large'?{width:2560,height:1440}:{width:3840,height:2160};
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
const read=page=>page.evaluate(()=>window.__e01Paint());
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const model='em-electrostatic-field',report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'};
const site=await startDistServer(),browser=await launchBrowser();
function check(f){
 const {s,v,paths,texts}=f,{ppm,xy}=coords(v),fills=paths.filter(p=>p.op==='fill'),strokes=paths.filter(p=>p.op==='stroke');
 const arc=(p,x,y)=>p.points.some(a=>a.op==='arc'&&same(a,xy(x,y)));
 const line=(p,a,b)=>p.points.length===2&&same(p.points[0],a)&&same(p.points[1],b);
 const particle=fills.find(p=>['#4ade80','#166534'].includes(p.color)&&arc(p,s.px,s.py));
 assert.ok(particle,'actual trial-particle center mismatch '+JSON.stringify({state:s,expected:xy(s.px,s.py)}));
 const proof={particle:particle.points.find(p=>p.op==='arc'),ppm};
 if(s.mode!=='deflection-tube'){
  // Read the commands actually issued by the live Canvas, not the IR.
  const contours=strokes.filter(p=>p.dash.length===2&&p.dash[0]===5&&p.dash[1]===4);
  if(s.mode==='uniform-three-point'&&s.Ex===0&&s.Ey===0){
   assert.equal(contours.length,0,'zero field must not invent equipotentials');
  }else{
   assert.ok(contours.length>0,'missing continuous equipotential paint');
   const runs=contours.flatMap(p=>{const lengths=[];let n=0;for(const q of p.points){if(q.op==='moveTo'){if(n)lengths.push(n);n=1;}else if(q.op==='lineTo')n++;}if(n)lengths.push(n);return lengths;});
   assert.ok(runs.some(n=>n>10),'dash phase still restarts on short samples');
   assert.ok(runs.every(n=>n>=2),'empty contour subpath');
   proof.continuousContours={paths:contours.length,subpaths:runs.length,longestPoints:Math.max(...runs),dash:[5,4]};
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
async function capture(page,row,tag,requireFit=true){
 await settle(page);const f=await read(page),c=check(f);const canvas=page.getByTestId('simulation-canvas');
 const rect=await canvas.boundingBox();const filename=row.preset+'-'+tag+'.png';
 row.images.push({file:filename,sha256:hash(await page.screenshot({path:out+'/'+filename,animations:'disabled'}))});
 if(f.s.mode==='deflection-tube'&&requireFit){
  const {xy,ppm}=coords(f.v);const points=[xy(-1.6,0),xy(2.7,0),xy(-1,1),xy(1,1),xy(-1,-1),xy(1,-1),xy(f.s.px,f.s.py)];
  const body={left:rect.x+Math.min(...points.map(p=>p.x))-3,right:rect.x+Math.max(...points.map(p=>p.x))+3,top:rect.y+Math.min(...points.map(p=>p.y))-3,bottom:rect.y+Math.max(...points.map(p=>p.y))+3};
  const masks=await page.evaluate(()=>['right-control-panel','floating-scope-dock','stage-tool-dock','fullscreen-title','fullscreen-formula','fullscreen-controls'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,...q.toJSON()}]:[];}));
  assert.ok(body.left>=rect.x-1&&body.right<=rect.x+rect.width+1&&body.top>=rect.y-1&&body.bottom<=rect.y+rect.height+1,'body clipped '+JSON.stringify({body,rect}));
  for(const m of masks)assert.ok(body.right<=m.left+1||body.left>=m.right-1||body.bottom<=m.top+1||body.top>=m.bottom-1,'body occluded '+JSON.stringify({body,m}));
  // Read the actual colored horizontal stroke from the backing raster, not only its nominal width.
  const raster=await canvas.evaluate((cv,{a,b})=>{
    const r=cv.getBoundingClientRect(),sx=cv.width/r.width,sy=cv.height/r.height,ctx=cv.getContext('2d');
    const x=Math.max(0,Math.floor((a.x-4)*sx)),y=Math.max(0,Math.floor((a.y-2)*sy)),w=Math.min(cv.width-x,Math.ceil((b.x-a.x+8)*sx)),h=Math.min(cv.height-y,Math.ceil(4*sy));
    const p=ctx.getImageData(x,y,w,h).data,colors=[[56,189,248],[3,105,161],[251,191,36],[146,64,14]];
    let longest=0;for(let yy=0;yy<h;yy++){let run=0;for(let xx=0;xx<w;xx++){const i=(yy*w+xx)*4;const hit=colors.some(c=>Math.abs(c[0]-p[i])<6&&Math.abs(c[1]-p[i+1])<6&&Math.abs(c[2]-p[i+2])<6);run=hit?run+1:0;longest=Math.max(longest,run);}}
    return longest/sx;
  },{a:xy(-1,1),b:xy(1,1)});
  assert.ok(raster>=2*ppm-4&&raster<=2*ppm+8,'actual plate raster not matching world width '+JSON.stringify({raster,expected:2*ppm}));
  if(mode==='phone')assert.ok(raster>=(tag.includes('classroom')?150:137),'phone plate must exceed measured old size '+raster);
  c.body=body;c.masks=masks;c.rasterWidth=raster;
 }
 // Verify critical actual glyphs, physical marker centers, and host masks for
 // non-tube fields too. Field/contour boundaries themselves may intentionally
 // extend outside the camera; source/particle/constructed points may not.
 const masks=await page.evaluate(()=>['right-control-panel','floating-scope-dock','stage-tool-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,...q.toJSON()}]:[];}));
 const bounds=(a,b)=>({left:rect.x+Math.min(a.x,b.x),right:rect.x+Math.max(a.x,b.x),top:rect.y+Math.min(a.y,b.y),bottom:rect.y+Math.max(a.y,b.y)});
 const overlaps=(a,b)=>a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1;
 const safe=(a)=>a.left>=rect.x-1&&a.right<=rect.x+rect.width+1&&a.top>=rect.y-1&&a.bottom<=rect.y+rect.height+1&&!masks.some(b=>overlaps(a,b));
 const labels=f.texts.filter(x=>/^(q[₁₂]=|[ABC]\(|E = |[+−] 极板)/.test(x.text));
 const issues=[];
 for(const l of labels){const b=bounds(l.a,l.b);if(!safe(b))issues.push({type:'actual label clip or chrome',text:l.text,b});}
 for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlaps(bounds(labels[i].a,labels[i].b),bounds(labels[j].a,labels[j].b)))issues.push({type:'actual labels overlap',a:labels[i],b:labels[j]});
 const {xy}=coords(f.v);
 const points=f.s.mode==='dipole-point-charges'?[xy(-1.2,0),xy(1.2,0)]:f.s.mode==='uniform-three-point'?[xy(-1.4,-.9),xy(.2,1.1),xy(1.5,-.7)]:[];
 const particle=c.proof.particle;points.push({x:particle.x,y:particle.y});
 for(const p of points){const b=bounds({x:p.x-3,y:p.y-3},{x:p.x+3,y:p.y+3});if(!safe(b))issues.push({type:'actual marker obscured',p,b});}
 c.labels=labels;c.labelIssues=issues;c.hostMasks=masks;
 row.checks.push({tag,...c});assert.deepEqual(issues,[],'critical actual ink overlap or clipping');return f;
}
try{
 for(const preset of ids){
  const row={preset,status:'HOLD',checks:[],images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block'});
  await ctx.addInitScript(install);const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});
  try{
   await page.goto(site.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
   await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,preset,true);await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);
   if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
   await settle(page);const initial=(await read(page)).s;
   for(const theme of ['chalkboard','projector']){
    if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
    const a=await capture(page,row,theme+'-workbench');assert.deepEqual(a.s,initial);
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();await settle(page);
    const b=await capture(page,row,theme+'-classroom');assert.deepEqual(b.s,initial);
    await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);assert.deepEqual((await read(page)).s,initial);
   }
   if(mode==='phone'){
    const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
    await play.click();const contact=preset==='deflection-plate-contact';
    await page.waitForFunction(contact=>{const s=window.__e01Paint?.()?.s;return contact?s?.terminal===1:s?.t>=.42;},contact);
    if(!contact)await play.click();await settle(page);
    await capture(page,row,'late-workbench',false);const late=(await read(page)).s;
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();
    await capture(page,row,'late-classroom',false);assert.deepEqual((await read(page)).s,late);
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);assert.deepEqual((await read(page)).s,initial);
   }
   if(tube.includes(preset)){
    const step=page.getByTestId('btn-step');if(await step.isVisible())await step.click();else await page.getByRole('button',{name:'单步',exact:true}).click();
    await page.waitForFunction(()=>window.__e01Paint?.()?.s.t>0);await capture(page,row,'step',false);
    await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__e01Paint?.()?.s.t===0);await settle(page);assert.deepEqual((await read(page)).s,initial);
   }
   row.status='PASS_SCOPED';
  }catch(e){row.errors.push(String(e.stack||e));const file=preset+'-HOLD.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file}))});}
  finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 assert.equal(report.rows.length,ids.length);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
