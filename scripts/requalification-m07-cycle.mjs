import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-conical-turntable',out='artifacts/requalification-m07-cycle',dist='apps/web/dist';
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
// Continuous one-cycle representative and UI threshold cases. We distinguish
// the horizontal circle's one-axis screen projection from a true planar swing.
const g=9.8,L=1.5,w=3.6,P=2*Math.PI/w;
const photos={},pageErrors=[],external=[],rows={};
function check(s,omega){
  const rotating=omega>Math.sqrt(g/L);
  const c=rotating?g/(L*omega*omega):1;
  const r=L*Math.sqrt(1-c*c),phi=rotating?omega*s.t:0;
  close(s.xA,r*Math.cos(phi),1e-8);close(s.yA,1.1-L*c,1e-8);
  close(s.vxA,-r*omega*Math.sin(phi),1e-8);close(s.vyA,0,1e-8);
  close(s.rA,r,1e-8);close(s.ropeLength,L,1e-8);
  close(s.phaseRad,phi,1e-8);close(s.coneTensionY,g,1e-8);
  close(s.tensionN,rotating?L*omega*omega:g,1e-8);
  close(s.kineticEnergy,.5*(omega*r)**2,1e-8);
  close(s.energyResidual,0,1e-9);
  assert.equal(s.rotatingCone,Number(rotating));
  if(rotating){close(s.period,2*Math.PI/omega,1e-8);close(s.tensionN*r/L,omega*omega*r,1e-8);}
  else assert.ok(!('period' in s));
}
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-conical-turntable'&&document.querySelector('[data-testid=preset-select] option[value=conical-pendulum-rest]'));
  const canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.turntableRendered||'null'));
  const sync=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const shot=async k=>{const f=k+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
  async function select(id){
    await selectPreset(page,id,true);
    await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null');return s?.mode==='conical-pendulum'&&s.t===0;});
  }
  await select('conical-pendulum-steady');
  await page.getByTestId('btn-fullscreen-speech').click();await sync();
  const initial=await read();check(initial,w);await shot('steady-initial');
  const samples=await page.evaluate(P=>new Promise((resolve,reject)=>{
    const data=[],start=performance.now();
    const button=()=>[...document.querySelectorAll('[data-testid=btn-play-pause]')].find(el=>el.getBoundingClientRect().width>0);
    const b=button();if(b?.getAttribute('aria-label')!=='运行'){reject(new Error('missing paused play button'));return;}
    b.click();
    const tick=now=>{
      const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null');
      if(d&&d.t>0&&d.t!==data.at(-1)?.t)data.push(d);
      if(d?.t>=P+.035){const q=button();if(q?.getAttribute('aria-label')==='暂停')q.click();resolve(data);return;}
      if(now-start>12000){reject(new Error('full cycle did not render'));return;}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }),P);
  await sync();
  const continuous=[initial,...samples];
  for(const s of continuous)check(s,w);
  const gaps=continuous.slice(1).map((s,i)=>s.t-continuous[i].t);
  assert.ok(continuous.length>=24&&Math.min(...gaps)>0&&Math.max(...gaps)<.12);
  const t1=await read();check(t1,w);
  await shot('steady-near-one-period');
  rows.continuous={periodTheory:P,samples:continuous,largestGap:Math.max(...gaps),pausedAt:t1};
  // Fresh restart for independently labelled, auditable quarter-phase images.
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await select('conical-pendulum-steady');
  await page.getByTestId('btn-fullscreen-speech').click();
  rows.quarters=[];
  for(const [i,f] of [[1,.25],[2,.5],[3,.75]]){
    await play.click();
    await page.waitForFunction(t=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null');
      if(!s||s.t<t)return false;
      const q=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(el=>el.getBoundingClientRect().width>0);
      q?.click();return !!q;
    },P*f);
    await sync();const s=await read();check(s,w);assert.ok(Math.abs(s.t-P*f)<.12);
    rows.quarters.push(s);await shot('steady-quarter-'+i);
  }
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await select('conical-pendulum-rest');
  rows.threshold=[];
  for(const omega of [2.5,2.6]){
    const slider=page.getByTestId('param-slider-omega');await slider.fill(String(omega));
    await sync();const s=await read();check(s,omega);
    await page.getByTestId('btn-fullscreen-speech').click();await sync();
    assert.deepEqual(await read(),s);
    rows.threshold.push({omega,critical:Math.sqrt(g/L),state:s});
    await shot('threshold-'+omega);await page.getByTestId('btn-exit-fullscreen-speech').click();
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
