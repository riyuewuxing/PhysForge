import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const rootHost='b2cb182af395944c9f66f481a8c11a053736a3c7',product='2587a524b9feab95980dfe01d4706aafd3640b79';
const model='mech-shm-resonance',stock='forced-resonance-peak',beforeDir=path.resolve('native-forced-r1');
const dir=path.resolve('artifacts/v4-m11-forced-native-r2'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),scene=path.join(beforeDir,'forced-user-scene.json'),html=f('forced-grid-real-file.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=q=>createHash('sha256').update(q).digest('hex');
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,l+': '+x+' vs '+y);
const tid=(p,k)=>p.getByTestId(k);
fs.mkdirSync(dir,{recursive:true});
const report={source:git('rev-parse','HEAD'),rootHost,product,run:process.env.GITHUB_RUN_ID,
 scope:'only exact Ground card and true signed worksheets plus file-origin grid delta; no Story, live playback or broad offline replay',
 reusedNative:[47467142601,15909088938],phases:[],holds:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file)});return {file,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const p0={mode:'forced-resonance',lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:2,dampingGamma:.45,driveAccelAmp:.8,driveOmega:3.065};
const e0=9.8*(1-Math.cos(Math.PI/90)), w0=Math.sqrt(9.8),wd=3.065,peak=Math.sqrt(9.8-2*.45*.45);
const A=w=>.8/Math.hypot(9.8-w*w,.9*w);
function oracle(s){
 assert.ok(s);for(const [k,v] of Object.entries(p0))assert.equal(s[k],v,k+' exact stock');
 near(s.mechanicalEnergy,.5*s.omega*s.omega+9.8*(1-Math.cos(s.thetaRad)),1e-9,'independent mechanical energy');
 near(s.mechanicalEnergy+s.heatLostJ-s.driveWorkJ,e0,9e-8,'physical work-energy balance');
 near(s.linearResponseAmplitude,A(wd),1e-10,'analytic particular solution only');
}
let browser,server,origin;
function install(){
 window.__forceInput=[]; window.__shotTheory=null;
 for(const k of ['click','keydown','pointerdown','pointerup','input','change'])document.addEventListener(k,e=>{
   const d=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(d&&window.__forceInput.length<512)window.__forceInput.push([k,d,e.isTrusted,e.key??null]);
 },true);
 const C=CanvasRenderingContext2D.prototype;
 const pathBy=new WeakMap(),rodBy=new WeakMap(),panelBy=new WeakMap(),arcBy=new WeakMap();
 function xy(c,x,y){
   const t=c.getTransform(),b=c.canvas.getBoundingClientRect();
   return [(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,(t.b*x+t.d*y+t.f)*b.height/c.canvas.height];
 }
 const wanted=new Set(['线性理论幅频响应','A/rad','0.29','0','6.3 ω/(rad/s)','ω峰=3.065 rad/s']);
 for (const k of ['beginPath','moveTo','lineTo','stroke','roundRect','fillText','arc','fill']){
   const original=C[k];C[k]=function(...a){
    const c=this.canvas;
    if(c?.dataset?.testid==='simulation-canvas'){
     if(k==='beginPath')pathBy.set(this,[]);
     if(k==='moveTo'||k==='lineTo')pathBy.get(this)?.push(xy(this,a[0],a[1]));
     if(k==='roundRect'){const [x,y]=xy(this,a[0],a[1]),[r,b]=xy(this,a[0]+a[2],a[1]+a[3]);panelBy.set(this,[x,y,r,b]);}
     if(k==='stroke'){
      const pts=pathBy.get(this);
      if(pts?.length===2&&['#e2e8f0','#0f172a'].includes(this.strokeStyle)&&Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])>35)rodBy.set(this,pts);
      const s=window.__shotTheory;
      if(s&&pts?.length===3)s.axes=pts;
      if(s&&pts?.length===163)s.vertices=pts;
     }
     if(k==='arc')arcBy.set(this,a);
     if(k==='fill'){const s=window.__shotTheory,p=arcBy.get(this);if(s?.vertices&&p?.[2]===3.5)s.marker=xy(this,p[0],p[1]);}
     if(k==='fillText'){
      const v=String(a[0]);
      if(v==='线性理论幅频响应'){
       const b=c.getBoundingClientRect();
       window.__shotTheory={canvas:[b.x,b.y,b.width,b.height],rod:rodBy.get(this),card:panelBy.get(this),text:[],axes:null,vertices:null,marker:null};
      }
      const s=window.__shotTheory;
      if(s&&wanted.has(v)){
       const b=this.measureText(v),[x,y]=xy(this,a[1],a[2]),[x0,y0]=xy(this,0,0),[x1,y1]=xy(this,1,1);
       const alt=Number(this.font.match(/([\d.]+)px/)?.[1]),sx=x1-x0,sy=y1-y0;
       s.text.push({text:v,px:alt*Math.abs(sy),rect:[x-b.actualBoundingBoxLeft*sx,y-b.actualBoundingBoxAscent*sy,x+b.actualBoundingBoxRight*sx,y+b.actualBoundingBoxDescent*sy]});
      }
     }
    }
    return original.apply(this,a);
   };
 }
}
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);await p.addInitScript(install);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.outside.push(r.url());});
 try{await fn(p,row,ctx);assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);row.status='WITNESS_RECORDED';}
 catch(e){row.status='OBSERVED_HARNESS_OR_ASSERTION_STOP';row.error=String(e.stack??e);report.holds.push(name);row.originalStop=await cap(p,name+'-first-stop.png').catch(()=>null);}
 finally{row.input=await p.evaluate(()=>window.__forceInput).catch(()=>[]);save();await ctx.close();}
}
async function wait(p,q,name='simulation-canvas'){
 await p.waitForFunction(({q,name})=>{
  const x=JSON.parse(document.querySelector('[data-testid="'+name+'"]')?.dataset.shmRendered??'null');
  return x?.mode==='forced-resonance'&&x.initialAngleDeg===2&&x.dampingGamma===.45&&x.driveOmega===(q.omega??3.065)&&(q.t===undefined||Math.abs(x.t-q.t)<1e-9)&&(q.min===undefined||x.t>=q.min);
 },{q,name},{timeout:45000});
}
const read=(p,k='simulation-canvas')=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.shmRendered??'null'));
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}
async function print(p,ctx,file){
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const d=await download(p,'btn-download-svg',file+'.svg');
 const raw=fs.readFileSync(f(d.file),'utf8');assert.match(raw,/<svg[^>]*viewBox="0 0 \d+ \d+"/);
 const m=raw.match(/viewBox="0 0 (\d+) (\d+)"/),q=await ctx.newPage();
 try{
  await q.setViewportSize({width:Number(m[1]),height:Number(m[2])});await q.goto(pathToFileURL(f(d.file)).href);await settle(q);
  const native=await cap(q,file+'-native.png');
  const ink=await q.evaluate(()=>{
   const s=document.querySelector('svg'),num=(x,k)=>Number(x.getAttribute(k));
   return {text:[...s.querySelectorAll('text')].map(x=>{const a=x.getBBox();return {t:x.textContent,x:a.x,y:a.y,w:a.width,h:a.height};}),
    lines:[...s.querySelectorAll('line')].filter(x=>!x.closest('defs')).map(x=>({p:['x1','y1','x2','y2'].map(k=>num(x,k)),dash:x.getAttribute('stroke-dasharray')})),
    arcs:[...s.querySelectorAll('path')].filter(x=>!x.closest('defs')).map(x=>x.getAttribute('d')),
    circles:[...s.querySelectorAll('circle')].filter(x=>!x.closest('defs')).map(x=>['cx','cy','r'].map(k=>num(x,k)))};
  });
  return {download:d,native,ink};
 }finally{await q.close();}
}
function validatePrint(q,old,s){
 const i=q.ink,z=old.ink,rod=i.lines.at(-1).p;
 assert.equal(i.lines.length,3);assert.equal(i.circles.length,1);assert.equal(i.arcs.length,1);
 const [x,y,ex,ey]=rod,p0x=x-z.lines.at(-1).p[0],p0y=y-z.lines.at(-1).p[1];
 for(const [j,r] of i.lines.entries()){
  const oldL=z.lines[j];assert.equal(r.dash,oldL.dash);
  for(const k of [0,2]){near(r.p[k],oldL.p[k]+p0x,.0021,'true support, equilibrium and rod X');near(r.p[k+1],oldL.p[k+1]+p0y,.0021,'true support, equilibrium and rod Y');}
 }
 for(const [i0,v] of i.circles.entries()){
  const p=z.circles[i0];near(v[0],p[0]+p0x,.0021,'real bob X');near(v[1],p[1]+p0y,.0021,'real bob Y');near(v[2],p[2],.0021,'real bob radius');
 }
 const m=i.arcs[0].match(/^M ([-\d.]+) ([-\d.]+) A ([-\d.]+) ([-\d.]+) 0 ([01]) ([01]) ([-\d.]+) ([-\d.]+)$/)?.slice(1).map(Number);
 assert.ok(m,'exactly one physical SVG arc');
 const [sx,sy,r,ry,large,sweep,xx,yy]=m;near(r,ry,1e-9,'true radius');
 assert.equal(large,0);assert.equal(sweep,s.thetaRad<0?1:0);
 near(sx,x,.0021,'arc starts at equilibrium X');near(sy,y+r,.0021,'arc starts at equilibrium Y');
 const measured=Math.atan2(xx-x,yy-y),theta=Math.atan2(ex-x,ey-y);
 near(measured,s.thetaRad,.00004,'real SVG arc angle rad');near(theta,s.thetaRad,.00002,'same rod angle rad');
 const chord=Math.hypot(xx-sx,yy-sy);
 near(chord,2*r*Math.sin(Math.abs(s.thetaRad)/2),.0021,'real geometric arc chord');
 assert.equal(i.text.length,4);
 const largestRigX=Math.max(...i.lines.flatMap(l=>[l.p[0],l.p[2]]),i.circles[0][0]+i.circles[0][2]);
 assert.ok(i.text.every(a=>!a.t.includes('\\')&&a.x>largestRigX+12&&a.x+a.w<770&&a.h>=13));
 const gaps=i.text.slice(1).map((f,k)=>f.y-(i.text[k].y+i.text[k].h));assert.ok(Math.min(...gaps)>8);
 assert.deepEqual(i.text.map(a=>a.t),['实际摆角 θ = '+s.thetaDeg.toFixed(3)+'°','L = 1.0 m；ω₀ = 3.130 rad/s','驱动 ωd = 3.065 rad/s','线性特解 A = 0.287 rad（非实测）']);
 return {shift:[p0x,p0y],arcAngleRad:measured,rodAngleRad:theta,stateAngleRad:s.thetaRad,chordPx:chord,readableClearancePx:Math.min(...i.text.map(a=>a.x-largestRigX)),labelGapsPx:gaps};
}
const before=JSON.parse(fs.readFileSync(path.join(beforeDir,'report.json'),'utf8'));
async function worksheet(p,r,ctx){
 await select(p);await drawer(p);const old=before.phases[3],start=await read(p);
 r.start=await print(p,ctx,'41-actual-forced-start-positive-worksheet');r.start.state=start;save();
 r.start.proof=validatePrint(r.start,old.initial,start);assert.ok(r.start.proof.arcAngleRad>0);
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),start);
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let n=1;n<=60;n++){await step.press('Enter');await wait(p,{t:n/60});}
 const x=await read(p);oracle(x);near(x.thetaRad,old.actualLater.thetaRad,1e-9,'same real signed one-second angle');
 await drawer(p);r.later=await print(p,ctx,'42-actual-forced-t1-negative-worksheet');r.later.state=x;save();
 r.later.proof=validatePrint(r.later,old.laterPrint,x);assert.ok(r.later.proof.arcAngleRad<0);
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),x);save();
}
const bboxGap=(a,b)=>Math.hypot(Math.max(a[0]-b[2],b[0]-a[2],0),Math.max(a[1]-b[3],b[1]-a[3],0));
async function card(p,r,_ctx,direct=false){
 await select(p);
 if(direct){
  if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
  await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-title').waitFor({state:'visible'});await settle(p);
 }
 const held=await read(p);oracle(held);assert.equal(held.t,0);
 const s=await p.evaluate(()=>window.__shotTheory);
 r.caption=s;r.state=held;r.appMode=await tid(p,'app-shell').getAttribute('data-app-mode');
 r.native=await cap(p,direct?'53-actual-UHD-direct-negative.png':r.viewport.width===1024?'51-actual-1024-ordinary-ground.png':'52-actual-1280-ordinary-ground.png');save();
 assert.equal(r.appMode,direct?'stage':'studio');
 assert.ok(s?.vertices?.length===163&&s?.axes?.length===3&&s?.marker&&s?.card&&s?.rod);
 const [a,b,c]=s.axes,h=a[1]-b[1],w=c[0]-b[0],wMax=Math.max(2*w0,wd*1.08,1),am=A(peak);
 const error=Math.max(...s.vertices.map(([x,y])=>Math.abs(y-(b[1]+h*A(wMax*(x-b[0])/w)/am))));
 near(error,0,.001,'unchanged all 163 analytic vertices');
 near(s.marker[0],b[0]+wd/wMax*w,.001,'true analytic frequency marker');
 near(s.marker[1],b[1]+h*A(wd)/am,.001,'true analytic amplitude marker');
 const rod=Math.hypot(s.rod[1][0]-s.rod[0][0],s.rod[1][1]-s.rod[0][1]);
 near(Math.atan2(s.rod[1][0]-s.rod[0][0],s.rod[1][1]-s.rod[0][1]),held.thetaRad,1e-9,'physical rod unchanged');
 assert.equal(s.text.length,6);
 const cssMin=Math.min(...s.text.map(t=>t.px)),[l,t,rr,bb]=s.card;
 const inkPairMin=Math.min(...s.text.flatMap((q,i)=>s.text.slice(i+1).map(x=>bboxGap(q.rect,x.rect))));
 assert.ok(s.text.every(o=>o.rect[0]>=l+.1&&o.rect[1]>=t+.1&&o.rect[2]<=rr-.1&&o.rect[3]<=bb-.1));
 assert.ok(inkPairMin>1,'no caption-to-caption ink collision');
 const rigLeft=s.rod[0][0]-rod-Math.max(4,.08*rod)-12,space=rigLeft-rr;
 r.metric={w,h,rod,cssMin,inkPairMin,clearanceFullSweepPx:space,normalScale:w/198,error,
  maxLabelToAxisPx:s.axes[0][0]-s.text.find(q=>q.text==='0.29').rect[2]};
 if(direct){
  near(w/198,1.05*rod/238,.002,'direct fullscreen still uses unmodified world card scale');
  near(cssMin,11*w/198,.02,'UHD legacy font scale untouched');
 }else{
  near(w,198,.3,'legible compact card plot width');near(h,-92,.15,'legible compact card plot height');
  assert.ok(cssMin>10.9&&space>=15.8&&l>=17.8&&t>=85.8,'ordinary Ground slot matches real geometry');
  assert.ok(r.metric.maxLabelToAxisPx>=-.05,'max amplitude caption does not draw through axis');
  if(r.viewport.width===1280)near(rod,137.088,.3,'same native physical workbench rig as R1');
 }
}
async function offlineGrid(p,r){
 const raw=fs.readFileSync(scene);
 assert.equal(sha(raw),'c8d8a944034b5eef6115f90f16a4b4174423f08b46715840c6a5f251a91bc2d3');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',scene,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const bytes=fs.readFileSync(html);r.file={file:path.basename(html),bytes:bytes.length,sha256:sha(bytes),sceneSha256:sha(raw)};save();
 await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const input=tid(p,'sf-param-driveOmega');
 await input.scrollIntoViewIfNeeded();
 const native=()=>input.evaluate(q=>({attr:q.getAttribute('value'),value:q.value,n:q.valueAsNumber,step:q.step,min:q.min,max:q.max,
   text:q.parentElement.firstElementChild.textContent,disabled:q.disabled}));
 r.before={native:await native(),s:await read(p,'sf-canvas')};oracle(r.before.s);save();
 r.startPng=await cap(p,'61-actual-file-origin-grid-3065.png');
 assert.equal(r.before.native.attr,'3.065');assert.equal(r.before.native.n,3.065);assert.equal(r.before.native.step,'0.005');
 assert.match(r.before.native.text,/3\.065 rad\/s/);assert.equal(r.before.native.disabled,false);
 for(const [key,omega,name] of [['ArrowRight',3.07,'higher'],['ArrowLeft',3.065,'restored']]){
  await input.press(key);await wait(p,{t:0,omega},'sf-canvas');await settle(p);
  r[name]={native:await native(),s:await read(p,'sf-canvas')};
  assert.equal(r[name].native.n,omega);
  r[name].original=await cap(p,name==='higher'?'62-actual-file-origin-grid-3070.png':'63-actual-file-origin-grid-restored.png');save();
 }
 assert.deepEqual(r.restored.s,r.before.s);
 const trusted=await p.evaluate(()=>window.__forceInput);
 for(const k of ['ArrowRight','ArrowLeft'])assert.ok(trusted.some(e=>e[0]==='keydown'&&e[1]==='sf-param-driveOmega'&&e[2]&&e[3]===k));
}
try{
 const m='simulations/mech-shm-resonance/';
 assert.equal(git('diff','--name-only',rootHost,'HEAD','--','apps','packages'),'');
 assert.deepEqual(git('diff','--name-only',rootHost,'HEAD','--','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')),[m+'forcedPeakPrint.test.ts',m+'plugin.ts',m+'zeroPrint.test.ts']);
 const keys=['apps/web/src/components/SimulationStage.tsx','apps/web/src/components/RightControlPanel.tsx','packages/sim-sdk/src/index.ts',
  'apps/singlefile-exporter/src/SingleFileApp.tsx','simulations/mech-spring-separation/classroomCompression.ts',m+'engine.ts',m+'plugin.ts',m+'presets.ts'];
 report.blobs=Object.fromEntries(keys.map(k=>[k,git('rev-parse','HEAD:'+k)]));
 assert.equal(report.blobs[m+'plugin.ts'],'5b269d32a532432aaef5389a423aa3a6a2dfd72e');
 assert.equal(report.blobs[keys[3]],'358ee9a48874dc8ee5ce5271daa6a68259b26892');
 assert.equal(report.blobs[keys[4]],'46d33b6f781990c8d23dbfd14c3d2b3f179924c2');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(x=>[x,sha(fs.readFileSync(path.join(dist,x)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('true-signed-worksheet',{width:1280,height:720},worksheet);
 await phase('ordinary-ground-1024',{width:1024,height:576},card);
 await phase('ordinary-ground-1280',{width:1280,height:720},card);
 await phase('direct-UHD-unmodified-negative',{width:3840,height:2160},(p,r,c)=>card(p,r,c,true));
 await phase('true-file-origin-schema-grid-only',{width:1280,height:800},offlineGrid,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('init');}
finally{
 report.status=report.holds.length?'REAL_NARROW_PARTIAL':'WITNESSES_READY_FOR_READBACK_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(x=>[x.name,x.status,x.error??null])));
 if(report.holds.length)process.exitCode=1;
}
