import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from '../../../scripts/visual-audit.mjs';

const model='stse-em-devices-suite';
const cases=[
 ['cyclotron-classic-vs-rel','cyclotron','cyclotronAnalyticalEnergyJ',2],
 ['hall-electron-vs-hole','hall-sensor','hallVoltageMv',1],
 ['mhd-peak-power','mhd-generator','mhdLoadCurrentA',1],
 ['velocity-selector-spectrometer','velocity-selector','selectedSpeed',-1],
 ['cyclotron-gap-classroom','cyclotron','cyclotronAnalyticalEnergyJ',2],
 ['flowmeter-open-circuit','em-flowmeter','flowVoltageMv',1]
];
const out='artifacts/dot-r14-s02-interactions', root='apps/web/dist';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);
 return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];
});
assert.equal(source,build.source);
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));
assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const report={source,build,scope:"S02 classroom apparatus controls; no other models",rows:[],external:[],errors:[],status:'RUNNING'};
fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
const {server,origin}=await startDistServer();
const browser=await launchBrowser();
const uniform=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(Math.abs(a),Math.abs(b),1e-32);
try {
 for(const [id,device,key,power] of cases){
  const row={id,device,key,power,files:[],status:'HOLD'};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(11000);
  page.on('pageerror',e=>report.errors.push({id,message:e.message}));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
  const canvas=page.getByTestId('simulation-canvas');
  const shot=async label=>{const name=id+'--'+label+'.png',b=await page.screenshot({path:path.join(out,name)});row.files.push({name,sha256:hash(b)});};
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.deviceRendered||'null'));
  const handleMap=()=>canvas.evaluate(c=>JSON.parse(c.dataset.s02PaintedHandles||'null'));
  const show=async()=>{if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();await page.getByTestId('btn-close-parameter-panel').waitFor();};
  const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await page.getByTestId('btn-close-parameter-panel').waitFor({state:'hidden'});};
  const more=async()=>{const summary=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();if(await summary.count()&&!await summary.evaluate(e=>e.parentElement.open))await summary.click();};
  const readB=async()=>{await show();await more();const input=page.getByTestId('param-slider-bFieldT');await input.waitFor();return {value:Number(await input.inputValue()),text:(await page.getByTestId('param-value-bFieldT').textContent()).trim()};};
  try {
   await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});
   await page.waitForFunction(expected=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===expected,model);
   await show();await selectPreset(page,id,true);const beforeB=await readB();await hide();await settle();
   const first=await read(), map=await handleMap();
   assert.equal(first?.device,device);assert.equal(first.demoTime,0);assert.ok(Number.isFinite(first[key]));
   const h=map.rows.find(h=>h.id==='device-b-field'),box=await canvas.boundingBox();
   assert.ok(h&&box&&Math.abs(box.width-map.width)<2&&Math.abs(box.height-map.height)<2);
   assert.equal(h.label,'B='+beforeB.value.toFixed(1)+' T');
   const hit=await canvas.evaluate((e,{x,y})=>{
    const b=e.getBoundingClientRect(),target=document.elementFromPoint(b.left+x,b.top+y);
    return {ok:target===e,element:target?.dataset.testid??target?.localName};
   },h.screen);
   assert.ok(hit.ok,'painted handle hit surface obstructed: '+hit.element);
   row.before={B:beforeB,state:first,handle:h,hit};
   await shot('before');
   // The independent unit witness moved the handle upward by 0.24 world units.
   // Here actual mouse input is delivered at the painted handle; no form fill or private state mutation.
   const x=box.x+h.screen.x,y=box.y+h.screen.y;
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x,y-.24*map.pixelsPerMeter,{steps:6});await page.mouse.up();
   await page.waitForFunction(start=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),m=JSON.parse(c?.dataset.s02PaintedHandles||'null');
    return m?.rows?.find(h=>h.id==='device-b-field')?.label!==start&&m?.rows?.length>0;
   },h.label);
   await settle();const after=await read(),afterH=(await handleMap()).rows.find(h=>h.id==='device-b-field');
   const afterB=await readB();row.dragReadback={B:afterB,state:after};assert.ok(afterB.value>beforeB.value&&afterB.text!==beforeB.text);
   assert.equal(afterH.label,'B='+afterB.value.toFixed(1)+' T');
   const expect=first[key]*(afterB.value/beforeB.value)**power;
   assert.ok(uniform(after[key],expect),key+' observed '+after[key]+' expected '+expect);
   if(device==='mhd-generator')assert.ok(uniform(after.mhdOutputWatt,first.mhdOutputWatt*(afterB.value/beforeB.value)**2));
   if(device==='em-flowmeter')assert.ok(uniform(after.flowRateM3ps,first.flowRateM3ps));
   assert.equal(after.demoTime,0);
   row.after={B:afterB,state:after,handle:afterH,independentPrediction:expect};
   await shot('pointer-and-readout');
   await hide();await settle();
   // Read actual canvas pixels with the same panel/camera geometry and paused time.
   const raster=()=>canvas.evaluate(c=>{const ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data;
     const pixels=[];for(let y=0;y<c.height;y+=4)for(let x=0;x<c.width;x+=4){
       const i=(y*c.width+x)*4;pixels.push((d[i]<<16)|(d[i+1]<<8)|d[i+2]);}
     return {size:[c.width,c.height],pixels};});
   const delta=(a,b)=>{assert.deepEqual(a.size,b.size);return a.pixels.reduce((n,v,i)=>n+(v!==b.pixels[i]),0);};
   const on=await raster();await shot('layer-on-panel-closed');
   await show();await more();
   const layer=page.getByRole('checkbox',{name:'电磁器件工作原理动态视图',exact:true});
   assert.ok(await layer.isChecked());
   await layer.uncheck();assert.equal(await layer.isChecked(),false);await hide();await settle();
   const off=await raster();const disappearance=delta(on,off);
   await shot('main-layer-hidden');
   await show();await more();await layer.check();assert.equal(await layer.isChecked(),true);await hide();await settle();
   const restoredLayer=await raster(),difference=delta(on,restoredLayer);
   await shot('main-layer-restored');
   row.layer={sourceSize:on.size,samples:on.pixels.length,disappearance,difference,
     on:hash(Buffer.from(new Uint32Array(on.pixels).buffer)),off:hash(Buffer.from(new Uint32Array(off.pixels).buffer)),restored:hash(Buffer.from(new Uint32Array(restoredLayer.pixels).buffer))};
   assert.ok(disappearance>20,'visible apparatus layer did not disappear');
   assert.ok(difference<=Math.max(4,disappearance*.05),'apparatus pixels did not substantially restore to same closed-panel state');
   assert.deepEqual(await read(),after,'toggling a layer changed paused apparatus state');
   await show();await selectPreset(page,id,true);const recovered=await readB();await hide();await settle();
   const restored=await read();
   assert.equal(recovered.value,beforeB.value);assert.equal(restored.demoTime,0);assert.ok(uniform(restored[key],first[key]));
   row.restore={B:recovered,state:restored};
   await shot('stock-restored');
   row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);await shot('hold').catch(()=>{});}
  finally{await ctx.close();save();}
 }
 report.status=report.rows.length===6&&report.rows.every(x=>x.status==='PASS_SCOPED')&&!report.errors.length&&!report.external.length?'PASS_SCOPED':'HOLD';
 save();assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
