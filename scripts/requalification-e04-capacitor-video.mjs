import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset='single-rod-capacitor';
const productSha='3ea46442ecb579a0262b42d69b08e36597198d95';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,productSha,'Do not substitute a newer build for the exact already-reviewed capacitor candidate');
const dist='apps/web/dist',out='artifacts/requalification-e04-capacitor-video';
fs.mkdirSync(out,{recursive:true});
const digest=b=>createHash('sha256').update(b).digest('hex');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=p+'/'+e.name;
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[f.slice(dist.length+1),digest(fs.readFileSync(f))]];
});
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,productSha);
assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
const allowed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(allowed.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),'Candidate product files changed since the already-built run: '+allowed.join(','));
const report={source,productSource:build.source,build,browser:null,preset,scope:'focused actual wall-clock browser video on the exact capacitor candidate from already-passed run 47383100020; no responsive matrix, analytic rerun, or renewed A/B/C/F assertions',status:'NOT_RUN',trace:null,video:null,photos:{},errors:[],external:[]};
let browser,server,context,page,video;
try{
  const started=await startDistServer();server=started.server;const origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out,size:{width:1280,height:720}}});
  page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  const canvas=page.getByTestId('simulation-canvas');
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const selector=page.getByTestId('preset-select');await selector.selectOption(preset);
  assert.equal(await selector.inputValue(),preset);
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');return s?.rodMode==='single'&&s?.v1===4&&s?.magneticB===2&&s?.railWidth===1&&s?.t===0;},undefined,{timeout:10000});
  const initial=await read();assert.equal(initial.t,0);
  const initialPng='capacitor-video-initial.png';
  report.photos[initialPng]=digest(await page.screenshot({path:out+'/'+initialPng}));
  await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const r={samples:[],observer:null,startWallMs:performance.now(),endWallMs:null};
    const save=()=>{try{const s=JSON.parse(c.dataset.inductionRendered||'null');if(s&&(!r.samples.length||s.t!==r.samples.at(-1).t))r.samples.push({t:s.t,x1:s.x1,v1:s.v1,current:s.current,wallMs:performance.now()});}catch{}};
    save();r.observer=new MutationObserver(save);r.observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});window.__pfCapVideoTrace=r;
  });
  const wallStart=await page.evaluate(()=>performance.now());
  const play=page.getByTestId('btn-play-pause');await play.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=2.04,undefined,{timeout:15000});
  assert.equal(await play.getAttribute('aria-label'),'暂停');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await page.evaluate(()=>{const r=window.__pfCapVideoTrace;r.endWallMs=performance.now();r.observer.disconnect();});
  const paused=await read(),trace=await page.evaluate(()=>{const r=window.__pfCapVideoTrace;delete window.__pfCapVideoTrace;return r;});
  const wallEnd=await page.evaluate(()=>performance.now());
  assert.ok(paused.t>=2.04&&paused.rodMode==='single');
  assert.ok(trace.samples.length>=80,'need real rendered states across the playback, got '+trace.samples.length);
  const gaps=trace.samples.slice(1).map((s,i)=>s.t-trace.samples[i].t);
  for(let i=1;i<trace.samples.length;i++)assert.ok(trace.samples[i].t>trace.samples[i-1].t);
  const maxGapS=Math.max(...gaps);
  assert.ok(maxGapS<=0.1,'unexplained rendered-state gap >100ms: '+maxGapS);
  await page.waitForTimeout(180);assert.deepEqual(await read(),paused,'paused state advanced after video witness');
  const endPng='capacitor-video-paused-near-2s.png';
  report.photos[endPng]=digest(await page.screenshot({path:out+'/'+endPng}));
  report.trace={physicalDurationS:paused.t-initial.t,renderedStates:trace.samples.length,maxInterrenderGapS:maxGapS,measuredPlaybackWallS:trace.endWallMs-trace.startWallMs,samples:trace.samples,startAndEndWallClockProbeMs:wallEnd-wallStart};
  video=page.video();
  await page.close();page=null;
  const videoPath=out+'/single-rod-capacitor-continuous-browser.webm';
  await video.saveAs(videoPath);
  const raw=fs.readFileSync(videoPath);
  assert.ok(raw.length>50000,'recorded clip is unexpectedly short: '+raw.length+' bytes');
  assert.deepEqual([...raw.subarray(0,4)],[0x1a,0x45,0xdf,0xa3],'recording must be an actual WebM/EBML video stream');
  report.video={file:videoPath.split('/').at(-1),bytes:raw.length,sha256:digest(raw),mime:'video/webm',origin:'Playwright page-level recordVideo at 1280x720; actual browser playback, not a screenshot sequence'};
  report.status='PASS_FOCUSED_ACTUAL_VIDEO_ONLY_CAPACITOR_ROW_STILL_NOT_STRICT_SIGNOFF';
}catch(error){
  report.status='FAIL';report.errors.push(String(error?.stack??error));throw error;
}finally{
  try{await context?.close();}finally{
    try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
  }
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
}
