import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/c014-t03-e06-stock-story-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,source);
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('scripts/')||p.startsWith('.github/workflows/')||p==='apps/singlefile-exporter/src/SingleFileApp.tsx'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));

assert.equal(git('merge-base',source,'c818a0f17eb9f834f91442ebc2c3f42b1a29f265'),'c818a0f17eb9f834f91442ebc2c3f42b1a29f265');
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(git('diff','--name-only','c818a0f17eb9f834f91442ebc2c3f42b1a29f265',source).split('\n').filter(Boolean).every(p=>p==='scripts/v4-c014-t03-e06-stock-story.mjs'||p==='.github/workflows/v4-c014-t03-e06-stock-story.yml'||p==='apps/web/src/components/SimulationStage.tsx'||p==='simulations/em-eddy-vortex-field/plugin.ts'||p==='simulations/em-eddy-vortex-field/c014-confined-fit.test.ts'||p==='scripts/v4-c014-t03-e06-damping-offline.mjs'||p==='.github/workflows/v4-c014-t03-e06-damping-offline.yml'));
fs.mkdirSync(out,{recursive:true});
const groups={'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping']};
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,fn)=>{const original=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(original,this,args)}};
 const map=(c,x,y)=>{const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*b.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3){frames.set(c.canvas,{paths:[],texts:[],rects:[]});return}const f=frames.get(c.canvas);if(f)f.rects.push({a:map(c,x,y),b:map(c,x+w,y+h),color:typeof c.fillStyle==='string'?c.fillStyle:'gradient'})});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('arc',(c,[x,y,r,a,z])=>{const p=map(c,x,y),q=map(c,x+r,y);paths.get(c)?.push({op:'arc',...p,r:Math.hypot(q.x-p.x,q.y-p.y),a,z})});
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,width:c.lineWidth,dash:c.getLineDash(),points:p.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),font:c.font,a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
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
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};assert.ok(sizes[mode]);const [width,height]=sizes[mode],cfg={width,height};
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

const overlap=(a,b,pad=0)=>a.left<b.right-pad&&a.right>b.left+pad&&a.top<b.bottom-pad&&a.bottom>b.top+pad;
async function theme(page,name){
 if(await page.locator('html').getAttribute('data-theme')===name)return;
 await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
 await page.waitForFunction(t=>document.documentElement.dataset.theme===t,name);
 if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
}
async function capture(page,row,tag,expected){
 await settle(page);
 const f=await read(page);await photo(page,row,tag);
 const rec={tag,issues:[]};row.checks.push(rec);
 try{
  assert.deepEqual(f.s,expected,'actual physical state differs from direct preset');
  Object.assign(rec,check(f));
  const geom=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
   return {canvas:r.toJSON(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const q=e.getBoundingClientRect();return q.width&&q.height?[{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}]:[];})};
  });
  rec.geom=geom;
  const labels=f.texts.map(t=>({text:t.text,font:t.font,left:Math.min(t.a.x,t.b.x),right:Math.max(t.a.x,t.b.x),top:Math.min(t.a.y,t.b.y),bottom:Math.max(t.a.y,t.b.y)}));
  rec.labels=labels;
  const {s:state,v,paths,rects}=f,{xy,ppm}=coords(v),portrait=v.width<=500&&v.height>=1.25*v.width;
  if(state.mode==='eddy-damping-compare'){
   const L=state.pendulumLengthL;
   // Actual line-segment/actual glyph rectangle intersection, not a rod
   // bounding box (which would reject clear diagonal negative space).
   const crosses=(a,b,r,pad)=>{
    const q={left:r.left-pad,right:r.right+pad,top:r.top-pad,bottom:r.bottom+pad};
    let lo=0,hi=1;const dx=b.x-a.x,dy=b.y-a.y;
    for(const [z,w] of [[-dx,a.x-q.left],[dx,q.right-a.x],[-dy,a.y-q.top],[dy,q.bottom-a.y]]){
      if(Math.abs(z)<1e-12){if(w<0)return false;continue;}
      const t=w/z;if(z<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return false;
    }return true;
   };
   for(const rod of rec.proof.rods)for(const t of labels){
     if(crosses(rod.points[0],rod.points[1],t,rod.width/2+1))rec.issues.push({type:'actual-rod-glyph-crossing',text:t.text,rod});
   }

   for(const side of [-1,1]){
    const x=portrait?0:side*1.4*L,y=portrait?(side<0?1.75:-.95)*L:.5*L,c=xy(x,y);
    const arc=paths.find(p=>p.op==='stroke'&&typeof p.color==='string'&&p.color.startsWith('rgba(')&&p.points.some(a=>a.op==='arc'&&samePoint(a,c)&&near(a.r,L*ppm)));
    const actual=arc?.points.find(a=>a.op==='arc');
    assert.ok(actual,'actual thick damping region missing');
    const bottom=actual.y+actual.r+arc.width/2;
    const captions=labels.filter(t=>(t.text.startsWith('等效阻尼极区')||t.text.startsWith('Q/m='))&&Math.abs((t.left+t.right)/2-c.x)<(portrait?v.width/3:.65*L*ppm)&&(!portrait||Math.abs((t.top+t.bottom)/2-bottom)<.65*L*ppm+40));
    assert.equal(captions.length,2,'two actual per-pendulum captions');
    for(const t of captions)if(t.top<bottom+1)rec.issues.push({type:'readout-damping-region',text:t.text,bottom,rect:t});
   }
  }else if(state.bDotRate!==0&&tag.includes('beat')){
   const c=xy(0,0),R=state.cylinderRadiusR;
   const arc=paths.find(p=>p.op==='stroke'&&['#fbbf24','#92400e'].includes(p.color)&&p.points.some(a=>a.op==='arc'&&samePoint(a,c)&&near(a.r,1.65*R*ppm)))?.points.find(a=>a.op==='arc');
   assert.ok(arc,'actual outer induced ring');
   rec.outerDiameter=2*arc.r;rec.outerSpan=rec.outerDiameter/(v.safe?.bottom-v.safe?.top);
   if(mode==='compact'){assert.ok(rec.outerDiameter>=166,'compact actual outer ring smaller than 12% improvement over 148px');}
   const box={left:arc.x-arc.r,right:arc.x+arc.r,top:arc.y-arc.r,bottom:arc.y+arc.r};
   assert.ok(box.left>=0&&box.right<=v.width&&box.top>=0&&box.bottom<=v.height,'actual outer ring clipped');
   for(const m of geom.masks)if(overlap(box,m,2))rec.issues.push({type:'outer-ring-host',mask:m.id,box});
  }else if(state.bDotRate===0&&state.particleRadius<=state.cylinderRadiusR){
   const c=xy(0,0),R=state.cylinderRadiusR;
   const arc=paths.find(p=>p.op==='stroke'&&['#38bdf8','#0369a1'].includes(p.color)&&p.points.some(a=>a.op==='arc'&&samePoint(a,c)&&near(a.r,R*ppm)))?.points.find(a=>a.op==='arc');
   assert.ok(arc,'actual zero-ramp circle missing');
   if(state.particleChargeRatio!==0){
    const baseline={"phone":[134.3434,156.9192,210.6061],"compact":[111.2222,145.4031,200.8639],"hd":[149.378,192.4231,283.8013],"fhd":[239.8337,305.0526,495.6803],"qhd":[330.2592,417.6755,708.8553],"uhd":[511.1706,642.9212,1134.5572]}[mode],i=tag.includes('beat')?2:tag.includes('classroom')?1:0;
    rec.cylinderDiameter=2*arc.r;rec.baselineDiameter=baseline[i];rec.diameterRatio=rec.cylinderDiameter/rec.baselineDiameter;
    assert.ok(rec.diameterRatio>=1.12,'actual cylinder did not grow by 12%: '+JSON.stringify({tag,ratio:rec.diameterRatio}));
    const box={left:arc.x-arc.r,right:arc.x+arc.r,top:arc.y-arc.r,bottom:arc.y+arc.r};
    assert.ok(box.left>=0&&box.right<=v.width&&box.top>=0&&box.bottom<=v.height,'actual cylinder clipped');
    for(const m of geom.masks)if(overlap(box,m,2))rec.issues.push({type:'cylinder-host-bbox-review',box,mask:m.id});
   }

   const captions=labels.filter(t=>t.text.startsWith('dB/dt=')||t.text.startsWith('粒子处 |E|='));
   assert.equal(captions.length,2);
   for(const t of captions)if(t.top<arc.y+arc.r+1)rec.issues.push({type:'readout-cylinder',text:t.text,rect:t});
  }

  for(const t of labels){
   if(t.left< -1||t.right>f.v.width+1||t.top< -1||t.bottom>f.v.height+1)rec.issues.push({type:'glyph-clipped',text:t.text,rect:t});
   for(const m of geom.masks)if(overlap(t,m,1))rec.issues.push({type:'glyph-host',text:t.text,mask:m.id});
  }
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)if(overlap(labels[i],labels[j],1))rec.issues.push({type:'glyph-pair',a:labels[i].text,b:labels[j].text});
  // Primary apparatus only. This does not count unused theoretical world bounds as occlusion.
  const primaryPaths=Object.values(rec.proof).flatMap(v=>Array.isArray(v)?v:v?.points?[v]:[]),boxes=primaryPaths.flatMap(p=>p.points?.length?[{left:Math.min(...p.points.map(q=>q.x-(q.r??0))),right:Math.max(...p.points.map(q=>q.x+(q.r??0))),top:Math.min(...p.points.map(q=>q.y-(q.r??0))),bottom:Math.max(...p.points.map(q=>q.y+(q.r??0)))}]:[]);
  rec.primaryBoxes=boxes;
  for(const b of boxes){if(b.left< -2||b.right>f.v.width+2||b.top< -2||b.bottom>f.v.height+2)rec.issues.push({type:'primary-clipped',b});for(const m of geom.masks)if(overlap(b,m,2))rec.issues.push({type:'primary-host-bbox-review',b,mask:m.id});}
 }catch(e){rec.issues.push({type:'physical-or-observer',error:String(e.stack||e)});}
 return rec;
}
try{
 for(const [model,ids] of Object.entries(groups)){
  for(const id of ids.filter(x=>x.startsWith('eddy-')))await runCase(model,id,async(page,row)=>{
    await open(page,model,id);const initial=(await read(page)).s;await hidePanel(page);
    for(const th of ['chalkboard','projector']){
      await theme(page,th);
      await capture(page,row,th+'-workbench',initial);
      await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();await settle(page);
      await capture(page,row,th+'-classroom',initial);
      await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
    }
    const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
    await play.click();await page.waitForFunction(()=>window.__q02Paint?.()?.s.t>=1.1);await play.click();await settle(page);
    await capture(page,row,'projector-workbench-late',(await read(page)).s);
    assert.ok(row.checks.every(c=>!c.issues.length),'damping direct visual review holds');
  });
  await runCase(model,null,async(page,row)=>{
   await open(page,model,ids[0]);const menu=page.getByTestId('preset-select'),options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>({id:e.value,title:e.textContent.trim()})));
   assert.equal(options.length,ids.length);assert.ok(ids.every(id=>options.some(o=>o.id===id)));
   const expected={};for(const o of options){await selectPreset(page,o.id,true);await settle(page);expected[o.id]=(await read(page)).s;}
   row.inventory=options;await hidePanel(page);
   for(const th of ['chalkboard','projector']){
    await theme(page,th);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
    const hud=page.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
    await page.getByTestId('story-progress').waitFor({state:'visible'});await beats.first().waitFor({state:'visible'});assert.equal(await beats.count(),options.length);
    for(let i=0;i<options.length;i++){const o=options[i];try{
     await beats.nth(i).click();await page.waitForFunction(({i,n,state})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(state),{i,n:options.length,state:expected[o.id]});
     const rec=await capture(page,row,th+'-beat-'+i+'-'+o.id,expected[o.id]);rec.preset=o.id;assert.equal((await read(page)).v.stockStory,true,'exact generated Story camera ownership');rec.caption=await page.getByTestId('story-caption').textContent();assert.ok(rec.caption?.trim());
    }catch(e){row.errors.push(o.id+' '+th+' '+String(e));}}
    if(th==='projector'){
     const i=options.findIndex(o=>o.id==='vortex-zero-ramp');await beats.nth(i).click();await page.waitForFunction(s=>JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(s),expected[options[i].id]);await settle(page);
     const before=await read(page),box=await page.getByTestId('simulation-canvas').boundingBox(),safe=before.v.safe;
     assert.equal(before.v.stockStory,true);const x=box.x+(safe.left+safe.right)/2,y=box.y+(safe.top+safe.bottom)/2;
     assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),{x,y}),'simulation-canvas');
     await page.mouse.move(x,y);await page.mouse.wheel(0,95);await settle(page);const manual=await read(page);
     assert.deepEqual(manual.s,before.s);assert.ok(manual.v.scale<before.v.scale);assert.equal(manual.v.stockStory,false);assert.equal(manual.v.automatic,false);
     await photo(page,row,'manual-zero-ramp');await beats.nth(i+1).click();await page.waitForFunction(s=>JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(s),expected[options[i+1].id]);await settle(page);
     const neighbor=await read(page);assert.equal(neighbor.v.stockStory,false);assert.equal(neighbor.v.automatic,false);row.manual={before:before.v,manual:manual.v,neighbor:neighbor.v};await photo(page,row,'manual-neighbor');
    }
    await beats.first().click();await page.waitForFunction(s=>JSON.stringify(window.__q02Paint?.()?.s)===JSON.stringify(s),expected[options[0].id]);await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
   }
   row.returned=true;assert.deepEqual(row.errors,[]);assert.ok(row.checks.every(c=>!c.issues.length),'Story visual review holds');
  });
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.equal(report.rows.length,3);
 assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({model:r.model,preset:r.preset,errors:r.errors}))));
 report.status='PASS_SCOPED';
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
