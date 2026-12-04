import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const root=path.resolve('artifacts/v4-b4-incline-luna-a'),dist='apps/web/dist';
const model='builder-mechanics-lab',preset='incline-slide-impact',product='84a7db8422c593cd85748a2c4f38fad6e3549117';
const baseline='02dcf5d3a0a2957b96c27351db2d92107d076df5';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const p=path.join(d,x.name);
 return x.isDirectory()?walk(p):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
fs.mkdirSync(root,{recursive:true});
const out={product,baseline,head:git('rev-parse','HEAD'),scope:'Only stock B4 incline-slide-impact. True native user paths, not strict signoff.',
 retained:{directed:[47182145661,15763237182],originalOverlap:[47192721382,15766179936],repairedMotion:[47197292972,15771605434]},phases:[],holds:[]};
const short=e=>String(e.stack??e);
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+': '+a+' vs '+b);
const pose=({rapierActive,...s})=>s;
const stockJSON=path.join(root,'stock-incline-web-preset.json'),offlineHTML=path.join(root,'stock-incline-file.html');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const button=(p,k)=>p.getByTestId(k);
const state=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
const bitmap=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>c.toDataURL());
const visual=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>{
 const q=c.getBoundingClientRect(),dom={};
 for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
  const e=document.querySelector('[data-testid="'+id+'"]'),b=e?.getBoundingClientRect();
  if(b?.width&&b.height)dom[id]={left:b.left,top:b.top,right:b.right,bottom:b.bottom};
 }
 return {s:JSON.parse(c.dataset.b4Rendered||'null'),v:JSON.parse(c.dataset.b4Viewport||'null'),
   canvas:{left:q.left,top:q.top,width:q.width,height:q.height,dpr:window.devicePixelRatio},
   paint:window.__inclinePaint,dom};
});
const waitState=(p,condition,key='simulation-canvas')=>p.waitForFunction(({key,condition:{t,min,rapier}})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.b4Rendered||'null');
 return s?.scenario==='incline-slide'&&s.engineUnavailable===0&&
  (t===undefined||Math.abs(t-s.t)<1e-7)&&(min===undefined||s.t>=min)&&(rapier===undefined||s.rapierActive===rapier);
},{key,condition});
async function shot(p,file,piece){
 const data=piece?await piece.screenshot({type:'png'}):await p.screenshot({type:'png'});
 fs.writeFileSync(path.join(root,file),data);
 return {file,bytes:data.length,sha256:hash(data)};
}
async function getDownload(p,selector,file){
 const event=p.waitForEvent('download');
 await button(p,selector).click();const d=await event;
 await d.saveAs(path.join(root,file));const data=fs.readFileSync(path.join(root,file));
 return {file,bytes:data.length,sha256:hash(data),originalName:d.suggestedFilename()};
}
const mouseDrag=async(p,x,y,x1,y1)=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x1,y1,{steps:6});await p.mouse.up();await settle(p);};
let browser,server,origin;
const size={width:1280,height:720};
async function phase(name,w,h,task,offline=false){
 const r={name,viewport:[w,h],errors:[],http:[]};out.phases.push(r);
 const ctx=await browser.newContext({viewport:{width:w,height:h},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.http.push(u);});
 // All Canvas calls and trusted inputs go through unchanged. These are observations of authored ink/geometry.
 await p.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,obs=()=>window.__inclinePaint??={labels:{},rects:{},status:null};
  const relevant=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const pos=(ctx,x,y)=>{
   const m=ctx.getTransform(),a=ctx.canvas.getBoundingClientRect(),sx=a.width/ctx.canvas.width,sy=a.height/ctx.canvas.height;
   return {x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy};
  };
  for(const k of ['fillRect','fillText']){
   const original=proto[k];
   proto[k]=function(...args){
    const ret=original.apply(this,args);
    try{
     if(!relevant(this.canvas))return ret;
     if(k==='fillRect'){
      const [x,y,w,h]=args;
      if(x>=0||y>=0||w<=0||h<=0)return ret;
      const colors={'#475569':'floor','#cbd5e1':'floor','#64748b':'ramp','#94a3b8':'ramp','#38bdf8':'slider','#bae6fd':'slider','#fbbf24':'target','#fde68a':'target'};
      const id=colors[this.fillStyle];
      if(id)obs().rects[id]={color:this.fillStyle,center:pos(this,x+w/2,y+h/2),corners:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>pos(this,a,b))};
     }else{
      const [text,x,y]=args;
      if(typeof text!=='string')return ret;
      const j=text.match(/^滑块 ([12]) vₓ=(-?[\d.]+) m\/s$/);
      if(j){
       const m=this.measureText(text),p=pos(this,x,y);
       obs().labels[j[1]]={text,vx:Number(j[2]),font:this.font,at:p,
        box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}};
      }else if(text.startsWith('引擎状态：'))obs().status={text,font:this.font,at:pos(this,x,y)};
     }
    }catch{}return ret;
   };
  }
  window.__inclineTrusted=[];
  for(const k of ['pointerdown','pointerup','keydown','click','wheel','input'])document.addEventListener(k,e=>{
   const id=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(id&&window.__inclineTrusted.length<1400)window.__inclineTrusted.push([k,id,e.isTrusted,e.key??null]);
  },true);
 });
 try{await task(r,p);assert.deepEqual(r.errors,[]);assert.deepEqual(r.http,[]);r.status='PASS_SCOPED_CHECKS_VISUAL_REVIEW_SEPARATE';}
 catch(e){r.error=short(e);r.status='HOLD';out.holds.push(name);
  try{r.stopped=await shot(p,name+'-stopped.png');r.native=await visual(p,offline?'sf-canvas':'simulation-canvas');}catch{}
 }finally{try{r.inputs=(await p.evaluate(()=>window.__inclineTrusted||[])).filter(x=>x[2]).slice(-60);}catch{}await ctx.close();}
}
async function step(p,expected,key='simulation-canvas'){
 const control=key==='sf-canvas'?p.getByRole('button',{name:'单步',exact:true}):button(p,'topbar').getByTestId('btn-step');
 await control.press('Enter');
 await waitState(p,{t:expected,rapier:1},key);
 await settle(p);
 return state(p,key);
}
async function enter(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await button(p,'preset-select').selectOption(preset);
 await waitState(p,{t:0});await settle(p);
 const s=await state(p);assert.equal(s.primaryVx,0);assert.equal(s.kineticEnergy,0);
 return s;
}
const resetWeb=p=>button(p,'topbar').getByTestId('btn-reset').click();
async function toggleDetailsIfNeeded(field,area,label){
 if(!await field.isVisible()){
  const d=area.locator('details').filter({has:area.getByText(label,{exact:true})});
  if(await d.count()===1)await d.locator('summary').click();
 }
}
try{
 const provenance=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(provenance.source,product);assert.equal(provenance.run,'47417328507');
 assert.equal(provenance.distSha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
 assert.equal(provenance.distSha256,hash(JSON.stringify(walk(dist))));
 assert.equal(provenance.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 assert.equal(git('merge-base',baseline,out.head),baseline);
 const files=['simulations/mech-free-sandbox','packages/sim-sdk','packages/simulations/src','apps/web/src/components/SimulationStage.tsx',
  'apps/web/src/components/RightControlPanel.tsx','apps/web/src/components/ExportStudioDrawer.tsx','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts','apps/singlefile-exporter','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',product,out.head,'--',...files),'');
 out.lineage={provenance,verifiedUnchangedPaths:files,exactAllowedDiff:git('diff','--name-only',product,out.head).split('\n')};
 const http=await startDistServer();server=http.server;origin=http.origin;browser=await launchBrowser();out.browser=browser.version();
 await phase('storyAndPrint',size.width,size.height,async(r,p)=>{
  const initial=await enter(p);
  r.studio={native:await visual(p),original:await shot(p,'01-web-incline-workbench-1280.png')};
  await button(p,'btn-fullscreen-speech').click();await settle(p);
  r.direct={native:await visual(p),original:await shot(p,'02-web-incline-direct-1280.png')};
  const toggle=button(p,'btn-toggle-story');await toggle.click();
  const hud=button(p,'story-hud'),beat=hud.getByRole('button',{name:/斜面滑块加速下滑撞击/});
  await beat.click();assert.equal(await beat.getAttribute('aria-current'),'step');
  await waitState(p,{t:0});await settle(p);
  assert.equal(await button(p,'story-progress').innerText(),'3/6');
  assert.deepEqual(pose(await state(p)),pose(initial));
  r.story={actual:'3/6',native:await visual(p),original:await shot(p,'03-web-incline-stock-story3-1280.png')};
  await toggle.click();await hud.waitFor({state:'detached'});await button(p,'btn-exit-fullscreen-speech').click();
  await button(p,'preset-select').waitFor();await settle(p);
  assert.deepEqual(pose(await state(p)),pose(initial));
  r.returnedPreset=await button(p,'preset-select').inputValue();
  if(r.returnedPreset!==preset)await button(p,'preset-select').selectOption(preset);
  await waitState(p,{t:0});
  if(await button(p,'btn-export-studio').isVisible())await button(p,'btn-export-studio').click();
  else{await button(p,'btn-tools-menu').click();await button(p,'btn-export-studio-menu').click();}
  await button(p,'tab-export-svg').click();
  const box=button(p,'svg-preview-box'),svg=box.locator('svg').first();
  await svg.waitFor();
  r.print={svg:await getDownload(p,'btn-download-svg','stock-incline-worksheet.svg'),
    original:await shot(p,'04-web-incline-monochrome-print-preview.png',svg),
    elements:await svg.evaluate(el=>[...el.querySelectorAll('text,polygon,rect,line,path')].filter(q=>!q.closest('defs')).map(q=>{
     const b=q.getBBox();return {tag:q.tagName,text:q.textContent,transform:q.getAttribute('transform'),bounds:{x:b.x,y:b.y,w:b.width,h:b.height}};
    }))};
  const bytes=fs.readFileSync(path.join(root,r.print.svg.file),'utf8');
  assert.ok(/斜面/.test(bytes)&&/滑块 1/.test(bytes)&&/滑块 2/.test(bytes)&&!/\b(?:Infinity|NaN)\b/.test(bytes));
  await button(p,'tab-export-media').click();
  r.json=await getDownload(p,'btn-export-preset-json',path.basename(stockJSON));
  const doc=JSON.parse(fs.readFileSync(stockJSON,'utf8'));r.scene=doc;
  assert.equal(doc.modelId,model);
  for(const [k,v] of Object.entries({scenario:'incline-slide',inclineDeg:30,restitution:.9,friction:.05,massRatio:1.5,gravity:9.8}))assert.equal(doc.params[k],v,k);
 });
 await phase('workbenchControls',size.width,size.height,async(r,p)=>{
  const initial=await enter(p),sel=button(p,'preset-select');
  const f=button(p,'param-slider-inclineDeg');
  assert.equal(await f.inputValue(),'30');await f.press('ArrowRight');assert.equal(await f.inputValue(),'35');
  await waitState(p,{t:0});const angle=await state(p);
  near(angle.sliderAngle,-35*Math.PI/180,1e-12,'actual changed ramp initial body tilt');
  await sel.selectOption(preset);await waitState(p,{t:0});assert.deepEqual(pose(await state(p)),pose(initial));
  r.angle={stock:initial.sliderAngle,custom:angle.sliderAngle,restored:true};
  const scene=await visual(p),target=scene.paint.rects.target,c=scene.canvas;
  const ppm=Math.min(scene.v.width,scene.v.height)*.24*scene.v.scale;
  const hx=c.left+target.center.x,hy=c.top+target.center.y-.7*ppm;
  const hit=await p.evaluate(({hx,hy})=>document.elementFromPoint(hx,hy)?.closest('[data-testid]')?.dataset.testid,{hx,hy});
  assert.equal(hit,'simulation-canvas');
  await mouseDrag(p,hx,hy,hx,hy-.27*ppm);
  const mass=button(p,'param-slider-massRatio');
  const moved=await mass.inputValue();r.mass={point:[hx,hy],ppm,hit,moved,preset:await sel.inputValue()};
  assert.equal(moved,'2');
  await sel.selectOption(preset);await waitState(p,{t:0});assert.deepEqual(pose(await state(p)),pose(initial));
  const layers=[];
  const pane=button(p,'right-control-panel');
  for(const name of ['瞬时速度读数标签','刚体与约束边界']){
   const field=p.getByRole('checkbox',{name,exact:true});await toggleDetailsIfNeeded(field,pane,'图层');
   assert.ok(await field.isChecked());await p.mouse.move(3,5);await settle(p);const a=await bitmap(p);
   await field.uncheck();await p.mouse.move(3,5);await settle(p);const b=await bitmap(p);
   await field.check();await p.mouse.move(3,5);await settle(p);const d=await bitmap(p);
   assert.notEqual(b,a);assert.equal(d,a);assert.deepEqual(pose(await state(p)),pose(initial));layers.push(name);
  }r.layers=layers;
  const play=button(p,'topbar').getByTestId('btn-play-pause');await play.click();await waitState(p,{min:.033,rapier:1});await play.click();
  await resetWeb(p);await waitState(p,{t:0});await settle(p);
  const stepped=await step(p,1/60);assert.ok(stepped.primaryVx>0&&stepped.primaryX>initial.primaryX);
  const chart=button(p,'uplot-container'),a=button(p,'scope-channel-a'),b=button(p,'scope-channel-b');
  const plot=()=>chart.evaluate(e=>({n:Number(e.dataset.sampleCount),a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,t:Number(e.dataset.lastSampleT)}));
  await p.waitForFunction(()=>Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT)>0);
  const start=await plot();near(start.t,stepped.t,1e-9,'scope time');assert.equal(start.n,2);
  const change=async(ch)=>{
   const id=ch==='a'?a:b;
   const old=await id.getAttribute('data-channel-key');await id.click();await settle(p);
   const next=await plot(),key=await id.getAttribute('data-channel-key');
   assert.notEqual(key,old);assert.equal(next[ch],key);assert.equal(next.n,start.n);assert.equal(next.t,start.t);
   assert.deepEqual(await state(p),stepped);
   return {old,key,other:next[ch==='a'?'b':'a'],title:await id.getAttribute('title')};
  };
  const av=await change('a'),bv=await change('b');
  const original=await shot(p,'05-web-incline-actual-step-scope.png');
  for(const [loc,ch] of [[a,'a'],[b,'b']])for(let i=0;i<3&&(await loc.getAttribute('data-channel-key'))!==start[ch];i++){await loc.click();await settle(p);}
  assert.deepEqual(await plot(),start);
  r.scope={stepped,start,av,bv,original};
  await resetWeb(p);await waitState(p,{t:0});assert.deepEqual(pose(await state(p)),pose(initial));
 });
 await phase('virtualRulerAndCamera',size.width,size.height,async(r,p)=>{
  const initial=await enter(p),v=await visual(p),cv=v.canvas;
  const x=cv.left+cv.width*.25,y=cv.top+cv.height*.29;
  await p.mouse.move(x,y);await p.mouse.wheel(0,-120);await settle(p);
  const zoom=await visual(p);assert.ok(zoom.v.scale>v.v.scale);assert.deepEqual(zoom.s,initial);
  await mouseDrag(p,x,y,x+27,y+16);const pan=await visual(p);
  near(pan.v.offsetX-zoom.v.offsetX,27,.5,'pan x');near(pan.v.offsetY-zoom.v.offsetY,16,.5,'pan y');assert.deepEqual(pan.s,initial);
  await button(p,'btn-reset-view').click();await settle(p);assert.deepEqual((await visual(p)).v,v.v);
  r.camera={init:v.v,zoom:zoom.v,pan:pan.v,reset:true};
  await button(p,'btn-tools-menu').click();await button(p,'btn-menu-tool-ruler').click();
  const er=button(p,'ruler-measurement');await er.waitFor();const ss=await visual(p);
  const points=ss.paint.rects.ramp.corners.slice(0,2).map(q=>[q.x+ss.canvas.left,q.y+ss.canvas.top]);
  for(let i=0;i<2;i++){
   const loc=button(p,'ruler-handle-'+i),b=await loc.boundingBox();assert.ok(b);
   const x0=b.x+b.width/2,y0=b.y+b.height/2;
   const hit=await p.evaluate(({x0,y0})=>document.elementFromPoint(x0,y0)?.closest('[data-testid]')?.dataset.testid,{x0,y0});
   r.ruler??={points,hits:[]};r.ruler.hits.push([x0,y0,hit]);
   assert.equal(hit,'ruler-handle-'+i);
   await mouseDrag(p,x0,y0,...points[i]);
  }
  const value=(await er.textContent()).trim();
  r.ruler={...r.ruler,value,original:await shot(p,'06-web-incline-true-3p6m-ruler.png')};
  const length=Number(value.match(/(\d+\.\d+)\s*m/)?.[1]);near(length,3.6,.018,'actual ruler along ramp face');assert.deepEqual(pose(await state(p)),pose(initial));
 });
 await phase('projectorTransferUHD',3840,2160,async(r,p)=>{
  await enter(p);
  await button(p,'btn-tools-menu').click();
  if((await button(p,'btn-theme').innerText()).includes('黑板'))await button(p,'btn-theme').click();
  await button(p,'btn-tools-menu').click();
  await p.getByLabel('播放倍速',{exact:true}).selectOption('0.5');
  await button(p,'btn-fullscreen-speech').click();await settle(p);
  const btn=button(p,'fullscreen-controls').getByTestId('btn-play-pause');await btn.click();
  await waitState(p,{min:1.262,rapier:1});
  await btn.click();await settle(p);
  const at=await visual(p);
  r.transfer={native:at,original:await shot(p,'07-web-incline-transfer-3840-projector.png')};
  assert.ok(at.s.t<1.57&&at.s.primaryVx<4&&at.paint.labels['2']?.vx>0,'measured first transfer to target');
  assert.equal(at.paint.rects.ramp.color,'#94a3b8');
  await button(p,'btn-exit-fullscreen-speech').click();await button(p,'preset-select').waitFor();await settle(p);
  r.fullscreenExit={state:await state(p),held:true};
  assert.deepEqual(r.fullscreenExit.state,at.s);
 });
 await phase('actualOffline',1280,800,async(r,p)=>{
  // The actual web importer/exporter JSON supplies params; no extra scene or generated study card.
  const args=['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',offlineHTML];
  if(fs.existsSync(stockJSON))args.push('--preset-file',stockJSON);
  execFileSync(process.execPath,args,{stdio:'inherit'});
  const bytes=fs.readFileSync(offlineHTML);r.file={file:path.basename(offlineHTML),bytes:bytes.length,sha256:hash(bytes),fromRealUIJson:fs.existsSync(stockJSON)};
  assert.ok(bytes.length<3*1024*1024,'offline HTML budget');
  await p.goto(pathToFileURL(offlineHTML).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  await waitState(p,{t:0},'sf-canvas');await settle(p);
  const initial=await state(p,'sf-canvas');near(initial.sliderAngle,-Math.PI/6,1e-12,'offline actual stock slope');
  const start=await visual(p,'sf-canvas');
  const run=p.getByRole('button',{name:'运行',exact:true});
  await run.click();await waitState(p,{min:.033,rapier:1},'sf-canvas');
  await p.getByRole('button',{name:'暂停',exact:true}).click();
  await settle(p);const held=await state(p,'sf-canvas');assert.ok(held.primaryVx>0);
  const one=await step(p,held.t+1/60,'sf-canvas');near(one.t-held.t,1/60,1e-9,'file-origin real Step');
  assert.ok(one.primaryVx>held.primaryVx&&one.primaryX>held.primaryX);
  r.actual={start,held,one,formula:await p.locator('[data-formula-id="sandbox-momentum"]').locator('annotation').allTextContents(),
   original:await shot(p,'08-file-incline-real-steps.png')};
  await p.getByRole('button',{name:'复位',exact:true}).click();await waitState(p,{t:0},'sf-canvas');
  assert.deepEqual(pose(await state(p,'sf-canvas')),pose(initial));
  const f=button(p,'sf-param-inclineDeg');if(!await f.isVisible())await button(p,'sf-toggle-parameters').click();
  assert.equal(await f.inputValue(),'30');await f.press('ArrowRight');assert.equal(await f.inputValue(),'35');
  await waitState(p,{t:0},'sf-canvas');const changed=await state(p,'sf-canvas');near(changed.sliderAngle,-35*Math.PI/180,1e-12,'offline real changed slope');
  await p.reload({waitUntil:'domcontentloaded'});await waitState(p,{t:0},'sf-canvas');assert.deepEqual(pose(await state(p,'sf-canvas')),pose(initial));
  r.parameters={changed,resetAndReload:true};
 },true);
 out.status=out.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'PASS_FIVE_SCOPED_NATIVE_PATHS_VISUAL_REVIEW_SEPARATE';
 if(out.holds.length)process.exitCode=1;
}catch(e){out.error=short(e);out.status='HOLD_PRECHECK';process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify({status:out.status,holds:out.holds,error:out.error,phases:out.phases.map(({name,error})=>({name,error}))}));
}
