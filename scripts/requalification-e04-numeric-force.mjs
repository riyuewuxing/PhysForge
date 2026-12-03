import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Numeric force control only. The other four E04 presets and long physics
// traces retain the existing six-preset evidence; nothing here re-signs them.
const candidate='0cab67c9400afdc1d2c0f23f37d51c8dbe519e1a';
const script='scripts/requalification-e04-numeric-force.mjs';
const model='em-induction-double-rod';
const presets=[
  {id:'double-rod-constant-force',rodMode:'double',startN:6,targetN:8,BL:1.5,m1:2,m2:1,R:2.5},
  {id:'single-rod-ideal-cap-constant-force',rodMode:'single',startN:4,targetN:6,BL:2,m1:1,C:.25}
];
const sizes=[[1280,720],[1920,1080],[3840,2160]];
const themes=['chalkboard','projector'];
const modes=['studio','fullscreen'];
const out='artifacts/requalification-e04-numeric-force',dist='apps/web/dist';
const forceText=n=>'F外='+n.toFixed(1)+'N';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(actual,expected,tolerance,what)=>assert.ok(
  Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,
  what+': got '+actual+', expected '+expected+' ± '+tolerance
);

function checkedBuild() {
  const source=git(['rev-parse','HEAD']);
  const scriptBytes=fs.readFileSync(script);
  assert.deepEqual(scriptBytes,execFileSync('git',['show',source+':'+script]),'Harness must match its committed bytes');
  assert.equal(process.env.PHYSFORGE_PRODUCT_SHA??candidate,candidate,'This check is pinned to the accepted candidate');
  assert.equal(git(['merge-base',candidate,source]),candidate,'Candidate must be an ancestor of the harness');
  assert.ok(git(['diff','--name-only',candidate,source]).split('\n').filter(Boolean)
    .every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),'Product changed after the candidate');
  const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);
    return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
  });
  assert.equal(build.source,candidate,'Do not substitute a different product build');
  assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
  assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
  return {source,scriptSha256:digest(scriptBytes),build};
}

// Adapt the six-preset matrix's Canvas logger: record the two force strings,
// the draggable marker/card, and the magnetic glyphs the model really strokes.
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
        frames.set(this.canvas,{serial:++serial,numeric:[],arrows:[],marker:null,rounded:null,field:[],fieldPath:null});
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
    if(f&&(text==='F外'||/^F外=\d{1,2}\.\dN$/.test(text))){
      const m=this.getTransform(),metrics=this.measureText(text);
      const fontPx=Number(/\b([\d.]+)px/.exec(this.font)?.[1]??0);
      const ink=toBox(m,x-metrics.actualBoundingBoxLeft,y-metrics.actualBoundingBoxAscent,
        metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
        metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent);
      const label={text,font:this.font,fontPx,fontPxBacking:fontPx*Math.hypot(m.a,m.b),
        anchor:toPoint(m,x,y),ink,baseline:this.textBaseline,align:this.textAlign,color:this.fillStyle};
      if(text==='F外')f.arrows.push(label);
      else f.numeric.push({...label,marker:f.marker,card:this.textBaseline==='middle'?f.rounded:null});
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
        autoFit:c.dataset.inductionAutoFit==='true',numeric:f.numeric.map(label),arrows:f.arrows.map(label),
        field:f.field.map(q=>({...q,center:point(q.center),bounds:box(q.bounds),
          segments:q.segments.map(point),lineWidthCss:q.lineWidthBacking*sx})),
        canvas:{x:rect.left,y:rect.top,width:rect.width,height:rect.height,dpr:devicePixelRatio},
        viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,cursor:c.style.cursor};
    }
  };
}

const settle=page=>page.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
});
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

async function changeTheme(page,target) {
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  const menu=page.getByTestId('btn-tools-menu');
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(s=>document.documentElement.dataset.theme===s,target,{timeout:8000});
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await settle(page);
}
async function startPausedSample(page,preset) {
  const selector=page.getByTestId('preset-select');
  await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id&&
    document.querySelector('[data-testid=preset-select]'),model);
  await selector.selectOption(preset.id);
  await settle(page);
  const initial=await readLabel(page,preset.startN,false);
  assert.equal(await selector.inputValue(),preset.id);
  assert.equal(initial.state.rodMode,preset.rodMode);
  assert.equal(initial.state.t,0);assert.equal(initial.state.v1,0);assert.equal(initial.state.v2,0);
  const play=page.getByTestId('btn-play-pause');
  await play.click();
  await page.waitForFunction(()=>window.__pfE04NumericForce.read()?.state?.t>=.45,undefined,{timeout:10000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');
  await play.click();
  await settle(page);
  assert.equal(await play.getAttribute('aria-label'),'运行');
  const livePaused=(await readLabel(page,preset.startN,false)).state;
  assert.ok(livePaused.t>=.45&&livePaused.v1>0);

  // Reproduce the t=0.5 hold from run 47191515390 exactly. Keep the real
  // play/pause check above; use 30 native 1/60 s UI steps for the comparison.
  await page.getByTestId('btn-reset').click();
  await settle(page);
  assert.deepEqual((await readLabel(page,preset.startN,false)).state,initial.state,'Reset before the exact 4K hold');
  const step=page.getByTestId('btn-step');
  for(let i=1;i<=30;i++){
    await step.click();
    await page.waitForFunction(t=>Math.abs((window.__pfE04NumericForce.read()?.state?.t??-1)-t)<1e-7,i/60);
  }
  const paused=(await readLabel(page,preset.startN,false)).state;
  near(paused.t,.5,1e-7,'Exact retained comparison pose');
  const oracle=expectedStep(preset,preset.startN,.5);
  for(const key of ['v1','v2','current'])near(paused[key],oracle[key],2e-6,'Retained comparison physics: '+key);
  return {initial:initial.state,livePaused,paused,exactSteps:30};
}

function expectedStep(preset,F,t) {
  if(preset.rodMode==='single'){
    // q=C BL v and m dv/dt=F-BL dq/dt.
    const mEff=preset.m1+preset.C*preset.BL**2,a=F/mEff;
    return {v1:a*t,v2:0,current:preset.C*preset.BL*a,acceleration:a};
  }
  // Equal L: Δ'=F/m1−γΔ and total momentum is F t.
  const {m1,m2,BL,R}=preset,gamma=BL**2/R*(1/m1+1/m2);
  const delta=-(F/m1)*Math.expm1(-gamma*t)/gamma,mt=m1+m2;
  return {v1:(F*t+m2*delta)/mt,v2:(F*t-m1*delta)/mt,current:BL*delta/R,totalMomentum:F*t};
}
const paramValues=page=>page.getByTestId('right-control-panel').locator('[data-testid^="param-value-"]').evaluateAll(
  nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.testid.slice('param-value-'.length),n.textContent.trim()]))
);
async function dragCheck(page,preset,initial,shot,status) {
  await page.setViewportSize({width:1920,height:1080});
  await changeTheme(page,'chalkboard');
  await page.getByTestId('btn-reset').click();
  await page.getByTestId('btn-reset-view').click();
  const value=page.getByTestId('param-value-externalForce');
  if(!await value.isVisible())
    await page.getByTestId('right-control-panel').locator('summary').filter({hasText:'更多参数与图层'}).click();
  await value.scrollIntoViewIfNeeded();
  await neutral(page);
  await settle(page);
  const idle=await readLabel(page,preset.startN,false);
  assert.deepEqual(idle.state,initial,'Real reset returns to force preset initial state');
  const before=await paramValues(page);
  assert.equal(before.externalForce,preset.startN.toFixed(1)+' N');
  const held=await hoverControl(page,idle,preset.startN);
  status.startField=checkLabel(held,preset.startN,true,preset.id+' drag start');
  const from=center(held),{width,height,scale}=held.view;
  // This is the public 2-D ruler scale, not the drawn force-arrow length.
  const cssPxPerM=Math.min(width,height)*.24*scale*held.canvas.width/width;
  const to={x:from.x+(preset.targetN-preset.startN)*.1*cssPxPerM,y:from.y};
  assert.ok(Number.isFinite(cssPxPerM)&&to.x-from.x>14,'Gesture too small to verify a real drag');
  assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset?.testid==='simulation-canvas',to),
    'Drag destination blocked by workbench UI');
  await page.evaluate(()=>{window.__pfE04NumericForce.events.length=0;});
  await page.mouse.down({button:'left'});
  try{await page.mouse.move(to.x,to.y,{steps:4});}
  finally{await page.mouse.up({button:'left'});}
  status.pointers=await page.evaluate(()=>window.__pfE04NumericForce.events);
  status.from=from;status.to=to;status.cssPxPerM=cssPxPerM;status.before=before;
  assert.ok(status.pointers.length>=3&&status.pointers.every(e=>e.trusted&&e.kind==='mouse'&&
    e.pointerId===status.pointers[0].pointerId),'Not a trusted single-pointer canvas gesture');
  assert.equal(status.pointers[0].type,'pointerdown');
  assert.equal(status.pointers.at(-1).type,'pointerup');
  assert.ok(status.pointers.some(e=>e.type==='pointermove'&&e.captured&&(e.buttons&1)),'No captured move during drag');
  await neutral(page);
  await settle(page);
  const changed=await readLabel(page,preset.targetN,false,held.serial);
  status.after=await paramValues(page);
  status.changed=changed;
  assert.deepEqual(status.after,{...before,externalForce:preset.targetN.toFixed(1)+' N'},'Only externalForce may change in visible parameter readouts');
  assert.equal(await page.getByTestId('preset-select').inputValue(),'','Drag must enter the normal custom-parameter state');
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行','Drag must not start playback');
  const {current:changedCurrent,...changedMechanical}=changed.state;
  const {current:initialCurrent,...initialMechanical}=initial;
  assert.deepEqual(changedMechanical,initialMechanical,'Dragging the force at t=0 must not move or step the rods');
  near(initialCurrent,expectedStep(preset,preset.startN,0).current,2e-6,'Preset initial current');
  near(changedCurrent,expectedStep(preset,preset.targetN,0).current,2e-6,'Initial current after drag');
  near(changed.view.scale,held.view.scale,1e-6,'Handle drag is not a zoom');
  near(changed.view.offsetX,held.view.offsetX,1,'Handle drag is not a horizontal pan');
  near(changed.view.offsetY,held.view.offsetY,1,'Handle drag is not a vertical pan');
  status.resultField=checkLabel(changed,preset.targetN,false,preset.id+' drag result');
  await shot(page,preset.id+'-1080p-after-real-drag.png');

  await page.getByTestId('btn-step').click();
  await page.waitForFunction(()=>window.__pfE04NumericForce.read()?.state?.t>0);
  const step=(await readLabel(page,preset.targetN,false)).state;
  const expected=expectedStep(preset,preset.targetN,step.t);
  status.step={measured:step,expected};
  near(step.t,1/60,1e-7,'One teacher step');
  for(const key of ['v1','v2','current'])near(step[key],expected[key],2e-6,'Updated force physics: '+key);
  await settle(page);
  assert.deepEqual((await read(page)).state,step,'Step must settle back into a paused frame');
}

const report={candidate,scope:{model,presets:presets.map(p=>p.id),sizes,themes,modes,
  previousSixPresetRun:47178107220,previousNumericRun:47191515390,
  fieldProducer:'em-induction-double-rod native Canvas: plugin.ts railsAndField stroke calls + diagramGeometry.ts inductionFieldPoints',
  countScope:'21 expected only here: nonzero positive B with railsAndField active in the two fitted 2-D force presets. Count records real on-canvas stroke boxes, not a claim every mark is unobscured by all apparatus.',
  claim:'Directed numeric readout, tooltip, field-cross clearance and real mouse drag only. No full visual or model sign-off.'},
  status:'NOT_RUN',browser:null,samples:[],rows:[],drags:[],photos:{},errors:[],external:[],pageErrors:[]};
let server,browser;
const shot=async(page,name)=>{
  const png=await page.screenshot({path:path.join(out,name)});
  report.photos[name]=digest(png);
  return name;
};
fs.mkdirSync(out,{recursive:true});
try{
  Object.assign(report,checkedBuild());
  const driver=await startDistServer();
  server=driver.server;
  const {origin}=driver;
  browser=await launchBrowser();
  report.browser=browser.version();
  for(const preset of presets){
    let page;
    let context=preset.id+' setup';
    try{
      page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>report.pageErrors.push({preset:preset.id,error:error.message}));
      await page.route(url=>['http:','https:'].includes(url.protocol)&&url.origin!==origin,route=>{
        report.external.push({preset:preset.id,url:route.request().url()});
        return route.abort();
      });
      await page.addInitScript(installTrace);
      await page.goto(origin+'/PhysForge/?model='+model);
      const baseline=await startPausedSample(page,preset);
      report.samples.push({preset:preset.id,...baseline});
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height});
        await page.getByTestId('btn-reset-view').click();
        for(const theme of themes){
          await changeTheme(page,theme);
          for(const mode of modes){
            context=[preset.id,width+'x'+height,theme,mode].join('-');
            const row={preset:preset.id,width,height,theme,mode,idle:null,hover:null,field:{},referenceCrossPixels:{},photos:[]};
            report.rows.push(row);
            const exit=page.getByTestId('btn-exit-fullscreen-speech');
            try{
              if(mode==='fullscreen'){
                await page.getByTestId('btn-fullscreen-speech').click();
                await exit.waitFor({state:'visible'});
              }
              await neutral(page);
              await settle(page);
              const idle=row.idle=await readLabel(page,preset.startN,false);
              if(width===3840)row.photos.push(await shot(page,context+'-idle.png'));
              row.field.idle=checkLabel(idle,preset.startN,false,context+' idle');
              if(width===3840&&mode==='fullscreen')row.referenceCrossPixels.idle=
                await referenceCrossPixels(page,idle,row.field.idle,context+' idle');
              const hover=row.hover=await hoverControl(page,idle,preset.startN);
              if(width===3840)row.photos.push(await shot(page,context+'-hover.png'));
              row.field.hover=checkLabel(hover,preset.startN,true,context+' hover');
              if(width===3840&&mode==='fullscreen')row.referenceCrossPixels.hover=
                await referenceCrossPixels(page,hover,row.field.hover,context+' hover');
              for(const f of [idle,hover]){
                assert.deepEqual(f.viewport,[width,height]);
                assert.equal(f.theme,theme);
                assert.deepEqual(f.state,baseline.paused,'Hover, theme and viewport must not change the paused state');
              }
              near(hover.numeric[0].marker.x,idle.numeric[0].marker.x,.1,context+' marker x');
              near(hover.numeric[0].marker.y,idle.numeric[0].marker.y,.1,context+' marker y');
            }catch(error){
              report.errors.push({context,error:String(error?.stack??error)});
              try{row.photos.push(await shot(page,context+'-failure.png'));}
              catch(screenshotError){report.errors.push({context,screenshotError:String(screenshotError)});}
            }finally{
              if(mode==='fullscreen'&&await exit.isVisible())await exit.click();
            }
          }
        }
      }
      context=preset.id+' real drag';
      const drag={preset:preset.id};
      report.drags.push(drag);
      await dragCheck(page,preset,baseline.initial,shot,drag);
    }catch(error){
      report.errors.push({context,error:String(error?.stack??error)});
      if(page)try{await shot(page,preset.id+'-failure.png');}
      catch(screenshotError){report.errors.push({context,screenshotError:String(screenshotError)});}
    }finally{await page?.close();}
  }
  assert.deepEqual(report.errors,[],'Scoped E04 checks did not all finish');
  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.external,[],'Unexpected external network attempt');
  assert.equal(report.rows.length,24);
  assert.ok(report.rows.every(r=>r.hover&&r.field.idle&&r.field.hover));
  const focused=report.rows.filter(r=>r.width===3840&&r.mode==='fullscreen');
  assert.equal(focused.length,4,'Both force presets in both actual 4K fullscreen themes');
  assert.ok(focused.every(r=>r.referenceCrossPixels.idle?.grayHits&&r.referenceCrossPixels.hover?.grayHits));
  assert.equal(report.samples.length,2);
  report.minimumMeasuredFieldGapCss=Math.min(...report.rows.flatMap(r=>[r.field.idle.minGapCss,r.field.hover.minGapCss]));
  report.minimumMeasured4kFullscreenFieldGapCss=Math.min(...focused.flatMap(r=>[r.field.idle.minGapCss,r.field.hover.minGapCss]));
  assert.equal(report.drags.length,2);
  assert.ok(report.drags.every(r=>r.step));
  assert.equal(Object.keys(report.photos).length,18,'16 original 4K layout images and two post-drag originals');
  report.status='PASS_E04_NUMERIC_FORCE_AND_FIELD_CLEARANCE_BROWSER_ONLY_NOT_STRICT_SIGNOFF';
}catch(error){
  report.status='FAIL_E04_NUMERIC_FORCE_BROWSER_SCOPE';
  report.errors.push({context:'global',error:String(error?.stack??error)});
  throw error;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}
  finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
