import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const BASE='f27eafaf6c943d02b82a248e0e71013c1f03ca0d',MODEL='mech-spring-separation',GROUP='m09-spring-stiffness';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m09-responsive-reachability-r518');
const BW=.34,BH=.24,STOCKS=[
 {id:'horizontal-natural-length-sep',p:{mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:0}},
 {id:'incline-spring-sep',p:{mass1:1,mass2:2,springK:40,inclineDeg:30,initialComp:1.2,externalForce:0}},
 {id:'external-pull-early-sep',p:{mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:12}},
 {id:'spring-recontact',p:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:1.2,externalForce:0}},
 {id:'spring-zero-tangent',p:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.98,externalForce:0}},
 {id:'spring-initial-release',p:{mass1:1,mass2:2,springK:30,inclineDeg:30,initialComp:.4,externalForce:30}}
];
const SIZES=[
 {id:'compact',width:1024,height:768},
 {id:'hd',width:1280,height:720},
 {id:'full-hd',width:1920,height:1080},
 {id:'uhd-4k-emulated',width:3840,height:2160}
];
const PINS={
 'apps/web/src/components/SimulationStage.tsx':'43f77395234a3bdb571c3477398b4ff2d3c4c285',
 'apps/singlefile-exporter/src/SingleFileApp.tsx':'b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c',
 'apps/singlefile-exporter/export.mjs':'0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
 'apps/web/src/components/DirectScalarControls.tsx':'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
 'apps/web/src/components/RightControlPanel.tsx':'c5e93d85ab46b2ac8a8898e209e775639122d23e',
 'apps/web/src/index.css':'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
 'packages/sim-sdk/src/visualKit.ts':'fd2964fd757e77b2473f167a4df79a81a3540832',
 'simulations/mech-spring-separation/plugin.ts':'42a681d3dd850134b6c6b1de37cdae4460469c63',
 'simulations/mech-spring-separation/diagram.ts':'ce32a3fcd70cf1c3603e84e13fe31d4156969889',
 'simulations/mech-spring-separation/engine.ts':'fde1fa39b9b0813e693f34c1a458f575975b87ae',
 'simulations/mech-spring-separation/presets.ts':'f2f14ccf9fcbf4974bf932be92dbef5db16cfdfd',
 'scripts/visual-audit.mjs':'d16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report={source:process.env.GITHUB_SHA??null,baseline:BASE,model:MODEL,scope:'Presentation-only reachability: six authored t=0 stocks, the object-local spring-stiffness field, and the native initial-compression/surface-angle geometry targets on Web plus disconnected file:// at four emulated CSS viewport sizes. No parameter edits, play, step, camera gesture or release evolution. Not whole-model or formal V4 acceptance.',sizes:SIZES,stocks:STOCKS,pins:PINS,exports:[],rows:[],status:'HOLD'};
const hash=b=>createHash('sha256').update(b).digest('hex');
function close(label,a,b,t=1e-7){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,label+' actual='+a+' expected='+b);}
function pinSources(){
 assert.match(report.source??'',/^[a-f0-9]{40}$/,'exact runner GITHUB_SHA required');
 execFileSync('git',['merge-base','--is-ancestor',BASE,'HEAD'],{cwd:ROOT,stdio:'ignore'});
 for(const [f,want] of Object.entries(PINS)) assert.equal(execFileSync('git',['rev-parse','HEAD:'+f],{cwd:ROOT,encoding:'utf8'}).trim(),want,'pinned dependency changed: '+f);
 const p=fs.readFileSync(path.join(ROOT,'simulations/mech-spring-separation/plugin.ts'),'utf8');
 assert.match(p,/id:'m09-spring-stiffness',label:'弹簧劲度 k（N\/m）',keys:\['springK'\],requiredLayer:'spring'/,'only model-local scalar role is the spring stiffness on the spring layer');
}
function coord(s,h,deg){const a=deg*Math.PI/180;return{x:s*Math.cos(a)-h*Math.sin(a),y:s*Math.sin(a)+h*Math.cos(a)};}
function targets(state,p,vp,rect){
 const ppm=Math.max(1e-6,Math.min(vp.width,vp.height)*.24*vp.scale);
 const client=w=>({x:rect.left+(vp.width*.45+vp.offsetX+w.x*ppm)*rect.width/vp.width,
                   y:rect.top +(vp.height*.5+vp.offsetY-w.y*ppm)*rect.height/vp.height});
 const comp=coord(state.s1-BW/2,BH/2,p.inclineDeg);
 const right=Math.max(1.15,state.s2+BW+.65,state.s1+.65,(Number.isFinite(state.separationS)?state.separationS:0)+BW+.65);
 const angle=coord(right,0,p.inclineDeg);
 return [
  {id:'initial-compression',meaning:'painted left block-face initial-compression target',world:comp,client:client(comp)},
  {id:'incline-angle',meaning:'painted spring/surface line endpoint for incline-angle',world:angle,client:client(angle)}
 ];
}
const canvasId=h=>h==='web'?'simulation-canvas':'sf-canvas';
const canvasSel=h=>'[data-testid="'+canvasId(h)+'"]';
const paramId=(h,k)=>h==='web'?'param-slider-'+k:'sf-param-'+k;
async function readParams(page,h){const p={};for(const k of ['mass1','mass2','springK','inclineDeg','initialComp','externalForce'])p[k]=Number(await page.getByTestId(paramId(h,k)).inputValue());return p;}
async function readFrame(page,h){return page.locator(canvasSel(h)).evaluate(c=>({state:c.dataset.springRendered?JSON.parse(c.dataset.springRendered):null,vp:c.dataset.springViewport?JSON.parse(c.dataset.springViewport):null,autoFit:c.dataset.springAutoFit??null,rect:(()=>{const r=c.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}})()}));}
async function watch(page,h,origin,row){
 page.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
 page.on('request',r=>{if(/^https?:/i.test(r.url())&&(h==='file'||new URL(r.url()).origin!==origin))row.network.push(r.url());});
}
async function hover(page,h,target,row){
 const canvas=page.locator(canvasSel(h)),box=await canvas.boundingBox();assert.ok(box,h+' missing canvas bounding box');
 assert.ok(target.client.x>=box.x+2&&target.client.x<=box.x+box.width-2&&target.client.y>=box.y+2&&target.client.y<=box.y+box.height-2,h+' '+target.id+' lies beyond painted canvas bounds');
 const hit=await page.evaluate(({x,y,id})=>{const c=document.querySelector('[data-testid="'+id+'"]'),e=document.elementFromPoint(x,y);return{tag:e?.tagName??null,testId:e?.getAttribute?.('data-testid')??null,isCanvas:e===c}}, {x:target.client.x,y:target.client.y,id:canvasId(h)});
 assert.ok(hit.isCanvas,h+' '+target.id+' is occluded before hover: '+JSON.stringify(hit));
 await page.mouse.move(target.client.x,target.client.y);
 await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.style.cursor==='pointer',canvasId(h),{timeout:5000});
 const trace=await page.evaluate(()=>window.__m09Pointer??[]),event=[...trace].reverse().find(e=>e.type==='pointermove');
 assert.ok(event&&event.isTrusted&&event.pointerType==='mouse'&&event.targetCanvas,h+' '+target.id+' did not receive trusted native hover on canvas: '+JSON.stringify(event));
 close(h+' '+target.id+' pointer x',event.x,target.client.x,1.1);close(h+' '+target.id+' pointer y',event.y,target.client.y,1.1);
 const after=await readFrame(page,h);assert.deepEqual(after.state,row.before.state,h+' hover altered t=0 state');assert.deepEqual(after.vp,row.before.vp,h+' hover moved camera');assert.deepEqual(await readParams(page,h),row.authoredParams,h+' hover edited a parameter');
 row.geometry.push({id:target.id,meaning:target.meaning,world:target.world,client:target.client,unobstructedHit:hit,trustedPointerEvent:event,cursor:'pointer'});
}
async function checkGroup(page,h,stock,rect){
 const triggers=await page.locator('button[data-testid^="direct-scalar-"][aria-expanded]').evaluateAll(ns=>ns.map(n=>({id:n.dataset.testid??n.getAttribute('data-testid'),group:n.parentElement?.dataset.scalarGroup,label:n.textContent?.trim()})));
 assert.deepEqual(triggers,[{id:'direct-scalar-'+GROUP,group:GROUP,label:'弹簧劲度 k（N/m）'}],h+' should expose only the applicable springK local scalar role');
 const button=page.getByTestId('direct-scalar-'+GROUP);await button.waitFor({state:'visible',timeout:10000});
 const bb=await button.boundingBox();assert.ok(bb&&bb.width>=100&&bb.height>=24,h+' springK trigger is too small');
 assert.ok(bb.x>=rect.left-1&&bb.y>=rect.top-1&&bb.x+bb.width<=rect.right+1&&bb.y+bb.height<=rect.bottom+1,h+' springK trigger is outside/clipped by Stage');
 const bHit=await page.evaluate(({x,y,id})=>{const e=document.elementFromPoint(x,y),b=document.querySelector('[data-testid="'+id+'"]');return Boolean(e&&b&&(e===b||b.contains(e)))} ,{x:bb.x+bb.width/2,y:bb.y+bb.height/2,id:'direct-scalar-'+GROUP});
 assert.ok(bHit,h+' springK trigger center is occluded');
 if(await button.getAttribute('aria-expanded')!=='true')await button.click();
 assert.equal(await button.getAttribute('aria-expanded'),'true',h+' actual springK editor failed to open');
 const field=page.getByTestId('direct-scalar-value-springK');await field.waitFor({state:'visible',timeout:10000});
 const v=await field.evaluate(e=>({type:e.type,value:Number(e.value),min:Number(e.min),max:Number(e.max),step:Number(e.step),valid:e.checkValidity(),disabled:e.disabled,readOnly:e.readOnly}));
 assert.deepEqual(v,{type:'number',value:stock.p.springK,min:10,max:80,step:5,valid:true,disabled:false,readOnly:false},h+' native springK editor schema/value mismatch');
 const fb=await field.boundingBox();assert.ok(fb&&fb.width>=50&&fb.height>=20,h+' native input is not reachable');
 const size=page.viewportSize();assert.ok(size&&fb.x>=0&&fb.y>=0&&fb.x+fb.width<=size.width+1&&fb.y+fb.height<=size.height+1,h+' native input is outside screen');
 const fHit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')??null,{x:fb.x+fb.width/2,y:fb.y+fb.height/2});
 assert.equal(fHit,'direct-scalar-value-springK',h+' springK field is occluded at its actual center');
 await field.click({position:{x:Math.min(fb.width/2,fb.width-5),y:fb.height/2}});
 assert.ok(await field.evaluate(e=>document.activeElement===e),h+' native springK field did not receive a real click/focus');
 const id=await button.getAttribute('aria-controls'),editor=await page.locator('[id="'+id+'"]').boundingBox();
 assert.ok(editor&&editor.width>0&&editor.height>0,h+' local editor surface not painted');
 return {trigger:{...bb,unoccluded:bHit},editor,field:{...v,...fb,centerUnoccluded:fHit==='direct-scalar-value-springK',focusedByClick:true}};
}
async function runOne(browser,server,host,stock,size,html){
 const row={host,preset:stock.id,viewport:{...size,deviceScaleFactor:1},status:'HOLD',errors:[],network:[],geometry:[],screenshot:null};
 let context;try{
  context=await browser.newContext({viewport:{width:size.width,height:size.height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',...(host==='file'?{offline:true}:{})});
  const page=await context.newPage();page.setDefaultTimeout(12000);await watch(page,host,server.origin,row);
  if(host==='web'){
   const u=new URL('/PhysForge/',server.origin);u.searchParams.set('model',MODEL);await page.goto(u.toString(),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL,{timeout:20000});
   await selectPreset(page,stock.id,true);assert.equal(await page.getByTestId('preset-select').inputValue(),stock.id,'wrong Web authored preset');
  }else{
   await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
   assert.equal(new URL(page.url()).protocol,'file:','not an actual file:// page');
   assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
  }
  const canvas=page.locator(canvasSel(host));await canvas.waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(({s,comp,angle,force})=>{const c=document.querySelector(s);if(!c?.dataset.springRendered||!c?.dataset.springViewport)return false;const r=JSON.parse(c.dataset.springRendered),v=JSON.parse(c.dataset.springViewport);return r.t===0&&Math.abs(r.initialComp-comp)<1e-9&&Math.abs(r.inclineDeg-angle)<1e-9&&Math.abs(r.externalForce-force)<1e-9&&v.width>0&&v.height>0&&v.scale>0},{s:canvasSel(host),comp:stock.p.initialComp,angle:stock.p.inclineDeg,force:stock.p.externalForce},{timeout:15000});
  row.before=await readFrame(page,host);const state=row.before.state,vp=row.before.vp,rect=row.before.rect;assert.ok(state&&vp,host+' renderer metadata absent');
  assert.equal(state.t,0);close(host+' s1',state.s1,-stock.p.initialComp);close(host+' s2',state.s2,-stock.p.initialComp);
  close(host+' initialComp',state.initialComp,stock.p.initialComp);close(host+' incline',state.inclineDeg,stock.p.inclineDeg);close(host+' force',state.externalForce,stock.p.externalForce);
  row.authoredParams=await readParams(page,host);for(const [k,x]of Object.entries(stock.p))close(host+' panel '+k,row.authoredParams[k],x);
  assert.ok(Math.abs(vp.width-rect.width)<=2&&Math.abs(vp.height-rect.height)<=2,host+' canvas CSS/render viewport mismatch');
  const stage=host==='web'?await page.getByTestId('stage-canvas-box').boundingBox():await canvas.locator('xpath=..').boundingBox();
  assert.ok(stage&&stage.width>100&&stage.height>100,host+' empty Stage/file viewport');
  assert.ok(rect.left>=stage.x-1&&rect.top>=stage.y-1&&rect.right<=stage.x+stage.width+1&&rect.bottom<=stage.y+stage.height+1,host+' canvas escapes Stage');
  row.stage={box:stage,canvas:rect,rendererViewport:vp,autoFit:row.before.autoFit,appViewport:page.viewportSize(),dpr:await page.evaluate(()=>window.devicePixelRatio)};
  await page.evaluate(()=>{const c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');window.__m09Pointer=[];c?.addEventListener('pointermove',e=>window.__m09Pointer.push({type:e.type,isTrusted:e.isTrusted,pointerType:e.pointerType,x:e.clientX,y:e.clientY,buttons:e.buttons,targetCanvas:e.target===c,testId:c.getAttribute('data-testid')}),true);});
  const ts=targets(state,stock.p,vp,rect);row.targetPoints=ts;
  for(const t of ts)await hover(page,host,t,row);
  row.localGroup=await checkGroup(page,host,stock,rect);
  assert.deepEqual(await readParams(page,host),row.authoredParams,host+' opening the local editor changed parameters');
  const end=await readFrame(page,host);assert.deepEqual(end.state,row.before.state);assert.deepEqual(end.vp,row.before.vp);assert.equal(end.state.t,0);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.network,[]);
  const image=await (host==='web'?page.getByTestId('stage-canvas-box'):canvas.locator('xpath=..')).screenshot({animations:'disabled'});
  const name=stock.id+'-'+host+'-'+size.id+'-'+size.width+'x'+size.height+'.png';fs.writeFileSync(path.join(OUT,name),image);
  row.screenshot={file:name,bytes:image.length,sha256:hash(image)};row.noEditsNoPlayback=true;row.status='PASS_SCOPED_RESPONSIVE_PRESENTATION_ONLY';
 }catch(e){
  row.error=String(e?.stack||e);
  try{if(context&&context.pages()[0]){const p=context.pages()[0],c=p.locator(canvasSel(host));if(await c.count()){const target=host==='web'?p.getByTestId('stage-canvas-box'):c.locator('xpath=..');const b=await target.screenshot({animations:'disabled',timeout:3000});const name=stock.id+'-'+host+'-'+size.id+'-'+size.width+'x'+size.height+'-HOLD.png';fs.writeFileSync(path.join(OUT,name),b);row.screenshot={file:name,bytes:b.length,sha256:hash(b),afterFailure:true};}}}catch{}
 }finally{if(context)await context.close();}
 return row;
}
async function main(){
 fs.mkdirSync(OUT,{recursive:true});pinSources();let browser,server;
 try{
  browser=await launchBrowser();server=await startDistServer();
  for(const stock of STOCKS){
   const html=path.join(OUT,stock.id+'.html');
   const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',stock.id,'--out',html],{cwd:ROOT,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
   const b=fs.readFileSync(html);assert.ok(b.length<=2500000,'standalone HTML cap '+b.length);report.exports.push({preset:stock.id,bytes:b.length,sha256:hash(b),stdoutTail:stdout.trim().slice(-400)});
  }
  for(const stock of STOCKS)for(const size of SIZES){const html=path.join(OUT,stock.id+'.html');report.rows.push(await runOne(browser,server,'web',stock,size,html));report.rows.push(await runOne(browser,server,'file',stock,size,html));}
 }finally{
  if(browser)await browser.close();if(server)await new Promise((ok,no)=>server.server.close(e=>e?no(e):ok()));
  report.finishedAt=new Date().toISOString();
  report.status=report.rows.length===STOCKS.length*SIZES.length*2&&report.rows.every(r=>r.status==='PASS_SCOPED_RESPONSIVE_PRESENTATION_ONLY')?'PASS_SCOPED_RESPONSIVE_PRESENTATION_ONLY':'HOLD';
  fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(report,null,2)+'\n');
 }
 console.log(JSON.stringify({status:report.status,source:report.source,rows:report.rows.map(r=>({preset:r.preset,host:r.host,viewport:r.viewport.id,status:r.status,error:r.error,group:r.localGroup?.trigger,geometry:r.geometry.map(g=>g.id),screenshot:r.screenshot})),exports:report.exports},null,2));
 if(report.status==='HOLD'){console.error('DOT_DIRECT_M09_RESPONSIVE_REACHABILITY: HOLD ('+report.rows.filter(r=>r.status!=='PASS_SCOPED_RESPONSIVE_PRESENTATION_ONLY').length+'/'+report.rows.length+')');process.exitCode=1;}
 else console.log('DOT_DIRECT_M09_RESPONSIVE_REACHABILITY: PASS_SCOPED_PRESENTATION_ONLY; no physics or formal acceptance change');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e);process.exitCode=1;});
