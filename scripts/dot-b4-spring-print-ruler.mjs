import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const root='artifacts/v4-b4-spring-print-ruler',model='builder-mechanics-lab',preset='ideal-spring-oscillator';
fs.mkdirSync(root,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const out={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',images:[],errors:[]};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const get=p=>p.getByTestId('simulation-canvas').evaluate(c=>{
 const r=c.getBoundingClientRect();
 return {s:JSON.parse(c.dataset.b4Rendered||'null'),v:JSON.parse(c.dataset.b4Viewport||'null'),r:{l:r.left,t:r.top,w:r.width,h:r.height},pixels:c.toDataURL()};
});
async function shot(p,n){const file=n+'.png',d=await p.screenshot({type:'png'});fs.writeFileSync(path.join(root,file),d);out.images.push({file,sha256:sha(d),bytes:d.length});}
const near=(a,b,t,m)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,m+': '+a+' vs '+b);
let browser,server,p;
try{
 const site=await startDistServer();server=site.server;
 browser=await launchBrowser();out.browser=browser.version();
 p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 p.setDefaultTimeout(11000);
 p.on('pageerror',e=>out.errors.push(e.message));
 await p.addInitScript(()=>{
  window.__b4NativeGestures=[];
  for(const type of ['pointerdown','pointerup','wheel','click'])document.addEventListener(type,e=>{
   const el=e.target.closest?.('[data-testid]');if(el)window.__b4NativeGestures.push([type,el.dataset.testid,e.isTrusted]);},true);
 });
 await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
 await p.getByTestId('preset-select').selectOption(preset);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b4Rendered||'null')?.scenario==='spring-oscillator');
 await settle(p);
 const entry=await get(p);assert.equal(entry.s.t,0);assert.ok(entry.s.springPotentialEnergy>0);
 const lane={x:entry.r.l+160,y:entry.r.t+145};
 await p.mouse.move(lane.x,lane.y);await p.mouse.wheel(0,-120);await settle(p);
 const zoom=await get(p);assert.ok(zoom.v.scale>entry.v.scale);assert.deepEqual(zoom.s,entry.s);
 await p.mouse.down();await p.mouse.move(lane.x+37,lane.y+18,{steps:5});await p.mouse.up();await settle(p);
 const pan=await get(p);assert.deepEqual(pan.s,entry.s);
 near(pan.v.offsetX-zoom.v.offsetX,37,.3,'pan x');near(pan.v.offsetY-zoom.v.offsetY,18,.3,'pan y');
 await p.getByTestId('btn-reset-view').click();await settle(p);
 const reset=await get(p);assert.deepEqual(reset.v,entry.v);assert.deepEqual(reset.s,entry.s);
 out.camera={before:entry.v,zoom:zoom.v,pan:pan.v,restored:reset.v};
 const tools=p.getByTestId('btn-tools-menu');
 await tools.click();await p.getByTestId('btn-menu-tool-ruler').click();
 const ruler=p.getByTestId('ruler-measurement'),h=p.getByTestId('ruler-handle-1');
 await ruler.waitFor({state:'visible'});
 const first=await ruler.textContent(),b=await h.boundingBox();
 assert.ok(b&&b.width>0&&/m/.test(first),first);
 const rulerLine=()=>p.locator('[data-testid=ruler-toolbox-overlay] line').evaluate(el=>['x1','x2','y1','y2'].map(k=>Number(el.getAttribute(k))));
 const a0=await rulerLine(),ppm=Math.min(entry.v.width,entry.v.height)*.24*entry.v.scale;
 const rx=b.x+b.width/2,ry=b.y+b.height/2;
 await p.mouse.move(rx,ry);await p.mouse.down();await p.mouse.move(rx+38,ry+16,{steps:6});await p.mouse.up();await settle(p);
 const a1=await rulerLine(),second=await ruler.textContent();
 near(a1[1]-a0[1],38,1,'second ruler endpoint dx');near(a1[3]-a0[3],16,1,'second ruler endpoint dy');
 assert.notEqual(second,first);assert.deepEqual((await get(p)).s,entry.s);
 const L=Math.hypot(a1[1]-a1[0],a1[3]-a1[2])/ppm;
 assert.ok(second.includes(L.toFixed(3)),second+' vs '+L);
 out.ruler={first,second,L,before:a0,after:a1,ppm};await shot(p,'01-spring-calibrated-ruler');
 if(!await p.getByTestId('tools-menu').isVisible())await tools.click();
 await p.getByTestId('btn-menu-tool-ruler').click();await settle(p);
 const editor=p.getByTestId('btn-export-studio');if(await editor.isVisible())await editor.click();else{if(!await p.getByTestId('tools-menu').isVisible())await tools.click();await p.getByTestId('btn-export-studio-menu').click();}
 await p.getByTestId('tab-export-svg').click();
 const view=p.getByTestId('svg-preview-box');await view.waitFor();
 const native=await view.locator('svg').count();
 assert.ok(native>0,'real printable SVG preview');
 const take=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();const d=await take;
 const f=path.join(root,'stock-spring-user-worksheet.svg');await d.saveAs(f);
 const content=fs.readFileSync(f,'utf8');
 assert.ok(/<svg\b/.test(content)&&/<(?:polyline|path)\b/.test(content)&&/<rect\b/.test(content));
 assert.ok(/弹簧|振子|滑块/.test(content),'natural stock subject label');
 assert.ok(!/NaN|Infinity/.test(content));
 await shot(p,'02-real-spring-print-preview');
 out.svg={file:path.basename(f),sha256:sha(fs.readFileSync(f)),bytes:fs.statSync(f).size,originalName:d.suggestedFilename(),previewSvg:native};
 out.trusted=await p.evaluate(()=>window.__b4NativeGestures);
 assert.ok(out.trusted.some(([type,id,t])=>type==='wheel'&&id==='simulation-canvas'&&t)&&out.trusted.some(([type,id,t])=>type==='pointerdown'&&id==='ruler-handle-1'&&t));
 assert.deepEqual(out.errors,[]);
 out.status='PASS_STOCK_SPRING_ACTUAL_CAMERA_RULER_AND_PRINT';
}catch(e){out.error=String(e.stack??e);process.exitCode=1;try{if(p)await shot(p,'stopped-native');}catch{}}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({status:out.status,error:out.error}));}
