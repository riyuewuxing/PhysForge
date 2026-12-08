// O01 scoped unresolved-stock grating direct-scalar audit (Web + disconnected SingleFile).
// The slit/aperture drawing is proportional, not metric; this script never invents a geometric drag.
// It exercises only the authored apparatus-local numeric controls, then checks exact Fraunhofer
// observables and independently samples the actual painted profile at measured canvas pixels.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const PRODUCT_BASE_SHA='28d03271a79b3edd198361aec127405d38c3dc76';
const MODEL='optics-wave-interference';
const BRANCH='cloud/v4-direct-dot-o01-grating-r188';
const VIEWPORT={width:1440,height:900};
const FILE_HTML=path.resolve(process.env.PHYSFORGE_O01_FILE_HTML||'artifacts/direct-offline-html/optics-wave-interference.html');
const OUT=path.resolve('artifacts/o01-grating-direct-delta');
const CONTROL_BLOBS={
  'simulations/optics-wave-interference/plugin.ts':'60d3cbe238cd336c21b6539e1249313f91f1e6fb',
  'simulations/optics-wave-interference/engine.ts':'d367b362ea9024128a56a06e35942a9fe539c27a',
  'simulations/optics-wave-interference/presets.ts':'c5eff48375cfe37128e4cceb4176df68e4c65ee6',
  'simulations/optics-wave-interference/sceneGeometry.ts':'ba3c79811da75305088087c0ca8ec9897683646f',
  'apps/singlefile-exporter/src/SingleFileApp.tsx':'0d922dd57ac6244d0af5134a6bf4ee2dcce1eff1',
  'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
  'apps/web/src/components/DirectScalarControls.tsx':'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'packages/sim-sdk/src/visualKit.ts':'fd2964fd757e77b2473f167a4df79a81a3540832'
};
const STOCKS=[
  {preset:'grating-missing-order-3',name:'d/a=3 missing orders',
   initial:{wavelengthNm:633,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:6},
   plan:'measure N=6 to N=4 visible profile delta; change a=4→6 μm to make d/a=2 and check actual missing second order'},
  {preset:'grating-single-slit',name:'N=1 single slit',
   initial:{wavelengthNm:589,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:1},
   plan:'measure profile after a=4→8 μm and N=1→2; verify d field appears only in multi-slit mode'},
  {preset:'grating-overlap-invalid',name:'overlap boundary d<a',
   // The authored preset omits wavelengthNm; plugin default is 589 nm.
   initial:{wavelengthNm:589,slitWidthMicron:8,gratingPitchMicron:4,slitCountN:6},
   plan:'retain invalid a=8,d=4 at authored default λ=589 nm; direct edit d=8 reaches valid equality; a=8.5 returns to invalid without coercion'}
];
const report={
  scope:'Only the three unresolved O01 grating stocks listed below; real Web and disconnected file-origin inputs and output profile. The previously passing rational-ratio stock is reused, not rerun. This is not full O01 A–G qualification.',
  reusedEvidence:[{preset:'grating-rational-missing',status:'PASS_SCOPED_CANDIDATE',runId:48069002933,artifactId:16171321643,
    verifiedCoverage:'Web and disconnected file hosts; two scalar edits and three screenshots per host (from the exact R197 raw receipt).',
    reusedWithoutReplay:true}],
  branch:BRANCH,productBase:PRODUCT_BASE_SHA,source:null,controlBlobs:null,webBuild:null,fileFixture:null,
  authoredContract:{groupId:'o01-grating-inputs',anchorWorld:{x:-2.05,y:2.18},requiredLayer:'apparatus',
    keys:['wavelengthNm','slitWidthMicron','slitCountN','gratingPitchMicron when slitCountN>1'],
    geometry:'The apparatus drawing is explicitly proportional rather than metric; no fictitious slit-size or pitch drag is attempted.',
    output:'The plotted intensity curve is measured from the actual canvas backing pixels and compared against independent Fraunhofer equations.',
    stockIds:STOCKS.map(s=>s.preset)},
  physicalContracts:{
    validDomain:'For N>1: d ≥ a; d<a is invalid and must not silently alter either entered dimension. Equality d=a is the exact valid boundary used by this model.',
    orderDomain:'kmax=floor(d/λ), with λ converted to micrometres; only positive integer orders k≤kmax are physically propagating in this 1-D far-field model.',
    missingOrder:'An order k is suppressed only when the single-slit zero a·sinθ=mλ coincides with grating maximum d·sinθ=kλ; equivalently k·a/d is a positive integer.',
    intensity:'I/I0=sinc²(πa q/λ)·[sinc(Nγ)/sinc(γ)]², γ=πd q/λ, with the multi-slit factor evaluated in its stable periodic form; N=1 reduces to the single-slit envelope.'},
  exclusions:['No Newton/wedge row is rerun.','grating-rational-missing is preserved from its verified R197 receipt and is not replayed.',
    'No geometric drag is invented for proportional slit graphics.','No product, shared UI, workflow, ledger, or formal admission change.',
    'No Actions, private runner, local device, or hardware claim.'],
  cases:[],images:[],externalRequests:[],pageErrors:[],failedResponses:[],rowFailures:[],hostFailures:[],hostDiagnostics:[],status:'NOT_RUN'
};
const canvasId=host=>host==='file'?'sf-canvas':'simulation-canvas';
const presetId=host=>host==='file'?'sf-o01-presets':'preset-select';
const inspectorId=(host,key)=>(host==='file'?'sf-param-':'param-slider-')+key;
const directTrigger='direct-scalar-o01-grating-inputs';
const close=(a,b,tol=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
let browser=null,site=null,fatal=null;

function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim();}
function sha(bytes){return createHash('sha256').update(bytes).digest('hex');}
function validateProductSource(){
  const head=git(['rev-parse','HEAD']);
  const exact=process.env.GITHUB_SHA||process.env.PHYSFORGE_AUDIT_SOURCE_SHA;
  assert.ok(/^[0-9a-f]{40}$/.test(exact||''),'exact public candidate checkout SHA is required');
  assert.equal(head,exact,'runtime checkout is the exact isolated audit candidate');
  const blobs={};
  for(const [file,want] of Object.entries(CONTROL_BLOBS)){
    blobs[file]=git(['rev-parse','HEAD:'+file]);
    assert.equal(blobs[file],want,'pinned O01 physical/host contract changed: '+file);
  }
  const plugin=fs.readFileSync('simulations/optics-wave-interference/plugin.ts','utf8');
  assert.ok(plugin.includes("id:'o01-grating-inputs'"),'authored grating scalar group is present');
  assert.ok(plugin.includes("keys:['wavelengthNm','slitWidthMicron','slitCountN',...(params.slitCountN>1?['gratingPitchMicron']:[])]"),
    'group exposes wavelength, slit width and discrete N; d is included only for multiple slits');
  assert.ok(plugin.includes('A single-slit/grating picture is explicitly proportional, not metric;'),
    'no proportional schematic dimension is presented as a draggable metric size');
  const stamp=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  assert.equal(stamp.source,head,'Web artifact provenance pins the candidate source');
  const bytes=fs.readFileSync(FILE_HTML),digest=sha(bytes);
  assert.ok(bytes.length>0&&bytes.length<3*1024*1024,'standalone file remains within the export size bound');
  assert.equal(stamp.o01OfflineSha256,digest,'standalone O01 file SHA matches exact build provenance');
  report.authoredContract.pluginBlob=blobs['simulations/optics-wave-interference/plugin.ts'];
  report.authoredContract.sourceEvidence={
    directScalarGroupKeys:'wavelengthNm, slitWidthMicron, slitCountN; gratingPitchMicron iff slitCountN>1',
    gratingGetControlHandles:'returns [] for the single-slit/grating mode because the pictured apertures are proportional, not metric',
    groupPosition:'(-2.05, 2.18) world units; requires the visible apparatus layer',
    directScalarInputType:'schema-constrained numeric fields; slitCountN has integer step 1'
  };
  return {head,blobs,stamp,file:{path:path.relative(process.cwd(),FILE_HTML),bytes:bytes.length,sha256:digest,source:head}};
}
function lamUm(p){return p.wavelengthNm*1e-3;}
function sinc(z){return z===0?1:Math.sin(z)/z;}
function valid(p){return Number.isFinite(p.wavelengthNm)&&p.wavelengthNm>0&&Number.isFinite(p.slitWidthMicron)&&p.slitWidthMicron>0&&
  Number.isInteger(p.slitCountN)&&p.slitCountN>=1&&(p.slitCountN===1||
  (Number.isFinite(p.gratingPitchMicron)&&p.gratingPitchMicron>=p.slitWidthMicron));}
function profileMax(p){
  const l=lamUm(p),broad=p.slitWidthMicron>12||p.gratingPitchMicron>30;
  return Math.min(1,Math.max(broad?.005:.25,2.2*l/p.slitWidthMicron,broad&&p.slitCountN>1?2*l/p.gratingPitchMicron:0));
}
function opticalIntensity(q,p){
  if(!valid(p)||!Number.isFinite(q)||Math.abs(q)>1)return undefined;
  const l=lamUm(p),beta=Math.PI*p.slitWidthMicron*q/l,envelope=sinc(beta)**2;
  if(p.slitCountN===1)return envelope;
  const gamma=Math.PI*p.gratingPitchMicron*q/l;
  const reduced=gamma-Math.round(gamma/Math.PI)*Math.PI;
  return envelope*(sinc(p.slitCountN*reduced)/sinc(reduced))**2;
}
function gratingOracle(p){
  const ok=valid(p),ratio=p.gratingPitchMicron/p.slitWidthMicron;
  if(!ok)return {valid:false,ratio:null,maxOrder:null,missingOrders:[],firstOrderQ:null,firstOrderIntensity:null};
  if(p.slitCountN===1)return {valid:true,ratio:null,maxOrder:null,missingOrders:[],firstOrderQ:null,firstOrderIntensity:1};
  const maxOrder=Math.floor(p.gratingPitchMicron/lamUm(p)+1e-12),missingOrders=[];
  for(let k=1;k<=maxOrder;k++){
    const m=k*p.slitWidthMicron/p.gratingPitchMicron;
    if(Math.round(m)>0&&Math.abs(m-Math.round(m))<=1e-10)missingOrders.push(k);
  }
  const firstOrderQ=maxOrder>=1?lamUm(p)/p.gratingPitchMicron:null;
  return {valid:true,ratio,maxOrder,missingOrders,firstOrderQ,
    firstOrderIntensity:firstOrderQ===null?null:opticalIntensity(firstOrderQ,p)};
}
function assertFrame(frame,p,where){
  assert.ok(frame,'waveOpticsRendered canvas state exists at '+where);
  assert.equal(frame.mode,'single-slit-grating',where+' mode');
  assert.equal(frame.outerTime,0,where+' is at the valid initial/static time');
  for(const key of ['wavelengthNm','slitWidthMicron','gratingPitchMicron','slitCountN'])
    assert.ok(close(Number(frame[key]),Number(p[key]),1e-10),where+' actual rendered parameter '+key);
  const o=gratingOracle(p);
  assert.equal(frame.gratingValid,o.valid?1:0,where+' valid-geometry output');
  if(!o.valid){
    for(const k of ['missingOrderRatio','gratingMaxOrder','missingOrderCount','firstMissingOrder','firstOrderQ','firstOrderIntensity','centerIntensity'])
      assert.equal(frame[k],undefined,where+' invalid domain exposes no fabricated output '+k);
    return o;
  }
  if(p.slitCountN===1){
    assert.equal(frame.missingOrderRatio,undefined,where+' N=1 has no pitch/width order ratio output');
    assert.equal(frame.gratingMaxOrder,undefined,where+' N=1 has no grating orders');
    assert.equal(frame.firstMissingOrder,undefined,where+' N=1 has no grating missing order');
    assert.ok(close(frame.centerIntensity,1,1e-10),where+' single-slit central intensity');
  }else{
    assert.ok(close(frame.missingOrderRatio,o.ratio,1e-10),where+' independent d/a');
    assert.equal(frame.gratingMaxOrder,o.maxOrder,where+' independent propagating order limit');
    assert.equal(frame.missingOrderCount,o.missingOrders.length,where+' independent count of suppressed orders');
    if(o.missingOrders.length)assert.equal(frame.firstMissingOrder,o.missingOrders[0],where+' first suppressed order');
    else assert.equal(frame.firstMissingOrder,undefined,where+' no phantom suppressed order');
    if(o.firstOrderQ!==null){
      assert.ok(close(frame.firstOrderQ,o.firstOrderQ,1e-10),where+' independent first order angle coordinate sin(theta)');
      assert.ok(close(frame.firstOrderIntensity,o.firstOrderIntensity,1e-9),where+' independent first-order Fraunhofer intensity');
    }
    assert.ok(close(frame.centerIntensity,1,1e-10),where+' on-axis central intensity');
  }
  return o;
}
async function readCanvas(page,host){
  return page.getByTestId(canvasId(host)).evaluate(el=>({
    frame:JSON.parse(el.dataset.waveOpticsRendered||'null'),
    targets:JSON.parse(el.dataset.o01DirectTargets||'null'),
    gratingViewport:JSON.parse(el.dataset.o01GratingViewport||'null'),
    rect:(()=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}})(),
    backing:{width:el.width,height:el.height}
  }));
}
async function waitFrame(page,host,params){
  try{
    await page.waitForFunction(({id,p})=>{
      const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.dataset.waveOpticsRendered||'null');
      return !!f&&f.mode==='single-slit-grating'&&f.outerTime===0&&
        Object.entries(p).every(([k,v])=>Number(f[k])===Number(v));
    },{id:canvasId(host),p:params},{timeout:12000});
  }catch(error){
    const observed=await readCanvas(page,host).catch(()=>null),frame=observed?.frame;
    const paramsSeen=frame?Object.fromEntries(Object.keys(params).map(k=>[k,frame[k]])):null;
    throw new Error('timed out waiting for t=0 O01 grating parameters; expected '+JSON.stringify(params)+
      '; observed '+JSON.stringify({mode:frame?.mode,outerTime:frame?.outerTime,params:paramsSeen})+
      '; '+String(error?.message||error));
  }
  return readCanvas(page,host);
}
async function selectPreset(page,host,preset){
  // Both hosts expose the authored O01 preset selector; do not assume the
  // generic button-list fixture used by other standalone models.
  await page.getByTestId(presetId(host)).selectOption(preset);
}
async function screenshot(page,host,preset,phase,row){
  const name=host+'-'+preset+'-'+phase+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,name)});
  const item={host,preset,phase,file:name,sha256:sha(bytes),bytes:bytes.length};
  report.images.push(item);row.screenshots??=[];row.screenshots.push(item);return item;
}
async function inspectorValue(page,host,key){
  const input=page.getByTestId(inspectorId(host,key));
  return Number(await input.inputValue());
}
function expectedKeys(p){
  return ['wavelengthNm','slitWidthMicron','slitCountN',...(p.slitCountN>1?['gratingPitchMicron']:[])];
}
async function inspectLocalGroup(page,host,p,row){
  const canvas=await page.getByTestId(canvasId(host)).boundingBox();
  const trigger=page.getByTestId(directTrigger);
  await trigger.waitFor({state:'visible'});
  const box=await trigger.boundingBox();
  assert.ok(box&&canvas,'actual apparatus-local scalar trigger has measured bounds');
  assert.ok(box.x>=canvas.x-2&&box.y>=canvas.y-2&&box.x+box.width<=canvas.x+canvas.width+2&&
    box.y+box.height<=canvas.y+canvas.height+2,'scalar trigger is actually positioned over the O01 canvas');
  const state=await readCanvas(page,host),target=state.targets,viewport=state.gratingViewport||target?.viewport;
  assert.ok(state.frame,'actual O01 rendered state is available');
  assert.equal(state.frame.mode,'single-slit-grating','the scalar control is in the selected grating mode');
  assert.equal(state.frame.outerTime,0,'grating direct inputs are at t=0');
  assert.ok(viewport&&Number.isFinite(viewport.scale)&&viewport.scale>0,'measured actual O01 grating render viewport exists');
  for(const key of ['width','height','offsetX','offsetY','scale','dpr'])
    assert.ok(Number.isFinite(viewport[key]),'actual grating viewport '+key+' was measured from renderer');
  assert.ok(viewport.width>0&&viewport.height>0&&viewport.dpr>0,'positive measured render viewport and DPR');
  assert.ok(await trigger.isEnabled(),'the visible apparatus-local control is actually editable');
  const triggerLabel=await trigger.innerText();
  assert.equal(triggerLabel,'入射 / 光栅参数','authored group, not a fake geometry hit target');
  const expanded=await trigger.getAttribute('aria-expanded');
  if(expanded!=='true')await trigger.click();
  const rootBox=await trigger.evaluate(el=>{const r=el.closest('[aria-label="模型局部参数"]')?.getBoundingClientRect();return r?{left:r.left,top:r.top,width:r.width,height:r.height}:null;});
  assert.ok(rootBox,'scalar layer is attached to a measured model-local overlay');
  const v=viewport,ppm=Math.max(1e-6,Math.min(v.width,v.height)*.24*v.scale);
  const anchor={x:v.width*.45+v.offsetX-2.05*ppm,y:v.height*.5+v.offsetY-2.18*ppm};
  const clamp=(x,lo,hi)=>lo<=hi?Math.min(hi,Math.max(lo,x)):(lo+hi)/2;
  const candidates=[[anchor.x+12,anchor.y-15],[anchor.x-114-12,anchor.y-15],
    [anchor.x+12,anchor.y-30-32],[anchor.x-114-12,anchor.y-30-32],
    [anchor.x+12,anchor.y+32],[anchor.x-114-12,anchor.y+32]].map(([x,y])=>({
      x:clamp(x,5,v.width-114-5),y:clamp(y,5,v.height-30-5)}));
  const local={x:box.x-rootBox.left,y:box.y-rootBox.top};
  const placement=candidates.map((point,index)=>({index,error:Math.hypot(point.x-local.x,point.y-local.y)}))
    .sort((a,b)=>a.error-b.error)[0];
  assert.ok(placement.error<=3.5,'measured scalar control is placed at an actual renderer-mapped object-local anchor');
  // O01 intentionally narrows each direct scalar's upper bound for the
  // classroom-scale regime; assert the actual dynamic getParamFields contract.
  const specs={wavelengthNm:{min:400,max:700,step:5,unit:'nm'},
    slitWidthMicron:{min:1,max:p.slitWidthMicron<=12?12:50,step:.5,unit:'μm'},
    gratingPitchMicron:{min:4,max:p.gratingPitchMicron<=30?30:200,step:1,unit:'μm'},
    slitCountN:{min:1,max:12,step:1,unit:'条'}};
  const fields={};
  for(const key of expectedKeys(p)){
    const input=page.getByTestId('direct-scalar-value-'+key);
    await input.waitFor({state:'visible'});
    const form=await input.locator('xpath=..').innerText();
    const spec=specs[key],unit=spec.unit;
    assert.ok(form.includes(unit),'model-local numeric value includes correct unit for '+key);
    fields[key]={value:Number(await input.inputValue()),type:await input.getAttribute('type'),
      min:await input.getAttribute('min'),max:await input.getAttribute('max'),step:await input.getAttribute('step'),
      validity:await input.evaluate(el=>({valid:el.checkValidity(),stepMismatch:el.validity.stepMismatch,
        rangeUnderflow:el.validity.rangeUnderflow,rangeOverflow:el.validity.rangeOverflow})),
      label:form.replace(/\s+/g,' ').trim()};
    assert.equal(fields[key].type,'number','physical input is a precise numeric control: '+key);
    assert.ok(close(Number(fields[key].min),spec.min,1e-12)&&close(Number(fields[key].max),spec.max,1e-12)&&
      close(Number(fields[key].step),spec.step,1e-12),'direct scalar input preserves schema min/max/step for '+key);
    assert.ok(close(fields[key].value,p[key],1e-10),'direct local '+key+' matches actual current model input');
  }
  const pitchInput=page.getByTestId('direct-scalar-value-gratingPitchMicron');
  if(p.slitCountN===1)assert.equal(await pitchInput.count(),0,'d is omitted for the true N=1 single-slit limit');
  else assert.equal(await pitchInput.count(),1,'pitch d is exposed only for multi-slit grating');
  const inspector={},inspectorControls={};
  row.inspectorAudit??={};row.controlFindings??=[];
  const addFinding=finding=>{
    if(!row.controlFindings.some(item=>item.code===finding.code&&item.key===finding.key&&item.expected===finding.expected))
      row.controlFindings.push(finding);
  };
  for(const key of expectedKeys(p)){
    const control=page.getByTestId(inspectorId(host,key));
    const dom=await control.evaluate(el=>({type:el.type??null,value:el.value,valueAsNumber:el.valueAsNumber,
      min:el.min??null,max:el.max??null,step:el.step??null,stepMismatch:el.validity?.stepMismatch??null,
      ariaValueNow:el.getAttribute('aria-valuenow'),
      adjacentText:el.parentElement?.innerText?.replace(/\s+/g,' ').trim()??null}));
    inspectorControls[key]=dom;inspector[key]=Number(dom.value);
    const audit={modelFrameValue:Number(state.frame[key]),directScalarValue:fields[key].value,
      directScalarValidity:fields[key].validity,inspectorControl:dom,
      exactValueSync:close(inspector[key],p[key],1e-10)};
    row.inspectorAudit[key]=audit;
    if(!fields[key].validity.valid){
      addFinding({code:fields[key].validity.stepMismatch?'DIRECT_NUMERIC_STEP_MISMATCH':'DIRECT_NUMERIC_CONSTRAINT_INVALID',
        key,expected:p[key],directScalarValue:fields[key].value,validity:fields[key].validity,
        constraint:{min:fields[key].min,max:fields[key].max,step:fields[key].step}});
    }
    if(!audit.exactValueSync){
      const min=Number(dom.min),step=Number(dom.step);
      const snapped=Number.isFinite(min)&&Number.isFinite(step)&&step>0?
        min+Math.round((p[key]-min)/step)*step:NaN;
      if(dom.type==='range'&&Number(dom.value)===snapped&&!close(snapped,p[key],1e-10)){
        addFinding({code:'INSPECTOR_NATIVE_RANGE_STEP_SNAP',key,expected:p[key],nativeRangeValue:Number(dom.value),
          nearestStepValue:snapped,min,step,modelFrameValue:audit.modelFrameValue,
          directScalarValue:audit.directScalarValue,adjacentText:dom.adjacentText,
          explanation:'The model and numeric direct scalar retain the authored value, while the native range thumb/value is normalized to its step grid; kept as a visible-control HOLD, not accepted as exact synchronization.'});
      }else{
        throw new Error('inspector/direct scalar mismatch not explained by native range step normalization for '+key+': '+JSON.stringify(audit));
      }
    }
  }
  const actualDpr={x:state.backing.width/state.rect.width,y:state.backing.height/state.rect.height};
  assert.ok(Math.abs(actualDpr.x-v.dpr)<.05&&Math.abs(actualDpr.y-v.dpr)<.05,
    'dedicated measured viewport DPR agrees with actual backing-to-CSS canvas ratio');
  row.group={id:'o01-grating-inputs',buttonBounds:{x:box.x,y:box.y,width:box.width,height:box.height},
    localOverlayBounds:rootBox,measuredAnchor:anchor,buttonLocalPosition:local,anchorPlacementCandidate:placement,
    fields,inspector,inspectorControls,targetViewport:v,actualDpr,legacyHandleTelemetry:target,
    frame:{mode:state.frame.mode,time:state.frame.outerTime}};
  const lastInput=page.getByTestId('direct-scalar-value-'+expectedKeys(p).at(-1));
  if(await trigger.getAttribute('aria-expanded')==='true'){await lastInput.focus();await page.keyboard.press('Escape');}
  return row.group;
}
async function editScalar(page,host,row,p,key,value){
  const trigger=page.getByTestId(directTrigger);
  if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.waitFor({state:'visible'});
  const old=await readCanvas(page,host),before=old.frame;
  assertFrame(before,p,row.preset+' before '+key);
  await input.fill(String(value));
  const validity=await input.evaluate(el=>({valid:el.checkValidity(),value:el.valueAsNumber,min:el.min,max:el.max,step:el.step}));
  assert.ok(validity.valid,'schema-valid actual keyboard-editable scalar '+key);
  const formText=await input.locator('xpath=..').innerText();
  const box=await input.boundingBox();
  const apply=input.locator('xpath=..').getByRole('button',{name:'应用'});
  assert.ok(box&&await apply.isVisible(),'real local scalar editor is visible and operable');
  // Click the actual visible Apply control so the test does not depend on
  // implicit Enter-submit behavior across web and standalone form hosts.
  await apply.click();
  const next=await waitFrame(page,host,{...p,[key]:Number(value)});
  p[key]=Number(value);
  const out=assertFrame(next.frame,p,row.preset+' after '+key);
  const sideValue=await inspectorValue(page,host,key);
  assert.ok(close(sideValue,p[key],1e-10),'object-local input synchronizes back to inspector '+key);
  const edit={key,from:Number(before[key]),to:p[key],unit:key==='wavelengthNm'?'nm':key==='slitCountN'?'count':'μm',
    directEditor:{validity,visibleBounds:box,fieldLabel:formText.replace(/\s+/g,' ').trim()},
    inspectorValue:sideValue,frame:{mode:next.frame.mode,t:next.frame.outerTime,gratingValid:next.frame.gratingValid,
      ratio:next.frame.missingOrderRatio,maxOrder:next.frame.gratingMaxOrder,missingOrderCount:next.frame.missingOrderCount,
      firstMissingOrder:next.frame.firstMissingOrder,firstOrderQ:next.frame.firstOrderQ,firstOrderIntensity:next.frame.firstOrderIntensity},
    independentOracle:out};
  row.edits.push(edit);
  await screenshot(page,host,row.preset,'after-'+key+'-'+String(value).replace('.','p'),row);
  return next;
}
async function samplePaintedProfile(page,host,row,p,q,label){
  const expected=opticalIntensity(q,p),max=profileMax(p);
  assert.ok(expected!==undefined&&Math.abs(q)<=max+1e-10,'requested q is inside the actually plotted profile interval');
  const result=await page.getByTestId(canvasId(host)).evaluate((canvas,args)=>{
    const c=canvas,ctx=c.getContext('2d'),target=JSON.parse(c.dataset.o01GratingViewport||'null')||
      JSON.parse(c.dataset.o01DirectTargets||'null')?.viewport;
    if(!ctx||!target)throw new Error('missing actual canvas 2D context or O01 grating viewport telemetry');
    const v=target,r=c.getBoundingClientRect(),ppm=Math.max(1e-6,Math.min(v.width,v.height)*.24*v.scale);
    const lambda=args.p.wavelengthNm*1e-3,broad=args.p.slitWidthMicron>12||args.p.gratingPitchMicron>30;
    const max=Math.min(1,Math.max(broad?.005:.25,2.2*lambda/args.p.slitWidthMicron,
      broad&&args.p.slitCountN>1?2*lambda/args.p.gratingPitchMicron:0));
    const u=(args.q+max)/(2*max),worldX=-2+4*u,worldY=-.77+.76*args.expected;
    const originX=v.width*.45+v.offsetX,originY=v.height*.5+v.offsetY;
    const cssX=originX+worldX*ppm,cssY=originY-worldY*ppm;
    const sx=cssX*c.width/r.width,sy=cssY*c.height/r.height;
    const dprX=c.width/r.width,dprY=c.height/r.height;
    const rx=Math.max(2,Math.ceil(3*dprX)),ry=Math.max(3,Math.ceil(12*dprY));
    const x0=Math.max(0,Math.floor(sx-rx)),x1=Math.min(c.width-1,Math.ceil(sx+rx));
    const y0=Math.max(0,Math.floor(sy-ry)),y1=Math.min(c.height-1,Math.ceil(sy+ry));
    const pixels=ctx.getImageData(x0,y0,x1-x0+1,y1-y0+1),palettes=[[103,232,249],[7,88,133]];
    let best=null;
    for(let py=0;py<=y1-y0;py++)for(let px=0;px<=x1-x0;px++){
      const i=(py*(x1-x0+1)+px)*4,rgb=[pixels.data[i],pixels.data[i+1],pixels.data[i+2]],alpha=pixels.data[i+3];
      if(alpha<96)continue;
      const colorDistance=Math.min(...palettes.map(q=>Math.hypot(rgb[0]-q[0],rgb[1]-q[1],rgb[2]-q[2])));
      if(colorDistance>105)continue;
      const bx=x0+px,by=y0+py,dx=(bx+.5)/dprX-cssX,dy=(by+.5)/dprY-cssY;
      const score=Math.hypot(dx,dy)+colorDistance/90;
      if(!best||score<best.score)best={score,bx,by,dxCss:dx,dyCss:dy,colorDistance,rgb,alpha};
    }
    if(!best)return {found:false,expected:args.expected,expectedQ:args.q,profileMax:max,point:{worldX,worldY,cssX,cssY},
      viewport:{...v},canvas:{rect:{width:r.width,height:r.height},backing:{width:c.width,height:c.height}}};
    const observedCssY=(best.by+.5)/dprY,observedWorldY=(originY-observedCssY)/ppm;
    const observedIntensity=(observedWorldY+.77)/.76;
    return {found:true,expected:args.expected,observedIntensity,expectedQ:args.q,profileMax:max,
      point:{worldX,worldY,cssX,cssY},pixel:{x:best.bx,y:best.by,rgb:best.rgb,alpha:best.alpha,
        colorDistance:best.colorDistance,dxCss:best.dxCss,dyCss:best.dyCss},
      viewport:{width:v.width,height:v.height,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY},
      canvas:{rect:{left:r.left,top:r.top,width:r.width,height:r.height},backing:{width:c.width,height:c.height},dpr:{x:dprX,y:dprY}}};
  },{p,q,expected});
  assert.ok(result.found,row.preset+' actual painted intensity trace exists at '+label);
  assert.ok(Math.abs(result.observedIntensity-expected)<.075,
    row.preset+' measured canvas curve agrees with independent Fraunhofer intensity at '+label);
  const item={label,q,expectedIntensity:expected,measuredCanvasIntensity:result.observedIntensity,
    absoluteError:Math.abs(result.observedIntensity-expected),paintedPixel:result.pixel,
    canvasGeometry:result.canvas,viewport:result.viewport};
  row.profileSamples??=[];row.profileSamples.push(item);return item;
}
async function recordBaseline(page,host,stock,row){
  const state=await waitFrame(page,host,stock.initial),o=assertFrame(state.frame,stock.initial,row.preset+' baseline');
  row.baseline={params:{...stock.initial},frame:{mode:state.frame.mode,t:state.frame.outerTime,
    gratingValid:state.frame.gratingValid,missingOrderRatio:state.frame.missingOrderRatio,
    gratingMaxOrder:state.frame.gratingMaxOrder,missingOrderCount:state.frame.missingOrderCount,
    firstMissingOrder:state.frame.firstMissingOrder,firstOrderQ:state.frame.firstOrderQ,
    firstOrderIntensity:state.frame.firstOrderIntensity,centerIntensity:state.frame.centerIntensity},
    independentOracle:o,targets:state.targets&&{mode:state.targets.mode,time:state.targets.time,
      masked:state.targets.masked,layers:state.targets.layers,viewport:state.targets.viewport}};
  await inspectLocalGroup(page,host,stock.initial,row);
  await screenshot(page,host,stock.preset,'baseline',row);
}
async function runStock(page,host,stock){
  const row={host,preset:stock.preset,name:stock.name,plan:stock.plan,edits:[],screenshots:[],profileSamples:[],status:'NOT_RUN'};
  report.cases.push(row);
  await selectPreset(page,host,stock.preset);
  await recordBaseline(page,host,stock,row);
  let p={...stock.initial};
  if(stock.preset==='grating-missing-order-3'){
    const before=await samplePaintedProfile(page,host,row,p,.00597,'N=6 q=0.00597');
    await editScalar(page,host,row,p,'slitCountN',4);
    const after=await samplePaintedProfile(page,host,row,p,.00597,'N=4 q=0.00597');
    assert.ok(Math.abs(after.measuredCanvasIntensity-before.measuredCanvasIntensity)>.25,
      'N change produces a distinctly resolved measured grating profile change');
    await editScalar(page,host,row,p,'slitWidthMicron',6);
    const lambda=lamUm(p),q1=lambda/p.gratingPitchMicron,q2=2*lambda/p.gratingPitchMicron;
    await samplePaintedProfile(page,host,row,p,q1,'first permitted grating maximum');
    await samplePaintedProfile(page,host,row,p,q2,'second order suppressed by a/d integer coincidence');
  }else if(stock.preset==='grating-single-slit'){
    const before=await samplePaintedProfile(page,host,row,p,.05463,'single-slit envelope before width edit');
    await editScalar(page,host,row,p,'slitWidthMicron',8);
    const afterWidth=await samplePaintedProfile(page,host,row,p,.05463,'single-slit envelope after width edit');
    assert.ok(Math.abs(afterWidth.measuredCanvasIntensity-before.measuredCanvasIntensity)>.25,
      'slit-width scalar changes measured single-slit envelope');
    const beforeN=await samplePaintedProfile(page,host,row,p,.02125,'N=1 intensity before opening multi-slit mode');
    await editScalar(page,host,row,p,'slitCountN',2);
    await inspectLocalGroup(page,host,p,row);
    const afterN=await samplePaintedProfile(page,host,row,p,.02125,'multi-slit interference after N=1 to N=2');
    assert.ok(Math.abs(afterN.measuredCanvasIntensity-beforeN.measuredCanvasIntensity)>.5,
      'the visible far-field profile has a large, resolved N=1 to N=2 interference change');
    await samplePaintedProfile(page,host,row,p,3*lamUm(p)/p.gratingPitchMicron,'N=2 third order absent at d/a=1.5');
  }else if(stock.preset==='grating-overlap-invalid'){
    const frame=await readCanvas(page,host);assertFrame(frame.frame,p,row.preset+' invalid baseline');
    await inspectLocalGroup(page,host,p,row);
    const before=await page.getByTestId(directTrigger).getAttribute('aria-expanded');
    if(before!=='true')await page.getByTestId(directTrigger).click();
    const pitch=page.getByTestId('direct-scalar-value-gratingPitchMicron');
    await pitch.waitFor({state:'visible'});
    await pitch.fill('3.5');
    const validity=await pitch.evaluate(el=>({valid:el.checkValidity(),value:el.valueAsNumber,step:el.step,min:el.min}));
    assert.equal(validity.valid,false,'HTML step/min guard rejects pitch below model schema (no form commit)');
    assert.equal((await readCanvas(page,host)).frame.gratingPitchMicron,4,'invalid editor attempt does not mutate the live physical input');
    row.invalidScalarAttempt={key:'gratingPitchMicron',attempt:3.5,validity,liveValueAfterRejectedAttempt:4};
    await pitch.fill('8');assert.ok(await pitch.evaluate(el=>el.checkValidity()),'exact d=a is schema valid');
    await pitch.locator('xpath=..').getByRole('button',{name:'应用'}).click();
    const equal=await waitFrame(page,host,{...p,gratingPitchMicron:8});
    p.gratingPitchMicron=8;
    assertFrame(equal.frame,p,row.preset+' exact equality d=a');
    assert.ok(close(equal.frame.missingOrderRatio,1,1e-12),'the true d=a boundary is retained exactly');
    row.equalityBoundary={a:p.slitWidthMicron,d:p.gratingPitchMicron,valid:equal.frame.gratingValid,
      ratio:equal.frame.missingOrderRatio,maxOrder:equal.frame.gratingMaxOrder,missingOrderCount:equal.frame.missingOrderCount,
      firstMissingOrder:equal.frame.firstMissingOrder};
    await screenshot(page,host,stock.preset,'exact-equality-d-equals-a',row);
    await samplePaintedProfile(page,host,row,p,.1,'valid d=a profile');
    await samplePaintedProfile(page,host,row,p,lamUm(p)/p.gratingPitchMicron,'first principal order at d=a');
    await editScalar(page,host,row,p,'slitWidthMicron',8.5);
    assert.equal(row.edits.at(-1).frame.gratingValid,0,'strict d<a becomes invalid');
    assert.equal(row.edits.at(-1).frame.firstMissingOrder,undefined,'invalid geometry publishes no grating-order output');
    row.invalidDomain={a:p.slitWidthMicron,d:p.gratingPitchMicron,valid:0,inputsRetained:true,
      statusText:await page.getByTestId('sf-o01-status').innerText().catch(()=>null)};
    assert.ok(close((await readCanvas(page,host)).frame.slitWidthMicron,8.5,1e-10),'invalid but schema-legal a>d is retained, never coerced to d');
  }else assert.fail('unassigned O01 stock '+stock.preset);
  row.status=row.controlFindings?.length?'HOLD_USER_VISIBLE_STEP_MISMATCH':'PASS_SCOPED_CANDIDATE';
}
async function openHostPage(page,host){
  if(host==='file')await page.goto(pathToFileURL(FILE_HTML).href);
  else await page.goto(site.origin+'/PhysForge/?model='+MODEL);
  if(host==='web')await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL);
  await page.getByTestId(canvasId(host)).waitFor({state:'visible'});
}
async function runHost(host){
  const context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',hasTouch:false,
    offline:host==='file',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.pageErrors.push({host,message:String(e.message)}));
  page.on('request',req=>{
    if(/^https?:/.test(req.url())&&(!site||!req.url().startsWith(site.origin+'/'))){
      report.externalRequests.push({host,url:req.url()});req.abort().catch(()=>{});
    }
  });
  page.on('response',res=>{if(res.status()>=400)report.failedResponses.push({host,url:res.url(),status:res.status()});});
  await openHostPage(page,host);
  for(const stock of STOCKS){
    const index=report.cases.length;
    try{await runStock(page,host,stock);}
    catch(error){
      const row=report.cases[index]||{host,preset:stock.preset,name:stock.name,edits:[],screenshots:[],profileSamples:[]};
      if(!report.cases[index])report.cases.push(row);
      row.status='FAIL_OR_HOLD';row.error=String(error?.stack||error);
      report.rowFailures.push({host,preset:stock.preset,error:row.error});
      try{await page.reload({waitUntil:'domcontentloaded'});await page.getByTestId(canvasId(host)).waitFor({state:'visible'});}
      catch(recovery){row.recoveryError=String(recovery?.stack||recovery);}
    }
  }
  const hostIssues=[];
  const pageErrors=report.pageErrors.filter(e=>e.host===host);
  const external=report.externalRequests.filter(e=>e.host===host);
  const failed=report.failedResponses.filter(e=>e.host===host);
  if(pageErrors.length)hostIssues.push({kind:'pageErrors',items:pageErrors});
  if(external.length)hostIssues.push({kind:'externalRequests',items:external});
  if(failed.length)hostIssues.push({kind:'failedResponses',items:failed});
  if(host==='file'&&!page.url().startsWith('file:'))hostIssues.push({kind:'origin',url:page.url(),expected:'file:'});
  if(host==='web'&&!page.url().startsWith(site.origin+'/PhysForge/'))hostIssues.push({kind:'origin',url:page.url(),expected:site.origin+'/PhysForge/'});
  if(hostIssues.length){
    report.hostDiagnostics.push({host,issues:hostIssues});
    for(const row of report.cases.filter(r=>r.host===host&&r.status==='PASS_SCOPED_CANDIDATE')){
      row.status='FAIL_OR_HOLD';row.hostDiagnostics=hostIssues;
      report.rowFailures.push({host,preset:row.preset,error:'host-level diagnostics invalidate scoped result'});
    }
  }
  await context.close();
}
async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const source=validateProductSource();
  report.source=source.head;report.controlBlobs=source.blobs;
  report.fileFixture=source.file;
  report.webBuild={source:source.stamp.source,provenance:source.stamp};
  site=await startDistServer();browser=await launchBrowser();
  for(const host of ['web','file']){
    try{await runHost(host);}
    catch(error){report.hostFailures.push({host,error:String(error?.stack||error)});}
  }
  const complete=report.cases.length===6;
  const allPassed=complete&&report.cases.every(r=>r.status==='PASS_SCOPED_CANDIDATE'&&r.profileSamples.length>=2)&&
    report.hostFailures.length===0&&report.hostDiagnostics.length===0;
  report.status=allPassed?'PASS_SCOPED_CANDIDATE':'FAIL_OR_HOLD';
  if(!allPassed)fatal=new Error('One or more of the six unresolved O01 grating rows did not pass; see report.json for exact control findings and remaining row failures.');
}
try{await main();}
catch(error){fatal=error;report.status='FAIL_OR_HOLD';report.fatal=String(error?.stack||error);}
finally{
  try{await browser?.close();}catch{}
  try{await site?.close?.();}catch{}
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
if(fatal)throw fatal;
