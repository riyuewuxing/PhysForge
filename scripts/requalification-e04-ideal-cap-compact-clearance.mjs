import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const baseline='47f7bc84ee5fa8bc3e1dd69ca8cfe7a878854977';
const preset='single-rod-ideal-cap-constant-force',model='em-induction-double-rod';
const out='artifacts/e04-ideal-cap-compact';
const sync=path.join(process.env.RUNNER_TEMP??'/tmp','e04-ideal-cap-compact-rgba');
const phase=process.argv[2];
assert.ok(['before','after'].includes(phase),'Use before or after');
const report={phase,preset,status:'NOT_RUN',baseline,compact:[],negative:null,images:[],pageErrors:[],consoleErrors:[],external:[]};
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(sync,{recursive:true});
const digest=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,e,k)=>assert.ok(Math.abs(a-b)<=e,k+': '+a+' vs '+b);
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();

function verifyBuild(){
  const root='apps/web/dist',manifest='t02-build-provenance.json',seal=JSON.parse(fs.readFileSync(path.join(root,manifest)));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(dir,e.name);
    return e.isDirectory()?walk(f):e.name===manifest?[]:[[f.slice(root.length+1),digest(fs.readFileSync(f))]];
  });
  assert.equal(seal.distSha256,digest(JSON.stringify(walk(root))));
  assert.equal(seal.indexSha256,digest(fs.readFileSync(path.join(root,'index.html'))));
  const source=git(['rev-parse','HEAD']);
  assert.equal(source,process.env.GITHUB_SHA);
  assert.equal(seal.source,phase==='before'?baseline:source);
  if(phase==='before'){
    assert.equal(String(seal.run),'47404865447');
    assert.equal(seal.distSha256,'523b002e831a8f287700ab7868f18b5ba35b2d286870321ada9ba06ec1067e66');
    assert.equal(seal.indexSha256,'53c67df8c89eb9df364a2b765a9139b26a004594dbbe6617c2b3ac3f5a8bd435');
  }
  const allowed=['.github/workflows/v4-dot-e04-ideal-cap-clearance-luna-b.yml',
    'docs/v4-e04-luna-b-ideal-cap-compact-clearance-receipt.md',
    'scripts/requalification-e04-ideal-cap-compact-clearance.mjs',
    'simulations/em-induction-double-rod/plugin.ts'];
  assert.deepEqual(git(['diff','--name-only',baseline,source]).split('\n').sort(),allowed.sort(),
    'exact production ownership: no Stage, helper, engine, battery or other path');
  report.scopeDiff=allowed;
  const paths=['apps/web/src/components/SimulationStage.tsx','apps/web/src/stage/AutoFbdOverlay.tsx',
    ...['engine.ts','viewport.ts','labelLayout.ts','plugin.ts'].map(x=>'simulations/em-induction-double-rod/'+x)];
  report.blobs=Object.fromEntries(paths.map(p=>[p,{baseline:git(['rev-parse',baseline+':'+p]),candidate:git(['rev-parse',source+':'+p])}]));
  for(const [p,b] of Object.entries(report.blobs))assert.equal(b.baseline===b.candidate,!p.endsWith('/plugin.ts'),p);
  report.build={...seal,files:walk(root).length};report.source=source;
}

// The exact live renderer is called through the original native Canvas methods.
// This only observes paths, glyph bounds, and the fallback plate already painted.
const readState=page=>page.getByTestId('simulation-canvas').getAttribute('data-induction-rendered').then(JSON.parse);
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
function instrument(page,origin,report){
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
}
const noErrors=r=>{
  assert.deepEqual(r.pageErrors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
};
async function selectPreset(page){
  const field=page.getByTestId('preset-select');
  await field.waitFor({state:'visible'});
  await field.selectOption(preset);
  assert.equal(await field.inputValue(),preset);
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.t===0&&s?.x1===1&&s?.rodMode==='single'&&s?.v1===0&&s?.current===1&&s?.magneticB===2&&s?.railWidth===1;
  },undefined,{timeout:12000});
  await settle(page);
  assert.equal(Number(await page.getByTestId('param-slider-resistorR').inputValue()),0);
  assert.equal(Number(await page.getByTestId('param-slider-capacitance').inputValue()),.25);
  return readState(page);
}
async function shot(page,out,report,name){
  const file=name+'.png',b=await page.screenshot({path:path.join(out,file)});
  report.images.push({file,bytes:b.length,sha256:digest(b),source:'Native ordinary composited Chromium screenshot; not a raw canvas dump'});
  return file;
}
async function tools(page,open){
  const menu=page.getByTestId('tools-menu'),button=page.getByTestId('btn-tools-menu');
  if(Boolean(await menu.count())!==open)await button.click();
  await menu.waitFor({state:open?'visible':'detached'});
}
async function changeTheme(page,target){
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await tools(page,true);await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target,{timeout:8000});
  await tools(page,false);await settle(page);
}
const modelUrl=origin=>origin+'/PhysForge/?model='+model;

function installTrace() {
  const frames=new WeakMap();
  let serial=0;
  const p=CanvasRenderingContext2D.prototype;
  const {fillRect,roundRect,arc,fillText,beginPath,moveTo,lineTo,stroke}=p;
  const canvasSelector='[data-testid="simulation-canvas"]';
  const toPoint=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const toBox=(m,x,y,w,h)=>{
    const q=[toPoint(m,x,y),toPoint(m,x+w,y),toPoint(m,x,y+h),toPoint(m,x+w,y+h)];
    return {left:Math.min(...q.map(v=>v.x)),right:Math.max(...q.map(v=>v.x)),
      top:Math.min(...q.map(v=>v.y)),bottom:Math.max(...q.map(v=>v.y))};
  };
  p.fillRect=function(x,y,w,h){
    if(this.canvas?.dataset?.testid==='simulation-canvas'&&x===0&&y===0){
      const m=this.getTransform();
      if(Math.abs(m.a*w-this.canvas.width)<2&&Math.abs(m.d*h-this.canvas.height)<2)
        frames.set(this.canvas,{serial:++serial,numeric:[],arrows:[],sceneLabels:[],marker:null,rounded:null,field:[],fieldPath:null,plate:null,genericFbd:[]});
    }
    const f=frames.get(this.canvas);
    if(f&&h===17&&String(this.fillStyle).replace(/\s+/g,'')==='rgba(15,23,42,0.85)')
      f.plate=toBox(this.getTransform(),x,y,w,h);
    return fillRect.apply(this,arguments);
  };
  // Match the E04 producer's pen and its two diagonal segments. Call through
  // to native Canvas: the logger never paints or replaces a field mark.
  const same=(a,b)=>Math.abs(a-b)<1e-5;
  const isFieldPen=ctx=>ctx.lineCap==='round'&&same(ctx.lineWidth,1.4)&&
    ((ctx.strokeStyle==='#64748b'&&same(ctx.globalAlpha,.86))||
     (ctx.strokeStyle==='#94a3b8'&&same(ctx.globalAlpha,.46)));
  p.beginPath=function(){
    const f=frames.get(this.canvas);
    if(f)f.fieldPath=isFieldPen(this)?[]:null;
    return beginPath.apply(this,arguments);
  };
  const capturePoint=(ctx,op,x,y)=>{
    const points=frames.get(ctx.canvas)?.fieldPath;
    if(points&&points.length<5)points.push({op,x,y});
  };
  p.moveTo=function(x,y){
    capturePoint(this,'M',x,y);
    return moveTo.apply(this,arguments);
  };
  p.lineTo=function(x,y){
    capturePoint(this,'L',x,y);
    return lineTo.apply(this,arguments);
  };
  p.stroke=function(){
    const result=stroke.apply(this,arguments);
    const f=frames.get(this.canvas),points=f?.fieldPath;
    if(!arguments.length&&points?.length===4&&isFieldPen(this)){
      const [a,b,c,d]=points;
      if(a.op==='M'&&b.op==='L'&&c.op==='M'&&d.op==='L'&&
          same(b.x-a.x,8)&&same(b.y-a.y,8)&&same(c.x,b.x)&&same(c.y,a.y)&&same(d.x,a.x)&&same(d.y,b.y)){
        const m=this.getTransform(),pad=this.lineWidth/2;
        f.field.push({center:toPoint(m,(a.x+b.x)/2,(a.y+b.y)/2),
          bounds:toBox(m,a.x-pad,a.y-pad,b.x-a.x+2*pad,b.y-a.y+2*pad),
          segments:points.map(q=>({...toPoint(m,q.x,q.y),op:q.op})),style:this.strokeStyle,
          alpha:this.globalAlpha,lineWidthBacking:this.lineWidth*Math.hypot(m.a,m.b),composite:this.globalCompositeOperation});
      }
    }
    if(f)f.fieldPath=null;
    return result;
  };
  p.arc=function(x,y,r,start,end){
    const f=frames.get(this.canvas);
    if(f&&(r===7||r===9)&&start===0&&Math.abs(end-2*Math.PI)<1e-6)
      f.marker={...toPoint(this.getTransform(),x,y),radius:r};
    return arc.apply(this,arguments);
  };
  p.roundRect=function(x,y,w,h){
    const f=frames.get(this.canvas);
    if(f&&[x,y,w,h].every(Number.isFinite))f.rounded=toBox(this.getTransform(),x,y,w,h);
    return roundRect.apply(this,arguments);
  };
  p.fillText=function(value,x,y){
    const f=frames.get(this.canvas),text=String(value);
    if(f&&(/^(?:F外|F安|v =|I =|B =|电容 C|移动示意窗|地面系沿轨)/.test(text))){
      const m=this.getTransform(),metrics=this.measureText(text);
      const fontPx=Number(/\b([\d.]+)px/.exec(this.font)?.[1]??0);
      const ink=toBox(m,x-metrics.actualBoundingBoxLeft,y-metrics.actualBoundingBoxAscent,
        metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
        metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent);
      const label={text,font:this.font,fontPx,fontPxBacking:fontPx*Math.hypot(m.a,m.b),
        anchor:toPoint(m,x,y),ink,baseline:this.textBaseline,align:this.textAlign,color:this.fillStyle};
      if(/^(?:F安₁|F外) =/.test(text)&&this.font.startsWith('bold 12px'))f.genericFbd.push({...label,card:f.plate});
      else if(text==='F外')f.arrows.push(label);
      else if(/^F外=\d{1,2}\.\dN$/.test(text))f.numeric.push({...label,marker:f.marker,card:this.textBaseline==='middle'?f.rounded:null});
      else f.sceneLabels.push(label);
    }
    return fillText.apply(this,arguments);
  };
  window.__pfE04NumericForce={
    read(){
      const c=document.querySelector(canvasSelector),f=c&&frames.get(c);
      if(!f||!c.width||!c.height)return null;
      const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
      const box=b=>b?{left:b.left*sx,right:b.right*sx,top:b.top*sy,bottom:b.bottom*sy}:null;
      const point=m=>m?{...m,x:m.x*sx,y:m.y*sy}:null;
      const label=m=>({...m,fontPxCss:m.fontPxBacking*sx,anchor:point(m.anchor),ink:box(m.ink),
        marker:point(m.marker),card:box(m.card)});
      return {serial:f.serial,state:JSON.parse(c.dataset.inductionRendered||'null'),view:JSON.parse(c.dataset.inductionView||'null'),
        autoFit:c.dataset.inductionAutoFit==='true',genericFbd:f.genericFbd.map(label),numeric:f.numeric.map(label),arrows:f.arrows.map(label),sceneLabels:f.sceneLabels.map(label),
        field:f.field.map(q=>({...q,center:point(q.center),bounds:box(q.bounds),
          segments:q.segments.map(point),lineWidthCss:q.lineWidthBacking*sx})),
        canvas:{x:rect.left,y:rect.top,width:rect.width,height:rect.height,dpr:devicePixelRatio},
        viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,cursor:c.style.cursor};
    }
  };
}


const read=page=>page.evaluate(()=>window.__pfE04NumericForce.read());
const neutral=page=>page.mouse.move(2,2);
const gap=(a,b)=>Math.hypot(Math.max(0,a.left-b.right,b.left-a.right),Math.max(0,a.top-b.bottom,b.top-a.bottom));
const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
const amp=f=>f.sceneLabels.find(l=>l.text==='F安 = 2.00 N');
const nonAmp=f=>f.sceneLabels.filter(l=>l.text!=='F安 = 2.00 N');

async function stepTo(page,start,n){
  for(let k=start+1;k<=n;k++){
    await page.getByTestId('btn-step').click();
    await page.waitForFunction(t=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-t)<=1e-7,k/60,{timeout:7000});
  }
  await settle(page);
}

async function backing(page){
  const q=await page.evaluate(()=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]');
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let raw='';for(let i=0;i<d.length;i+=16384)raw+=String.fromCharCode(...d.subarray(i,i+16384));
    return {w:c.width,h:c.height,b64:btoa(raw)};
  });
  const {w,h}=q,bytes=Buffer.from(q.b64,'base64');
  assert.equal(bytes.length,w*h*4);
  return {w,h,bytes,sha256:digest(bytes)};
}
const rawSummary=({w,h,sha256})=>({w,h,sha256});
function rawDiff(a,b){
  assert.deepEqual([a.w,a.h],[b.w,b.h],'backing store dimensions');
  let count=0,minX=a.w,minY=a.h,maxX=-1,maxY=-1;
  for(let y=0,i=0;y<a.h;y++)for(let x=0;x<a.w;x++,i+=4)
    if(a.bytes.readUInt32LE(i)!==b.bytes.readUInt32LE(i)){
      count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
    }
  return {count,bounds:count?{left:minX,top:minY,right:maxX+1,bottom:maxY+1}:null};
}
const remember=(key,r)=>fs.writeFileSync(path.join(sync,key+'.rgba'),r.bytes);
function previous(key,meta){
  const bytes=fs.readFileSync(path.join(sync,key+'.rgba'));
  assert.equal(digest(bytes),meta.sha256);return {...meta,bytes};
}
async function grayPatch(page,f,m){
  return page.evaluate(({x,y,theme})=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]'),rect=c.getBoundingClientRect();
    const ix=Math.floor(x*c.width/rect.width),iy=Math.floor(y*c.height/rect.height);
    const d=c.getContext('2d').getImageData(ix-2,iy-2,5,5).data;
    const rgba=Array.from({length:25},(_,i)=>Array.from(d.slice(i*4,i*4+4)));
    return {rgba,grayHits:rgba.filter(([r,g,b,a])=>a===255&&g-r>=5&&b-g>=7&&b-r>=18&&
      (theme==='projector'?r>=100&&r<200:r>38&&r<113)).length};
  },{x:m.center.x,y:m.center.y,theme:f.theme});
}

function assertFrame(f,t){
  assert.ok(f?.state&&f.view&&f.autoFit&&f.view.safe);
  assert.equal(f.state.rodMode,'single');assert.equal(f.state.magneticB,2);assert.equal(f.state.railWidth,1);
  near(f.state.t,t,1e-8,'physical time');near(f.state.x1,1+t*t,2e-7,'physical x₁');
  near(f.state.v1,2*t,2e-7,'physical velocity');near(f.state.current,1,2e-8,'ideal charging current');
  assert.equal(f.numeric.length,1,'one external force handle label');
  assert.equal(f.numeric[0].text,'F外=4.0N');
  assert.equal(f.numeric[0].marker.radius,7);
  assert.equal(f.arrows.length,1,'one external force arrow caption');
  assert.equal(f.field.length,21);
  assert.ok(f.field.every(q=>q.composite==='source-over'&&Math.abs(q.lineWidthCss-1.4)<.1));
}
let browser,server,page;
try{
  verifyBuild();
  const old=phase==='after'?JSON.parse(fs.readFileSync(path.join(out,'before-report.json'),'utf8')):null;
  if(old)assert.equal(old.status,'REPRODUCED_EXACT_IDEAL_CAP_NEGATIVE_CONTROLS');
  const local=await startDistServer();server=local.server;
  browser=await launchBrowser();report.browser=browser.version();
  page=await browser.newPage({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  instrument(page,local.origin,report);await page.addInitScript(installTrace);
  await page.goto(modelUrl(local.origin));await selectPreset(page);
  await page.getByTestId('btn-reset-view').click();await stepTo(page,0,30);
  for(const theme of ['chalkboard','projector']){
    await changeTheme(page,theme);
    for(const mode of ['studio','fullscreen']){
      const k=theme+'-'+mode;
      if(mode==='fullscreen'){
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      }
      await neutral(page);await settle(page);
      const f=await read(page),r=await backing(page),a=amp(f);
      const original=await shot(page,out,report,phase+'-1024x576-'+k);
      const item={theme,mode,original,frame:f,raw:rawSummary(r),nearest:false};
      report.compact.push(item);
      assertFrame(f,.5);assert.equal(f.theme,theme);assert.ok(a);assert.equal(a.fontPx,17);
      assert.ok(f.view.width<=1100&&f.view.height<=600,'compact gates cover this actual Canvas');
      assert.ok(nonAmp(f).some(l=>l.text==='地面系沿轨 x₁ = 1.25 m'));
      assert.ok(nonAmp(f).some(l=>l.text==='v = 1.00 m/s'));
      const dg=f.field.map(q=>gap(q.bounds,a.ink)),minGap=Math.min(...dg);
      item.nearest={minGap,ix:dg.indexOf(minGap),seenAtHistoricalCross:await grayPatch(page,f,f.field[8])};
      for(const other of [...nonAmp(f),...f.arrows,...f.numeric])
        assert.equal(overlap(a.ink,other.ink),0,'do not trade one obstruction for another: '+other.text);
      if(!old){
        remember('1024-'+k,r);
        assert.ok(overlap(a.ink,f.field[8].bounds)>0&&minGap===0,'exact old native field crossing '+k);
      }else{
        const b=old.compact.find(o=>o.theme===theme&&o.mode===mode);
        assert.ok(b&&b.nearest.minGap===0);
        for(const key of ['state','view','field','canvas','numeric','arrows','genericFbd'])assert.deepEqual(f[key],b.frame[key],key+' stable '+k);
        assert.deepEqual(nonAmp(f),nonAmp(b.frame),'unrelated labels stable '+k);
        assert.equal(a.color,amp(b.frame).color);
        assert.equal(a.font,amp(b.frame).font);
        assert.ok(minGap>=3,'measured painted Ampère-to-field clearance of only '+minGap+' CSS px');
        assert.ok(item.nearest.seenAtHistoricalCross.grayHits>=1,'the same old crossed mark remains visibly painted');
        const delta=rawDiff(previous('1024-'+k,b.raw),r);
        item.changed=delta;
        assert.ok(delta.count>25&&delta.bounds);
        const oldInk=amp(b.frame).ink,newInk=a.ink;
        const sx=r.w/f.canvas.width,sy=r.h/f.canvas.height;
        const allowed={left:Math.floor(Math.min(oldInk.left,newInk.left)*sx)-2,right:Math.ceil(Math.max(oldInk.right,newInk.right)*sx)+2,
          top:Math.floor(Math.min(oldInk.top,newInk.top)*sy)-2,bottom:Math.ceil(Math.max(oldInk.bottom,newInk.bottom)*sy)+2};
        item.allowed=allowed;
        assert.ok(delta.bounds.left>=allowed.left&&delta.bounds.right<=allowed.right&&
          delta.bounds.top>=allowed.top&&delta.bounds.bottom<=allowed.bottom,'raw Canvas changed outside this one label');
      }
      if(mode==='fullscreen'){
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
      }
    }
  }

  await page.setViewportSize({width:1280,height:720});await changeTheme(page,'chalkboard');
  await page.getByTestId('btn-reset-view').click();await stepTo(page,30,39);
  const detail=page.locator('[data-testid=right-control-panel] details');
  if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
  const force=page.getByLabel('安培力与外力矢量',{exact:true});assert.equal(await force.isChecked(),true);
  await neutral(page);await settle(page);
  const f=await read(page),native=await backing(page);assertFrame(f,.65);
  assert.ok(f.view.width>1100&&f.view.height>600,'native negative is outside the compact scope');
  const result={frame:f,native:rawSummary(native)};
  report.negative=result;
  const toggle=async()=>{await tools(page,true);await page.getByTestId('btn-auto-fbd').click();await tools(page,false);await settle(page);};
  await toggle();
  result.noDupRaw=rawDiff(native,await backing(page)).count;
  assert.equal(result.noDupRaw,0,'no fallback duplicate when model forces visible');
  await force.uncheck();await settle(page);
  const fallbackFrame=await read(page),fallback=await backing(page);
  result.fallback={frame:fallbackFrame,raw:rawSummary(fallback),original:await shot(page,out,report,phase+'-1280x720-ideal-fallback-original')};
  const label=fallbackFrame.genericFbd.find(l=>l.text==='F外 = 4.00 N');
  const velocity=fallbackFrame.sceneLabels.find(l=>l.text==='v = 1.30 m/s');
  assert.ok(label?.card&&velocity,'actual generic label backing and actual cyan speed');
  assert.equal(fallbackFrame.genericFbd.length,2);
  result.fallback.collisionArea=overlap(label.card,velocity.ink);
  assert.ok(result.fallback.collisionArea>10,'known shared fallback issue must stay separate from this local repair');
  await toggle();
  result.fallback.changed=rawDiff(fallback,await backing(page)).count;
  assert.ok(result.fallback.changed>50);
  await force.check();await settle(page);
  result.returnRaw=rawDiff(native,await backing(page)).count;
  assert.equal(result.returnRaw,0);
  const returned=await read(page);
  assert.deepEqual(returned.state,f.state);assert.deepEqual(returned.view,f.view);
  if(old){
    for(const k of ['state','view','field','canvas','numeric','arrows','sceneLabels','genericFbd'])assert.deepEqual(f[k],old.negative.frame[k]);
    assert.deepEqual(result.native,old.negative.native,'outside-budget native whole Canvas equality');
    assert.deepEqual(result.fallback.raw,old.negative.fallback.raw,'outside-budget fallback whole Canvas equality');
    assert.equal(result.fallback.collisionArea,old.negative.fallback.collisionArea);
  }
  noErrors(report);
  report.status=old?'PASS_LOCAL_IDEAL_CAP_COMPACT_ONLY_SHARED_FALLBACK_HOLD':'REPRODUCED_EXACT_IDEAL_CAP_NEGATIVE_CONTROLS';
}catch(e){
  report.status='HOLD_OR_HARNESS_FAILURE';report.pageErrors.push(String(e?.stack??e));
  if(page&&!page.isClosed())try{await shot(page,out,report,phase+'-stopped-state');}catch{}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,phase+'-report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,build:report.build,compact:report.compact.map(x=>({theme:x.theme,mode:x.mode,
    clearance:x.nearest?.minGap,changed:x.changed,grayHits:x.nearest?.seenAtHistoricalCross?.grayHits})),
    fallback:report.negative?.fallback?.collisionArea,errors:report.pageErrors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
