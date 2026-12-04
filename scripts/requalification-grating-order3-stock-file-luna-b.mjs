import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';

const model='optics-wave-interference',preset='grating-missing-order-3';
const product='65477b8121dbd20c53f926c6daf8438962d33a2d';
const out='artifacts/grating-order3-stock-file';
const name='grating-missing-order-3.html',file=path.resolve(out,name);
const r={product,model,preset,status:'NOT_RUN',errors:[],consoleErrors:[],external:[],extraLocalFiles:[],rows:[]};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const initial={mode:'single-slit-grating',wavelengthNm:633,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:6};
const domKeys=['missingOrderRatio','gratingMaxOrder','missingOrderCount','firstMissingOrder','centerIntensity'];
const ready={missingOrderRatio:'3.00000',gratingMaxOrder:'18',missingOrderCount:'6',firstMissingOrder:'3',centerIntensity:'1.00000'};
function seal(){
  r.source=git('rev-parse','HEAD');assert.equal(r.source,process.env.GITHUB_SHA);
  assert.deepEqual(git('diff','--name-only',product,r.source).split('\n').sort(),[
    '.github/workflows/v4-dot-grating-order3-stock-file-luna-b.yml',
    'docs/v4-luna-b-grating-order3-stock-file-receipt.md',
    'scripts/requalification-grating-order3-stock-file-luna-b.mjs'
  ]);
  const deps=[
    'apps/singlefile-exporter/export.mjs','apps/singlefile-exporter/src/SingleFileApp.tsx','apps/singlefile-exporter/src/main.tsx',
    'apps/singlefile-exporter/src/index.css','apps/singlefile-exporter/index.html','packages/sim-sdk/src/visualKit.ts','pnpm-lock.yaml',
    ...['engine.ts','sceneGeometry.ts','presets.ts','plugin.ts','gratingClassroomLayout.ts'].map(s=>'simulations/optics-wave-interference/'+s)
  ];
  r.deps={};
  for(const f of deps){
    const old=git('rev-parse',product+':'+f),cur=git('rev-parse',r.source+':'+f);
    assert.equal(old,cur);r.deps[f]=old;
  }
  const b=fs.readFileSync(file);
  r.build={file:name,htmlBytes:b.length,htmlSha256:d(b),exactStock:['--model='+model,'--preset='+preset],customPreset:false};
  assert.ok(b.length>0&&b.length<3*1024*1024,'ordinary optics file within existing <3 MiB test threshold');
}
function observe(){
  const root='sf-canvas',test='[data-testid="sf-canvas"]',ctx=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText,beginPath,moveTo,lineTo,stroke,drawImage}=ctx;
  const frames=new WeakMap();let seq=0;
  const events=[];
  const xy=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{const a=xy(m,x,y),b=xy(m,x+w,y+h);return {
    left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)};};
  ctx.fillRect=function(x,y,w,h){
    if(this.canvas?.dataset?.testid===root&&x===0&&y===0){
      const m=this.getTransform();if(Math.abs(w*m.a-this.canvas.width)<2&&Math.abs(h*m.d-this.canvas.height)<2)
        frames.set(this.canvas,{seq:++seq,labels:[],raster:null,rail:null,start:null,end:null,points:0});
    }
    return fillRect.apply(this,arguments);
  };
  ctx.fillText=function(text,x,y){
    const f=frames.get(this.canvas);
    if(f){
      const m=this.getTransform(),k=this.measureText(text);
      f.labels.push({text:String(text),font:this.font,
        anchor:xy(m,x,y),ink:box(m,x-k.actualBoundingBoxLeft,y-k.actualBoundingBoxAscent,
          k.actualBoundingBoxLeft+k.actualBoundingBoxRight,k.actualBoundingBoxAscent+k.actualBoundingBoxDescent)});
    }
    return fillText.apply(this,arguments);
  };
  ctx.beginPath=function(){
    const f=frames.get(this.canvas);if(f){f.start=null;f.end=null;f.points=0;}
    return beginPath.apply(this,arguments);
  };
  ctx.moveTo=function(x,y){const f=frames.get(this.canvas);if(f){f.start=[x,y];f.points++;}return moveTo.apply(this,arguments);};
  ctx.lineTo=function(x,y){const f=frames.get(this.canvas);if(f){f.end=[x,y];f.points++;}return lineTo.apply(this,arguments);};
  ctx.stroke=function(){
    const f=frames.get(this.canvas);
    if(f?.points===2&&f.start&&f.end&&Math.abs(this.lineWidth-2)<.001&&
      ['#fbbf24','#92400e'].includes(this.strokeStyle)&&Math.abs(f.start[1]-f.end[1])<.001&&Math.abs(f.end[0]-f.start[0])>40){
      const m=this.getTransform();f.rail={a:xy(m,...f.start),b:xy(m,...f.end)};
    }
    return stroke.apply(this,arguments);
  };
  ctx.drawImage=function(s,...a){
    const f=frames.get(this.canvas);
    if(f&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32)
      f.raster={s,source:[s.width,s.height],box:box(this.getTransform(),...a)};
    return drawImage.call(this,s,...a);
  };
  for(const type of ['keydown','input','change'])
    document.addEventListener(type,e=>{
      if(e.target instanceof HTMLInputElement&&e.target.dataset?.testid?.startsWith('sf-param-'))
        events.push({type,key:e.key??null,control:e.target.dataset.testid,value:e.target.value,trusted:e.isTrusted});
    },true);
  const resolve=()=>{const c=document.querySelector(test),f=c&&frames.get(c);return {c,f};};
  window.__gratingFile={
    events,
    async read(){
      const {c,f}=resolve();if(!f?.raster)return null;
      const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
      const v=k=>({x:k.x*sx,y:k.y*sy});
      const b=k=>({left:k.left*sx,top:k.top*sy,right:k.right*sx,bottom:k.bottom*sy});
      const raster=f.raster.s,bytes=raster.getContext('2d').getImageData(0,0,raster.width,raster.height).data;
      const whole=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const hash=async q=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',q)),p=>p.toString(16).padStart(2,'0')).join('');
      const rawState=JSON.parse(c.dataset.waveOpticsRendered||'null');
      const [sourceSha,canvasSha]=await Promise.all([hash(bytes),hash(whole)]);
      return {seq:f.seq,state:rawState,raster:{source:f.raster.source,box:b(f.raster.box),sourceSha},canvasSha,
        labels:f.labels.map(l=>({...l,anchor:v(l.anchor),ink:b(l.ink)})),rail:f.rail?{a:v(f.rail.a),b:v(f.rail.b)}:null,
        canvas:{x:rect.left,y:rect.top,w:rect.width,h:rect.height,backing:[c.width,c.height],dpr:devicePixelRatio}};
    }
  };
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function wait(page,expected){
  await page.waitForFunction(exp=>{
    const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.waveOpticsRendered||'null');
    return s?.t===0&&s?.outerTime===0&&Object.entries(exp).every(([k,v])=>s[k]===v);
  },expected,{timeout:9000});
}
async function readouts(page,expected){
  const out={};
  for(const k of domKeys){
    const loc=page.getByTestId('sf-o01-'+k),value=expected[k];
    if(value===undefined){assert.equal(await loc.count(),0,'inapplicable output must be absent: '+k);}
    else{assert.equal((await loc.innerText()).trim(),value);out[k]=value;}
  }
  out.status=(await page.getByTestId('sf-o01-status').innerText()).trim();
  out.disclosure=(await page.getByTestId('sf-o01-readouts').innerText()).includes('横坐标 sin θ，非屏距');
  assert.equal(out.disclosure,true);
  return out;
}
const picker=page=>page.getByTestId('sf-o01-presets'),ctl=(page,k)=>page.getByTestId('sf-param-'+k);
async function openPanel(page){
  if(!await picker(page).isVisible())await page.getByTestId('sf-toggle-parameters').click();
  await picker(page).waitFor({state:'visible'});await settle(page);
}
async function noTime(page){
  assert.ok(await page.getByTestId('sf-play-pause').isDisabled());
  for(const name of ['单步','频闪'])assert.ok(await page.getByRole('button',{name,exact:true}).isDisabled());
  assert.ok(await page.getByLabel('播放倍速',{exact:true}).isDisabled());
  assert.equal(await page.getByTestId('sf-scope-channels').isVisible(),false);
  assert.equal(await page.locator('.uplot:visible').count(),0);
  const times=await page.evaluate(async()=>{
    const output=[];for(let i=0;i<12;i++){
      await new Promise(requestAnimationFrame);const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.waveOpticsRendered);
      output.push([s.t,s.outerTime,Number(document.querySelector('[data-testid="sf-summary-clock"]').dataset.sampleTime)]);
    }return output;
  });
  assert.ok(times.every(t=>t.every(s=>s===0)));
  return {play:'disabled',step:'disabled',strobe:'disabled',speed:'disabled',scope:'not visible',heldRAFs:times};
}
function layout(n){
  const ticks=n.labels.filter(l=>/^-?\d+\.\d{2,4}$/.test(l.text));
  const note=n.labels.find(l=>l.text==='远场图样 · sin θ · 非屏上距离');
  const q=n.labels.find(l=>l.text==='sin θ');
  const ap=n.labels.find(l=>l.text==='狭缝开口平面 · 比例示意');
  return {qLabels:ticks.map(t=>[t.text,t.anchor.x,t.anchor.y]),qSpread:ticks.length?Math.max(...ticks.map(t=>t.anchor.y))-Math.min(...ticks.map(t=>t.anchor.y)):null,
    noteGap:note?n.raster.box.top-note.ink.bottom:null,axisToRail:q&&n.rail?n.rail.a.y-q.ink.bottom:null,
    titles:{ap, note, q}};
}
async function shot(page,label,expected,fields,multi){
  await wait(page,expected);await settle(page);
  const native=await page.evaluate(()=>window.__gratingFile.read());
  const out=await readouts(page,fields);const f=label+'.png';
  assert.ok(native?.raster?.sourceSha&&native.canvasSha,'actual raster and underlying Canvas needed');
  assert.match(out.status,multi?/多缝远场 · 归一化光强/:/单缝远场 · 无光栅级次/);
  const raw=await page.screenshot({path:path.join(outDir(),f)});
  const result={file:f,sha256:d(raw),size:raw.length,native,readouts:out,layout:layout(native),preset:await picker(page).inputValue()};
  r.rows.push(result);return result;
}
function outDir(){return 'artifacts/grating-order3-stock-file';}
let browser,page;
try{
  seal();browser=await launchBrowser();r.browser=browser.version();
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
  page=await context.newPage();page.setDefaultTimeout(14000);
  page.on('pageerror',e=>r.errors.push(e.message));page.on('console',e=>{if(e.type()==='error')r.consoleErrors.push(e.text());});
  const exact=pathToFileURL(file).href;let originNavigations=0;
  page.on('request',req=>{
    const u=req.url();if(/^https?:/.test(u))r.external.push(u);
    if(u===exact&&req.resourceType()==='document')originNavigations++;
    else if(/^file:/.test(u))r.extraLocalFiles.push({type:req.resourceType(),basename:u.split('/').at(-1)});
  });
  await page.addInitScript(observe);
  await page.goto(exact);
  assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
  await wait(page,initial);await openPanel(page);
  assert.equal(await picker(page).inputValue(),preset,'stock launch, no preset selection before evidence');
  r.transport=await page.evaluate(()=>({
    origin:location.protocol,online:navigator.onLine,viewport:[innerWidth,innerHeight],
    linkedRuntime:[...document.querySelectorAll('script[src], link[rel="stylesheet"][href]')].map(e=>e.getAttribute('src')??e.getAttribute('href'))
  }));
  assert.equal(r.transport.origin,'file:');assert.equal(r.transport.online,false);assert.deepEqual(r.transport.linkedRuntime,[]);
  r.staticControls=await noTime(page);
  for(const k of ['wavelengthNm','slitWidthMicron','gratingPitchMicron','slitCountN'])assert.ok(await ctl(page,k).isVisible(),k);
  for(const k of ['wedgeAngleDeg','lensRadiusR','halfWaveLoss','refractiveIndexN2'])assert.equal(await ctl(page,k).count(),0,k);
  assert.equal(await ctl(page,'gratingPitchMicron').inputValue(),'12');
  const a=await shot(page,'01-stock-grating-file-ready',initial,ready,true);
  r.stockVisualHolds=[];
  for(const [ok,reason] of [
    [a.layout.qLabels.length===5&&a.layout.qSpread<=.7,'stock file q tick count/alignment'],
    [a.layout.noteGap!==null&&a.layout.noteGap>=2.5,'stock file disclaimer/raster gap'],
    [a.layout.axisToRail!==null&&a.layout.axisToRail>=4,'stock file axis/physical wavelength rail clearance'],
    [a.layout.titles.ap&&a.layout.titles.note&&a.layout.titles.q,'stock file missing an actual teaching caption']
  ])if(!ok)r.stockVisualHolds.push(reason);

  const pitch=ctl(page,'gratingPitchMicron');
  await pitch.press('ArrowLeft');await wait(page,{...initial,gratingPitchMicron:11});
  await pitch.press('ArrowLeft');await wait(page,{...initial,gratingPitchMicron:10});
  const b=await shot(page,'02-file-actual-pitch-ten',{...initial,gratingPitchMicron:10},
    {missingOrderRatio:'2.50000',gratingMaxOrder:'15',missingOrderCount:'3',firstMissingOrder:'5',centerIntensity:'1.00000'},true);
  assert.equal(b.preset,'','real modified file state shows custom parameters');
  assert.notEqual(b.native.raster.sourceSha,a.native.raster.sourceSha);
  assert.equal(await pitch.inputValue(),'10');

  // Check the actual file control applicability without selecting a different preset.
  const n=ctl(page,'slitCountN');
  for(let k=5;k>=1;k--){await n.press('ArrowLeft');await wait(page,{...initial,gratingPitchMicron:10,slitCountN:k});}
  assert.equal(await pitch.count(),0,'pitch is not a single-slit control');
  const c=await shot(page,'03-file-single-slit-applicability',{...initial,gratingPitchMicron:10,slitCountN:1},{centerIntensity:'1.00000'},false);
  assert.notEqual(c.native.raster.sourceSha,b.native.raster.sourceSha);
  r.events=await page.evaluate(()=>window.__gratingFile.events);
  const trustedKeys=r.events.filter(e=>e.type==='keydown'&&e.trusted&&e.key==='ArrowLeft');
  assert.equal(trustedKeys.filter(e=>e.control==='sf-param-gratingPitchMicron').length,2);
  assert.equal(trustedKeys.filter(e=>e.control==='sf-param-slitCountN').length,5);
  assert.ok(r.events.some(e=>e.type==='input'&&e.trusted&&e.value==='10'));
  assert.ok(r.events.some(e=>e.type==='input'&&e.trusted&&e.value==='1'));

  // Reload the identical html; no selection of a different optical preset.
  await page.reload();await wait(page,initial);await openPanel(page);
  const ret=await shot(page,'04-file-stock-reload',initial,ready,true);
  assert.equal(ret.preset,preset);
  assert.deepEqual(ret.native.state,a.native.state);
  assert.equal(ret.native.raster.sourceSha,a.native.raster.sourceSha);
  assert.equal(ret.native.canvasSha,a.native.canvasSha,'exact native raw Canvas restore on same stock file');
  assert.deepEqual(ret.layout,a.layout);
  r.transport.fileDocumentNavigations=originNavigations;
  assert.equal(originNavigations,2);
  assert.deepEqual(r.extraLocalFiles,[]);assert.deepEqual(r.errors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
  r.status=r.stockVisualHolds.length?'PASS_STOCK_FILE_ORIGIN_WITH_EXPLICIT_VISUAL_HOLD':'PASS_EXACT_STOCK_GRATING_FILE_ORIGIN_PENDING_DIRECT_VISUAL_REVIEW';
}catch(e){
  r.status='HOLD_OR_HARNESS_FAILURE';r.failure=String(e?.stack??e);
  if(page&&!page.isClosed())try{
    const x=await page.screenshot({path:path.join(out,'stopped-original.png')});r.stopped={file:'stopped-original.png',sha256:d(x),size:x.length};
  }catch{}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
  console.log(JSON.stringify({status:r.status,transport:r.transport,build:r.build,
    rows:r.rows.map(x=>({file:x.file,readouts:x.readouts,geometry:{qSpread:x.layout.qSpread,noteGap:x.layout.noteGap,axisToRail:x.layout.axisToRail}})),
    failure:r.failure},null,2));
  await browser?.close();
}
