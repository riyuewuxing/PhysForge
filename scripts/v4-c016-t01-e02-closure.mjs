import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out='artifacts/c016-t01-e02-closure';
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
const model='em-capacitor-millikan',html=path.resolve(out,model+'.html');
// Web-only follow-up: reuse independently verified offline artifact 15991939450.
const ids=['open-switch-distance-invariant','closed-switch-const-u','millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'];
const viewports=[{width:1024,height:571},{width:1280,height:720},{width:390,height:844}];
const report={source,run:process.env.GITHUB_RUN_ID,status:'RUNNING',rows:[],errors:[],external:[]};
const browser=await launchBrowser();
function install(){
 const p=CanvasRenderingContext2D.prototype,F=new WeakMap(),P=new WeakMap(),active=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
 const wrap=(name,fn)=>{const old=p[name];p[name]=function(...a){if(active(this))fn(this,a);return Reflect.apply(old,this,a)}};
 const xy=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height}};
 const reset=(c,[x,y,w,h])=>{const m=c.getTransform();if(x===0&&y===0&&Math.abs(w*m.a-c.canvas.width)<3&&Math.abs(h*m.d-c.canvas.height)<3)F.set(c.canvas,{paths:[],texts:[]})};
 wrap('fillRect',reset);wrap('clearRect',reset);
 wrap('beginPath',c=>P.set(c,[]));
 wrap('roundRect',(c,[x,y,w,h])=>P.get(c)?.push({op:'roundRect',a:xy(c,x,y),b:xy(c,x+w,y+h)}));
 wrap('arc',(c,[x,y,r])=>{const a=xy(c,x,y),b=xy(c,x+r,y);P.get(c)?.push({op:'arc',...a,r:Math.hypot(b.x-a.x,b.y-a.y)})});
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>P.get(c)?.push({op,...xy(c,x,y)}));
 for(const op of ['stroke','fill'])wrap(op,(c,args)=>{const f=F.get(c.canvas),q=P.get(c);if(f&&q?.length&&!args.length)f.paths.push({op,color:op==='stroke'?c.strokeStyle:c.fillStyle,points:q.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=F.get(c.canvas);if(!f)return;const m=c.measureText(text),a=xy(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=xy(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);f.texts.push({text:String(text),font:c.font,center:xy(c,x,y),left:a.x,top:a.y,right:b.x,bottom:b.y})});
 window.__capPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas],[data-testid=sf-canvas]'),f=c&&F.get(c),s=JSON.parse(c?.dataset.capacitorRendered||'null'),v=JSON.parse(c?.dataset.capacitorView||'null');if(!f||!s||!v)return null;const b=c.getBoundingClientRect(),ids=['fullscreen-formula','fullscreen-title','fullscreen-controls','floating-scope-dock','right-control-panel','stage-tool-dock','story-hud'];return {s,v,...f,stage:{width:b.width,height:b.height,left:b.left,top:b.top},overlays:ids.flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')return [];const r=e.getBoundingClientRect();return r.width&&r.height?[{id,left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top}]:[]})}};
}

const layers=[['plates','可拖动平行极板与电介质','上板 φ='],['electrometer','电压读数与示意静电计','静电计 · 指针示意'],['oilDrop','密立根油滴与 P 点电势探针','● P · ']];
const paint=page=>page.evaluate(()=>window.__capPaint()?.texts.map(x=>x.text)??[]);
const settleFrames=page=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
async function toggleChecks(page,read,initial,offline){
 const checks=[];
 for(const [id,label,prefix] of layers){
  const ctl=offline?page.getByTestId('sf-layer-'+id):page.getByRole('checkbox',{name:label,exact:true});
  await ctl.scrollIntoViewIfNeeded();
  if(!await ctl.isChecked())await ctl.check();
  await settleFrames(page);
  const before=await paint(page);assert.ok(before.some(t=>t.startsWith(prefix)),id+' missing initial paint '+JSON.stringify(before));
  await ctl.uncheck();await settleFrames(page);
  const hidden=await paint(page);assert.ok(hidden.length>0&&!hidden.some(t=>t.startsWith(prefix)),id+' did not hide actual glyph');
  assert.deepEqual(await read(),initial,id+' toggle mutated state');
  await ctl.check();await settleFrames(page);
  const restored=await paint(page);assert.ok(restored.some(t=>t.startsWith(prefix)),id+' missing restored paint');
  assert.deepEqual(await read(),initial,id+' restore mutated state');
  checks.push({id,prefix,before,hidden,restored});
 }
 return checks;
}
report.online=[];
const dist='apps/web/dist',build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.source,'7d895ea59e27bd848d9701768b84a440bb142869');assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').every(p=>/^(scripts\/|\.github\/workflows\/)/.test(p)));
report.webBuild=build;
const site=await startDistServer();
try{
for(const viewport of []){
 const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,offline:true,serviceWorkers:'block',locale:'zh-CN'});
 await context.addInitScript(install);const page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
 page.on('pageerror',e=>report.errors.push(e.message));
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const canvas=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters');
 const panel=page.getByTestId('sf-parameter-panel');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.capacitorRendered));
 const geom=()=>canvas.evaluate(c=>({v:JSON.parse(c.dataset.capacitorView),rect:c.getBoundingClientRect().toJSON()}));
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 for(const id of ids){
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 const button=panel.locator('[data-preset-id="'+id+'"]');await button.click();
 await settle();assert.equal(await button.getAttribute('aria-pressed'),'true');
 const initial=await read();assert.equal(initial.t,0);
 // At phone width the parameter drawer overlays the stage; close it before assessing usable geometry.
 if(viewport.width===390)await toggle.click();
 await canvas.scrollIntoViewIfNeeded();await settle();
 const {v,rect}=await geom();const top=v.boxes.find(b=>b.id==='top-plate'),bottom=v.boxes.find(b=>b.id==='bottom-plate');
 const row={viewport,id,initial,geometry:v,rect,topWidth:top.right-top.left-4,bottomWidth:bottom.right-bottom.left-4};
 report.rows.push(row);
 await page.screenshot({path:path.join(out,viewport.width+'-'+id+'.png'),animations:'disabled'});
 // Bounds and width must independently pass; a near-zero geometry cannot satisfy the fit.
 assert.ok(row.topWidth>=80&&row.bottomWidth>=100,'degenerate plates '+JSON.stringify({id,viewport,width:row.topWidth,bottom:row.bottomWidth}));
 for(const b of v.boxes)assert.ok(b.left>=v.safe.left-1&&b.right<=v.safe.right+1&&b.top>=v.safe.top-1&&b.bottom<=v.safe.bottom+1,'box outside safe '+JSON.stringify({id,viewport,b,safe:v.safe}));
 assert.ok(rect.top>=0&&rect.bottom<=viewport.height+1,'canvas not fully visible '+JSON.stringify({id,viewport,rect}));
 await page.getByRole('button',{name:'单步',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.capacitorRendered).t>0);
 row.stepped=await read();await page.getByRole('button',{name:'复位',exact:true}).click();
 await settle();assert.deepEqual(await read(),initial);
 row.resetExactly=true;
 if(viewport.width===1280){row.layers=await toggleChecks(page,read,initial,true);}
 if(viewport.width===1024&&id.startsWith('millikan-')){
  await page.getByRole('button',{name:'运行',exact:true}).click();
  const contact=id!=='millikan-oil-drop-balance';await page.waitForFunction(contact=>{const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.capacitorRendered);return contact?s.terminal===1:s.t>=.3},contact);
  if(!contact)await page.getByRole('button',{name:'暂停',exact:true}).click();await settleFrames(page);
  row.motion=await read();if(contact){assert.equal(row.motion.dropContact,id==='millikan-rise-contact'?1:-1);assert.equal(row.motion.terminal,1);}
  else {assert.equal(row.motion.terminal,0);assert.ok(Math.abs(row.motion.dropVyMmS)<1e-7);}
  await canvas.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,viewport.width+'-'+id+'-late.png')});
  await page.getByRole('button',{name:'复位',exact:true}).click();await settleFrames(page);assert.deepEqual(await read(),initial);
 }
 }
 }finally{await context.close();}
}
assert.equal(report.rows.length,0);
 const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(install);const page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});page.on('pageerror',e=>report.errors.push(e.message));
 try{
  await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-capacitor-millikan');
  if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
  const read=()=>page.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.capacitorRendered));
  for(const id of ids){await selectPreset(page,id,true);await settleFrames(page);const initial=await read();assert.equal(initial.t,0);
   const summary=page.locator('summary').filter({hasText:'更多参数与图层'});
   await summary.waitFor({state:'visible'});if(!await summary.evaluate(e=>e.parentElement.open))await summary.click();
   await settleFrames(page);
   const row={id,initial,layers:await toggleChecks(page,read,initial,false)};report.online.push(row);
   await page.screenshot({path:path.join(out,'web-'+id+'-restored.png')});
  }
 }catch(e){await page.screenshot({path:path.join(out,'web-HOLD.png')});throw e;}finally{await context.close();}
 assert.equal(report.online.length,8);
assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
report.status='PASS_SCOPED';
}finally{
 await browser.close();await new Promise(r=>site.server.close(r));
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
 const files=fs.readdirSync(out).filter(f=>f!=='SHA256SUMS').sort();fs.writeFileSync(path.join(out,'SHA256SUMS'),files.map(f=>createHash('sha256').update(fs.readFileSync(path.join(out,f))).digest('hex')+'  '+f).join('\n')+'\n');
}
