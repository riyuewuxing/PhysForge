import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-piston-gas-laws',out='artifacts/requalification-f01-classroom',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='thermo-piston-gas-laws'&&document.querySelector('[data-testid="preset-select"] option[value=pump-zero-stroke]'));
 const canvas=page.getByTestId('simulation-canvas'),btn=id=>page.locator('[data-testid="'+id+'"]:visible');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.thermoRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async(id,tag)=>{
  const n=id+'-'+tag+'.png',ui=await page.evaluate(()=>{
   const box=id=>{const e=[...document.querySelectorAll('[data-testid="'+id+'"]')].find(x=>x.getBoundingClientRect().width>0);if(!e)return null;
      const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
   return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,canvas:box('simulation-canvas'),inspector:box('f01-readouts'),full:box('btn-exit-fullscreen-speech'),transport:box('btn-play-pause')};
  });
  assert.ok(ui.canvas&&ui.transport&&ui.viewport[0]===1920&&ui.viewport[1]===1080);
  photos[n]=digest(await page.screenshot({path:out+'/'+n}));return {ui,state:await read()};
 };
 const open=async id=>{await selectPreset(page,id,true);await settle();};
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();};
 const pair=async (id,tag)=>{
  const a=await shot(id,tag+'-bench');await enter();const b=await shot(id,tag+'-full');
  assert.deepEqual(b.state,a.state);await exit();assert.deepEqual(await read(),a.state);return {bench:a.ui,full:b.ui,state:a.state};
 };
 async function until(t){
  assert.equal(await btn('btn-play-pause').getAttribute('aria-label'),'运行');await btn('btn-play-pause').click();
  await page.waitForFunction(t=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermoRendered||'null');
   if(!s||s.t<t)return false;
   const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(b=>b.getBoundingClientRect().width>0);
   if(!p)return false;p.click();return true;
  },t,{timeout:10000});
  await settle();return read();
 }
 for(const [id,heat] of [['cylinder-pin-detach',true],['cylinder-cooling-hit-pin',false]]){
  await open(id);const first=await read();
  assert.equal(first.t,0);
  const tCrit=Math.abs(first.criticalTempK-first.initialTempK)/first.heatingRateKPerS,tEnd=Math.abs(first.targetTempK-first.initialTempK)/first.heatingRateKPerS;
  const series=[{tag:'start',...await pair(id,'start')}];
  await btn('btn-step').click();await settle();const step=await read();assert.ok(step.t>0&&step.t<tCrit);
  const targets=[['first-phase-mid',tCrit*.48],['before-corner',tCrit-.12],['after-corner',tCrit+.12],['second-phase-mid',(tCrit+tEnd)*.5],['target',tEnd+.06]];
  for(const [tag,t] of targets){
   const s=await until(t);
   assert.ok(s.t>=t&&s.outerTime===s.t);
   assert.equal(s.floating,Number(s.t>=tCrit?heat:!heat));
   assert.equal(s.events.length,Number(s.t>=tCrit));close(s.pvOverNrt,1,1e-9);
   series.push({tag,...await pair(id,tag)});
  }
  close(series.at(-1).state.temperatureK,first.targetTempK,1e-7);
  await btn('btn-reset').click();await settle();const reset=await read();
  assert.equal(reset.t,0);assert.equal(reset.events.length,0);close(reset.temperatureK,first.initialTempK,1e-8);
  rows[id]={kind:'dynamic',series,stepS:step.t,resetS:reset.t,tCrit,tEnd};
 }
 const cases=[
  ['mercury-tube-inverted-spill','tubeTiltDeg',[-55,-60,90]],
  ['mercury-spill-conserved','tubeTiltDeg',[-15,-20,0]],
  ['mercury-horizontal-reference','tubeTiltDeg',[-15,-20,0]],
  ['vacuum-pump-boyle-strokes','pumpStrokesK',[0,1,10]],
  ['pump-injection-stages','pumpStrokesK',[0,1,10]],
  ['pump-zero-stroke','pumpStrokesK',[1,0]]
 ];
 for(const [id,key,values] of cases){
  await open(id);
  const series=[{tag:'default',...await pair(id,'default')}];
  for(const [j,v] of values.entries()){
   const input=page.getByTestId('param-slider-'+key);
   await input.fill(String(v));await settle();
   const s=await read();assert.equal(s[key],v);assert.equal(s.t,0);
   assert.ok(await btn('btn-play-pause').isDisabled());
   const tag='control-'+j;series.push({tag,...await pair(id,tag)});
  }
  rows[id]={kind:'static',control:key,series};
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
