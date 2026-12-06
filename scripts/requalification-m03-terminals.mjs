import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-constrained-velocity',out='artifacts/requalification-m03-terminals',dist='apps/web/dist';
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
// Independent terminal times from classroom geometry, evaluated at the
// actual paused browser sample, not by calling the production engine.
const rad=a=>a*Math.PI/180;
const boatL=1.8/Math.sin(rad(25)),boatLimit=1.8/Math.sin(rad(80));
const ladderY=3*Math.sin(rad(55)),dualL=3/Math.sqrt(2);
const cases=[
  {id:'boat-dock-winch',mode:'rope-pull-boat',T:(boatL-boatLimit)/1.5,
    check:s=>{
      const L=boatL-1.5*s.t,x=Math.sqrt(L*L-1.8**2);
      close(s.xA,x,1e-7);close(s.yA,0,1e-8);close(s.vAx,-1.5*L/x,1e-6);
      close(s.accelBoatMag,1.5**2*1.8**2/x**3,2e-5);
      if(s.terminal)close(s.angleDeg,80,1e-6);
    }},
  {id:'ladder-sliding-wall',mode:'ladder-wall',T:ladderY,
    check:s=>{
      const y=ladderY-s.t,x=Math.sqrt(9-y*y);
      close(s.yA,y,1e-8);close(s.xB,x,1e-8);close(s.vAy,-1,1e-9);close(s.vBx,y/x,1e-8);
      if(s.terminal)close(s.yA,0,1e-8);
    }},
  {id:'wedge-vertical-rod',mode:'wedge-rod',T:.75,
    check:s=>{
      const v=2*Math.tan(rad(37));
      close(s.xA,2*s.t,1e-8);close(s.yB,(.5+2*s.t)*Math.tan(rad(37)),1e-8);
      close(s.vAx,2,1e-9);close(s.vBy,v,1e-9);
      if(s.terminal)close(s.xA,s.xB,1e-8);
    }},
  {id:'dual-rope-asymmetric',mode:'dual-rope-pull',T:(2*dualL-3.06)/2.4,
    check:s=>{
      const l1=dualL-1.5*s.t,l2=dualL-.9*s.t;
      close(Math.hypot(s.xA,s.yA),l1,1e-8);close(Math.hypot(s.xA-3,s.yA),l2,1e-8);
      close((-s.xA*s.vAx-s.yA*s.vAy)/l1,1.5,1e-8);
      close(((3-s.xA)*s.vAx-s.yA*s.vAy)/l2,.9,1e-8);
      if(s.terminal){close(l1+l2-3,.06,1e-8);assert.ok(s.yA<-.15);}
    }}
];
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-constrained-velocity'&&document.querySelector('[data-testid=preset-select] option[value=dual-rope-asymmetric]'));
  const canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.constrainedRendered||'null'));
  const frames=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const photo=async(id,phase)=>{
    const name=id+'-'+phase+'.png';photos[name]=digest(await page.screenshot({path:out+'/'+name}));
  };
  const run=async()=>{assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();};
  for(const c of cases){
    await selectPreset(page,c.id,true);
    await page.waitForFunction(mode=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.constrainedRendered||'null');
      return s?.t===0&&s.mode===mode&&s.terminal===0;
    },c.mode);
    await page.getByTestId('btn-fullscreen-speech').click();
    await run();
    await page.waitForFunction(t=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.constrainedRendered||'null');
      if(!s||s.t<t)return false;
      if(s.terminal)return true;
      const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(b=>b.getBoundingClientRect().width);
      p?.click();return !!p;
    },c.T-.14);
    await frames();
    const before=await read();
    assert.ok(before.t>=c.T-.14-1e-9&&before.t<c.T&&before.terminal===0,JSON.stringify({id:c.id,before}));
    c.check(before);await photo(c.id,'before');
    await run();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.constrainedRendered||'null')?.terminal===1);
    await frames();
    const at=await read();
    close(at.t,c.T,1e-8);c.check(at);
    for(const d of [before,at]){
      close(d.projSpeedDiff,0,1e-8);close(d.geometryResidualM,0,1e-8);
    }
    await photo(c.id,'boundary');
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    const step=page.getByTestId('btn-step');
    await step.click();await step.click();await frames();
    const after=await read();
    assert.deepEqual(after,at,'terminal geometry and incoming velocities should remain the same after two further steps');
    await photo(c.id,'after-steps');
    rows[c.id]={analyticTerminalS:c.T,before,at,after};
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
