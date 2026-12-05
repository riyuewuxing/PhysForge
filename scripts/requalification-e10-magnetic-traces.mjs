import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-3d-magnetic-fields',out='artifacts/requalification-e10-magnetic-traces',dist='apps/web/dist';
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
const cases=[
 ['helmholtz-uniform-core-3d','helmholtz-coil',[.18,.47,.85],{r:1,I:2,q:1.5,v:1.2,z:.7}],
 ['single-loop-biot-savart','single-loop',[.18,.47,.85],{r:1,I:2.5,q:1.2,v:1,z:.8}],
 ['finite-solenoid-3d','finite-solenoid',[.14,.35,.65],{r:.7,I:2,q:1.5,v:.8,z:.9}],
 ['uniform-3d-helical-pitch','uniform-helix',[.78,1.65,3.23],{r:1,I:2,q:1,v:1.5,z:1,B:2}],
 ['uniform-negative-charge','uniform-helix',[.12,.39,.83],{r:1,I:2,q:-4,v:2.4,z:-.7,B:4}],
 ['uniform-negative-field','uniform-helix',[.12,.39,.83],{r:1,I:2,q:4,v:2.4,z:-.7,B:-4}],
 ['uniform-zero-field','uniform-helix',[.2,.5,1],{r:1,I:2,q:1,v:1.5,z:1,B:0}],
 ['uniform-parallel-only','uniform-helix',[.2,.5,1],{r:1,I:2,q:1,v:0,z:1,B:2}],
 ['finite-wire-reverse','straight-wire',[.16,.4,.84],{r:1,I:-2.5,q:1.2,v:1,z:.5}]
];
const near=(a,b,e=3e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const xyz=['x','y','z'],photos={},reports={},errors=[],outside=[];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vec=q=>xyz.map(k=>q[k]);
const angles=Array.from({length:768},(_,i)=>{const a=2*Math.PI*(i+.5)/768;return [Math.cos(a),Math.sin(a)];});
const quad=(position,mode,{r,I})=>{
 const [px,py,pz]=vec(position);
 if(mode==='straight-wire'){
  // Independent midpoint line integration rather than endpoint closed formula.
  const b=[0,0,0],n=1600,d=8/n;
  for(let i=0;i<n;i++){const z=-4+(i+.5)*d,den=Math.hypot(px,py,pz-z)**3;b[0]+= -py/den;b[1]+=px/den;}
  return b.map(x=>x*d*I*1e-7);
 }
 const z=mode==='single-loop'?[0]:mode==='helmholtz-coil'?[-r/2,r/2]:Array.from({length:10},(_,i)=>r*(-1.2+2.4*i/9));
 const b=[0,0,0];
 for(const a of z)for(const [c,s] of angles){
  const dl=[-r*s,r*c,0],dr=[px-r*c,py-r*s,pz-a],den=Math.hypot(...dr)**3,k=cross(dl,dr);
  for(let j=0;j<3;j++)b[j]+=k[j]/den;
 }
 return b.map(x=>x*(2*Math.PI/768)*I*1e-7);
};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 const stage=page.getByTestId('three-stage-container');
 await stage.waitFor({state:'visible',timeout:25000});
 const renderer=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return null;
  const debug=g.getExtension('WEBGL_debug_renderer_info');return {renderer:debug?g.getParameter(debug.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),version:g.getParameter(g.VERSION)};});
 assert.ok(renderer,'browser does not have WebGL2');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),scope=page.getByTestId('btn-expand-oscilloscope');
 if(await scope.isVisible())await scope.click();
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async()=>JSON.parse(await stage.getAttribute('data-magnetic-rendered'));
 const checkState=(s,m,mode)=>{
  near(s.currentI,m.I);near(s.qOverM,m.q);near(s.radiusR,m.r);assert.equal(s.geometryType,mode);
  assert.ok(s.fieldDefined&&!s.domainHalted);
  const v=vec(s.velocity),b=vec(s.B),a=vec(s.a),q=mode==='uniform-helix'?m.q:1e6*m.q;
  near(Math.hypot(...v),Math.hypot(m.v,m.z),1e-8);near(v.reduce((n,x,i)=>n+x*a[i],0),0,1e-8);
  for(const [i,f] of cross(v,b).entries())near(q*f,a[i],1e-9);
  if(mode==='uniform-helix'){
   const w=m.B*m.q,arg=w*s.t,C=Math.cos(arg),S=Math.sin(arg);
   near(b[0],0);near(b[1],0);near(b[2],m.B);
   // The Cayley angle differs from the continuum angle by <= (|w|h)^3/12
   // per substep; the published uniform-step bound is |w|h <= 0.002.
   const absoluteVelocityBudget=Math.abs(m.v*arg)*.002**2/12+1e-8;
   assert.ok(Math.hypot(v[0]-m.v*C,v[1]+m.v*S)<=absoluteVelocityBudget,
    JSON.stringify({t:s.t,v,expected:[m.v*C,-m.v*S],absoluteVelocityBudget}));
   near(v[2],m.z,1e-9);
   near(s.position.x,.4+m.v*(w?S/w:s.t));near(s.position.y,w?m.v*(C-1)/w:0);near(s.position.z,-1.2+s.t*m.z);
   return 0;
  }
  const want=quad(s.position,mode,m),err=Math.hypot(...want.map((x,i)=>x-b[i]))/Math.max(1e-9,Math.hypot(...want));
  assert.ok(err<3e-4,JSON.stringify({mode,t:s.t,err,p:s.position,want,b}));return err;
 };
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.t===0&&s.geometryType===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await settle();
  const start=await stage.evaluate(n=>({field:n.dataset.renderedFieldArrow,force:n.dataset.renderedForceArrow,lines:Number(n.dataset.fieldLineCount),conductors:Number(n.dataset.conductorCount),arrow:Number(n.dataset.currentArrowDirection)}));
  if(mode==='uniform-helix'&&m.B===0)assert.deepEqual([start.field,start.force,start.lines],['false','false',0]);
  if(id==='uniform-parallel-only')assert.equal(start.force,'false');
  if(mode==='straight-wire')assert.deepEqual([start.conductors,start.arrow],[1,-1]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrE10Tick);window.pfrE10=[];
   const fn=()=>{const v=window.pfrE10,s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrE10Tick=requestAnimationFrame(fn);};fn();});
  const points=[];
  const shot=async suffix=>{const n=id+'-'+suffix+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
  for(const t of times){
   await play.click();
   await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t>=t,t,{timeout:25000});
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=magnetic-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   const s=await read();points.push(s);
   near(parseFloat(await page.getByTestId('magnetic-vx').innerText()),s.velocity.x,6e-4);
   await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrE10Tick);return window.pfrE10;});
  assert.ok(trace.length>=12*times.at(-1),id+' insufficient rendered samples');
  let maxRelativeFieldError=0;
  for(const s of trace)maxRelativeFieldError=Math.max(maxRelativeFieldError,checkState(s,m,mode));
  for(const s of points)maxRelativeFieldError=Math.max(maxRelativeFieldError,checkState(s,m,mode));
  const last=points.at(-1);
  assert.ok(last.trailCount>1);
  if(mode==='uniform-helix'&&m.B&&m.v)assert.ok(last.t>=2*Math.PI/Math.abs(m.B*m.q));
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),last);await shot('full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  reports[id]={start,points,trace,maxRelativeFieldError};console.log(id,trace.length,maxRelativeFieldError);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,reports,photos,errors,outside,browser:browser.version()},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
