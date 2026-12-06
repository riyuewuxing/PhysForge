import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer,auditV3DeviceGeometry,auditB1Physics,auditB5Ode,auditF06Braking,auditF10Rolling,auditF11Advanced,auditF12Relativity} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/ui-audit',sha=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
assert.equal(build.source,'1d542cfe097ff8a123c07496bf9a4c5a22983306');
assert.equal(build.distSha256,'1783886c853d70c1816717f98726cf382935f308dd9759a44e95cffbed8351ae');
assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
const cases={
 s02:{model:'stse-em-devices-suite',ids:['cyclotron-classic-vs-rel','hall-electron-vs-hole','mhd-peak-power','velocity-selector-spectrometer','cyclotron-gap-classroom','flowmeter-open-circuit'],run:(p,o,shot)=>auditV3DeviceGeometry(p,o,shot),declaredCoverage:'legacy eight device mode/subcase physics (including selector/spectrometer and relative/classic); separate stock B/E/F/G pending'},
 c01:{model:'builder-composite-em-field',ids:['circle-magnetic-focusing','crossed-eb-cycloid'],run:(p,o,shot)=>auditB1Physics(p,o,shot),declaredCoverage:'two named stock presets; other three remain untouched'},
 c02:{model:'builder-custom-ode-lab',ids:['nonlinear-duffing-expr','lagrangian-driven-pendulum','kepler-elliptical-orbit'],run:(p,o)=>auditB5Ode(p,o),declaredCoverage:'three stock parameter/physics cases; harmonic still pending'},
 s03:{model:'stse-em-launch-regen-brake',ids:['ev-pure-em-regen-brake','ev-blended-regen-mech'],audit:auditF06Braking,declaredCoverage:'civilian regenerative braking only; excluded railgun is never selected'},
 r01:{model:'comp-rigid-rolling-slip',ids:['solid-sphere-slip-to-roll','bowling-backspin-return','four-rigid-bodies-incline-race'],audit:auditF10Rolling,declaredCoverage:'three stock cases and physical control subcases'},
 r02:{model:'comp-chaos-normal-coriolis',ids:['chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk'],audit:auditF11Advanced,declaredCoverage:'three stock cases and physical control subcases'},
 r03:{model:'comp-relativity-quantum-tunneling',ids:['tdse-sub-barrier-tunneling','tdse-double-barrier-resonance','minkowski-lorentz-twins'],audit:auditF12Relativity,declaredCoverage:'three stock cases and physical control subcases'}
};
const key=process.argv[2],c=cases[key];assert.ok(c);
fs.mkdirSync(out,{recursive:true});const {server,origin}=await startDistServer();let browser,ctx,page;
const report={key,model:c.model,ids:c.ids,scope:c.declaredCoverage,source,build,status:'HOLD',errors:[],external:[],files:[]};
const save=()=>{report.files=fs.readdirSync(out).filter(n=>/\.(png|svg)$/.test(n)).sort().map(n=>({name:n,sha256:sha(fs.readFileSync(out+'/'+n))}));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));};
try{
 browser=await launchBrowser();ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 if(c.run)report.results=await c.run(page,origin,n=>page.screenshot({path:out+'/'+n+'.png'}));
 else{
  await page.goto(origin+'/PhysForge/?model='+c.model+'&preset='+c.ids[0],{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
  report.results=await c.audit(page,false,id=>{assert.ok(c.ids.includes(id),'scope violation '+id);return selectPreset(page,id,true);});
 }
 await page.screenshot({path:out+'/'+key+'-final.png'});
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status='PASS_SCOPED';
}catch(e){report.failure=String(e.stack??e);await page?.screenshot({path:out+'/'+key+'-HOLD.png'}).catch(()=>{});throw e;}
finally{save();await ctx?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));}
