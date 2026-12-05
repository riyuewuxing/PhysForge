import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-e07-synthetic-print-and-duty';fs.mkdirSync(out,{recursive:true});const rows=[];
let browser,server;const tabs=['duty-square-wave-rms','dc-ac-superposition','sawtooth-wave-rms'];
const tid=(p,x)=>p.getByTestId(x);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=p=>tid(p,'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.generatorRendered));
const photo=(p,n)=>p.screenshot({path:path.join(out,n)});
try{
 const a=await startDistServer();server=a.server;browser=await launchBrowser();
 for(const id of tabs){
  const c=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'}),p=await c.newPage(),r={id,errors:[]};rows.push(r);
  p.on('pageerror',e=>r.errors.push(e.message));
  try{
   await p.goto(a.origin+'/PhysForge/?model=em-ac-generator-rms');await tid(p,'preset-select').selectOption(id);await settle(p);
   if(id===tabs[0]){
    const position=async d=>p.evaluate(d=>{const el=document.querySelector('[data-testid="simulation-canvas"]'),v=JSON.parse(el.dataset.generatorView),b=el.getBoundingClientRect(),ppm=.24*Math.min(v.width,v.height)*v.scale;
     return [b.left+(.45*v.width+v.offsetX+(-2.25+4.5*d)*ppm)*b.width/v.width,b.top+(.5*v.height+v.offsetY+1.12*ppm)*b.height/v.height];},d);
    const drag=async (start,target)=>{const s=await position(start),e=await position(target);await p.mouse.move(...s);await p.mouse.down();await p.mouse.move(...e,{steps:10});await p.mouse.up();await p.waitForFunction(d=>Math.abs(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.generatorRendered).dutyCycleD-d)<1e-9,target);await settle(p);return await state(p);};
    r.dragA=await drag(.25,.45);assert.ok(Math.abs(r.dragA.uRmsV-4*Math.PI*Math.sqrt(.45))<1e-8);await photo(p,'true-duty-45.png');
    r.dragB=await drag(.45,.25);assert.ok(Math.abs(r.dragB.uRmsV-2*Math.PI)<1e-8);
   }
   if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
   await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
   const [dl]=await Promise.all([p.waitForEvent('download'),tid(p,'btn-download-svg').click()]);
   const name=path.resolve(out,id+'.svg');await dl.saveAs(name);r.sha=createHash('sha256').update(fs.readFileSync(name)).digest('hex');
   const z=await c.newPage();await z.setViewportSize({width:900,height:520});await z.goto(pathToFileURL(name).href);await settle(z);
   r.svg=await z.evaluate(()=>{const all=[...document.querySelectorAll('svg text')];return {text:all.map(n=>n.textContent),geometry:document.querySelectorAll('svg polyline').length,raster:document.querySelectorAll('svg image').length};});
   const main=await state(p),wanted='Uᵣₘₛ = '+main.uRmsV.toFixed(2)+' V';await photo(z,id+'-true-print.png');
   assert.ok(r.svg.text.includes(wanted));assert.ok(!r.svg.text.some(t=>/\\|线圈|源 e =/.test(t)));
   assert.ok(r.svg.geometry>=2&&!r.svg.raster);assert.deepEqual(r.errors,[]);
  }catch(e){r.error=String(e.stack||e);process.exitCode=1;await photo(p,id+'-red.png').catch(()=>null);}
  finally{await c.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:process.env.GITHUB_SHA,rows},null,2));}
 }
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));}
