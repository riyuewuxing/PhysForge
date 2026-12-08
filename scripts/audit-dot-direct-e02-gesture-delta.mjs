#!/usr/bin/env node
/**
 * E02 direct-gesture delta audit only. It adds no product code and reruns none of
 * the eight representative preset rows. It exercises a real Web Chromium
 * two-contact pinch followed by camera-aware native touch handles and a live
 * probe, plus a disconnected standalone native touch initial-drop/layer gate.
 * It does NOT claim whole-model or formal A–G acceptance.
 *
 * Requires an already-built public web app and an exact standalone export:
 *   node scripts/audit-dot-direct-e02-gesture-delta.mjs \
 *     --offline-html=/absolute/path/em-capacitor-millikan.html \
 *     [--web-origin=http://127.0.0.1:4173] [--out=artifacts/e02-gesture-delta]
 * No build, Actions, user device, network fallback, or S03 activity.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASE='69201dfa05308a19e6ce1ea31949ddd95a213d96';
const MODEL='em-capacitor-millikan';
const PRESET='millikan-oil-drop-balance';
const EPS0=8.8541878128e-12, AREA0=.04, G=9.8, E=1.602176634e-19, DISPLAY=70;
const args=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
const WEB_ONLY=args['web-only']==='true';
if(args.help==='true'){console.log('Web+file: --offline-html=...; Web only: --web-only=true; optional --web-origin=..., --out=.... Uses existing public build only.');process.exit(0);}
if(!WEB_ONLY&&!args['offline-html'])throw Error('Missing --offline-html; standalone proof must be a real disconnected file-origin run unless --web-only=true.');
const html=args['offline-html']?path.resolve(args['offline-html']):null;
if(html&&(!fs.existsSync(html)||!fs.statSync(html).isFile()))throw Error('Standalone HTML missing: '+html);
const OUT=path.resolve(args.out||'artifacts/dot-direct-e02-gesture-delta');fs.mkdirSync(OUT,{recursive:true});
const report={
 mission:'E02 nonduplicative direct-touch/camera delta; directional evidence only',
 pinnedBase:BASE,model:MODEL,preset:PRESET,
 scope:[
  'Web: trusted two-contact native touch pinch on blank canvas; measured viewport changes while static physics is invariant.',
  'Web: after pinch, native touch moves the visible plate-gap handle at t=0 and independently checks constant-U capacitor math.',
  'Web: reset exact balance preset, advance then pause, native touch moves live P probe; only phiP may change.',
  'Disconnected file: native touch moves oil-drop initial-height handle at t=0; hide oilDrop layer and prove touch no-op; advance to t>0 and prove the initial-only handle no longer acts.'
 ],
 notRepeated:['eight representative E02 preset rows from earlier evidence','the existing mouse-only four-static-capacitor stock delta','the prior single-file late-time probe-only touch case'],
 exclusions:['full E02 A–G/formal acceptance','physical touch hardware, other browser engines, compact/fullscreen/high-DPI','all excluded/unsafe modules and S03'],
 provenance:{expectedBase:BASE,head:null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,sourceBlobs:{},standalone:html?{path:html,bytes:fs.statSync(html).size,sha256:null}:{status:'NOT_RUN_WEB_ONLY'},scriptSha256:null,webOrigin:args['web-origin']||'existing public web dist via visual-audit.mjs'},
 environments:{},completedAt:null,status:'HOLD'
};
const sourceFiles=[
 'simulations/em-capacitor-millikan/plugin.ts','simulations/em-capacitor-millikan/engine.ts',
 'simulations/em-capacitor-millikan/layout.ts','simulations/em-capacitor-millikan/presets.ts',
 'packages/physics-core/src/units/index.ts',
 'apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx'
];
function git(a){try{return execFileSync('git',a,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function sha(data){return createHash('sha256').update(data).digest('hex');}
function fileHash(f){return{path:f,bytes:fs.statSync(f).size,sha256:sha(fs.readFileSync(f))};}
function must(ok,msg,info){if(!ok)throw Error(msg+(info===undefined?'':': '+JSON.stringify(info)));}
function close(name,a,b,tol=1e-8){must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),name,{actual:a,expected:b,tol});}
function readJson(v,label){must(v,'Missing '+label);try{return JSON.parse(v);}catch(e){throw Error('Bad '+label+': '+String(e));}}
function hostId(host){return host==='file'?'sf-canvas':'simulation-canvas';}
function inputId(host,key){return (host==='file'?'sf-param-':'param-slider-')+key;}
function waitForRendered(page,host,expected,timeout=15000){return page.waitForFunction(({id,expected})=>{
  const c=document.querySelector('[data-testid="'+id+'"]');if(!c)return false;
  const s=JSON.parse(c.dataset.capacitorRendered||'null');if(!s)return false;
  if(expected.kind==='balance')return s.t===0&&s.oilDropEnabled===true&&s.switchMode==='closed-const-u'&&s.sourceVoltageU0===200&&s.distanceMm===20;
  if(expected.kind==='gap')return s.t===0&&s.distanceMm===expected.distanceMm;
  if(expected.kind==='timeAtLeast')return s.t>=expected.time;
  if(expected.kind==='dropHeight')return s.t===0&&Math.abs(s.dropHeightMm-expected.heightMm)<1e-8;
  if(expected.kind==='probe')return Math.abs(s.phiPV-(s.phiBottomV+s.voltageV*expected.fraction))<1e-8&&(expected.time===undefined||Math.abs(s.t-expected.time)<1e-8);
  return false;
},{id:hostId(host),expected},{timeout});}
async function read(page,host){
 const c=page.getByTestId(hostId(host)),[rendered,view,box]=await Promise.all([
  c.getAttribute('data-capacitor-rendered'),c.getAttribute('data-capacitor-view'),c.boundingBox()
 ]);
 const s=readJson(rendered,'capacitorRendered'),v=readJson(view,'capacitorView');
 must(box&&v.width>0&&v.height>0&&v.scale>0,'Measured canvas viewport missing',{box,v});
 return{s,v,box};
}
async function value(page,host,key){
 const e=page.getByTestId(inputId(host,key));must(await e.count()===1,'Parameter control missing',{host,key});
 const n=Number(await e.inputValue());must(Number.isFinite(n),'Parameter control not numeric',{host,key,n});return n;
}
async function ensurePanel(page,host){
 if(host==='web'){must(await page.getByTestId('right-control-panel').isVisible(),'Web control panel hidden');return;}
 const p=page.getByTestId('sf-parameter-panel');
 if(await p.getAttribute('hidden')!==null)await page.getByTestId('sf-toggle-parameters').click();
 await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;});
}
async function selectBalance(page,host){
 await ensurePanel(page,host);
 if(host==='file')await page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]').click();
 else await page.getByTestId('preset-select').selectOption(PRESET,{force:true});
 await waitForRendered(page,host,{kind:'balance'});
 for(const [k,v] of Object.entries({distanceMm:20,probeFracP:.5,dropStartFrac:.5,dropChargeSteps:2,dropMassScale:1,stokesDrag:6}))
  close('selected stock '+k,await value(page,host,k),v,1e-9);
}
function mapPoint(v,b,w){
 const ppm=Math.max(1e-6,Math.min(v.width,v.height)*.24*v.scale);
 return{x:b.x+(.45*v.width+v.offsetX+w.x*ppm)*b.width/v.width,
        y:b.y+(.5*v.height+v.offsetY-w.y*ppm)*b.height/v.height};
}
function geometry(p){
 const d=Math.max(.002,p.distanceMm/1000),h=d*DISPLAY/2;
 const shift=3*(1-Math.max(.05,Math.min(1,p.areaRatioS))),left=-1.5+shift,right=1.5;
 return{h,left,right,dropX:left+.65*(right-left),probeX:left+.25*(right-left)};
}
function expected(p){
 const d=Math.max(.002,p.distanceMm/1000),area=AREA0*Math.max(.05,p.areaRatioS),er=Math.max(1,p.dielectricEr);
 const C=EPS0*er*area/d,U=p.sourceVoltageU0;
 const Q=C*U,Ey=-U/d,n=Math.max(0,Math.round(p.dropChargeSteps)),q=n===0?0:-n*E;
 const mass=Math.max(.1,p.dropMassScale)*2*E*10000/G;
 const accel=q*Ey/mass-G;
 return{C,Q,U,Ey,q,mass,accel,phiBottom:p.groundMode==='bottom'?0:p.groundMode==='top'?-U:-U/2};
}
function eqStaticPhysics(label,before,after){
 for(const k of ['t','distanceMm','areaRatioS','dielectricEr','switchMode','groundMode','sourceVoltageU0','dropHeightMm','dropVyMmS','dropAcceleration','dropChargeC','dropMassKg','dropElectricForceN','dropWeightN','fieldEy','voltageV','chargeNC','phiPV'])
  if(Object.hasOwn(before,k)&&Object.hasOwn(after,k)){if(typeof before[k]==='number'&&typeof after[k]==='number')close(label+' invariant '+k,after[k],before[k],1e-9);else must(after[k]===before[k],label+' invariant '+k,{before:before[k],after:after[k]});}
}
async function shown(page,host,key){
 const e=page.getByTestId((host==='file'?'sf-capacitor-':'capacitor-')+key);
 must(await e.count()===1&&await e.isVisible(),'Missing visible model readout '+key);
 const txt=(await e.textContent())||'',m=txt.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
 must(m,'Non-numeric visible readout '+key,{txt});return{value:Number(m[0]),text:txt.trim()};
}
async function checkReadouts(page,host,s,p,label){
 const o=expected(p);
 for(const [key,expectedValue] of [['voltageV',o.U],['fieldEy',o.Ey],['chargeNC',o.Q*1e9],['dropHeightMm',p.distanceMm*p.dropStartFrac],['dropVyMmS',0]]){
  const r=await shown(page,host,key);
  // Display is rounded to 3 decimals (scientific notation accepted).
  must(Math.abs(r.value-expectedValue)<=.0011*Math.max(1,Math.abs(expectedValue)),label+' visible readout diverges from independent oracle',{key,readout:r,expected:expectedValue});
 }
 close(label+' initial acceleration oracle',s.dropAcceleration,o.accel,2e-7);
 close(label+' electric-force oracle',s.dropElectricForceN,o.q*o.Ey,2e-8);
 close(label+' gravity-force oracle',s.dropWeightN,o.mass*G,2e-8);
 must(Number.isFinite(s.phiPV)&&Number.isFinite(s.dropHeightMm),'Rendered physics contains non-finite values',{label,s});
 return o;
}
async function attachEvents(page,host){
 await page.evaluate(id=>{
  if(!document.querySelector('[data-testid="'+id+'"]'))throw Error('canvas absent');
  window.__e02TouchEvents=[];
  const types=['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel'];
  if(window.__e02TouchListener)for(const type of types)document.removeEventListener(type,window.__e02TouchListener,true);
  window.__e02TouchTestId=id;
  // Document capture records actual target identity even if an overlay intercepts.
  window.__e02TouchListener=e=>{
   const c=document.querySelector('[data-testid="'+window.__e02TouchTestId+'"]'),target=e.target,tag=target?.tagName||null;
   window.__e02TouchEvents.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
    x:e.clientX,y:e.clientY,targetCanvas:target===c,targetTag:tag,targetTestId:target?.getAttribute?.('data-testid')||null,
    targetClass:typeof target?.className==='string'?target.className:null,
    captured:c?.hasPointerCapture?.(e.pointerId)||false});
  };
  for(const type of types)document.addEventListener(type,window.__e02TouchListener,true);
 },hostId(host));
}
async function events(page){return page.evaluate(()=>window.__e02TouchEvents||[]);}
async function touchDispatch(cdp,type,points=[]){
 // Match the already proven M11 CDP touch-point contract: active contacts and
 // coordinates only. Chromium derives changed/pressed points from the sequence.
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({
  x:Math.round(p.x),y:Math.round(p.y),id:p.id,radiusX:2,radiusY:2,rotationAngle:0,force:.8
 })),modifiers:0});
}
async function touchDrag(page,cdp,host,from,to,id){
 const hit=await canvasHitTests(page,host,[{id:'start',...from},{id:'end',...to}]);
 must(hit.every(x=>x.targetCanvas&&x.insideCanvasRect),'Native direct-touch endpoints must hit the actual canvas',{host,hit});
 await page.evaluate(()=>{window.__e02TouchEvents=[];});
 await touchDispatch(cdp,'touchStart',[{...from,id}]);await page.waitForTimeout(70);
 const steps=8;
 for(let i=1;i<=steps;i++){
  const u=i/steps;await touchDispatch(cdp,'touchMove',[{id,x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u}]);
 }
 await touchDispatch(cdp,'touchEnd',[]);await page.waitForTimeout(100);
 const ev=await events(page),down=ev.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'),
   cap=ev.find(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'),
   up=ev.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch');
 must(down&&cap&&up&&down.pointerId===cap.pointerId&&cap.pointerId===up.pointerId&&cap.captured&&down.targetCanvas&&cap.targetCanvas,
  'Trusted single-touch pointer/capture lifecycle incomplete or missed the actual canvas',{ev,hit});
 return{events:[down,cap,up],from,to,hitTests:hit};
}
function inBoxes(p,boxes,pad=25){return boxes.some(b=>p.x>=b.left-pad&&p.x<=b.right+pad&&p.y>=b.top-pad&&p.y<=b.bottom+pad);}
async function canvasHitTests(page,host,points){
 return page.evaluate(({id,points})=>{
  const canvas=document.querySelector('[data-testid="'+id+'"]');
  return points.map(p=>{
   const target=document.elementFromPoint(p.x,p.y),r=canvas?.getBoundingClientRect();
   return{id:p.id??null,label:p.label??null,x:p.x,y:p.y,targetCanvas:target===canvas,
    insideCanvasRect:!!r&&p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom,
    targetTag:target?.tagName||null,targetTestId:target?.getAttribute?.('data-testid')||null,
    targetClass:typeof target?.className==='string'?target.className:null,
    canvasRect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null};
  });
 },{id:hostId(host),points});
}
async function freePinchPair(page,v,b){
 const rejected=[];
 // Try canvas-safe pairs around the rendered scene center first. Anchoring a
 // pinch in the far upper-left unnecessarily translates distant handles and
 // can place them beneath the floating scope dock.
 const fractions=[.50,.45,.55,.40,.60,.32,.68,.24,.76,.18,.82,.12,.88];
 for(const fy of fractions){
  for(const fx of fractions){
   for(const [dx,dy] of [[42,0],[36,12],[42,-12],[0,42],[0,52]]){
    const a={x:fx*v.width-dx/2,y:fy*v.height-dy/2},z={x:fx*v.width+dx/2,y:fy*v.height+dy/2};
    if(a.x<12||z.x>v.width-12||a.y<12||z.y>v.height-12||inBoxes(a,v.boxes)||inBoxes(z,v.boxes))continue;
    const pair=[
     {x:b.x+a.x*b.width/v.width,y:b.y+a.y*b.height/v.height,id:41},
     {x:b.x+z.x*b.width/v.width,y:b.y+z.y*b.height/v.height,id:42}
    ];
    const hits=await canvasHitTests(page,'web',pair);
    if(hits.every(h=>h.targetCanvas&&h.insideCanvasRect))return{points:pair,hits,rejectedCandidates:rejected.slice(0,16)};
    if(rejected.length<16)rejected.push({points:pair.map(p=>({x:p.x,y:p.y,id:p.id})),hits});
   }
  }
 }
 throw Error('No pair of real blank canvas points found for trusted two-contact pinch; inspected DOM targets are not the canvas.'+JSON.stringify(rejected));
}
async function waitForPinchDown(page,count,timeout=4000){
 try{
  await page.waitForFunction(count=>{
   const ev=window.__e02TouchEvents||[];
   const down=ev.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
   return new Set(down.map(e=>e.pointerId)).size>=count;
  },count,{timeout});
 }catch(e){throw Error('Trusted native canvas pointerdown count '+count+' not observed: '+String(e)+'; trace='+JSON.stringify(await events(page)));}
}
async function captureStatus(page,host,pointerIds){
 return page.evaluate(({id,ids})=>{
  const c=document.querySelector('[data-testid="'+id+'"]'),events=window.__e02TouchEvents||[];
  return ids.map(pointerId=>({pointerId,
   hasPointerCapture:!!c?.hasPointerCapture?.(pointerId),
   gotPointerCapture:events.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured)}));
 },{id:hostId(host),ids:pointerIds});
}
async function waitForCaptures(page,host,pointerIds,timeout=2000){
 await page.waitForFunction(({id,ids})=>{
  const c=document.querySelector('[data-testid="'+id+'"]'),ev=window.__e02TouchEvents||[];
  return ids.every(pointerId=>!!c?.hasPointerCapture?.(pointerId)&&ev.some(e=>
   e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured));
 },{id:hostId(host),ids:pointerIds},{timeout});
}
async function nativePinch(page,cdp,host){
 const before=await read(page,host),pair=await freePinchPair(page,before.v,before.box),points=pair.points;
 await page.evaluate(()=>{window.__e02TouchEvents=[];});
 const touchEnvironment=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,
  hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
 must(touchEnvironment.maxTouchPoints>=2,'Chromium Web context does not expose two native touch points',touchEnvironment);
 // M11-proven ordered start: one touch point first, confirm its trusted pointerdown
 // and actual canvas capture, then add the second active point.
 let first={...points[0]};
 await touchDispatch(cdp,'touchStart',[first]);
 await waitForPinchDown(page,1);
 let down1=(await events(page)).filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
 must(down1.length>=1,'First trusted touch did not land on canvas',{down1,hits:pair.hits,trace:await events(page)});
 let cap1=await captureStatus(page,host,[down1.at(-1).pointerId]);
 let nudge=null;
 if(!cap1[0]?.hasPointerCapture||!cap1[0]?.gotPointerCapture){
  // Some browser builds expose pending capture after the first actual move.
  // Nudge one physical CSS pixel, still inside the verified blank canvas region.
  nudge={id:first.id,x:first.x+1,y:first.y+1};
  const nudgeHit=await canvasHitTests(page,host,[{id:'first-contact-capture-nudge',...nudge}]);
  must(nudgeHit.every(h=>h.targetCanvas&&h.insideCanvasRect),'Capture nudge left the actual canvas',{nudgeHit});
  await touchDispatch(cdp,'touchMove',[nudge]);first=nudge;
  await page.waitForTimeout(60);
  cap1=await captureStatus(page,host,[down1.at(-1).pointerId]);
 }
 must(cap1[0]?.hasPointerCapture&&cap1[0]?.gotPointerCapture,
  'First trusted canvas touch lacks actual pointer capture after down/one-pixel move',{cap1,trace:await events(page),hits:pair.hits,nudge});
 // Add contact 2 while the first remains active at its verified current position.
 await touchDispatch(cdp,'touchStart',[first,points[1]]);
 await waitForPinchDown(page,2);
 let downs=(await events(page)).filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
 must(downs.length>=2&&new Set(downs.map(e=>e.pointerId)).size>=2,
  'Two ordered trusted contacts did not both begin on the actual canvas',{downs,hits:pair.hits,trace:await events(page)});
 let ids=[...new Set(downs.map(e=>e.pointerId))].slice(0,2);
 let captures=await captureStatus(page,host,ids);
 if(!captures.every(x=>x.hasPointerCapture&&x.gotPointerCapture)){
  // A minimal real move on both active contacts lets the browser finish pending
  // capture before the pinch; both contacts remain in the same touch sequence.
  const move=[{id:first.id,x:first.x+1,y:first.y+1},{id:points[1].id,x:points[1].x+1,y:points[1].y+1}];
  const moveHits=await canvasHitTests(page,host,move.map(p=>({id:'capture-move-'+p.id,...p})));
  must(moveHits.every(h=>h.targetCanvas&&h.insideCanvasRect),'Capture move left the verified canvas',{moveHits});
  await touchDispatch(cdp,'touchMove',move);first=move[0];points[1]=move[1];
  await page.waitForTimeout(60);captures=await captureStatus(page,host,ids);
 }
 must(captures.length>=2&&captures.every(x=>x.hasPointerCapture&&x.gotPointerCapture),
  'Both distinct trusted canvas contacts lack actual pointer capture',{captures,trace:await events(page),hits:pair.hits});
 const downsBeforeMove=(await events(page)).filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch');
 must(downsBeforeMove.length>=2&&new Set(downsBeforeMove.map(e=>e.pointerId)).size>=2&&downsBeforeMove.every(e=>e.targetCanvas),
  'Two ordered trusted contacts did not both begin on the actual canvas',{downs:downsBeforeMove,hits:pair.hits});
 const startVector={x:points[1].x-first.x,y:points[1].y-first.y};
 const startSpan=Math.hypot(startVector.x,startVector.y);
 must(startSpan>8,'Pinch contacts are too close for a meaningful gesture',{startSpan,points});
 const pinchFactor=1.18,mid={x:(first.x+points[1].x)/2,y:(first.y+points[1].y)/2};
 // Scale the measured initial vector by only 18%. The former fixed 42→65px
 // half-span inflated a ~42px pair to ~130px (over 3× zoom), pushing the live
 // probe under the floating scope dock. Keep both contacts centered on their
 // actual canvas-safe midpoint and preserve the pair orientation.
 for(let i=1;i<=8;i++){
  const u=i/8,factor=1+(pinchFactor-1)*u;
  await touchDispatch(cdp,'touchMove',[
   {id:first.id,x:mid.x-startVector.x*factor/2,y:mid.y-startVector.y*factor/2},
   {id:points[1].id,x:mid.x+startVector.x*factor/2,y:mid.y+startVector.y*factor/2}
  ]);
 }
 await touchDispatch(cdp,'touchEnd',[]);await page.waitForTimeout(200);
 const after=await read(page,host),ev=await events(page);
 const down=ev.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'),
  caps=ev.filter(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.captured),
  ups=ev.filter(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch');
 must(down.length>=2&&new Set(down.map(e=>e.pointerId)).size>=2&&down.every(e=>e.targetCanvas),
  'Two distinct trusted touch pointerdowns on the canvas absent',{down,ev,hits:pair.hits});
 must(caps.length>=2&&new Set(caps.map(e=>e.pointerId)).size>=2&&caps.every(e=>e.targetCanvas)&&
  ups.length>=2&&new Set(ups.map(e=>e.pointerId)).size>=2&&ups.every(e=>e.targetCanvas),
  'Both native touch pointers were not captured and released distinctly',{caps,ups,ev});
 must(Math.abs(after.v.scale-before.v.scale)>.03||Math.abs(after.v.offsetX-before.v.offsetX)>2||Math.abs(after.v.offsetY-before.v.offsetY)>2,
  'Real two-contact gesture did not change the measured camera',{before:before.v,after:after.v});
 const measuredScaleRatio=after.v.scale/before.v.scale;
 must(Number.isFinite(measuredScaleRatio)&&measuredScaleRatio>0.8&&measuredScaleRatio<1.4,
  'Modest native pinch unexpectedly produced a large camera scale jump',{before:before.v,after:after.v,measuredScaleRatio,pinchFactor});
 eqStaticPhysics('pinch must not mutate simulation',before.s,after.s);
 return{before:before.v,after:after.v,pinchFactor,startSpan,measuredScaleRatio,anchor:mid,points:points.map(p=>({x:p.x,y:p.y,id:p.id})),domTargets:pair.hits,
  rejectedCandidates:pair.rejectedCandidates,touchEnvironment,startup:{touchEnvironment,firstPointerDown:down1.at(-1),firstCapture:cap1,nudge},
  pointerEvents:{down,captured:caps,released:ups}};
}
async function setOilLayer(page,host,visible){
 if(host==='file'){
  const e=page.getByTestId('sf-layer-oilDrop');must(await e.count()===1,'Standalone oilDrop layer switch missing');
  if(await e.isChecked()!==visible)await e.click();
 }else{
  const details=page.locator('details').filter({hasText:'更多参数与图层'}).first();
  must(await details.count()===1,'Web layer disclosure missing');
  if(!(await details.evaluate(e=>e.open)))await details.locator('summary').click();
  const e=page.locator('[data-testid="right-control-panel"] label').filter({hasText:'密立根油滴与 P 点电势探针'}).locator('input[type="checkbox"]');
  must(await e.count()===1,'Web oilDrop layer switch missing');
  if(await e.isChecked()!==visible)await e.click();
 }
 await page.waitForTimeout(120);
}
async function canvasTarget(page,host,p,kind,fraction){
 const {v,box}=await read(page,host),g=geometry(p),halfD=g.h;
 let w;
 if(kind==='drop')w={x:g.dropX,y:-halfD+2*halfD*p.dropStartFrac};
 else if(kind==='probe')w={x:g.probeX,y:-halfD+2*halfD*p.probeFracP};
 else if(kind==='gap')w={x:-1.74,y:halfD};
 else throw Error('Unknown handle '+kind);
 const toWorld=kind==='drop'?{x:g.dropX,y:-halfD+2*halfD*fraction}:
  kind==='probe'?{x:g.probeX,y:-halfD+2*halfD*fraction}:
  {x:-1.74,y:Math.max(.002,fraction/1000)*DISPLAY/2};
 const from=mapPoint(v,box,w),to=mapPoint(v,box,toWorld);
 const targetHits=await canvasHitTests(page,host,[{id:'handle-start',...from},{id:'handle-destination',...to}]);
 must(targetHits.every(h=>h.targetCanvas&&h.insideCanvasRect),'Rendered direct-manipulation endpoints do not hit the actual canvas',{host,kind,targetHits,v,box});
 return{from,to,targetHits,renderer:{view:v,box,worldFrom:w,worldTo:toWorld}};
}
async function screenshot(page,host,name){
 const f=path.join(OUT,host+'-'+name+'.png'),bytes=await page.screenshot({path:f,fullPage:true});
 return{...fileHash(f),bytes:bytes.length};
}
async function selectLayerHiddenNoop(page,cdp,host){
 const before=await read(page,host),frac=await value(page,host,'dropStartFrac'),p={distanceMm:before.s.distanceMm,areaRatioS:before.s.areaRatioS,dropStartFrac:frac};
 const g=geometry(p),from=mapPoint(before.v,before.box,{x:g.dropX,y:-g.h+2*g.h*frac});
 const visibleLayerTarget=await canvasHitTests(page,host,[{id:'visible-drop-handle',...from}]);
 must(visibleLayerTarget.every(x=>x.targetCanvas&&x.insideCanvasRect),'Oil-drop handle location must hit the actual rendered canvas',{visibleLayerTarget});
 await setOilLayer(page,host,false);
 await page.mouse.move(from.x,from.y);await page.waitForTimeout(80);
 const cursor=await page.getByTestId(hostId(host)).evaluate(e=>getComputedStyle(e).cursor);
 must(cursor!=='pointer','Hidden oilDrop layer still advertises a draggable handle',{cursor,host});
 await page.evaluate(()=>{window.__e02TouchEvents=[];});
 await touchDispatch(cdp,'touchStart',[{...from,id:55}]);await touchDispatch(cdp,'touchEnd',[]);await page.waitForTimeout(100);
 const after=await read(page,host),afterFrac=await value(page,host,'dropStartFrac'),ev=await events(page);
 close('hidden oilDrop layer preserves initial-height parameter',afterFrac,frac,1e-12);
 close('hidden oilDrop layer preserves actual drop height',after.s.dropHeightMm,before.s.dropHeightMm,1e-9);
 must(ev.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'),'Hidden-layer negative control did not deliver a real touch',{ev});
 await setOilLayer(page,host,true);
 return{requiredLayer:'oilDrop',handle:'drop-initial-height',visibleLayerTarget,hiddenCursor:cursor,parameterBefore:frac,parameterAfter:afterFrac,
  dropHeightBefore:before.s.dropHeightMm,dropHeightAfter:after.s.dropHeightMm,screenshot:await screenshot(page,host,'oil-layer-hidden-noop')};
}
async function auditWeb(browser,url,allowedOrigin){
 const out={status:'HOLD',url,errors:{console:[],page:[],external:[]},checks:{}};
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
 await ctx.route('**/*',r=>{let u;try{u=new URL(r.request().url());}catch{out.errors.external.push(r.request().url());return r.abort();}
  if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==allowedOrigin){out.errors.external.push(u.href);return r.abort();}
  return r.continue();});
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 const cdp=await ctx.newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 page.on('console',m=>{if(m.type()==='error')out.errors.console.push(m.text());});page.on('pageerror',e=>out.errors.page.push(e.message));
 try{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return c&&c.dataset.capacitorRendered&&c.dataset.capacitorView;},hostId('web'),{timeout:30000});
  out.touchEnvironment=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
  must(out.touchEnvironment.maxTouchPoints>=2,'Two-contact Web Chromium emulation not active before E02 pinch',out.touchEnvironment);
  await selectBalance(page,'web');await attachEvents(page,'web');
  const start=await read(page,'web');out.checks.stock={time:start.s.t,distanceMm:start.s.distanceMm,dropHeightMm:start.s.dropHeightMm,dropAcceleration:start.s.dropAcceleration,
   physicsOracle:await checkReadouts(page,'web',start.s,{distanceMm:20,areaRatioS:1,dielectricEr:1,switchMode:'closed-const-u',sourceVoltageU0:200,groundMode:'bottom',dropChargeSteps:2,dropMassScale:1,dropStartFrac:.5},'Web balance stock'),
   screenshot:await screenshot(page,'web','stock')};
  out.checks.nativePinch=await nativePinch(page,cdp,'web');
  out.checks.cameraAwareProbeBeforeTime={
   ...await (async()=>{const before=await read(page,'web'),frac=await value(page,'web','probeFracP'),p={distanceMm:before.s.distanceMm,areaRatioS:before.s.areaRatioS,dropStartFrac:await value(page,'web','dropStartFrac'),probeFracP:frac};
    const target=.70,pts=await canvasTarget(page,'web',p,'probe',target),gesture=await touchDrag(page,cdp,'web',pts.from,pts.to,51);
    await waitForRendered(page,'web',{kind:'probe',fraction:target,time:0});
    const after=await read(page,'web'),next=await value(page,'web','probeFracP');
    close('probe snapped target',next,target,1e-9);
    for(const k of ['t','distanceMm','dropHeightMm','dropVyMmS','dropAcceleration','fieldEy','chargeNC','dropChargeC','dropElectricForceN','dropWeightN'])close('camera-aware probe invariant '+k,after.s[k],before.s[k],1e-9);
    must(Math.abs(after.s.phiPV-before.s.phiPV)>1,'P-point observation did not change visibly',{before:before.s.phiPV,after:after.s.phiPV});
    return{fromFrac:frac,toFrac:next,before:before.s,after:after.s,targetHits:pts.targetHits,pointer:gesture,screenshot:await screenshot(page,'web','camera-aware-probe-t0')};
   })()
  };
  const gapBefore=await read(page,'web'),gapParams={distanceMm:gapBefore.s.distanceMm,areaRatioS:gapBefore.s.areaRatioS,dropStartFrac:await value(page,'web','dropStartFrac'),probeFracP:await value(page,'web','probeFracP'),dielectricEr:gapBefore.s.dielectricEr,switchMode:gapBefore.s.switchMode,sourceVoltageU0:gapBefore.s.sourceVoltageU0,groundMode:gapBefore.s.groundMode,dropChargeSteps:gapBefore.s.dropChargeSteps,dropMassScale:1};
  const gapPts=await canvasTarget(page,'web',gapParams,'gap',24),gapGesture=await touchDrag(page,cdp,'web',gapPts.from,gapPts.to,52);
  await waitForRendered(page,'web',{kind:'gap',distanceMm:24});
  const gapAfter=await read(page,'web'),gapExpected=expected({...gapParams,distanceMm:24});
  close('constant-voltage gap edit U',gapAfter.s.voltageV,gapExpected.U,1e-9);
  close('constant-voltage gap edit E_y',gapAfter.s.fieldEy,gapExpected.Ey,1e-9);
  close('constant-voltage gap edit Q',gapAfter.s.chargeNC,gapExpected.Q*1e9,1e-9);
  close('constant-voltage gap edit height acceleration',gapAfter.s.dropAcceleration,gapExpected.accel,2e-7);
  const afterGapView=gapAfter.v,beforeGapView=gapBefore.v;
  must(Math.abs(afterGapView.scale-beforeGapView.scale)<1e-8&&Math.abs(afterGapView.offsetX-beforeGapView.offsetX)<1e-6&&Math.abs(afterGapView.offsetY-beforeGapView.offsetY)<1e-6,
   'Manual camera was unexpectedly discarded by direct gap edit',{before:beforeGapView,after:afterGapView});
  out.checks.cameraAwarePlateGap={before:gapBefore.s,after:gapAfter.s,oracle:gapExpected,targetHits:gapPts.targetHits,pointer:gapGesture,viewPreserved:true,
   visible:{voltage:await shown(page,'web','voltageV'),field:await shown(page,'web','fieldEy'),charge:await shown(page,'web','chargeNC')},screenshot:await screenshot(page,'web','camera-aware-gap-t0')};
  await selectBalance(page,'web'); // restores the independently balanced stock and resets time.
  await attachEvents(page,'web');
  await page.getByTestId('btn-play-pause').first().click();
  await waitForRendered(page,'web',{kind:'timeAtLeast',time:.12});
  await page.getByTestId('btn-play-pause').first().click();await page.waitForTimeout(100);
  const liveBefore=await read(page,'web');must(liveBefore.s.t>=.12&&liveBefore.s.oilDropEnabled,'Live probe case never reached an actual propagated time',{s:liveBefore.s});
  const liveP={distanceMm:liveBefore.s.distanceMm,areaRatioS:liveBefore.s.areaRatioS,dropStartFrac:await value(page,'web','dropStartFrac'),probeFracP:await value(page,'web','probeFracP')};
  const livePts=await canvasTarget(page,'web',liveP,'probe',.70),liveGesture=await touchDrag(page,cdp,'web',livePts.from,livePts.to,53);
  await waitForRendered(page,'web',{kind:'probe',fraction:.70,time:liveBefore.s.t});
  const liveAfter=await read(page,'web');close('live probe t frozen',liveAfter.s.t,liveBefore.s.t,1e-9);
  for(const k of ['dropHeightMm','dropVyMmS','dropAcceleration','dropChargeC','dropElectricForceN','dropWeightN','fieldEy','chargeNC','voltageV'])
   close('live probe must preserve '+k,liveAfter.s[k],liveBefore.s[k],1e-8);
  must(Math.abs(liveAfter.s.phiPV-liveBefore.s.phiPV)>1,'Live probe φP did not change',{before:liveBefore.s.phiPV,after:liveAfter.s.phiPV});
  out.checks.liveProbeAfterTime={time:liveBefore.s.t,before:liveBefore.s,after:liveAfter.s,targetHits:livePts.targetHits,pointer:liveGesture,
   screenshot:await screenshot(page,'web','live-probe-after-time')};
  must(!out.errors.console.length&&!out.errors.page.length&&!out.errors.external.length,'Web page errors or external requests detected',out.errors);
  out.status='SCOPED_PASS';
 }catch(e){out.failure=String(e.stack||e);out.status='HOLD';try{out.failureScreenshot=await screenshot(page,'web','HOLD');}catch{}}
 finally{await ctx.close();}
 return out;
}
async function auditFile(browser,fileUrl){
 const out={status:'HOLD',url:fileUrl,errors:{console:[],page:[],external:[]},checks:{}};
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',hasTouch:true});
 await ctx.setOffline(true);
 await ctx.route('**/*',r=>{let u;try{u=new URL(r.request().url());}catch{out.errors.external.push(r.request().url());return r.abort();}
  if(u.protocol==='http:'||u.protocol==='https:'){out.errors.external.push(u.href);return r.abort();}
  return r.continue();});
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('console',m=>{if(m.type()==='error')out.errors.console.push(m.text());});page.on('pageerror',e=>out.errors.page.push(e.message));
 try{
  await page.goto(fileUrl,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return c&&c.dataset.capacitorRendered&&c.dataset.capacitorView;},hostId('file'),{timeout:30000});
  await selectBalance(page,'file');await attachEvents(page,'file');
  const stock=await read(page,'file'),p={distanceMm:stock.s.distanceMm,areaRatioS:stock.s.areaRatioS,dielectricEr:stock.s.dielectricEr,
   switchMode:stock.s.switchMode,groundMode:stock.s.groundMode,sourceVoltageU0:stock.s.sourceVoltageU0,
   dropStartFrac:await value(page,'file','dropStartFrac'),probeFracP:await value(page,'file','probeFracP'),
   dropChargeSteps:stock.s.dropChargeSteps,dropMassScale:1};
  out.checks.stock={time:stock.s.t,dropHeightMm:stock.s.dropHeightMm,physicsOracle:await checkReadouts(page,'file',stock.s,p,'File balance stock'),
   screenshot:await screenshot(page,'file','stock')};
  const cdp=await ctx.newCDPSession(page);
  const target=.65,pts=await canvasTarget(page,'file',p,'drop',target),gesture=await touchDrag(page,cdp,'file',pts.from,pts.to,61);
  await waitForRendered(page,'file',{kind:'dropHeight',heightMm:p.distanceMm*target});
  const moved=await read(page,'file'),newFrac=await value(page,'file','dropStartFrac');
  close('standalone touch initial-height fraction',newFrac,target,1e-9);
  close('standalone actual drop height',moved.s.dropHeightMm,p.distanceMm*target,1e-8);
  close('standalone height edit leaves initial velocity zero',moved.s.dropVyMmS,0,1e-9);
  const p2={...p,dropStartFrac:target};
  const oracle=await checkReadouts(page,'file',moved.s,p2,'File after initial-height touch');
  out.checks.nativeInitialDropHeight={before:stock.s,after:moved.s,parameterBefore:p.dropStartFrac,parameterAfter:newFrac,oracle,targetHits:pts.targetHits,pointer:gesture,
   screenshot:await screenshot(page,'file','initial-drop-height-touch')};
  out.checks.hiddenLayerNoop=await selectLayerHiddenNoop(page,cdp,'file');
  await page.getByTestId('sf-play-pause').first().click();
  await waitForRendered(page,'file',{kind:'timeAtLeast',time:.12});
  await page.getByTestId('sf-play-pause').first().click();await page.waitForTimeout(100);
  const late=await read(page,'file'),lateFrac=await value(page,'file','dropStartFrac');
  must(late.s.t>=.12,'Standalone initial-only case did not advance',{t:late.s.t});
  const lg=geometry({...p,dropStartFrac:lateFrac}),latePoint=mapPoint(late.v,late.box,{x:lg.dropX,y:-lg.h+2*lg.h*lateFrac});
  const lateTarget=await canvasHitTests(page,'file',[{id:'late-initial-drop-handle',...latePoint}]);
  must(lateTarget.every(x=>x.targetCanvas&&x.insideCanvasRect),'Late initial-only handle must target the actual canvas',{lateTarget});
  await page.evaluate(()=>{window.__e02TouchEvents=[];});
  await touchDispatch(cdp,'touchStart',[{...latePoint,id:62}]);await touchDispatch(cdp,'touchEnd',[]);await page.waitForTimeout(100);
  const afterLate=await read(page,'file'),afterLateFrac=await value(page,'file','dropStartFrac');
  close('initial-height edit is unavailable after time starts',afterLateFrac,lateFrac,1e-12);
  close('late forbidden edit preserves drop height',afterLate.s.dropHeightMm,late.s.dropHeightMm,1e-9);
  close('late forbidden edit preserves simulation time',afterLate.s.t,late.s.t,1e-9);
  out.checks.initialOnlyGate={time:late.s.t,parameterBefore:lateFrac,parameterAfter:afterLateFrac,targetHits:lateTarget,
   dropHeightBefore:late.s.dropHeightMm,dropHeightAfter:afterLate.s.dropHeightMm,events:await events(page),
   screenshot:await screenshot(page,'file','initial-only-after-time-noop')};
  const singleFileSource=fs.readFileSync('apps/singlefile-exporter/src/SingleFileApp.tsx','utf8');
  const cameraLine=singleFileSource.match(/const nativeCameraGestures\s*=\s*([^;]+);/);
  const cameraEnabled=Boolean(cameraLine&&/\bcapacitorSlice\b/.test(cameraLine[1]));
  out.capabilities={standaloneCameraGesture:'NOT_RUN',reason:cameraEnabled?'Source now includes capacitorSlice in its nativeCameraGestures allow-list; this audit deliberately does not infer support without exercising it.':'Pinned SingleFileApp nativeCameraGestures allow-list excludes capacitorSlice; standalone pinch/pan is not enabled by this source.'};
  must(!out.errors.console.length&&!out.errors.page.length&&!out.errors.external.length,'Standalone page errors or network requests detected',out.errors);
  out.status='SCOPED_PASS';
 }catch(e){out.failure=String(e.stack||e);out.status='HOLD';try{out.failureScreenshot=await screenshot(page,'file','HOLD');}catch{}}
 finally{await ctx.close();}
 return out;
}
let server=null,browser=null,fatal=null;
try{
 report.provenance.head=git(['rev-parse','HEAD']);
 for(const f of sourceFiles)report.provenance.sourceBlobs[f]=git(['rev-parse','HEAD:'+f]);
 report.provenance.scriptSha256=sha(fs.readFileSync(fileURLToPath(import.meta.url)));
 if(html)report.provenance.standalone.sha256=sha(fs.readFileSync(html));
 if(!args['web-origin']){server=await startDistServer();args['web-origin']=server.origin;}
 const origin=new URL(args['web-origin']);if(!['http:','https:'].includes(origin.protocol))throw Error('--web-origin must be HTTP(S).');
 const web=new URL('/PhysForge/',origin);web.searchParams.set('model',MODEL);web.searchParams.set('audit','direct-e02-gesture-delta');
 browser=await launchBrowser();
 report.environments.web=await auditWeb(browser,web.href,origin.origin);
 report.environments.file=WEB_ONLY?{status:'NOT_RUN_WEB_ONLY',reason:'Separate existing file-origin proof retained; no file host rerun in this Web-only pass.'}:
  await auditFile(browser,pathToFileURL(html).href);
 const ok=report.environments.web.status==='SCOPED_PASS'&&(WEB_ONLY||report.environments.file.status==='SCOPED_PASS');
 report.status=WEB_ONLY?(ok?'WEB_ONLY_SCOPED_PASS':'HOLD'):(ok?'SCOPED_PASS':'HOLD');
 report.limitations=[
  'One Chromium browser context, 1440x900 CSS viewport and DPR 1; CDP-generated isTrusted touch pointer events are browser events, not physical touch hardware.',
  'Standalone file camera gesture remains NOT_RUN; no silent mouse fallback.',
  ...(WEB_ONLY?['Disconnected standalone host was deliberately not rerun in --web-only=true mode.']:[]),
  'Only the millikan-oil-drop-balance initial-state and live-observation roles are touched; this does not repeat/requalify any of the eight prior representative stock rows.',
  'Build-to-source identity is UNKNOWN unless PHYSFORGE_BUILD_SHA is supplied and independently matched.',
  'Full E02 A-G/whole-model strict acceptance, other browser engines, mobile layouts, full-screen/projector, high-DPI, and physical devices remain NOT_RUN.'
 ];
}catch(e){fatal=e;report.status='HOLD';report.failure=String(e.stack||e);}
finally{
 report.completedAt=new Date().toISOString();
 try{report.outputs=fs.readdirSync(OUT).filter(n=>n.endsWith('.png')).map(n=>fileHash(path.join(OUT,n)));}catch{report.outputs=[];}
 const f=path.join(OUT,'dot-direct-e02-gesture-delta.json');fs.writeFileSync(f,JSON.stringify(report,null,2));report.receipt=fileHash(f);
 console.log(JSON.stringify(report,null,2));
 if(browser)await browser.close();if(server?.server)await new Promise(r=>server.server.close(r));
}
if(fatal||!['SCOPED_PASS','WEB_ONLY_SCOPED_PASS'].includes(report.status))process.exitCode=1;
