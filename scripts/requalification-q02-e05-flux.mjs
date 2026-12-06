import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-wireframe-rotation',out='artifacts/requalification-q02-e05-flux',dist='apps/web/dist';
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
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
// Independent geometry, not imported from the production simulation.
// Rectangle: overlap of its y interval with each strip, and the two edge fields.
// Circle: integrate in angle so the circular chord endpoints are smooth;
// approximate the derivative by a central difference away from all boundaries.
function square(y){
  const r=.4,L=.8,B=1.5;
  const overlap=(lo,hi)=>Math.max(0,Math.min(y+r,hi)-Math.max(y-r,lo));
  const signedField=y=>y>0||y< -2?0:y> -1?B:-B;
  return {phi:L*B*(overlap(-1,0)-overlap(-2,-1)),G:L*(signedField(y+r)-signedField(y-r))};
}
function circleFlux(y){
  const r=.4, lo=Math.max(-1,(-2-y)/r),hi=Math.min(1,-y/r);
  if(lo>=hi)return 0;
  const low=Math.asin(lo),high=Math.asin(hi),n=128,h=(high-low)/n;
  const f=q=>2*r*r*Math.cos(q)**2*(1-(y+r*Math.sin(q))/2);
  let sum=f(low)+f(high);
  for(let i=1;i<n;i++)sum+=(i%2?4:2)*f(low+h*i);
  return h*sum/3;
}
const specs=[
  {id:'dual-opposite-field-2x-emf',profile:'dual-opposite',R:1,m:.5,y0:.65,v0:2,bounds:[.4,-.4,-.6,-1.4,-1.6,-2.4],oracle:square,
    signs:[0,-1,0,1,0,-1,0]},
  {id:'circle-gradient-flux',profile:'linear-gradient',R:2,m:1,y0:.65,v0:1,bounds:[.4,-.4,-1.6,-2.4],
    oracle:y=>({phi:circleFlux(y),G:(circleFlux(y+1e-5)-circleFlux(y-1e-5))/2e-5}),signs:[0,-1,-1,1,0]}
];
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-wireframe-rotation'&&document.querySelector('[data-testid=preset-select] option[value=circle-gradient-flux]'));
  const canvas=page.getByTestId('simulation-canvas');
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.wireRendered||'null'));
  for(const p of specs){
    await selectPreset(page,p.id,true);
    await page.waitForFunction(profile=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null');
      return s?.fieldProfile===profile&&s.t===0;
    },p.profile);
    await page.getByTestId('btn-fullscreen-speech').click();
    const stages=rows[p.id]=[];
    for(let i=0;i<=p.bounds.length;i++){
      if(i){
        assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
        await page.waitForFunction(({n,upper})=>{
          const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null');
          if(!d||d.eventCount<n||d.centerY>=upper)return false;
          const b=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(e=>e.getBoundingClientRect().width>0);
          b?.click();
          return !!b;
        },{n:i,upper:p.bounds[i-1]-.025},{timeout:20000});
        assert.equal(await play.getAttribute('aria-label'),'运行');
        await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      }
      const d=await read();
      assert.equal(d.eventCount,i,JSON.stringify({preset:p.id,i,y:d.centerY}));
      if(i){
        assert.ok(d.centerY<p.bounds[i-1]-.025&&d.vy<0);
        if(i<p.bounds.length)assert.ok(d.centerY>p.bounds[i]);
      }
      const {phi,G}=p.oracle(d.centerY);
      const emf=-G*d.vy,I=emf/p.R;
      close(d.fluxWb,phi,2e-7);
      close(d.cuttingFactorWbPerM,G,4e-7);
      close(d.emfV,emf,4e-6);close(d.currentA,I,4e-6);
      close(d.ampereForceN,G*I,1e-5);
      close(d.ampereForceN*d.vy,-p.R*d.currentA**2,2e-6);
      close(.5*p.m*d.vy**2+p.m*9.8*d.centerY+d.jouleHeatJ,.5*p.m*p.v0**2+p.m*9.8*p.y0,2e-6);
      assert.equal(Math.abs(emf)<1e-7?0:Math.sign(emf),p.signs[i]);
      if(i)assert.ok(d.jouleHeatJ>=stages.at(-1).actual.jouleHeatJ-1e-9);
      stages.push({phase:i,actual:d,independent:{phi,G,emf,I}});
      const name=p.id+'-phase-'+i+'.png';
      photos[name]=digest(await page.screenshot({path:out+'/'+name}));
    }
    await page.getByTestId('btn-exit-fullscreen-speech').click();
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
