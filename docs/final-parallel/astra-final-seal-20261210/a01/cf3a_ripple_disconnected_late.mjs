import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='wave-2d-ripple-fdtd',out='artifacts/ripple-disconnected-late',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
import {pathToFileURL} from 'node:url';import http from 'node:http';
const approved=JSON.parse(fs.readFileSync(new URL('./cf3a_19_wave_stocks.json',import.meta.url),'utf8')),named=JSON.parse(fs.readFileSync('waves/waves.json','utf8'));
assert.equal(named.product,process.env.PF_PRODUCT);assert.equal(named.rows.length,19);assert.deepEqual(named.rows.map(x=>x.model+'/'+x.key).sort(),approved.map(x=>x.model+'/'+x.key).sort());const bindings={};
async function offlineContext(browser){const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});const cal=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});r.end('wave-calibration')});await new Promise(f=>cal.listen(0,'127.0.0.1',f));const p=await ctx.newPage(),u='http://127.0.0.1:'+cal.address().port+'/';try{assert.equal((await p.goto(u)).status(),200);await ctx.setOffline(true);let msg='';try{await p.goto(u+'offline');}catch(e){msg=String(e.message)}assert.ok(msg.includes('ERR_INTERNET_DISCONNECTED'),msg);bindings.calibration={online:200,offline:'net::ERR_INTERNET_DISCONNECTED',routes:0};}finally{await p.close();await new Promise(f=>cal.close(f));}return ctx;}
async function namedOpen(page,id){const e=named.rows.find(q=>q.key===id&&q.model===model);assert.ok(e);const physicalFile=path.resolve('waves',e.file),b=fs.readFileSync(physicalFile);assert.equal(b.length,e.bytes);assert.equal(digest(b),e.sha256);await page.goto(pathToFileURL(physicalFile).href);await page.reload();await page.getByTestId('sf-canvas').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>navigator.onLine),false);assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);assert.equal(await page.locator('[data-preset-id="'+id+'"]').getAttribute('aria-pressed'),'true');bindings[id]={file:e.file,sha256:e.sha256,bytes:e.bytes,coldReload:true,actualFile:true};}

const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync('artifacts/premerge/exact-selected-build.json','utf8'));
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
const all=['fdtd-double-slit-interference','fdtd-single-slit-diffraction','fdtd-obstacle-shadow-bend','fdtd-refraction-snell','fdtd-double-slit-fast'];
const chosen=process.env.FDTD_ONLY?[process.env.FDTD_ONLY]:all;
assert.ok(chosen.every(p=>all.includes(p)),'only actual valid educational wave presets');
const periods=process.env.FDTD_EXTENDED_SINGLE==="1"?[20,28,36,44]:[4,8,12,16];
if(process.env.FDTD_EXTENDED_SINGLE==="1")assert.deepEqual(chosen,["fdtd-single-slit-diffraction"]);
const data={},images={},errors=[],external=[];
const l2=a=>Math.hypot(...a);
const diff=(a,b)=>l2(a.map((x,i)=>x-b[i]))/l2(b);
const slots=a=>a.slice(26,124);
function differenceOfMeans(a,b){
  const n=a.screenAverageSamples,m=b.screenAverageSamples;
  assert.ok(m>n&&n>0);
  return b.screenIntensity.map((v,i)=>(m*v-n*a.screenIntensity[i])/(m-n));
}
let browser;
try{
  browser=await launchBrowser();
  const c=await offlineContext(browser);
  const page=await c.newPage(),canvas=page.getByTestId('sf-canvas');
  const top=page,play=page.getByTestId('sf-play-pause');
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&true)external.push(r.url());});
  const read=async()=>JSON.parse(await canvas.getAttribute('data-ripple-rendered'));
  for(const preset of chosen){
    await namedOpen(page,preset);
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.rippleRendered??'null')?.fieldTime===0);
    await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
    const init=await read(),period=init.incidentWavelength/init.waveSpeed;
    const snaps=[];
    for(const n of periods){
      const target=init.averageStartTime+n*period;
      await play.click();
      await page.waitForFunction(target=>{
        const state=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.rippleRendered??'null');
        if(state?.fieldTime>=target){
          const b=document.querySelector('[data-testid=sf-play-pause]');if(b?.innerText.includes('暂停'))b.click();
          return true;
        }
        return false;
      },target,{timeout:42000});
      if((await play.innerText()).includes('暂停'))await play.click();
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const s=await read();const file=preset+'-after-'+n+'-periods.png';
      assert.ok(s.fieldTime>=target&&s.fieldTime<target+.35,JSON.stringify({target,reached:s.fieldTime}));
      assert.equal(s.geometryValid,1);assert.ok(s.courantNumber<.5);
      close(s.fieldTime,s.stepsRun*s.solverDt,1e-10);
      assert.equal(s.screenAverageSamples,s.stepsRun-Math.ceil(s.averageStartTime/s.solverDt)+1);
      close(s.screenAverageDuration,s.solverDt*s.screenAverageSamples,1e-9);
      assert.equal(s.screenIntensity.length,s.ny);
      assert.ok(s.screenIntensity.every(x=>Number.isFinite(x)&&x>=0));
      assert.ok(s.centerScreenIntensity>0&&s.peakScreenIntensity>=s.centerScreenIntensity);
      images[file]=digest(await page.screenshot({path:out+'/'+file}));
      snaps.push({...s,file});
    }
    const windows=snaps.slice(1).map((b,i)=>differenceOfMeans(snaps[i],b));
    for(const w of windows)assert.ok(w.every(x=>Number.isFinite(x)&&x>=-1e-7));
    const repeatability={earlier:diff(slots(windows[0]),slots(windows[1])),later:diff(slots(windows[1]),slots(windows[2]))};
    // Record actual interval drift, not a claim of universal convergence on a finite grid.
    const last=windows[2];
    const symmetry=init.mode==='refraction-prism'?null:diff(last.slice(40,75),last.slice(76,111).reverse());
    if(init.mode==='refraction-prism'){
      close(snaps.at(-1).transmittedSpeed,init.waveSpeed/init.refractiveIndexN,1e-9);
      close(snaps.at(-1).transmittedWavelength,init.incidentWavelength/init.refractiveIndexN,1e-9);
    }
    const maxAt=last.slice(16,134).indexOf(Math.max(...last.slice(16,134)))+16;
    data[preset]={period,snaps,windows,repeatability,symmetry,maxAt};
  }
  if(chosen.length===all.length){
    const [slow,fast]=[all[0],all[4]].map(k=>data[k]);
    data.normalizedSpeedComparison={peakSlow:slow.maxAt,peakFast:fast.maxAt,
      lateIntervalDrift:diff(slots(fast.windows.at(-1)),slots(slow.windows.at(-1)))};
  }
  assert.equal(Object.keys(images).length,4*chosen.length);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),bindings,periods,data,images,errors,external},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
