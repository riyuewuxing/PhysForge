import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const OUT='artifacts/dot-direct-w01-active-probe-cancel',FILE='artifacts/direct-offline-html/w01-active-probe.html',MODEL='wave-vibration-coupling',PRESET='transverse-slope-rule',DIST='apps/web/dist';
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id);
const report={source:process.env.GITHUB_SHA,scope:'Only real active classroom horizontal wave observation probe cancellation, from one safe stock on both hosts. Not a camera or whole model replay.',fixture:{path:FILE,sha256:sha(await fs.readFile(FILE))},rows:[],status:'HOLD'};
assert.match(report.source,/^[a-f0-9]{40}$/);await fs.mkdir(OUT,{recursive:true});
const build=JSON.parse(await fs.readFile(path.join(DIST,'t02-build-provenance.json'),'utf8'));
assert.equal(build.source,report.source);assert.equal(build.indexSha256,sha(await fs.readFile(path.join(DIST,'index.html'))));
async function hashes(d){const result=[];for(const e of (await fs.readdir(d,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
 const file=path.join(d,e.name),rel=path.relative(DIST,file);
 if(e.isDirectory())result.push(...await hashes(file));else if(rel!=='t02-build-provenance.json')result.push([rel,sha(await fs.readFile(file))]);
}return result;}
assert.equal(build.distSha256,sha(Buffer.from(JSON.stringify(await hashes(DIST)))));report.build=build;
const site=await startDistServer(),browser=await launchBrowser();
function screen(q,x,y){const v=q.v,b=q.box,k=Math.min(v.width,v.height)*.24*v.scale;return{x:b.left+(.45*v.width+v.offsetX+x*k)*b.width/v.width,y:b.top+(.5*v.height+v.offsetY-y*k)*b.height/v.height};}
const sameCamera=(r,b)=>{for(const f of ['height','width','offsetX','offsetY','scale'])assert.equal(r.v[f],b.v[f]);};
const staticValues=r=>Object.fromEntries(['mode','frequency','wavelength','amplitude','waveSpeed','direction','causalFront','t'].map(k=>[k,r[k]]));
const near=(a,b,t,n)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,n+' '+a+' vs '+b);
async function row(host){
 const r={host,status:'HOLD',shots:[],errors:[]};report.rows.push(r);let ctx,p,cdp;
 const file=host==='file',id=file?'sf-canvas':'simulation-canvas';
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,hasTouch:true,serviceWorkers:'block'});
  await ctx.route('**/*',rt=>{const u=new URL(rt.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==site.origin)){r.errors.push(u.href);return rt.abort();}return rt.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text());});
  await p.goto(file?pathToFileURL(path.resolve(FILE)).href:site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  if(file){assert.equal(new URL(p.url()).protocol,'file:');if(await by(p,'sf-parameter-panel').isVisible())await by(p,'sf-toggle-parameters').click();}
  else{await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL);await by(p,'preset-select').selectOption(PRESET);const open=by(p,'btn-close-parameter-panel');if(await open.isVisible())await open.click();}
  const can=by(p,id);await can.waitFor({state:'visible'});
  async function get(){return can.evaluate(el=>({r:JSON.parse(el.dataset.waveRendered||'null'),v:JSON.parse(el.dataset.waveView||'null'),box:el.getBoundingClientRect().toJSON()}));}
  await p.waitForFunction(({id})=>{try{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.waveRendered);
   return d?.mode==='transverse'&&d.t===0&&d.causalFront===false&&Number.isFinite(d.probeY);}catch{return false;}},{id});
  const init=await get(),stock=staticValues(init.r),sign=init.r.direction==='right'?1:-1;
  const originalX=init.r.probeX,target=Math.round((originalX+(originalX<=2.3?.55:-.55))*10)/10;
  assert.ok(target>=-3.5&&target<=3.5&&Math.abs(target-originalX)>=.45);
  const a=screen(init,originalX,init.r.probeY),b=screen(init,target,init.r.probeY);
  await p.mouse.move(a.x,a.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:7000});
  assert.equal(await p.evaluate(q=>document.elementFromPoint(q.x,q.y)?.dataset.testid,a),id);
  await can.evaluate(el=>{window.__w01Cancel=[];for(const type of ['pointerdown','pointermove','gotpointercapture','pointercancel','lostpointercapture','pointerup'])document.addEventListener(type,e=>{
   if(e.target===el||el.hasPointerCapture(e.pointerId))window.__w01Cancel.push({type,id:e.pointerId,truth:e.isTrusted,kind:e.pointerType,target:e.target===el,captured:el.hasPointerCapture(e.pointerId),x:e.clientX,y:e.clientY});
  },true);});
  cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const send=(type,pos)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pos?[{id:67,x:pos.x,y:pos.y,radiusX:2,radiusY:2,force:1}]:[]});
  await send('touchStart',a);
  await p.waitForFunction(()=>window.__w01Cancel.some(e=>e.kind==='touch'&&e.truth&&e.target&&e.type==='pointerdown'));
  const down=await p.evaluate(()=>window.__w01Cancel.find(e=>e.kind==='touch'&&e.truth&&e.type==='pointerdown'));assert.equal(typeof down.id,'number');
  for(let i=1;i<=6;i++){await send('touchMove',{x:a.x+(b.x-a.x)*i/6,y:a.y+(b.y-a.y)*i/6});await p.waitForTimeout(25);}
  await p.waitForFunction(({id,x})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.waveRendered).probeX-x)<1e-8,{id,x:target},{timeout:8000});
  const moved=await get();
  assert.deepEqual(staticValues(moved.r),stock);near(moved.r.probeY,init.r.amplitude*Math.sin(-sign*2*Math.PI*target/init.r.wavelength),1e-8,'independent signed probe sample');
  const trace=()=>p.evaluate(()=>window.__w01Cancel);
  let tr=await trace();assert.ok(tr.some(e=>e.id===down.id&&e.kind==='touch'&&e.truth&&e.type==='gotpointercapture'));
  assert.ok(tr.some(e=>e.id===down.id&&e.kind==='touch'&&e.truth&&e.captured&&e.type==='pointermove'&&Math.hypot(e.x-down.x,e.y-down.y)>8));
  assert.equal(await can.evaluate((el,k)=>el.hasPointerCapture(k),down.id),true);
  async function shot(n){const f=path.join(OUT,host+'-'+n+'.png'),b=await p.screenshot({path:f});r.shots.push({path:f,sha256:sha(b)});}
  await shot('moving-probe-held');await send('touchCancel');
  await p.waitForFunction(k=>window.__w01Cancel.some(x=>x.id===k&&x.kind==='touch'&&x.truth&&x.type==='lostpointercapture'),down.id);
  tr=await trace();const i=tr.findIndex(x=>x.id===down.id&&x.truth&&x.type==='pointercancel'),j=tr.findIndex(x=>x.id===down.id&&x.truth&&x.type==='lostpointercapture');
  assert.ok(i>=0&&j>i);assert.ok(!tr.slice(i+1).some(e=>e.id===down.id&&e.kind==='touch'&&(e.type==='pointermove'||e.type==='pointerup')));
  assert.equal(await can.evaluate((el,k)=>el.hasPointerCapture(k),down.id),false);
  const after=await get();assert.deepEqual(after.r,moved.r,'actual canceled gesture preserves last committed observation');sameCamera(after,moved);
  r.proof={original:originalX,target,afterCancel:after.r.probeX,observedY:after.r.probeY,trace:tr,physicalTime:0};
  await shot('after-cancel');assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED_ACTUAL_W01_PROBE_CANCEL';
 }catch(e){r.failure=String(e?.stack||e);try{if(p)r.pointerDiagnostic=await p.evaluate(()=>window.__w01Cancel??null);}catch{}}
 finally{if(cdp)await cdp.detach().catch(()=>{});if(ctx)await ctx.close();}
}
try{await Promise.all([row('web'),row('file')]);}finally{await browser.close();await new Promise(r=>site.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_BOTH_W01_ACTIVE_PROBE_CANCEL':'HOLD';
const data=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),data);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(data))+'  report.json\n');console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.host,r.status,r.failure])}));if(report.status==='HOLD')process.exitCode=1;
