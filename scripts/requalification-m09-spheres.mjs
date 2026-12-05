import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-collision-recoil',out='artifacts/requalification-m09-spheres',dist='apps/web/dist';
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
// Frictionless classroom spheres only. Use independently calculated contact
// geometry and momentum/restitution, with before and after real-browser frames.
const specs=[
 {id:'elastic-1d-heavy-hits-light',key:'elastic-e1',m:4,M:1,R:.6,b:0,v:3,e:1},
 {id:'elastic-1d-heavy-hits-light',key:'inelastic-e05',m:4,M:1,R:.6,b:0,v:3,e:.5},
 {id:'elastic-1d-heavy-hits-light',key:'same-speed-e0',m:4,M:1,R:.6,b:0,v:3,e:0},
 {id:'oblique-equal-mass-elastic',key:'oblique-hit',m:2,M:2,R:.6,b:.36,v:4,e:1},
 {id:'oblique-grazing',key:'oblique-graze',m:2,M:2,R:.6,b:.6,v:4,e:1},
 {id:'oblique-miss',key:'oblique-miss',m:2,M:2,R:.6,b:.66,v:4,e:1}
];
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-collision-recoil'&&document.querySelector('[data-testid=preset-select] option[value=elastic-1d-heavy-hits-light]'));
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const read=()=>canvas.evaluate(q=>JSON.parse(q.dataset.collisionRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async n=>{const f=n+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
 async function runTo(t){
  assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
  await page.waitForFunction(t=>{
   const d=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.collisionRendered||'null');
   if(!d||d.t<t)return false;
   const p=[...document.querySelectorAll('[data-testid=btn-play-pause][aria-label=暂停]')].find(p=>p.getBoundingClientRect().width);
   p?.click();return !!p;
  },t,{timeout:12000});
  await settle();return read();
 }
 for(const p of specs){
  await selectPreset(page,p.id,true);
  if(p.e!==1){
   const slider=page.getByTestId('param-slider-restitutionE');
   if(!await slider.isVisible()){
    const advanced=page.locator('[data-testid="right-control-panel"] details').filter({has:slider});
    if(await advanced.count()&&!await advanced.evaluate(d=>d.open))await advanced.locator('summary').click();
   }
   await slider.fill(String(p.e));assert.equal(Number(await slider.inputValue()),p.e);
  }
  await page.waitForFunction(([mode,b])=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.collisionRendered||'null');
   return s?.mode===mode&&s.t===0&&(mode==='collision-1d'||s.impactParamB===b);
  },[p.b===0?'collision-1d':'collision-2d-oblique',p.b]);
  await settle();
  const initial=await read();close(initial.y1-initial.y2,p.b,1e-8);
  close(initial.vx1,p.v,1e-8);close(initial.vx2,0,1e-8);
  const hasImpulse=p.b<p.R;
  const dx=hasImpulse?Math.sqrt(p.R*p.R-p.b*p.b):0,T=(initial.x2-initial.x1-dx)/p.v;
  await page.getByTestId('btn-fullscreen-speech').click();
  const before=await runTo(T-.105);assert.ok(before.t<T);assert.equal(before.collided,0);
  close(before.x1,initial.x1+p.v*before.t,1e-8);close(before.heatLostJ,0,1e-10);await shot(p.key+'-before');
  const after=await runTo(T+.025);assert.ok(after.t>=T);await shot(p.key+'-after');
  const late=await runTo(T+.24);await shot(p.key+'-late');
  const nx=dx/p.R,ny=-p.b/p.R,a=p.v*nx;
  const J=hasImpulse?(1+p.e)*(p.m*p.M/(p.m+p.M))*a:0;
  const Q=hasImpulse?.5*(p.m*p.M/(p.m+p.M))*(1-p.e*p.e)*a*a:0;
  for(const d of [after,late]){
   assert.equal(d.collided,Number(hasImpulse));
   close(d.vx1,p.v-J*nx/p.m,1e-8);close(d.vy1,-J*ny/p.m,1e-8);
   close(d.vx2,J*nx/p.M,1e-8);close(d.vy2,J*ny/p.M,1e-8);
   close(d.heatLostJ,Q,1e-8);
   close(d.px,p.m*p.v,1e-8);close(d.py,0,1e-8);
   close(d.ek+Q,.5*p.m*p.v*p.v,1e-8);
   if(hasImpulse){
    close(d.impactTime,T,1e-8);close(d.normalImpulse,J,1e-8);
    close(d.normalBefore,a,1e-8);close(d.normalAfter,-p.e*a,1e-8);
   }else{
    assert.ok(!('impactTime'in d));close(d.x1,initial.x1+p.v*d.t,1e-8);close(d.y1,initial.y1,1e-8);
   }
  }
  rows[p.key]={preset:p.id,testRestitution:p.e,theoryTime:T,timeMeaning:hasImpulse?'entry impulse':'closest approach',impulse:J,heat:Q,before,after,late};
  await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
