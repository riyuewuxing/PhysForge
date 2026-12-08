#!/usr/bin/env node
// Scoped, stock-anchored direct-manipulation audit for three safe M01 classroom rows.
// Uses an existing public web dist and exact standalone exports; no CI, Actions, local device,
// private build, full-model signoff, or excluded inclined/downward preset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASE='fb5953be4d12db9c23821825a3e64c3f3d1e1635';
const MODEL='mech-block-conveyor';
const G=9.8;
const OUT=path.resolve(process.env.PF_M01_OUT||'artifacts/dot-direct-m01-conveyor-stock-delta');
const FIXTURES=path.join(OUT,'fixtures');
const SHOTS=path.join(OUT,'screenshots');
const args=new Set(process.argv.slice(2));
if(args.has('--help')){
  console.log('Uses existing public web dist and generates standalone fixtures. No Actions/build. Optional --web-only or --file-only. Output: artifacts/dot-direct-m01-conveyor-stock-delta.');
  process.exit(0);
}
const HOSTS=args.has('--web-only')?['web']:args.has('--file-only')?['file']:['web','file'];
if(args.has('--web-only')&&args.has('--file-only'))throw new Error('Choose at most one host filter.');
const ROWS=[
 {id:'conveyor-horizontal-startup',mode:'conveyor',params:{massBlock:2,muBlockCarrier:.25,inclineDeg:0,beltVelocity:4,blockInitialV:0},edit:{handle:'carrier-initial-velocity',key:'beltVelocity',from:4,to:3}},
 {id:'conveyor-misconception-positive-friction',mode:'conveyor',params:{massBlock:1.5,muBlockCarrier:.3,inclineDeg:0,beltVelocity:5,blockInitialV:0},edit:{handle:'carrier-initial-velocity',key:'beltVelocity',from:5,to:4}},
 {id:'plank-smooth-ground-momentum',mode:'plank',params:{massBlock:2,massPlank:4,muBlockCarrier:.2,muGround:0,blockInitialV:6,plankInitialV:0,externalForcePlank:0},edit:{handle:'block-initial-velocity',key:'blockInitialV',from:6,to:4.5}}
];
const scope=new Set(ROWS.map(r=>r.id));
const report={
 schema:'physforge.dot-direct-m01-conveyor-stock-delta.v1',
 mission:'M01 only: three previously unscoped benign conveyor/plank stock rows; independent stock and native-input physics audit.',
 sourceBase:BASE,model:MODEL,hosts:HOSTS,
 scope:ROWS.map(r=>r.id),
 excluded:['conveyor-inclined-downward-break (already scoped; do not replay)','all other M01 rows or models','finite-support impacts','real conveyor apparatus or operational advice','full A-G/full-model/strict ledger signoff'],
 modelAssumptions:['Classroom Coulomb model with μs=μk as specified by the engine; no belt or block rotation, no belt inertia, g=9.8 m/s².','First two rows are horizontal, constant-speed infinite conveyor with initially slower block; motor work, positive block friction work, and slip heat are kept distinct.','Third row is a two-body horizontal block/plank system on a frictionless ground; only internal block–plank friction acts, so total horizontal momentum is conserved.'],
 rows:[],externalHttp:[],status:'INCOMPLETE',
 provenance:{expectedBase:BASE,head:null,mergeBase:null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null,sourceFiles:{},webDist:null,fixtures:{},scriptSha256:null},
 outputs:{screenshots:[],report:null},
 limitations:['One Chromium build and 1280×900 CSS viewport; touch hardware, other engines, compact/fullscreen, high-DPI, projectors and classroom devices NOT_RUN.','Playback samples are genuine rendered canvas readbacks at captured simulation time; no claims about unsampled intermediate frames.','No formal whole-model A–G/ledger acceptance; this receipt is only the named stock rows and direct input deltas.','Finite support, endpoint impacts, inclined conveyors and other model/preset families are excluded.']
};
fs.mkdirSync(FIXTURES,{recursive:true});fs.mkdirSync(SHOTS,{recursive:true});
const sha256=b=>createHash('sha256').update(b).digest('hex');
const hashFile=f=>fs.existsSync(f)?sha256(fs.readFileSync(f)):null;
function git(args){try{return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function must(ok,msg,detail){assert.ok(ok,msg+(detail===undefined?'':': '+JSON.stringify(detail)));}
function close(actual,expected,tol=2e-5){return Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tol;}
const canvasId=host=>host==='web'?'simulation-canvas':'sf-canvas';
const paramId=(host,key)=>(host==='web'?'param-slider-':'sf-param-')+key;
function fields(row){return Object.keys(row.params);}
function lockTime(p){
 if(p.systemMode==='conveyor'){
  const a=p.muBlockCarrier*G;
  return (p.beltVelocity-p.blockInitialV)/a;
 }
 const a=p.muBlockCarrier*G*(1+p.massBlock/p.massPlank);
 return (p.blockInitialV-p.plankInitialV)/a;
}
function physicsOracle(p,t){
 const M=p.massBlock,mu=p.muBlockCarrier,tl=lockTime(p),active=Math.max(0,Math.min(t,tl));
 if(p.systemMode==='conveyor'){
  const f=mu*M*G,a=f/M,v0=p.blockInitialV,vB0=p.beltVelocity;
  const xAt=v0*tl+.5*a*tl*tl;
  const slipAt=(vB0-v0)*tl-.5*a*tl*tl;
  const xBlock=t<=tl?v0*t+.5*a*t*t:xAt+vB0*(t-tl);
  const xCarrier=vB0*t;
  const vBlock=t<tl-1e-8?v0+a*t:vB0;
  const slip=t<=tl?(vB0-v0)*t-.5*a*t*t:slipAt;
  const friction=t<tl-1e-8?f:0;
  const heat=f*Math.max(0,slip);
  const motor=f*vB0*active;
  const kinetic=.5*M*vBlock*vBlock;
  return{t,lockTime:tl,xBlock,xCarrier,vBlock,vCarrier:vB0,relativeDisplacement:xBlock-xCarrier,relativeScratch:Math.max(0,slip),
   frictionOnBlockN:friction,groundFrictionN:0,accelerationBlock:t<tl-1e-8?a:0,accelerationCarrier:0,
   frictionHeat:heat,groundHeat:0,carrierWork:motor,kineticEnergy:kinetic,potentialEnergy:0,totalMechanicalEnergy:kinetic,
   coMovingLocked:t>=tl-1e-8?1:0,plankStopped:0,frictionWorkOnBlock:friction*xBlock};
 }
 const N=p.massPlank,f=mu*M*G,aB=-f/M,aP=f/N,vB0=p.blockInitialV,vP0=p.plankInitialV;
 const xBAt=vB0*tl+.5*aB*tl*tl,xPAt=vP0*tl+.5*aP*tl*tl;
 const slipAt=(vB0-vP0)*tl-.5*(f/M+f/N)*tl*tl;
 const common=(M*vB0+N*vP0)/(M+N);
 const xBlock=t<=tl?vB0*t+.5*aB*t*t:xBAt+common*(t-tl);
 const xCarrier=t<=tl?vP0*t+.5*aP*t*t:xPAt+common*(t-tl);
 const vBlock=t<tl-1e-8?vB0+aB*t:common,vCarrier=t<tl-1e-8?vP0+aP*t:common;
 const slip=t<=tl?(vB0-vP0)*t-.5*(f/M+f/N)*t*t:slipAt;
 const heat=f*Math.max(0,slip),kinetic=.5*M*vBlock*vBlock+.5*N*vCarrier*vCarrier;
 return{t,lockTime:tl,xBlock,xCarrier,vBlock,vCarrier,relativeDisplacement:xBlock-xCarrier,relativeScratch:Math.max(0,slip),
  frictionOnBlockN:t<tl-1e-8?-f:0,groundFrictionN:0,accelerationBlock:t<tl-1e-8?aB:0,accelerationCarrier:t<tl-1e-8?aP:0,
  frictionHeat:heat,groundHeat:0,carrierWork:0,kineticEnergy:kinetic,potentialEnergy:0,totalMechanicalEnergy:kinetic,
  coMovingLocked:t>=tl-1e-8?1:0,plankStopped:0,totalMomentum:M*vBlock+N*vCarrier,initialMomentum:M*vB0+N*vP0,frictionWorkOnBlock:(t<tl-1e-8?-f:0)*xBlock};
}
async function readState(page,host){
 const c=page.getByTestId(canvasId(host));
 const [raw,view,box]=await Promise.all([c.getAttribute('data-contact-rendered'),c.getAttribute('data-contact-viewport'),c.boundingBox()]);
 const frame=raw?JSON.parse(raw):null,viewport=view?JSON.parse(view):null;
 must(frame&&viewport&&box&&viewport.width>0&&viewport.height>0&&viewport.scale>0,'Missing rendered contact state or measured viewport',{host,frame,viewport,box});
 return{frame,viewport,rect:box,cursor:await c.evaluate(e=>e.style.cursor)};
}
async function readInput(page,host,key){
 const e=page.getByTestId(paramId(host,key));must(await e.count()===1,'Missing exact model parameter slider',{host,key});
 return Number(await e.inputValue());
}
async function openPanel(page,host){
 if(host==='web')must(await page.getByTestId('right-control-panel').isVisible(),'Web parameter panel unavailable');
 else{
  const p=page.getByTestId('sf-parameter-panel');
  if(await p.getAttribute('hidden')!==null)await page.getByTestId('sf-toggle-parameters').click();
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sf-parameter-panel"]');return e&&!e.hidden;});
 }
}
async function selectPreset(page,host,row){
 await openPanel(page,host);
 if(host==='web')await page.getByTestId('preset-select').selectOption(row.id);
 else await page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+row.id+'"]').click();
 const id=canvasId(host);
 await page.waitForFunction(({id,mode})=>{const e=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(e?.getAttribute('data-contact-rendered')||'null');return f&&f.mode===mode&&f.t===0;},{id,mode:row.mode},{timeout:20000});
 await page.waitForTimeout(120);
 for(const key of fields(row)){const actual=await readInput(page,host,key);must(close(actual,row.params[key],1e-8),'Stock UI parameter differs from exact authored preset',{id:row.id,key,actual,expected:row.params[key]});}
 const state=await readState(page,host);
 must(state.frame.terminal===0,'Stock preset must be on its non-terminal classroom phase',{id:row.id,frame:state.frame});
 return state;
}
function worldToClient(state,w){
 const v=state.viewport,ppm=.24*Math.min(v.width,v.height)*v.scale;
 const lx=.45*v.width+v.offsetX+w.x*ppm,ly=.5*v.height+v.offsetY-w.y*ppm;
 return{x:state.rect.x+lx*state.rect.width/v.width,y:state.rect.y+ly*state.rect.height/v.height};
}
function vectorPoints(state,row,target){
 if(row.edit.handle==='carrier-initial-velocity'){
  const n=row.mode==='conveyor'?-.52-.62:-.3-.62,ox=state.frame.xCarrier;
  return{origin:{x:ox,y:n},from:{x:ox+.3*row.edit.from,y:n},to:{x:ox+.3*target,y:n}};
 }
 const oy=.63,ox=state.frame.xBlock;
 return{origin:{x:ox,y:oy},from:{x:ox+.3*row.edit.from,y:oy},to:{x:ox+.3*target,y:oy}};
}
async function screenshot(page,host,row,phase){
 const target=path.join(SHOTS,host+'-'+row.id+'-'+phase+'.png'),bytes=await page.screenshot({path:target,fullPage:true,animations:'disabled'});
 const result={path:path.relative(OUT,target),bytes:bytes.length,sha256:sha256(bytes)};
 report.outputs.screenshots.push(result);return result;
}
async function verifyFrame(row,p,frame,label){
 const o=physicsOracle(p,frame.t);
 const numeric=['xBlock','xCarrier','vBlock','vCarrier','relativeDisplacement','relativeScratch','frictionOnBlockN','groundFrictionN','accelerationBlock','accelerationCarrier','frictionHeat','groundHeat','carrierWork','kineticEnergy','potentialEnergy','totalMechanicalEnergy','coMovingLocked','plankStopped'];
 for(const k of numeric)must(close(frame[k],o[k],k==='xBlock'||k==='xCarrier'||k==='relativeScratch'?3e-4:k==='coMovingLocked'||k==='plankStopped'?1e-8:2e-4),label+' independent oracle '+k,{actual:frame[k],expected:o[k],t:frame.t});
 must(frame.terminal===0,label+' unexpectedly reached finite support edge',{terminal:frame.terminal});
 if(p.systemMode==='conveyor'){
  must(frame.frictionOnBlockN>=0&&frame.xBlock>=-1e-8,label+' horizontal block friction should do non-negative work',{f:frame.frictionOnBlockN,x:frame.xBlock});
  if(frame.t<o.lockTime-1e-5){must(frame.frictionOnBlockN>0&&frame.accelerationBlock>0,label+' pre-lock friction direction/acceleration');must(o.frictionWorkOnBlock>0,label+' independent friction work must be positive');must(close(frame.frictionOnBlockN*frame.xBlock,frame.kineticEnergy-.5*p.massBlock*p.blockInitialV*p.blockInitialV,3e-4),label+' measured positive friction work equals block kinetic-energy gain',{work:frame.frictionOnBlockN*frame.xBlock,deltaK:frame.kineticEnergy-.5*p.massBlock*p.blockInitialV*p.blockInitialV});}
  must(close(frame.totalMechanicalEnergy+frame.frictionHeat,frame.carrierWork,3e-4),label+' motor work = block mechanical-energy gain + slip heat',{E:frame.totalMechanicalEnergy,Q:frame.frictionHeat,W:frame.carrierWork});
 }else{
  must(close(o.totalMomentum,o.initialMomentum,3e-4),label+' independent momentum conservation',{actual:o.totalMomentum,expected:o.initialMomentum});
  const actualMomentum=p.massBlock*frame.vBlock+p.massPlank*frame.vCarrier;
  must(close(actualMomentum,o.initialMomentum,3e-4),label+' momentum reconstructed from actual rendered constituent velocities',{actual:actualMomentum,expected:o.initialMomentum});
  const initialEnergy=.5*p.massBlock*p.blockInitialV*p.blockInitialV+.5*p.massPlank*p.plankInitialV*p.plankInitialV;
  must(close(frame.totalMechanicalEnergy+frame.frictionHeat,initialEnergy,3e-4),label+' isolated mechanical-energy loss equals internal friction heat',{E:frame.totalMechanicalEnergy,Q:frame.frictionHeat,E0:initialEnergy});
 }
 return{actual:frame,oracle:o,label};
}
async function sampleAt(page,host,row,p,target,label){
 const play=page.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
 must(await play.count()===1&&!await play.isDisabled(),'Native playback control unavailable',{host,id:row.id});
 await play.click();
 await page.waitForFunction(({id,target})=>{const e=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(e?.getAttribute('data-contact-rendered')||'null');return f&&f.t>=target;},{id:canvasId(host),target},{timeout:45000});
 await play.click();await page.waitForTimeout(180);
 const a=await readState(page,host);await page.waitForTimeout(160);const b=await readState(page,host);
 must(Math.abs(b.frame.t-a.frame.t)<=1e-7,label+' simulation did not stay paused',{t1:a.frame.t,t2:b.frame.t});
 const verification=await verifyFrame(row,p,b.frame,label);
 return{targetTime:target,pausedFrame:b.frame,pauseDrift:b.frame.t-a.frame.t,verification,screenshot:await screenshot(page,host,row,label)};
}
async function nativeVectorEdit(page,host,row){
 const before=await readState(page,host),points=vectorPoints(before,row,row.edit.to),a=worldToClient(before,points.from),b=worldToClient(before,points.to),cid=canvasId(host);
 const hit=await page.evaluate(({id,a,b})=>({start:document.elementFromPoint(a.x,a.y)?.getAttribute('data-testid')||null,end:document.elementFromPoint(b.x,b.y)?.getAttribute('data-testid')||null,rect:document.querySelector('[data-testid="'+id+'"]').getBoundingClientRect().toJSON()}),{id:cid,a,b});
 must(hit.start===cid&&hit.end===cid,'Native vector pointer coordinates must lie on the rendered model canvas',{hit,a,b});
 await page.evaluate(id=>{const c=document.querySelector('[data-testid="'+id+'"]');window.__m01Pointer=[];for(const type of ['pointerdown','gotpointercapture','pointermove','pointerup','pointercancel'])c.addEventListener(type,e=>window.__m01Pointer.push({type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,target:e.target?.getAttribute?.('data-testid')||null,clientX:e.clientX,clientY:e.clientY,captured:c.hasPointerCapture?.(e.pointerId)||false}),true);},cid);
 await page.mouse.move(a.x,a.y);await page.waitForTimeout(80);
 const cursor=await page.getByTestId(cid).evaluate(e=>e.style.cursor);
 await screenshot(page,host,row,'before-native-vector-drag');
 must(cursor==='pointer','Expected source-declared vector handle to advertise pointer hit',{cursor,handle:row.edit.handle});
 await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:8});await page.mouse.up();
 await page.waitForFunction(({id,host,key,target})=>{const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.getAttribute('data-contact-rendered')||'null'),input=document.querySelector('[data-testid="'+(host==='web'?'param-slider-':'sf-param-')+key+'"]');return f&&f.t===0&&Number(input?.value)===target;},{id:cid,host,key:row.edit.key,target:row.edit.to},{timeout:15000});
 const after=await readState(page,host),actual=await readInput(page,host,row.edit.key),trace=await page.evaluate(()=>window.__m01Pointer||[]);
 const down=trace.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'),capture=trace.find(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='mouse'),up=trace.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse');
 must(down&&capture&&up&&down.pointerId===capture.pointerId&&capture.pointerId===up.pointerId&&capture.captured,'Native pointer capture lifecycle did not complete on the model canvas',{trace});
 const renderedVelocity=row.edit.key==='beltVelocity'?after.frame.vCarrier:row.edit.key==='blockInitialV'?after.frame.vBlock:NaN;
 must(close(actual,row.edit.to,1e-8)&&close(renderedVelocity,row.edit.to,1e-8),'Direct vector did not change the intended input and initial rendered velocity',{actual,renderedVelocity,target:row.edit.to});
 return{method:'Playwright real browser mouse; pointer events are trusted and capture is verified',handleId:row.edit.handle,parameter:row.edit.key,fromValue:row.edit.from,toValue:row.edit.to,renderedVelocityAfter:renderedVelocity,requiredLayer:'forceAndVelocity',worldPoints:points,clientPoints:{from:a,to:b},hit,cursor,pointerTrace:trace,renderedAfter:after.frame,screenshot:await screenshot(page,host,row,'after-native-vector-drag')};
}
function directParams(row){
 const p={...row.params,systemMode:row.mode};
 p[row.edit.key]=row.edit.to;return p;
}
async function fixture(row){
 const out=path.join(FIXTURES,row.id+'.html');
 execFileSync(process.execPath,[path.resolve('apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',row.id,'--out',out],{cwd:process.cwd(),stdio:'inherit',timeout:240000});
 must(fs.existsSync(out),'Exporter did not produce exact standalone fixture',{preset:row.id});
 return{path:out,url:pathToFileURL(out).href,bytes:fs.statSync(out).size,sha256:hashFile(out)};
}
async function runCase(browser,host,origin,row,html){
 const result={host,preset:row.id,mode:row.mode,status:'RUNNING',phases:[],directInput:null,errors:{console:[],page:[],requestFailed:[],external:[]},screenshots:[]};
 report.rows.push(result);
 let ctx,page;
 try{
  ctx=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  if(host==='file')await ctx.setOffline(true);
  await ctx.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{return route.abort();}if((u.protocol==='http:'||u.protocol==='https:')&&(host==='file'||u.origin!==origin)){result.errors.external.push(u.href);return route.abort();}return route.continue();});
  page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('console',m=>{if(m.type()==='error')result.errors.console.push(m.text());});
  page.on('pageerror',e=>result.errors.page.push(e.message));
  page.on('requestfailed',r=>result.errors.requestFailed.push({url:r.url(),failure:r.failure()?.errorText||null}));
  if(host==='web'){const u=new URL('/PhysForge/',origin);u.searchParams.set('model',MODEL);u.searchParams.set('audit','direct-m01-conveyor-stock-delta');await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:30000});await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});}
  else await page.goto(html.url,{waitUntil:'domcontentloaded',timeout:30000});
  result.location=await page.evaluate(()=>({href:location.href,protocol:location.protocol}));
  must(result.location.protocol===(host==='web'?'http:':'file:'),'Unexpected browser host protocol',result.location);
  const initial=await selectPreset(page,host,row);result.stock={params:{...row.params,systemMode:row.mode},initial:initial.frame,viewport:initial.viewport,canvasRect:initial.rect,screenshot:await screenshot(page,host,row,'stock-initial')};
  const stock={...row.params,systemMode:row.mode};
  const tLock=lockTime(stock);
  result.stock.lockTimeAnalytic=tLock;
  result.playback={speed:await page.locator('select[aria-label="播放倍速"]:visible').inputValue()};
  await page.locator('select[aria-label="播放倍速"]:visible').selectOption('0.25');
  result.playback.speed=await page.locator('select[aria-label="播放倍速"]:visible').inputValue();
  result.phases.push(await sampleAt(page,host,row,stock,.5*tLock,'stock-pre-lock'));
  result.phases.push(await sampleAt(page,host,row,stock,tLock+.25,'stock-post-lock'));
  await (host==='web'?page.getByTestId('btn-reset'):page.getByRole('button',{name:'复位',exact:true})).click();
  await page.waitForFunction(id=>{const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.getAttribute('data-contact-rendered')||'null');return f&&f.t===0;},canvasId(host),{timeout:12000});
  await page.waitForTimeout(100);
  const reset=await readState(page,host);must(reset.frame.mode===row.mode,'Reset changed model mode');
  const edit=await nativeVectorEdit(page,host,row);result.directInput=edit;
  const changed=directParams(row),newLock=lockTime(changed);result.directInput.analyticLockTime=newLock;
  result.phases.push(await sampleAt(page,host,row,changed,.5*newLock,'edited-pre-lock'));
  result.phases.push(await sampleAt(page,host,row,changed,newLock+.25,'edited-post-lock'));
  must(!result.errors.console.length&&!result.errors.page.length&&!result.errors.requestFailed.length&&!result.errors.external.length,'Browser/network error or blocked external dependency',result.errors);
  result.status='PASS_SCOPED_STOCK_AND_DIRECT_PHYSICS';
 }catch(e){
  result.status='HOLD';result.error=String(e.stack||e);
  try{if(page){result.failureState=await readState(page,host);result.failurePointerTrace=await page.evaluate(()=>window.__m01Pointer||[]);result.failureScreenshot=await screenshot(page,host,row,'HOLD');}}catch(c){result.captureFailure=String(c.stack||c);}
  process.exitCode=1;
 }finally{if(ctx)await ctx.close().catch(()=>{});}
 return result;
}
async function main(){
 report.provenance.head=git(['rev-parse','HEAD']);
 report.provenance.mergeBase=git(['merge-base','HEAD',BASE]);
 must(report.provenance.mergeBase===BASE,'Script must run on a descendant of the exact R136 source pin',{head:report.provenance.head,mergeBase:report.provenance.mergeBase,base:BASE});
 report.provenance.scriptSha256=hashFile(fileURLToPath(import.meta.url));
 for(const file of ['simulations/mech-block-conveyor/plugin.ts','simulations/mech-block-conveyor/engine.ts','simulations/mech-block-conveyor/diagram.ts','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx']){
  report.provenance.sourceFiles[file]={blob:git(['rev-parse','HEAD:'+file]),sha256:hashFile(path.resolve(file))};
 }
 let browser,server;
 try{
  server=await startDistServer();report.provenance.webOrigin=server.origin;
  const dist=path.resolve('apps/web/dist/index.html');must(fs.existsSync(dist),'Existing public web dist is required; this script does not build.',dist);
  report.provenance.webDist={path:dist,bytes:fs.statSync(dist).size,sha256:hashFile(dist)};
  browser=await launchBrowser();report.provenance.browserVersion=browser.version();
  for(const row of ROWS){
   const htmlPath=HOSTS.includes('file')?await fixture(row):null;
   if(htmlPath)report.provenance.fixtures[row.id]={path:htmlPath.path,bytes:htmlPath.bytes,sha256:htmlPath.sha256};
   for(const host of HOSTS)await runCase(browser,host,server.origin,row,htmlPath);
  }
  const all=report.rows.length===ROWS.length*HOSTS.length&&report.rows.every(r=>r.status==='PASS_SCOPED_STOCK_AND_DIRECT_PHYSICS');
  report.status=all?'PASS_SCOPED_M01_CONVEYOR_DELTA_ONLY':'HOLD';
 }catch(e){report.status='HOLD';report.error=String(e.stack||e);process.exitCode=1;}
 finally{
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(r=>server.server.close(r));
  report.outputs.screenshots=report.outputs.screenshots.map(x=>({...x,sha256:hashFile(path.resolve(OUT,x.path))}));
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');report.outputs.report=path.relative(process.cwd(),file);report.outputs.reportSha256Sidecar=path.relative(process.cwd(),file+'.sha256');
  fs.writeFileSync(file,JSON.stringify(report,null,2));const receiptSha=hashFile(file);fs.writeFileSync(file+'.sha256',receiptSha+'  report.json\n');
  console.log(JSON.stringify({report,receiptSha256:receiptSha},null,2));
 }
}
main().catch(e=>{report.status='HOLD';report.error=String(e.stack||e);process.exitCode=1;console.log(JSON.stringify(report,null,2));});
