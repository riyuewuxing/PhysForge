import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/c014-t02-e06-motion-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'7419e95274a43bcedf755c9a4b266a6fdea5c709');assert.equal(build.distSha256,'dd7208b31c54b4da1f30e3ab5f42d9af0dad6a33589cb984d2a048195fc4db4f');
assert.equal(git('merge-base',source,build.source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>p.startsWith('scripts/')||p.startsWith('.github/workflows/')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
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
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
 window.__q02Paint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),k=c?.dataset.wireRendered?'wire':'eddy',s=JSON.parse(c?.dataset[k+'Rendered']||'null'),v=JSON.parse(c?.dataset[k+'View']||'null'),f=c&&frames.get(c.canvas??c);return s&&v&&f?{s,v,...f}:null};
}
const near=(a,b,tol=1.5)=>Number.isFinite(a)&&Math.abs(a-b)<=tol;
const samePoint=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
function coords(v){const ppm=.24*Math.min(v.width,v.height)*v.scale;return {ppm,xy:(x,y)=>({x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm})}}
// Liang-Barsky intersection against the actual painted text glyph bounds.
function crosses(a,b,r){
 let lo=0,hi=1;const dx=b.x-a.x,dy=b.y-a.y;
 for(const [p,q] of [[-dx,a.x-r.left],[dx,r.right-a.x],[-dy,a.y-r.top],[dy,r.bottom-a.y]]){
  if(Math.abs(p)<1e-10){if(q<0)return false;continue;}
  const u=q/p;if(p<0)lo=Math.max(lo,u);else hi=Math.min(hi,u);if(lo>hi)return false;
 }return true;
}
function trailClear(f){
 const {s,v,paths,texts}=f;
 if(s.mode!=='betatron-vortex'||s.particleChargeRatio!==0||s.particleRadius<=4*s.cylinderRadiusR)return;
 const trail=paths.find(p=>p.op==='stroke'&&['#4ade80','#166534'].includes(p.color)&&p.points.length>2);
 assert.ok(trail,'actual neutral trajectory missing');
 const labels=texts.filter(t=>t.text.startsWith('粒子处 |E|=')||t.text.startsWith('磁区在视窗外'));
 assert.equal(labels.length,2,'both full captions must be drawn');
 for(const t of labels){
  const r={left:Math.min(t.a.x,t.b.x)-1,right:Math.max(t.a.x,t.b.x)+1,top:Math.min(t.a.y,t.b.y)-1,bottom:Math.max(t.a.y,t.b.y)+1};
  assert.ok(r.left>=0&&r.right<=v.width&&r.top>=0&&r.bottom<=v.height,'caption clipped');
  for(let i=1;i<trail.points.length;i++)assert.ok(!crosses(trail.points[i-1],trail.points[i],r),'actual trail intersects '+t.text);
 }
}
function check(f){trailClear(f);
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
const rows=[],errors=[],external=[],{server,origin}=await startDistServer();let browser;
try{
 browser=await launchBrowser();
 const cfg=mode==='phone'?{width:390,height:844}:{width:1440,height:900};
 for(const [model,ids] of Object.entries(groups))for(const preset of ids){
  const row={model,preset,status:'HOLD',images:[],checks:[],drags:[],errors:[]};rows.push(row);
  const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())});
  await page.addInitScript(install);
  const cv=page.getByTestId('simulation-canvas'),settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
  const read=()=>page.evaluate(()=>window.__q02Paint());
  const photo=async tag=>{const file=preset+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file}))})};
  const capture=async tag=>{await settle();const f=await read();row.checks.push({tag,...check(f)});await photo(tag);return f};
  try{
   await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
   await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,preset,true);await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);await settle();
   if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
   const first=await capture('initial');
   const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
   const periods={'dual-opposite-field-2x-emf':[.45,2.6,4.5],'triangle-loop-linear-emf':[.5,1.95,3.5],'rotating-rod-cutting':[.4,1,1.65],'faraday-copper-disk':[.35,.7,1.4],'wireframe-offgrid-flux':[.65,2.8,5.25],'disk-driven-power':[.55,1.25,2.2],'disk-reverse-drive':[.55,1.25,2.2],'circle-gradient-flux':[.5,2.5,4.5],'betatron-vortex-acceleration':[.35,.85,2.25],'eddy-solid-vs-slotted-pendulum':[.35,1.4,3.8],'outer-region-1overr-decay':[.35,1.2,2.25],'vortex-negative-charge':[.35,.85,2.25],'vortex-neutral-crossing':[.7,2.2,9],'vortex-zero-ramp':[.7,1.8,3.25],'eddy-zero-damping':[.35,1.4,3.8]};
   const fit=f=>{const {v}=f,{xy}=coords(v),b=v.bounds,q=v.safe;
     assert.ok(q&&b,'actual camera bounds'); const a=xy(b.minX,b.maxY),z=xy(b.maxX,b.minY);
     assert.ok(a.x>=q.left-1&&a.y>=q.top-1&&z.x<=q.right+1&&z.y<=q.bottom+1,JSON.stringify({message:'moving diagram outside measured safe lane',a,z,q,b}));return {a,z,q}};
   // One uninterrupted physical run. The observer samples completed Canvas frames
   // at >=80 ms of simulation time without issuing any pause/seek/step commands.
   row.motion=[];let last=first;
   const target=periods[preset].at(-1);
   await play.click();
   const samples=await page.evaluate(target=>new Promise((resolve,reject)=>{
     const samples=[],deadline=performance.now()+45000;let last=-Infinity;
     function tick(){
       const f=window.__q02Paint?.();
       if(f&&Number.isFinite(f.s.t)&&f.s.t>last&&(f.s.t-last>=.08||f.s.t>=target)){
         samples.push(f);last=f.s.t;
       }
       if(f?.s.t>=target){resolve(samples);return}
       if(performance.now()>deadline){reject(new Error('continuous physical run timed out'));return}
       requestAnimationFrame(tick);
     }
     requestAnimationFrame(tick);
   }),target);
   await play.click();
   last=await capture('continuous-final');
   assert.ok(samples.length>=Math.floor(target/.18),'too few actual advancing Canvas frames');
   assert.ok(samples[0].s.t<.8,'observer missed start of physical evolution');
   let prior=-Infinity;
   for(const f of samples){
     assert.ok(f.s.t>prior,'nonmonotone sampled physical clock');prior=f.s.t;
     const proof=check(f),camera=fit(f);
     row.motion.push({actual:f.s.t,camera,follow:f.s.mode==='betatron-vortex'&&f.s.particleRadius>4*f.s.cylinderRadiusR,state:proof.state});
   }
   assert.ok(prior>=target&&last.s.t>=prior);
   if(preset==='vortex-neutral-crossing'){assert.ok(row.motion.at(-1).follow,'late radius must exceed follow threshold');assert.notEqual(last.v.offsetX,first.v.offsetX,'following camera must move');}
   if(first.s.mode==='wireframe-gravity-fall'){
    if(preset==='wireframe-offgrid-flux'){
      // With zero gravity this reference case asymptotically stops inside the zone.
      assert.ok(Math.abs(last.s.vy)<.001&&Math.abs(last.s.centerY)<.001,'expected damped approach to rest');
      assert.equal(last.v.offsetY,first.v.offsetY,'stationary safe frame should not drift');
      assert.equal(last.v.scale,first.v.scale);
    }else assert.notEqual(last.v.offsetY,first.v.offsetY,'late moving loop should reframe');
   }
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();
   const classroom=await capture('late-classroom');assert.deepEqual(classroom.s,last.s);fit(classroom);
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual((await read()).s,last.s);
   if(preset==='vortex-neutral-crossing'){
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
    const paper=await capture('late-projector');assert.deepEqual(paper.s,last.s);
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor();
    const paperClass=await capture('late-projector-classroom');assert.deepEqual(paperClass.s,last.s);
    await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
   }
   await page.getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__q02Paint?.()?.s.t===0);await settle();assert.deepEqual((await read()).s,first.s,'real reset button restores physical state');
   await capture('reset');
   row.status='PASS_SCOPED';
  }catch(e){row.errors.push(String(e.stack||e));await photo('HOLD').catch(()=>{});}
  finally{await context.close();fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors,external},null,2));}
 }
 assert.equal(rows.length,7);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({preset:r.preset,errors:r.errors}))));
}finally{await browser?.close();await new Promise(r=>server.close(r));}

// Requalification: uninterrupted run with discrete actual Canvas frame samples, not exhaustive all-frame proof.
