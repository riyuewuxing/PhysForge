import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const expected=process.argv[2];assert.ok(['m','LU'].includes(expected));
const tag=expected==='m'?'historical':'patched',out='artifacts/dot-s04-ruler/'+tag,dist='apps/web/dist';
fs.mkdirSync(out,{recursive:true});
const h=b=>createHash('sha256').update(b).digest('hex');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),h(fs.readFileSync(f))]];
});
const report={status:'NOT_SCORED',scope:'S04 normalized ruler both teaching modes; M03 metre under unchanged shared ruler',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),expected,dist:h(JSON.stringify(walk(dist))),cases:[],outside:[],errors:[],photos:{}};
if(expected==='m')assert.equal(report.dist,'7e368233da429e4f1c59a91bfc589a11cb4059b93b670251d0bfa657517a293e');
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
 const t=id=>p.getByTestId(id);
 for(const [model,preset,unit] of [['stse-gravity-assist-rendezvous','slingshot-trailing-speedup',expected],['stse-gravity-assist-rendezvous','rendezvous-prograde-paradox',expected],['mech-constrained-velocity','boat-dock-winch','m']]){
  await p.goto(origin+'/PhysForge/?model='+model);await p.locator('[data-testid="preset-select"] option[value="'+preset+'"]').waitFor({state:'attached'});
  await t('preset-select').selectOption(preset);
  let recovered=false;
  if(expected==='m'&&model.startsWith('stse-')&&preset.startsWith('slingshot-')){
   // Historical S04 ruler can start left of Stage. Use the real manual camera
   // to bring both uncorrected endpoints into the study window for the baseline.
   const a=await t('simulation-canvas').boundingBox();assert.ok(a);
   await p.mouse.move(a.x+240,a.y+270);await p.mouse.down();await p.mouse.move(a.x+430,a.y+270,{steps:8});await p.mouse.up();
  }
  await t('btn-tool-ruler').click();
  const label=t('ruler-measurement');await label.waitFor({state:'visible'});
  if(expected==='LU'&&model.startsWith('stse-')&&await t('btn-recover-ruler').isVisible()){
   await t('btn-recover-ruler').click();recovered=true;
  }
  const first=(await label.textContent()).trim();
  const handle=t('ruler-handle-1'),box=await handle.boundingBox();
  assert.ok(box);const x=box.x+box.width/2,y=box.y+box.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+42,y+24,{steps:6});await p.mouse.up();
  const after=(await label.textContent()).trim();
  assert.ok(first.includes(' '+unit+' (Δx=')&&after.includes(' '+unit+' (Δx='),preset+' current display unit');
  assert.notEqual(first,after,preset+' real drag should change measured geometry');
  const m=after.match(/^L=([\d.]+) \S+ \(Δx=(-?[\d.]+), Δy=(-?[\d.]+)\)$/);
  assert.ok(m&&Math.abs(Number(m[1])-Math.hypot(Number(m[2]),Number(m[3])))<.009,preset+' metric ruler geometry');
  const file=preset+'.png';report.photos[file]=h(await p.screenshot({path:out+'/'+file}));
  report.cases.push({model,preset,unit,first,after,file,recovered});
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status=expected==='m'?'HISTORIC_S04_MISLEADING_METRES_CONFIRMED':'TARGETED_S04_NORMALIZED_RULER_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;if(p){try{report.photos['unexpected.png']=h(await p.screenshot({path:out+'/unexpected.png',timeout:2500}));}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
