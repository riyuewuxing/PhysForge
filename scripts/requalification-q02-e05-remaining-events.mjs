import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-wireframe-rotation',out='artifacts/requalification-q02-e05-remaining-events',dist='apps/web/dist';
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
const cases=[
 ['triangle-loop-linear-emf','wireframe-gravity-fall',[.24,.5,1.07,1.95],{L:.9,H:1.4,B:1.8,M:.5,R:.8,g:9.8,triangle:true}],
 ['wireframe-offgrid-flux','wireframe-gravity-fall',[.2,.65,2.8,5.25],{L:1,H:2,B:2,M:1,R:2,g:0}],
 ['rotating-rod-cutting','rotating-rod',[.4,1,1.65],{L:1,B:1.5,R:.5,w:4}],
 ['faraday-copper-disk','faraday-disk',[.35,.7,1.4],{L:1,B:1.2,R:.4,w:5}],
 ['disk-driven-power','faraday-disk',[.55,1.25,2.2],{L:1,B:2,R:2,w:3}],
 ['disk-reverse-drive','faraday-disk',[.55,1.25,2.2],{L:1,B:2,R:2,w:-3}]
];
const near=(a,b,e=5e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const photos={},errors=[],outside=[],results={};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model=em-wireframe-rotation');
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-wireframe-rotation');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
 const canvas=page.getByTestId('simulation-canvas');
 const read=async()=>JSON.parse(await canvas.getAttribute('data-wire-rendered'));
 const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null');return s?.t===0&&s.mode===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrE05Tick);window.pfrE05=[];
   const fn=()=>{const v=window.pfrE05,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrE05Tick=requestAnimationFrame(fn);};fn();});
  const points=[];
  const shot=async tail=>{const name=id+'-'+tail+'.png';photos[name]=digest(await page.screenshot({path:out+'/'+name}));};
  for(const target of times){
   await play.click();
   await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null')?.t>=t,target);
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.wireRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=wire-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},target);
   points.push(await read());await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrE05Tick);return window.pfrE05;});assert.ok(trace.length>=20*times.at(-1),id);
  const brackets=[];
  for(const [i,s] of trace.entries()){
   near(s.magneticB,m.B);near(s.loopSizeL,m.L);
   if(mode==='wireframe-gravity-fall'){
    const H=m.H,L=m.L,top=s.centerY+L/2,bottom=top-L,
       a=Math.max(0,Math.min(L,top)),b=Math.max(0,Math.min(L,top+H));
    const area=m.triangle?(b*b-a*a)/2:L*(b-a);
    const w=y=>y>=bottom&&y<top?(m.triangle?top-y:L):0;
    const dPhi=m.B*(w(-H)-w(0)),current=-dPhi*s.vy/m.R;
    near(s.fluxWb,m.B*area);near(s.cuttingFactorWbPerM,dPhi);near(s.currentA,current);near(s.emfV,current*m.R);near(s.ampereForceN,dPhi*current);
    near(s.kineticEnergy,.5*m.M*s.vy*s.vy);near(s.potentialEnergy,m.M*m.g*s.centerY);
    near(s.totalEnergyJ,trace[0].totalEnergyJ,7e-5);
    if(i){const p=trace[i-1];assert.ok(s.jouleHeatJ>=p.jouleHeatJ-1e-10&&s.centerY<p.centerY);
     if(s.eventCount!==p.eventCount){
      assert.equal(s.eventCount,p.eventCount+1);
      const bound=[L/2,-L/2,-H+L/2,-H-L/2][p.eventCount];
      assert.ok(p.centerY>=bound&&s.centerY<=bound,JSON.stringify({id,bound,p:s.centerY}));
      brackets.push({boundary:bound,lo:p.t,hi:s.t});
     }
    }
    if(!m.triangle){
     const age=Math.max(0,s.t-.25),v=-Math.exp(-2*age),y=s.t<=.25?.75-s.t:.5-(1+v)/2;
     near(s.vy,v);near(s.centerY,y);near(s.jouleHeatJ,.5*(1-v*v));assert.ok(s.centerY>0);
    }
   }else{
    const c=m.B*m.L*m.L/2,I=c*m.w/m.R,p=I*I*m.R;
    near(s.angleRad,m.w*s.t);near(s.emfV,c*m.w);near(s.currentA,I);near(s.emTorqueNm,-c*I);
    near(s.sweptFluxWb,c*m.w*s.t);near(s.drivePowerW,p);near(s.driveWorkJ,p*s.t);near(s.jouleHeatJ,p*s.t);
    if(mode==='rotating-rod')assert.ok(!('fluxWb'in s));else near(s.fluxWb,m.B*Math.PI*m.L*m.L);
   }
  }
  if(m.triangle){assert.equal(brackets.length,4);assert.equal(points.at(-1).fluxWb,0);}
  else if(mode==='wireframe-gravity-fall'){assert.equal(brackets.length,1);assert.ok(brackets[0].lo<=.25+1e-10&&brackets[0].hi>=.25-1e-10);assert.ok(points.at(-1).vy>-.0001);}
  else assert.ok(Math.abs(points.at(-1).angleRad)>2*Math.PI);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),points.at(-1));await shot('end-full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  results[id]={points,trace,brackets};console.log(id,trace.length,JSON.stringify(brackets));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
