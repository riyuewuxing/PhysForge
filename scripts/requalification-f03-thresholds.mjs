import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='modern-photoelectric-compton',out='artifacts/requalification-f03-thresholds',dist='apps/web/dist';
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
// Optical lab controls. Use the Einstein threshold independently; positive
// photocurrent is bounded by the displayed empirical saturation, not asserted
// to be a material-specific current law. Scattering uses four-momentum.
const h=6.62607015e-34,c=299792458,e=1.602176634e-19,me=9.1093837015e-31;
const hc=h*c/e*1e9,lc=h/(me*c)*1e9;
const pe=[
 ['photoelectric-sodium-violet',2.36,[{wavelengthNm:525,anodeVoltageV:2},{wavelengthNm:530}]],
 ['photoelectric-red-below-cutoff',4.31,[{wavelengthNm:290,intensityRel:3},{wavelengthNm:285}]],
 ['photoelectric-shutter-closed',2.36,[{intensityRel:0,wavelengthNm:400},{intensityRel:.5}]],
 ['photoelectric-same-frequency-bright',2.36,[{intensityRel:1.5,anodeVoltageV:1.8},{intensityRel:3}]],
 ['photoelectric-high-energy-stopped',1,[{anodeVoltageV:-5.3},{anodeVoltageV:-5.1}]]
];
const co=[['compton-molybdenum-90deg',[85,95]],['compton-forward-zero',[0,5]],['compton-backscatter',[175,180]],['compton-short-xray',[130,140]]];
const rows={},photos={},pageErrors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='modern-photoelectric-compton'&&document.querySelector('[data-testid=preset-select] option[value=compton-short-xray]'));
 const canvas=page.getByTestId('simulation-canvas'),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.quantumRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 async function set(k,v){
  const input=page.getByTestId('param-slider-'+k);
  if(!await input.isVisible()){
   const d=page.locator('details').filter({has:input});
   if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
  }
  await input.fill(String(v));close(Number(await input.inputValue()),v,1e-8);
 }
 async function capture(id,i,check){
  await settle();const studio=await read();check(studio);
  assert.equal(studio.t,0);assert.equal(studio.outerTime,0);
  assert.ok(await page.locator('[data-testid="topbar"] [data-testid=btn-play-pause]').isDisabled());
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),studio);
  const n=id+'-case-'+i+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  return {state:studio,png:n};
 }
 for(const [id,W,cases] of pe){
  await selectPreset(page,id,true);const r=rows[id]=[];
  for(const input of cases){
   for(const [k,v] of Object.entries(input))await set(k,v);
   r.push(await capture(id,r.length,s=>{
    assert.equal(s.mode,'photoelectric');close(s.workFunctionEv,W,1e-10);
    const energy=hc/s.wavelengthNm,excess=energy-W,active=excess>0&&s.intensityRel>0;
    close(s.photonEnergyEv,energy,1e-9);close(s.cutoffWavelengthNm,hc/W,1e-7);
    assert.equal(s.thresholdPassed,Number(excess>0));assert.equal(s.emissionActive,Number(active));assert.equal(s.stoppingDefined,Number(active));
    if(active){close(s.stoppingVoltageV,excess,1e-9);close(s.maxKineticEv,excess,1e-9);}
    else assert.ok(!('stoppingVoltageV'in s));
    if(!active||s.anodeVoltageV<=-excess)close(s.currentMa,0,1e-10);
    else assert.ok(s.currentMa>0&&s.currentMa<=s.saturationCurrentMa+1e-10);
   }));
  }
  if(id.includes('same-frequency')){close(r[1].state.currentMa/r[0].state.currentMa,2,1e-8);close(r[0].state.stoppingVoltageV,r[1].state.stoppingVoltageV,1e-9);}
 }
 for(const [id,angles] of co){
  await selectPreset(page,id,true);const r=rows[id]=[];
  for(const angle of angles){
   await set('scatterAngleDeg',angle);
   r.push(await capture(id,r.length,s=>{
    const t=angle*Math.PI/180,lam=s.xrayWavelengthNm,delta=lc*(1-Math.cos(t)),l=lam+delta;
    close(s.scatterAngleDeg,angle,1e-8);close(s.deltaLambdaPm,delta*1000,1e-8);
    close(s.scatteredWavelengthNm,l,1e-10);
    const Ein=hc/(1000*lam),Eout=hc/(1000*l),K=Ein-Eout;
    close(s.incidentEnergyKev,Ein,1e-8);close(s.scatteredEnergyKev,Eout,1e-8);close(s.electronKineticKev,K,1e-8);
    const px=1-lam/l*Math.cos(t),py=-lam/l*Math.sin(t),q=Math.hypot(px,py);
    close(s.pElectronX/s.pIncident,px,1e-9);close(s.pElectronY/s.pIncident,py,1e-9);close(s.pElectron/s.pIncident,q,1e-9);
    close(K*(K+2*me*c*c/e/1000),(Ein*q)**2,1e-6);
    if(angle===0)assert.ok(s.recoilAngleDefined===0&&!('recoilAngleDeg'in s));
    else close(s.recoilAngleDeg,Math.atan2(py,px)*180/Math.PI,1e-7);
   }));
  }
  assert.ok(r[1].state.deltaLambdaPm>r[0].state.deltaLambdaPm);
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
