import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-eddy-vortex-field',out='artifacts/requalification-e06-boundary',dist='apps/web/dist';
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
// Actual paused Canvas plus class view. Extend the earlier H35 single post-exit
// snapshot: use a nonzero ramp but a neutral tracer to bracket the same exact
// geometrical crossing while E is continuous and Bz jumps.
const photos={},rows={},pageErrors=[],external=[];
let browser;
try {
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/')) external.push(q.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-eddy-vortex-field'&&document.querySelector('[data-testid=preset-select] option[value=vortex-neutral-crossing]'));
  const canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.eddyRendered||'null'));
  const shot=async name=>{
    const file=name+'.png';
    photos[file]=digest(await page.screenshot({path:out+'/'+file}));
  };
  const waitState=(t,beta)=>page.waitForFunction(([t,beta])=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null');
    return s&&s.t===t&&Math.abs(s.bDotRate-beta)<1e-9;
  },[t,beta]);
  async function runTo(t){
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await play.click();
    await page.waitForFunction(t=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.eddyRendered||'null');
      if(!s||s.t<t)return false;
      const playing=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(e=>e.getBoundingClientRect().width>0);
      playing?.click();
      return !!playing;
    },t,{timeout:18000});
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const a=await read();
    assert.ok(a.t>=t&&a.t<t+.12,[t,a.t].join(' '));
    return a;
  }
  function field(s,R,beta){
    const r=Math.hypot(s.px,s.py),inCore=r<R;
    assert.equal(s.inCore,Number(inCore));
    const factor=beta/2*(inCore?1:(R/r)**2);
    close(s.Ex,factor*s.py,1e-7);close(s.Ey,-factor*s.px,1e-7);
    close(s.eVortexMag,Math.abs(beta)/2*(inCore?r:R*R/r),1e-7);
    return r;
  }

  await selectPreset(page,'vortex-neutral-crossing',true);
  await waitState(0,0);
  const ramp=page.getByTestId('param-slider-bDotRate');
  await ramp.focus();
  for(let i=0;i<10;i++)await ramp.press('ArrowRight');
  await waitState(0,1);
  const hit=Math.sqrt(1.2**2-.6**2)/.6;
  await page.getByTestId('btn-fullscreen-speech').click();
  const pre=await runTo(hit-.16);assert.ok(pre.t<hit);await shot('neutral-ramp-before-exit');
  const post=await runTo(hit+.025);await shot('neutral-ramp-after-exit');
  assert.equal(pre.eventCount,0);assert.equal(post.eventCount,1);
  close(post.eventTime,hit,1e-8);
  for(const x of [pre,post]){
    const r=field(x,1.2,1);
    close(x.px,.6,1e-7);close(x.py,-.6*x.t,1e-7);
    close(x.particleChargeRatio,0,1e-9);
    close(x.specificElectricWork,0,1e-9);
    close(x.specificKineticEnergy,.18,1e-8);
    assert.equal(x.boundaryAmbiguous,0);
    assert.ok(Math.abs(x.eVortexMag-.6)<=.5*Math.abs(r-1.2)+1e-9);
  }
  close(pre.bLocal,1+pre.t,1e-7);close(post.bLocal,0,1e-10);
  rows.neutral={hit,pre,post};
  await page.getByTestId('btn-exit-fullscreen-speech').click();

  await selectPreset(page,'outer-region-1overr-decay',true);
  await waitState(0,2);
  const start=await read();
  await page.getByTestId('btn-fullscreen-speech').click();
  const live=await runTo(.7);await shot('charged-outer-dynamic');
  const late=await runTo(1.3);await shot('charged-outer-late');
  for(const s of [start,live,late]){
    const r=field(s,.8,2);
    assert.ok(r>.8);
    close(s.bLocal,0,1e-10);
    close(r*s.eVortexMag,.64,1e-8);
    close(.5*(s.vx**2+s.vy**2)-.18,s.specificElectricWork,1e-6);
  }
  assert.ok(Math.abs(live.particleRadius-late.particleRadius)>.01);
  assert.ok(Math.abs(live.vx)>.01&&Math.abs(late.specificElectricWork)>.01);
  rows.outer={start,live,late};
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
