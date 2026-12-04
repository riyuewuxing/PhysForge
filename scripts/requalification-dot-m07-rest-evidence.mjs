import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/dot-m07-rest-evidence';
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dist:hash(JSON.stringify(walk(dist))),cases:[],errors:[],outside:[],photos:{}};
assert.equal(report.dist,'62c0d438e5fd534ff5f17d9c3ec56c202736e3b43abaafa7044445016f19118e');
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let b,c;
try {
 b=await launchBrowser();report.browser=b.version();
 for(const id of ['conical-pendulum-rest']){
  c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const p=await c.newPage(), t=x=>p.getByTestId(x),canvas=t('simulation-canvas');
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  const reportCase={id,checks:{},failures:[]};report.cases.push(reportCase);
  const picture=async name=>{const f=id+'-'+name+'.png';report.photos[f]=hash(await p.screenshot({path:out+'/'+f,timeout:3500}));};
  const attempt=async(name,fn)=>{try{reportCase.checks[name]=await fn();}catch(e){reportCase.failures.push({name,error:e.stack});try{await picture(name+'-hold');}catch{}}};
  const openTools=async()=>{if(!await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const closeTools=async()=>{if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const get=()=>canvas.evaluate(e=>({state:JSON.parse(e.dataset.turntableRendered),camera:JSON.parse(e.dataset.turntableViewport)}));
  const pix=async()=>hash(await canvas.evaluate(e=>e.toDataURL('image/png')));
  const scope=()=>t('uplot-container').evaluate(e=>({n:+e.dataset.sampleCount,keys:[e.dataset.plotChannelA,e.dataset.plotChannelB],maxT:+e.dataset.scopeMax,timeType:e.dataset.scopeTimeType,plot:!!e.querySelector('.uplot canvas')}));
  const btn=async x=>{
   if(await t('topbar').getByTestId('btn-'+x).isVisible())await t('topbar').getByTestId('btn-'+x).click();
   else {await openTools();await t('menu-btn-'+x).click();await closeTools();}
   await settle();
  };
  await p.goto(origin+'/PhysForge/?model=mech-conical-turntable');
  await p.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered));
  if(!await t('preset-select').isVisible()){await openTools();await t('btn-tools-parameter-panel').click();await closeTools();}
  await selectPreset(p,id,true);await settle();
  await attempt('export',async()=>{
   assert.equal((await get()).state.t,0);
   if(await t('btn-export-studio').isVisible())await t('btn-export-studio').click();
   else{await openTools();await t('btn-export-studio-menu').click();}
   try{
    const box=t('svg-preview-box');await box.getByRole('img').or(box.locator('svg')).first().waitFor({state:'visible'});
    const svg=box.locator('svg');
    const m=await svg.evaluate(e=>({viewBox:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(x=>{
     const b=x.getBBox();return {text:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height}}),lines:e.querySelectorAll('line,path,polyline,polygon').length}));
    assert.ok(m.viewBox&&m.lines>=3&&m.labels.length>=3);
    assert.ok(m.labels.some(l=>l.text==='竖直静止 · 无圆周轨道'));
    assert.ok(!m.labels.some(l=>/r=L sinθ|同一相位/.test(l.text)));
    const shape=await svg.evaluate(e=>[...e.querySelectorAll('circle')].map(x=>[x.getAttribute('r'),x.getAttribute('fill')]));
    assert.equal(shape.length,3);
    assert.ok(shape.every(([r])=>+r>0&&+r<35));
    reportCase.staticShape={circleRadii:shape};
    const event=p.waitForEvent('download');await t('btn-download-svg').click();const download=await event;
    const f=id+'-actual-export.svg';await download.saveAs(out+'/'+f);const raw=fs.readFileSync(out+'/'+f);
    const verify=await p.evaluate(input=>{const d=new DOMParser().parseFromString(input,'image/svg+xml');const e=d.documentElement;
      return {valid:e.localName==='svg'&&!d.querySelector('parsererror'),vb:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(x=>x.textContent),lines:e.querySelectorAll('line,path,polyline,polygon').length};},raw.toString());
    assert.equal(verify.valid,true);assert.equal(verify.vb,m.viewBox);assert.equal(verify.lines,m.lines);
    assert.deepEqual(verify.labels,m.labels.map(x=>x.text));
    await picture('vector-studio');return {file:f,bytes:raw.length,sha256:hash(raw),metrics:m};
   }finally{if(await t('btn-close-export-studio').isVisible())await t('btn-close-export-studio').click();await closeTools();}
  });
  await attempt('stepsAndScope',async()=>{
   if(await t('btn-expand-oscilloscope').isVisible())await t('btn-expand-oscilloscope').click();
   await settle();const zero=await get();const before=await scope(); assert.equal(zero.state.t,0);
   await btn('step');const one=await get();
   await btn('step');const two=await get();
   assert.ok(Math.abs(one.state.t-1/60)<1e-8&&Math.abs(two.state.t-2/60)<1e-8);
   assert.equal(two.state.phaseRad,0);assert.equal(one.state.phaseRad,0);
   const physical=x=>{const {t,...s}=x.state;return s;};assert.deepEqual(physical(two),physical(zero));assert.deepEqual(physical(one),physical(zero));
   assert.equal(two.state.tensionN,9.8);assert.ok(!('period' in two.state));
   await p.waitForFunction(()=>+document.querySelector('[data-testid=uplot-container]')?.dataset.sampleCount>=3);
   const stable=await scope();
   assert.ok(stable.plot&&stable.n===3&&stable.timeType==='elapsed'&&stable.maxT>=two.state.t);
   await t('scope-channel-a').click();await settle();const a=await scope();
   await t('scope-channel-b').click();await settle();const ab=await scope();
   assert.notEqual(a.keys[0],stable.keys[0]);assert.equal(a.keys[1],stable.keys[1]);
   assert.equal(a.keys[0],ab.keys[0]);assert.notEqual(a.keys[1],ab.keys[1]);
   assert.deepEqual(await get(),two);assert.equal(ab.n,stable.n);
   await picture('paused-scope');return {zero:zero.state.t,one:one.state.t,two:two.state.t,before,stable,a,ab};
  });
  await attempt('reference',async()=>{
   await closeTools();const first=await get(),initial=await pix();let reference;
   await openTools();const frame=t('select-reference-frame');
   assert.equal(await frame.inputValue(),'ground');await frame.selectOption('turntable');await closeTools();await settle();
   reference=await get();const tracked=await pix();assert.notEqual(tracked,initial);
   await picture('moving-reference-held');
   await openTools();await frame.selectOption('ground');await closeTools();await settle();
   assert.deepEqual((await get()).state,first.state);assert.deepEqual(reference.state,first.state);
   assert.deepEqual((await get()).camera,first.camera);assert.equal(await pix(),initial);
   return {heldTime:first.state.t,initial,tracked,returnExact:true};
  });
  await c.close();c=null;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 assert.ok(report.cases.every(r=>r.failures.length===0),'scoped proof has preserved failures');
 report.status='M07_STATIC_BRANCH_NATIVE_EXPORT_AND_NO_FAKE_CYCLE_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
