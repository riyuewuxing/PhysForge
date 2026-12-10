// Exact P02 authorized host and model-local visual proof. No edits, mode changes or playback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),out=path.resolve('artifacts/p02-joint-captions');
fs.mkdirSync(out,{recursive:true});
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(product,process.env.PF_PRODUCT_SHA);
const allow=[
  ['M10','astro-orbital-mechanics','binary-lagrange-roche','m10Rendered'],
  ['S04','stse-gravity-assist-rendezvous','rendezvous-prograde-paradox','orbitCompareRendered'],
  ['N02A','modern-rutherford-bohr','bohr-balmer-ensemble-vs-single','atomicRendered'],
  ['N02B','modern-rutherford-bohr','bohr-photon-vs-electron-excitation','atomicRendered'],
  ['N03','modern-nuclear-recoil-decay','half-life-mc-ensemble','nuclearRendered'],
  ['C03','comp-relativity-quantum-tunneling','minkowski-lorentz-twins','relativityQuantumRendered']
].map(([id,model,preset,key])=>({id,model,preset,key}));
const target=process.env.PF_TARGET, fixture=allow.find(x=>x.id===target); assert.ok(fixture);
const near=(a,b,e=1e-9)=>{assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,JSON.stringify([a,b,e]));};
const {id,model,preset,key}=fixture, html=path.join(out,preset+'.html');
const w=execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8'});
assert.ok(fs.statSync(html).size<=2500000); const htmlHash=sha(fs.readFileSync(html));
const report={product,driver:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,fixture,
  html:{file:path.basename(html),bytes:fs.statSync(html).size,sha256:htmlHash},
  dist:sha(fs.readFileSync(path.join(out,'dist.sha256'))),scope:'fixed classroom captions; only the allowlisted synthetic N03 sample receives a scoped play/pause/reset check',rows:[]};
const smallProfiles=process.env.PF_CAPTION_PHASE==='baseline'?[[390,640,'chalkboard']]:[[390,640,'chalkboard'],...(target==='M10'?[[1024,768,'chalkboard']]:[])];
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
if(process.env.PF_CAPTION_PHASE==='baseline')assert.equal(entry,'/PhysForge/assets/index-DWV17n8T.js');
else assert.ok(entry?.startsWith('/PhysForge/assets/index-'));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
async function quiet(p){await p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});}
async function shot(p,row,suffix){
  const file=[row.id,row.host,row.width,row.height,row.theme,suffix].join('-')+'.png';
  const b=await p.screenshot({animations:'disabled'});fs.writeFileSync(path.join(out,file),b);
  row.images.push({file,bytes:b.length,sha256:sha(b)});
}
async function paint(cv){
 return cv.evaluate(c=>{
  const r=c.getBoundingClientRect(),ctx=c.getContext('2d');if(!ctx)return null;
  const d=ctx.getImageData(0,0,c.width,c.height).data, cs=new Set();let nonzero=0;
  for(let i=0;i<d.length;i+=4*17)if(d[i+3]>=32){cs.add(((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4));nonzero++;}
  return {width:r.width,height:r.height,backing:[c.width,c.height],colors:cs.size,nonzero};
 });
}
async function state(cv,p,file){
 const q=await cv.evaluate((c,k)=>JSON.parse(c.dataset[k]??'null'),key);
 if(id==='M10'&&file&&!q){
  const clock=p.getByTestId('sf-summary-clock');
  const owner=p.getByTestId('direct-scalar-binary-system-inputs');
  assert.equal(Number(await clock.getAttribute('data-sample-time')),0);
  assert.match((await owner.textContent()).trim(),/双星初始参数/u);
  return {observable:'file clock and native static classroom owner; no solver telemetry',t:0};
 }
 assert.ok(q, 'missing rendered state '+key);
 if(id==='M10'){
  assert.equal(q.mode,'binary-lagrange');assert.equal(q.tNorm,0);assert.equal(q.tSim,0);assert.equal(q.historyCount,1);
  return {mode:q.mode,t:q.tNorm,count:q.historyCount};
 }
 if(id==='S04'){
  assert.equal(q.mode,'rendezvous');assert.equal(q.outerTime,0);
  return {mode:q.mode,t:q.outerTime};
 }
 if(id.startsWith('N02')){
  assert.equal(q.mode,'bohr');assert.equal(q.outerTime,0);assert.equal(q.t,0);
  const denom=13.6*(1/4-1/9);near(q.hAlphaNm,1239.841984/denom,.00001);
  assert.equal(q.bohrLinesCount,id==='N02A'?15:3);
  return {mode:q.mode,t:q.t,lines:q.bohrLinesCount,alpha:q.hAlphaNm};
 }
 if(id==='N03'){
  assert.equal(q.mode,'half-life-mc');assert.equal(q.outerTime,0);assert.equal(q.t,0);
  assert.equal(q.remainingCount,1600);assert.equal(q.expectedRemainingCount,1600);
  return {mode:q.mode,t:q.t,remaining:q.remainingCount,expected:q.expectedRemainingCount};
 }
 assert.equal(q.mode,'minkowski-relativity');assert.equal(q.t,0);
 const x=q.params.eventX,ct=q.params.eventCt,b=q.params.lorentzBeta,g=1/Math.sqrt(1-b*b);
 assert.equal(x,3);assert.equal(ct,5);assert.equal(b,.6);near(q.obs.intervalS2,ct**2-x*x);
 near(q.obs.eventXPrime,g*(x-b*ct));near(q.obs.eventCtPrime,g*(ct-b*x));
 return {mode:q.mode,t:q.t,x,ct,b,s2:q.obs.intervalS2};
}
async function geometry(p,file){
 return p.evaluate(file=>{
  const get=(t)=>document.querySelector('[data-testid="'+t+'"]'),rect=e=>{
   if(!e||!e.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;
   const q=e.getBoundingClientRect(); if(!q.width||!q.height)return null;
   const n=document.elementFromPoint(q.x+q.width*.5,q.y+q.height*.5);
   return {x:q.x,y:q.y,w:q.width,h:q.height,fit:q.x>=-2&&q.y>=-2&&q.right<=innerWidth+2&&q.bottom<=innerHeight+2,hit:!!n&&e.contains(n)};
  };
  const ids=file?['singlefile-shell','sf-canvas','sf-play-pause','sf-summary-clock']:['simulation-canvas','btn-tools-menu','topbar-transport','right-control-panel','fullscreen-title','fullscreen-formula','btn-exit-fullscreen-speech'];
  return {entities:Object.fromEntries(ids.map(i=>[i,rect(get(i))])),parseErrors:document.querySelectorAll('.katex-error').length,theme:document.documentElement.dataset.theme,overflow:document.documentElement.scrollWidth-innerWidth};
 },file);
}

// Capture rendered CSS glyph/ink geometry of only the existing bounded classroom.
function watchData(mode){
 const buffers=new WeakMap(), shapes=new WeakMap(), paths=new WeakMap();window.__p02CaptionCapture={buffers,shapes};
 const p=CanvasRenderingContext2D.prototype;
 const {fillText,fillRect,clearRect,beginPath,lineTo,moveTo,stroke}=p;
 function coord(ctx,x,y){
  const t=ctx.getTransform(),c=ctx.canvas,r=c.getBoundingClientRect();
  return [(t.a*x+t.c*y+t.e)*r.width/c.width,(t.b*x+t.d*y+t.f)*r.height/c.height];
 }
 function reset(ctx,x,y,w,h){const c=ctx.canvas,m=ctx.getTransform();
  if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*m.a>=c.width-2&&h*m.d>=c.height-2&&Math.abs(m.e)<1&&Math.abs(m.f)<1){buffers.set(c,[]);shapes.set(c,[]);}
 }
 p.clearRect=function(x,y,w,h){reset(this,x,y,w,h);return clearRect.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){
  reset(this,x,y,w,h);
  if(mode==='N03'&&/^#(?:4ade80|15803d|334155|cbd5e1)$/i.test(this.fillStyle)&&shapes.has(this.canvas)){
   const a=coord(this,x,y),b=coord(this,x+w,y+h);shapes.get(this.canvas).push({kind:'cell',box:[...a,...b]});
  }
  return fillRect.apply(this,arguments);
 };
 p.beginPath=function(){if(shapes.has(this.canvas))paths.set(this,[]);return beginPath.apply(this,arguments);};
 p.moveTo=function(x,y){paths.get(this)?.push({pt:coord(this,x,y),move:true});return moveTo.apply(this,arguments);};
 p.lineTo=function(x,y){paths.get(this)?.push({pt:coord(this,x,y),move:false});return lineTo.apply(this,arguments);};
 p.stroke=function(){
  const pts=paths.get(this),list=shapes.get(this.canvas);
  const style=String(this.strokeStyle).replace(/\s/g,'');
  const kind=mode==='M10'&&/^rgba\((?:51,65,85,0\.6|125,211,252,0\.45)\)$/.test(style)?'contours':
    mode==='N03'&&style==='#475569'&&pts?.length===3?'axes':'';
  if(pts?.length&&list&&kind)list.push({kind,pts:pts.slice()});
  return stroke.apply(this,arguments);
 };
 p.fillText=function(value,x,y){
  const out=buffers.get(this.canvas),s=String(value);
  if(out&&/^(?:N\(t\)|绿：未衰变|样本 \/ 理论|N\/N₀|[共惯]转?性?系 ·)/u.test(s)){
   const b=this.measureText(s),a=coord(this,x-b.actualBoundingBoxLeft,y-b.actualBoundingBoxAscent),
    z=coord(this,x+b.actualBoundingBoxRight,y+b.actualBoundingBoxDescent);
   out.push({s,box:[...a,...z],font:this.font});
  }
  return fillText.apply(this,arguments);
 };
}
async function measureCaptions(cv){
 return cv.evaluate((c,id)=>{
  const capture=window.__p02CaptionCapture,boxes=capture.buffers.get(c)??[], shapes=capture.shapes.get(c)??[];
  const rect=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
  const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
  const clearance=(a,b)=>Math.max(a[0]-b[2],b[0]-a[2],a[1]-b[3],b[1]-a[3]);
  const initial=boxes.find(s=>id==='M10'?s.s.includes('系 ·'):s.s.startsWith('N(t)'));
  const dim=c.getBoundingClientRect(),out={width:dim.width,height:dim.height,labels:boxes,overlap:false,nonzero:0,clearance:null};
  if(!initial)return out;
  if(id==='N03'){
   const cells=shapes.filter(a=>a.kind==='cell').map(a=>a.box),axes=shapes.find(a=>a.kind==='axes')?.pts.map(a=>a.pt);
   if(cells.length!==1600||!axes)return out;
   const grid=[Math.min(...cells.map(q=>q[0])),Math.min(...cells.map(q=>q[1])),Math.max(...cells.map(q=>q[2])),Math.max(...cells.map(q=>q[3]))];
   const ax=rect(axes[0],axes[2]),headings=boxes.filter(a=>!a.s.includes('N/N₀'));
   out.shapes={grid,axes:ax};out.nonzero=cells.length;
   const gaps=headings.flatMap(a=>[clearance(a.box,grid),clearance(a.box,ax)]);
   for(let i=0;i<headings.length;i++)for(let j=i+1;j<headings.length;j++)gaps.push(clearance(headings[i].box,headings[j].box));
   out.clearance=Math.min(...gaps);
   out.overlap=out.clearance<0;
  }else{
   const segs=shapes.filter(a=>a.kind==='contours').flatMap(a=>a.pts.flatMap((j,k)=>k&&!j.move?[rect(j.pt,a.pts[k-1].pt)]:[]));
   out.nonzero=segs.length;
   if(segs.length)out.clearance=Math.min(...segs.map(q=>clearance(initial.box,q)));
   out.overlap=segs.some(q=>overlap(initial.box,q));
  }
  return out;
 },id);
}

async function run(host,width,height,theme){
 const file=host==='file',row={id,host,width,height,theme,images:[],errors:[],externals:[],status:'NOT_VERIFIED'};
 report.rows.push(row);const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
 let p;
 try{
  await ctx.addInitScript(watchData,id);
   await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==origin)){row.externals.push(u.origin);return r.abort();}return r.continue();});
  p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));
  await p.addInitScript(()=>{window.__pfClosureTrusted=[];document.addEventListener('click',e=>{
   if(e.isTrusted)window.__pfClosureTrusted.push({id:e.target?.closest?.('[data-testid]')?.getAttribute('data-testid')??null,text:e.target?.closest?.('button')?.innerText??''});
  },true);});
  const url=file?pathToFileURL(html).href:origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(preset);
  await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
  await p.locator('[data-testid="'+(file?'singlefile-shell':'app-shell')+'"][data-model-id="'+model+'"]').waitFor({state:'visible'});
  const cv=p.getByTestId(file?'sf-canvas':'simulation-canvas');await cv.waitFor({state:'visible'});await quiet(p);
  if(file){
   assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
   const sel=id.startsWith('N02')?'sf-f04-presets':id==='S04'?'sf-f07-presets':id==='N03'?'sf-f05-presets':null;
   if(sel){const l=p.getByTestId(sel);if(await l.count())assert.equal(await l.inputValue(),preset);}
   else{
    const l=p.getByTestId('sf-preset-list').locator('button[aria-pressed=true]');if(await l.count())assert.equal(await l.getAttribute('data-preset-id'),preset);
   }
  }else{
   assert.equal(await p.getByTestId('app-shell').getAttribute('data-model-id'),model);
   const sel=p.getByTestId('preset-select');
   if(await sel.count())assert.equal(await sel.inputValue(),preset);
   assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname))).includes(entry));
  }
  if(theme==='projector'){
   if(file)await p.getByRole('button',{name:'黑板深蓝'}).click();
   else{const tools=p.getByTestId('btn-tools-menu');await tools.click();await p.getByTestId('btn-theme').click();
        if(await p.getByTestId('tools-menu').isVisible())await tools.click();}
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  }
  await quiet(p);row.state=await state(cv,p,file);row.paint=await paint(cv);row.geometry=await geometry(p,file);
  assert.ok(row.paint&&row.paint.width>=290&&row.paint.height>=130&&row.paint.colors>=9&&row.paint.nonzero>=100);
  assert.equal(row.geometry.parseErrors,0);assert.equal(row.geometry.theme,theme);
  const g=row.geometry.entities,fileKey=file?'sf-canvas':'simulation-canvas';assert.ok(g[fileKey]?.fit);
  row.caption=await measureCaptions(cv);
   await shot(p,row,'workbench');
   assert.ok(row.caption.nonzero>0&&row.caption.clearance!==null,'authorized ink not found');
   if(process.env.PF_CAPTION_PHASE==='candidate')assert.ok(row.caption.clearance>=2,JSON.stringify(row.caption));
  if(!file&&width>=1024){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});await quiet(p);
    row.fullscreen=await geometry(p,false);row.fullscreenPaint=await paint(cv);
    row.fullscreenCaption=await measureCaptions(cv);
    assert.ok(row.fullscreenCaption.nonzero>0&&row.fullscreenCaption.clearance>=2, JSON.stringify(row.fullscreenCaption));
    assert.equal(row.fullscreen.parseErrors,0);
    assert.ok(row.fullscreen.entities['simulation-canvas']?.fit&&row.fullscreen.entities['btn-exit-fullscreen-speech']?.hit);
    assert.ok(row.fullscreenPaint?.colors>=9);
    assert.deepEqual(await state(cv,p,file),row.state);
    await shot(p,row,'fullscreen');await p.getByTestId('btn-exit-fullscreen-speech').click();await quiet(p);
  }
  assert.deepEqual(await state(cv,p,file),row.state);
  if(id==='N03'&&width===390&&height===640&&process.env.PF_CAPTION_PHASE==='candidate'){
    const play=p.getByTestId(file?'sf-play-pause':'btn-play-pause');
    const cId=file?'sf-canvas':'simulation-canvas';
    await play.click();
    await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.nuclearRendered??'null')?.t>=2,cId);
    await play.click();await quiet(p);
    const z=await cv.evaluate(c=>JSON.parse(c.dataset.nuclearRendered??'null'));
    assert.equal(z.mode,'half-life-mc');assert.ok(z.t>=2&&z.t<2.60);
    near(z.expectedRemainingCount,1600*2**(-z.t/z.halfLifeS),1e-8);
    assert.ok(z.remainingCount<900&&z.remainingCount>580);
    const observed=await measureCaptions(cv);
    assert.ok(observed.clearance>=2,JSON.stringify(observed));assert.equal(observed.nonzero,1600);
    assert.ok(observed.labels.some(a=>a.s.includes(z.remainingCount+'/1600')));
    const pause=await cv.evaluate(c=>JSON.parse(c.dataset.nuclearRendered??'null'));
    assert.deepEqual(pause,z);
    row.temporal={t:z.t,sample:z.remainingCount,theory:z.expectedRemainingCount,caption:observed};
    await shot(p,row,'synthetic-paused-actual');
    const reset=file?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset');
    await reset.click();await quiet(p);assert.deepEqual(await state(cv,p,file),row.state);
  }
  row.trustedUi=await p.evaluate(()=>window.__pfClosureTrusted);
  assert.deepEqual(row.trustedUi.filter(e=>/step|preset|scalar/.test(e.id??'')),[]);
  if(row.temporal)assert.equal(row.trustedUi.filter(e=>/play/.test(e.id??'')).length,2);
  else assert.deepEqual(row.trustedUi.filter(e=>/play/.test(e.id??'')),[]);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.externals,[]);
  row.status='PASS_SCOPED_STATIC_VISUAL_NATIVE_SHELL';
 }catch(e){row.issue=String(e.stack??e);if(p)await shot(p,row,'failure').catch(()=>{});}
 finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
}
try{
 for(const [width,height,theme] of smallProfiles)for(const host of ['web','file'])await run(host,width,height,theme);
 assert.equal(report.rows.length,smallProfiles.length*2);
 for(const r of report.rows)console.log('P02 CAPTION',JSON.stringify({host:r.host,w:r.width,h:r.height,status:r.status,issue:r.issue,caption:r.caption,fullscreen:r.fullscreenCaption,temporal:r.temporal}));
 assert.ok(report.rows.every(r=>r.status.startsWith('PASS')),'one or more visual/shell rows are still open');
}finally{await browser.close();await new Promise(r=>server.close(r));}
