import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='optics-wave-interference',preset='grating-missing-order-3';
const base='71937f2a0b23b448e9d5a8d7a641b989628472db',mode='single-slit-grating';
const initial={mode,wavelengthNm:633,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:6};
const out='artifacts/grating-order3-luna-b';fs.mkdirSync(out,{recursive:true});
const report={model,preset,status:'NOT_RUN',phases:{},errors:[],pageErrors:[],consoleErrors:[],external:[],native:[],controls:{},images:[]};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
function exactBuild(){
  const root='apps/web/dist',f='t02-build-provenance.json',build=JSON.parse(fs.readFileSync(root+'/'+f));
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const n=p+'/'+e.name;return e.isDirectory()?walk(n):e.name===f?[]:[[n.slice(root.length+1),d(fs.readFileSync(n))]];
  });
  assert.equal(build.source,base);assert.equal(String(build.run),'47406679562');
  assert.equal(build.distSha256,'795c8c93ce44d01e6ce9cee09b05d66698e78ac49b110f9101716676e49c3aa4');
  assert.equal(build.distSha256,d(JSON.stringify(walk(root))));
  assert.equal(build.indexSha256,'13b19de59cf164a6a13c84ba85d702b09b92484a425f9be83fa4dde0fac38dfe');
  assert.equal(build.indexSha256,d(fs.readFileSync(root+'/index.html')));
  const source=git('rev-parse','HEAD');
  assert.equal(source,process.env.GITHUB_SHA);
  assert.deepEqual(git('diff','--name-only',base,source).split('\n').sort(),[
    '.github/workflows/v4-dot-grating-order3-luna-b.yml',
    'docs/v4-luna-b-grating-order3-receipt.md',
    'scripts/requalification-grating-order3-luna-b.mjs'
  ],'evidence-only delta, not a new optics or Stage product');
  report.build=build;report.source=source;
  report.closure=Object.fromEntries([
    ...['engine.ts','sceneGeometry.ts','presets.ts','plugin.ts'].map(x=>'simulations/optics-wave-interference/'+x),
    'apps/web/src/components/SimulationStage.tsx','apps/web/src/components/RightControlPanel.tsx','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts'
  ].map(p=>[p,git('rev-parse',base+':'+p)]));
}

// Call through to every native Canvas method. Read actual paint geometry/text only.
function install(){
  const roots=new WeakMap(),p=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText,beginPath,moveTo,lineTo,stroke,drawImage,arc}=p;
  let seq=0;
  const key='simulation-canvas',select='[data-testid="simulation-canvas"]',events=[];
  const point=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{const a=point(m,x,y),b=point(m,x+w,y+h);return {left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)}};
  p.fillRect=function(x,y,w,h){
    if(this.canvas?.dataset?.testid===key){
      const m=this.getTransform();
      if(x===0&&y===0&&Math.abs(w*m.a-this.canvas.width)<2&&Math.abs(h*m.d-this.canvas.height)<2)
        roots.set(this.canvas,{seq:++seq,labels:[],slitBars:[],lines:[],profiles:[],patterns:[],arcs:[],path:null});
      const f=roots.get(this.canvas),fill=this.fillStyle;
      if(f&&['#94a3b8','#64748b'].includes(fill)&&w>1&&h>3&&h<100)
        f.slitBars.push({box:box(m,x,y,w,h),fill});
    }
    return fillRect.apply(this,arguments);
  };
  p.fillText=function(v,x,y){
    const f=roots.get(this.canvas);
    if(f){const m=this.getTransform(),t=String(v),k=this.measureText(t);
      const fs=Number(/\b([\d.]+)px/.exec(this.font)?.[1]??0);
      f.labels.push({text:t,font:this.font,pixels:fs*Math.hypot(m.a,m.b),color:this.fillStyle,align:this.textAlign,
        baseline:this.textBaseline,anchor:point(m,x,y),ink:box(m,x-k.actualBoundingBoxLeft,y-k.actualBoundingBoxAscent,
          k.actualBoundingBoxLeft+k.actualBoundingBoxRight,k.actualBoundingBoxAscent+k.actualBoundingBoxDescent)});
    }
    return fillText.apply(this,arguments);
  };
  p.beginPath=function(){const f=roots.get(this.canvas);if(f)f.path={n:0,a:null,b:null,box:null};return beginPath.apply(this,arguments)};
  const add=(ctx,x,y)=>{
    const f=roots.get(ctx.canvas)?.path;if(!f)return;
    ++f.n;if(!f.a)f.a={x,y};f.b={x,y};
    const k=f.box??{left:x,top:y,right:x,bottom:y};
    f.box={left:Math.min(k.left,x),top:Math.min(k.top,y),right:Math.max(k.right,x),bottom:Math.max(k.bottom,y)};
  };
  p.moveTo=function(x,y){add(this,x,y);return moveTo.apply(this,arguments)};
  p.lineTo=function(x,y){add(this,x,y);return lineTo.apply(this,arguments)};
  p.stroke=function(){
    const f=roots.get(this.canvas),k=f?.path;
    if(f&&k?.n>1){
      const m=this.getTransform(),c=this.strokeStyle,w=this.lineWidth;
      const n={a:point(m,k.a.x,k.a.y),b:point(m,k.b.x,k.b.y),stroke:c,width:w,dash:this.getLineDash()};
      if(k.n===2&&['#cbd5e1','#1e293b','#fbbf24','#92400e','#b45309','#334155'].includes(c))f.lines.push(n);
      if(k.n>20&&['#67e8f9','#075985'].includes(c)&&Math.abs(w-1.6)<1e-5)
        f.profiles.push({...n,n:k.n,box:box(m,k.box.left,k.box.top,k.box.right-k.box.left,k.box.bottom-k.box.top)});
    }
    return stroke.apply(this,arguments);
  };
  p.arc=function(x,y,r,a,b){
    const f=roots.get(this.canvas);
    if(f&&r>=4&&r<=20&&a===0&&b>6.2)f.arcs.push({...point(this.getTransform(),x,y),r});
    return arc.apply(this,arguments);
  };
  p.drawImage=function(img,...a){
    const f=roots.get(this.canvas);
    if(f&&img instanceof HTMLCanvasElement&&a.length===4&&img.width>30&&img.height>30)
      f.patterns.push({source:[img.width,img.height],box:box(this.getTransform(),...a)});
    return drawImage.call(this,img,...a);
  };
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel'])
    document.addEventListener(name,e=>{
      if(e.target?.dataset?.testid!==key||(name==='pointermove'&&!(e.buttons&1)))return;
      events.push({name,x:e.clientX,y:e.clientY,buttons:e.buttons,kind:e.pointerType,trusted:e.isTrusted,captured:e.target.hasPointerCapture(e.pointerId)});
    },true);
  window.__pfGrating={
    events,
    read(){
      const c=document.querySelector(select),f=c&&roots.get(c);if(!f)return null;
      const rr=c.getBoundingClientRect(),sx=rr.width/c.width,sy=rr.height/c.height;
      const xy=k=>({x:k.x*sx,y:k.y*sy});
      const bb=k=>({left:k.left*sx,top:k.top*sy,right:k.right*sx,bottom:k.bottom*sy});
      const rect=k=>({x:k.left,y:k.top,w:k.width,h:k.height});
      const chrome={};
      for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel']){
        const el=document.querySelector('[data-testid="'+id+'"]');
        if(el?.getClientRects().length){chrome[id]=rect(el.getBoundingClientRect());
          if(id==='fullscreen-title')chrome.titleInk=Array.from(el.children).flatMap(c=>{
            const r=document.createRange();r.selectNodeContents(c);return Array.from(r.getClientRects()).map(rect);
          });
        }
      }
      return {seq:f.seq,state:JSON.parse(c.dataset.waveOpticsRendered||'null'),theme:document.documentElement.dataset.theme,
        viewport:[innerWidth,innerHeight],canvas:{...rect(rr),backing:[c.width,c.height],dpr:devicePixelRatio},chrome,
        labels:f.labels.map(q=>({...q,px:q.pixels*sx,anchor:xy(q.anchor),ink:bb(q.ink)})),
        patterns:f.patterns.map(q=>({...q,box:bb(q.box)})),
        lines:f.lines.map(q=>({...q,a:xy(q.a),b:xy(q.b)})),
        profiles:f.profiles.map(q=>({...q,box:bb(q.box),a:xy(q.a),b:xy(q.b)})),
        slitBars:f.slitBars.map(q=>({...q,box:bb(q.box)})),arcs:f.arcs.map(q=>({...xy(q),r:q.r*sx}))};
    }
  };
}
const get=page=>page.evaluate(()=>window.__pfGrating.read());
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const away=page=>page.mouse.move(2,2);
async function state(page,expected=initial){
  await page.waitForFunction(expected=>{
    const f=window.__pfGrating?.read();return f?.state?.outerTime===0&&f?.state?.t===0&&Object.entries(expected).every(([k,v])=>f.state[k]===v);
  },expected,{timeout:8500});
  return (await get(page)).state;
}
async function load(page,origin){
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,model);
  const p=page.getByTestId('preset-select');await p.selectOption(preset);assert.equal(await p.inputValue(),preset);
  await state(page);await settle(page);
}
async function shot(page,name){
  const file=name+'.png',b=await page.screenshot({path:path.join(out,file)});
  report.images.push({file,bytes:b.length,sha256:d(b),source:'Actual native browser screenshot; composite with real presentation chrome'});
  return file;
}
async function menu(page,open){
  const m=page.getByTestId('tools-menu');
  if((await m.count()>0)!==open)await page.getByTestId('btn-tools-menu').click();
  await m.waitFor({state:open?'visible':'detached'});
}
async function theme(page,value){
  if(await page.locator('html').getAttribute('data-theme')===value)return;
  await menu(page,true);await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,value);await menu(page,false);
}
async function full(page,on){
  await page.getByTestId(on?'btn-fullscreen-speech':'btn-exit-fullscreen-speech').click();
  await page.getByTestId(on?'btn-exit-fullscreen-speech':'btn-fullscreen-speech').waitFor({state:'visible'});await settle(page);
}
const boxWidth=k=>k.right-k.left,boxHeight=k=>k.bottom-k.top;
const union=b=>({left:Math.min(...b.map(v=>v.left)),right:Math.max(...b.map(v=>v.right)),
  top:Math.min(...b.map(v=>v.top)),bottom:Math.max(...b.map(v=>v.bottom))});
const intersect=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
function geometry(f){
  const p=f.patterns[0],c=f.profiles.reduce((k,z)=>z.n>(k?.n??0)?z:k,null);
  const rawBars=f.slitBars.filter(b=>boxHeight(b.box)<100&&p&&b.box.top<p.box.bottom);
  const grouped=new Map();
  for(const b of rawBars){
    const key=b.box.top.toFixed(2)+'/'+b.box.bottom.toFixed(2);
    const row=grouped.get(key)??[];row.push(b.box);grouped.set(key,row);
  }
  const bars=[...grouped.values()].sort((a,b)=>b.length-a.length)[0]?.sort((a,b)=>a.left-b.left)??[];
  const rail=f.lines.find(l=>Math.abs(l.width-2)<.01&&Math.abs(l.a.y-l.b.y)<.2&&Math.abs(l.a.x-l.b.x)>60);
  const text=re=>f.labels.find(l=>re.test(l.text));
  const ticks=f.labels.filter(l=>/^-?\d+\.\d{2,4}$/.test(l.text));
  const g={pattern:p,profile:c,bars,rail,qTicks:ticks,labels:{
    aperture:text(/狭缝开口平面/),lambda:text(/波长 λ=/),chart:text(/I\/I₀ ·/),notScreen:text(/非屏上距离/),qAxis:f.labels.find(x=>x.text==='sin θ'),
    missing:text(/缺级 \|k\|/),n:text(/N = 6/),pitch:text(/d = 12\.0 μm/),
  },content:null};
  if(p&&c&&bars.length&&rail&&g.labels.lambda){
    const pBox=union([p.box,c.box,...bars,g.labels.lambda.ink,
      {left:Math.min(rail.a.x,rail.b.x),right:Math.max(rail.a.x,rail.b.x),top:rail.a.y,bottom:rail.a.y},
      ...Object.values(g.labels).filter(Boolean).map(l=>l.ink),...ticks.map(l=>l.ink)]);
    g.content={box:pBox,wFrac:boxWidth(pBox)/f.canvas.w,hFrac:boxHeight(pBox)/f.canvas.h};
  }
  const title=(f.chrome.titleInk??[]).map(k=>({left:k.x-f.canvas.x,top:k.y-f.canvas.y,right:k.x+k.w-f.canvas.x,bottom:k.y+k.h-f.canvas.y}));
  const modelLabels=Object.values(g.labels).filter(Boolean).concat(ticks);
  g.layoutDiagnostics={
    qTickYSpread:ticks.length?Math.max(...ticks.map(t=>t.anchor.y))-Math.min(...ticks.map(t=>t.anchor.y)):null,
    titleInkBoxIntersections:modelLabels.flatMap(l=>title.flatMap(k=>intersect(l.ink,k)>0?[l.text]:[])),
    inkPairs:modelLabels.flatMap((l,i)=>modelLabels.slice(i+1).filter(m=>intersect(l.ink,m.ink)>0).map(m=>[l.text,m.text])),
    typographyCss:Object.fromEntries(Object.entries(g.labels).map(([k,l])=>[k,l?.px??null]))
  };
  return g;
}
function assertNative(f,g){
  assert.equal(f.state.mode,mode);assert.ok(g.pattern&&g.profile&&g.content&&g.rail);
  assert.equal(f.patterns.length,1,'actual raster draw into product canvas');
  assert.equal(g.bars.length,7,'seven opaque bands bound six open slits');
  assert.equal(g.qTicks.length,5);
  for(const [k,l] of Object.entries(g.labels))assert.ok(l,'missing native '+k);
}
async function native(page,n){
  await away(page);await state(page);await settle(page);
  const f=await get(page),g=geometry(f),file=await shot(page,n);
  report.native.push({file,frame:f,geometry:g});assertNative(f,g);
  if(f.chrome['fullscreen-controls']){
    assert.equal(await page.getByTestId('btn-view-3d-fullscreen').count(),0);
    assert.equal(await page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').isDisabled(),true);
  }
}
async function rgba(page){
  const q=await page.getByTestId('simulation-canvas').evaluate(c=>{
    const r=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let a='';
    for(let i=0;i<r.length;i+=8192)a+=String.fromCharCode(...r.subarray(i,i+8192));
    return {w:c.width,h:c.height,base64:btoa(a)};
  });
  const bytes=Buffer.from(q.base64,'base64');assert.equal(bytes.length,q.w*q.h*4);
  return {...q,base64:undefined,bytes,sha256:d(bytes)};
}
function changed(a,b){
  assert.deepEqual([a.w,a.h],[b.w,b.h]);let n=0;
  for(let i=0;i<a.bytes.length;i+=4)if(a.bytes.readUInt32LE(i)!==b.bytes.readUInt32LE(i))n++;
  return n;
}
function guard(page,origin){
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
}
async function controls(page){
  const field=page.getByTestId('param-slider-wavelengthNm');
  const oldRange=await field.inputValue(),oldReadout=await page.getByTestId('param-value-wavelengthNm').innerText();
  assert.match(oldReadout,/\b633(?:\.0+)?\s*nm\b/,'real 633 nm scene value; range may quantize to its 5 nm step');
  assert.ok(['633','635'].includes(oldRange));await state(page);
  assert.match(await page.getByTestId('o01-status').innerText(),/多缝远场/);
  const keys=['missingOrderRatio','gratingMaxOrder','missingOrderCount','firstMissingOrder','centerIntensity'];
  report.controls.readouts={};
  for(const k of keys)report.controls.readouts[k]=await page.getByTestId('o01-'+k).innerText();
  assert.match(await page.getByTestId('o01-readouts').innerText(),/横坐标 sin θ，非屏距/);
  for(const id of ['btn-play-pause','btn-step'])assert.equal(await page.getByTestId(id).isDisabled(),true);
  assert.equal(await page.getByLabel('播放倍速',{exact:true}).isDisabled(),true);
  assert.equal(await page.getByTestId('floating-scope-dock').count(),0);
  assert.equal(await page.getByTestId('btn-expand-oscilloscope').count(),0);
  assert.equal(await page.getByTestId('btn-view-3d').count(),0);
  const f=await get(page),g=geometry(f),rail=g.rail;
  assertNative(f,g);
  const left=Math.min(rail.a.x,rail.b.x),right=Math.max(rail.a.x,rail.b.x),span=right-left;
  const px=nm=>({x:f.canvas.x+left+span*(nm-400)/300,y:f.canvas.y+rail.a.y});
  const from=px(633),dest=px(520);
  assert.ok(f.arcs.some(a=>Math.hypot(a.x+f.canvas.x-from.x,a.y+f.canvas.y-from.y)<2),'actual wavelength handle on the rail');
  assert.ok(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.dataset.testid==='simulation-canvas',from));
  const a=await rgba(page);await page.evaluate(()=>{window.__pfGrating.events.length=0;});
  await page.mouse.move(from.x,from.y);await page.mouse.down();
  try{await page.mouse.move(dest.x,dest.y,{steps:7});}finally{await page.mouse.up();}
  const after=await state(page,{...initial,wavelengthNm:520});await away(page);await settle(page);
  const b=await rgba(page),nativeChanged=changed(a,b);
  const events=await page.evaluate(()=>window.__pfGrating.events);
  report.controls.wavelength={from,dest,before:f.state,oldRange,oldReadout,after,events,nativeChanged,slider:await field.inputValue(),original:await shot(page,'studio-trusted-wavelength-520nm')};
  assert.ok(events.length>=3&&events.every(e=>e.trusted)&&events.some(e=>e.name==='pointermove'&&e.captured));
  assert.equal(await field.inputValue(),'520');
  assert.ok(Math.abs(after.firstOrderQ-.520/12)<1e-10,'actual wavelength and the displayed optical state synchronized');
  assert.ok(nativeChanged>500);
  // A real keyboard edit and real preset reselection, not a programmatic model setter.
  await field.press('ArrowRight');await state(page,{...initial,wavelengthNm:525});
  await page.getByTestId('preset-select').selectOption(preset);await state(page);await away(page);await settle(page);
  const restored=await rgba(page);report.controls.wavelength.restoredPixels=changed(a,restored);
  assert.equal(report.controls.wavelength.restoredPixels,0);
  const held=await page.evaluate(async()=>{
    const ss=[];for(let i=0;i<12;i++){await new Promise(requestAnimationFrame);const f=window.__pfGrating.read();
      ss.push([f.state.t,f.state.outerTime,f.state.wavelengthNm]);}return ss;
  });
  assert.ok(held.every(s=>s[0]===0&&s[1]===0&&s[2]===633));
  report.controls.noTime={held,playStepSpeed:'disabled',scope:'absent',webgl:'not applicable for planar plugin'};

  const detail=page.locator('[data-testid=right-control-panel] details');
  if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
  report.controls.layers=[];
  for(const label of ['装置剖面 / 开口几何（薄膜厚度夸大）','波长示意色 · 归一化干涉/衍射图样','中心截面归一化光强 I/I₀']){
    const check=page.getByLabel(label,{exact:true});assert.equal(await check.isChecked(),true);
    await away(page);await settle(page);const before=await rgba(page);
    await check.uncheck();await away(page);await settle(page);const off=await rgba(page);
    await state(page);
    await check.check();await away(page);await settle(page);const ret=await rgba(page);
    const row={label,off:changed(before,off),restore:changed(before,ret)};report.controls.layers.push(row);
    assert.ok(row.off>25);assert.equal(row.restore,0);
  }

  const view=page.locator('[data-viewport-zoom-percent]');
  await page.getByTestId('btn-reset-view').click();await away(page);await settle(page);
  const stable=await rgba(page),fit=await get(page),beforeZoom=Number(await view.getAttribute('data-viewport-zoom-percent'));
  const focus={x:fit.canvas.x+fit.canvas.w*.26,y:fit.canvas.y+fit.canvas.h*.53};
  assert.ok(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.dataset.testid==='simulation-canvas',focus));
  await page.mouse.move(focus.x,focus.y);await page.mouse.wheel(0,-120);
  await page.waitForFunction(before=>Number(document.querySelector('[data-viewport-zoom-percent]')?.getAttribute('data-viewport-zoom-percent'))!==before,beforeZoom);
  await settle(page);const zoomed=await rgba(page),afterZoom=Number(await view.getAttribute('data-viewport-zoom-percent'));
  await page.getByTestId('btn-reset-view').click();await away(page);await settle(page);
  const back=await rgba(page);
  report.controls.camera={beforeZoom,afterZoom,changed:changed(stable,zoomed),restored:changed(stable,back)};
  assert.ok(afterZoom>beforeZoom&&report.controls.camera.changed>500);
  assert.equal(report.controls.camera.restored,0);await state(page);

  const click=page.getByTestId('btn-export-studio');await click.click();
  const drawer=page.getByTestId('export-studio-drawer'),preview=page.getByTestId('svg-preview-box');
  await preview.locator('svg').waitFor({state:'visible'});
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:10000}),page.getByTestId('btn-download-svg').click()]);
  assert.equal(await file.failure(),null);
  const dst='grating-order3-worksheet-native.svg';await file.saveAs(path.join(out,dst));const raw=fs.readFileSync(path.join(out,dst));
  const svg=await page.evaluate(x=>{
    const e=new DOMParser().parseFromString(x,'image/svg+xml').documentElement;
    const attrs=(node,keys)=>Object.fromEntries(keys.map(k=>[k,node.getAttribute(k)]));
    return {type:e.localName,viewBox:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(t=>t.textContent),
      rectangles:[...e.children].filter(t=>t.localName==='rect').map(t=>attrs(t,['x','y','width','height','fill'])),
      profileBranches:[...e.querySelectorAll('polyline,path')].length};
  },raw.toString('utf8'));
  report.controls.worksheet={...svg,file:dst,sha256:d(raw),bytes:raw.length,preview:await shot(page,'studio-real-worksheet-export')};
  assert.equal(svg.type,'svg');assert.ok(svg.viewBox);assert.ok(svg.labels.includes('sin θ')&&svg.labels.some(x=>x.includes('I/I₀')));
  assert.ok(svg.labels.some(x=>x.includes('N = 6')&&x.includes('μm'))&&svg.labels.some(x=>x.includes('缺级')));
  assert.ok(svg.profileBranches>=1);
  await page.getByTestId('btn-close-export-studio').click();await drawer.waitFor({state:'detached'});
  await state(page);
}
let browser,server,p;
try{
  exactBuild();const local=await startDistServer();server=local.server;
  browser=await launchBrowser();report.browser=browser.version();
  const phase=async(name,fn)=>{
    try{await fn();report.phases[name]='CAPTURED_AND_ASSERTED';}
    catch(e){report.phases[name]='HOLD_OR_HARNESS_FAILURE';report.errors.push([name,String(e?.stack??e)]);
      if(p&&!p.isClosed())try{await shot(p,'failed-'+name);}catch{}
    }
    finally{await p?.close();p=null;}
  };
  const page=async(w,h)=>{
    p=await browser.newPage({viewport:{width:w,height:h},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
    guard(p,local.origin);await p.addInitScript(install);await load(p,local.origin);return p;
  };
  // R1 already retained the exact studio, compact chalkboard fullscreen,
  // and 4K projector originals and complete studio F. Fill only these gaps.
  await phase('compactProjectorAndReturn',async()=>{
    const tab=await page(1024,576);
    await theme(tab,'projector');await state(tab);
    await full(tab,true);await native(tab,'1024x576-projector-fullscreen-grating');
    const locked=await state(tab),held=await get(tab);
    assert.equal(held.viewport[0],1024);assert.equal(held.viewport[1],576);
    await full(tab,false);
    const restored=await state(tab);assert.deepEqual(restored,locked);
    report.controls.fullscreenReturn={unchanged:true,viewport:held.viewport};
  });
  await phase('staticStory',async()=>{
    const tab=await page(1280,720);
    await full(tab,true);await tab.getByTestId('btn-toggle-story').click();
    const hud=tab.getByTestId('story-hud');await hud.waitFor({state:'visible'});
    const beat=hud.getByRole('button',{name:/夫琅禾费光栅缺级现象.*第 3、6 级严格消光/});
    await beat.click();await state(tab);await settle(tab);
    assert.equal(await beat.getAttribute('aria-current'),'step');
    assert.match(await tab.getByTestId('story-caption').innerText(),/光栅缺级现象/);
    assert.equal(await tab.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').isDisabled(),true);
    report.controls.story={progress:await tab.getByTestId('story-progress').innerText(),caption:await tab.getByTestId('story-caption').innerText(),
      sameStaticState:await state(tab),original:await shot(tab,'1280x720-static-grating-story-beat')};
    await tab.getByTestId('btn-toggle-story').click();
    await hud.waitFor({state:'detached'});await full(tab,false);
    assert.deepEqual(await state(tab),report.controls.story.sameStaticState);
    report.controls.story.exactReturn=true;
  });
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.consoleErrors,[]);assert.deepEqual(report.external,[]);
  report.status=report.errors.length?'HOLD_ONE_OR_MORE_WITNESSES_RETAINED':'PASS_CAPTURE_AND_DIRECTED_CONTROLS_PENDING_HUMAN_VISUAL_REVIEW';
  assert.equal(report.errors.length,0,JSON.stringify(report.errors));
}catch(e){
  if(!report.errors.length){report.status='HOLD_SETUP_OR_RENDER';report.errors.push(['fatal',String(e?.stack??e)]);}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,phases:report.phases,diagnostics:report.native.map(r=>({file:r.file,
    geometry:r.geometry.content,layout:r.geometry.layoutDiagnostics})),errors:report.errors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(r=>server.close(r));}
}
