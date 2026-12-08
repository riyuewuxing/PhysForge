import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const OUT='artifacts/dot-direct-x01-web-native-view';
await fs.mkdir(OUT,{recursive:true});
const specs=[{code:'X01',model:'exp-mechanics-error-lab',view:'x01DirectViewport',render:'mechanicsErrorRendered',mode:'under-compensated'}];
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.direct.x01.web-native-view.v1',source:process.env.GITHUB_SHA,scope:'Only Web-native camera gestures in the X01 authored classroom cart under-compensated stock at t=0. Previously verified disconnected camera evidence is not rerun.',rows:[],status:'HOLD'};
assert.match(report.source,/^[0-9a-f]{40}$/);
const subset=v=>Object.fromEntries(['width','height','scale','offsetX','offsetY'].map(k=>[k,v[k]]));
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+' actual='+a+' expected='+b);
const cameraWorld=(v,x,y)=>({x:(x-v.width*.45-v.offsetX)/v.scale,y:(y-v.height*.5-v.offsetY)/v.scale});
const {origin,server}=await startDistServer();
const browser=await launchBrowser();
report.browser=browser.version();
for(const c of specs){
 const row={code:c.code,model:c.model,steps:{},errors:[],shots:[],status:'HOLD'};report.rows.push(row);let ctx,p,cdp;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,isMobile:false,serviceWorkers:'block',locale:'zh-CN'});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('console',x=>{if(x.type()==='error')row.errors.push(x.text())});p.on('pageerror',e=>row.errors.push(String(e)));
  const url=new URL(origin); url.searchParams.set('model',c.model);
  await p.goto(url.href,{waitUntil:'networkidle'});
  await p.getByTestId('app-shell').waitFor({state:'visible'});
  await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,c.model);
  await selectPreset(p,'af-under-compensated-f-intercept',true);
  assert.equal(new URL(p.url()).origin,origin);
  const canvas=p.getByTestId('simulation-canvas');await canvas.waitFor({state:'visible'});
  async function read(){return canvas.evaluate((el,a)=>{
   const v=JSON.parse(el.dataset[a.view]||'null'),state=JSON.parse(el.dataset[a.render]||'null');
   return{v,state,box:el.getBoundingClientRect().toJSON()};
  },c);}
  await p.waitForFunction(c=>{const el=document.querySelector('[data-testid="simulation-canvas"]');try{return JSON.parse(el.dataset[c.render]).scenario===c.mode&&JSON.parse(el.dataset[c.view]).scale>0;}catch{return false;}},c);
  const base=await read();assert.equal(base.state.scenario,c.mode);assert.equal(base.state.t,0);
  function assertState(next){
   const {screenBounds:bounds,...actual}=next.state;
   const {screenBounds:baseBounds,...expected}=base.state;
   assert.deepEqual(actual,expected,'X01 complete real paused physical state, dots and world geometry invariant');
   assert.ok(Array.isArray(bounds)&&bounds.length===2&&baseBounds?.length===2,'painted ruler/graph envelope telemetry exists');
   const pm=.24*Math.min(next.v.width,next.v.height)*next.v.scale;
   for(let i=0;i<2;i++){
    const anchor=[[-1.75,1.34],[1.75,-1.10]][i];
    near(bounds[i].x,.45*next.v.width+next.v.offsetX+anchor[0]*pm,1e-5,'projected X01 bounds x follows measured camera');
    near(bounds[i].y,.5*next.v.height+next.v.offsetY-anchor[1]*pm,1e-5,'projected X01 bounds y follows measured camera');
   }
  }
  async function snap(name){const file=path.join(OUT,c.code+'-'+name+'.png'),b=await p.screenshot({path:file});row.shots.push({path:file,sha256:SHA(b)});}
  await canvas.evaluate(el=>{
   window.__cameraGate={pointer:[],wheel:[],dbl:[]};
   for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','lostpointercapture','pointercancel'])document.addEventListener(type,e=>{
    if(e.target===el||el.hasPointerCapture(e.pointerId))window.__cameraGate.pointer.push({type,id:e.pointerId,kind:e.pointerType,x:e.clientX,y:e.clientY,captured:el.hasPointerCapture(e.pointerId),trusted:e.isTrusted});
   },true);
   document.addEventListener('wheel',e=>{if(e.target===el)window.__cameraGate.wheel.push({x:e.clientX,y:e.clientY,trusted:e.isTrusted,prevented:e.defaultPrevented,dy:e.deltaY});});
   document.addEventListener('dblclick',e=>{if(e.target===el)window.__cameraGate.dbl.push({trusted:e.isTrusted,x:e.clientX,y:e.clientY});});
  });
  const trace=()=>p.evaluate(()=>window.__cameraGate);
  async function valid(point){
   const hit=await p.evaluate(({x,y})=>{const el=document.querySelector('[data-testid="simulation-canvas"]');return document.elementFromPoint(x,y)===el;},point);
   if(!hit)return false;
   await p.mouse.move(point.x,point.y);
   return (await canvas.evaluate(el=>getComputedStyle(el).cursor))!=='pointer';
  }
  async function blank(pair=false){
   const {box}=await read();
   for(const fy of [.12,.22,.76,.86,.06,.90])for(const fx of [.12,.19,.64,.73,.27,.48]){
    const a={x:Math.round(box.left+fx*box.width),y:Math.round(box.top+fy*box.height)};
    const b={x:a.x+96,y:a.y};
    const a2={x:a.x-18,y:a.y},b2={x:b.x+18,y:b.y};
    if(await valid(a)&&(!pair||(await valid(b)&&await valid(a2)&&await valid(b2))))return {a,b,a2,b2,box};
   }
   throw Error('No real uncovered canvas background route on this displayed model');
  }
  await snap('baseline');
  const pan=(await blank()).a,dx=47,dy=31;
  await p.mouse.move(pan.x,pan.y);await p.mouse.down();
  try{
   for(let i=1;i<=4;i++){await p.mouse.move(pan.x+dx*i/4,pan.y+dy*i/4);await p.waitForTimeout(90);}
  }finally{await p.mouse.up();}
  row.panEvents=(await trace()).pointer.slice();
  await p.waitForFunction(({k,x,y})=>{const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset[k]);
   return Math.abs(d.offsetX-x)<1&&Math.abs(d.offsetY-y)<1;
  },{k:c.view,x:base.v.offsetX+dx,y:base.v.offsetY+dy},{timeout:2500}).catch(()=>{});
  row.panTelemetry=await read();
  const panned=await read();assertState(panned);
  near(panned.v.offsetX,base.v.offsetX+dx,1,c.code+' true pan dx');
  near(panned.v.offsetY,base.v.offsetY+dy,1,c.code+' true pan dy');
  near(panned.v.scale,base.v.scale,1e-8,c.code+' pan scale only invariant');
  assert.ok((await trace()).pointer.some(e=>e.kind==='mouse'&&e.type==='pointermove'&&e.trusted&&e.captured));
  row.steps.pan={dx,dy,before:subset(base.v),after:subset(panned.v)};
  const wheel=(await blank()).a;await p.mouse.move(wheel.x,wheel.y);await p.mouse.wheel(0,-120);
  await p.waitForFunction(v=>{const w=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset[v.key]);return w.scale>v.scale;},{key:c.view,scale:panned.v.scale});
  const zoomed=await read();assertState(zoomed);const events=(await trace()).wheel;
  assert.equal(events.length,1);const w=events[0];assert.ok(w.trusted&&w.prevented&&w.dy<0);
  const aq=cameraWorld(panned.v,w.x-panned.box.left,w.y-panned.box.top),bq=cameraWorld(zoomed.v,w.x-zoomed.box.left,w.y-zoomed.box.top);
  near(aq.x,bq.x,1e-6,c.code+' trusted native wheel anchors x');near(aq.y,bq.y,1e-6,c.code+' trusted wheel anchors y');
  row.steps.wheel={w,before:subset(panned.v),after:subset(zoomed.v)};
  const pp=await blank(true);
  cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([id,pt])=>({id,x:pt.x,y:pt.y,radiusX:2,radiusY:2,force:1}))});
  await touch('touchStart',[[41,pp.a]]);await touch('touchStart',[[41,pp.a],[53,pp.b]]);
  await touch('touchMove',[[41,pp.a2],[53,pp.b2]]);
  await p.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset[v.key]).scale>v.start,{key:c.view,start:zoomed.v.scale});
  const pinched=await read();assertState(pinched);
  const mid=(await trace()).pointer.filter(x=>x.kind==='touch'&&x.trusted);
  const ids=[...new Set(mid.filter(x=>x.type==='pointerdown').map(x=>x.id))];assert.equal(ids.length,2);
  for(const id of ids)assert.ok(mid.some(e=>e.id===id&&e.type==='gotpointercapture'),'both real DOM contacts captured');
  near(pinched.v.scale/zoomed.v.scale,(pp.b2.x-pp.a2.x)/(pp.b.x-pp.a.x),.04,'independent two-contact pinch ratio');
  const pinchBefore=cameraWorld(zoomed.v,(pp.a.x+pp.b.x)/2-zoomed.box.left,(pp.a.y+pp.b.y)/2-zoomed.box.top);
  const pinchAfter=cameraWorld(pinched.v,(pp.a2.x+pp.b2.x)/2-pinched.box.left,(pp.a2.y+pp.b2.y)/2-pinched.box.top);
  near(pinchAfter.x,pinchBefore.x,1e-6,'X01 independent pinch midpoint anchors x');
  near(pinchAfter.y,pinchBefore.y,1e-6,'X01 independent pinch midpoint anchors y');
  await touch('touchEnd',[]);
  await p.waitForFunction(ids=>ids.every(id=>window.__cameraGate.pointer.some(x=>x.id===id&&x.type==='lostpointercapture'&&x.trusted)),ids);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  row.steps.pinch={ids,before:subset(zoomed.v),after:subset(pinched.v),captureReleased:true};await snap('pan-wheel-and-native-pinch');
  const reset=p.getByTestId('btn-reset-view'); await reset.click();
  await p.waitForFunction(({k,s})=>Math.abs(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset[k]).scale-s)<1e-6,{k:c.view,s:base.v.scale});
  const restored=await read();assertState(restored);
  for(const k of Object.keys(subset(base.v)))near(restored.v[k],base.v[k],1e-5,c.code+' actual reset button restores'+k);
  row.steps.reset={camera:subset(restored.v),physicalInvariant:true};await snap('exact-reset');assert.deepEqual(row.errors,[]);
  row.status='PASS_SCOPED_ACTUAL_WEB_NATIVE_CAMERA';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,c.code+'-HOLD.png'),b=await p.screenshot({path:file});row.shots.push({path:file,sha256:SHA(b)});}catch{}}
 finally{if(cdp)await cdp.detach().catch(()=>{});if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();
await new Promise(resolve=>server.close(resolve));
report.status=report.rows.length===specs.length&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_WEB_X01_NATIVE_CAMERA':'HOLD';
const output=JSON.stringify(report,null,2)+'\n';
await fs.writeFile(path.join(OUT,'report.json'),output);await fs.writeFile(path.join(OUT,'report.sha256'),SHA(Buffer.from(output))+'  report.json\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>({code:r.code,status:r.status,steps:Object.keys(r.steps),failure:r.failure}))},null,2));
if(report.status==='HOLD')process.exitCode=1;
