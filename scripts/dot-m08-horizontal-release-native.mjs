import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='mech-spring-separation',stock='horizontal-natural-length-sep';
const base='ee78f3842c3a0b81e32a50369ebac9943d557d67',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const old='ac561dc73e919799202f09ce24c25214ee0a8433';
const dir=path.resolve('artifacts/v4-m08-horizontal-release-luna-a'),dist='apps/web/dist';
const html=path.join(dir,'m08-horizontal-stock-real.html'), scene=path.join(dir,'m08-horizontal-user-scene.json');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),hash(fs.readFileSync(n))]];
});
fs.mkdirSync(dir,{recursive:true});
const report={scope:'Only civilian M08 horizontal two-block ideal classroom contact/release. Scoped native witnesses, no strict admission.',
 base,source:git('rev-parse','HEAD'),old:{source:old,matrixAndRealMotion:[47347270427,15849480337],transportAndMeasurements:[47347270427,15847794265]},
 phases:[],holds:[]};
const tid=(p,k)=>p.getByTestId(k),cv=(p,k='simulation-canvas')=>tid(p,k);
const near=(x,y,e=1e-9)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,x+' vs '+y);
const V=Math.sqrt(10), freeW=Math.sqrt(30), release=Math.PI/(2*V), period=2*Math.PI/freeW;
const paint=(p,k='simulation-canvas')=>cv(p,k).evaluate(e=>JSON.parse(e.dataset.springRendered||'null'));
const waitT=(p,t,k='simulation-canvas',min=false)=>p.waitForFunction(({k,t,min})=>{
 const x=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.springRendered||'null');
 return x&&(min?x.t>=t:Math.abs(x.t-t)<1e-8);
},{k,t,min});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const note=async(p,file,loc)=>{
 const b=loc?await loc.screenshot({type:'png'}):await p.screenshot({type:'png'});
 fs.writeFileSync(path.join(dir,file),b);return {file,sha256:hash(b),bytes:b.length};
};
const bitmap=(p,k='simulation-canvas')=>cv(p,k).evaluate(e=>e.toDataURL());
const annot=(p,k='contact')=>p.locator('[data-formula-id="'+k+'"] annotation').allTextContents();
const info=(p,k='simulation-canvas')=>cv(p,k).evaluate(e=>{
 const rect=e.getBoundingClientRect();const elems={};
 for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
   const l=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
   if(l?.width&&l?.height)elems[id]={x:l.left,y:l.top,r:l.right,b:l.bottom};
 }
 return {state:JSON.parse(e.dataset.springRendered||'null'),view:JSON.parse(e.dataset.springViewport||'null'),
   autoFit:e.dataset.springAutoFit,rect:{x:rect.left,y:rect.top,r:rect.right,b:rect.bottom},elems,ink:window.__springInk};
});
const verify=(s,x0=1)=>{
 assert.equal(s.inclineDeg,0);assert.equal(s.externalForce,0);near(s.initialComp,x0);
 const t=s.t, v=x0*V,free=t>=release,dt=t-release;
 assert.equal(s.separated,free?1:0);assert.equal(s.terminal,0);
 if(free){
   near(s.s1,v/freeW*Math.sin(freeW*dt));near(s.s2,v*dt);
   near(s.v1,v*Math.cos(freeW*dt));near(s.v2,v);near(s.normalForceN,0);
   near(s.separationTime,release,1e-12);near(s.separationS,0,1e-12);near(s.separationV,v,1e-10);
 }else{
   near(s.s1,-x0*Math.cos(V*t));near(s.s2,s.s1);
   near(s.v1,v*Math.sin(V*t));near(s.v2,s.v1);near(s.normalForceN,20*x0*Math.cos(V*t));
   assert.ok(!Object.hasOwn(s,'separationTime'));
 }
 near(s.gap,s.s2-s.s1);assert.ok(s.gap>=0);
 near(s.energy,15*x0*x0,1e-10);near(s.externalWork,0,1e-12);
 near(s.relativeVelocity,s.v2-s.v1,1e-10);
};
let br,server,origin;
async function stage(name,viewport,fn,offline=false){
 const r={name,viewport,offline,errors:[],network:[]};report.phases.push(r);
 const ctx=await br.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',w=>{const u=w.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.network.push(u);});
 await p.addInitScript(()=>{
   window.__m08Input=[];
   for(const kind of ['keydown','click','pointerdown','pointerup','change'])document.addEventListener(kind,e=>{
     const n=e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('button')?.textContent?.trim();
     if(n&&window.__m08Input.length<260)window.__m08Input.push([kind,n,e.isTrusted,e.key??null]);
   },true);
   const T=CanvasRenderingContext2D.prototype,n={begin:T.beginPath,pt:T.moveTo,line:T.lineTo,fill:T.fill,clear:T.clearRect,bg:T.fillRect,text:T.fillText};
   const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
   const screen=(s,x,y)=>{const t=s.getTransform(),r=s.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/s.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/s.canvas.height};};
   T.fillRect=function(x,y,w,h){if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__springInk={bodies:[],labels:[]};return n.bg.apply(this,arguments);};
   T.clearRect=function(){if(tagged(this.canvas))window.__springInk={bodies:[],labels:[]};return n.clear.apply(this,arguments);};
   T.beginPath=function(){if(tagged(this.canvas))this.__m08Path=[];return n.begin.apply(this,arguments);};
   T.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.pt.apply(this,arguments);};
   T.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m08Path)this.__m08Path.push(screen(this,x,y));return n.line.apply(this,arguments);};
   T.fill=function(){
      const ink=window.__springInk, id=(typeof this.fillStyle==='string'?{'#bfdbfe':1,'#fbcfe8':2}[this.fillStyle]:undefined)??{'#38bdf8':1,'#f472b6':2}[this.strokeStyle];
      if(ink&&tagged(this.canvas)&&id&&this.__m08Path?.length===4&&ink.bodies.length<8){
        const pts=this.__m08Path;ink.bodies.push({id,pts,x:Math.min(...pts.map(p=>p.x)),r:Math.max(...pts.map(p=>p.x)),
          y:Math.min(...pts.map(p=>p.y)),b:Math.max(...pts.map(p=>p.y))});
      }
      return n.fill.apply(this,arguments);
   };
   T.fillText=function(t,x,y){
      const ink=window.__springInk;
      if(ink&&tagged(this.canvas)&&ink.labels.length<150){
        const p=screen(this,x,y),b=this.measureText(t);
        ink.labels.push({t:String(t),font:this.font,x:p.x-b.actualBoundingBoxLeft,r:p.x+b.actualBoundingBoxRight,
          y:p.y-b.actualBoundingBoxAscent,b:p.y+b.actualBoundingBoxDescent});
      }
      return n.text.apply(this,arguments);
   };
 });
 try{
   await fn(p,r);
   assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);
   r.result='PASS_SCOPED_NATIVE_NOT_STRICT';
 }catch(e){
   r.result='HOLD';r.error=String(e.stack??e);report.holds.push(name);
   try{r.stopped=await note(p,name+'-stopped.png');}catch{}
 }finally{
   try{r.input=await p.evaluate(()=>window.__m08Input);}catch{}
   await ctx.close();
 }
}
async function selectStock(p,projector=false){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await waitT(p,0);await settle(p);
 if(projector){
   await tid(p,'btn-tools-menu').click();
   if((await tid(p,'btn-theme').innerText()).includes('黑板'))await tid(p,'btn-theme').click();
   await tid(p,'btn-tools-menu').click();await settle(p);
 }
 const s=await paint(p);verify(s);return s;
}
const toPt=(d,x,y)=>{
 const v=d.view,a=.24*Math.min(v.width,v.height)*v.scale;
 return [d.rect.x+.45*v.width+v.offsetX+x*a,d.rect.y+.5*v.height+v.offsetY-y*a];
};
const steps=async(p,start,end,key='simulation-canvas')=>{
 const b=key==='sf-canvas'?p.getByRole('button',{name:'单步',exact:true}):tid(p,'topbar').getByTestId('btn-step');
 for(let i=start+1;i<=end;i++){await b.press('Enter');await waitT(p,i/60,key);}
};
const plotWait=(p,n,t,id='uplot-container')=>p.waitForFunction(({n,t,id})=>{
 const x=document.querySelector('[data-testid="'+id+'"]')?.dataset;
 return x&&Number(x.sampleCount)===n&&Math.abs(Number(x.lastSampleT)-t)<1e-9&&x.scopeTimeType==='elapsed';
},{n,t,id});
async function nativePlot(p,id='uplot-container'){
 const w=tid(p,id);return w.evaluate(e=>({n:Number(e.dataset.sampleCount),t:Number(e.dataset.lastSampleT),timeType:e.dataset.scopeTimeType,
   a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,visibility:getComputedStyle(e).visibility,canvas:!!e.querySelector('canvas')}));
}
async function channel(p,id,target){
 const w=tid(p,id);
 for(let i=0;i<9&&(await w.getAttribute('data-channel-key'))!==target;i++)await w.click();
 assert.equal(await w.getAttribute('data-channel-key'),target);
}
async function drawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,key,n){
 const q=p.waitForEvent('download');await tid(p,key).click();const d=await q;
 await d.saveAs(path.join(dir,n));const b=fs.readFileSync(path.join(dir,n));
 return {file:n,sha256:hash(b),bytes:b.length,name:d.suggestedFilename()};
}
const bodyFits=(d)=>{
 const labels=d.ink?.labels.filter(x=>x.t==='m₁'||x.t==='m₂'||/^分离 |^间隙 /.test(x.t))??[];
 const b=d.ink?.bodies.filter(x=>x.id===1||x.id===2)??[];
 const boxes=Object.entries(d.elems).filter(([k])=>k.startsWith('fullscreen-')||k==='story-hud');
 const clip=[];
 for(const [name,shapes] of [['block',b],['label',labels]]){
   for(const m of shapes){
     const q={x:m.x+d.rect.x,y:m.y+d.rect.y,r:m.r+d.rect.x,b:m.b+d.rect.y};
     const target=name+':'+(m.id??m.t);
     if(q.x<d.rect.x||q.r>d.rect.r||q.y<d.rect.y||q.b>d.rect.b)clip.push({target,cause:'canvas-edge',base:q});
     for(const [key,o] of boxes){
       if(Math.min(q.r,o.r)-Math.max(q.x,o.x)>.5&&Math.min(q.b,o.b)-Math.max(q.y,o.y)>.5)clip.push({target,cause:key,base:q,overlay:o});
     }
   }
 }
 return {bodies:b.length,labels:labels.length,clip};
};
try{
 const seal=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(seal.source,sealed);assert.equal(seal.run,'47417328507');
 assert.equal(seal.distSha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
 assert.equal(seal.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(seal.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(git('merge-base',base,report.source),base);
 const paths=['simulations/mech-spring-separation','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts',
   'apps/web/src/stage/AutoFbdOverlay.tsx','apps/web/src/components/RightControlPanel.tsx','apps/web/src/components/ExportStudioDrawer.tsx',
   'apps/singlefile-exporter','packages/sim-sdk','packages/export-studio/src/svgRenderer.ts','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',sealed,report.source,'--',...paths),'');
 const stagePath='apps/web/src/components/SimulationStage.tsx';
 const delta=git('diff','--unified=0',sealed,report.source,'--',stagePath);
 assert.ok(delta.includes('rippleStockStory')&&delta.includes("beat.id === 'zero-angle-equilibrium'")&&delta.includes('inclineMassText'));
 assert.ok(!delta.split('\n').some(x=>/^[+-](?![+-]).*(springStage|springAutomatic|springRendered|mech-spring-separation)/.test(x)));
 assert.equal(git('diff','--name-only',old,report.source,'--','simulations/mech-spring-separation'),'');
 report.provenance={...seal,paths,stageDiffSha256:hash(delta),stageDelta:'M11, W02 and B4 incline guards in exact compared sources; no M08 branch or shared plot change'};
 report.physics={release,freeBlock1Period:period,firstFreeCycleEnd:release+period};
 const host=await startDistServer();server=host.server;origin=host.origin;br=await launchBrowser();report.browser=br.version();

 await stage('stockGeneratedCompactStory1',{width:1024,height:576},async(p,r)=>{
   const init=await selectStock(p,true);
   await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
   const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/水平弹簧双物块无外力分离/});
   await beat.click();await waitT(p,0);await settle(p);
   assert.equal(await beat.getAttribute('aria-current'),'step');assert.equal(await tid(p,'story-progress').innerText(),'1/6');
   const a=await info(p);assert.deepEqual(a.state,init);r.before={...a,fit:bodyFits(a),original:await note(p,'01-M08-stock-story1-initial-1024-projector.png')};
   const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await waitT(p,.91,'simulation-canvas',true);
   await play.click();await settle(p);const b=await info(p);verify(b.state);assert.ok(b.state.gap>.6);
   assert.deepEqual(await paint(p),b.state);r.after={...b,fit:bodyFits(b),original:await note(p,'02-M08-stock-story1-real-free-1024-projector.png')};
   await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();
   await tid(p,'preset-select').waitFor();await settle(p);r.exit={select:await tid(p,'preset-select').inputValue(),state:await paint(p)};
   assert.equal(r.before.fit.bodies,2);assert.equal(r.after.fit.bodies,2);
   assert.deepEqual(r.before.fit.clip,[]);assert.deepEqual(r.after.fit.clip,[]);
 });

 await stage('nativeCompressionGripAndSameRenderReleasePlot',{width:1280,height:720},async(p,r)=>{
   const initial=await selectStock(p), d=await info(p);
   const drag0=toPt(d,-1,.4),drag1=toPt(d,-.7,.4);
   const hit=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,drag0);
   assert.equal(hit,'simulation-canvas');
   await p.mouse.move(...drag0);await settle(p);
   await p.mouse.down();await p.mouse.move(...drag1,{steps:5});await p.mouse.up();
   await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.springRendered).initialComp-.7)<1e-7);
   await settle(p);const changed=await paint(p);verify(changed,.7);
   r.drag={drag0,drag1,hit,changed,original:await note(p,'03-M08-native-compression-grip-0.7m.png')};
   await tid(p,'preset-select').selectOption(stock);await waitT(p,0);await settle(p);
   assert.deepEqual(await paint(p),initial);
   const expand=tid(p,'btn-expand-oscilloscope');
   if(await expand.isVisible())await expand.click();
   const scope=tid(p,'floating-scope-dock');await scope.waitFor();
   await steps(p,0,29);await plotWait(p,30,29/60);await settle(p);
   const pre=await paint(p);verify(pre);const cp=await nativePlot(p);
   assert.equal(cp.a,'normalForceN');assert.equal(cp.b,'a1');
   assert.equal(await scope.getAttribute('data-scope-units'),'separate');
   assert.ok((await annot(p)).some(x=>x.includes(pre.normalForceN.toFixed(3))&&x.includes('共同运动')));
   r.before={pre,cp,ann:await annot(p),original:await note(p,'04-M08-contact-workbench-force-plot.png')};
   await steps(p,29,30);await plotWait(p,31,.5);await settle(p);
   const at=await paint(p);verify(at);assert.ok(at.gap>0&&at.gap<.000002);
   const cc=await nativePlot(p);const formula=await annot(p);
   assert.ok(formula.some(s=>s.includes('F_N=0.000')&&s.includes('5.53\\times 10^{-7}')&&s.includes('分离后自由运动')),JSON.stringify(formula));
   r.at={at,cc,formula};
   await steps(p,30,44);await plotWait(p,45,44/60);await settle(p);
   const post=await paint(p);verify(post);assert.ok(post.gap>.1&&post.v2-post.v1>1);
   const last=await nativePlot(p);
   await channel(p,'scope-channel-a','v1');await channel(p,'scope-channel-b','v2');
   await p.waitForFunction(()=>{const d=document.querySelector('[data-testid=uplot-container]')?.dataset;return d?.plotChannelA==='v1'&&d?.plotChannelB==='v2';});
   await plotWait(p,45,44/60);await settle(p);
   const mixed=await nativePlot(p);assert.equal(await scope.getAttribute('data-scope-units'),'shared');
   assert.deepEqual(await paint(p),post);assert.equal(mixed.t,last.t);assert.equal(mixed.n,last.n);
   const units=[await tid(p,'scope-channel-a').innerText(),await tid(p,'scope-channel-b').innerText()];
   assert.ok(units.every(x=>x.includes('m/s')&&!x.includes('m/s²')));
   r.after={post,last,mixed,units,original:await note(p,'05-M08-free-workbench-two-actual-velocities.png')};
 });

 await stage('actualStockSceneAndNativeWorksheet',{width:1280,height:720},async(p,r)=>{
   await selectStock(p);await drawer(p);await tid(p,'tab-export-json').click();
   r.json=await download(p,'btn-download-json',path.basename(scene));const raw=JSON.parse(fs.readFileSync(scene,'utf8'));
   assert.equal(raw.modelId,model);for(const [k,v] of Object.entries({mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:0}))assert.equal(raw.params[k],v,k);
   r.userScene=raw;
   await tid(p,'tab-export-svg').click();const pv=tid(p,'svg-preview-box').locator('svg').first();await pv.waitFor();
   r.svg=await download(p,'btn-download-svg','m08-horizontal-contact-worksheet.svg');
   r.preview=await note(p,'06-M08-contact-actual-workbook-preview.png',pv);
   const original=path.join(dir,r.svg.file);await p.goto(pathToFileURL(original).href,{waitUntil:'domcontentloaded'});await settle(p);
   r.sheet=await note(p,'07-M08-contact-native-svg-original.png',p.locator('svg'));
   const g=await p.locator('svg').evaluate(svg=>{
     const points=e=>e.getAttribute('points').trim().split(/\s+/).map(q=>q.split(',').map(Number));
     const blocks=[...svg.querySelectorAll('polygon')].map(points).filter(x=>x.length===4);
     const spring=[...svg.querySelectorAll('polyline')].map(points).find(x=>x.length>=65);
     return {size:[svg.width.baseVal.value,svg.height.baseVal.value],blocks,spring:{first:spring?.[0],last:spring?.at(-1),count:spring?.length},
      labels:[...svg.querySelectorAll('text')].map(x=>({text:x.textContent,x:Number(x.getAttribute('x')),y:Number(x.getAttribute('y'))}))};
   });
   r.vector=g;assert.deepEqual(g.size,[960,540]);assert.equal(g.blocks.length,2);assert.equal(g.spring.count,68);
   assert.ok(g.labels.some(x=>x.text==='m₁')&&g.labels.some(x=>x.text==='m₂'));
   const [a,b]=g.blocks;
   near(Math.max(...a.map(x=>x[0])),Math.min(...b.map(x=>x[0])),.003);
   near(g.spring.last[0],Math.min(...a.map(x=>x[0])),.004);
   assert.ok(!/\b(?:NaN|Infinity)\b/.test(fs.readFileSync(original,'utf8')));
 });

 await stage('actualOfflineStockReleaseAndLayers',{width:1280,height:800},async(p,r)=>{
   const ap=['apps/singlefile-exporter/export.mjs','--model',model,'--preset',stock,'--out',html];
   if(fs.existsSync(scene))ap.push('--preset-file',scene);
   execFileSync(process.execPath,ap,{stdio:'inherit'});const raw=fs.readFileSync(html);
   r.html={bytes:raw.length,sha256:hash(raw),file:path.basename(html),actualUserScene:fs.existsSync(scene)};
   assert.ok(raw.length<3*1024*1024);
   await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
   const id='sf-canvas';await waitT(p,0,id);await settle(p);
   const initial=await paint(p,id);verify(initial);
   const named=tid(p,'sf-preset-list').locator('[data-preset-id="'+stock+'"]');await named.click();await waitT(p,0,id);
   assert.deepEqual(await paint(p,id),initial);
   const readouts=tid(p,'sf-spring-readouts');
   await steps(p,0,29,id);await plotWait(p,30,29/60,'sf-uplot');await settle(p);
   let before=await paint(p,id);verify(before);
   near(Number(await readouts.getAttribute('data-sample-time')),before.t);assert.match(await readouts.innerText(),/共同运动/);
   r.before={state:before,nativeForce:await tid(p,'sf-spring-normalForceN').innerText(),plot:await nativePlot(p,'sf-uplot')};
   await steps(p,29,30,id);await plotWait(p,31,.5,'sf-uplot');await settle(p);
   const at=await paint(p,id);verify(at);assert.ok(at.gap>0&&at.gap<.000002);
   assert.match(await readouts.innerText(),/自由相/);
   r.at={at,time:await readouts.getAttribute('data-sample-time'),n:await tid(p,'sf-spring-normalForceN').innerText(),ann:await annot(p)};
   near(Number(r.at.time),at.t);assert.equal(r.at.n,'0.000 N');
   await steps(p,30,44,id);await plotWait(p,45,44/60,'sf-uplot');await settle(p);
   const post=await paint(p,id);verify(post);assert.ok(post.gap>.1);
   const a=tid(p,'sf-scope-channel-a'),b=tid(p,'sf-scope-channel-b');
   await a.selectOption('v1');await b.selectOption('v2');await plotWait(p,45,44/60,'sf-uplot');await settle(p);
   assert.equal(await a.inputValue(),'v1');assert.equal(await b.inputValue(),'v2');
   assert.equal(await tid(p,'sf-spring-v1').innerText(),post.v1.toFixed(3)+' m/s');
   assert.equal(await tid(p,'sf-spring-v2').innerText(),post.v2.toFixed(3)+' m/s');
   assert.equal(await tid(p,'sf-spring-gap').innerText(),post.gap.toFixed(3)+' m');
   r.post={post,readoutClock:await readouts.getAttribute('data-sample-time'),scope:await nativePlot(p,'sf-uplot'),
      original:await note(p,'08-M08-file-origin-free-state-and-two-velocities.png')};
   near(Number(r.post.readoutClock),post.t);
   const pins=tid(p,'sf-layer-eventPins'),geom=tid(p,'sf-layer-construction');
   assert.equal(await pins.isChecked(),true);assert.equal(await geom.isChecked(),true);
   const active=await bitmap(p,id);
   await pins.click();await settle(p);const noPins=await bitmap(p,id);assert.notEqual(noPins,active);assert.deepEqual(await paint(p,id),post);
   await geom.click();await settle(p);const noGeom=await bitmap(p,id);assert.notEqual(noGeom,noPins);assert.deepEqual(await paint(p,id),post);
   await geom.click();await pins.click();await settle(p);assert.equal(await bitmap(p,id),active);
   r.layers={unchangedState:true,exactRestoration:true,native:[hash(active),hash(noPins),hash(noGeom)]};
   await p.getByRole('button',{name:'复位',exact:true}).click();await waitT(p,0,id);
   assert.deepEqual(await paint(p,id),initial);await p.reload({waitUntil:'domcontentloaded'});await waitT(p,0,id);
   assert.deepEqual(await paint(p,id),initial);r.resetAndReload=true;
 },true);
 report.result=report.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'COMPLETED_SCOPED_NATIVE_NOT_STRICT';
 if(report.holds.length)process.exitCode=1;
}catch(e){report.result='HOLD_PRECHECK';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await br?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({result:report.result,error:report.error,holds:report.holds,phases:report.phases.map(({name,error})=>({name,error}))}));
}
