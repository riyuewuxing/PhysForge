import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-eddy-vortex-field',out='artifacts/requalification-q02-e06-boundary',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',process.env.PHYSFORGE_PRODUCT_SHA,source]),process.env.PHYSFORGE_PRODUCT_SHA);
assert.ok(git(['diff','--name-only',process.env.PHYSFORGE_PRODUCT_SHA,source]).split('\n').filter(Boolean).every(s=>/^(LUNA_RUN_STATE_Q02\.json$|scripts\/|docs\/|\.github\/workflows\/|simulations\/em-(?:wireframe-rotation|eddy-vortex-field)\/q02-final\.test\.ts$|simulations\/em-wireframe-rotation\/plugin\.ts$)/.test(s)));
assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,JSON.stringify({actual:a,expected:b,tol}));
const errors=[],external=[],rows={},photos={};
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
  await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
  const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
  const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.eddyRendered||'null'));
  const syncPaused=async()=>{
    await page.waitForFunction(()=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.eddyRendered||'null'),
        r=Number(document.querySelector('[data-testid="eddy-readouts"]')?.dataset.sampleTime),
        p=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
      return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-10&&Math.abs(s.t-p)<1e-10;
    },null,{timeout:6000});
  };
  const startTrace=()=>page.evaluate(()=>{
    cancelAnimationFrame(window.__q02E06raf);
    window.__q02E06trace=[];
    const tick=()=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.eddyRendered||'null');
      if(s&&s.t>(window.__q02E06trace.at(-1)?.t??-1))window.__q02E06trace.push(s);
      window.__q02E06raf=requestAnimationFrame(tick);
    };
    tick();
  });
  const stopTrace=()=>page.evaluate(()=>{cancelAnimationFrame(window.__q02E06raf);return window.__q02E06trace;});
  const captureRun=async(id,duration)=>{
    await selectPreset(page,id,true);
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.eddyRendered||'null')?.t===0);
    await startTrace();
    await play.click();
    await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.eddyRendered||'null')?.t>=t,duration,{timeout:20000});
    await play.click();await syncPaused();
    const final=await read(),trace=await stopTrace();
    assert.ok(trace.length>=Math.floor(duration*20),id+' trace samples '+trace.length);
    photos[id+'-late-1280x720.png']=digest(await page.screenshot({path:out+'/'+id+'-late-1280x720.png'}));
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    photos[id+'-late-classroom-1280x720.png']=digest(await page.screenshot({path:out+'/'+id+'-late-classroom-1280x720.png'}));
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    return {final,trace};
  };

  const outer=await captureRun('outer-region-1overr-decay',2.2);
  const R=.8,beta=2,q=1.2,initialRadius=1.25;
  for(const [i,s] of outer.trace.entries()){
    const r=Math.hypot(s.px,s.py),c=.5*beta*Math.min(1,(R/r)**2);
    near(s.particleRadius,r,1e-8);near(s.bCurrent,.5+beta*s.t,1e-7);
    near(s.Ex,c*s.py,2e-6);near(s.Ey,-c*s.px,2e-6);
    near(s.bLocal,0,1e-10);near(s.inCore,0,1e-10);
    near(s.specificKineticEnergy-.18,s.specificElectricWork,2e-6);
    near(s.specificEnergyResidual,0,2e-6);
    assert.equal(s.boundaryAmbiguous,0);assert.equal(s.eventCount,0);
    assert.ok(r>R,JSON.stringify({i,t:s.t,r,R}));
    if(i)assert.ok(s.t>outer.trace[i-1].t);
  }
  assert.ok(outer.final.t>=2.2);
  assert.ok(outer.final.particleRadius>initialRadius+.01);
  assert.ok(outer.final.eVortexMag<outer.trace[0].eVortexMag);
  rows['outer-region-1overr-decay']={duration:outer.final.t,frameSamples:outer.trace.length,initialRadius:outer.trace[0].particleRadius,finalRadius:outer.final.particleRadius,initialE:outer.trace[0].eVortexMag,finalE:outer.final.eVortexMag,events:outer.final.eventCount,maxResidual:Math.max(...outer.trace.map(s=>Math.abs(s.specificEnergyResidual)))};

  const neutral=await captureRun('vortex-neutral-crossing',2.2),hit=Math.sqrt(1.2**2-.6**2)/.6;
  let bracket=null,prior=null;
  for(const [i,s] of neutral.trace.entries()){
    near(s.px,.6,1e-8);near(s.py,-.6*s.t,2e-7);
    near(s.vx,0,1e-10);near(s.vy,-.6,1e-9);
    near(s.particleSpeed,.6,1e-9);near(s.specificKineticEnergy,.18,1e-9);
    near(s.specificElectricWork,0,1e-9);near(s.boundaryAmbiguous,0,1e-10);
    const expectedCore=s.t<hit?1:0;
    assert.equal(s.inCore,expectedCore,JSON.stringify({i,t:s.t,hit,inCore:s.inCore}));
    assert.equal(s.eventCount,expectedCore?0:1);
    near(s.bLocal,expectedCore*1,1e-9);
    if(prior&&prior.eventCount===0&&s.eventCount===1)bracket={lo:prior.t,hi:s.t,actual:s.eventTime};
    prior=s;
  }
  near(neutral.final.eventTime,hit,1e-8);
  assert.ok(bracket&&bracket.lo<=hit&&bracket.hi>=hit&&bracket.hi-bracket.lo<.12,JSON.stringify(bracket));
  rows['vortex-neutral-crossing']={duration:neutral.final.t,frameSamples:neutral.trace.length,analyticExitTime:hit,eventTime:neutral.final.eventTime,frameBracket:bracket,finalRadius:neutral.final.particleRadius,events:neutral.final.eventCount};
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser.version(),rows,traceSamples:{outer:outer.trace.length,neutral:neutral.trace.length},photos,errors,external},null,2)+'\n');
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
