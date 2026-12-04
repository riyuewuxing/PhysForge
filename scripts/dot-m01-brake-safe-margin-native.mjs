import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const m='mech-kinematics-chase',id='brake-safe-margin';
const base='fa6a477cb1a75d15d6e8e050466b878eef902527',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const sol='ac561dc73e919799202f09ce24c25214ee0a8433',dist='apps/web/dist';
const dir=path.resolve('artifacts/v4-m01-luna-stock-brake-native');
const scene=path.join(dir,'stock-brake-user-scene.json'),file=path.join(dir,'stock-brake-from-scene.html');
const h=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const f=path.join(d,x.name);return x.isDirectory()?walk(f):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
fs.mkdirSync(dir,{recursive:true});
const report={scope:'One classroom ideal 1D brake-safe-margin preset. No actual driving recommendation, unsafe cases or strict admission.',
 base,head:git('rev-parse','HEAD'),phases:[],holds:[]};
report.prior={source:sol,matrixAndMotion:[47347270427,15848186286],transport:[47347270427,15849460367],eventBrackets:[47032112476,15684560423]};
const T=.4,C=3.9,S=5.4;
const tid=(p,k)=>p.getByTestId(k), cv=(p,k='simulation-canvas')=>tid(p,k);
const near=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,JSON.stringify({a,b,e}));
const read=(p,k='simulation-canvas')=>cv(p,k).evaluate(e=>JSON.parse(e.dataset.chaseRendered||'null'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const waitT=(p,t,k='simulation-canvas',minimum=false)=>p.waitForFunction(({t,k,minimum})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.chaseRendered||'null');
 return s&&(minimum?s.t>=t:Math.abs(s.t-t)<1e-8);
},{t,k,minimum});
const proof=(s,x0=42)=>{
 const t=s.t,u=Math.max(0,Math.min(5,t-T)),xA=t<T?20*t:8+20*u-2*u*u,
  vA=Math.max(0,20-4*u),xB=x0+6*t,gap=xB-xA;
 near(s.xA,xA);near(s.xB,xB);near(s.vA,vA);near(s.vB,6);near(s.deltaV,vA-6);
 near(s.aA,t<T-1e-10||t>=S-1e-10?0:-4);near(s.aB,0);
 near(s.deltaX,gap);near(s.gap,gap);assert.ok(gap>0);
 near(s.minGap,t<C?gap:x0-30.1);assert.equal(s.meetCount,0);assert.ok(!Object.hasOwn(s,'firstMeetTime'));
 assert.equal(s.coVelocityCount,t>=C-1e-10?1:0);if(s.coVelocityCount)near(s.firstCoVelocityTime,C,1e-12);
 assert.equal(s.aStopped,t>=S-1e-10?1:0);assert.equal(s.bStopped,0);
};
const shot=async(p,n,o)=>{
 const b=o?await o.screenshot({type:'png'}):await p.screenshot({type:'png'});fs.writeFileSync(path.join(dir,n),b);return {file:n,bytes:b.length,sha256:h(b)};
};
const info=(p,k='simulation-canvas')=>cv(p,k).evaluate(e=>{
 const r=e.getBoundingClientRect(),boxes={};
 for(const name of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
   const b=document.querySelector('[data-testid="'+name+'"]')?.getBoundingClientRect();
   if(b?.width&&b.height)boxes[name]={x:b.left,y:b.top,r:b.right,b:b.bottom};
 }
 return {s:JSON.parse(e.dataset.chaseRendered||'null'),vp:JSON.parse(e.dataset.chaseViewport||'null'),
    fit:e.dataset.chaseAutoFit,rect:{x:r.left,y:r.top,r:r.right,b:r.bottom},boxes,marks:window.__m01Marks};
});
const trusted=(r,kv)=>r.filter(i=>i[1]===kv&&i[2]===true);
let br,server,origin;
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,offline,errors:[],network:[]};report.phases.push(row);
 const ctx=await br.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block',acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(13000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))row.network.push(u);});
 await p.addInitScript(()=>{
   window.__m01Input=[];
   for(const k of ['keydown','pointerdown','pointerup','click','change'])document.addEventListener(k,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('button')?.textContent?.trim();
     if(n&&window.__m01Input.length<160)window.__m01Input.push([k,n,e.isTrusted,e.key??null]);
   },true);
   const c=CanvasRenderingContext2D.prototype,n={bg:c.fillRect,clear:c.clearRect,rr:c.roundRect,text:c.fillText};
   const tagged=a=>['simulation-canvas','sf-canvas'].includes(a?.dataset?.testid);
   const xy=(c,x,y)=>{const m=c.getTransform(),z=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*z.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*z.height/c.canvas.height};};
   c.fillRect=function(x,y,w,h){if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__m01Marks={cars:[],labels:[]};return n.bg.apply(this,arguments);};
   c.clearRect=function(){if(tagged(this.canvas))window.__m01Marks={cars:[],labels:[]};return n.clear.apply(this,arguments);};
   c.roundRect=function(x,y,w,h){
     const marks=window.__m01Marks,k={'#0369a1':'A','#be185d':'B','#38bdf8':'A','#f472b6':'B'}[this.fillStyle];
     if(marks&&k&&marks.cars.length<4&&tagged(this.canvas)){const a=xy(this,x,y),b=xy(this,x+w,y+h);marks.cars.push({k,x:a.x,y:a.y,r:b.x,b:b.y});}
     return n.rr.apply(this,arguments);
   };
   c.fillText=function(t,x,y){
     const marks=window.__m01Marks;
     if(marks&&tagged(this.canvas)&&marks.labels.length<100){
       const a=xy(this,x,y),i=this.measureText(t);marks.labels.push({k:String(t),font:this.font,x:a.x-i.actualBoundingBoxLeft,
       y:a.y-i.actualBoundingBoxAscent,r:a.x+i.actualBoundingBoxRight,b:a.y+i.actualBoundingBoxDescent});
     }
     return n.text.apply(this,arguments);
   };
 });
 try{await fn(p,row);assert.deepEqual(row.errors,[]);assert.deepEqual(row.network,[]);row.result='PASS_SCOPED_NATIVE_NOT_STRICT';}
 catch(e){row.result='HOLD';row.error=String(e.stack??e);report.holds.push(name);try{row.stopped=await shot(p,name+'-stopped.png');}catch{}}
 finally{try{row.input=await p.evaluate(()=>window.__m01Input);}catch{} await ctx.close();}
}
async function stock(p,projector=false){
 await p.goto(origin+'/PhysForge/?model='+m,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,m);
 await tid(p,'preset-select').selectOption(id);await waitT(p,0);await settle(p);
 if(projector){await tid(p,'btn-tools-menu').click();if((await tid(p,'btn-theme').innerText()).includes('黑板'))await tid(p,'btn-theme').click();
    await tid(p,'btn-tools-menu').click();await settle(p);}
 const s=await read(p);proof(s);return s;
}
function physicalEnvelope(v) {
 const marks=v.marks??{};
 const cars=marks.cars??[];
 const labels=(marks.labels??[]).filter(m=>/^(?:A$|B$|x=|d = |共速|A停)/.test(m.k));
 const clips=[];
 for(const it of [...cars,...labels]){
  const q={x:it.x+v.rect.x,y:it.y+v.rect.y,r:it.r+v.rect.x,b:it.b+v.rect.y};
  if(q.x<v.rect.x-.6||q.r>v.rect.r+.6||q.y<v.rect.y-.6||q.b>v.rect.b+.6)clips.push({target:it.k,cause:'canvas-edge',q});
  for(const [control,b] of Object.entries(v.boxes)){
   if(Math.min(q.r,b.r)-Math.max(q.x,b.x)>1&&Math.min(q.b,b.b)-Math.max(q.y,b.y)>1)clips.push({target:it.k,cause:control,q,overlay:b});
  }
 }
 return {cars:cars.length,labels:labels.length,clips};
}
const playToolbar=p=>tid(p,'topbar').getByTestId('btn-play-pause');
const stepToolbar=p=>tid(p,'topbar').getByTestId('btn-step');
const playback=(p,k='simulation-canvas')=>k==='sf-canvas'?p.getByLabel('播放倍速',{exact:true}):tid(p,'topbar').getByLabel('播放倍速',{exact:true});
const proj=(d,x,y)=>{
 const v=d.vp,z=.24*Math.min(v.width,v.height)*v.scale;
 return [d.rect.x+.45*v.width+v.offsetX+x*z,d.rect.y+.5*v.height+v.offsetY-y*z];
};
const chart=(p,id='uplot-container')=>tid(p,id).evaluate(e=>({n:e.dataset.sampleCount===undefined?null:Number(e.dataset.sampleCount),t:Number(e.dataset.lastSampleT),
 a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,type:e.dataset.scopeTimeType,visible:getComputedStyle(e).visibility,hasCanvas:!!e.querySelector('canvas')}));
const waitPlot=(p,t,id='uplot-container')=>p.waitForFunction(({t,id})=>{
 const e=document.querySelector('[data-testid="'+id+'"]');
 return e&&e.dataset.scopeTimeType==='elapsed'&&Math.abs(Number(e.dataset.lastSampleT)-t)<1e-9&&e.querySelector('canvas');
},{t,id});
async function channel(p,slot,key){
 const c=tid(p,slot);
 for(let i=0;i<9&&(await c.getAttribute('data-channel-key'))!==key;i++)await c.click();
 assert.equal(await c.getAttribute('data-channel-key'),key);
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,testid,name){
 const f=p.waitForEvent('download');await tid(p,testid).click();const d=await f;await d.saveAs(path.join(dir,name));const b=fs.readFileSync(path.join(dir,name));
 return {file:name,size:b.length,sha256:h(b),actualName:d.suggestedFilename()};
}
async function svg(p,name,alsoImage=false){
 await openExport(p);await tid(p,'tab-export-svg').click();const pv=tid(p,'svg-preview-box').locator('svg').first();await pv.waitFor();
 const x=await download(p,'btn-download-svg',name);
 const v=await pv.evaluate(e=>({labels:[...e.querySelectorAll('text')].map(t=>t.textContent),blockRects:[...e.querySelectorAll('rect[stroke]')].map(q=>['x','y','width','height'].map(k=>Number(q.getAttribute(k)))),arrows:e.querySelectorAll('line[marker-end]').length}));
 assert.equal(v.blockRects.length,2);assert.ok(v.labels.includes('A')&&v.labels.includes('B'));
 assert.ok(!/\b(?:NaN|Infinity)\b/.test(fs.readFileSync(path.join(dir,name),'utf8')));
 return {x,v,...(alsoImage?{uiPreview:await shot(p,'05-print-stock-native-preview.png',pv)}:{})};
}
try{
 const sr=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(sr.source,sealed);assert.equal(sr.run,'47417328507');
 assert.equal(sr.distSha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
 assert.equal(sr.distSha256,h(JSON.stringify(walk(dist))));assert.equal(sr.indexSha256,h(fs.readFileSync(path.join(dist,'index.html'))));
 const equalPaths=['simulations/mech-kinematics-chase','packages/sim-sdk','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts',
 'apps/web/src/components/ExportStudioDrawer.tsx','packages/export-studio/src/svgRenderer.ts','apps/singlefile-exporter/export.mjs','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',sealed,report.head,'--',...equalPaths),'');
 assert.equal(git('diff','--name-only',sol,report.head,'--','simulations/mech-kinematics-chase'),'');
 const ds=git('diff','--unified=0',sealed,report.head,'--','apps/web/src/components/SimulationStage.tsx');
 assert.ok(ds.includes('springStockStoryCameraRef')&&ds.includes('lcAxisSpacing')&&ds.includes('rippleStockStory')&&ds.includes('inclineMassText'));
 assert.ok(!ds.split('\n').some(l=>/^[+-](?![+-]).*(chaseAutomatic|chaseRendered|mech-kinematics-chase)/.test(l)));
 for(const f of ['apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx']){
   const delta=git('diff','--unified=0',sealed,report.head,'--',f).split('\n').filter(x=>/^[+-](?![+-])/.test(x));
   assert.equal(delta.length,2);assert.ok(delta.every(l=>l.includes('generator-readouts')));
 }
 report.provenance={...sr,stageHash:h(ds),files:equalPaths};report.oracle={reaction:T,equalSpeed:C,minGap:11.9,stop:S,lockedA:58};
 const host=await startDistServer();server=host.server;origin=host.origin;br=await launchBrowser();report.browser=br.version();

 await phase('compactStockGeneratedStoryAtStoppedA',{width:1024,height:576},async(p,r)=>{
   const initial=await stock(p,true);const speed=playback(p);
   if(await speed.isVisible())await speed.selectOption('2');
   await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
   const hud=tid(p,'story-hud'), beat=hud.getByRole('button',{name:/反应后制动追及匀速车/});
   await beat.click();await waitT(p,0);await settle(p);assert.equal(await beat.getAttribute('aria-current'),'step');
   assert.equal(await tid(p,'story-progress').innerText(),'1/3');
   const d=await info(p);assert.deepEqual(d.s,initial);
   r.initial={...d,quality:physicalEnvelope(d),image:await shot(p,'01-M01-brake-story1-initial-1024-projector.png')};
   const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await waitT(p,5.53,'simulation-canvas',true);await play.click();await settle(p);
   const s=await info(p);proof(s.s);assert.equal(s.s.aStopped,1);
   r.stoppedA={...s,quality:physicalEnvelope(s),image:await shot(p,'02-M01-brake-story1-stopped-A-1024-projector.png')};
   await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();
   await tid(p,'preset-select').waitFor();await settle(p);r.return={preset:await tid(p,'preset-select').inputValue(),state:await read(p)};
   assert.deepEqual(r.return.state,s.s);assert.equal(r.return.preset,id);
   assert.equal(r.initial.quality.cars,2);assert.equal(r.stoppedA.quality.cars,2);
   assert.deepEqual(r.initial.quality.clips,[]);assert.deepEqual(r.stoppedA.quality.clips,[]);
 });
 await phase('actualGapGripAndStoppedClockScope',{width:1280,height:720},async(p,r)=>{
   const initial=await stock(p), d=await info(p),lane=106.08*.085;
   const from=proj(d,42,-lane),to=proj(d,48,-lane);
   assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,from),'simulation-canvas');
   await p.mouse.move(...from);await settle(p);await p.mouse.down();await p.mouse.move(...to,{steps:5});await p.mouse.up();
   await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.chaseRendered).xB-48)<1e-9);
   await settle(p);const drawn=await read(p);proof(drawn,48);
   r.drag={from,to,state:drawn,image:await shot(p,'03-M01-native-gap-grip-48m.png')};
   await tid(p,'preset-select').selectOption(id);await waitT(p,0);await settle(p);assert.deepEqual(await read(p),initial);
   const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
   const scope=tid(p,'floating-scope-dock');await scope.waitFor();
   await playback(p).selectOption('2');
   const play=playToolbar(p);await play.click();await waitT(p,5.53,'simulation-canvas',true);await play.click();await settle(p);
   const before=await read(p);proof(before);assert.equal(before.aStopped,1);await waitPlot(p,before.t);
   const oldPlot=await chart(p);assert.equal(oldPlot.a,'vA');assert.equal(oldPlot.b,'vB');assert.equal(await scope.getAttribute('data-scope-units'),'shared');
   const inp=tid(p,'chase-readouts');near(Number(await inp.getAttribute('data-sample-time')),before.t);
   assert.equal(await tid(p,'chase-minGap').innerText(),'11.900 m');
   assert.equal(await tid(p,'chase-firstCoVelocityTime').innerText(),'3.900 s');
   await stepToolbar(p).press('Enter');await waitT(p,before.t+1/60);await settle(p);const after=await read(p);proof(after);near(after.xA,before.xA);near(after.xB-before.xB,.1);
   await waitPlot(p,after.t);const stepped=await chart(p);assert.equal(stepped.n,oldPlot.n+1);
   await channel(p,'scope-channel-b','xB');await waitPlot(p,after.t);await settle(p);
   const b=await chart(p);assert.equal(b.b,'xB');assert.equal(await scope.getAttribute('data-scope-units'),'separate');
   await channel(p,'scope-channel-a','deltaX');await waitPlot(p,after.t);await settle(p);
   const ab=await chart(p);assert.equal(ab.a,'deltaX');assert.equal(await scope.getAttribute('data-scope-units'),'shared');
   assert.deepEqual(await read(p),after);near(ab.t,stepped.t);assert.equal(ab.n,stepped.n);
   r.stop={before,oldPlot,after,stepped,b,ab,number:await tid(p,'chase-gap').innerText(),image:await shot(p,'04-M01-stop-lock-workbench-two-position-series.png')};
   await channel(p,'scope-channel-a','vA');await channel(p,'scope-channel-b','vB');await waitPlot(p,after.t);await settle(p);
   assert.deepEqual(await chart(p),stepped);assert.deepEqual(await read(p),after);
   r.lateWorksheet=await svg(p,'stock-brake-stopped-worksheet.svg');
   assert.equal(r.lateWorksheet.v.arrows,1,'A stops and contributes no velocity arrow');
 });
 await phase('actualStockInitialWorksheetAndAuthoredJson',{width:1280,height:720},async(p,r)=>{
   await stock(p);await openExport(p);await tid(p,'tab-export-media').click();
   r.scene=await download(p,'btn-export-preset-json',path.basename(scene));
   const doc=JSON.parse(fs.readFileSync(scene,'utf8'));
   assert.equal(doc.modelId,m);
   for(const [k,v] of Object.entries({scenario:'brake-collision-avoid',vA0:20,aA:-4,reactionTime:.4,xB0:42,vB0:6,aB:0}))assert.equal(doc.params[k],v,k);
   r.document=doc;
   await tid(p,'tab-export-svg').click();const pv=tid(p,'svg-preview-box').locator('svg').first();await pv.waitFor();
   r.initial=await download(p,'btn-download-svg','stock-brake-initial-worksheet.svg');
   const raw=fs.readFileSync(path.join(dir,r.initial.file),'utf8');assert.ok(!/\b(?:NaN|Infinity)\b/.test(raw));
   await p.goto(pathToFileURL(path.join(dir,r.initial.file)).href,{waitUntil:'domcontentloaded'});await settle(p);
   r.image=await shot(p,'06-M01-worksheet-initial-native-900x440.png',p.locator('svg'));
   r.vector=await p.locator('svg').evaluate(e=>{
     const bounds=q=>{const b=q.getBBox();return {x:b.x,y:b.y,r:b.x+b.width,b:b.y+b.height};};
     return {view:[e.width.baseVal.value,e.height.baseVal.value],
      labels:[...e.querySelectorAll('text')].map(q=>({text:q.textContent,box:bounds(q),x:Number(q.getAttribute('x')),y:Number(q.getAttribute('y'))})),
      rects:[...e.querySelectorAll('rect[stroke]')].map(q=>bounds(q)),arrows:[...e.querySelectorAll('line[marker-end]')].map(q=>['x1','y1','x2','y2'].map(k=>Number(q.getAttribute(k))))};
   });
   assert.deepEqual(r.vector.view,[900,440]);assert.equal(r.vector.rects.length,2);assert.equal(r.vector.arrows.length,2);
 });
 await phase('actualFileOriginStoppedLockAndNoUnwantedCollision',{width:1280,height:800},async(p,r)=>{
   assert.ok(fs.existsSync(scene),'requires real exported stock JSON');
   execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',m,'--preset',id,'--preset-file',scene,'--out',file],{stdio:'inherit'});
   const bytes=fs.readFileSync(file);r.file={name:path.basename(file),bytes:bytes.length,sha256:h(bytes),inputJson:h(fs.readFileSync(scene))};assert.ok(bytes.length<3*1024*1024);
   const k='sf-canvas';await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
   await waitT(p,0,k);await settle(p);const initial=await read(p,k);proof(initial);
   const named=tid(p,'sf-preset-list').locator('[data-preset-id="'+id+'"]');await named.click();await waitT(p,0,k);assert.deepEqual(await read(p,k),initial);
   await playback(p,k).selectOption('2');
   await p.getByRole('button',{name:'运行',exact:true}).click();await waitT(p,5.55,k,true);
   await p.getByRole('button',{name:'暂停',exact:true}).click();await settle(p);
   const before=await read(p,k);proof(before);assert.equal(before.aStopped,1);
   await waitPlot(p,before.t,'sf-uplot');const pre=await chart(p,'sf-uplot');
   await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await waitT(p,before.t+1/60,k);await settle(p);
   const after=await read(p,k);proof(after);near(after.xA,before.xA);near(after.xB-before.xB,.1);
   await waitPlot(p,after.t,'sf-uplot');
   assert.equal(await tid(p,'sf-chase-minGap').innerText(),'11.900 m');assert.equal(await tid(p,'sf-chase-firstCoVelocityTime').innerText(),'3.900 s');
   assert.equal(await tid(p,'sf-chase-firstMeetTime').innerText(),'—');
   const a=tid(p,'sf-scope-channel-a'),b=tid(p,'sf-scope-channel-b');
   await a.selectOption('deltaX');await b.selectOption('minGap');await waitPlot(p,after.t,'sf-uplot');await settle(p);
   assert.deepEqual(await read(p,k),after);
   const controls=tid(p,'sf-chase-readouts');
   r.output={before,after,pre,plot:await chart(p,'sf-uplot'),channels:[await a.inputValue(),await b.inputValue()],gapNow:await tid(p,'sf-chase-gap').innerText(),
      lesson:await controls.innerText(),layerClicksOffered:await tid(p,'sf-layer-eventPins').count(),image:await shot(p,'07-M01-stock-file-locked-A-actual-gap.png')};
   await p.getByRole('button',{name:'复位',exact:true}).click();await waitT(p,0,k);assert.deepEqual(await read(p,k),initial);
   await p.reload({waitUntil:'domcontentloaded'});await waitT(p,0,k);assert.deepEqual(await read(p,k),initial);r.resetAndReload=true;
 },true);
 report.result=report.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'COMPLETED_SCOPED_NATIVE_NOT_STRICT';
 if(report.holds.length)process.exitCode=1;
}catch(e){report.result='HOLD_PRECHECK';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await br?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({result:report.result,error:report.error,holds:report.holds,phases:report.phases.map(({name,error})=>({name,error}))}));
}
