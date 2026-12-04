import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='mech-dynamic-equilibrium',preset='hinged-rod-compression-tension';
const base='3123e796c054164c73073b75abca598a158fa403',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const dist='apps/web/dist',root=path.resolve('artifacts/v4-m02-hinged-rod-luna-a');
const actualJson=path.join(root,'stock-hinged-rod-visible-analysis.json'),html=path.join(root,'stock-hinged-rod-real-file.html');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),hash(fs.readFileSync(n))]];
});
fs.mkdirSync(root,{recursive:true});
const report={scope:'Only stock M02 hinged two-force rod; presentation clock is not physical dynamics. No strict admission.',
 base,head:git('rev-parse','HEAD'),sealed,retained:{matrixAndVideo:[47347270427,15847759603],transportAndReference:[47347270427,15847193879],independentBranches:[47064386987,15699516118]},phases:[],holds:[]};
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
const oracle=(s,alpha=30,m=2)=>{
 const d=Math.sin(tick(alpha+s.angleDeg)),w=9.8*m;
 if(d<=1e-12){
  assert.equal(s.solutionDefined,0);for(const key of ['rodAxialForceN','force1','force2','momentResidualNm'])assert.ok(!(key in s),'invalid '+key);
  return;
 }
 assert.equal(s.solutionDefined,1);const C=w*Math.cos(tick(s.angleDeg))/d, T=w*Math.cos(tick(alpha))/d;
 near(s.rodAxialForceN,C,1e-8,'C signed');near(s.force1,Math.abs(C),1e-8,'rod magnitude');
 near(s.force2,T,1e-8,'T nonnegative');near(s.momentResidualNm,0,1e-10,'hinge moment');near(s.netResidualN,0,1e-10,'force closure');
};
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
 await tid(p,'preset-select').selectOption(preset);await waitState(p,{t:0,angle:60});await settle(p);
 const s=await state(p);oracle(s);near(s.rodAxialForceN,9.8,1e-10,'stock compression');return s;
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
 const paths=['simulations/mech-dynamic-equilibrium','packages/sim-sdk','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts',
  'apps/web/src/components/RightControlPanel.tsx','apps/web/src/components/ExportStudioDrawer.tsx','apps/singlefile-exporter','packages/export-studio/src/svgRenderer.ts','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',sealed,report.head,'--',...paths),'');
 const stage='apps/web/src/components/SimulationStage.tsx';
 const delta=git('diff','--unified=0',sealed,report.head,'--',stage);
 assert.ok(delta.includes("beat.id === 'zero-angle-equilibrium'")&&delta.includes('rippleStockStory')&&!delta.split('\n').some(l=>/^[+-](?![+-]).*mech-dynamic-equilibrium|^[+-](?![+-]).*equilibriumRendered/.test(l)));
 report.provenance={...b,exactPaths:paths,stageDeltaSha256:hash(delta),stageDiffScope:'M11 and W02 guards only; no M02 involvement'};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;browser=await launchBrowser();report.browser=browser.version();

 await phase('realCompactStory5',{width:1024,height:576},async(r,p)=>{
  const initial=await stock(p);
  await tid(p,'btn-tools-menu').click();if((await tid(p,'btn-theme').innerText()).includes('黑板'))await tid(p,'btn-theme').click();
  await tid(p,'btn-tools-menu').click();
  await tid(p,'btn-fullscreen-speech').click();
  const toggle=tid(p,'btn-toggle-story');assert.equal(await toggle.isEnabled(),true);await toggle.click();
  const hud=tid(p,'story-hud'),beat=hud.getByRole('button',{name:/二力杆受压与受拉/});
  await beat.click();await waitState(p,{t:0,angle:60});await settle(p);
  assert.equal(await beat.getAttribute('aria-current'),'step');assert.equal(await tid(p,'story-progress').innerText(),'5/6');
  const now=await info(p);assert.deepEqual(now.s,initial);oracle(now.s);
  r.story={...now,original:await note(p,'01-stock-M02-hinged-rod-story5-1024-projector.png')};
  assert.ok(now.paint?.labels.some(x=>x.t==='受压')&&now.paint.labels.some(x=>x.t.includes('力矢量三角形')));
  await toggle.click();await hud.waitFor({state:'detached'});await tid(p,'btn-exit-fullscreen-speech').click();
  await tid(p,'preset-select').waitFor();await settle(p);assert.deepEqual(await state(p),initial);
  r.returned={value:await tid(p,'preset-select').inputValue(),physicsRestored:true};
 });

 await phase('actualAngleHandleAndScopeChannels',small,async(r,p)=>{
  const initial=await stock(p),original=await info(p);
  const from=coords(original,-1.48*Math.cos(tick(60)),1.48*Math.sin(tick(60)));
  const to=coords(original,-1.48*Math.cos(tick(106)),1.48*Math.sin(tick(106)));
  const hit=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,from);
  assert.equal(hit,'simulation-canvas');
  await p.mouse.move(...from);await settle(p);
  await p.mouse.down();await p.mouse.move(...to,{steps:6});await p.mouse.up();
  await waitState(p,{t:0,angle:106});await settle(p);
  const s=await state(p);oracle(s);assert.ok(s.rodAxialForceN<0);
  await openLayers(p);
  const auto=p.getByRole('checkbox',{name:'连续准静态扫描',exact:true});assert.equal(await auto.isChecked(),false);
  r.handle={old:initial.rodAxialForceN,current:s.rodAxialForceN,from,to,hit,angle:s.angleDeg,view:await info(p),original:await note(p,'02-native-hinged-grip-to-tension.png')};
  await step(p);await waitState(p,{t:1/60,angle:106});
  const hold=await state(p);oracle(hold);near(hold.rodAxialForceN,s.rodAxialForceN,1e-12,'manual static coordinate, not running beta');
  r.handle.autoDisabledAtTrustedDrag=true;
  await tid(p,'preset-select').selectOption(preset);await waitState(p,{t:0,angle:60});await settle(p);
  assert.deepEqual(await state(p),initial);assert.equal(await auto.isChecked(),true);
  await step(p);await waitState(p,{t:1/60});await settle(p);
  const stepped=await state(p);
  const chart=tid(p,'uplot-container'),scope=tid(p,'floating-scope-dock'),aa=tid(p,'scope-channel-a'),bb=tid(p,'scope-channel-b');
  const read=()=>chart.evaluate(e=>({n:Number(e.dataset.sampleCount),t:Number(e.dataset.lastSampleT),a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,
   units:e.closest('[data-testid=floating-scope-dock]')?.dataset.scopeUnits}));
  await p.waitForFunction(()=>Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT)>0);
  const c0=await read();assert.deepEqual([c0.a,c0.b,c0.n,c0.units],['force1','force2',2,'shared']);near(c0.t,stepped.t,1e-9,'held time');
  await bb.click();await settle(p);const c1=await read();
  assert.deepEqual([c1.a,c1.b,c1.n,c1.t,c1.units],['force1','angleDeg',2,c0.t,'separate']);assert.deepEqual(await state(p),stepped);
  await aa.click();await settle(p);const c2=await read();
  assert.deepEqual([c2.a,c2.b,c2.n,c2.t,c2.units],['force2','angleDeg',2,c0.t,'separate']);assert.deepEqual(await state(p),stepped);
  r.scope={c0,c1,c2,titleA:await aa.getAttribute('title'),titleB:await bb.getAttribute('title'),original:await note(p,'03-native-mixed-force-angle-scope.png')};
  for(const [loc,key] of [[aa,'a'],[bb,'b']])for(let i=0;i<3&&(await loc.getAttribute('data-channel-key'))!==c0[key];i++){await loc.click();await settle(p);}
  assert.deepEqual(await read(),c0);await reset(p);await waitState(p,{t:0,angle:60});
  assert.deepEqual(await state(p),initial);
 });

 await phase('nativeAnalysisViewsAndWorksheet',small,async(r,p)=>{
  const initial=await stock(p);await openLayers(p);await waitView(p,'triangle');
  const aux=tid(p,'equilibrium-layer-aux-circle'),curve=tid(p,'equilibrium-layer-angle-curve');
  const triangle=await bitmap(p);assert.ok(!await aux.isChecked()&&!await curve.isChecked());
  await aux.check();await p.mouse.move(4,8);await waitView(p,'aux-circle');await settle(p);
  const auxiliary=await bitmap(p);assert.notEqual(auxiliary,triangle);assert.deepEqual(await state(p),initial);
  r.aux={native:await info(p),original:await note(p,'04-native-hinged-rod-force-space-aux.png')};
  await curve.check();await p.mouse.move(4,8);await waitView(p,'angle-curve');await settle(p);
  const ang=await bitmap(p);assert.notEqual(ang,auxiliary);assert.deepEqual(await state(p),initial);
  r.curve={native:await info(p),original:await note(p,'05-native-hinged-rod-force-angle.png')};
  await curve.uncheck();await p.mouse.move(4,8);await waitView(p,'aux-circle');await settle(p);assert.equal(await bitmap(p),auxiliary);
  await aux.uncheck();await p.mouse.move(4,8);await waitView(p,'triangle');await settle(p);assert.equal(await bitmap(p),triangle);
  r.layerRestorationExact=true;
  // The authored alternate view becomes the actual downloaded input for the file host.
  await curve.check();await waitView(p,'angle-curve');await settle(p);
  await exportDrawer(p);await tid(p,'tab-export-media').click();
  r.json=await download(p,'btn-export-preset-json',path.basename(actualJson));
  const doc=JSON.parse(fs.readFileSync(actualJson,'utf8'));
  assert.equal(doc.modelId,model);
  for(const [k,v] of Object.entries({mode:'hinged-rod',baseAngleDeg:30,mass:2,sweepAngleDeg:60,rodLengthM:1.2,autoSweep:true}))assert.equal(doc.params[k],v,k);
  assert.ok(doc.visibleLayers.includes('angle-curve'));r.scene=doc;
  await tid(p,'tab-export-svg').click();const sv=tid(p,'svg-preview-box').locator('svg').first();await sv.waitFor();
  r.print={actual:await download(p,'btn-download-svg','06-actual-hinged-rod-stock-worksheet.svg'),
   original:await note(p,'06-actual-hinged-rod-stock-worksheet.png',sv),
   vector:await sv.evaluate(e=>({
    text:[...e.querySelectorAll('text')].map(t=>t.textContent),
    geometry:{lines:e.querySelectorAll('line').length,paths:e.querySelectorAll('path').length,circles:e.querySelectorAll('circle').length}
   }))};
  const bytes=fs.readFileSync(path.join(root,r.print.actual.file),'utf8');
  assert.match(bytes,/铰支 O/);assert.match(bytes,/受压/);assert.match(bytes,/L=1\.2m/);
  assert.ok(r.print.vector.geometry.lines>25&&r.print.vector.geometry.circles>=8);
  assert.ok(!/\b(?:NaN|Infinity)\b/.test(bytes));
 });

 await phase('actualFileOriginNamedHingedRod',{width:1280,height:800},async(r,p)=>{
  const args=['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html];
  if(fs.existsSync(actualJson))args.push('--preset-file',actualJson);
  execFileSync(process.execPath,args,{stdio:'inherit'});
  const raw=fs.readFileSync(html);r.file={fromActualUserScene:fs.existsSync(actualJson),file:path.basename(html),sha256:hash(raw),bytes:raw.length};
  assert.ok(raw.length<3*1024*1024);await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  await waitState(p,{t:0,angle:60},'sf-canvas');await settle(p);const init=await state(p,'sf-canvas');oracle(init);
  if(fs.existsSync(actualJson)){await waitView(p,'angle-curve','sf-canvas');r.authoredView=await note(p,'07-file-origin-authored-force-angle.png');}
  const named=tid(p,'sf-preset-list').locator('button[data-preset-id="'+preset+'"]');await named.click();await waitView(p,'triangle','sf-canvas');
  await p.getByRole('button',{name:'运行',exact:true}).click();await waitState(p,{min:.42},'sf-canvas');
  await p.getByRole('button',{name:'暂停',exact:true}).click();await settle(p);const held=await state(p,'sf-canvas');assert.ok(held.rodAxialForceN<0);oracle(held);
  await step(p,'sf-canvas');await waitState(p,{t:held.t+1/60},'sf-canvas');await settle(p);
  const sample=await state(p,'sf-canvas');oracle(sample);
  near(sample.angleDeg,60+90*Math.sin(.9*sample.t),1e-10,'quasistatic demo function');
  const items=await p.locator('[data-formula-id="eq-law"] annotation').allTextContents();
  assert.ok(items.some(x=>x.includes('C='+sample.rodAxialForceN.toFixed(2))&&x.includes('T='+sample.force2.toFixed(2))),JSON.stringify(items));
  const mark=await info(p,'sf-canvas');assert.ok(mark.paint?.labels.some(x=>x.t==='受拉'));
  r.playAndStep={held,sample,items,actual:await note(p,'08-real-file-origin-hinged-rod-tension.png')};
  await p.getByRole('button',{name:'复位',exact:true}).click();await waitState(p,{t:0,angle:60},'sf-canvas');assert.deepEqual(await state(p,'sf-canvas'),init);
  await p.reload({waitUntil:'domcontentloaded'});await waitState(p,{t:0,angle:60},'sf-canvas');
  assert.deepEqual(await state(p,'sf-canvas'),init);
  if(fs.existsSync(actualJson))await waitView(p,'angle-curve','sf-canvas');
  const panel=tid(p,'sf-parameter-panel');
  r.fileRoutes={resetReload:true,viewLayerCheckboxes:await panel.getByRole('checkbox',{name:/辅助圆|力—角度函数|真实力矢量三角形/}).count(),
   authoredAnalysisCanBeReenteredThroughReload:fs.existsSync(actualJson)};
 },true);

 report.result=report.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'SCOPED_NATIVE_COMPLETION_NOT_STRICT';
 if(report.holds.length)process.exitCode=1;
}catch(e){report.result='HOLD_PRECHECK';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.result,error:report.error,holds:report.holds,phases:report.phases.map(({name,error})=>({name,error}))}));
}
