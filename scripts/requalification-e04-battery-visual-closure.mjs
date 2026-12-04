import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod',preset=process.env.PHYSFORGE_E04_PRESET??'single-rod-battery-drive';
const cases={
  "double-rod-momentum-conservation": [
    "double",
    6,
    1.5,
    1,
    [
      "杆2 v₂",
      "v₁ ="
    ]
  ],
  "double-rod-constant-force": [
    "double",
    0,
    1.5,
    1,
    [
      "杆2 v₂",
      "v₁ ="
    ]
  ],
  "single-rod-capacitor": [
    "single",
    4,
    2,
    1,
    [
      "电容 C",
      "v ="
    ]
  ],
  "single-rod-battery-drive": [
    "single",
    0,
    1.5,
    1,
    [
      "电源 E",
      "v ="
    ]
  ],
  "unequal-double-rod-momentum": [
    "double",
    4,
    1.5,
    1.2,
    [
      "杆2 v₂",
      "v₁ =",
      "不同杆长"
    ]
  ],
  "single-rod-ideal-cap-constant-force": [
    "single",
    0,
    2,
    1,
    [
      "电容 C",
      "v ="
    ]
  ]
};
assert.ok(Object.hasOwn(cases,preset),'Only the six E04 teaching presets are allowed');
const [rodMode,v0,B,railWidth,tokens]=cases[preset];
const out='artifacts/requalification-e04-visual-closure/'+preset,dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)));
assert.match(process.env.PHYSFORGE_PRODUCT_SHA??'',/^[a-f0-9]{40}$/,'Pin the exact archived production build');
assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const viewports=[[1024,576],[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const report={source,build,browser:null,scope:{model,preset,claim:'E04 canvas geometry, label-size/clip proxies, fullscreen layout and live trace only; not a full strict sign-off'},rows:[],trace:null,photos:{},visualFindings:[],errors:[],external:[]};
let browser;
try{
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(22000);
  await page.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype;
    window.__pfE04={pendingBodies:[],pendingLabels:[],frames:[],serial:0,observer:null};
    const rr=p.roundRect,ft=p.fillText;
    p.roundRect=function(x,y,w,h,...r){
      if(this.canvas?.dataset?.testid==='simulation-canvas'&&Number.isFinite(w)&&Number.isFinite(h)){
        const m=this.getTransform(),corners=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b])=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f]);
        const xs=corners.map(v=>v[0]),ys=corners.map(v=>v[1]);
        window.__pfE04.pendingBodies.push({x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)});
      }
      return rr.call(this,x,y,w,h,...r);
    };
    p.fillText=function(text,x,y,maxWidth){
      if(this.canvas?.dataset?.testid==='simulation-canvas'){
        const mtx=this.getTransform(),scale=Math.hypot(mtx.a,mtx.c),s=String(text),px=Number(/\b([\d.]+)px/.exec(this.font)?.[1]||0);
        const m=this.measureText(s),tx=mtx.a*x+mtx.c*y+mtx.e,ty=mtx.b*x+mtx.d*y+mtx.f;
        window.__pfE04.pendingLabels.push({text:s,x:tx,y:ty,font:this.font,fontPx:px*scale,textWidth:m.width*scale});
      }
      return ft.call(this,text,x,y,maxWidth);
    };
  });
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  const canvas=page.getByTestId('simulation-canvas');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const frameCount=()=>page.evaluate(()=>window.__pfE04.serial);
  const waitForFrame=async n=>page.waitForFunction(x=>window.__pfE04?.serial>x,n,{timeout:12000});
  const latestFrame=()=>page.evaluate(()=>window.__pfE04.frames.at(-1)||null);
  const theme=async target=>{
    if(await page.locator('html').getAttribute('data-theme')===target)return false;
    const menu=page.getByTestId('btn-tools-menu');
    if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target,{timeout:8000});
    if(await page.getByTestId('tools-menu').isVisible())await menu.click();
    await settle();
    return true;
  };
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const selector=page.getByTestId('preset-select');
  await selector.selectOption(preset);
  assert.equal(await selector.inputValue(),preset);
  await page.waitForFunction(({rodMode,v0,B,railWidth})=>{const c=document.querySelector('[data-testid=simulation-canvas]');const s=JSON.parse(c?.dataset.inductionRendered||'null');return s?.rodMode===rodMode&&s?.v1===v0&&s?.magneticB===B&&s?.railWidth===railWidth&&s?.t===0;},{rodMode,v0,B,railWidth},{timeout:10000});
  const initial=await read();
  assert.ok(initial&&initial.rodMode===rodMode&&initial.v1===v0&&initial.magneticB===B&&initial.railWidth===railWidth);
  assert.equal(initial.t,0);

  // Preserve readable real-browser key frames across the battery-driven rise (not just its endpoint).
  await page.setViewportSize({width:1280,height:720});
  await page.getByTestId('btn-reset-view').click();
  await settle();
  const keyFrames=[];
  const keyframePlay=page.getByTestId('btn-play-pause');
  const captureKeyframe=async(label)=>{
    await settle();
    const state=await read();
    const file='E04-keyframe-'+label+'.png';
    const bytes=await page.screenshot({path:path.join(out,file)});
    report.photos[file]=digest(bytes);
    keyFrames.push({label,physicalTimeS:state.t,state,file,sha256:digest(bytes)});
  };
  await captureKeyframe('initial');
  const pauseOnFirstReachedFrame=async(targetS)=>{
    await page.evaluate(target=>{
      const canvas=document.querySelector('[data-testid=simulation-canvas]');
      const play=document.querySelector('[data-testid=btn-play-pause]');
      const observer=new MutationObserver(()=>{
        const t=Number(JSON.parse(canvas?.dataset.inductionRendered||'null')?.t);
        if(t>=target&&play?.getAttribute('aria-label')==='暂停'){
          observer.disconnect();
          play.click();
        }
      });
      observer.observe(canvas,{attributes:true,attributeFilter:['data-induction-rendered']});
      window.__pfE04TargetPause=observer;
    },targetS);
    await keyframePlay.click();
    await page.waitForFunction(t=>{
      const canvas=document.querySelector('[data-testid=simulation-canvas]');
      const play=document.querySelector('[data-testid=btn-play-pause]');
      return play?.getAttribute('aria-label')==='运行'&&Number(JSON.parse(canvas?.dataset.inductionRendered||'null')?.t)>=t;
    },targetS,{timeout:35000});
    await page.evaluate(()=>{window.__pfE04TargetPause?.disconnect();delete window.__pfE04TargetPause;});
    const state=await read();
    assert.ok(state.t>=targetS&&state.rodMode==='single','key frame must be an actual rendered single-rod battery state');
    await captureKeyframe('near-'+targetS+'s');
  };
  await pauseOnFirstReachedFrame(0.5);
  await pauseOnFirstReachedFrame(4);
  await pauseOnFirstReachedFrame(16);
  assert.equal(keyFrames.length,4);
  assert.equal(keyFrames[0].physicalTimeS,0);
  assert.ok(keyFrames[1].physicalTimeS>=0.5&&keyFrames[1].physicalTimeS<0.6);
  assert.ok(keyFrames[2].physicalTimeS>=4&&keyFrames[2].physicalTimeS<4.1);
  assert.ok(keyFrames[3].physicalTimeS>=16);
  report.keyframes={timeConstantS:4,frames:keyFrames,source:'live browser, actual rendered state, paused at each captured physical time'};

  // Reset the simulation after the stepped visual captures, so the following
  // independent continuous trace begins from the true initial state.
  await page.getByTestId('btn-reset').click();
  await page.waitForFunction(({rodMode,v0,B,railWidth})=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.t===0&&s.rodMode===rodMode&&s.v1===v0&&s.magneticB===B&&s.railWidth===railWidth;
  },{rodMode,v0,B,railWidth},{timeout:10000});
  await settle();
  const controlBaseline=await read();

  // Verify all four actual E04 render layers at the single-rod battery-drive initial state.
  const detail=page.locator('[data-testid="right-control-panel"] details');
  assert.equal(await detail.count(),1,'single-rod battery-drive layer disclosure');
  if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
  assert.equal(await detail.evaluate(el=>el.open),true);
  const layerNames=['金属导轨与匀强磁场','导体棒与电路元件','感应电流方向箭头','安培力与外力矢量'];
  report.layerInteractions=[];
  const saveCanvasPixels=(key)=>page.evaluate(key=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]');
    const ctx=canvas?.getContext('2d');
    if(!canvas||!ctx)throw Error('E04 canvas 2D pixels are unavailable');
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    const rect=canvas.getBoundingClientRect(),scaleX=canvas.width/rect.width,scaleY=canvas.height/rect.height;
    const panel=document.querySelector('[data-testid=right-control-panel]')?.getBoundingClientRect();
    const dock=document.querySelector('[data-testid=floating-scope-dock]')?.getBoundingClientRect();
    const visibleRightPx=panel&&panel.left<rect.right?Math.max(0,Math.min(canvas.width,Math.floor((panel.left-rect.left)*scaleX))):canvas.width;
    const visibleBottomPx=dock&&dock.top<rect.bottom?Math.max(0,Math.min(canvas.height,Math.floor((dock.top-rect.top)*scaleY))):canvas.height;
    const refs=window.__pfE04.layerPixelRefs??(window.__pfE04.layerPixelRefs={});
    refs[key]={width:canvas.width,height:canvas.height,data:new Uint8ClampedArray(image.data),visibleRightPx,visibleBottomPx};
    return {width:canvas.width,height:canvas.height,visibleSafeRect:{leftPx:0,topPx:0,rightPx:visibleRightPx,bottomPx:visibleBottomPx},canvasCssRect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},inspectorRect:panel?{left:panel.left,top:panel.top,right:panel.right,bottom:panel.bottom}:null,scopeDockRect:dock?{left:dock.left,top:dock.top,right:dock.right,bottom:dock.bottom}:null};
  },key);
  const compareCanvasPixels=(key)=>page.evaluate(key=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]');
    const ctx=canvas?.getContext('2d'),ref=window.__pfE04.layerPixelRefs?.[key];
    if(!canvas||!ctx||!ref)throw Error('E04 canvas pixel reference missing: '+key);
    if(canvas.width!==ref.width||canvas.height!==ref.height)throw Error('E04 canvas pixel geometry changed');
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let total=0,visible=0,outside=0;
    const bounds={all:{left:canvas.width,top:canvas.height,right:-1,bottom:-1},visible:{left:canvas.width,top:canvas.height,right:-1,bottom:-1},outside:{left:canvas.width,top:canvas.height,right:-1,bottom:-1}};
    const include=(b,x,y)=>{b.left=Math.min(b.left,x);b.top=Math.min(b.top,y);b.right=Math.max(b.right,x);b.bottom=Math.max(b.bottom,y);};
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const i=(y*canvas.width+x)*4;
      if(data[i]===ref.data[i]&&data[i+1]===ref.data[i+1]&&data[i+2]===ref.data[i+2]&&data[i+3]===ref.data[i+3])continue;
      total++;include(bounds.all,x,y);
      if(x<ref.visibleRightPx&&y<ref.visibleBottomPx){visible++;include(bounds.visible,x,y);}
      else{outside++;include(bounds.outside,x,y);}
    }
    const norm=b=>b.right<0?null:{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.right-b.left+1,height:b.bottom-b.top+1};
    return {totalChangedPixels:total,visibleUnobscuredChangedPixels:visible,outsideUnobscuredRectChangedPixels:outside,bounds:{all:norm(bounds.all),visibleUnobscured:norm(bounds.visible),outsideUnobscuredRect:norm(bounds.outside)},visibleUnobscuredRect:{leftPx:0,topPx:0,rightPx:ref.visibleRightPx,bottomPx:ref.visibleBottomPx},canvas:{width:canvas.width,height:canvas.height}};
  },key);
  for(const [index,label] of layerNames.entries()){
    const input=page.getByLabel(label,{exact:true});
    assert.equal(await input.count(),1,'exact E04 layer control: '+label);
    assert.equal(await input.isChecked(),true,'layer initially visible: '+label);
    const viewBefore=await canvas.getAttribute('data-induction-view');
    assert.ok(viewBefore,'baseline E04 camera state is required');
    const beforeCanvasFile='E04-layer-'+index+'-visible-canvas-1280x720.png';
    const beforeCanvasPng=await canvas.screenshot({path:path.join(out,beforeCanvasFile)});
    const beforeHash=digest(beforeCanvasPng);
    const beforePixels=await saveCanvasPixels('visible-'+index);
    const visibleFile='E04-layer-'+index+'-visible-1280x720.png';
    report.photos[beforeCanvasFile]=beforeHash;
    report.photos[visibleFile]=digest(await page.screenshot({path:path.join(out,visibleFile)}));
    await input.uncheck();
    await settle();
    assert.equal(await input.isChecked(),false);
    const hiddenState=await read();
    assert.deepEqual(hiddenState,controlBaseline,'layer visibility cannot change physical state');
    const viewHidden=await canvas.getAttribute('data-induction-view');
    assert.equal(viewHidden,viewBefore,'layer hide cannot change the camera');
    const hiddenCanvasFile='E04-layer-'+index+'-off-canvas-1280x720.png';
    const hiddenCanvasPng=await canvas.screenshot({path:path.join(out,hiddenCanvasFile)});
    const hiddenHash=digest(hiddenCanvasPng);
    report.photos[hiddenCanvasFile]=hiddenHash;
    const hideDiff=await compareCanvasPixels('visible-'+index);
    assert.ok(hideDiff.visibleUnobscuredChangedPixels>0,'hiding layer changes actual unobscured canvas pixels: '+label);
    const hiddenPixels=await saveCanvasPixels('hidden-'+index);
    const hiddenFile='E04-layer-'+index+'-off-1280x720.png';
    report.photos[hiddenFile]=digest(await page.screenshot({path:path.join(out,hiddenFile)}));
    await input.check();
    await settle();
    assert.equal(await input.isChecked(),true);
    const restoredState=await read();
    assert.deepEqual(restoredState,controlBaseline,'restoring layer cannot change physical state');
    const viewRestored=await canvas.getAttribute('data-induction-view');
    assert.equal(viewRestored,viewBefore,'layer restore cannot change the camera');
    const restoredCanvasFile='E04-layer-'+index+'-restored-canvas-1280x720.png';
    const restoredCanvasPng=await canvas.screenshot({path:path.join(out,restoredCanvasFile)});
    const restoredHash=digest(restoredCanvasPng);
    report.photos[restoredCanvasFile]=restoredHash;
    const restoreDiff=await compareCanvasPixels('visible-'+index);
    const restoreVsHiddenDiff=await compareCanvasPixels('hidden-'+index);
    // PNG file-byte identity is not a rendered-image equality oracle. Compare the decoded RGBA surface itself.
    assert.equal(restoreDiff.totalChangedPixels,0,'restoring layer exactly restores every decoded canvas pixel: '+label+' '+JSON.stringify(restoreDiff));
    assert.ok(restoreVsHiddenDiff.visibleUnobscuredChangedPixels>0,'restoring layer makes visible scene pixels reappear: '+label);
    const restoredFile='E04-layer-'+index+'-restored-1280x720.png';
    report.photos[restoredFile]=digest(await page.screenshot({path:path.join(out,restoredFile)}));
    report.layerInteractions.push({label,initiallyVisible:true,hidden:false,physicalStateUnchanged:true,cameraView:{visible:viewBefore,hidden:viewHidden,restored:viewRestored,restoredExact:true},canvasSha256:{visible:beforeHash,hidden:hiddenHash,restored:restoredHash},visibleCanvasRegion:{...beforePixels,hideDiff,restoreDiff,restoreVsHiddenDiff,restorePixelsExactly:true},canvasScreenshots:{visible:beforeCanvasFile,hidden:hiddenCanvasFile,restored:restoredCanvasFile},pageScreenshots:{visible:visibleFile,hidden:hiddenFile,restored:restoredFile}});
  }
  if(await detail.evaluate(el=>el.open))await detail.locator('summary').click();

  // Wheel zoom and mouse pan must affect only the camera; reset returns the
  // single-rod scene to its original view without touching simulated physics.
  const zoomBadge=page.getByTestId('viewport-zoom-badge');
  const baselineZoom=(await zoomBadge.textContent()||'').trim();
  assert.equal(baselineZoom,'100%');
  const baselineView=await canvas.getAttribute('data-induction-view');
  assert.ok(baselineView,'camera state is exposed for exact view restoration');
  const canvasBox=await canvas.boundingBox();
  assert.ok(canvasBox&&canvasBox.width>300&&canvasBox.height>200);
  const anchor={x:canvasBox.x+canvasBox.width*0.67,y:canvasBox.y+canvasBox.height*0.72};
  await page.mouse.move(anchor.x,anchor.y);
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(()=>Number.parseFloat(document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent||'0')>100,undefined,{timeout:8000});
  await settle();
  const zoomView=await canvas.getAttribute('data-induction-view');
  const zoomState=await read();
  assert.notEqual(zoomView,baselineView,'wheel zoom changes camera state');
  assert.deepEqual(zoomState,controlBaseline,'wheel zoom cannot change physics');
  const zoomShot='E04-wheel-zoom-1280x720.png';
  report.photos[zoomShot]=digest(await page.screenshot({path:path.join(out,zoomShot)}));
  await page.getByTestId('btn-reset-view').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent?.trim()==='100%',undefined,{timeout:8000});
  await settle();
  assert.equal(await canvas.getAttribute('data-induction-view'),baselineView,'view reset restores exact pre-zoom camera');
  const afterZoomReset=await read();
  assert.deepEqual(afterZoomReset,controlBaseline);

  const panBox=await canvas.boundingBox();
  assert.ok(panBox);
  const start={x:panBox.x+panBox.width*0.24,y:panBox.y+panBox.height*0.72};
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  await page.mouse.move(start.x+36,start.y+22,{steps:6});
  await page.mouse.up();
  await settle();
  const panView=await canvas.getAttribute('data-induction-view');
  const panState=await read();
  assert.notEqual(panView,baselineView,'drag changes camera state');
  assert.deepEqual(panState,controlBaseline,'drag-pan cannot change physics');
  const panShot='E04-mouse-pan-1280x720.png';
  report.photos[panShot]=digest(await page.screenshot({path:path.join(out,panShot)}));
  await page.getByTestId('btn-reset-view').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent?.trim()==='100%',undefined,{timeout:8000});
  await settle();
  assert.equal(await canvas.getAttribute('data-induction-view'),baselineView,'view reset restores exact pre-pan camera');
  assert.deepEqual(await read(),controlBaseline);
  report.viewportInteractions={viewport:[1280,720],zoom:{baselineZoom,changedView:zoomView!==baselineView,resetExact:true},pan:{changedView:panView!==baselineView,resetExact:true},physicsUnchanged:true};

  // A readable contact sheet complements, but never replaces, the original PNGs.
  const sheet=await browser.newPage({viewport:{width:1280,height:820},locale:'zh-CN'});
  const tiles=keyFrames.map(frame=>{
    const data=fs.readFileSync(path.join(out,frame.file)).toString('base64');
    return '<figure><figcaption>'+frame.label+' · t='+frame.physicalTimeS.toFixed(3)+' s</figcaption><img alt="'+frame.label+'" src="data:image/png;base64,'+data+'"></figure>';
  }).join('');
  await sheet.setContent('<html><head><style>html,body{margin:0;background:#111827;color:#e5e7eb;font:16px system-ui}main{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px}figure{margin:0;background:#0b1220;border:1px solid #334155;padding:6px}figcaption{height:24px;font-weight:600}img{display:block;width:100%;height:auto}</style></head><body><main>'+tiles+'</main></body></html>');
  await sheet.waitForFunction(()=>[...document.images].every(img=>img.complete&&img.naturalWidth>0),undefined,{timeout:10000});
  const sheetFile='E04-keyframe-contact-sheet.png';
  const sheetBytes=await sheet.screenshot({path:path.join(out,sheetFile),fullPage:true});
  report.photos[sheetFile]=digest(sheetBytes);
  await sheet.close();

  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),a=window.__pfE04;
    a.pendingBodies=[];a.pendingLabels=[];a.frames=[];
    a.observer=new MutationObserver(()=>{
      const state=JSON.parse(c.dataset.inductionRendered||'null');
      a.frames.push({t:state?.t,state,bodies:a.pendingBodies.splice(0),labels:a.pendingLabels.splice(0)});a.serial++;
      if(a.frames.length>240)a.frames.shift();
    });
    a.observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered','data-induction-view']});
  });

  // Re-check live render/pause continuity; the companion analytic run uses an independent battery-drive oracle.
  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r={frames:[],observer:null,error:null};
    const save=()=>{try{const s=JSON.parse(c.dataset.inductionRendered);const p=r.frames.at(-1);if(!p||s.t!==p.t)r.frames.push(s);}catch(e){r.error=String(e);}};
    save();r.observer=new MutationObserver(save);r.observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});window.__pfE04Trace=r;
  });
  const play=page.getByTestId('btn-play-pause');
  await play.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=16,undefined,{timeout:35000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await settle();
  const trace=await page.evaluate(()=>{const r=window.__pfE04Trace;r.observer.disconnect();delete window.__pfE04Trace;return r;});
  assert.equal(trace.error,null);assert.ok(trace.frames.length>=300&&trace.frames[0].t===0&&trace.frames.at(-1).t>=16);
  for(let i=1;i<trace.frames.length;i++)assert.ok(trace.frames[i].t>trace.frames[i-1].t);
  const paused=await read();await page.waitForTimeout(180);assert.deepEqual(await read(),paused,'paused render state advances');
  assert.equal(paused.rodMode,rodMode);assert.equal(await selector.inputValue(),preset);
  report.trace={frames:trace.frames,paused,physicsOracle:'separate exact-build battery-drive analytic companion report; this visual trace alone is not the oracle'};

  const metrics=async(mode,frame)=>page.evaluate(({mode,frame})=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),rect=c.getBoundingClientRect();
    const scaleX=rect.width/c.width,scaleY=rect.height/c.height,state=JSON.parse(c.dataset.inductionRendered||'null');
    const shapes=frame.bodies.filter(v=>v.h>v.w*3&&v.w>0&&v.h>0);
    const body=shapes.map(v=>({x:v.x*scaleX,y:v.y*scaleY,w:v.w*scaleX,h:v.h*scaleY})).sort((a,b)=>b.h-a.h)[0]||null;
    const labels=frame.labels.map(v=>({...v,fontPxCss:v.fontPx*scaleX,textWidthCss:v.textWidth*scaleX,xCss:v.x*scaleX,yCss:v.y*scaleY}));
    const title=document.querySelector('[data-testid=fullscreen-title]'),formula=document.querySelector('[data-testid=fullscreen-formula]');
    const tb=title?.firstElementChild?.getBoundingClientRect(),fb=formula?.getBoundingClientRect();
    const clear=!tb||!fb||tb.bottom<=fb.top+1||fb.bottom<=tb.top+1||tb.right<=fb.left||fb.right<=tb.left;
    return {mode,viewport:[innerWidth,innerHeight],canvas:{x:rect.x,y:rect.y,w:rect.width,h:rect.height,pixelWidth:c.width,pixelHeight:c.height},state,body,labels,
      hasFormula:!!formula?.querySelector('.katex-html'),titleFits:!title?.firstElementChild||title.firstElementChild.scrollWidth<=title.firstElementChild.clientWidth+2,
      titleFormulaClear:clear,fullscreenOverflow:document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1};
  },{mode,frame});
  const shot=async name=>{const b=await page.screenshot({path:path.join(out,name)});report.photos[name]=digest(b);};
  for(const [width,height] of viewports){
    let n=await frameCount();await page.setViewportSize({width,height});await page.getByTestId('btn-reset-view').click();await waitForFrame(n);await settle();
    for(const themeName of ['chalkboard','projector']){
      n=await frameCount();if(await theme(themeName))await waitForFrame(n);
      for(const mode of ['studio','fullscreen']){
        if(mode==='fullscreen'){
          n=await frameCount();await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});await waitForFrame(n);await settle();
        }
        const frame=await latestFrame();assert.ok(frame&&frame.bodies.length>0&&frame.labels.length>0,JSON.stringify({themeName,mode,n}));
        const m=await metrics(mode,frame);
        const file='E04-'+width+'x'+height+'-'+mode+'-'+themeName+'.png';await shot(file);report.rows.push({width,height,mode,theme:themeName,metrics:m});
        assert.ok(m.state&&m.state.rodMode===rodMode);if(mode==='studio')assert.equal(await selector.inputValue(),preset);assert.deepEqual(m.state,paused,'viewport/theme/fullscreen must not alter E04 physics');
        try {
        assert.ok(m.canvas.w>=260&&m.canvas.h>=190,JSON.stringify(m.canvas));
        assert.ok(m.body&&m.body.h>=Math.max(36,m.canvas.h*.08)&&m.body.h<=m.canvas.h*.72,JSON.stringify({canvas:m.canvas,body:m.body}));
        assert.ok(m.body.x>=-3&&m.body.y>=-3&&m.body.x+m.body.w<=m.canvas.w+3&&m.body.y+m.body.h<=m.canvas.h+3,JSON.stringify(m.body));
        const extra=rodMode==='double'?['F安₂']:[];
        if(preset.includes('constant-force'))extra.push('F外');
        for(const token of ['B =',...tokens,...extra]){
          const l=m.labels.find(x=>token==='F外'?x.text===token:x.text.includes(token));
          assert.ok(l,'missing canvas label '+token+' at '+width+'x'+height+' '+mode+'/'+themeName);
          const min=width===3840&&mode==='fullscreen'?(/B =|杆2 v₂|F安₂|F外|不同杆长/.test(token)?20:/电容 C|电源 E/.test(token)?19:10):10;
          assert.ok(l.fontPxCss>=min,'small label '+token+': '+l.fontPxCss+'px (expected '+min+')');
          assert.ok(l.xCss>=0&&l.xCss<=m.canvas.w&&l.yCss>=0&&l.yCss<=m.canvas.h,'clipped label '+token+': '+JSON.stringify(l));
        }
        if(mode==='fullscreen')assert.ok(m.titleFits&&m.hasFormula&&m.titleFormulaClear&&m.fullscreenOverflow,JSON.stringify(m));
        } catch(error) {report.visualFindings.push({file,issue:String(error.message)});}
        if(mode==='fullscreen')await page.getByTestId('btn-exit-fullscreen-speech').click();
      }
    }
  }
  assert.equal(report.rows.length,20);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  assert.deepEqual(report.visualFindings,[],'E04 directed visual sample has non-passing quality gates');
  report.status='PASS_DIRECTED_E04_VISUAL_SAMPLE_NOT_STRICT_SIGNOFF';
}catch(e){report.status='FAIL';report.errors.push(String(e?.stack??e));throw e;}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}
}
