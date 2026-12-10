import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser} from '../../../../scripts/visual-audit.mjs';
const out=path.resolve('artifacts/p01-s02-permitted'),source=process.env.P01_SOURCE;
const keyCases=[['hall-electron-vs-hole','hall-sensor','hall-material-inputs'],['flowmeter-open-circuit','em-flowmeter','flowmeter-inputs']];
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const receipts={source,probe:process.env.GITHUB_SHA,artifactBase:16298382205,run:process.env.GITHUB_RUN_ID,
 scope:'Only the two separately self-contained and previously verified classroom Hall/Flow HTMLs; file origin, network disabled. Static parameter update, no playback or elapsed simulation.',results:[],errors:[],originals:[]};
const save=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(receipts,null,2)+'\n');
const close=(x,y,t=1e-8)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,JSON.stringify({x,y,t}));
const shot=async(p,label)=>{const filename=label+'.png',bytes=await p.screenshot({path:path.join(out,filename)});receipts.originals.push({filename,sha256:sha(bytes),bytes:bytes.length});};
const browser=await launchBrowser();receipts.browser=browser.version();
const cases=process.env.P01_FLOW_ONLY==='1'?keyCases.filter(x=>x[1]==='em-flowmeter'):keyCases;
for(const [name,device,ownerId] of cases){
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
 const p=await ctx.newPage();p.setDefaultTimeout(11000);
 const err=[],ext=[];p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))ext.push(r.url());});
 await ctx.route('**/*',r=>/^https?:/.test(r.request().url())?r.abort():r.continue());
 await p.addInitScript(()=>{window.p01Devices=[];window.p01SensorEvents=[];const o=new MutationObserver(r=>{for(const v of r){
  if(v.type==='attributes'&&v.target.dataset.testid==='sf-canvas'){
    const d=JSON.parse(v.target.dataset.deviceRendered||'null');if(d)window.p01Devices.push([d.device,d.outerTime]);
  }
 }});o.observe(document,{subtree:true,attributes:true,attributeFilter:['data-device-rendered']});
 for(const t of ['pointerdown','click','input','change','submit'])addEventListener(t,e=>{if(window.p01SensorEvents.length<200)window.p01SensorEvents.push({t,id:e.target?.getAttribute?.('data-testid'),trusted:e.isTrusted});},true);});
 const canvas=p.getByTestId('sf-canvas'),owner=p.getByTestId('direct-scalar-'+ownerId);
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.deviceRendered??'null'));
 const settled=(key,value)=>p.waitForFunction(({key,value,device})=>{const c=document.querySelector('[data-testid="sf-canvas"]');const d=JSON.parse(c?.dataset.deviceRendered||'null');const x=d?.[key];return d?.device===device&&d?.outerTime===0&&(typeof value==='number'?typeof x==='number'&&Math.abs(x-value)<1e-10:x===value);},{key,value,device});
 const measurements=[];
 const valid=(s)=>{assert.equal(s.device,device);assert.equal(s.outerTime,0);
  if(device==='hall-sensor'){
    const q=1.602176634e-19*(s.carrierType==='hole'?1:-1),V=1000*s.bFieldT*s.hallCurrentA/(q*s.hallDensityPerM3*s.hallThicknessM);
    close(s.hallVoltageMv,V);return {n:s.hallDensityPerM3,d:s.hallThicknessM,carrier:s.carrierType,U_mV:s.hallVoltageMv,V};
  }
  // The stamped observable is mV; displayed particleSpeedMps is a separate demo
  // sample. inputSpeedMps is the exact supplied pipe speed in the same render.
  const v=s.inputSpeedMps,u=s.bFieldT*s.flowDiameterM*v,Q=Math.PI*s.flowDiameterM*s.flowDiameterM*v/4;
  close(s.flowVoltageMv/1000,u);close(s.flowRateM3ps,Q);return {D:s.flowDiameterM,v,B:s.bFieldT,U:s.flowVoltageMv/1000,Q:s.flowRateM3ps};
 };
 const edit=async(key,value,label)=>{
   await owner.waitFor({state:'visible'});const box=await owner.boundingBox();
   assert.ok(box&&box.width>0&&box.height>0);
   const x=box.x+box.width/2,y=box.y+box.height/2;
   assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x,y}),'direct-scalar-'+ownerId);
   await p.mouse.click(x,y);
   const editor=p.locator('[id="'+await owner.getAttribute('aria-controls')+'"]');
   await editor.waitFor({state:'visible'});
   const input=editor.getByTestId('direct-scalar-value-'+key);
   await input.scrollIntoViewIfNeeded();
   const dom=await input.evaluate(e=>({value:e.value,tag:e.tagName,valid:e.validity.valid,step:e.step||null}));
   assert.equal(dom.valid,true,'existing model value must be valid in the actual local editor');
   if(dom.tag==='SELECT')await input.selectOption(String(value));else await input.fill(String(value));
   assert.equal(await input.evaluate(e=>e.checkValidity()),true);
   const commit=input.locator('xpath=..').getByRole('button',{name:'应用',exact:true});
   await commit.scrollIntoViewIfNeeded();await commit.click();
   await editor.waitFor({state:'hidden'});
   await settled(key,value);
   measurements.push({label,key,dom,value,result:valid(await read())});
   await shot(p,name+'--'+label);
 };
 try{
  const html=path.join(out,name+'.html');
  await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
  assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await p.evaluate(()=>location.protocol),'file:');
  await settled('device',device);
  const before=valid(await read());await shot(p,name+'--stock');
  if(device==='hall-sensor'){
    await edit('hallThicknessM',.0006,'increase-thickness');
    await edit('hallThicknessM',.0005,'restore-thickness');
    await edit('carrierType','hole','switch-carrier');
    await edit('carrierType','electron','restore-carrier');
  }else{
    await edit('flowDiameterM',.25,'enlarge-pipe');
    await edit('flowDiameterM',.20,'restore-pipe');
  }
  const after=valid(await read());assert.deepEqual(after,before);
  const visits=await p.evaluate(()=>window.p01Devices);assert.ok(visits.length>=3);
  assert.ok(visits.every(([d,t])=>d===device&&t===0),'no other device/frame may be run');
  const inputs=await p.evaluate(()=>window.p01SensorEvents);assert.ok(inputs.filter(e=>e.t==='submit'&&e.trusted).length>=measurements.length);
  assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
  receipts.results.push({name,device,htmlSHA256:sha(fs.readFileSync(html)),before,after,measurements,visits,inputs,status:'PASS_SCOPED'});
 }catch(e){receipts.errors.push({name,error:String(e?.stack??e),errors:err,external:ext});try{await shot(p,name+'--hold');}catch{}}
 finally{await ctx.close();save();}
}
await browser.close();save();console.log(JSON.stringify({results:receipts.results.map(r=>[r.name,r.status,r.measurements]),errors:receipts.errors},null,2));assert.equal(receipts.results.length,cases.length);assert.deepEqual(receipts.errors,[]);
