import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root=process.cwd(), dist=path.join(root,'apps/web/dist');
const out=path.join(root,'artifacts/dot-direct-e01-inspector-boundary');
const sfDir=path.join(out,'singlefile'), viewport={width:1440,height:900};
const model='em-electrostatic-field', uniformPreset='uniform-three-point-trisection', dipolePreset='dipole-opposite-charges';
const seconds=.18, origin={x:-1.2,y:.5}, low={x:.8,y:.4}, stock={x:1,y:0}, uniformStockQm=.3;
const report={
  source:process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  createdAt:new Date().toISOString(),
  scope:'E01 short-vector inspector fallback in uniform-three-point; exact-origin touch separation; signed dipole q1/q2 inspector readbacks. No normal vector drag, dynamics, presentation, or geometry replay.',
  normalizedArrowSeconds:seconds, thresholdWorldLength:.18,
  rows:{}, sourceContract:{}, products:{}, images:[], pageErrors:[], externalRequests:[], failedResponses:[], status:'RUNNING'
};
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,t=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t;
function eq(a,b,label,t=1e-8){assert.ok(near(a,b,t),label+': expected '+b+', got '+a+' ±'+t);}
async function paint(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
function point(w,v,b){const s=Math.min(v.width,v.height)*.24*v.scale;return{x:b.x+(.45*v.width+v.offsetX+w.x*s)*b.width/v.width,y:b.y+(.5*v.height+v.offsetY-w.y*s)*b.height/v.height};}
function uniformField(f){
  const A={x:-1.4,y:-.9,p:f.phiA},B={x:.2,y:1.1,p:f.phiB},C={x:1.5,y:-.7,p:f.phiC};
  const ax=B.x-A.x,ay=B.y-A.y,bx=C.x-A.x,by=C.y-A.y,det=ax*by-ay*bx;
  assert.ok(Math.abs(det)>1e-9);
  const db=B.p-A.p,dc=C.p-A.p,Ex=-((db*by-ay*dc)/det),Ey=-((ax*dc-db*bx)/det);
  return{Ex,Ey,eMag:Math.hypot(Ex,Ey),phi:A.p-Ex*(f.px-A.x)-Ey*(f.py-A.y)};
}
function dipoleField(f,p){
  let phi=0,Ex=0,Ey=0;
  for(const c of [{q:p.q1,x:p.x1},{q:p.q2,x:p.x2}]){
    const dx=f.px-c.x,dy=f.py,r2=dx*dx+dy*dy+1e-4,r=Math.sqrt(r2),g=c.q/(r2*r);
    phi+=c.q/r;Ex+=g*dx;Ey+=g*dy;
  }
  return{Ex,Ey,eMag:Math.hypot(Ex,Ey),phi};
}
async function frame(r){return r.page.getByTestId(r.canvas).evaluate(e=>JSON.parse(e.dataset.electroRendered||'null'));}
async function view(r){return r.page.getByTestId(r.canvas).evaluate(e=>JSON.parse(e.dataset.electroView||'null'));}
async function shot(r,n){const b=await r.page.screenshot({path:path.join(out,n),animations:'disabled'});report.images.push({file:n,sha256:sha(b),bytes:b.length});}
async function canvasShot(r,n){const b=await r.page.getByTestId(r.canvas).screenshot({path:path.join(out,n),animations:'disabled'});report.images.push({file:n,sha256:sha(b),bytes:b.length});}
function numText(s){const m=String(s).match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);assert.ok(m,'numeric readout: '+s);return Number(m[0]);}
async function slider(r,k){const id=(r.file?'sf-param-':'param-slider-')+k,l=r.page.getByTestId(id);await l.waitFor({state:'visible'});return{id,l};}
async function shown(r,k,l){const s=r.file?await l.locator('xpath=..').locator('span.font-mono').innerText():await r.page.getByTestId('param-value-'+k).innerText();return{text:s,value:numText(s)};}
async function readParam(r,k){const s=await slider(r,k),v=Number(await s.l.inputValue()),d=await shown(r,k,s.l);eq(d.value,v,r.variant+' '+k+' visible input readback');return v;}
// Read a preset-authored off-grid value without moving its unrelated range control.
async function readModelDisplay(r,k){const s=await slider(r,k),d=await shown(r,k,s.l);return{value:d.value,text:d.text,rangeValue:Number(await s.l.inputValue()),step:Number(await s.l.getAttribute('step')),min:Number(await s.l.getAttribute('min')),max:Number(await s.l.getAttribute('max'))};}
async function setParam(r,k,target){
  const s=await slider(r,k),before=Number(await s.l.inputValue()),step=Number(await s.l.getAttribute('step')),n=(target-before)/step;
  assert.ok(step>0&&Number.isFinite(step));eq(n,Math.round(n),k+' target on actual step');
  const key=n>=0?'ArrowRight':'ArrowLeft';await s.l.focus();for(let i=0;i<Math.abs(Math.round(n));i++)await s.l.press(key);await paint(r.page);
  const after=Number(await s.l.inputValue()),d=await shown(r,k,s.l);eq(after,target,k+' actual native slider');eq(d.value,target,k+' displayed signed readout');
  const row={before,after,step,key,count:Math.abs(Math.round(n)),readout:d.text};
  report.rows[r.key].edits=report.rows[r.key].edits||[];report.rows[r.key].edits.push({key:k,...row});return row;
}
async function panel(r){
  if(!r.file){await r.page.getByTestId('right-control-panel').waitFor({state:'visible'});return;}
  const t=r.page.getByTestId('sf-toggle-parameters');await t.waitFor({state:'visible'});if(await t.getAttribute('aria-expanded')!=='true')await t.click();assert.equal(await t.getAttribute('aria-expanded'),'true');
}
async function particleOn(r){
  let c;
  if(r.file)c=r.page.getByTestId('sf-layer-particle');
  else{const d=r.page.locator('details').filter({hasText:'更多参数与图层'}).first();assert.equal(await d.count(),1);if(!(await d.evaluate(e=>e.open)))await d.locator('summary').click();c=r.page.locator('label').filter({hasText:'试探粒子及轨迹'}).first().locator('input[type="checkbox"]');}
  if(!(await c.isChecked()))await c.click();assert.equal(await c.isChecked(),true);
}
async function traceSetup(r){await r.page.evaluate(id=>{const c=document.querySelector('[data-testid="'+id+'"]');window.__e01Trace=[];for(const t of ['pointerdown','pointermove','pointerup'])document.addEventListener(t,e=>{if(e.target===c)window.__e01Trace.push({type:t,pointerType:e.pointerType,isTrusted:e.isTrusted,x:e.clientX,y:e.clientY});},true);},r.canvas);}
async function touchDrag(r,a,b,label){
  await r.page.evaluate(()=>{window.__e01Trace=[];});const c=await r.context.newCDPSession(r.page),p=(x,y)=>({x,y,id:31,radiusX:6,radiusY:6,rotationAngle:0,force:1});
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p(a.x,a.y)]});
  for(let i=1;i<=10;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p(a.x+(b.x-a.x)*i/10,a.y+(b.y-a.y)*i/10)]});await r.page.waitForTimeout(5);}
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
  const es=await r.page.evaluate(()=>window.__e01Trace||[]);assert.ok(es.some(e=>e.type==='pointerdown')&&es.some(e=>e.type==='pointerup')&&es.filter(e=>e.type==='pointermove').length>=4,label+' real canvas touch');
  for(const e of es){assert.equal(e.pointerType,'touch');assert.equal(e.isTrusted,true);}
  return{label,events:es};
}
async function pixels(r,v0){
  const vv=await view(r);
  return r.page.getByTestId(r.canvas).evaluate((el,input)=>{
    const ctx=el.getContext('2d'),v=input.view,ppm=Math.min(v.width,v.height)*.24*v.scale;
    const px=w=>({x:(.45*v.width+v.offsetX+w.x*ppm)*el.width/v.width,y:(.5*v.height+v.offsetY-w.y*ppm)*el.height/v.height});
    const a=px(input.origin),b=px({x:input.origin.x+input.vel.x*input.seconds,y:input.origin.y+input.vel.y*input.seconds});
    const green=(x,y)=>{if(x<0||y<0||x>=el.width||y>=el.height)return false;const d=ctx.getImageData(x,y,1,1).data;return d[1]>65&&d[1]>d[0]*1.2&&d[1]>d[2]*1.08;};
    const shaft=new Set(),samples=[];
    if(Math.hypot(input.vel.x,input.vel.y)>0)for(const f of [.55,.7,.83]){let n=0;const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(green(Math.round(x+dx),Math.round(y+dy))){shaft.add(Math.round(y+dy)*el.width+Math.round(x+dx));n++;}samples.push({fraction:f,pixels:n});}
    let originPixels=0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(green(Math.round(a.x+dx),Math.round(a.y+dy)))originPixels++;
    return{shaftGreenPixels:shaft.size,originGreenPixels:originPixels,shaftCssPx:Math.hypot(b.x-a.x)*Math.min(v.width/el.width,v.height/el.height),samples,originPx:a,tipPx:b,view:v};
  },{view:vv,origin,vel:v0,seconds});
}
async function cursorAt(r,w){
  const c=r.page.getByTestId(r.canvas),b=await c.boundingBox(),v=await view(r),p=point(w,v,b);
  await r.page.mouse.move(b.x+b.width-2,b.y+b.height-2);await paint(r.page);await r.page.mouse.move(p.x,p.y);await paint(r.page);
  return{point:p,cursor:await c.evaluate(e=>e.style.cursor||getComputedStyle(e).cursor)};
}
async function open(browser,site,variant,preset,file,hasTouch){
  const isFile=variant==='file',ctx=await browser.newContext({viewport,locale:'zh-CN',hasTouch,offline:isFile,serviceWorkers:'block'}),page=await ctx.newPage();
  page.setDefaultTimeout(15000);page.on('pageerror',e=>report.pageErrors.push(variant+'/'+preset+': '+e.message));
  page.on('request',q=>{if(/^https?:/i.test(q.url())&&(isFile||!q.url().startsWith(site.origin+'/')))report.externalRequests.push(variant+'/'+preset+': '+q.url());});
  page.on('response',q=>{if(q.status()>=400)report.failedResponses.push(variant+'/'+preset+': '+q.status()+' '+q.url());});
  await page.goto(isFile?pathToFileURL(file.file).href:site.origin+'/PhysForge/?model='+encodeURIComponent(model),{waitUntil:'domcontentloaded'});
  if(isFile){await page.getByTestId('singlefile-shell').waitFor();assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);await page.locator('[data-preset-id="'+preset+'"]').click();}
  else{await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);await page.getByTestId('preset-select').selectOption(preset);}
  const canvas=isFile?'sf-canvas':'simulation-canvas',mode=preset===uniformPreset?'uniform-three-point':'dipole-point-charges';
  await page.waitForFunction(a=>{const f=JSON.parse(document.querySelector('[data-testid="'+a.canvas+'"]')?.dataset.electroRendered||'null');return f&&f.t===0&&f.mode===a.mode;},{canvas,mode});
  const r={page,context:ctx,variant,file:isFile,canvas,key:variant+'-'+preset,preset};
  report.rows[r.key]={variant,preset,mode,hasTouch,status:'RUNNING',startedAt:new Date().toISOString()};
  await panel(r);await particleOn(r);await traceSetup(r);await paint(page);return r;
}
async function checkUniform(r,v0){
  const f=await frame(r);assert.equal(f.mode,'uniform-three-point');eq(f.t,0,r.variant+' initial-only t');
  eq(await readParam(r,'v0x'),v0.x,r.variant+' v0x slider');eq(await readParam(r,'v0y'),v0.y,r.variant+' v0y slider');
  eq(f.vx,v0.x,r.variant+' rendered vx');eq(f.vy,v0.y,r.variant+' rendered vy');eq(f.px,-1.2,r.variant+' x0');eq(f.py,.5,r.variant+' y0');
  const field=uniformField(f);for(const k of ['Ex','Ey','eMag','phi'])eq(f[k],field[k],r.variant+' independent '+k,1e-7);
  const ek=.5*(v0.x*v0.x+v0.y*v0.y),ratio=await readModelDisplay(r,'testChargeRatio'),eta=uniformStockQm;
  // The authored stock q/m is 0.3, which is not on the schema's 0.2 range step grid.
  // Validate the exact visible model readout and rendered energy, but do not touch or
  // coerce this unrelated slider merely to make its HTML range thumb agree.
  eq(ratio.value,eta,r.variant+' authored uniform q/m readout');
  const energyInferredQm=field.phi!==0?(f.totalEnergy-f.ek)/field.phi:NaN;
  eq(energyInferredQm,eta,r.variant+' independent energy-derived q/m',1e-7);
  eq(f.ek,ek,r.variant+' independent kinetic energy',1e-8);eq(f.totalEnergy,ek+eta*field.phi,r.variant+' independent total energy',1e-7);
  report.rows[r.key].untouchedPresetQm={...ratio,expected:eta,energyInferredQm,gridIndex:(eta-ratio.min)/ratio.step,offStepGrid:Math.abs((eta-ratio.min)/ratio.step-Math.round((eta-ratio.min)/ratio.step))>1e-8};
  return{frame:f,field,ek,eta,ratio,energyInferredQm};
}
async function y0TouchWhenZero(r){
  const b0=await frame(r),v=await view(r),box=await r.page.getByTestId(r.canvas).boundingBox(),p0=point({x:-1.2,y:b0.py},v,box),p1=point({x:-1.2,y:b0.py+.1},v,box);
  const movedTrace=await touchDrag(r,p0,p1,r.variant+' exact-origin y0 move');await paint(r.page);const moved=await frame(r);
  eq(moved.py,b0.py+.1,r.variant+' exact particle origin moves y0');eq(moved.px,b0.px,r.variant+' origin drag preserves x0');eq(moved.vx,0,r.variant+' origin drag preserves zero vx');eq(moved.vy,0,r.variant+' origin drag preserves zero vy');eq(moved.t,0,r.variant+' origin drag stays at t0');
  const back0=point({x:-1.2,y:moved.py},v,box),back1=point({x:-1.2,y:b0.py},v,box),restoreTrace=await touchDrag(r,back0,back1,r.variant+' exact-origin y0 restore');await paint(r.page);const restored=await frame(r);
  eq(restored.py,b0.py,r.variant+' y0 restored');eq(restored.vx,0,r.variant+' restored zero vx');eq(restored.vy,0,r.variant+' restored zero vy');
  return{before:b0,moved,restored,movedTrace,restoreTrace};
}
async function runUniform(browser,site,variant,sf){
  const r=await open(browser,site,variant,uniformPreset,sf,true);
  try{
    const initial=await frame(r);eq(initial.vx,1,variant+' stock vx');eq(initial.vy,0,variant+' stock vy');
    const startPix=await pixels(r,stock);
    const ex=await setParam(r,'v0x',low.x),ey=await setParam(r,'v0y',low.y),lowCheck=await checkUniform(r,low);
    const len=seconds*Math.hypot(low.x,low.y);assert.ok(len<.18,variant+' two-component vector is below handle threshold');
    const lowPix=await pixels(r,low);eq(lowPix.shaftGreenPixels,0,variant+' no low-speed vector shaft is painted');assert.ok(lowPix.originGreenPixels>0,variant+' particle origin remains visible');
    const v=await view(r),box=await r.page.getByTestId(r.canvas).boundingBox(),tipW={x:-1.2+low.x*seconds,y:.5+low.y*seconds},tip=point(tipW,v,box),org=point(origin,v,box);
    const gap=Math.hypot(tip.x-org.x,tip.y-org.y),radius=r.file?14*Math.max(1,Math.min(2.5,v.width/1000,v.height/571)):14;
    assert.ok(gap>radius,variant+' low-speed mouse probe is outside the y0 point radius');
    const lowCursor=await cursorAt(r,tipW);assert.notEqual(lowCursor.cursor,'pointer',variant+' no editable vector hit target below threshold');
    report.rows[r.key].shortFallback={v0x:ex,v0y:ey,frame:lowCheck.frame,field:lowCheck.field,kineticJ:lowCheck.ek,
      lengthWorld:len,threshold:.18,pixels:lowPix,originPixels:startPix,tipWorld:tipW,tipCss:tip,originCss:org,gapCss:gap,mouseRadiusCss:radius,cursor:lowCursor};
    await shot(r,variant+'-uniform-short.png');await canvasShot(r,variant+'-uniform-short-canvas.png');
    const zx=await setParam(r,'v0x',0),zy=await setParam(r,'v0y',0),zero=await checkUniform(r,{x:0,y:0}),zeroPix=await pixels(r,{x:0,y:0});
    eq(zeroPix.shaftGreenPixels,0,variant+' zero-speed has no arrow');assert.ok(zeroPix.originGreenPixels>0,variant+' zero-speed origin dot still visible');
    const touchOrigin=await y0TouchWhenZero(r);
    report.rows[r.key].zeroFallback={zx,zy,frame:zero.frame,field:zero.field,kineticJ:zero.ek,pixels:zeroPix,touchOrigin};
    await shot(r,variant+'-uniform-zero.png');
    const rx=await setParam(r,'v0x',1),ry=await setParam(r,'v0y',0),restored=await checkUniform(r,stock),pix=await pixels(r,stock);
    assert.ok(pix.shaftGreenPixels>=4&&pix.shaftCssPx>12,variant+' visible threshold vector restored');
    const tipStock={x:-1.2+seconds,y:.5},pointer=await cursorAt(r,tipStock);
    assert.equal(pointer.cursor,'pointer',variant+' restored threshold vector is directly identifiable');
    report.rows[r.key].restored={rx,ry,frame:restored.frame,field:restored.field,kineticJ:restored.ek,pixels:pix,vectorHover:pointer};
    await shot(r,variant+'-uniform-stock-restored.png');await canvasShot(r,variant+'-uniform-stock-restored-canvas.png');
    report.rows[r.key].status='PASS';report.rows[r.key].finishedAt=new Date().toISOString();
  }catch(e){report.rows[r.key].status='FAIL';report.rows[r.key].error=String(e.stack||e);try{report.rows[r.key].lastFrame=await frame(r);}catch{}throw e;}
  finally{await r.context.close();}
}
async function checkDipole(r,qTarget){
  const f=await frame(r);assert.equal(f.mode,'dipole-point-charges');eq(f.t,0,r.variant+' dipole t0');
  const q1=await readParam(r,'q1MicroC'),q2=await readParam(r,'q2MicroC');eq(q1,qTarget.q1,r.variant+' q1 signed input');eq(q2,qTarget.q2,r.variant+' q2 signed input');
  eq(f.q1MicroC,q1,r.variant+' rendered q1');eq(f.q2MicroC,q2,r.variant+' rendered q2');
  const p={q1,q2,x1:await readParam(r,'x1'),x2:await readParam(r,'x2'),eta:await readParam(r,'testChargeRatio')};
  const field=dipoleField(f,p);for(const k of ['Ex','Ey','eMag','phi'])eq(f[k],field[k],r.variant+' independent dipole '+k,1e-7);
  const ek=.5*(f.vx*f.vx+f.vy*f.vy);eq(f.ek,ek,r.variant+' dipole kinetic energy',1e-8);eq(f.totalEnergy,ek+p.eta*field.phi,r.variant+' dipole total energy',1e-7);
  return{frame:f,params:p,field,ek};
}
async function runDipole(browser,site,variant,sf){
  const r=await open(browser,site,variant,dipolePreset,sf,false);
  try{
    const before=await checkDipole(r,{q1:3,q2:-3});
    const q1Edit=await setParam(r,'q1MicroC',-1),q2Edit=await setParam(r,'q2MicroC',1),reversed=await checkDipole(r,{q1:-1,q2:1});
    assert.ok(Math.abs(reversed.frame.Ex-before.frame.Ex)>1e-6||Math.abs(reversed.frame.Ey-before.frame.Ey)>1e-6,'signed q1/q2 inspector change alters physical field');
    report.rows[r.key].signedInspector={before,q1Edit,q2Edit,reversed,policy:'q1/q2 are inspector magnitudes; dipole canvas handles edit source positions x1/x2 only.'};
    await shot(r,variant+'-dipole-reversed-sign.png');await canvasShot(r,variant+'-dipole-reversed-sign-canvas.png');
    const rx=await setParam(r,'q1MicroC',3),ry=await setParam(r,'q2MicroC',-3),restored=await checkDipole(r,{q1:3,q2:-3});
    report.rows[r.key].restored={rx,ry,restored};await shot(r,variant+'-dipole-stock-restored.png');
    report.rows[r.key].status='PASS';report.rows[r.key].finishedAt=new Date().toISOString();
  }catch(e){report.rows[r.key].status='FAIL';report.rows[r.key].error=String(e.stack||e);try{report.rows[r.key].lastFrame=await frame(r);}catch{}throw e;}
  finally{await r.context.close();}
}
function staticContracts(){
  const file='simulations/em-electrostatic-field/plugin.ts',src=fs.readFileSync(path.join(root,file),'utf8');
  const handle=/const arrowLength\s*=\s*Math\.hypot\(params\.v0x,\s*params\.v0y\)\s*\*\s*INITIAL_VELOCITY_ARROW_SECONDS;[\s\S]*?if\s*\(\s*arrowLength\s*>=\s*\.18\s*\)\s*\{/.test(src);
  const paint=/Math\.hypot\(params\.v0x,\s*params\.v0y\)\s*\*\s*INITIAL_VELOCITY_ARROW_SECONDS\s*>=\s*\.18/.test(src);
  const q1=src.includes("id:'q1-pos'")&&src.includes("onDrag:wp=>({x1:snapParam"),q2=src.includes("id:'q2-pos'")&&src.includes("onDrag:wp=>({x2:snapParam");
  assert.ok(handle&&paint,'same .18 m-equivalent threshold gates vector handle and painted arrow');assert.ok(q1&&q2,'q1/q2 source handles edit position, not magnitude');
  report.sourceContract={file,sha256:sha(Buffer.from(src)),handleThreshold:handle,paintThreshold:paint,qMagnitudeInspectorOnly:q1&&q2};
}
async function makeFile(preset,name){
  const file=path.join(sfDir,name),r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',file],{cwd:root,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(r.error||r.status!==0)throw new Error('offline export failed '+preset+': '+String(r.stderr||r.stdout||r.error||'unknown').slice(-2000));
  const b=fs.readFileSync(file);return{file,bytes:b.length,sha256:sha(b)};
}
function noLeaks(){assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.failedResponses,[]);}
async function main(){
  assert.ok(fs.existsSync(path.join(dist,'index.html')),'approved public runner must provide web dist');
  fs.mkdirSync(out,{recursive:true});fs.mkdirSync(sfDir,{recursive:true});staticContracts();
  const uf=await makeFile(uniformPreset,'e01-uniform.html'),df=await makeFile(dipolePreset,'e01-dipole.html');
  report.products={uniform:uf,dipole:df};
  const site=await startDistServer(),browser=await launchBrowser(),failures=[];
  const cases=[
    {key:'web-'+uniformPreset,variant:'web',preset:uniformPreset,mode:'uniform-three-point',hasTouch:true,run:()=>runUniform(browser,site,'web',uf)},
    {key:'file-'+uniformPreset,variant:'file',preset:uniformPreset,mode:'uniform-three-point',hasTouch:true,run:()=>runUniform(browser,site,'file',uf)},
    {key:'web-'+dipolePreset,variant:'web',preset:dipolePreset,mode:'dipole-point-charges',hasTouch:false,run:()=>runDipole(browser,site,'web',df)},
    {key:'file-'+dipolePreset,variant:'file',preset:dipolePreset,mode:'dipole-point-charges',hasTouch:false,run:()=>runDipole(browser,site,'file',df)}
  ];
  try{
    for(const c of cases){
      report.rows[c.key]??={variant:c.variant,preset:c.preset,mode:c.mode,hasTouch:c.hasTouch,status:'RUNNING',startedAt:new Date().toISOString()};
      try{await c.run();}
      catch(e){
        const row=report.rows[c.key];
        row.status='FAIL';row.finishedAt=new Date().toISOString();row.error=row.error||String(e.stack||e);
        failures.push(c.key+': '+String(e.message||e));
      }
    }
    try{noLeaks();}catch(e){failures.push('global leak/network guard: '+String(e.message||e));}
    report.status=failures.length?'FAIL':'PASS';if(failures.length)report.errors=failures;
  }finally{
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
    await browser.close();await new Promise(r=>site.server.close(r));
  }
  if(failures.length)throw new Error(failures.join('\n'));
}
main().catch(e=>{if(report.status==='RUNNING')report.status='FAIL';report.error=String(e.stack||e);fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.error(e);process.exitCode=1;});
