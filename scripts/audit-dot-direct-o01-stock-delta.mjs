// O01 scoped direct-delta audit for four previously unclosed, benign classroom presets.
// Reuses existing flat-wedge proof; no old zero-angle, grating, or flat-contact cases are selected.
// Trusted page.mouse PointerEvents operate actual painted model-local handles; no DOM-synthetic events.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASE_SHA='3caeaaa36008b650e9e2984d21e2fd114940468c';
const SCRIPT_PATH='scripts/audit-dot-direct-o01-stock-delta.mjs';
const MODEL='optics-wave-interference';
const VIEWPORT={width:1280,height:800};
const DPR=1;
const FILE_HTML=path.resolve(process.env.PHYSFORGE_O01_FILE_HTML||'artifacts/o01-wedge-real-file/optics-wave-interference.html');
const OUT=path.resolve('artifacts/o01-stock-direct-delta');
const CONTROL_BLOBS={
  'simulations/optics-wave-interference/plugin.ts':'60d3cbe238cd336c21b6539e1249313f91f1e6fb',
  'simulations/optics-wave-interference/engine.ts':'d367b362ea9024128a56a06e35942a9fe539c27a',
  'simulations/optics-wave-interference/presets.ts':'c5eff48375cfe37128e4cceb4176df68e4c65ee6'
};
const CASES=[
  {preset:'air-wedge-concave-defect',mode:'thin-film-wedge',defectMode:'pit',halfWaveLoss:true,
   input:'wedgeAngleDeg',initial:.012,target:.016,wavelengthNm:532,refractiveIndexN2:1.0,handle:'wedge-angle'},
  {preset:'wedge-convex-defect',mode:'thin-film-wedge',defectMode:'bump',halfWaveLoss:true,
   input:'wedgeAngleDeg',initial:.012,target:.016,wavelengthNm:589,refractiveIndexN2:1.0,handle:'wedge-angle'},
  {preset:'newtons-rings-standard',mode:'newtons-rings',halfWaveLoss:true,
   input:'lensRadiusR',initial:2.0,target:.5,wavelengthNm:589,refractiveIndexN2:1.0,handle:'newton-curvature'},
  {preset:'newton-bright-center',mode:'newtons-rings',halfWaveLoss:false,
   input:'lensRadiusR',initial:2.0,target:.5,wavelengthNm:589,refractiveIndexN2:1.0,handle:'newton-curvature'}
];
const report={
  scope:'O01 four named stock direct-geometry deltas only; real trusted pointer input in web and disconnected file hosts, 1280x800 CSS DPR1',
  sourceBase:BASE_SHA,source:null,controlBlobs:null,webBuild:null,fileFixture:null,
  reused:[
    'Prior R127 flat air-wedge web/file proof is reused and not selected again.',
    'Prior static wedge optical-profile and Newton phase/layout evidence are reused; this run is only direct-input delta for four named stocks.'
  ],
  exclusions:['No air-wedge-flat-fringes rerun.','No wedge-zero-angle, single-slit/grating, dense-outer-ring, old zero-angle formula, or camera/display audit.'],
  holds:[
    'This scoped audit is not full O01 A-G qualification or V4 signoff.',
    'Touchscreen hardware and physical display hardware are NOT_RUN; this audit uses trusted browser mouse PointerEvents.',
    'Exact source/build and disconnected file fixture hashes are reported; a file fixture source stamp is NOT independently asserted by this script.'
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
  assert.equal(git(['merge-base',BASE_SHA,head]),BASE_SHA,'runner checkout must descend from exact R127');
  const changed=git(['diff','--name-only',BASE_SHA,head]).split('\n').filter(Boolean);
  assert.ok(changed.every(file=>file===SCRIPT_PATH),'only this O01 audit script may differ from R127');
  const blobs={};
  for(const [file,want] of Object.entries(CONTROL_BLOBS)){
    blobs[file]=git(['rev-parse',BASE_SHA+':'+file]);
    assert.equal(blobs[file],want,'pinned O01 model source contract changed: '+file);
  }
  const stampPath=path.resolve('apps/web/dist/t02-build-provenance.json');
  let webBuild={status:'UNSTAMPED'};
  if(fs.existsSync(stampPath)){
    const stamp=JSON.parse(fs.readFileSync(stampPath,'utf8'));
    assert.ok(typeof stamp.source==='string'&&stamp.source.length>=40,'web build provenance must contain source SHA');
    assert.equal(git(['merge-base',BASE_SHA,stamp.source]),BASE_SHA,'built web must descend from exact R127');
    const builtChanges=git(['diff','--name-only',BASE_SHA,stamp.source]).split('\n').filter(Boolean);
    assert.ok(builtChanges.every(file=>file===SCRIPT_PATH),'web product build may differ from R127 only by this audit script');
    webBuild={status:'VERIFIED',...stamp};
  }
  const bytes=fs.readFileSync(FILE_HTML);
  assert.ok(bytes.length>0&&bytes.length<3*1024*1024,'expected bounded exact O01 standalone fixture');
  return {head,blobs,webBuild,fileFixture:{
    path:path.relative(process.cwd(),FILE_HTML),bytes:bytes.length,sha256:sha(bytes),
    source:'UNSTAMPED_BY_THIS_SCRIPT'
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
async function waitState(page,host,test){
  await page.waitForFunction(({id,test})=>{
    const state=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.waveOpticsRendered||'null');
    return Boolean(state&&test(state));
  },{id:canvasId(host),test},{timeout:12000});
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
    const trace=[];
    const marks=[];
    const texts=[];
    const patterns=new WeakMap();
    window.__o01Trace=trace;window.__o01HandleMarks=marks;window.__o01TextInk=texts;
    const cvColor=value=>String(value).replace(/\s/g,'').toLowerCase();
    const arc=CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc=function(x,y,r,start,end,...rest){
      if(isO01(this.canvas)){
        const fill=cvColor(this.fillStyle),stroke=cvColor(this.strokeStyle);
        if((fill==='#fbbf24'||fill==='rgb(251,191,36)')&&
           (stroke==='#ffffff'||stroke==='rgb(255,255,255)')&&r>=4&&r<=20&&this.lineWidth>=1.5&&this.lineWidth<=5){
          marks.push({canvas:this.canvas.dataset.testid,x,y,r,fill:this.fillStyle,stroke:this.strokeStyle,
            lineWidth:this.lineWidth,width:this.canvas.width,height:this.canvas.height,time:performance.now()});
          if(marks.length>3000)marks.splice(0,1500);
        }
      }
      return arc.call(this,x,y,r,start,end,...rest);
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
    window.__o01ReadPattern=(id,points)=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]'),image=canvas&&patterns.get(canvas);
      if(!image)return null;
      const ctx=image.getContext('2d');
      return {width:image.width,height:image.height,points:points.map(({x,y})=>{
        const px=Math.max(0,Math.min(image.width-1,Math.floor(x)));
        const py=Math.max(0,Math.min(image.height-1,Math.floor(y)));
        const d=ctx.getImageData(px,py,1,1).data;
        return {px,py,rgba:Array.from(d),brightness:Math.max(d[0],d[1],d[2])};
      })};
    };
    for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel']){
      window.addEventListener(type,event=>{
        const canvas=document.querySelector('[data-testid="'+(event.target?.dataset?.testid||'')+'"]');
        const testId=event.target?.dataset?.testid||event.target?.closest?.('[data-testid]')?.getAttribute('data-testid')||null;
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
    await waitState(page,host,s=>s.mode===stock.mode&&s.t===0&&s.outerTime===0&&s.halfWaveLoss===stock.halfWaveLoss);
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
async function actualHandlePoint(page,host,stock){
  const id=canvasId(host);
  await page.evaluate(()=>{window.__o01HandleMarks.length=0;window.__o01TextInk.length=0;});
  await page.waitForFunction(id=>window.__o01HandleMarks?.some(m=>m.canvas===id),id,{timeout:10000});
  const marks=await page.evaluate(id=>window.__o01HandleMarks.filter(m=>m.canvas===id),id);
  assert.ok(marks.length>0,'pinned O01 direct marker geometry is visibly painted');
  const rect=await page.getByTestId(id).boundingBox();
  assert.ok(rect&&rect.width>100&&rect.height>100,'painted O01 canvas has measurable viewport');
  const last=marks.at(-1);
  const point={x:rect.x+last.x,y:rect.y+last.y,localX:last.x,localY:last.y,marker:last,rect};
  const hit=await page.evaluate(({id,x,y})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]'),top=document.elementFromPoint(x,y);
    return {canvasHit:Boolean(canvas&&top&&(top===canvas||canvas.contains(top))),
      target:top?.getAttribute?.('data-testid')||null,closest:top?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null};
  },{id,x:point.x,y:point.y});
  assert.ok(hit.canvasHit,'candidate model-local direct marker must hit the actual canvas');
  await page.mouse.move(point.x,point.y);
  const prefix=stock.mode==='thin-film-wedge'?'α=':'R=';
  await page.waitForFunction(({id,prefix})=>window.__o01TextInk?.some(q=>q.canvas===id&&q.text.startsWith(prefix)),
    {id,prefix},{timeout:6000});
  const labels=await page.evaluate(id=>window.__o01TextInk.filter(q=>q.canvas===id),id);
  assert.ok(labels.some(q=>q.text.startsWith(prefix)),'hover on the actual painted marker reveals its authored local control label');
  return {...point,hit,hoverLabel:labels.at(-1)};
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
async function patternSnapshot(page,host,state){
  const id=canvasId(host),points=buildPhysicalPoints(state);
  const meta=await page.evaluate(id=>window.__o01PatternMeta(id),id);
  assert.ok(meta&&meta.width>=32&&meta.height>=32,'actual painted interference raster is available for sampling');
  const pixels=mapPhysicalToPixels(state,meta,points);
  const raw=await page.evaluate(({id,pixels})=>window.__o01ReadPattern(id,pixels),{id,pixels});
  assert.ok(raw&&raw.points.length===points.length&&raw.points.every(p=>p.rgba[3]===255),
    'actual opaque O01 pattern pixels were sampled from the model-local raster');
  return {meta,points:points.map((point,i)=>({...point,...raw.points[i]}))};
}
function checkPattern(state,pattern,label){
  const predicted=pattern.points.map(p=>predictedPatternIntensity(state,p.xMm,p.yMm));
  const observed=pattern.points.map(p=>p.brightness);
  const fit=correlation(predicted,observed);
  assert.ok(fit>.90,label+' painted physical profile tracks independent wave-phase pattern; corr='+fit.toFixed(4));
  return {correlation:fit,samples:pattern.points.length,patternSize:pattern.meta,
    brightnessRange:[Math.min(...observed),Math.max(...observed)]};
}
function distinctRasterDelta(a,b){
  const av=a.points.map(p=>p.brightness),bv=b.points.map(p=>p.brightness);
  assert.equal(av.length,bv.length,'before/after pattern sample count');
  const max=Math.max(...av,...bv,1),meanAbs=av.reduce((s,v,i)=>s+Math.abs(v-bv[i]),0)/av.length/max;
  assert.ok(meanAbs>.04,'real model-local G edit must change the painted interference raster measurably; delta='+meanAbs.toFixed(4));
  return {normalizedMeanAbsolutePixelDelta:meanAbs,points:av.length};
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
async function runCase(host,stock){
  const row={host,preset:stock.preset,mode:stock.mode,expectedGeometry:stock.handle,status:'RUNNING',
    viewport:VIEWPORT,dpr:DPR,images:[],nativeInputs:[],patterns:[]};
  report.cases.push(row);
  let context,page,cdp;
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
    const beforePattern=await patternSnapshot(page,host,state0);
    const beforeFit=checkPattern(state0,beforePattern,'before '+host+'/'+stock.preset);
    row.images.push(beforeImage);
    row.before={state:state0,oracle:oracle0,paintedProfile:beforeFit,pattern:beforePattern};
    const point=await actualHandlePoint(page,host,stock);
    row.actualHandle={id:stock.handle,screen:{x:point.x,y:point.y},local:{x:point.localX,y:point.localY},
      hit:point.hit,hoverLabel:point.hoverLabel,marker:point.marker};
    row.pointer={};
    const rect=point.rect;
    const edit=stock.mode==='thin-film-wedge'
      ?await applyWedgeHandle(page,host,stock,point,rect)
      :await applyNewtonHandle(page,host,stock,point,rect);
    row.pointer.edit=edit;
    await settle(page);
    const after=await readState(page,host);
    const afterOracle=assertStateAndOracle(after,stock,'post-pointer-edit');
    assertDeltaPhysics(state0,after,stock);
    const afterPattern=await patternSnapshot(page,host,after);
    const afterFit=checkPattern(after,afterPattern,'after '+host+'/'+stock.preset);
    const pixelDelta=distinctRasterDelta(beforePattern,afterPattern);
    const afterImage=await screenshot(page,host,stock,'after-direct');
    row.images.push(afterImage);
    row.after={state:after,oracle:afterOracle,paintedProfile:afterFit,pattern:afterPattern,pixelDelta};
    const trace=await page.evaluate(()=>window.__o01Trace.slice());
    const pointerId=edit.down.pointerId;
    const up=trace.find(e=>e.type==='pointerup'&&e.pointerId===pointerId);
    const lost=trace.find(e=>e.type==='lostpointercapture'&&e.pointerId===pointerId);
    // pointerup/lost are finalized below by releasing while this exact pointer is still held.
    if(!up){
      await page.mouse.up();
      await page.waitForFunction(id=>window.__o01Trace?.some(e=>e.type==='pointerup'&&e.pointerId===id),pointerId,{timeout:5000});
    }
    const fullTrace=await page.evaluate(()=>window.__o01Trace.slice());
    const finalUp=fullTrace.find(e=>e.type==='pointerup'&&e.pointerId===pointerId);
    const finalLost=fullTrace.find(e=>e.type==='lostpointercapture'&&e.pointerId===pointerId);
    assert.ok(finalUp&&finalUp.isTrusted,'trusted pointerup closes the direct manipulation');
    assert.ok(finalLost,'same pointer releases canvas capture');
    assert.equal(finalUp.targetTestId,canvasId(host),'pointerup remains on actual model canvas');
    row.pointer.release={up:finalUp,lost:finalLost};
    // Reset and reselect are separate: reset preserves authored inputs; exact stock reselection restores authored baseline.
    const reset=host==='web'?page.getByTestId('btn-reset'):page.getByRole('button',{name:'复位',exact:true}).first();
    await reset.click();
    await waitState(page,host,s=>s.mode===stock.mode&&s[stock.input]===stock.target&&s.t===0);
    assert.ok(near(await readInput(page,host,stock.input),stock.target,1e-9),'simulation reset preserves the directly edited parameter');
    await selectStock(page,host,stock.preset);
    await waitState(page,host,s=>s.mode===stock.mode&&s[stock.input]===stock.initial&&s.t===0);
    assert.ok(near(await readInput(page,host,stock.input),stock.initial,1e-9),'reselecting exact stock restores original geometry');
    row.resetAndReselect={status:'PASS',resetValue:stock.target,reselectedValue:stock.initial};
    row.status='PASS_SCOPED';
  }catch(error){
    row.status='FAIL';row.error=String(error?.stack??error);
    try{if(page&&context)await page.screenshot({path:path.join(OUT,host+'-'+stock.preset+'-HOLD.png')});}catch{}
    try{
      if(page&&stock.mode==='thin-film-wedge'){
        const run=await readState(page,host);
        row.failureState=run;
      }
    }catch{}
  }finally{
    if(context)await context.close();
  }
  return row;
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  const provenance=verifySource();
  report.source=provenance.head;report.controlBlobs=provenance.blobs;report.webBuild=provenance.webBuild;
  report.fileFixture=provenance.fileFixture;
  if(provenance.webBuild.status==='UNSTAMPED')
    report.holds.push('No web build provenance stamp found; the runner checkout SHA is pinned but product dist source is not independently stamped.');
  browser=await launchBrowser();site=await startDistServer();
  for(const host of ['web','file'])for(const stock of CASES)await runCase(host,stock);
  if(report.pageErrors.length||report.externalRequests.length||report.failedResponses.length){
    for(const error of report.pageErrors)report.cases.push({status:'FAIL',error});
    for(const error of report.externalRequests)report.cases.push({status:'FAIL',error});
    for(const error of report.failedResponses)report.cases.push({status:'FAIL',error});
  }
  const failures=report.cases.filter(item=>item.status==='FAIL');
  report.status=failures.length?'OPEN_WITH_FAILURES':'PASS_SCOPED';
  if(failures.length)throw new Error('O01 direct-delta harness has failing rows; inspect exact source, raw traces, and before/after images.');
}catch(error){
  report.status='FAIL';report.error=String(error?.stack??error);throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}