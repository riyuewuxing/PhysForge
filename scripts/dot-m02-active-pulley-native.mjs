import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='mech-dynamic-equilibrium',preset='active-pulley-symmetry';
const base='6e9cc26e5d650c1f076bdead7eb78da559489cc3',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const dist='apps/web/dist',root=path.resolve('artifacts/v4-m02-active-pulley-luna-a');
const actualJson=path.join(root,'m02-active-stock-visible-analysis.json'),html=path.join(root,'m02-active-stock-real-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),hash(fs.readFileSync(n))]];
});
fs.mkdirSync(root,{recursive:true});
const report={scope:'Only stock M02 active ideal light-pulley symmetry; parameter clock is not physical motion. No strict admission.',
 base,head:git('rev-parse','HEAD'),sealed,retained:{matrixAndVideo:[47347270427,15847759603],transportAndReference:[47347270427,15847193879],independentBranches:[47064386987,15699516118],retainedExactSvg:[47425698205,15889383684]},phases:[],holds:[]};
const tid=(p,k)=>p.getByTestId(k);
const cv=(p,key='simulation-canvas')=>tid(p,key);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=(p,key='simulation-canvas')=>cv(p,key).evaluate(e=>JSON.parse(e.dataset.equilibriumRendered||'null'));
const info=(p,key='simulation-canvas')=>cv(p,key).evaluate(e=>{
 const r=e.getBoundingClientRect();
 const boxes={};
 for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
  const q=document.querySelector('[data-testid="'+id+'"]'),a=q?.getBoundingClientRect();if(a?.width&&a.height) boxes[id]={left:a.left,top:a.top,right:a.right,bottom:a.bottom};
 }
 return {s:JSON.parse(e.dataset.equilibriumRendered||'null'),vp:JSON.parse(e.dataset.equilibriumViewport||'null'),view:e.dataset.equilibriumView,
  rect:{left:r.left,top:r.top,width:r.width,height:r.height,dpr:devicePixelRatio},boxes,paint:window.__m02Last};
});
const bitmap=(p,key='simulation-canvas')=>cv(p,key).evaluate(e=>e.toDataURL());
const tick=k=>k*Math.PI/180;
const near=(a,b,e,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,msg+': '+a+' vs '+b);
const midpoint=47.5,amplitude=37.5,phi=Math.asin((45-midpoint)/amplitude);
const oracle=(s,theta)=>{
 assert.equal(s.solutionDefined,1);
 assert.ok(s.angleDeg>=10&&s.angleDeg<=85);
 if(theta!==undefined)near(s.angleDeg,theta,1e-7,'independent physical angle');
 const angle=tick(s.angleDeg),T=19.6/(2*Math.sin(angle));
 near(s.force1,T,1e-9,'left tension');near(s.force2,T,1e-9,'right tension');
 assert.equal(s.force1,s.force2);near(s.minPullForceN,9.8,1e-12,'90° limit is 9.8 N');
 assert.ok(T>s.minPullForceN);near(s.netResidualN,0,1e-10,'real force closure');
 near(2*T*Math.sin(angle),19.6,1e-12,'vertical resultant balances weight');
 assert.ok(!Object.hasOwn(s,'rodAxialForceN'));
};
const demoAngle=t=>midpoint+amplitude*Math.sin(.9*t+phi);
const note=async(p,file,locator)=>{
 const b=locator?await locator.screenshot({type:'png'}):await p.screenshot({type:'png'});
 fs.writeFileSync(path.join(root,file),b);return {file,sha256:hash(b),bytes:b.length};
};
const waitState=(p,w,key='simulation-canvas')=>p.waitForFunction(({key,w})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.equilibriumRendered||'null');
 return s&&Number.isFinite(s.minPullForceN)&&(w.t===undefined||Math.abs(s.t-w.t)<1e-8)&&
   (w.angle===undefined||Math.abs(s.angleDeg-w.angle)<1e-7)&&(w.min===undefined||s.t>=w.min);
},{key,w});
const waitView=(p,name,key='simulation-canvas')=>p.waitForFunction(({key,name})=>document.querySelector('[data-testid="'+key+'"]')?.dataset.equilibriumView===name,{key,name});
const coords=(v,x,y)=>{
 const d=Math.min(v.vp.width,v.vp.height)*.24*v.vp.scale;
 return [v.rect.left+.45*v.vp.width+v.vp.offsetX+x*d,v.rect.top+.5*v.vp.height+v.vp.offsetY-y*d];
};
const stock=async p=>{
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(preset);await waitState(p,{t:0,angle:45});await settle(p);
 const s=await state(p);oracle(s);near(s.force1,13.859292911256334,1e-10,'stock exact equal tension');return s;
};
async function download(p,testid,file){
 const op=p.waitForEvent('download');await tid(p,testid).click();const d=await op;
 const dest=path.join(root,file);await d.saveAs(dest);const b=fs.readFileSync(dest);
 return {file,sha256:hash(b),bytes:b.length,name:d.suggestedFilename()};
}
async function exportDrawer(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function openLayers(p){
 const q=tid(p,'right-control-panel').locator('summary').filter({hasText:/更多参数与图层/});
 assert.equal(await q.count(),1,'actual inspector disclosure');
 if(!await q.evaluate(e=>e.parentElement.open))await q.click();
}
const reset=p=>tid(p,'topbar').getByTestId('btn-reset').click();
const step=(p,key='simulation-canvas')=>key==='sf-canvas'?p.getByRole('button',{name:'单步',exact:true}).press('Enter'):tid(p,'topbar').getByTestId('btn-step').press('Enter');
let browser,server,origin;
async function phase(name,viewport,fn,offline=false){
 const r={name,viewport,errors:[],otherNetwork:[]};report.phases.push(r);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.otherNetwork.push(u);});
 await p.addInitScript(()=>{
  const cp=CanvasRenderingContext2D.prototype,orig=cp.fillText;
  const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const pos=(ctx,x,y)=>{
   const q=ctx.getTransform(),b=ctx.canvas.getBoundingClientRect();
   return {x:(q.a*x+q.c*y+q.e)*(b.width/ctx.canvas.width),y:(q.b*x+q.d*y+q.f)*(b.height/ctx.canvas.height)};
  };
  const fill=cp.fillRect,clear=cp.clearRect,stroke=cp.stroke,mp=cp.moveTo,lp=cp.lineTo,arc=cp.arc,bp=cp.beginPath;
  cp.fillRect=function(x,y,w,h){ if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__m02Last={labels:[],segments:[],circles:[]};return fill.apply(this,arguments);};
  cp.clearRect=function(...a){if(tagged(this.canvas))window.__m02Last={labels:[],segments:[],circles:[]};return clear.apply(this,a);};
  cp.beginPath=function(...a){if(tagged(this.canvas))this.__m02Path=[];return bp.apply(this,a);};
  cp.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m02Path)this.__m02Path.push(pos(this,x,y));return mp.apply(this,arguments);};
  cp.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m02Path)this.__m02Path.push(pos(this,x,y));return lp.apply(this,arguments);};
  cp.arc=function(x,y,r,...a){const o=window.__m02Last;if(o&&tagged(this.canvas)&&o.circles.length<600)o.circles.push({position:pos(this,x,y),r,stroke:this.strokeStyle,fill:this.fillStyle});return arc.apply(this,arguments);};
  cp.stroke=function(...a){const o=window.__m02Last;if(o&&tagged(this.canvas)&&this.__m02Path?.length===2&&o.segments.length<2500)o.segments.push({points:this.__m02Path,ink:this.strokeStyle,px:this.lineWidth,dash:this.getLineDash()});return stroke.apply(this,a);};
  cp.fillText=function(t,x,y,...rest){
   const o=window.__m02Last;
   if(o&&tagged(this.canvas)&&o.labels.length<800){
    const p=pos(this,x,y),b=this.measureText(t);
    o.labels.push({t:String(t),font:this.font,at:p,ink:this.fillStyle,box:{left:p.x-b.actualBoundingBoxLeft,right:p.x+b.actualBoundingBoxRight,top:p.y-b.actualBoundingBoxAscent,bottom:p.y+b.actualBoundingBoxDescent}});
   }
   return orig.call(this,t,x,y,...rest);
  };
  window.__proofInput=[];
  for(const k of ['pointerdown','pointerup','click','keydown','input'])document.addEventListener(k,e=>{
   const node=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(node&&window.__proofInput.length<100)window.__proofInput.push([k,node,e.isTrusted,e.key??null]);
  },true);
 });
 try{await fn(r,p);assert.deepEqual(r.errors,[]);assert.deepEqual(r.otherNetwork,[]);r.result='PASS_SCOPED_NATIVE_NOT_STRICT';}
 catch(e){r.result='HOLD';r.error=String(e.stack??e);report.holds.push(name);try{r.stopped=await note(p,name+'-stopped.png');}catch{}}
 finally{try{r.input=await p.evaluate(()=>window.__proofInput);}catch{}await ctx.close();}
}
const small={width:1280,height:720};
try{
 const b=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(b.source,sealed);assert.equal(b.run,'47417328507');
 assert.equal(b.distSha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
 assert.equal(b.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(b.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(git('merge-base',base,report.head),base);
 const pp='simulations/mech-dynamic-equilibrium';
 const paths=[pp+'/engine.ts',pp+'/analysis.ts',pp+'/presets.ts','packages/sim-sdk','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts',
  'apps/web/src/components/ExportStudioDrawer.tsx','packages/export-studio/src/svgRenderer.ts','apps/singlefile-exporter/export.mjs','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',sealed,report.head,'--',...paths),'');
 assert.equal(git('rev-parse',report.head+':'+pp+'/plugin.ts'),'910267c83c6fa79025dc23001f43a455734a0fbb');
 const onlyHinge=git('diff','--unified=0',sealed,report.head,'--',pp+'/plugin.ts');
 assert.ok(onlyHinge.includes('usesStockHingedWorksheet')&&onlyHinge.includes('worksheetAnglePlot'));
 assert.ok(!onlyHinge.split('\n').some(l=>/^[+-](?![+-]).*active-pulley/.test(l)));
 for(const f of ['apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx']){
   const delta=git('diff','--unified=0',sealed,report.head,'--',f).split('\n').filter(x=>/^[+-](?![+-])/.test(x));
   assert.equal(delta.length,2);assert.ok(delta.every(l=>l.includes('generator-readouts')));
 }
 const stage='apps/web/src/components/SimulationStage.tsx', delta=git('diff','--unified=0',sealed,report.head,'--',stage);
 assert.ok(delta.includes("beat.id === 'zero-angle-equilibrium'")&&delta.includes('rippleStockStory')&&delta.includes('lcAxisSpacing'));
 assert.ok(!delta.split('\n').some(l=>/^[+-](?![+-]).*mech-dynamic-equilibrium|^[+-](?![+-]).*equilibriumRendered/.test(l)));
 report.provenance={...b,exactPaths:paths,fullSharedStageDeltaSha256:hash(delta),latestPlugin:git('rev-parse',report.head+':'+pp+'/plugin.ts'),
   changedPluginBranch:'hinged-rod-only worksheet already has actual active SVG byte-exact negative control'};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;browser=await launchBrowser();report.browser=browser.version();


 const phaseViewport={width:1280,height:720};
 function visualBoxes(z){
   const leaves=z.paint.labels.filter(x=>/张力|T₁|T₂|mg=|力矢量|θ=/.test(x.t));
   const circles=z.paint.circles;
   const row=[];
   for(const l of leaves){
     const q={left:l.box.left+z.rect.left,right:l.box.right+z.rect.left,top:l.box.top+z.rect.top,bottom:l.box.bottom+z.rect.top};
     if(q.left<z.rect.left-1||q.right>z.rect.left+z.rect.width+1||q.top<z.rect.top-1||q.bottom>z.rect.top+z.rect.height+1)row.push({mark:l.t,cause:'edge',q});
     for(const [key,b] of Object.entries(z.boxes)){
       if(Math.min(q.right,b.right)-Math.max(q.left,b.left)>1&&Math.min(q.bottom,b.bottom)-Math.max(q.top,b.top)>1)row.push({mark:l.t,cause:key,q,b});
     }
   }
   return {selectedLabels:leaves.length,circles:circles.length,overlap:row};
 }
 const checkMirror=z=>{
   const pair=z.paint.segments.filter(q=>q.ink==='#cbd5e1'||q.ink==='#334155').filter(q=>q.px<2.1).slice(0,2);
   const main=pair.filter(l=>l.points.length===2);
   assert.equal(main.length,2);const [a,b]=main.map(x=>x.points);
   near(a[0].x,b[0].x,1e-6,'common ideal pulley center');near(a[0].y,b[0].y,1e-6,'common symmetric origin');
   near(a[1].y,b[1].y,1e-6,'equal support height');
   near(a[1].x-a[0].x,-(b[1].x-b[0].x),1e-6,'mirror rope horizontal arms');
   return main;
 };

 await phase('compactGeneratedStory2AngleScan',{width:1024,height:576},async(r,p)=>{
   const initial=await stock(p);
   await tid(p,'btn-tools-menu').click();if((await tid(p,'btn-theme').innerText()).includes('黑板'))await tid(p,'btn-theme').click();
   await tid(p,'btn-tools-menu').click();await tid(p,'btn-fullscreen-speech').click();
   const toggle=tid(p,'btn-toggle-story');assert.equal(await toggle.isEnabled(),true);await toggle.click();
   const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/活结轻滑轮等张力律/});
   await beat.click();await waitState(p,{t:0,angle:45});await settle(p);
   assert.equal(await beat.getAttribute('aria-current'),'step');assert.equal(await tid(p,'story-progress').innerText(),'2/6');
   const began=await info(p);assert.deepEqual(began.s,initial);
   r.initial={...began,clearance:visualBoxes(began),original:await note(p,'01-M02-active-story2-stock-1024-projector.png')};
   const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
   await play.click();await waitState(p,{min:.64});await play.click();await settle(p);
   const z=await info(p);oracle(z.s,demoAngle(z.s.t));assert.ok(z.s.angleDeg>63);
   r.scan={...z,clearance:visualBoxes(z),original:await note(p,'02-M02-active-story2-actual-held-angle-1024.png')};
   await toggle.click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();
   await tid(p,'preset-select').waitFor();await settle(p);
   assert.deepEqual(await state(p),z.s);r.return={selection:await tid(p,'preset-select').inputValue(),sameExactHeldState:true};
   assert.ok(r.initial.clearance.selectedLabels>=6&&r.scan.clearance.selectedLabels>=6);
   assert.deepEqual(r.initial.clearance.overlap,[]);assert.deepEqual(r.scan.clearance.overlap,[]);
 });
 await phase('actualSymmetricGripAndIndependentScopes',phaseViewport,async(r,p)=>{
   const initial=await stock(p),v=await info(p);
   const from=coords(v,1.48*Math.cos(tick(45)),1.48*Math.sin(tick(45)));
   const to=coords(v,1.48*Math.cos(tick(32)),1.48*Math.sin(tick(32)));
   const target=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,from);
   assert.equal(target,'simulation-canvas');await p.mouse.move(...from);await settle(p);
   await p.mouse.down();await p.mouse.move(...to,{steps:6});await p.mouse.up();
   await waitState(p,{t:0,angle:32});await settle(p);const held=await state(p);oracle(held,32);
   const z=await info(p);const sym=checkMirror(z);
   await openLayers(p);
   const scan=p.getByRole('checkbox',{name:'连续准静态扫描',exact:true});assert.equal(await scan.isChecked(),false);
   const toggleVal=tid(p,'btn-toggle-formula-values');if((await toggleVal.getAttribute('aria-pressed'))==='false')await toggleVal.click();
   await settle(p);
   const latex=await p.locator('[data-formula-id="eq-law"] annotation').allTextContents();
   assert.ok(latex.some(t=>t.includes('T_1='+held.force1.toFixed(2))&&t.includes('T_2='+held.force2.toFixed(2))));
   r.drag={from,to,target,held,symmetricRopes:sym,actualFormula:latex,image:await note(p,'03-M02-active-trusted-angle-32deg.png')};
   await step(p);await waitState(p,{t:1/60,angle:32});const stepped=await state(p);oracle(stepped,32);
   near(stepped.force1,held.force1,1e-12,'manual angle remains exact when clock advances');r.manualStep=stepped;
   await tid(p,'preset-select').selectOption(preset);await waitState(p,{t:0,angle:45});await settle(p);
   assert.deepEqual(await state(p),initial);assert.equal(await scan.isChecked(),true);r.namedRestored=true;
   const expand=tid(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
   const dock=tid(p,'floating-scope-dock'),a=tid(p,'scope-channel-a'),b=tid(p,'scope-channel-b');await dock.waitFor();
   for(let i=1;i<=7;i++){await step(p);await waitState(p,{t:i/60});}
   await settle(p);const hs=await state(p);oracle(hs,demoAngle(hs.t));
   const data=()=>tid(p,'uplot-container').evaluate(e=>({t:Number(e.dataset.lastSampleT),n:Number(e.dataset.sampleCount),a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,time:e.dataset.scopeTimeType,u:e.closest('[data-testid=floating-scope-dock]').dataset.scopeUnits}));
   const ready=(a,b)=>p.waitForFunction(({a,b,t})=>{
     const q=document.querySelector('[data-testid=uplot-container]')?.dataset;return q?.plotChannelA===a&&q?.plotChannelB===b&&q.scopeTimeType==='elapsed'&&Number(q.sampleCount)===8&&Math.abs(Number(q.lastSampleT)-t)<1e-9;
   },{a,b,t:hs.t});
   await ready('force1','force2');const c0=await data();assert.equal(c0.u,'shared');
   await b.click();await ready('force1','angleDeg');const c1=await data();assert.equal(c1.u,'separate');
   await a.click();await ready('force2','angleDeg');const c2=await data();assert.equal(c2.u,'separate');
   assert.deepEqual(await state(p),hs);
   r.channels={c0,c1,c2,samePhysics:hs,labels:[await a.innerText(),await b.innerText()],image:await note(p,'04-M02-active-same-sample-mixed-plot.png')};
   await a.click();await a.click();await b.click();await b.click();await ready('force1','force2');
   assert.deepEqual(await data(),c0);assert.deepEqual(await state(p),hs);r.scopeRestored=true;
 });

 await phase('realCurrentJsonAndRetainedExactWorksheet',phaseViewport,async(r,p)=>{
   await stock(p);await openLayers(p);await waitView(p,'triangle');
   const target=tid(p,'equilibrium-layer-angle-curve');
   const initial=await state(p),before=await bitmap(p);await target.click();await waitView(p,'angle-curve');await settle(p);
   assert.deepEqual(await state(p),initial);assert.notEqual(await bitmap(p),before);
   const v=await info(p);assert.ok(v.paint.labels.some(x=>x.t==='T₁ / N')&&v.paint.labels.some(x=>x.t==='T₂ / N'));
   const g=v.paint.segments.filter(q=>['#38bdf8','#f472b6','#0369a1','#9d174d'].includes(q.ink));
   const pair=(x)=>g.filter(q=>q.ink===x).slice(-75).map(q=>q.points);
   const dark=pair('#38bdf8'),pink=pair('#f472b6');
   assert.equal(dark.length,75);assert.deepEqual(dark,pink,'the active ideal two traces are exactly the same physical function');
   r.analysis={realSameTraceEdges:dark.length,original:await note(p,'05-M02-active-true-coincident-analytic-curve.png')};
   await exportDrawer(p);await tid(p,'tab-export-media').click();
   r.json=await download(p,'btn-export-preset-json',path.basename(actualJson));
   const doc=JSON.parse(fs.readFileSync(actualJson,'utf8'));assert.equal(doc.modelId,model);
   for(const [k,v] of Object.entries({mode:'active-pulley-knot',mass:2,baseAngleDeg:30,sweepAngleDeg:45,autoSweep:true}))assert.equal(doc.params[k],v,k);
   assert.deepEqual(doc.visibleLayers,['ropes','triangle','angle-curve']);r.scene=doc;
   const worksheet=path.resolve('m02a-retained-print/after-active-pulley-symmetry.svg');
   const raw=fs.readFileSync(worksheet);
   assert.equal(hash(raw),'46f7c8ace0f68d3bca426994eee0dc83f02a776a3fc288d1e69733d8ee0a7830');
   fs.writeFileSync(path.join(root,'retained-active-pulley-real-worksheet.svg'),raw);
   await p.setViewportSize({width:900,height:860});await p.goto(pathToFileURL(worksheet).href,{waitUntil:'domcontentloaded'});await settle(p);
   const loc=p.locator('svg');
   r.sheet={actualReusedBeforeAndAfterHinge:[47425698205,15889383684],sha256:hash(raw),original:await note(p,'06-M02-active-native-retained-SVG-900x860.png',loc)};
   r.vector=await loc.evaluate(e=>{
     const bounds=q=>{const r=q.getBBox();return [r.x,r.y,r.x+r.width,r.y+r.height];};
     return {view:[e.width.baseVal.value,e.height.baseVal.value],labels:[...e.querySelectorAll('text')].map(q=>({t:q.textContent,b:bounds(q)})),arrows:e.querySelectorAll('line[marker-end]').length};
   });
   assert.deepEqual(r.vector.view,[900,860]);
   assert.equal(r.vector.arrows,6);assert.equal(r.vector.labels.filter(q=>q.t==='T₁=13.86N'||q.t==='T₂=13.86N').length,4);
 });

 await phase('fileOriginActiveStockEqualForcesAndViewLayers',{width:1280,height:800},async(r,p)=>{
   assert.ok(fs.existsSync(actualJson),'requires a genuine exported stock scene');
   execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--preset-file',actualJson,'--out',html],{stdio:'inherit'});
   const raw=fs.readFileSync(html);r.file={bytes:raw.length,sha256:hash(raw)};assert.ok(raw.length<3*1024*1024);
   await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
   await waitState(p,{t:0,angle:45},'sf-canvas');await waitView(p,'angle-curve','sf-canvas');await settle(p);
   const initial=await state(p,'sf-canvas');oracle(initial,45);
   const named=tid(p,'sf-preset-list').locator('[data-preset-id="'+preset+'"]');await named.click();await waitView(p,'triangle','sf-canvas');
   assert.deepEqual(await state(p,'sf-canvas'),initial);
   await p.getByRole('button',{name:'运行',exact:true}).click();await waitState(p,{min:.38},'sf-canvas');
   await p.getByRole('button',{name:'暂停',exact:true}).click();await settle(p);
   const a=await state(p,'sf-canvas');oracle(a,demoAngle(a.t));
   await step(p,'sf-canvas');await waitState(p,{t:a.t+1/60},'sf-canvas');await settle(p);
   const b=await state(p,'sf-canvas');oracle(b,demoAngle(b.t));
   const values=await p.locator('[data-formula-id="eq-law"] annotation').allTextContents();
   assert.ok(values.some(x=>x.includes('T_1='+b.force1.toFixed(2))&&x.includes('T_2='+b.force2.toFixed(2))));
   const one=await bitmap(p,'sf-canvas');await tid(p,'sf-layer-angle-curve').click();
   await waitView(p,'angle-curve','sf-canvas');await settle(p);const two=await bitmap(p,'sf-canvas');assert.notEqual(one,two);
   assert.deepEqual(await state(p,'sf-canvas'),b);
   r.native={paused:a,step:b,captions:values,image:await note(p,'07-M02-active-offline-real-equal-tension.png')};
   await tid(p,'sf-layer-angle-curve').click();await waitView(p,'triangle','sf-canvas');await settle(p);
   assert.equal(await bitmap(p,'sf-canvas'),one);assert.deepEqual(await state(p,'sf-canvas'),b);
   await p.getByRole('button',{name:'复位',exact:true}).click();await waitState(p,{t:0,angle:45},'sf-canvas');
   assert.deepEqual(await state(p,'sf-canvas'),initial);
   await p.reload({waitUntil:'domcontentloaded'});await waitState(p,{t:0,angle:45},'sf-canvas');await waitView(p,'angle-curve','sf-canvas');
   assert.deepEqual(await state(p,'sf-canvas'),initial);r.layersAndReset=true;
 },true);
 report.result=report.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'COMPLETED_SCOPED_NATIVE_NOT_STRICT';
 if(report.holds.length)process.exitCode=1;
}catch(e){report.result='HOLD_PRECHECK';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.result,error:report.error,holds:report.holds,phases:report.phases.map(({name,error})=>({name,error}))}));
}
