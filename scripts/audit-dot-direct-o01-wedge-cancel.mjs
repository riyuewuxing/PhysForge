import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='optics-wave-interference',PRESET='air-wedge-flat-fringes',OUT='artifacts/dot-direct-o01-wedge-cancel';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.o01-native-wedge-cancel.v1',source,scope:'One classroom thin-film wedge on Web and true disconnected file; actual same-pointer capture/movement/cancel/lostcapture, physical validity and no latent edit. No new stock representative credit or hardware claim.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});const {origin,server}=await startDistServer(),browser=await launchBrowser();
for(const offline of [false,true]){
 const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
 const row={host,status:'HOLD',shots:[],errors:[]};report.rows.push(row);let ctx,p,cdp;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline,hasTouch:true});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(offline||u.origin!==origin)){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));
  if(offline){
   const file=path.resolve('artifacts/direct-offline-html/o01-wedge-cancel.html');const bin=await fs.readFile(file);row.html={path:file,sha256:hash(bin),bytes:bin.length};
   await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);
  }else{
   const url=new URL(origin);url.searchParams.set('model',MODEL);await p.goto(url.href,{waitUntil:'networkidle'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);await selectPreset(p,PRESET,true);
  }
  const c=p.getByTestId(id);await c.waitFor({state:'visible'});
  async function read(){return c.evaluate(el=>({s:JSON.parse(el.dataset.waveOpticsRendered||'null'),d:JSON.parse(el.dataset.o01DirectTargets||'null'),r:el.getBoundingClientRect().toJSON()}));}
  const base=await read();assert.equal(base.s.mode,'thin-film-wedge');assert.equal(base.s.outerTime,0);assert.equal(base.s.defectMode,'flat');
  const target=base.d.handles.find(h=>h.id==='wedge-angle');assert.ok(target&&base.d.layers.includes('apparatus'));
  const v=base.d.viewport;
  function toClient(q){return{x:base.r.left+q.x*base.r.width/v.width,y:base.r.top+q.y*base.r.height/v.height};}
  const pt=toClient(target.screen),hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt);assert.equal(hit,id);
  const bAngle=base.s.wedgeAngleDeg,dAngle=bAngle>=.026?bAngle-.004:bAngle+.004;
  const deltaY=900*(Math.tan(dAngle*Math.PI/180)-Math.tan(bAngle*Math.PI/180))*.24*Math.min(v.width,v.height)*v.scale;
  const dest=toClient({x:target.screen.x,y:target.screen.y-deltaY});
  row.points={pt,dest,bAngle,dAngle,target};
  await c.evaluate(el=>{window.__o01Events=[];for(const type of ['pointerdown','pointermove','gotpointercapture','pointercancel','lostpointercapture'])el.addEventListener(type,e=>window.__o01Events.push({type,id:e.pointerId,kind:e.pointerType,trusted:e.isTrusted,captured:el.hasPointerCapture(e.pointerId)}),true);});
  async function snap(k){const file=path.join(OUT,host+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:hash(buf)});}
  await snap('true-wedge-before');
  cdp=await ctx.newCDPSession(p);
  const touch=(type,q)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:q?[{id:23,x:q.x,y:q.y,radiusX:2,radiusY:2,force:1}]:[]});
  await touch('touchStart',pt);await touch('touchMove',dest);
  await p.waitForFunction(({id,angle})=>Math.abs(JSON.parse(document.querySelector('[data-testid='+id+']')?.dataset.waveOpticsRendered||'null')?.wedgeAngleDeg-angle)<1e-9,{id,angle:dAngle});
  const edited=await read();const t1=await p.evaluate(()=>window.__o01Events);
  const e=t1.find(x=>x.type==='pointerdown');assert.ok(e?.trusted&&e.kind==='touch');assert.ok(t1.some(x=>x.type==='gotpointercapture'&&x.id===e.id&&x.trusted));
  await snap('actual-edited-before-cancel');await touch('touchCancel');
  await p.waitForFunction(n=>['pointercancel','lostpointercapture'].every(t=>window.__o01Events.some(e=>e.id===n&&e.trusted&&e.type===t)),e.id);
  const t2=await p.evaluate(()=>window.__o01Events);assert.ok(t2.some(x=>x.id===e.id&&x.type==='lostpointercapture'&&!x.captured));
  const restored=await read();await p.waitForTimeout(140);assert.deepEqual((await read()).s,restored.s);assert.deepEqual(restored.s,edited.s);
  assert.equal(restored.s.outerTime,0);assert.equal(restored.s.t,0);assert.equal(restored.s.wavelengthNm,base.s.wavelengthNm);assert.equal(restored.s.refractiveIndexN2,base.s.refractiveIndexN2);
  const oracle=base.s.wavelengthNm*1e-6/(2*base.s.refractiveIndexN2*Math.tan(dAngle*Math.PI/180));
  assert.ok(Number.isFinite(restored.s.wedgeFringeSpacingMm)&&Math.abs(restored.s.wedgeFringeSpacingMm-oracle)<1e-5,'independent wedge fringe spacing');
  await snap('cancel-frozen-wedge');assert.deepEqual(row.errors,[]);row.actual={before:base.s,after:restored.s,spacingOracleMm:oracle,events:t2};row.status='PASS_SCOPED_O01_WEDGE_CANCEL';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,host+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:hash(buf)});}catch{}}
 finally{if(cdp)await cdp.detach().catch(()=>{});if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_O01_WEDGE_CANCEL_BOTH':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),hash(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
