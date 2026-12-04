import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
import {exactBuild,preset,near,modelUrl,instrument,noErrors,selectPreset,shot as addShot,settle,changeTheme,readState,law} from './requalification-e04-ideal-cap-common.mjs';

const out='artifacts/e04-ideal-cap-native-glyph';
fs.mkdirSync(out,{recursive:true});
const report={preset,status:'NOT_RUN',scope:'Actual compact presentation observations and one focused 4K numeric glyph readback in both themes (idle and hover), plus one integrated drag on this exact product. No other presets or old broad matrix re-run.',
 historical:{redRun:47191515390,redArchive:15767333429,baselineRun:47194501437,baselineArchive:15770165718,oldMin4kCrossGapCss:3.300000011920929},
 compact:[],native4k:[],drag:null,images:[],pageErrors:[],consoleErrors:[],external:[]};
const forceText=n=>'F外='+n.toFixed(1)+'N';
// Adapted from the retained, genuine E04 numeric/field Browser instrumentation.
// The wrappers only observe Canvas paths/metrics. Every actual draw still calls the native method.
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
        frames.set(this.canvas,{serial:++serial,numeric:[],arrows:[],sceneLabels:[],marker:null,rounded:null,field:[],fieldPath:null});
    }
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
    if(f&&(/^(?:F外|F安 =|v =|I =|B =|电容 C|移动示意窗|地面系沿轨)/.test(text))){
      const m=this.getTransform(),metrics=this.measureText(text);
      const fontPx=Number(/\b([\d.]+)px/.exec(this.font)?.[1]??0);
      const ink=toBox(m,x-metrics.actualBoundingBoxLeft,y-metrics.actualBoundingBoxAscent,
        metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
        metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent);
      const label={text,font:this.font,fontPx,fontPxBacking:fontPx*Math.hypot(m.a,m.b),
        anchor:toPoint(m,x,y),ink,baseline:this.textBaseline,align:this.textAlign,color:this.fillStyle};
      if(text==='F外')f.arrows.push(label);
      else if(/^F外=\d{1,2}\.\dN$/.test(text))f.numeric.push({...label,marker:f.marker,card:this.textBaseline==='middle'?f.rounded:null});
      else f.sceneLabels.push(label);
    }
    return fillText.apply(this,arguments);
  };
  const events=[];
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
    document.addEventListener(type,e=>{
      if(e.target?.dataset?.testid!=='simulation-canvas'||(type==='pointermove'&&!(e.buttons&1)))return;
      events.push({type,x:e.clientX,y:e.clientY,buttons:e.buttons,button:e.button,kind:e.pointerType,
        trusted:e.isTrusted,pointerId:e.pointerId,captured:e.target.hasPointerCapture(e.pointerId)});
    },true);
  }
  window.__pfE04NumericForce={
    events,
    read(){
      const c=document.querySelector(canvasSelector),f=c&&frames.get(c);
      if(!f||!c.width||!c.height)return null;
      const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
      const box=b=>b?{left:b.left*sx,right:b.right*sx,top:b.top*sy,bottom:b.bottom*sy}:null;
      const point=m=>m?{...m,x:m.x*sx,y:m.y*sy}:null;
      const label=m=>({...m,fontPxCss:m.fontPxBacking*sx,anchor:point(m.anchor),ink:box(m.ink),
        marker:point(m.marker),card:box(m.card)});
      return {serial:f.serial,state:JSON.parse(c.dataset.inductionRendered||'null'),view:JSON.parse(c.dataset.inductionView||'null'),
        autoFit:c.dataset.inductionAutoFit==='true',numeric:f.numeric.map(label),arrows:f.arrows.map(label),sceneLabels:f.sceneLabels.map(label),
        field:f.field.map(q=>({...q,center:point(q.center),bounds:box(q.bounds),
          segments:q.segments.map(point),lineWidthCss:q.lineWidthBacking*sx})),
        canvas:{x:rect.left,y:rect.top,width:rect.width,height:rect.height,dpr:devicePixelRatio},
        viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,cursor:c.style.cursor};
    }
  };
}

const read=page=>page.evaluate(()=>window.__pfE04NumericForce.read());
async function readLabel(page,newtons,hover,after=-1) {
  await page.waitForFunction(({text,hover,after})=>{
    const f=window.__pfE04NumericForce?.read();
    return f?.state&&f.view&&f.serial>after&&f.numeric.some(n=>n.text===text&&
      n.baseline===(hover?'middle':'alphabetic')&&n.marker?.radius===(hover?9:7));
  },{text:forceText(newtons),hover,after},{timeout:9000});
  return read(page);
}
const neutral=page=>page.mouse.move(2,2);
const center=f=>({x:f.canvas.x+f.numeric[0].marker.x,y:f.canvas.y+f.numeric[0].marker.y});
async function hoverControl(page,idle,n) {
  assert.ok(idle.numeric.length===1&&idle.numeric[0].marker,'Exactly one painted control marker');
  const point=center(idle);
  assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset?.testid==='simulation-canvas',point),
    'Control point is covered or outside the real canvas');
  await page.mouse.move(point.x,point.y);
  return readLabel(page,n,true,idle.serial);
}

function contains(outer,inner,tolerance=.8) {
  return outer&&inner&&[inner.left,inner.top,inner.right,inner.bottom].every(Number.isFinite)&&
    inner.left>=outer.left-tolerance&&inner.right<=outer.right+tolerance&&
    inner.top>=outer.top-tolerance&&inner.bottom<=outer.bottom+tolerance;
}
function checkFieldClearance(f,annotation,where) {
  assert.ok(f.state.magneticB>0,where+': these presets must show the positive-B crosses');
  assert.equal(f.field.length,21,where+': 7 columns × 3 rows of native Canvas strokes');
  const {width,height,scale,offsetX,offsetY}=f.view;
  const ppm=Math.min(width,height)*.24*scale;
  const sx=f.canvas.width/width,sy=f.canvas.height/height;
  const high=.32*Math.max(f.state.railWidth,f.state.rodMode==='double'?(f.state.railWidth2||f.state.railWidth):f.state.railWidth);
  const canvas={left:0,right:f.canvas.width,top:0,bottom:f.canvas.height};
  const picked=new Set();
  let nearest=null,reference=null,minGapCss=Infinity;
  for(let col=-3;col<=3;col++)for(const y of [-high,0,high]){
    const world={x:col*.6,y};
    const xCss=(width*.45+offsetX+world.x*ppm)*sx,yCss=(height*.5+offsetY-y*ppm)*sy;
    // The projection is an independent identity check, not a substitute
    // for the measured stroke bounds used in the separation test below.
    const matches=f.field.flatMap((q,i)=>Math.hypot(q.center.x-xCss,q.center.y-yCss)<=.5?[i]:[]);
    assert.equal(matches.length,1,where+': missing/duplicate projected field mark '+JSON.stringify(world));
    const i=matches[0],q=f.field[i];
    assert.ok(!picked.has(i),where+': reused stroke for a second field point');
    picked.add(i);
    assert.ok(contains(canvas,q.bounds),where+': field stroke outside the fitted canvas');
    assert.equal(q.style,f.theme==='projector'?'#64748b':'#94a3b8',where+': actual field pen');
    near(q.alpha,f.theme==='projector'?.86:.46,1e-5,where+': actual field opacity');
    near(q.lineWidthCss,1.4,.08,where+': measured stroke thickness');
    assert.equal(q.composite,'source-over',where+': field marks must be drawn, not a knockout');
    const dx=Math.max(0,annotation.left-q.bounds.right,q.bounds.left-annotation.right);
    const dy=Math.max(0,annotation.top-q.bounds.bottom,q.bounds.top-annotation.bottom);
    const gap=Math.hypot(dx,dy);
    if(gap<minGapCss){minGapCss=gap;nearest={world,center:q.center,bounds:q.bounds};}
    if(y===0&&col===(f.state.rodMode==='single'?1:2))reference={world,center:q.center,bounds:q.bounds};
  }
  assert.equal(picked.size,21,where+': not 21 unique source strokes');
  assert.ok(minGapCss>=3,where+': closest measured field-stroke box is only '+minGapCss+' CSS px away');
  return {count:picked.size,minGapCss,nearest,reference};
}

function checkLabel(f,n,hover,where) {
  const {width,height}=f.view;
  const density=Math.min(width/1600,height/850);
  const expected=Math.max(13,Math.round(14*(1+Math.max(0,Math.min(.56,(density-1)*.4)))));
  assert.equal(f.numeric.length,1,where+': numeric readout count');
  assert.equal(f.arrows.length,1,where+': in-scene arrow label count');
  const numeric=f.numeric[0];
  assert.equal(numeric.text,forceText(n),where+': magnitude and unit');
  assert.equal(numeric.fontPx,expected,where+': scaled Canvas font');
  near(numeric.fontPxCss,f.arrows[0].fontPxCss,.15,where+': agrees with the scene force marker');
  assert.ok(numeric.fontPxCss>=(f.viewport[0]===3840?19.8:12.8),where+': font below classroom floor');
  assert.equal(numeric.align,'left',where+': numeric label alignment');
  assert.equal(numeric.baseline,hover?'middle':'alphabetic',where+': measured hover/idle baseline');
  assert.equal(numeric.marker?.radius,hover?9:7,where+': actual control arc');
  assert.equal(numeric.color,f.theme==='projector'&&!hover?'#166534':'#4ade80',where+': semantic text color');
  assert.ok(numeric.ink.right>numeric.ink.left&&numeric.ink.bottom>numeric.ink.top,where+': empty glyph box');
  const canvasBox={left:0,right:f.canvas.width,top:0,bottom:f.canvas.height};
  assert.ok(f.autoFit&&f.view.safe,where+': no automatic safe area');
  assert.ok(contains(canvasBox,numeric.ink)&&contains(f.view.safe,numeric.ink),where+': numeric glyphs outside safe area');
  if(hover){
    assert.equal(f.cursor,'pointer',where+': real hover did not pick the handle');
    assert.ok(contains(numeric.card,numeric.ink),where+': tooltip clips label ink');
    assert.ok(contains(canvasBox,numeric.card)&&contains(f.view.safe,numeric.card),where+': tooltip leaves safe area');
  }else{
    assert.equal(numeric.card,null,where+': idle should have no tooltip');
    near(numeric.anchor.x-numeric.marker.x,10,1,where+': idle horizontal offset');
  }
  const annotation=hover?numeric.card:numeric.ink;
  assert.ok(annotation.bottom<=numeric.marker.y-7.8,where+': label/card approaches the center field row');
  return checkFieldClearance(f,annotation,where);
}

async function referenceCrossPixels(page,f,field,where) {
  const pixels=await page.evaluate(({x,y})=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]'),rect=c.getBoundingClientRect();
    const ix=Math.floor(x*c.width/rect.width),iy=Math.floor(y*c.height/rect.height);
    const rgba=c.getContext('2d').getImageData(ix-1,iy-1,3,3).data;
    return Array.from({length:9},(_,i)=>Array.from(rgba.slice(i*4,i*4+4)));
  },field.reference.center);
  // These former-overlap spots have plain theme paper/background; require
  // real blue-gray stroke pixels there as well as the native stroke record.
  const grayHits=pixels.filter(([r,g,b,a])=>a===255&&g-r>=5&&b-g>=7&&b-r>=18&&
    (f.theme==='projector'?r>=100&&r<200:r>38&&r<113)).length;
  assert.ok(grayHits>=1,where+': no blue-gray field ink at the original cross center');
  return {world:field.reference.world,canvasCenter:field.reference.center,pixels,grayHits};
}


const gap=(a,b)=>{
  const dx=Math.max(0,a.left-b.right,b.left-a.right),dy=Math.max(0,a.top-b.bottom,b.top-a.bottom);
  return Math.hypot(dx,dy);
};
const intersects=(a,b)=>
  Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
function compactNotes(f){
  const all=[...f.sceneLabels,...f.arrows,...f.numeric];
  return {fieldCrossingCandidates:all.map(l=>({text:l.text,ix:f.field.flatMap((m,i)=>intersects(l.ink,m.bounds)?[i]:[])})).filter(l=>l.ix.length),
    pairInkCandidates:all.flatMap((a,i)=>all.slice(i+1).filter(b=>intersects(a.ink,b.ink)).map(b=>[a.text,b.text]))};
}
async function trustedStep(page,n){
  for(let k=1;k<=n;k++){
    await page.getByTestId('btn-step').click();
    await page.waitForFunction(t=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-t)<=1e-7,k/60,{timeout:7000});
  }
  await settle(page);
}
async function exportWorksheet(page,shot){
  // Worksheet correctness is a different measurement than wall-clock video.
  const before=await readState(page);
  await page.getByTestId('btn-export-studio').click();
  const drawer=page.getByTestId('export-studio-drawer'),preview=page.getByTestId('svg-preview-box');
  await preview.locator('svg').waitFor({state:'visible'});
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:12000}),page.getByTestId('btn-download-svg').click()]);
  assert.equal(await download.failure(),null);
  const name='ideal-cap-worksheet.svg';
  await download.saveAs(path.join(out,name));
  const svg=fs.readFileSync(path.join(out,name),'utf8');
  const result=await page.evaluate(x=>{
    const root=new DOMParser().parseFromString(x,'image/svg+xml').documentElement;
    const lines=[...root.children].filter(l=>l.localName==='line');
    const n=(l,k)=>Number(l.getAttribute(k));
    const plates=lines.filter(l=>n(l,'stroke-width')===2&&n(l,'y1')===n(l,'y2')&&Math.abs(Math.abs(n(l,'x2')-n(l,'x1'))-28)<.01)
      .map(l=>({y:n(l,'y1'),span:Math.abs(n(l,'x2')-n(l,'x1'))})).sort((a,b)=>a.y-b.y);
    const rails=lines.filter(l=>n(l,'stroke-width')===2&&n(l,'y1')===n(l,'y2')&&Math.abs(n(l,'x2')-n(l,'x1'))>200);
    const arrows=lines.filter(l=>l.hasAttribute('marker-end'));
    return {type:root.localName,viewBox:root.getAttribute('viewBox'),labels:[...root.querySelectorAll('text')].map(t=>t.textContent),
      plates,rails:rails.map(l=>n(l,'y1')).sort((a,b)=>a-b),arrows:arrows.map(l=>({dx:n(l,'x2')-n(l,'x1'),dy:n(l,'y2')-n(l,'y1'),y:n(l,'y1')}))};
  },svg);
  const previewImage=await shot('ideal-cap-worksheet-native-preview');
  await page.getByTestId('btn-close-export-studio').click();await drawer.waitFor({state:'detached'});await settle(page);
  assert.deepEqual(await readState(page),before);
  assert.equal(result.type,'svg');assert.deepEqual(result.labels,['C']);
  assert.equal(result.plates.length,2);assert.equal(result.rails.length,2);
  assert.ok(result.arrows.some(l=>l.dx<0&&Math.abs(l.y-result.rails[0])<.02)&&
    result.arrows.some(l=>l.dx>0&&Math.abs(l.y-result.rails[1])<.02)&&
    result.arrows.some(l=>l.dy<0&&Math.abs(l.dx)<.02),'charging circulation: rod upward; upper rail left, lower rail right');
  const {createHash}=await import('node:crypto');
  return {...result,file:name,sha256:createHash('sha256').update(svg).digest('hex'),previewImage};
}

let browser,server,page;
try{
  exactBuild(report);
  const local=await startDistServer();server=local.server;
  browser=await launchBrowser();report.browser=browser.version();
  page=await browser.newPage({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  instrument(page,local.origin,report);await page.addInitScript(installTrace);
  await page.goto(modelUrl(local.origin));
  const initial=await selectPreset(page);await page.getByTestId('btn-reset-view').click();
  const shot=name=>addShot(page,out,report,name);
  report.worksheet=await exportWorksheet(page,shot);
  await trustedStep(page,30);
  const fixed=await readState(page);
  near(fixed.t,.5,1e-8,'historic exact comparison phase');near(fixed.v1,1,2e-6,'comparison rod speed');
  near(fixed.x1,1.25,2e-6,'comparison physical position');near(fixed.current,1,2e-8,'constant charging current');
  report.comparisonState=fixed;
  for(const theme of ['chalkboard','projector']){
    await changeTheme(page,theme);
    for(const mode of ['studio','fullscreen']){
      if(mode==='fullscreen'){
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      }
      await neutral(page);await settle(page);
      const f=await readLabel(page,4,false);
      const png=await shot('1024x576-'+theme+'-'+mode);
      report.compact.push({theme,mode,png,frame:f,diagnostics:compactNotes(f)});
      assert.deepEqual(f.state,fixed);
      assert.equal(f.field.length,21);
      for(const re of [/^移动示意窗/,/^地面系沿轨 x₁ = 1\.25 m$/, /^电容 C/])assert.ok(f.sceneLabels.some(l=>re.test(l.text)));
      if(mode==='fullscreen'){
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
      }
    }
  }

  await page.setViewportSize({width:3840,height:2160});
  await page.getByTestId('btn-reset-view').click();
  for(const theme of ['chalkboard','projector']){
    await changeTheme(page,theme);
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await neutral(page);await settle(page);
    const f=await readLabel(page,4,false);
    assert.deepEqual(f.state,fixed);
    const row={theme,mode:'fullscreen',width:3840,height:2160,idle:f,hover:null,
      idleImage:await shot('3840x2160-'+theme+'-fullscreen-idle')};
    report.native4k.push(row);
    row.idleField=checkLabel(f,4,false,theme+' current ideal-cap 4K idle');
    row.idleNativeReference=await referenceCrossPixels(page,f,row.idleField,theme+' 4K idle');
    const hover=await hoverControl(page,f,4);
    row.hover=hover;row.hoverImage=await shot('3840x2160-'+theme+'-fullscreen-hover');
    row.hoverField=checkLabel(hover,4,true,theme+' current ideal-cap 4K hover');
    row.hoverNativeReference=await referenceCrossPixels(page,hover,row.hoverField,theme+' 4K hover');
    near(hover.numeric[0].marker.x,f.numeric[0].marker.x,.15,'hover cannot translate the force handle');
    near(hover.numeric[0].marker.y,f.numeric[0].marker.y,.15,'hover cannot translate the force handle');
    assert.deepEqual(hover.state,fixed);
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});await settle(page);
    assert.deepEqual(await readState(page),fixed,'full-screen return must preserve the exact rendered hold');
  }
  report.fullscreenExactStateReturn=true;

  await page.setViewportSize({width:1920,height:1080});await changeTheme(page,'chalkboard');
  await page.getByTestId('btn-reset').click();await page.getByTestId('btn-reset-view').click();
  const detail=page.locator('[data-testid=right-control-panel] details');
  if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
  const value=page.getByTestId('param-value-externalForce');await value.scrollIntoViewIfNeeded();await neutral(page);await settle(page);
  const f=await readLabel(page,4,false);assert.deepEqual(f.state,initial);
  const from=center(await hoverControl(page,f,4)),ppm=Math.min(f.view.width,f.view.height)*.24*f.view.scale*f.canvas.width/f.view.width;
  const to={x:from.x+.2*ppm,y:from.y};
  assert.ok(to.x-from.x>14&&await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset?.testid==='simulation-canvas',to));
  await page.evaluate(()=>{window.__pfE04NumericForce.events.length=0;});
  await page.mouse.down();
  try{await page.mouse.move(to.x,to.y,{steps:4});}finally{await page.mouse.up();}
  const events=await page.evaluate(()=>window.__pfE04NumericForce.events);
  await neutral(page);await settle(page);
  const changed=await readLabel(page,6,false);
  report.drag={from,to,events,state:changed.state,field:await value.innerText(),
    png:await shot('1920x1080-after-one-real-drag'),stepped:null};
  assert.ok(events.every(e=>e.trusted&&e.pointerId===events[0]?.pointerId)&&events.some(e=>e.type==='pointermove'&&e.captured));
  assert.equal(events[0]?.type,'pointerdown');assert.equal(events.at(-1)?.type,'pointerup');
  assert.match(report.drag.field,/^6\.0 N$/);
  assert.equal(changed.state.t,0);assert.equal(changed.state.x1,initial.x1);near(changed.state.current,1.5,2e-6,'drag updates only commanded ideal-cap current at rest');
  await trustedStep(page,1);
  const after=await readState(page),expect=law(after.t,.25,6);
  near(after.v1,expect.v1,2e-6,'one changed-force step');near(after.current,expect.current,2e-6,'one changed-force current');
  report.drag.stepped={after,expect};
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  await selectPreset(page);assert.deepEqual(await readState(page),initial);

  noErrors(report);report.status='PASS_NARROW_NATIVE_NUMERIC_4K_AND_TRUSTED_DRAG_NOT_A_STRICT_SIGNOFF';
}catch(e){report.status='HOLD_OR_HARNESS_FAILURE';report.pageErrors.push(String(e?.stack??e));
  if(page&&!page.isClosed())try{await addShot(page,out,report,'stopped-state');}catch{}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,build:report.build,
    compact:report.compact.map(r=>({theme:r.theme,mode:r.mode,diagnostics:r.diagnostics})),
    native4k:report.native4k.map(r=>({theme:r.theme,idle:r.idleField,hover:r.hoverField})),errors:report.pageErrors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
