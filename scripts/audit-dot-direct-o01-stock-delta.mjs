// O01 scoped Newton direct-delta audit; reuses four completed wedge rows and tests only two Newton stocks.
// No wedge, grating, flat-contact, or unrelated stock is selected in this run.
// Trusted page.mouse PointerEvents probe model-local handles from recorded real ctx.arc paints; no guessed coordinates or DOM-synthetic events.
// Newton profile acceptance compares actual source-raster cells to an independent exact-sag area integral, not point samples at requested loci.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const BASE_SHA='ce7a90467cc90e132ec5455601815437470aec41';
const MODEL='optics-wave-interference';
const VIEWPORT={width:1280,height:800};
const DPR=1;
const FILE_HTML=path.resolve(process.env.PHYSFORGE_O01_FILE_HTML||'artifacts/o01-newton-file-r170/optics-wave-interference.html');
const OUT=path.resolve('artifacts/o01-stock-direct-delta');
const CONTROL_BLOBS={
  'simulations/optics-wave-interference/plugin.ts':'60d3cbe238cd336c21b6539e1249313f91f1e6fb',
  'simulations/optics-wave-interference/engine.ts':'d367b362ea9024128a56a06e35942a9fe539c27a',
  'simulations/optics-wave-interference/presets.ts':'c5eff48375cfe37128e4cceb4176df68e4c65ee6',
  'simulations/optics-wave-interference/sceneGeometry.ts':'ba3c79811da75305088087c0ca8ec9897683646f',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'2dadf8ac09059b8681786fcaa854f08c4c1ae0f4',
  'apps/web/src/components/SimulationStage.tsx':'d923db097398eb6ce73749d4c35ff0f07ae9742f'
};
const CASES=[
  {preset:'newtons-rings-standard',mode:'newtons-rings',halfWaveLoss:true,
   input:'lensRadiusR',initial:2.0,target:.5,wavelengthNm:589,refractiveIndexN2:1.0,handle:'newton-curvature'},
  {preset:'newton-bright-center',mode:'newtons-rings',halfWaveLoss:false,
   input:'lensRadiusR',initial:2.0,target:.5,wavelengthNm:589,refractiveIndexN2:1.0,handle:'newton-curvature'}
];
const report={
  scope:'O01 file-origin-only Newton direct-handle audit on the exact R161 standalone renderer telemetry; two Newton stocks only, offline 1280x800 CSS DPR1, actual measured canvas-local screen target, trusted hover/pointer and independent exact-sag 2-D pixel-aperture oracle.',
  sourceBase:BASE_SHA,source:null,controlBlobs:null,buildProvenance:null,fileFixture:null,
  reused:[
    'R159 both Newton Web direct-delta rows are reused and not rerun.',
    'The four previously passed wedge rows (two Web and two disconnected file) are reused and not rerun.',
    'Newton base profile and 2-D aperture oracle are reused; this audit closes only file-origin handle visibility, hover, pointer and direct delta.'
  ],
  reusedEvidence:[
    {run:48058733877,artifact:16167885129,rows:['newtons-rings-standard/web','newton-bright-center/web'],status:'PASS reused',scope:'R159 actual Web direct-pointer rows; before 464 cells and after 112 cells, correlations .99999378/.99997010, deliberately not rerun.'},
    {run:48050499847,artifact:16162842612,rows:['air-wedge-concave-defect/web','wedge-convex-defect/web'],status:'PASS reused',scope:'R139 actual Web wedge rows, not rerun.'},
    {run:48055225771,artifact:16164857881,rows:['air-wedge-concave-defect/file','wedge-convex-defect/file'],status:'PASS reused',scope:'R152 actual disconnected-file wedge rows, not rerun.'}
  ],
  priorFileNewtonFindings:[
    {run:48061620529,artifact:16166874470,rows:['newtons-rings-standard/file','newton-bright-center/file'],status:'HOLD',
      finding:'R168 observed exact Newton telemetry at t=0/R=2m with apparatus visible, and telemetry screen (336.5968200,222.6896207) aligned at distance 0 with an r=7 arc whose telemetry handle was newton-curvature and paintEnabled=true. The arc-time fill/stroke and waveOpticsRendered snapshot were stale from the previous wedge frame; actual fill/stroke styles and target-pixel colors were not yet independently captured.'},
    {run:48055225771,artifact:16164857881,rows:['newtons-rings-standard/file','newton-bright-center/file'],status:'HOLD',
      finding:'Earlier R152 file rows had selected Newton state and apparatus, but recorded arcs were wedge-only; R159 diagnostic then stopped at an unbound page.evaluate label. This audit captures styles at actual fill/stroke and fixes label serialization.'}
  ],
  exclusions:[
    'No Web Newton rerun.',
    'No wedge, grating, flat-contact, or unrelated preset is selected.',
    'No product/UI/workflow/ledger change and no claim of full O01 A–G qualification.'
  ],
  holds:[
    'No touchscreen, projector, physical display, or hardware claim.',
    'If standalone direct-target telemetry, actual painted marker pixels, or truthful exact hover is absent, the row remains HOLD; the script does not infer a target from expected geometry.',
    'A valid direct delta requires exact trusted native pointer capture, actual parameter/state readback, analytic Newton geometry, changed actual raster, and the unchanged >=32 distinct resolved raster cells, <=.24 cycles/pixel and >.90 correlation gates.'
  ],
  cases:[],screenshots:[],pageErrors:[],externalRequests:[],failedResponses:[],status:'NOT_RUN'
};
const canvasId=host=>host==='file'?'sf-canvas':'simulation-canvas';
const presetId=host=>host==='file'?'sf-o01-presets':'preset-select';
const paramId=(host,key)=>(host==='file'?'sf-param-':'param-slider-')+key;
const near=(a,b,tol)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
const rad=value=>value*Math.PI/180;
let browser,site;

function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim();}
function sha(bytes){return createHash('sha256').update(bytes).digest('hex');}
function verifySource(){
  const head=git(['rev-parse','HEAD']);
  const exact=process.env.GITHUB_SHA||process.env.PHYSFORGE_AUDIT_SOURCE_SHA;
  assert.ok(/^[0-9a-f]{40}$/.test(exact||''),'explicit exact public build checkout is required');
  assert.equal(head,exact,'runtime exact checkout is the selected candidate');
  const blobs={};
  for(const [file,want] of Object.entries(CONTROL_BLOBS)){
    blobs[file]=git(['rev-parse','HEAD:'+file]);
    assert.equal(blobs[file],want,'O01 model source contract changed: '+file);
  }
  const stamp=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  assert.equal(stamp.source,head,'web fixture exact build SHA matches checkout');
  const bytes=fs.readFileSync(FILE_HTML),digest=sha(bytes);
  assert.ok(bytes.length>0&&bytes.length<3*1024*1024,'exact O01 standalone fixture size bound');
  assert.equal(stamp.o01OfflineSha256,digest,'exact standalone fixture source pinned by its export SHA');
  return {head,blobs,webBuild:{status:'VERIFIED',...stamp},fileFixture:{
    path:path.relative(process.cwd(),FILE_HTML),bytes:bytes.length,sha256:digest,source:head
  }};
}
function wedgeThickness(xMm,yMm,p){
  const sign=p.defectMode==='pit'?1:p.defectMode==='bump'?-1:0;
  const defect=sign*.4e-6*Math.exp(-((xMm-10)**2+yMm*yMm)/4);
  return Math.max(0,xMm*1e-3*Math.tan(rad(p.wedgeAngleDeg))+defect);
}
function wedgeIntensity(xMm,yMm,p){
  const phase=2*Math.PI*p.refractiveIndexN2*wedgeThickness(xMm,yMm,p)/(p.wavelengthNm*1e-9);
  return {phaseRad:phase,intensity:(p.halfWaveLoss?Math.sin(phase):Math.cos(phase))**2};
}
function wedgeSpacing(p){
  return 1e3*p.wavelengthNm*1e-9/(2*p.refractiveIndexN2*Math.tan(rad(p.wedgeAngleDeg)));
}
function darkContourThickness(order,p){
  return order*p.wavelengthNm*1e-9/(2*p.refractiveIndexN2);
}
function wedgeContourX(targetM,yMm,p){
  let lo=0,hi=20;
  const a=wedgeThickness(lo,yMm,p),b=wedgeThickness(hi,yMm,p);
  if(!(a<=targetM&&targetM<=b))return null;
  for(let i=0;i<80;i++){
    const mid=(lo+hi)/2;
    if(wedgeThickness(mid,yMm,p)<targetM)lo=mid;else hi=mid;
  }
  return (lo+hi)/2;
}
function sphereSagAtRadius(radiusM,lensRadiusM){
  const r2=radiusM*radiusM;
  assert.ok(Number.isFinite(radiusM)&&Number.isFinite(lensRadiusM)&&lensRadiusM>radiusM,'finite Newton spherical geometry');
  return r2/(lensRadiusM+Math.sqrt(lensRadiusM*lensRadiusM-r2));
}
function newtonFirstDarkMm(p){
  const h=p.wavelengthNm*1e-9/(p.halfWaveLoss?2:4)/p.refractiveIndexN2;
  return 1e3*Math.sqrt(h*(2*p.lensRadiusR-h));
}
function newtonIntensity(rMm,p){
  const r=Math.abs(rMm)*1e-3,R=p.lensRadiusR;
  const h=r*r/(R+Math.sqrt((R-r)*(R+r)));
  const phase=2*Math.PI*p.refractiveIndexN2*h/(p.wavelengthNm*1e-9);
  return {phaseRad:phase,intensity:(p.halfWaveLoss?Math.sin(phase):Math.cos(phase))**2};
}
async function settle(page){
  await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
}
async function readState(page,host){
  return page.getByTestId(canvasId(host)).evaluate(el=>JSON.parse(el.dataset.waveOpticsRendered||'null'));
}
async function readInput(page,host,key){
  return Number(await page.getByTestId(paramId(host,key)).evaluate(el=>el.value));
}
async function waitInput(page,host,key,value){
  await page.waitForFunction(({id,value})=>{
    const input=document.querySelector('[data-testid="'+id+'"]');
    return input&&Number.isFinite(Number(input.value))&&Math.abs(Number(input.value)-value)<1e-9;
  },{id:paramId(host,key),value},{timeout:8000});
}
async function waitState(page,host,expected){
  await page.waitForFunction(({id,expected})=>{
    const state=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveOpticsRendered||'null');
    return Boolean(state&&Object.entries(expected).every(([k,v])=>state[k]===v));
  },{id:canvasId(host),expected},{timeout:12000});
}
async function selectStock(page,host,preset){
  const select=page.getByTestId(presetId(host));
  await select.selectOption(preset);
  assert.equal(await select.inputValue(),preset,'exact O01 stock preset selected');
}
async function installInstrumentation(context){
  await context.addInitScript(()=>{
    const canvasIds=new Set(['simulation-canvas','sf-canvas']);
    const isO01=canvas=>canvas&&canvasIds.has(canvas.dataset?.testid);
    const trace=[],marks=[],texts=[],arcCalls=[];
    const patterns=new WeakMap();
    window.__o01Trace=trace;window.__o01HandleMarks=marks;window.__o01TextInk=texts;
    window.__o01ArcCalls=arcCalls;window.__o01HandleProbeAttempts=[];
    const cvColor=value=>String(value).replace(/\s/g,'').toLowerCase();
    const activePathArcs=new WeakMap();
    const beginPath=CanvasRenderingContext2D.prototype.beginPath;
    CanvasRenderingContext2D.prototype.beginPath=function(...args){
      if(isO01(this.canvas))activePathArcs.set(this,[]);
      return beginPath.call(this,...args);
    };
    const arc=CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc=function(x,y,r,start,end,...rest){
      if(isO01(this.canvas)){
        const rect=this.canvas.getBoundingClientRect(),m=this.getTransform();
        const pixelRatioX=this.canvas.width/Math.max(1,rect.width),pixelRatioY=this.canvas.height/Math.max(1,rect.height);
        const deviceX=m.a*x+m.c*y+m.e,deviceY=m.b*x+m.d*y+m.f;
        const entry={canvas:this.canvas.dataset.testid,x,y,r,start,end,
          fillStyle:String(this.fillStyle),strokeStyle:String(this.strokeStyle),lineWidth:this.lineWidth,
          globalAlpha:this.globalAlpha,composite:this.globalCompositeOperation,
          transform:{a:m.a,b:m.b,c:m.c,d:m.d,e:m.e,f:m.f},
          devicePixelRatio:window.devicePixelRatio||1,pixelRatioX,pixelRatioY,
          device:{x:deviceX,y:deviceY},css:{x:deviceX/pixelRatioX,y:deviceY/pixelRatioY},
          canvasRect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},
          backing:{width:this.canvas.width,height:this.canvas.height},
          datasetAtPaint:this.canvas.dataset.waveOpticsRendered||null,directTargetsAtPaint:this.canvas.dataset.o01DirectTargets||null,time:performance.now()};
        if(Number.isFinite(r)&&r>=.01){
          arcCalls.push(entry);
          const pending=activePathArcs.get(this)||[];
          pending.push(entry);activePathArcs.set(this,pending);
          if(arcCalls.length>6000)arcCalls.splice(0,3000);
        }
      }
      return arc.call(this,x,y,r,start,end,...rest);
    };
    const fill=CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill=function(...args){
      if(isO01(this.canvas)){
        const pending=activePathArcs.get(this)||[],style=String(this.fillStyle);
        for(const entry of pending){
          entry.fillStyleAtFill=style;entry.lineWidthAtFill=this.lineWidth;
          entry.globalAlphaAtFill=this.globalAlpha;
          entry.datasetAtFill=this.canvas.dataset.waveOpticsRendered||null;
          entry.directTargetsAtFill=this.canvas.dataset.o01DirectTargets||null;
          entry.fillTime=performance.now();
        }
      }
      return fill.call(this,...args);
    };
    const stroke=CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke=function(...args){
      if(isO01(this.canvas)){
        const pending=activePathArcs.get(this)||[],style=String(this.strokeStyle);
        for(const entry of pending){
          entry.strokeStyleAtStroke=style;entry.lineWidthAtStroke=this.lineWidth;
          entry.globalAlphaAtStroke=this.globalAlpha;
          entry.datasetAtStroke=this.canvas.dataset.waveOpticsRendered||null;
          entry.directTargetsAtStroke=this.canvas.dataset.o01DirectTargets||null;
          entry.strokeTime=performance.now();
          const fillColor=cvColor(entry.fillStyleAtFill||'');
          const normalizedStroke=cvColor(style);
          if((fillColor==='#fbbf24'||fillColor==='rgb(251,191,36)')&&
             (normalizedStroke==='#ffffff'||normalizedStroke==='rgb(255,255,255)')&&
             entry.r>=4&&entry.r<=20&&this.lineWidth>=1.5&&this.lineWidth<=5){
            marks.push(entry);
            if(marks.length>3000)marks.splice(0,1500);
          }
        }
      }
      return stroke.call(this,...args);
    };
    const fillText=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      if(isO01(this.canvas)){
        const value=String(text);
        if(value.startsWith('α=')||value.startsWith('R=')){
          texts.push({canvas:this.canvas.dataset.testid,text:value,x,y,time:performance.now()});
          if(texts.length>300)texts.splice(0,150);
        }
      }
      return fillText.call(this,text,x,y,...rest);
    };
    const drawImage=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(isO01(this.canvas)&&image instanceof HTMLCanvasElement&&args.length===4&&image.width>=32&&image.height>=32)
        patterns.set(this.canvas,image);
      return drawImage.call(this,image,...args);
    };
    window.__o01PatternMeta=id=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]'),image=canvas&&patterns.get(canvas);
      return image?{width:image.width,height:image.height}:null;
    };
    window.__o01PaintSnapshot=id=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]'),rect=canvas?.getBoundingClientRect();
      const all=arcCalls.filter(a=>a.canvas===id).slice(-1200);
      const candidates=all.filter(a=>a.r>=2&&a.r<=30);
      const styleHistogram={};
      for(const a of all){
        const k=String(a.fillStyleAtFill??a.fillStyle)+'|'+String(a.strokeStyleAtStroke??a.strokeStyle)+'|'+String(a.lineWidthAtStroke??a.lineWidth);
        styleHistogram[k]=(styleHistogram[k]||0)+1;
      }
      return {canvas:id,devicePixelRatio:window.devicePixelRatio||1,
        rect:rect?{left:rect.left,top:rect.top,width:rect.width,height:rect.height}:null,
        backing:canvas?{width:canvas.width,height:canvas.height}:null,
        totalRecordedArcCalls:arcCalls.filter(a=>a.canvas===id).length,
        totalStyledMatches:marks.filter(a=>a.canvas===id).length,
        candidateCount:candidates.length,styleHistogram,rawRecentArcCalls:all,candidateArcCalls:candidates,
        directTargetsRaw:canvas?.dataset.o01DirectTargets??null};
    };
    window.__o01ReadPattern=(id,points)=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]'),image=canvas&&patterns.get(canvas);
      if(!image)return null;
      const ctx=image.getContext('2d'),data=ctx.getImageData(0,0,image.width,image.height).data;
      return {width:image.width,height:image.height,points:points.map(({x,y})=>{
        const px=Math.max(0,Math.min(image.width-1,Math.floor(x)));
        const py=Math.max(0,Math.min(image.height-1,Math.floor(y))),offset=4*(py*image.width+px);
        const rgba=[data[offset],data[offset+1],data[offset+2],data[offset+3]];
        return {requestedX:x,requestedY:y,px,py,rgba,brightness:Math.max(rgba[0],rgba[1],rgba[2])};
      })};
    };
    for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel']){
      window.addEventListener(type,event=>{
        const canvas=document.querySelector('[data-testid="'+(event.target?.dataset?.testid||'')+'"]');
        const testId=event.target?.dataset?.testid||event.target?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null;
        const targetCanvas=canvasIds.has(testId)||canvasIds.has(canvas?.dataset?.testid);
        if(targetCanvas)trace.push({type,pointerType:event.pointerType,pointerId:event.pointerId,
          isTrusted:event.isTrusted,clientX:event.clientX,clientY:event.clientY,targetTestId:testId,
          time:performance.now(),captureAtListener:Number.isFinite(event.pointerId)&&canvas?canvas.hasPointerCapture(event.pointerId):null});
      },true);
    }
  });
}
function setPatternPixels(host,state,physicalPoints){
  const max=state.mode==='thin-film-wedge'?20:Math.min(5,state.lensRadiusR*100);
  return physicalPoints.map(point=>{
    if(state.mode==='thin-film-wedge')return {
      x:point.xMm/20*state.patternWidth,
      y:(point.yMm+4)/8*state.patternHeight
    };
    return {
      x:(point.xMm+max)/(2*max)*state.patternWidth,
      y:(point.yMm+max)/(2*max)*state.patternHeight
    };
  });
}
async function readPattern(page,host,state,physicalPoints){
  const id=canvasId(host);
  const meta=await page.evaluate(id=>window.__o01PatternMeta(id),id);
  assert.ok(meta&&meta.width>=32&&meta.height>=32,'actual offscreen interference raster is attached to the painted O01 canvas');
  state.patternWidth=meta.width;state.patternHeight=meta.height;
  const pixelPoints=setPatternPixels(host,state,physicalPoints);
  const raw=await page.evaluate(({id,pixelPoints})=>window.__o01ReadPattern(id,pixelPoints),{id,pixelPoints});
  assert.ok(raw&&raw.points.every(p=>p.rgba[3]===255),'captured O01 pattern pixels are opaque native paint');
  return {meta,points:physicalPoints.map((physical,i)=>({...physical,...raw.points[i]}))};
}
function correlation(a,b){
  const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
  const ma=mean(a),mb=mean(b);
  const num=a.reduce((s,x,i)=>s+(x-ma)*(b[i]-mb),0);
  const da=Math.sqrt(a.reduce((s,x)=>s+(x-ma)**2,0)),db=Math.sqrt(b.reduce((s,x)=>s+(x-mb)**2,0));
  return da*db>0?num/(da*db):0;
}
function maxValue(rows,key){return Math.max(...rows.map(r=>r[key]));}
function hexRGB(hex){
  const m=String(hex||'').match(/^#?([0-9a-f]{6})$/i);
  return m?m[1].match(/../g).map(q=>parseInt(q,16)):null;
}
function predictedPatternIntensity(state,xMm,yMm){
  return state.mode==='thin-film-wedge'?wedgeIntensity(xMm,yMm,state).intensity:newtonIntensity(Math.hypot(xMm,yMm),state).intensity;
}
function physicalSamplePoints(state,caseRow){
  if(state.mode==='thin-film-wedge'){
    return [
      ...[-3,-2,-1,0,1,2,3].flatMap(yMm=>[2,4,6,8,9,10,11,12,14,16,18].map(xMm=>({xMm,yMm}))),
      ...[-3,-2,0,2,3].map(yMm=>({xMm:10,yMm}))
    ];
  }
  const r1=newtonFirstDarkMm(state);
  return Array.from({length:121},(_,i)=>({xMm:i*0.025,yMm:0})).concat([
    {xMm:r1,yMm:0},{xMm:0,yMm:0},{xMm:Math.min(4.5,1.5*r1),yMm:0}
  ]);
}
function buildOracle(state,caseRow){
  if(state.mode==='thin-film-wedge'){
    const far=h=>wedgeSpacing(h);
    const spacing=far(state),atDefect=wedgeIntensity(10,0,state);
    const darkOrder=Math.max(1,Math.round(2*state.refractiveIndexN2*wedgeThickness(10,0,state)/(state.wavelengthNm*1e-9)));
    const target=darkContourThickness(darkOrder,state);
    const contours=[-3,-2,-1,0,1,2,3].map(yMm=>({yMm,xMm:wedgeContourX(target,yMm,state)}));
    return {spacingMm:spacing,phaseAtDefectRad:atDefect.phaseRad,centerIntensity:atDefect.intensity,
      defectMode:state.defectMode,midGapMicron:wedgeThickness(10,0,state)*1e6,darkOrder,
      equalThicknessM:target,curvatureContours:contours};
  }
  const darkRadius=newtonFirstDarkMm(state),center=newtonIntensity(0,state);
  return {firstDarkRadiusMm:darkRadius,centerIntensity:center.intensity,
    firstDarkThresholdM:state.wavelengthNm*1e-9/(state.halfWaveLoss?2:4)/state.refractiveIndexN2,
    adjacentClass:{halfWaveLoss:state.halfWaveLoss,centerLabel:state.halfWaveLoss?'dark':'bright'}};
}
function assertStateAndOracle(actual,stock,stage){
  assert.equal(actual.mode,stock.mode,stage+' exact mode remains selected');
  assert.equal(actual.t,0,stage+' static O01 state remains at t=0');
  assert.equal(actual.outerTime,0,stage+' O01 outer time remains zero');
  assert.equal(actual.wavelengthNm,stock.wavelengthNm,stage+' wavelength remains authored');
  assert.equal(actual.refractiveIndexN2,stock.refractiveIndexN2,stage+' film refractive index remains authored');
  assert.equal(actual.halfWaveLoss,stock.halfWaveLoss,stage+' reflected-beam phase branch remains authored');
  if(stock.mode==='thin-film-wedge'){
    assert.equal(actual.defectMode,stock.defectMode,stage+' localized surface defect identity is preserved');
    const expected=wedgeSpacing(actual);
    assert.ok(near(actual.wedgeFringeSpacingMm,expected,1e-8),stage+' ideal far-field fringe spacing follows actual α, λ and n');
    const center=wedgeIntensity(10,0,actual);
    assert.ok(near(actual.centerIntensity,center.intensity,1e-8),stage+' center readout matches independent local optical phase');
    return buildOracle(actual,stock);
  }
  assert.equal(actual.halfWaveLoss,stock.halfWaveLoss,stage+' Newton reflection phase is unchanged');
  const expected=newtonFirstDarkMm(actual);
  assert.ok(near(actual.newtonFirstDarkMm,expected,1e-8),stage+' first positive dark radius follows actual R, λ, n and phase loss');
  const center=newtonIntensity(0,actual);
  assert.ok(near(actual.centerIntensity,center.intensity,1e-8),stage+' center intensity agrees with independent optical phase');
  return buildOracle(actual,stock);
}
async function openHost(host,stock){
  const offline=host==='file';
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:DPR,locale:'zh-CN',
    colorScheme:'dark',offline,serviceWorkers:'block'});
  await installInstrumentation(context);
  try{
    const page=await context.newPage();page.setDefaultTimeout(10000);
    page.on('pageerror',error=>report.pageErrors.push(host+' '+stock.preset+': '+error.message));
    page.on('request',request=>{
      if(/^https?:/i.test(request.url())&&(!site||!request.url().startsWith(site.origin+'/')))
        report.externalRequests.push(host+' '+stock.preset+': '+request.url());
    });
    page.on('response',response=>{
      if(response.status()>=400)report.failedResponses.push(host+' '+stock.preset+': '+response.status()+' '+response.url());
    });
    const url=offline?pathToFileURL(FILE_HTML).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(offline){
      await page.getByTestId('singlefile-shell').waitFor({state:'visible'});
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
      assert.equal(new URL(page.url()).protocol,'file:');
    }else{
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
    }
    await selectStock(page,host,stock.preset);
    await waitState(page,host,{mode:stock.mode,t:0,outerTime:0,halfWaveLoss:stock.halfWaveLoss});
    await settle(page);
    const modality=await page.evaluate(()=>({viewport:{width:innerWidth,height:innerHeight},dpr:devicePixelRatio,onLine:navigator.onLine}));
    assert.deepEqual(modality.viewport,VIEWPORT,'exact bounded O01 test viewport');
    assert.equal(modality.dpr,DPR,'exact O01 test DPR');
    if(offline)assert.equal(modality.onLine,false,'file host is browser-offline during test');
    return {context,page,host,offline,canvasRect:await page.getByTestId(canvasId(host)).boundingBox(),modality};
  }catch(error){await context.close();throw error;}
}
async function screenshot(page,host,stock,phase){
  const name=host+'-'+stock.preset+'-'+phase+'-1280x800.png';
  const bytes=await page.screenshot({path:path.join(OUT,name),animations:'disabled',fullPage:false});
  assert.equal(bytes.readUInt32BE(16),VIEWPORT.width*DPR,'exact screenshot pixel width');
  assert.equal(bytes.readUInt32BE(20),VIEWPORT.height*DPR,'exact screenshot pixel height');
  const item={host,preset:stock.preset,phase,file:name,width:VIEWPORT.width*DPR,height:VIEWPORT.height*DPR,
    bytes:bytes.length,sha256:sha(bytes)};
  report.screenshots.push(item);return item;
}
async function clearTrace(page){
  await page.evaluate(()=>{window.__o01Trace.length=0;window.__o01HandleMarks.length=0;window.__o01TextInk.length=0;});
}
// Candidate points are transformed from actual canvas arc calls recorded at paint time.
// No marker position is hard-coded. The exact live model-local label under trusted hover
// and subsequent same-canvas drag/readback are the interaction oracles.
async function inspectStandaloneNewtonTarget(page,stock){
  const canvas=page.getByTestId('sf-canvas');
  const rect=await canvas.boundingBox();
  assert.ok(rect&&rect.width>100&&rect.height>100,'standalone canvas has measurable actual viewport');
  const state=await readState(page,'file');
  const contract=await captureHostContract(page,'file',stock);
  const expectedLabel='R='+state.lensRadiusR.toFixed(2)+' m';
  const observed=await page.evaluate(({id,handleId,expectedMode,expectedInput,expectedValue,expectedLabel,expectedPreset})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    let targets=null;try{targets=JSON.parse(canvas?.dataset.o01DirectTargets||'null')}catch{}
    let state=null;try{state=JSON.parse(canvas?.dataset.waveOpticsRendered||'null')}catch{}
    const select=document.querySelector('[data-testid="sf-o01-presets"]');
    const apparatus=document.querySelector('[data-testid="sf-layer-apparatus"]');
    const actualRect=canvas?.getBoundingClientRect();
    const handles=Array.isArray(targets?.handles)?targets.handles:[];
    const target=handles.find(h=>h?.id===handleId)??null;
    const layers=Array.isArray(targets?.layers)?targets.layers:[];
    const all=window.__o01ArcCalls.filter(a=>a.canvas===id&&a.r>=4&&a.r<=12);
    const colour=v=>String(v).replace(/\s/g,'').toLowerCase();
    const arcs=[];
    for(const arc of all){
      let paintState=null,paintTargets=null;
      try{paintState=JSON.parse(arc.datasetAtPaint||'null')}catch{}
      const targetRaw=arc.directTargetsAtStroke||arc.directTargetsAtFill||arc.directTargetsAtPaint||null;
      try{paintTargets=JSON.parse(targetRaw||'null')}catch{}
      const paintHandle=Array.isArray(paintTargets?.handles)?paintTargets.handles.find(h=>h?.id===handleId):null;
      if(!paintHandle)continue;
      const targetScreen=paintHandle.screen;
      if(!Number.isFinite(targetScreen?.x)||!Number.isFinite(targetScreen?.y))continue;
      const distance=Math.hypot(arc.css.x-targetScreen.x,arc.css.y-targetScreen.y);
      const fillStyle=arc.fillStyleAtFill??null;
      const strokeStyle=arc.strokeStyleAtStroke??null;
      const lineWidth=arc.lineWidthAtStroke??null;
      const gold=colour(fillStyle)==='#fbbf24'||colour(fillStyle)==='rgb(251,191,36)';
      const white=colour(strokeStyle)==='#ffffff'||colour(strokeStyle)==='rgb(255,255,255)';
      const telemetryAtPaint=Boolean(paintTargets?.mode===expectedMode&&paintTargets?.stateMode===expectedMode&&
        paintTargets?.time===0&&paintTargets?.masked===false&&Array.isArray(paintTargets?.layers)&&
        paintTargets.layers.includes('apparatus'));
      const handleAtPaint=Boolean(paintHandle?.paintEnabled===true&&paintHandle.label===expectedLabel&&
        Number.isFinite(paintHandle.world?.x)&&Number.isFinite(paintHandle.world?.y)&&
        Math.hypot(paintHandle.screen.x-targetScreen.x,paintHandle.screen.y-targetScreen.y)<1e-9);
      const sameCurrentTarget=Boolean(target&&Math.hypot(paintHandle.screen.x-target.screen.x,
        paintHandle.screen.y-target.screen.y)<=.25&&Math.hypot(paintHandle.world.x-target.world.x,
        paintHandle.world.y-target.world.y)<=1e-9);
      arcs.push({distance,arc,paintState,paintTargets,paintHandle,fillStyle,strokeStyle,lineWidth,
        gold,white,telemetryAtPaint,handleAtPaint,sameCurrentTarget});
    }
    arcs.sort((a,b)=>a.distance-b.distance);
    const matched=arcs.filter(x=>x.distance<=.75&&x.gold&&x.white&&x.lineWidth>=1.5&&x.lineWidth<=5&&
      x.telemetryAtPaint&&x.handleAtPaint&&x.sameCurrentTarget&&x.arc.r>=4&&x.arc.r<=20);
    const best=matched[0]??null;
    let pixelPatch={status:'NO_MATCHING_FILLED_AND_STROKED_PAINT_ARC'};
    if(best&&canvas&&actualRect){
      try{
        const ctx=canvas.getContext('2d'),ratioX=canvas.width/Math.max(1,actualRect.width),ratioY=canvas.height/Math.max(1,actualRect.height);
        const tr=best.arc.transform;
        const radiusCssX=best.arc.r*Math.hypot(tr.a,tr.b)/ratioX;
        const radiusCssY=best.arc.r*Math.hypot(tr.c,tr.d)/ratioY;
        const lineCssX=best.lineWidth*Math.hypot(tr.a,tr.b)/ratioX;
        const lineCssY=best.lineWidth*Math.hypot(tr.c,tr.d)/ratioY;
        const cxFloat=target.screen.x*ratioX,cyFloat=target.screen.y*ratioY;
        const cx=Math.round(cxFloat),cy=Math.round(cyFloat);
        const rx=Math.max(2,Math.ceil(Math.max(radiusCssX+lineCssX+2,radiusCssY+lineCssY+2)*ratioX));
        const ry=Math.max(2,Math.ceil(Math.max(radiusCssX+lineCssX+2,radiusCssY+lineCssY+2)*ratioY));
        const left=Math.max(0,cx-rx),top=Math.max(0,cy-ry),right=Math.min(canvas.width-1,cx+rx),bottom=Math.min(canvas.height-1,cy+ry);
        const data=ctx.getImageData(left,top,right-left+1,bottom-top+1).data;
        let goldCorePixels=0,whiteStrokePixels=0,sampledPixels=0;
        for(let py=top;py<=bottom;py++)for(let px=left;px<=right;px++){
          const dxCss=(px+.5-cxFloat)/ratioX,dyCss=(py+.5-cyFloat)/ratioY;
          const radius=Math.hypot(dxCss,dyCss),off=4*((py-top)*(right-left+1)+(px-left));
          const rr=data[off],gg=data[off+1],bb=data[off+2],aa=data[off+3];
          sampledPixels++;
          const gold=aa>240&&rr>=240&&gg>=170&&gg<=215&&bb<=70;
          const white=aa>240&&rr>=242&&gg>=242&&bb>=242;
          const coreRadius=Math.min(radiusCssX-lineCssX/2,radiusCssY-lineCssY/2)-1/Math.max(ratioX,ratioY);
          const outerRadius=Math.max(radiusCssX+lineCssX/2,radiusCssY+lineCssY/2)+1/Math.max(ratioX,ratioY);
          const innerStroke=Math.max(0,Math.min(radiusCssX-lineCssX/2,radiusCssY-lineCssY/2)-1.5/Math.max(ratioX,ratioY));
          if(gold&&radius<=coreRadius)goldCorePixels++;
          if(white&&radius>=innerStroke&&radius<=outerRadius)whiteStrokePixels++;
        }
        pixelPatch={status:'SAMPLED',ratio:{x:ratioX,y:ratioY},centerBacking:{x:cxFloat,y:cyFloat,nearestPixel:{x:cx,y:cy}},
          markerCssRadius:{x:radiusCssX,y:radiusCssY},markerCssLineWidth:{x:lineCssX,y:lineCssY},
          actualFillStyle:best.fillStyle,actualStrokeStyle:best.strokeStyle,
          sampleRectBacking:{left,top,right,bottom},sampledPixels,goldCorePixels,whiteStrokePixels,
          goldCoreVisible:goldCorePixels>0,whiteStrokeVisible:whiteStrokePixels>0,
          visible:goldCorePixels>0&&whiteStrokePixels>0};
      }catch(error){pixelPatch={status:'READ_FAILED',error:String(error?.message??error)};}
    }
    const stateMatches=Boolean(state&&state.mode===expectedMode&&state.t===0&&
      Number.isFinite(state[expectedInput])&&Math.abs(state[expectedInput]-expectedValue)<1e-9);
    const expectedLayerVisible=Boolean(apparatus?.checked)&&layers.includes('apparatus');
    const viewport=targets?.viewport;
    const viewportMeasured=Boolean(Number.isFinite(viewport?.width)&&Number.isFinite(viewport?.height)&&
      Number.isFinite(viewport?.scale)&&Number.isFinite(viewport?.offsetX)&&Number.isFinite(viewport?.offsetY)&&
      actualRect&&Math.abs(viewport.width-actualRect.width)<1&&Math.abs(viewport.height-actualRect.height)<1);
    const telemetryState=Boolean(targets&&targets.mode===expectedMode&&targets.stateMode===expectedMode&&
      targets.time===0&&targets.masked===false);
    const targetMatches=Boolean(target&&target.label===expectedLabel&&target.paintEnabled===true&&
      Number.isFinite(target.world?.x)&&Number.isFinite(target.world?.y)&&
      Number.isFinite(target.screen?.x)&&Number.isFinite(target.screen?.y)&&
      target.screen.x>=0&&target.screen.x<=viewport?.width&&
      target.screen.y>=0&&target.screen.y<=viewport?.height);
    const selectedPreset=select?.value??null;
    const status=selectedPreset===expectedPreset&&stateMatches&&telemetryState&&targetMatches&&expectedLayerVisible&&viewportMeasured&&
      best&&pixelPatch.visible?'TARGET_VISIBLE':'HOLD_TARGET_NOT_PROVEN';
    return {status,selectedPreset,state,stateMatches,telemetryRaw:canvas?.dataset.o01DirectTargets??null,
      telemetry:targets,telemetryState,target,targetMatches,expectedLayerVisible,apparatusChecked:apparatus?.checked??null,
      viewportMeasured,canvasRect:actualRect?{left:actualRect.left,top:actualRect.top,width:actualRect.width,height:actualRect.height}:null,
      backing:canvas?{width:canvas.width,height:canvas.height}:null,
      arcCandidates:arcs.slice(0,20).map(x=>({distance:x.distance,css:x.arc.css,r:x.arc.r,
        fillStyleAtArc:x.arc.fillStyle,fillStyleAtFill:x.fillStyle,
        strokeStyleAtArc:x.arc.strokeStyle,strokeStyleAtStroke:x.strokeStyle,lineWidthAtArc:x.arc.lineWidth,
        lineWidthAtStroke:x.lineWidth,directTargetsAtPaint:x.paintTargets,
        paintStateFromPreviousDataset:x.paintState,telemetryAtPaint:x.telemetryAtPaint,
        handleAtPaint:x.handleAtPaint,sameCurrentTarget:x.sameCurrentTarget})),
      matchedPaintArcs:matched.slice(0,10).map(x=>({distance:x.distance,css:x.arc.css,r:x.arc.r,
        fillStyleAtArc:x.arc.fillStyle,fillStyleAtFill:x.fillStyle,
        strokeStyleAtArc:x.arc.strokeStyle,strokeStyleAtStroke:x.strokeStyle,
        lineWidthAtArc:x.arc.lineWidth,lineWidthAtStroke:x.lineWidth,
        transform:x.arc.transform,directTargetsAtPaint:x.paintTargets,
        paintStateFromPreviousDataset:x.paintState})),
      pixelPatch,rawArcCount:all.length,layerNames:layers,mode:targets?.mode,stateMode:targets?.stateMode,
      time:targets?.time,masked:targets?.masked};
  },{id:'sf-canvas',handleId:stock.handle,expectedMode:stock.mode,expectedPreset:stock.preset,
    expectedInput:stock.input,expectedValue:stock.initial,expectedLabel});
  return {status:observed.status,expectedLabel,contract,targetObservation:observed};
}
async function actualHandlePoint(page,host,stock,targetEvidence){
  assert.equal(host,'file','this audit uses only the disconnected standalone renderer');
  const evidence=targetEvidence??await inspectStandaloneNewtonTarget(page,stock);
  assert.equal(evidence.status,'TARGET_VISIBLE',
    'standalone telemetry target, matching actual marker pixels and exact paint must all be visible: '+evidence.status);
  const id=canvasId(host),canvas=page.getByTestId(id),rect=await canvas.boundingBox();
  const target=evidence.targetObservation.target;
  const local={x:target.screen.x,y:target.screen.y};
  const screen={x:rect.x+local.x,y:rect.y+local.y};
  await page.evaluate(()=>{window.__o01TextInk.length=0;window.__o01HandleProbeAttempts.length=0;});
  await page.mouse.move(screen.x,screen.y);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const labels=await page.evaluate(id=>window.__o01TextInk.filter(q=>q.canvas===id),id);
  const expectedLabel=target.label;
  const expectedState=await readState(page,host);
  const truthfulLabel='R='+expectedState.lensRadiusR.toFixed(2)+' m';
  assert.equal(expectedLabel,truthfulLabel,'telemetry handle label matches actual rendered Newton parameter');
  const exact=labels.find(q=>q.text===truthfulLabel);
  assert.ok(exact,'trusted hover at the measured telemetry/paint target reveals the exact Newton readout');
  const hit=await page.evaluate(({id,x,y})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]'),top=document.elementFromPoint(x,y);
    return {canvasHit:Boolean(canvas&&top&&(top===canvas||canvas.contains(top))),
      target:top?.getAttribute?.('data-testid')||null,
      closest:top?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null};
  },{id,x:screen.x,y:screen.y});
  assert.ok(hit.canvasHit,'measured handle target receives the actual pointer on the standalone canvas');
  const paint=await page.evaluate(id=>window.__o01PaintSnapshot(id),id);
  const trace=await page.evaluate(()=>window.__o01Trace.slice());
  assert.ok(trace.some(e=>e.type==='pointermove'&&e.isTrusted&&e.targetTestId===id),
    'hover is from a real trusted browser pointer event on the standalone canvas');
  const marker=evidence.targetObservation.matchedPaintArcs[0];
  return {x:screen.x,y:screen.y,localX:local.x,localY:local.y,rect,hit,marker,
    hoverLabel:exact,expectedLabel:truthfulLabel,paint,
    paintTraceSha256:sha(JSON.stringify(paint)),candidateAudit:{
      source:'exact standalone data-o01DirectTargets plus CanvasRenderingContext2D arc and actual backing pixels',
      telemetry:evidence.targetObservation.telemetry,target,
      pixelPatch:evidence.targetObservation.pixelPatch,
      matchedPaintArcs:evidence.targetObservation.matchedPaintArcs}};
}
async function pointerDown(page,host,point){
  await clearTrace(page);
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  await page.waitForFunction(id=>window.__o01Trace?.some(e=>e.type==='pointerdown'&&e.targetTestId===id),canvasId(host),{timeout:5000});
  const events=await page.evaluate(()=>window.__o01Trace.slice());
  const down=events.find(e=>e.type==='pointerdown');
  assert.ok(down&&down.isTrusted&&down.pointerType==='mouse','actual trusted browser mouse pointerdown on O01 handle');
  assert.equal(down.targetTestId,canvasId(host),'pointerdown target is correct model canvas');
  await page.waitForFunction(({id,pointerId})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    return Boolean(canvas&&canvas.hasPointerCapture(pointerId));
  },{id:canvasId(host),pointerId:down.pointerId},{timeout:5000});
  return down;
}
async function readVisibleNative(page,host,stock){
  const actual=await readState(page,host);
  assertStateAndOracle(actual,stock,'actual painted web/file state');
  const input=await readInput(page,host,stock.input);
  assert.ok(near(input,actual[stock.input],1e-9),'actual parameter control and painted readout agree');
  return {actual,input};
}
async function applyWedgeHandle(page,host,stock,point,rect){
  const down=await pointerDown(page,host,point);
  const initial=await readState(page,host);
  const alpha0=initial.wedgeAngleDeg,world0=.78+900*Math.tan(rad(alpha0));
  let probe=null,probeOffset=null,probeWorld=null;
  for(const offset of [4,8,12,16]){
    const localY=point.localY-offset;
    await page.mouse.move(point.x,rect.y+localY,{steps:1});
    await settle(page);
    const alpha=await readInput(page,host,'wedgeAngleDeg');
    if(alpha>alpha0+1e-12&&alpha<.03-1e-12){
      probe={alpha,localY};probeOffset=offset;probeWorld=.78+900*Math.tan(rad(alpha));break;
    }
  }
  assert.ok(probe,'real model pointer probe must produce an unsaturated positive α readback');
  const pixelsPerWorld=-(probe.localY-point.localY)/(probeWorld-world0);
  assert.ok(Number.isFinite(pixelsPerWorld)&&pixelsPerWorld>5,'measured painted-handle camera scale is finite');
  const targetWorld=.78+900*Math.tan(rad(stock.target));
  const targetLocalY=point.localY-pixelsPerWorld*(targetWorld-world0);
  assert.ok(targetLocalY>0&&targetLocalY<rect.height,'requested α target remains in the canvas');
  await page.mouse.move(point.x,rect.y+targetLocalY,{steps:2});
  await waitInput(page,host,'wedgeAngleDeg',stock.target);
  const final=await readVisibleNative(page,host,stock);
  const trace=await page.evaluate(()=>window.__o01Trace.slice());
  const moves=trace.filter(e=>e.type==='pointermove'&&e.pointerId===down.pointerId);
  assert.ok(moves.length>=2&&moves.every(e=>e.isTrusted),'target and calibration are trusted pointer moves on the captured same pointer');
  assert.ok(moves.every(e=>e.targetTestId===canvasId(host)),'captured direct-handle movements remain delivered to the model canvas');
  return {down,probeOffset,probe,measuredPixelsPerWorld:pixelsPerWorld,targetLocalY,
    targetWorld,finalInput:final.input,finalState:final.actual,moves};
}
function sagForRadius(radiusM){
  return sphereSagAtRadius(.0025,radiusM);
}
async function applyNewtonHandle(page,host,stock,point,rect){
  const down=await pointerDown(page,host,point);
  const initial=await readState(page,host);
  const r0=initial.lensRadiusR,sag0=sagForRadius(r0),world0=.78+22000*sag0;
  const traceSteps=[];
  let reached=false;
  for(const offset of [4,8,12,16,20,24,28,32,40,48]){
    const localY=point.localY-offset;
    if(localY<2)break;
    await page.mouse.move(point.x,rect.y+localY,{steps:1});
    await settle(page);
    const radius=await readInput(page,host,'lensRadiusR');
    traceSteps.push({offset,localY,radius});
    if(near(radius,stock.target,1e-9)){reached=true;break;}
  }
  assert.ok(reached,'trusted native handle drag reaches the valid 0.50 m minimum-radius boundary');
  const final=await readVisibleNative(page,host,stock);
  const trace=await page.evaluate(()=>window.__o01Trace.slice());
  const moves=trace.filter(e=>e.type==='pointermove'&&e.pointerId===down.pointerId);
  assert.ok(moves.length>0&&moves.every(e=>e.isTrusted),'Newton curvature edit comes from the actual captured pointer');
  assert.ok(moves.every(e=>e.targetTestId===canvasId(host)),'Newton handle drag remains same-pointer captured by canvas');
  return {down,initialRadius:r0,initialSagM:sag0,initialWorldY:world0,steps:traceSteps,
    finalInput:final.input,finalState:final.actual,moves};
}
function buildPhysicalPoints(state){
  if(state.mode==='thin-film-wedge'){
    return [
      ...[-3,-2,-1,0,1,2,3].flatMap(yMm=>[2,4,6,8,9,10,11,12,14,16,18].map(xMm=>({xMm,yMm}))),
      ...[-3,-2,0,2,3].map(yMm=>({xMm:10,yMm}))
    ];
  }
  const r1=newtonFirstDarkMm(state);
  return Array.from({length:151},(_,i)=>({xMm:i*.02,yMm:0})).concat([
    {xMm:r1,yMm:0},{xMm:0,yMm:0},{xMm:Math.min(4.5,1.5*r1),yMm:0}
  ]);
}
function mapPhysicalToPixels(state,meta,points){
  const max=state.mode==='thin-film-wedge'?20:Math.min(5,state.lensRadiusR*100);
  return points.map(point=>state.mode==='thin-film-wedge'?{
    x:(point.xMm/20)*meta.width,y:((point.yMm+4)/8)*meta.height
  }:{
    x:((point.xMm+max)/(2*max))*meta.width,y:((point.yMm+max)/(2*max))*meta.height
  });
}
function newtonPixelCell(state,meta,px,py){
  const max=Math.min(5,state.lensRadiusR*100),dxMm=2*max/meta.width,dyMm=2*max/meta.height;
  const xCenterMm=-max+(px+.5)*dxMm,yCenterMm=-max+(py+.5)*dyMm,rMm=Math.hypot(xCenterMm,yCenterMm);
  const rM=rMm*1e-3,R=state.lensRadiusR,lambda=state.wavelengthNm*1e-9,den=Math.sqrt((R-rM)*(R+rM));
  const gx=4*Math.PI*state.refractiveIndexN2*xCenterMm*1e-6/(lambda*den);
  const gy=4*Math.PI*state.refractiveIndexN2*yCenterMm*1e-6/(lambda*den);
  const intensityPhaseStepRad=Math.hypot(gx*dxMm,gy*dyMm);
  return {px,py,xCenterMm,yCenterMm,rMm,dxMm,dyMm,
    intensityPhaseStepRad,intensityCyclesPerPixel:intensityPhaseStepRad/(2*Math.PI),
    boundsMm:{left:xCenterMm-dxMm/2,right:xCenterMm+dxMm/2,top:yCenterMm-dyMm/2,bottom:yCenterMm+dyMm/2}};
}
function integrateNewtonPixelAperture(state,cell,order=16){
  let sum=0;
  for(let j=0;j<order;j++)for(let i=0;i<order;i++){
    const x=cell.boundsMm.left+(i+.5)*cell.dxMm/order;
    const y=cell.boundsMm.top+(j+.5)*cell.dyMm/order;
    sum+=newtonIntensity(Math.hypot(x,y),state).intensity;
  }
  return sum/(order*order);
}
function buildResolvedNewtonLine(state,meta){
  const row=Math.floor(meta.height/2),first=Math.floor(meta.width/2),max=Math.min(5,state.lensRadiusR*100);
  const cells=[];let firstUnderResolved=null;
  for(let px=first;px<meta.width;px++){
    const cell=newtonPixelCell(state,meta,px,row);
    if(cell.rMm>max)break;
    if(cell.intensityCyclesPerPixel>.24){firstUnderResolved=cell;break;}
    cells.push(cell);
  }
  return {row,firstPixel:first,maxRadiusMm:max,criterionCyclesPerPixel:.24,
    criterion:'independent sampling bound: no more than 0.24 intensity cycles per measured pixel (over 4.16 pixels per fringe)',
    apertureOrder:16,cells,firstUnderResolved};
}
function newtonIntensityPhaseRad(rMm,state){
  const r=Math.abs(rMm)*1e-3,R=state.lensRadiusR;
  const h=r*r/(R+Math.sqrt((R-r)*(R+r)));
  return 2*Math.PI*state.refractiveIndexN2*h/(state.wavelengthNm*1e-9);
}
function newtonRadiusAtIntensityCycle(cycle,state){
  const h=cycle*(state.wavelengthNm*1e-9)/(2*state.refractiveIndexN2);
  return 1e3*Math.sqrt(Math.max(0,h*(2*state.lensRadiusR-h)));
}
function buildResolvedNewtonCloud(state,meta){
  const max=Math.min(5,state.lensRadiusR*100),dxMm=2*max/meta.width,dyMm=2*max/meta.height;
  const sectorCount=12,angles=Array.from({length:sectorCount},(_,i)=>i*2*Math.PI/sectorCount);
  const fractions=[.125,.375,.625,.875],scanStep=Math.min(dxMm,dyMm)/2;
  const windows=angles.map((angle,sector)=>{
    let lastResolved=null,firstUnderResolved=null,priorKey='';
    for(let radiusMm=0;radiusMm<max;radiusMm+=scanStep){
      const x=radiusMm*Math.cos(angle),y=radiusMm*Math.sin(angle);
      const px=Math.floor((x+max)/(2*max)*meta.width);
      const py=Math.floor((y+max)/(2*max)*meta.height);
      if(px<0||px>=meta.width||py<0||py>=meta.height)break;
      const key=px+':'+py;if(key===priorKey)continue;priorKey=key;
      const cell=newtonPixelCell(state,meta,px,py);
      if(cell.rMm>max||cell.intensityCyclesPerPixel>.24){
        firstUnderResolved={...cell,requestedRadiusMm:radiusMm,azimuthRad:angle,sector};break;
      }
      lastResolved={...cell,requestedRadiusMm:radiusMm,azimuthRad:angle,sector};
    }
    const resolvedCycles=lastResolved?newtonIntensityPhaseRad(lastResolved.rMm,state)/Math.PI:0;
    return {sector,azimuthRad:angle,lastResolved,firstUnderResolved,resolvedIntensityCycles:resolvedCycles};
  });
  const seen=new Set(),samples=[],rejected={outsideResolvedWindow:0,overFrequency:0,duplicatePixel:0};
  for(const window of windows){
    if(!window.lastResolved)continue;
    const fullCycles=window.resolvedIntensityCycles;
    for(let order=0;order<Math.ceil(fullCycles);order++)for(const fraction of fractions){
      const targetCycle=order+fraction;
      if(targetCycle>=fullCycles)continue;
      const targetRadiusMm=newtonRadiusAtIntensityCycle(targetCycle,state);
      if(targetRadiusMm>window.lastResolved.rMm){rejected.outsideResolvedWindow++;continue;}
      const x=targetRadiusMm*Math.cos(window.azimuthRad),y=targetRadiusMm*Math.sin(window.azimuthRad);
      const px=Math.floor((x+max)/(2*max)*meta.width),py=Math.floor((y+max)/(2*max)*meta.height);
      if(px<0||px>=meta.width||py<0||py>=meta.height){rejected.outsideResolvedWindow++;continue;}
      const cell=newtonPixelCell(state,meta,px,py);
      if(cell.rMm>max||cell.intensityCyclesPerPixel>.24){rejected.overFrequency++;continue;}
      const key=px+':'+py;
      if(seen.has(key)){rejected.duplicatePixel++;continue;}
      seen.add(key);
      samples.push({...cell,stratum:{sector:window.sector,azimuthRad:window.azimuthRad,
        targetIntensityCycle:targetCycle,cycleOrder:order,phaseFraction:fraction,
        targetRadiusMm,targetPhaseRad:targetCycle*Math.PI},
        actualAzimuthRad:Math.atan2(cell.yCenterMm,cell.xCenterMm),
        actualIntensityCycle:newtonIntensityPhaseRad(cell.rMm,state)/Math.PI});
    }
  }
  const maxResolvedIntensityCycles=Math.max(0,...windows.map(w=>w.resolvedIntensityCycles));
  return {schema:'physforge-o01-resolved-newton-2d-strata-v1',
    strategy:'non-overlapping measured raster cells sampled by independent intensity-phase strata and 12 azimuth sectors',
    raster:{width:meta.width,height:meta.height,physicalExtentMm:{minX:-max,maxX:max,minY:-max,maxY:max},
      pixelFootprintMm:{dx:dxMm,dy:dyMm}},
    criteria:{maxIntensityCyclesPerPixel:.24,minimumIndependentCells:32,minimumCorrelation:.90,
      resolvedDefinition:'local exact-sphere intensity phase gradient across the rectangular pixel diagonal divided by 2π'},
    phaseSampling:{cycleDefinition:'Newton field phase / π because sin²/cos² intensity repeats every π',
      fractionsWithinEachIntensityCycle:fractions,
      resolvedIntensityCyclesByAzimuth:windows.map(w=>({sector:w.sector,azimuthRad:w.azimuthRad,
        resolvedIntensityCycles:w.resolvedIntensityCycles,lastResolvedCell:w.lastResolved,
        firstUnderResolvedCell:w.firstUnderResolved})),
      maximumResolvedIntensityCycles:maxResolvedIntensityCycles},
    angularSectorCount:sectorCount,uniquePixelCount:samples.length,
    nonoverlapInvariant:'each retained (px,py) appears exactly once; one pixel is one disjoint rectangular physical aperture',
    rejected,windows,samples};
}
async function patternSnapshot(page,host,state,stock){
  const id=canvasId(host),points=buildPhysicalPoints(state);
  const meta=await page.evaluate(id=>window.__o01PatternMeta(id),id);
  assert.ok(meta&&meta.width>=32&&meta.height>=32,'actual painted interference raster is available for sampling');
  const fixedPixels=mapPhysicalToPixels(state,meta,points);
  const line=state.mode==='newtons-rings'?buildResolvedNewtonLine(state,meta):null;
  const cloud=state.mode==='newtons-rings'?buildResolvedNewtonCloud(state,meta):null;
  const lineBoundaryCells=line?.firstUnderResolved?[line.firstUnderResolved]:[];
  const cloudBoundaryCells=cloud?.windows.flatMap(w=>w.firstUnderResolved?[w.firstUnderResolved]:[])??[];
  const linePixels=line?line.cells.concat(lineBoundaryCells).map(c=>({x:c.px+.1,y:c.py+.1})):[];
  const cloudPixels=cloud?cloud.samples.map(c=>({x:c.px+.1,y:c.py+.1})):[];
  const cloudBoundaryPixels=cloudBoundaryCells.map(c=>({x:c.px+.1,y:c.py+.1}));
  const allPixels=fixedPixels.concat(linePixels,cloudPixels,cloudBoundaryPixels);
  const raw=await page.evaluate(({id,pixels})=>window.__o01ReadPattern(id,pixels),{id,pixels:allPixels});
  assert.ok(raw&&raw.width===meta.width&&raw.height===meta.height&&raw.points.length===allPixels.length,
    'actual source-raster pixels returned for every requested cell');
  const fixedStart=0,lineStart=fixedStart+fixedPixels.length,cloudStart=lineStart+linePixels.length,
    cloudBoundaryStart=cloudStart+cloudPixels.length;
  const fixedRaw=raw.points.slice(fixedStart,lineStart);
  const lineRaw=raw.points.slice(lineStart,cloudStart);
  const cloudRaw=raw.points.slice(cloudStart,cloudBoundaryStart);
  const cloudBoundaryRaw=raw.points.slice(cloudBoundaryStart);
  assert.ok(fixedRaw.every(p=>p.rgba?.length===4&&p.rgba[3]===255&&Number.isFinite(p.brightness)),
    'fixed-point diagnostics read actual opaque raster values');
  if(line)assert.ok(lineRaw.slice(0,line.cells.length).every(p=>p.rgba?.[3]===255&&Number.isFinite(p.brightness)),
    'all resolved 1-D diagnostic cells are actual opaque raster pixels');
  if(cloud)assert.ok(cloudRaw.length===cloud.samples.length&&
    cloudRaw.every(p=>p.rgba?.[3]===255&&Number.isFinite(p.brightness)),
    'each retained 2-D cell is a measured opaque raster pixel');
  const fixed=points.map((point,i)=>{
    const pixel=fixedRaw[i];
    const max=state.mode==='thin-film-wedge'?20:Math.min(5,state.lensRadiusR*100);
    const center=state.mode==='thin-film-wedge'
      ?{xMm:(pixel?.px+.5)*20/meta.width,yMm:-4+(pixel?.py+.5)*8/meta.height}
      :{xMm:-max+(pixel?.px+.5)*2*max/meta.width,yMm:-max+(pixel?.py+.5)*2*max/meta.height};
    return {...point,...pixel,pixelCenterMm:center};
  });
  let newtonPixelEvidence=null;
  if(line&&cloud){
    const lineSamples=line.cells.map((cell,i)=>({...cell,rgba:lineRaw[i]?.rgba??null,
      brightness:lineRaw[i]?.brightness??null,
      apertureMean:integrateNewtonPixelAperture(state,cell,line.apertureOrder)}));
    const lineBoundaryRaw=line.firstUnderResolved?lineRaw[line.cells.length]:null;
    const cloudSamples=cloud.samples.map((cell,i)=>({...cell,rgba:cloudRaw[i]?.rgba??null,
      brightness:cloudRaw[i]?.brightness??null,
      apertureMean:integrateNewtonPixelAperture(state,cell,16)}));
    const cloudBoundaryIndex=new Map();
    let bidx=0;
    for(const w of cloud.windows){
      if(w.firstUnderResolved)cloudBoundaryIndex.set(w.sector,cloudBoundaryRaw[bidx++]);
    }
    const cloudWindows=cloud.windows.map(w=>({...w,
      firstUnderResolved:w.firstUnderResolved?{...w.firstUnderResolved,
        rgba:cloudBoundaryIndex.get(w.sector)?.rgba??null,
        brightness:cloudBoundaryIndex.get(w.sector)?.brightness??null}:null}));
    const trace={schema:'physforge-o01-independent-newton-2d-aperture-v1',
      host,preset:stock?.preset??null,
      state:{mode:state.mode,wavelengthNm:state.wavelengthNm,refractiveIndexN2:state.refractiveIndexN2,
        lensRadiusR:state.lensRadiusR,halfWaveLoss:state.halfWaveLoss},
      raster:cloud.raster,
      method:{kind:'independent uniform midpoint integration of exact spherical-sag two-beam intensity over each actual non-overlapping source-raster pixel footprint',
        quadratureOrder:16,rendererDisplayStatisticsReused:false,
        rendererHelpersReused:[],selection:'four intensity-phase fractions per resolved intensity cycle across twelve actual azimuth sectors',
        lineDiagnosticCriterion:line.criterion,
        strictSamplingCriterion:cloud.criteria,
        fullRasterRead:'single source ImageData snapshot; every reported (px,py) maps to the exact measured source pixel'},
      strict2d:{schema:cloud.schema,strategy:cloud.strategy,raster:cloud.raster,
        criteria:cloud.criteria,phaseSampling:cloud.phaseSampling,angularSectorCount:cloud.angularSectorCount,
        uniquePixelCount:cloud.uniquePixelCount,nonoverlapInvariant:cloud.nonoverlapInvariant,
        rejected:cloud.rejected,windows:cloudWindows},
      samples:cloudSamples,
      radialLineDiagnostic:{row:line.row,pixelCount:line.cells.length,
        firstUnderResolved:line.firstUnderResolved?{...line.firstUnderResolved,
          rgba:lineBoundaryRaw?.rgba??null,brightness:lineBoundaryRaw?.brightness??null}:null,
        samples:lineSamples,
        note:line.cells.length<32?'Diagnostic only: insufficient 1-D sample count; strict profile uses independent 2-D cells.':'Diagnostic only: reported separately from strict 2-D profile.'}};
    newtonPixelEvidence={...trace,traceSha256:sha(JSON.stringify(trace))};
  }
  const rawPixelTrace={schema:'physforge-o01-raw-pixel-sample-v1',host,preset:stock?.preset??null,
    state:{mode:state.mode,wavelengthNm:state.wavelengthNm,refractiveIndexN2:state.refractiveIndexN2,
      lensRadiusR:state.lensRadiusR,halfWaveLoss:state.halfWaveLoss},
    raster:meta,samples:fixed.map(p=>({requested:{xMm:p.xMm,yMm:p.yMm},pixel:{px:p.px,py:p.py},
      pixelCenterMm:p.pixelCenterMm,rgba:p.rgba,brightness:p.brightness}))};
  return {host,preset:stock?.preset??null,meta,points:fixed,newtonPixelEvidence,
    rawPixelTraceSha256:sha(JSON.stringify(rawPixelTrace)),rawPixelSampleCount:fixed.length};
}
function checkPattern(state,pattern,label){
  if(state.mode==='newtons-rings'){
    const evidence=pattern.newtonPixelEvidence,rows=evidence?.samples??[];
    const predicted=rows.map(p=>p.apertureMean),observed=rows.map(p=>p.brightness);
    const fixed=pattern.points.filter(p=>Number.isFinite(p.brightness)&&
      Number.isFinite(p.pixelCenterMm?.xMm)&&Number.isFinite(p.pixelCenterMm?.yMm));
    const fixedObserved=fixed.map(p=>p.brightness);
    const requestedLocus=correlation(fixed.map(p=>predictedPatternIntensity(state,p.xMm,p.yMm)),fixedObserved);
    const actualPixelCenterLocus=correlation(fixed.map(p=>
      predictedPatternIntensity(state,p.pixelCenterMm.xMm,p.pixelCenterMm.yMm)),fixedObserved);
    const maxRequestToCenterOffsetMm=fixed.length?Math.max(...fixed.map(p=>
      Math.hypot(p.xMm-p.pixelCenterMm.xMm,p.yMm-p.pixelCenterMm.yMm))):null;
    const perAzimuth=evidence?.strict2d?.windows?.map(window=>{
      const group=rows.filter(p=>p.stratum.sector===window.sector),a=group.map(p=>p.apertureMean),b=group.map(p=>p.brightness);
      return {sector:window.sector,azimuthRad:window.azimuthRad,samples:group.length,
        correlation:group.length>=2?correlation(a,b):null,
        resolvedIntensityCycles:window.resolvedIntensityCycles};
    })??[];
    const maximumCycles=evidence?.strict2d?.phaseSampling?.maximumResolvedIntensityCycles??0;
    const perRadialBand=Array.from({length:8},(_,band)=>{
      const group=rows.filter(p=>Math.min(7,Math.floor(p.actualIntensityCycle/Math.max(maximumCycles,1e-12)*8))===band);
      const a=group.map(p=>p.apertureMean),b=group.map(p=>p.brightness);
      return {band,cycleRange:[maximumCycles*band/8,maximumCycles*(band+1)/8],samples:group.length,
        correlation:group.length>=2?correlation(a,b):null};
    });
    const lineRows=evidence?.radialLineDiagnostic?.samples??[];
    const lineA=lineRows.map(p=>p.apertureMean),lineB=lineRows.map(p=>p.brightness);
    return {model:'Newton rings independent 2-D pixel-aperture physical oracle',
      correlation:correlation(predicted,observed),samples:rows.length,patternSize:pattern.meta,
      sampleCriterion:{minimumIndependentCells:32,actualIndependentCells:rows.length,nonOverlapping:true,
        allSamplesOpaqueActualPixels:rows.every(p=>p.rgba?.[3]===255)},
      maxIntensityCyclesPerPixel:Math.max(...rows.map(p=>p.intensityCyclesPerPixel)),
      resolvedIntensityCyclesMax:maximumCycles,
      resolvedRadiusMm:[Math.min(...rows.map(p=>p.rMm)),Math.max(...rows.map(p=>p.rMm))],
      quadratureOrder:16,traceSha256:evidence?.traceSha256,
      azimuthLocusCorrelations:perAzimuth,radialBandLocusCorrelations:perRadialBand,
      radialLineDiagnostic:{samples:lineRows.length,correlation:lineRows.length>=2?correlation(lineA,lineB):null,
        meets32SampleGate:lineRows.length>=32,usedForStrictGate:false},
      rasterLocusDiagnostic:{kind:'diagnostic only; strict gate uses 2-D aperture means, never a requested-point or point-center substitute',
        requestedPhysicalPointCorrelation:requestedLocus,measuredPixelCenterPointCorrelation:actualPixelCenterLocus,
        maxRequestedToActualPixelCenterOffsetMm:maxRequestToCenterOffsetMm,
        rawPointTraceSha256:pattern.rawPixelTraceSha256}};
  }
  const predicted=pattern.points.map(p=>predictedPatternIntensity(state,p.xMm,p.yMm));
  const observed=pattern.points.map(p=>p.brightness);
  const fit=correlation(predicted,observed);
  return {model:'independent wedge point-intensity profile',
    correlation:fit,samples:pattern.points.length,patternSize:pattern.meta,
    rawPixelTraceSha256:pattern.rawPixelTraceSha256,
    brightnessRange:[Math.min(...observed),Math.max(...observed)]};
}
function assertPatternCorrelation(profile,label){
  assert.ok(profile.samples>=32,label+' has at least 32 independent raster samples');
  assert.ok(profile.correlation>.90,label+' painted physical profile tracks the independent oracle; corr='+profile.correlation.toFixed(4));
}

function distinctRasterDelta(a,b){
  const av=a.points.map(p=>p.brightness),bv=b.points.map(p=>p.brightness);
  const sameLength=av.length===bv.length;
  const max=Math.max(...av,...bv,1);
  const meanAbs=sameLength&&av.length?av.reduce((s,v,i)=>s+Math.abs(v-bv[i]),0)/av.length/max:NaN;
  return {sameLength,normalizedMeanAbsolutePixelDelta:meanAbs,points:av.length,
    requiredThreshold:.04,passesThreshold:sameLength&&Number.isFinite(meanAbs)&&meanAbs>.04};
}
function assertDeltaPhysics(before,after,stock){
  assert.equal(before.mode,stock.mode);assert.equal(after.mode,stock.mode);
  if(stock.mode==='thin-film-wedge'){
    const a=wedgeSpacing(before),b=wedgeSpacing(after);
    assert.ok(near(before.wedgeFringeSpacingMm,a,1e-8));assert.ok(near(after.wedgeFringeSpacingMm,b,1e-8));
    assert.ok(near(before.wedgeAngleDeg,stock.initial,1e-9)&&near(after.wedgeAngleDeg,stock.target,1e-9));
    assert.notEqual(before.defectMode,undefined);assert.equal(after.defectMode,stock.defectMode);
    const local0=wedgeIntensity(10,0,before),local1=wedgeIntensity(10,0,after);
    assert.ok(Math.abs(local1.phaseRad-local0.phaseRad)>.1,'actual angle edit materially changes local thin-film phase');
    assert.ok(Math.abs(b-a)>1e-3,'fringe spacing changes materially');
    const order=Math.max(1,Math.round(2*after.refractiveIndexN2*wedgeThickness(10,0,after)/(after.wavelengthNm*1e-9)));
    const level=darkContourThickness(order,after);
    const contour=([-3,-2,-1,0,1,2,3]).map(y=>({yMm:y,xBefore:wedgeContourX(level,y,before),xAfter:wedgeContourX(level,y,after)}));
    return {spacingBeforeMm:a,spacingAfterMm:b,localPhaseBeforeRad:local0.phaseRad,localPhaseAfterRad:local1.phaseRad,
      localIntensityBefore:local0.intensity,localIntensityAfter:local1.intensity,contourOrder:order,contours:contour};
  }
  const r0=newtonFirstDarkMm(before),r1=newtonFirstDarkMm(after);
  assert.ok(near(before.newtonFirstDarkMm,r0,1e-8)&&near(after.newtonFirstDarkMm,r1,1e-8));
  assert.ok(near(before.lensRadiusR,stock.initial,1e-9)&&near(after.lensRadiusR,stock.target,1e-9));
  assert.ok(r1<r0&&Math.abs(r0-r1)>.1,'first dark-ring radius shifts with R, not just a label');
  assert.equal(before.halfWaveLoss,stock.halfWaveLoss);assert.equal(after.halfWaveLoss,stock.halfWaveLoss);
  return {firstDarkBeforeMm:r0,firstDarkAfterMm:r1,centerIntensityBefore:newtonIntensity(0,before).intensity,
    centerIntensityAfter:newtonIntensity(0,after).intensity,phaseBranch:stock.halfWaveLoss?'half-wave loss / center dark':'zero relative loss / center bright'};
}
async function captureHostContract(page,host,stock){
  const id=canvasId(host);
  const snapshot=await page.evaluate(({id,presetId,host})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    const rect=canvas?.getBoundingClientRect();
    let rendered=null,directTargets=null;
    const renderedRaw=canvas?.dataset.waveOpticsRendered??null;
    const directTargetsRaw=canvas?.dataset.o01DirectTargets??null;
    try{rendered=JSON.parse(renderedRaw||'null')}catch{}
    try{directTargets=JSON.parse(directTargetsRaw||'null')}catch{}
    const select=document.querySelector('[data-testid="'+presetId+'"]');
    const layers=[...document.querySelectorAll('input[type="checkbox"][data-testid^="sf-layer-"]')]
      .map(input=>({testId:input.dataset.testid,checked:input.checked,disabled:input.disabled}));
    const maskText=[...document.querySelectorAll('button')].find(button=>
      button.textContent?.includes('POE 预测阶段 · 点击揭晓观察'));
    const contextMenu=[...document.querySelectorAll('button')].find(button=>button.textContent?.includes('POE 遮罩'));
    const all=window.__o01ArcCalls.filter(a=>a.canvas===id);
    const byPaintState={};
    for(const a of all){
      let stateKey='unparsed';try{const q=JSON.parse(a.datasetAtPaint||'null');stateKey=q?.mode??'null'}catch{}
      byPaintState[stateKey]=(byPaintState[stateKey]||0)+1;
    }
    const parsedAtPaint=all.slice(-40).map(a=>{
      let directAtArc=null,directAtFill=null,directAtStroke=null;
      try{directAtArc=JSON.parse(a.directTargetsAtPaint||'null')}catch{}
      try{directAtFill=JSON.parse(a.directTargetsAtFill||'null')}catch{}
      try{directAtStroke=JSON.parse(a.directTargetsAtStroke||'null')}catch{}
      return {css:a.css,r:a.r,fillStyleAtArc:a.fillStyle,fillStyleAtFill:a.fillStyleAtFill??null,
        strokeStyleAtArc:a.strokeStyle,strokeStyleAtStroke:a.strokeStyleAtStroke??null,
        lineWidthAtArc:a.lineWidth,lineWidthAtFill:a.lineWidthAtFill??null,lineWidthAtStroke:a.lineWidthAtStroke??null,
        transform:a.transform,datasetAtArc:a.datasetAtPaint,datasetAtFill:a.datasetAtFill??null,
        datasetAtStroke:a.datasetAtStroke??null,directTargetsAtArc:directAtArc,
        directTargetsAtFill:directAtFill,directTargetsAtStroke:directAtStroke};
    });
    return {host,protocol:location.protocol,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
      selectedPreset:select?.value??null,rendered,renderedRaw,renderedKeys:rendered?Object.keys(rendered):[],
      directTargets,directTargetsRaw,
      canvas:rect?{rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},
        backing:{width:canvas.width,height:canvas.height},client:{width:canvas.clientWidth,height:canvas.clientHeight}}:null,
      requiredApparatusLayer:layers.find(layer=>layer.testId==='sf-layer-apparatus')??null,
      layers,poeMaskOverlayVisible:!!maskText,
      poeMaskControlText:contextMenu?.textContent?.trim()??null,
      playPause:{disabled:document.querySelector('[data-testid="sf-play-pause"]')?.disabled??null,
        text:document.querySelector('[data-testid="sf-play-pause"]')?.textContent?.trim()??null},
      rawArcCallCount:all.length,arcCallsByPaintMode:byPaintState,recentDirectPaintArcs:parsedAtPaint,
      rawPaint:window.__o01PaintSnapshot(id)};
  },{id,presetId:presetId(host),host});
  snapshot.contractExpectations={mode:stock.mode,t:0,requiredVisibleLayer:'apparatus',
    physicalInput:stock.input,initialValue:stock.initial,handleId:stock.handle};
  return snapshot;
}
async function probeStandaloneNewtonLayerRefresh(page,stock){
  if(stock.mode!=='newtons-rings')return {status:'NOT_APPLICABLE'};
  const layer=page.getByTestId('sf-layer-apparatus');
  if(await layer.count()!==1)return {status:'NO_APPARATUS_LAYER_CONTROL'};
  const initialChecked=await layer.isChecked();
  const initial=await captureHostContract(page,'file',stock);
  const summarize=async(label)=>page.evaluate(({id,key,value,label})=>{
    const rows=window.__o01ArcCalls.filter(a=>a.canvas===id);
    const current=rows.filter(a=>{
      try{
        const raw=a.directTargetsAtStroke||a.directTargetsAtFill||a.directTargetsAtPaint||'null';
        const p=JSON.parse(raw),handle=p?.handles?.find(h=>h?.id==='newton-curvature');
        return p?.mode==='newtons-rings'&&p?.stateMode==='newtons-rings'&&p?.time===0&&
          p?.masked===false&&p?.layers?.includes('apparatus')&&handle?.paintEnabled===true&&
          handle?.label==='R='+Number(value).toFixed(2)+' m';
      }catch{return false}
    });
    let targets=null;try{targets=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.o01DirectTargets||'null')}catch{}
    return {label,rawArcCount:rows.length,currentNewtonStockArcCount:current.length,
      currentNewtonStockArcs:current.slice(-40).map(a=>({r:a.r,
        fillStyleAtArc:a.fillStyle,fillStyleAtFill:a.fillStyleAtFill??null,
        strokeStyleAtArc:a.strokeStyle,strokeStyleAtStroke:a.strokeStyleAtStroke??null,
        lineWidthAtArc:a.lineWidth,lineWidthAtStroke:a.lineWidthAtStroke??null,css:a.css,transform:a.transform,
        datasetAtArc:a.datasetAtPaint,datasetAtFill:a.datasetAtFill??null,datasetAtStroke:a.datasetAtStroke??null,
        directTargetsAtArc:a.directTargetsAtPaint,directTargetsAtFill:a.directTargetsAtFill??null,
        directTargetsAtStroke:a.directTargetsAtStroke??null})),directTargets:targets};
  },{id:canvasId('file'),key:stock.input,value:stock.initial,label});
  const beforeToggle=await summarize('before-layer-refresh');
  if(initialChecked){
    await layer.uncheck();
    await page.waitForFunction(()=>document.querySelector('[data-testid="sf-layer-apparatus"]')?.checked===false);
    await settle(page);
  }
  await layer.check();
  await page.waitForFunction(()=>document.querySelector('[data-testid="sf-layer-apparatus"]')?.checked===true);
  await settle(page);
  const afterToggle=await summarize('after-apparatus-layer-enabled');
  const afterContract=await captureHostContract(page,'file',stock);
  const afterTargetEvidence=await inspectStandaloneNewtonTarget(page,stock);
  let hoverRefresh={status:'NO_EXACT_HOVER_HANDLE_AFTER_LAYER_REFRESH',
    reason:'telemetry target, visible marker pixel, or exact paint contract remains unproven',
    targetEvidence:afterTargetEvidence};
  if(afterTargetEvidence.status==='TARGET_VISIBLE'){
    try{
      const point=await actualHandlePoint(page,'file',stock,afterTargetEvidence);
      hoverRefresh={status:'PAINTED_AFTER_LAYER_REFRESH',screen:{x:point.x,y:point.y},
        local:{x:point.localX,y:point.localY},label:point.hoverLabel,paintTraceSha256:point.paintTraceSha256,
        candidateAudit:point.candidateAudit};
    }catch(error){hoverRefresh={status:'NO_EXACT_HOVER_HANDLE_AFTER_LAYER_REFRESH',
      error:String(error?.message??error),targetEvidence:afterTargetEvidence};}
  }
  return {status:hoverRefresh.status==='PAINTED_AFTER_LAYER_REFRESH'?'LAYER_REFRESH_REQUIRED_OR_REPAINTED':'NO_LAYER_REFRESH_RECOVERY',
    initialApparatusVisible:initialChecked,beforeToggle,afterToggle,initial,afterContract,afterTargetEvidence,hoverRefresh};
}
async function runCase(host,stock){
  const row={host,preset:stock.preset,mode:stock.mode,expectedGeometry:stock.handle,status:'RUNNING',
    viewport:VIEWPORT,dpr:DPR,images:[],nativeInputs:[],patterns:[]};
  report.cases.push(row);
  let context,page;
  try{
    ({context,page}=await openHost(host,stock));
    const state0=await readState(page,host);
    assert.equal(state0.mode,stock.mode,'preset resolves to exact O01 optical mode');
    assert.equal(state0.t,0);assert.equal(state0.outerTime,0);
    assert.equal(state0[stock.input],stock.initial,'stock authored input is exact');
    assert.equal(state0.wavelengthNm,stock.wavelengthNm);assert.equal(state0.refractiveIndexN2,stock.refractiveIndexN2);
    assert.equal(state0.halfWaveLoss,stock.halfWaveLoss);
    if(stock.defectMode)assert.equal(state0.defectMode,stock.defectMode);
    assert.ok(near(await readInput(page,host,stock.input),stock.initial,1e-9),'native parameter input matches selected stock');
    const oracle0=assertStateAndOracle(state0,stock,'stock');
    await settle(page);
    const beforeImage=await screenshot(page,host,stock,'before-direct');
    const beforePattern=await patternSnapshot(page,host,state0,stock);
    const beforeFit=checkPattern(state0,beforePattern,'before '+host+'/'+stock.preset);
    row.images.push(beforeImage);
    row.before={state:state0,oracle:oracle0,paintedProfile:beforeFit,pattern:beforePattern,screenshot:beforeImage};
    // Persist the actual physical/raster observations first; a failing gate must not erase them.
    assertPatternCorrelation(beforeFit,'before '+host+'/'+stock.preset);
    row.hostContractBeforeHandle=await captureHostContract(page,host,stock);
    row.directTargetEvidence=await inspectStandaloneNewtonTarget(page,stock);
    assert.equal(row.directTargetEvidence.status,'TARGET_VISIBLE',
      'standalone direct target must be visible in telemetry, painted arc and backing pixels before pointer input');
    const point=await actualHandlePoint(page,host,stock,row.directTargetEvidence);
    row.actualHandle={id:stock.handle,screen:{x:point.x,y:point.y},local:{x:point.localX,y:point.localY},
      hit:point.hit,hoverLabel:point.hoverLabel,marker:point.marker,paint:point.paint,
      paintTraceSha256:point.paintTraceSha256,candidateAudit:point.candidateAudit};
    row.pointer={};
    const rect=point.rect;
    const edit=stock.mode==='thin-film-wedge'
      ?await applyWedgeHandle(page,host,stock,point,rect)
      :await applyNewtonHandle(page,host,stock,point,rect);
    row.pointer.edit=edit;
    await settle(page);
    // Close the trusted gesture before profile assertions so a failed oracle does not
    // leave its capture lifecycle absent from the saved report.
    await page.mouse.up();
    const pointerTrace=await page.evaluate(()=>window.__o01Trace.slice());
    const pointerId=edit.down.pointerId;
    const finalUp=pointerTrace.find(e=>e.type==='pointerup'&&e.pointerId===pointerId);
    const finalLost=pointerTrace.find(e=>e.type==='lostpointercapture'&&e.pointerId===pointerId);
    row.pointer.release={up:finalUp??null,lost:finalLost??null,trace:pointerTrace};
    const after=await readState(page,host);
    row.postPointerState=after;
    row.postPointerInput=await readInput(page,host,stock.input);
    let afterOracle=null,afterOracleFailure=null;
    try{afterOracle=assertStateAndOracle(after,stock,'post-pointer-edit');}
    catch(error){afterOracleFailure=String(error?.stack??error);}
    const afterImage=await screenshot(page,host,stock,'after-direct');
    row.images.push(afterImage);
    const afterPattern=await patternSnapshot(page,host,after,stock);
    const afterFit=checkPattern(after,afterPattern,'after '+host+'/'+stock.preset);
    const pixelDelta=distinctRasterDelta(beforePattern,afterPattern);
    let deltaPhysics=null,deltaPhysicsFailure=null;
    try{deltaPhysics=assertDeltaPhysics(state0,after,stock);}
    catch(error){deltaPhysicsFailure=String(error?.stack??error);}
    row.after={state:after,oracle:afterOracle,oracleFailure:afterOracleFailure,
      paintedProfile:afterFit,pattern:afterPattern,pixelDelta,screenshot:afterImage,
      deltaPhysics,deltaPhysicsFailure};
    // Keep the exact original gates. Failure is reported only after raw state, PNG,
    // pointer events, and aperture samples have been made durable in report.json.
    assert.ok(finalUp&&finalUp.isTrusted,'trusted pointerup closes the direct manipulation');
    assert.ok(finalLost,'same pointer releases canvas capture');
    assert.equal(finalUp.targetTestId,canvasId(host),'pointerup remains on actual model canvas');
    assert.ok(!afterOracleFailure,'post-pointer optical state/readout oracle: '+afterOracleFailure);
    assert.ok(!deltaPhysicsFailure,'before/after physical geometry oracle: '+deltaPhysicsFailure);
    assertPatternCorrelation(afterFit,'after '+host+'/'+stock.preset);
    assert.ok(pixelDelta.sameLength,'before/after pattern sample count is identical');
    assert.ok(pixelDelta.passesThreshold,'real model-local G edit changes the painted raster by >4% normalized; delta='+
      pixelDelta.normalizedMeanAbsolutePixelDelta);
    // Reset and reselect are separate: reset preserves authored inputs; exact stock reselection restores authored baseline.
    const reset=host==='web'?page.getByTestId('btn-reset'):page.getByRole('button',{name:'复位',exact:true}).first();
    await reset.click();
    await waitState(page,host,{mode:stock.mode,[stock.input]:stock.target,t:0});
    assert.ok(near(await readInput(page,host,stock.input),stock.target,1e-9),'simulation reset preserves directly edited parameter');
    await selectStock(page,host,stock.preset);
    await waitState(page,host,{mode:stock.mode,[stock.input]:stock.initial,t:0});
    assert.ok(near(await readInput(page,host,stock.input),stock.initial,1e-9),'reselecting exact stock restores original geometry');
    row.resetAndReselect={status:'PASS',resetValue:stock.target,reselectedValue:stock.initial};
    row.status='PASS_SCOPED';
  }catch(error){
    const unresolvedTarget=row.directTargetEvidence&&row.directTargetEvidence.status!=='TARGET_VISIBLE'&&!row.pointer;
    row.status=unresolvedTarget?'HOLD':'FAIL';
    if(unresolvedTarget)row.holdReason='The file-origin Newton target was not proven eligible, painted in actual pixels, and hoverable before pointer input; no guessed coordinate was used.';
    row.error=String(error?.stack??error);
    try{if(page&&context){
      row.failureState=await readState(page,host);
      row.failureHostContract=await captureHostContract(page,host,stock);
      row.failureInput=await readInput(page,host,stock.input);
      const id=canvasId(host);
      row.failurePaint=row.failureHostContract.rawPaint;
      row.failurePaintTraceSha256=sha(JSON.stringify(row.failurePaint));
      row.handleProbeAttempts=await page.evaluate(()=>window.__o01HandleProbeAttempts.slice());
      row.failurePointerTrace=await page.evaluate(()=>window.__o01Trace.slice());
      row.failureScreenshot=await screenshot(page,host,stock,'HOLD');
      if(stock.mode==='newtons-rings'&&row.failureState){
        try{
          row.failurePattern=await patternSnapshot(page,host,row.failureState,stock);
          row.failurePatternProfile=checkPattern(row.failureState,row.failurePattern,'failure '+host+'/'+stock.preset);
        }catch(profileError){row.failurePatternError=String(profileError?.stack??profileError);}
      }
      if(host==='file'&&stock.mode==='newtons-rings'){
        try{
          row.fileLayerRefreshDiagnostic=await probeStandaloneNewtonLayerRefresh(page,stock);
          row.fileLayerRefreshScreenshot=await screenshot(page,host,stock,'HOLD-after-layer-refresh');
          row.afterLayerRefreshPaint=await page.evaluate(id=>window.__o01PaintSnapshot(id),id);
          row.afterLayerRefreshPaintTraceSha256=sha(JSON.stringify(row.afterLayerRefreshPaint));
        }catch(refreshError){row.fileLayerRefreshDiagnostic={status:'DIAGNOSTIC_ERROR',error:String(refreshError?.stack??refreshError)};}
      }
    }}catch(captureError){row.failureCaptureError=String(captureError?.stack??captureError);}
  }finally{
    if(context)await context.close();
  }
  return row;
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  const provenance=verifySource();
  report.source=provenance.head;report.controlBlobs=provenance.blobs;report.buildProvenance=provenance.webBuild;
  report.fileFixture=provenance.fileFixture;
  if(provenance.webBuild.status==='UNSTAMPED')
    report.holds.push('No web build provenance stamp found; the runner checkout SHA is pinned but product dist source is not independently stamped.');
  browser=await launchBrowser();
  for(const host of ['file'])for(const stock of CASES){
    if(stock.mode!=='newtons-rings')continue;
    await runCase(host,stock);
  }
  if(report.pageErrors.length||report.externalRequests.length||report.failedResponses.length){
    for(const error of report.pageErrors)report.cases.push({status:'FAIL',error});
    for(const error of report.externalRequests)report.cases.push({status:'FAIL',error});
    for(const error of report.failedResponses)report.cases.push({status:'FAIL',error});
  }
  const failures=report.cases.filter(item=>item.status==='FAIL');
  const holds=report.cases.filter(item=>item.status==='HOLD');
  report.status=failures.length?'OPEN_WITH_FAILURES':holds.length?'OPEN_WITH_HOLDS':'PASS_SCOPED';
  if(failures.length)throw new Error('O01 file-only Newton audit has failing rows; inspect exact source, raw traces, and before/after images.');
  if(holds.length)throw new Error('O01 file-only Newton audit remains HOLD; standalone target eligibility or actual pixels/hover have not been proven.');
}catch(error){
  if(report.status!=='OPEN_WITH_HOLDS')report.status='FAIL';
  report.error=String(error?.stack??error);throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}