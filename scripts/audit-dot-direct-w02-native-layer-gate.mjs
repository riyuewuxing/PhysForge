import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const OUT='artifacts/dot-direct-w02-native-layer-gate',FILE='artifacts/direct-offline-html/w02-layer-fast.html',MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-double-slit-fast';
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id);
const report={source:process.env.GITHUB_SHA,scope:'Only visible waveField layer controls in W02 ordinary valid classroom fast-double display. No physics solver replay and no global POE-camera claims.',rows:[],fixture:{path:FILE,sha256:sha(await fs.readFile(FILE))},status:'HOLD'};
assert.match(report.source,/^[a-f0-9]{40}$/);await fs.mkdir(OUT,{recursive:true});
const DIST='apps/web/dist',build=JSON.parse(await fs.readFile(path.join(DIST,'t02-build-provenance.json'),'utf8'));
assert.equal(build.source,report.source);assert.equal(build.indexSha256,sha(await fs.readFile(path.join(DIST,'index.html'))));
async function hashes(d){const result=[];for(const e of (await fs.readdir(d,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
 const file=path.join(d,e.name),rel=path.relative(DIST,file);
 if(e.isDirectory())result.push(...await hashes(file));else if(rel!=='t02-build-provenance.json')result.push([rel,sha(await fs.readFile(file))]);
}return result;}
assert.equal(build.distSha256,sha(Buffer.from(JSON.stringify(await hashes(DIST)))));report.build=build;
const site=await startDistServer(),browser=await launchBrowser();
async function row(host){
 const r={host,status:'HOLD',shots:[],errors:[]};report.rows.push(r);
 const file=host==='file',canvas=file?'sf-canvas':'simulation-canvas';let c,p;
 try{
  c=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,hasTouch:true,serviceWorkers:'block'});
  await c.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==site.origin)){r.errors.push(u.href);return route.abort();}return route.continue();});
  p=await c.newPage();p.on('pageerror',e=>r.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text());});
  await p.goto(file?pathToFileURL(path.resolve(FILE)).href:site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  if(file){
   assert.equal(new URL(p.url()).protocol,'file:');
   if(!await by(p,'sf-parameter-panel').isVisible())await by(p,'sf-toggle-parameters').click();
   await p.locator('[data-preset-id="'+PRESET+'"]').click();
  }else{
   await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL);
   await by(p,'preset-select').selectOption(PRESET);
   if(!await by(p,'right-control-panel').isVisible())await by(p,'btn-tools-parameter-panel').click();
   const det=by(p,'right-control-panel').locator('summary').filter({hasText:'更多参数与图层'});
   if(await det.count()===1&&await det.locator('xpath=..').getAttribute('open')===null)await det.click();
  }
  const field=file?by(p,'sf-layer-waveField'):by(p,'right-control-panel').getByRole('checkbox',{name:'2D 波面振幅伪彩场 u(x,y)',exact:true});
  assert.equal(await field.count(),1);await field.scrollIntoViewIfNeeded();assert.equal(await field.isChecked(),true);
  const source=by(p,'direct-scalar-wave-source'),native=by(p,'direct-scalar-value-amplitude');
  const get=()=>by(p,canvas).evaluate(el=>({r:JSON.parse(el.dataset.rippleRendered||'null'),v:JSON.parse(el.dataset.rippleView||'null'),rect:el.getBoundingClientRect().toJSON()}));
  const same=(x,b)=>{assert.deepEqual(x.r,b.r);for(const k of ['width','height','scale','offsetX','offsetY'])assert.equal(x.v[k],b.v[k]);};
  await source.waitFor({state:'visible'});await source.click();await native.waitFor({state:'visible'});
  const initial=await get();
  assert.equal(initial.r.mode,'double-slit');assert.equal(initial.r.slitSepCells,30);assert.equal(initial.r.fieldTime,0);assert.equal(initial.r.stepsRun,0);assert.equal(initial.r.geometry.valid,true);
  const stock=await native.inputValue();assert.equal(Number(stock),Number(initial.r.amplitude));
  await source.click();await native.waitFor({state:'hidden'});
  const pos=await source.evaluate(el=>{const q=el.getBoundingClientRect();return{x:Math.round(q.x+q.width/2),y:Math.round(q.y+q.height/2)}});
  assert.equal(await p.evaluate(q=>document.elementFromPoint(q.x,q.y)?.closest('button')?.dataset.testid,pos),'direct-scalar-wave-source');
  async function shot(n){const f=path.join(OUT,host+'-'+n+'.png'),data=await p.screenshot({path:f});r.shots.push({path:f,sha256:sha(data)});}
  await shot('initial-visible');
  await field.evaluate(el=>{window.__waveLayerStates=[];el.addEventListener('change',e=>window.__waveLayerStates.push({truth:e.isTrusted,state:e.target.checked}));});
  await field.click();
  await source.waitFor({state:'hidden'});assert.equal(await field.isChecked(),false);assert.equal(await native.isVisible(),false);
  const hidden=await get();same(hidden,initial);
  const hit=await p.evaluate(q=>document.elementFromPoint(q.x,q.y)?.dataset.testid,pos);assert.equal(hit,canvas,'actual canvas at old hidden scalar position, not an overlay or altered viewport');
  await p.evaluate(({id})=>{window.__waveLayerPointer=[];const can=document.querySelector('[data-testid="'+id+'"]');for(const type of ['pointerdown','pointerup'])can.addEventListener(type,e=>window.__waveLayerPointer.push({type,truth:e.isTrusted,target:e.target===can,pointerType:e.pointerType}));},{id:canvas});
  await p.mouse.click(pos.x,pos.y);
  const ev=await p.evaluate(()=>window.__waveLayerPointer);
  assert.deepEqual(ev,[{type:'pointerdown',truth:true,target:true,pointerType:'mouse'},{type:'pointerup',truth:true,target:true,pointerType:'mouse'}]);
  same(await get(),hidden);
  await shot('hidden-with-native-noop');
  await field.click();await source.waitFor({state:'visible'});
  await source.click();await native.waitFor({state:'visible'});assert.equal(await native.inputValue(),stock);same(await get(),initial);
  const layerEvents=await p.evaluate(()=>window.__waveLayerStates);
  assert.deepEqual(layerEvents,[{truth:true,state:false},{truth:true,state:true}]);r.gate={pos,tap:ev,layerEvents,restored:stock,physicalStateUnchanged:true};await shot('restored');
  assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED_W02_NATIVE_LAYER_SCALAR_GUARD';
 }catch(e){r.failure=String(e?.stack||e);}
 finally{if(c)await c.close();}
}
try{await Promise.all([row('web'),row('file')]);}finally{await browser.close();await new Promise(r=>site.server.close(r));}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_W02_NATIVE_LAYER_SCALAR_GUARD_BOTH':'HOLD';
const data=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),data);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(data))+'  report.json\n');
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.host,r.status,r.failure])}));if(report.status==='HOLD')process.exitCode=1;
