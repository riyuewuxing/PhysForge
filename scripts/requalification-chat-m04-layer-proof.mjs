import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/chat-m04-layer-proof';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,'5287a3b9d74fb8f93c19ddcc199fae9efdcef2a2');
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||p==='CHAT_SESSION_HANDOFF.md'||p==='scripts/requalification-chat-m04-layer-proof.mjs'||p==='.github/workflows/v4-chat-m04-layer-proof.yml'),'runtime source differs '+changed);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(hash(JSON.stringify(walk(dist))),build.distSha256);assert.equal(hash(fs.readFileSync(dist+'/index.html')),build.indexSha256);
const presets=['flat-throw-onto-37deg','semicircle-trough-hit','oblique-safety-envelope','oblique-escape-rim'];
const layers=['斜面/半圆槽与安全包络','抛体轨迹与真空对照','速度与真空几何构造'];
const report={source,build,changed,cases:[],errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context;
try{
 browser=await launchBrowser();report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const canvas=page.getByTestId('simulation-canvas');
 const peek=()=>canvas.evaluate(c=>({state:JSON.parse(c.dataset.projectileRendered),view:JSON.parse(c.dataset.projectileViewport),auto:c.dataset.projectileAutoFit,png:c.toDataURL('image/png')}));
 const persist=(file,q)=>{const b=Buffer.from(q.png.split(',')[1],'base64');fs.writeFileSync(path.join(out,file),b);const {png,...rest}=q;return {...rest,file,sha256:hash(b)}};
 await page.goto(origin+'/PhysForge/?model=mech-projectile-coupling');await page.getByTestId('preset-select').waitFor();
 for(const id of presets){
   await selectPreset(page,id,true);await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.projectileRendered||'{}').t===0);
   // Paused fixed-step trajectory exists before each real checkbox operation.
   for(let i=0;i<12;i++){await page.getByTestId('btn-step').click();await settle();}
   const details=page.locator('[data-testid=right-control-panel] details');
   if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click();
   await settle();await page.mouse.move(1,1);await settle();
   const base=await peek();assert.ok(base.state.t>.1&&base.state.terminal===0);const c={id,base:persist(id+'-base.png',base),layers:[]};report.cases.push(c);
   for(const [i,label] of layers.entries()){
     const cb=page.getByRole('checkbox',{name:label,exact:true});assert.ok(await cb.isChecked());
     await cb.uncheck();await settle();await page.mouse.move(1,1);await settle();const off=await peek();
     assert.deepEqual(off.state,base.state,'layer changed physical state '+id+label);assert.deepEqual(off.view,base.view,'layer changed camera '+id+label);
     assert.notEqual(off.png,base.png,'layer did not change actual Canvas '+id+label);
     await cb.check();await settle();await page.mouse.move(1,1);await settle();const on=await peek();
     assert.deepEqual(on.state,base.state);assert.deepEqual(on.view,base.view);
     assert.equal(on.png,base.png,'layer restore changed Canvas '+id+label);
     c.layers.push({label,off:persist(id+'-layer-'+i+'-off.png',off),on:persist(id+'-layer-'+i+'-on.png',on)});
   }
 }
 // Automatic stock Story fitting must give way to a real manual zoom and pan.
 await selectPreset(page,presets[0],true);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.projectileAutoFit==='true');await settle();
 const start=await peek(),box=await canvas.boundingBox(),x=box.x+box.width*.28,y=box.y+box.height*.6;
 await page.mouse.move(x,y);await page.mouse.wheel(0,-200);await settle();const zoom=await peek();
 assert.ok(zoom.view.scale>start.view.scale);assert.equal(zoom.auto,'false');assert.deepEqual(zoom.state,start.state);
 await page.mouse.down();await page.mouse.move(x+35,y+25,{steps:5});await page.mouse.up();await settle();
 const pan=await peek();assert.ok(Math.hypot(pan.view.offsetX-zoom.view.offsetX,pan.view.offsetY-zoom.view.offsetY)>20);assert.equal(pan.auto,'false');
 await page.waitForTimeout(200);await settle();const held=await peek();assert.deepEqual(held.view,pan.view);assert.deepEqual(held.state,start.state);
 report.manualStory={start:persist('story-auto.png',start),zoom:persist('story-manual-zoom.png',zoom),pan:persist('story-manual-pan.png',pan),held:persist('story-manual-held.png',held)};
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);report.status='ACTUAL_LAYER_PAINT_AND_STORY_MANUAL_PASS';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(r=>server.close(r));
}
