// Same-dist shared shell regression sweep. The mixed module remains excluded.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const models=['builder-composite-em-field','mech-block-conveyor','builder-mechanics-lab','builder-circuit-mna','builder-custom-ode-lab','mech-kinematics-chase','mech-dynamic-equilibrium','mech-constrained-velocity','mech-projectile-coupling','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','astro-orbital-mechanics','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-transformer-grid','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-2d-ripple-fdtd','optics-wave-interference','thermo-piston-gas-laws','thermo-cycles-kinetic-md','modern-photoelectric-compton','modern-rutherford-bohr','modern-nuclear-recoil-decay','stse-tokamak-magnetic-mirror','stse-em-devices-suite','stse-gravity-assist-rendezvous','exp-mechanics-error-lab','exp-electrical-error-lab','comp-rigid-rolling-slip','comp-chaos-normal-coriolis','comp-relativity-quantum-tunneling'];
const shard=Number(process.env.PF_SHELL_SHARD||0);
if(![0,1,2].includes(shard)||models.length!==39||new Set(models).size!==39)throw Error('invalid inventory/shard');
const selected=models.filter((_,i)=>i%3===shard);
const out=path.resolve('artifacts/shell-shared-sweep-'+shard);fs.mkdirSync(out,{recursive:true});
const rows=[], errors=[];let browser,server;
const expected='/PhysForge/assets/index-BQ6N7Qvb.js';
const ids=['left-catalog-rail','right-control-panel','topbar-transport','stage-tool-dock','floating-scope-dock','b2-component-toolbar','btn-tool-ruler','btn-tool-protractor','btn-reset-view'];
const sizes=[[1024,571],[1733,864]];
try{
 browser=await launchBrowser();const s=await startDistServer();server=s.server;
 for(const model of selected)for(const [width,height] of sizes){
  const row={model,width,height,issues:[]};rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>row.issues.push('pageerror '+e.message));
   const url=new URL(s.origin+'/PhysForge/');url.searchParams.set('model',model);
   await p.goto(url.toString(),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   row.geometry=await p.evaluate(ids=>{
    const box=e=>{if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||!r.height||c.visibility==='hidden'||c.display==='none')return null;return {x:r.x,y:r.y,w:r.width,h:r.height,ratio:r.width/innerWidth};};
    const el=id=>document.querySelector('[data-testid="'+id+'"]');
    const ruler=el('btn-tool-ruler'),scope=el('floating-scope-dock');
    const hits=Object.fromEntries(['btn-tool-ruler','btn-tool-protractor','btn-reset-view'].map(id=>{const e=el(id),r=box(e);if(!r)return [id,null];const n=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);return [id,{...r,hit:n===e||e.contains(n)}];}));
    return {boxes:Object.fromEntries(ids.map(id=>[id,box(el(id))])),row:box(ruler?.parentElement),hits,scopeParent:scope?.offsetParent?.clientWidth??null,entry:[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)),unit:getComputedStyle(el('app-shell')).getPropertyValue('--pf-ref-unit').trim(),preset:el('preset-select')?.value};
   },ids);
   const g=row.geometry,b=g.boxes,u=Math.min(width/1024,height/571),circuit=!!b['b2-component-toolbar'];
   if(!g.unit||!g.entry||new URL(g.entry).pathname!==expected)row.issues.push('served identity/scale mismatch');
   const ratio=(id,want)=>{const a=b[id];if(!a||Math.abs(a.ratio-want)>.003)row.issues.push(id+' ratio '+a?.ratio+' expected '+want);};
   ratio('left-catalog-rail',52/1024);ratio('right-control-panel',200/1024);ratio('topbar-transport',208/1024);
   if(!b['left-catalog-rail']||Math.abs(b['left-catalog-rail'].y)>2)row.issues.push('rail top');
   if(!g.row)row.issues.push('tool card missing');
   else{
    if(circuit?g.row.ratio<176/1024-.003:Math.abs(g.row.ratio-176/1024)>.003)row.issues.push('tool card width '+g.row.ratio);
    if(Math.abs(g.row.h-68*u)>3)row.issues.push('tool card height '+g.row.h);
   }
   if(b['floating-scope-dock']){
    const expectedScope=circuit?Math.min(369*width/1024,g.scopeParent-200*width/1024-4*16*u-280*u)/width:369/1024;
    ratio('floating-scope-dock',expectedScope);
   }
   for(const [id,r] of Object.entries(b))if(r&&(r.x<-2||r.y<-2||r.x+r.w>width+2||r.y+r.h>height+2))row.issues.push(id+' clipped');
   for(const [id,r] of Object.entries(g.hits))if(!r?.hit||r.h<48*u-2)row.issues.push(id+' blocked or undersized');
   const overlap=(a,b)=>a&&b&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>2;
   for(const [a,k] of [['stage-tool-dock','floating-scope-dock'],['right-control-panel','floating-scope-dock'],['stage-tool-dock','right-control-panel']])if(overlap(b[a],b[k]))row.issues.push(a+' overlaps '+k);
   const file=model+'-'+width+'x'+height+'.png',png=await p.screenshot({path:path.join(out,file)});row.screenshot={file,sha256:createHash('sha256').update(png).digest('hex')};
  }catch(e){row.issues.push(String(e));}finally{await ctx.close();}
  console.log(model,width,height,row.issues.length?row.issues.join('; '):'PASS');
 }
}catch(e){errors.push(String(e));}finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
 const status=errors.length||rows.length!==26||rows.some(r=>r.issues.length)?'FAIL':'PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({status,shard,expected,rows,errors},null,2)+'\n');
 if(status!=='PASS')process.exitCode=1;
}
