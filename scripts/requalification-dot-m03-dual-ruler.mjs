import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const out='artifacts/dot-m03-dual-ruler',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dist:digest(JSON.stringify(walk(dist))),buildReusedFrom:47399568411,buildArtifact:15873504201,cases:[],errors:[],outside:[],photos:{}};
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 for(const [width,height] of [[1280,720],[1024,576]]){
  c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p=await c.newPage();const t=id=>p.getByTestId(id);
  p.on('pageerror',e=>report.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.outside.push(q.url());});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  const openTools=async()=>{if(!await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const closeTools=async()=>{if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const read=()=>t('simulation-canvas').evaluate(e=>({s:JSON.parse(e.dataset.constrainedRendered),v:JSON.parse(e.dataset.constrainedViewport)}));
  const hit=async i=>t('ruler-handle-'+i).evaluate(e=>{
   const b=e.getBoundingClientRect(),x=(b.left+b.right)/2,y=(b.top+b.bottom)/2,q=document.elementFromPoint(x,y);
   return {x,y,live:q===e||e.contains(q)};
  });
  const snap=async tag=>{const f=width+'-'+tag+'.png'; report.photos[f]=digest(await p.screenshot({path:out+'/'+f,timeout:3500}));};
  await p.goto(origin+'/PhysForge/?model=mech-constrained-velocity');
  await p.waitForFunction(()=>!!document.querySelector('[data-testid=simulation-canvas]')?.dataset.constrainedRendered);
  if(!await t('preset-select').isVisible()){await openTools();await t('btn-tools-parameter-panel').click();await closeTools();}
  if(width===1280){
   await selectPreset(p,'wedge-vertical-rod',true);await openTools();await t('btn-menu-tool-ruler').click();await closeTools();await settle();
   assert.equal(await t('btn-recover-ruler').count(),0);
   await openTools();await t('btn-menu-tool-ruler').click();await closeTools();
  }
  await selectPreset(p,'dual-rope-asymmetric',true);await settle();
  const original=await read();assert.equal(original.s.mode,'dual-rope-pull');assert.equal(original.s.t,0);
  await openTools();await t('btn-menu-tool-ruler').click();await closeTools();await settle();
  const btn=t('btn-recover-ruler');
  const before=[await hit(0),await hit(1)];let didRecover=false;
  if(await btn.isVisible()){
   await snap('before-recover');await btn.click();await settle();didRecover=true;
   await btn.waitFor({state:'hidden'});
  }
  if(width===1280)assert.ok(didRecover,'exact reported 1280 default should offer repair');
  const after=[await hit(0),await hit(1)];
  assert.ok(after.every(q=>q.live),'both rulers must be directly usable after explicit recovery, or initially in view');
  assert.deepEqual(await read(),original,'measurement must leave physics and viewport unchanged');
  if(width===1280){
    const b=await t('simulation-canvas').boundingBox(),v=original.v,k=.24*Math.min(v.width,v.height)*v.scale;
    const place=(x,y)=>({x:b.x+.45*v.width+v.offsetX+k*x,y:b.y+.5*v.height+v.offsetY-k*y});
    for(const [idx,pt] of [[0,place(0,0)],[1,place(3,0)]]){
      const a=await hit(idx);assert.ok(a.live);await p.mouse.move(a.x,a.y);await p.mouse.down();
      await p.mouse.move(pt.x,pt.y,{steps:10});await p.mouse.up();
    }
    await settle();
    const result=await t('ruler-measurement').textContent();
    assert.ok(Math.abs(+(result.match(/L=([\d.]+) m/)?.[1]??NaN)-3)<.02,'measure actual recovered pulley separation within pointer tolerance: '+result);
    assert.deepEqual(await read(),original);
    await snap('measured-recovered-pulleys');
    report.cases.push({width,height,before,after,didRecover,result,mode:original.s.mode});
  }else{
    report.cases.push({width,height,before,after,didRecover,mode:original.s.mode});await snap('both-handles-available');
  }
  await c.close();c=null;p=null;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='M03_DUAL_EXPLICIT_RULER_RECOVERY_NATIVE_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;if(p){try{await p.screenshot({path:out+'/actual-hold.png',timeout:3000});}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
