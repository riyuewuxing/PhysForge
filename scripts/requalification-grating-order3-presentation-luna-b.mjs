import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='optics-wave-interference',preset='grating-missing-order-3',mode='single-slit-grating';
const base='71937f2a0b23b448e9d5a8d7a641b989628472db';
const initial={mode,wavelengthNm:633,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:6};
const p=process.argv[2];assert.ok(['before','after'].includes(p));
const out='artifacts/grating-order3-presentation';fs.mkdirSync(out,{recursive:true});
const report={model,preset,phase:p,status:'NOT_RUN',images:[],native:[],negative:[],errors:[],pageErrors:[],consoleErrors:[],external:[]};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
function exactBuild(){
  const root='apps/web/dist',f='t02-build-provenance.json',build=JSON.parse(fs.readFileSync(root+'/'+f));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const n=dir+'/'+e.name;return e.isDirectory()?walk(n):e.name===f?[]:[[n.slice(root.length+1),d(fs.readFileSync(n))]];
  });
  const source=git('rev-parse','HEAD');assert.equal(source,process.env.GITHUB_SHA);
  assert.equal(build.source,p==='before'?base:source);
  if(p==='before'){
    assert.equal(String(build.run),'47406679562');
    assert.equal(build.distSha256,'795c8c93ce44d01e6ce9cee09b05d66698e78ac49b110f9101716676e49c3aa4');
    assert.equal(build.indexSha256,'13b19de59cf164a6a13c84ba85d702b09b92484a425f9be83fa4dde0fac38dfe');
  }
  assert.equal(build.distSha256,d(JSON.stringify(walk(root))));
  assert.equal(build.indexSha256,d(fs.readFileSync(root+'/index.html')));
  const allowed=[
    '.github/workflows/v4-dot-grating-order3-presentation-luna-b.yml',
    'docs/v4-luna-b-grating-order3-presentation-receipt.md',
    'scripts/requalification-grating-order3-presentation-luna-b.mjs',
    'simulations/optics-wave-interference/gratingClassroomLayout.test.ts',
    'simulations/optics-wave-interference/gratingClassroomLayout.ts',
    'simulations/optics-wave-interference/plugin.ts'
  ];
  assert.deepEqual(git('diff','--name-only',base,source).split('\n').sort(),allowed);
  report.build=build;report.source=source;
  report.blobs=Object.fromEntries([...['engine.ts','sceneGeometry.ts','presets.ts','flatContactCaptions.ts','plugin.ts'].map(x=>'simulations/optics-wave-interference/'+x),
    'apps/web/src/components/SimulationStage.tsx'].map(f=>[f,[git('rev-parse',base+':'+f),git('rev-parse',source+':'+f)]]));
  for(const [f,[a,b]] of Object.entries(report.blobs))assert.equal(a===b,!f.endsWith('/plugin.ts'),f);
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
      f.patterns.push({source:[img.width,img.height],src:img,box:box(this.getTransform(),...a)});
    return drawImage.call(this,img,...a);
  };
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel'])
    document.addEventListener(name,e=>{
      if(e.target?.dataset?.testid!==key||(name==='pointermove'&&!(e.buttons&1)))return;
      events.push({name,x:e.clientX,y:e.clientY,buttons:e.buttons,kind:e.pointerType,trusted:e.isTrusted,captured:e.target.hasPointerCapture(e.pointerId)});
    },true);
  window.__pfGrating={
    events,
    async rasterSha(){
      const c=document.querySelector(select),p=c&&roots.get(c)?.patterns[0];
      if(!p)return null;
      const bytes=p.src.getContext('2d').getImageData(0,0,p.src.width,p.src.height).data;
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    },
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
        patterns:f.patterns.map(({src,...q})=>({...q,box:bb(q.box)})),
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


function guard(page,origin){
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
}
async function negativeHold(tab,origin,which){
  await tab.goto(origin+'/PhysForge/?model='+model);
  const p=tab.getByTestId('preset-select');await p.selectOption(which.id);
  const f=await state(tab,which.input);await full(tab,true);await settle(tab);await away(tab);
  const q=await get(tab);assert.deepEqual(q.state,f);
  const img=await tab.getByTestId('simulation-canvas').evaluate(async c=>{
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const bytes=await crypto.subtle.digest('SHA-256',data);
    return {w:c.width,h:c.height,rgbaSha:Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')};
  });
  const s={id:which.id,state:q.state,labels:q.labels,raw:img,original:await shot(tab,prefix()+which.id+'-unchanged-negative')};
  report.negative.push(s);
  return s;
}
const prefix=()=>p+'-';
const cases=[
  {key:'1024x576-chalkboard-studio',w:1024,h:576,theme:'chalkboard',full:false},
  {key:'1024x576-chalkboard-fullscreen',w:1024,h:576,theme:'chalkboard',full:true},
  {key:'1024x576-projector-fullscreen',w:1024,h:576,theme:'projector',full:true},
  {key:'3840x2160-projector-fullscreen',w:3840,h:2160,theme:'projector',full:true},
  {key:'1280x720-chalkboard-static-story',w:1280,h:720,theme:'chalkboard',full:true,story:true}
];
const negatives=[
  {id:'wedge-zero-angle',input:{mode:'thin-film-wedge',wedgeAngleDeg:0},w:1024,h:576},
  {id:'newton-dense-outer-rings',input:{mode:'newtons-rings',wavelengthNm:400},w:1280,h:720}
];
function checkAfter(item,old){
  const c=item.geometry,b=old.geometry;
  for(const k of ['state','canvas','theme','patterns','arcs','slitBars','profiles','lines'])
    assert.deepEqual(item.frame[k],old.frame[k],k+' is not annotation placement');
  assert.equal(item.rasterSha,old.rasterSha,'source Raster SHA identical');
  assert.deepEqual(c.qTicks.map(l=>[l.text,l.anchor.x]),b.qTicks.map(l=>[l.text,l.anchor.x]),'all five physical anchors/values remain');
  assert.ok(c.layoutDiagnostics.qTickYSpread<=.7,'the tick row is still detached: '+c.layoutDiagnostics.qTickYSpread);
  assert.ok(c.pattern.box.top-c.labels.notScreen.ink.bottom>=2.5,'the disclaimer is still inside the lit raster');
  assert.ok(c.rail.a.y-c.labels.qAxis.ink.bottom>=4,'axis title still touches amber rail');
  assert.deepEqual(c.layoutDiagnostics.titleInkBoxIntersections,[],'actual shell title text intersects native model captions');
  assert.deepEqual(c.layoutDiagnostics.inkPairs,[],'readout/annotation text boxes intersect');
  assert.ok(Object.values(c.layoutDiagnostics.typographyCss).every(x=>x>=(item.key.startsWith('3840')?19.8:11.8)));
  if(item.key.startsWith('1024')&&item.key.endsWith('fullscreen')){
    assert.ok(b.layoutDiagnostics.titleInkBoxIntersections.includes('狭缝开口平面 · 比例示意'));
    assert.ok(b.layoutDiagnostics.qTickYSpread>=26.9);
    assert.ok(item.gaps.titleToApertureY>=6,'not enough compact title-to-aperture gutter');
  }
}
let browser,server;
try{
  exactBuild();
  const before=p==='after'?JSON.parse(fs.readFileSync(path.join(out,'before-report.json'),'utf8')):null;
  if(before)assert.equal(before.status,'BASELINE_COMPLETE');
  const loc=await startDistServer();server=loc.server;browser=await launchBrowser();report.browser=browser.version();
  for(const c of cases){
    const tab=await browser.newPage({viewport:{width:c.w,height:c.h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    guard(tab,loc.origin);await tab.addInitScript(install);
    try{
      await load(tab,loc.origin);await theme(tab,c.theme);
      if(c.full)await full(tab,true);
      if(c.story){
        await tab.getByTestId('btn-toggle-story').click();
        const hud=tab.getByTestId('story-hud');await hud.waitFor({state:'visible'});
        await hud.getByRole('button',{name:/夫琅禾费光栅缺级现象.*第 3、6 级严格消光/}).click();
      }
      await state(tab);await away(tab);await settle(tab);
      const f=await get(tab),g=geometry(f);
      const titleBottom=Math.max(0,...(f.chrome.titleInk??[]).map(t=>t.y+t.h-f.canvas.y));
      const item={key:c.key,frame:f,geometry:g,rasterSha:await tab.evaluate(()=>window.__pfGrating.rasterSha()),gaps:{
        titleToApertureY:(g.labels.aperture?.ink.top??0)-titleBottom,
        rasterTopToNote:g.pattern.box.top-(g.labels.notScreen?.ink.bottom??Infinity),
        railToAxis:g.rail.a.y-(g.labels.qAxis?.ink.bottom??Infinity)
      }};
      if(p==='after')item.original=await shot(tab,'after-'+c.key+'-grating');
      report.native.push(item);assertNative(f,g);assert.match(item.rasterSha,/^[a-f0-9]{64}$/);
      if(before)checkAfter(item,before.native.find(x=>x.key===c.key));
    }catch(e){report.errors.push([c.key,String(e?.stack??e)]);await shot(tab,prefix()+'failed-'+c.key);}
    finally{await tab.close();}
  }
  for(const n of negatives){
    const tab=await browser.newPage({viewport:{width:n.w,height:n.h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    guard(tab,loc.origin);await tab.addInitScript(install);
    try{
      const f=await negativeHold(tab,loc.origin,n);
      if(before){const b=before.negative.find(v=>v.id===n.id);
        assert.deepEqual(f.state,b.state,'negative physics state');assert.deepEqual(f.labels,b.labels,'negative label layout');assert.deepEqual(f.raw,b.raw,'negative whole native RGBA SHA');}
    }catch(e){report.errors.push([n.id,String(e?.stack??e)]);await shot(tab,prefix()+'failed-negative-'+n.id);}
    finally{await tab.close();}
  }
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.consoleErrors,[]);assert.deepEqual(report.external,[]);
  report.status=report.errors.length?'HOLD_RETAINED':p==='before'?'BASELINE_COMPLETE':'PASS_MODEL_LOCAL_GRATING_LAYOUT_PENDING_DIRECT_REVIEW';
  assert.equal(report.errors.length,0,JSON.stringify(report.errors));
}catch(e){
  if(!report.errors.length){report.status='HOLD_RETAINED';report.errors.push(['fatal',String(e?.stack??e)]);}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,prefix()+'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,case:report.native.map(n=>({key:n.key,gaps:n.gaps,layout:n.geometry.layoutDiagnostics})),
    negatives:report.negative.map(n=>[n.id,n.raw]),errors:report.errors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(r=>server.close(r));}
}
