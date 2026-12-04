import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-m08-incline-terminal-worksheet';
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors:[],status:'HOLD'};
fs.mkdirSync(out,{recursive:true});
let server,browser,p;
try{
 if(process.env.GITHUB_SHA)assert.equal(report.source,process.env.GITHUB_SHA);
 const run=await startDistServer();server=run.server;browser=await launchBrowser();
 p=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN',deviceScaleFactor:1,acceptDownloads:true});
 p.on('pageerror',x=>report.errors.push(x.message));
 await p.goto(run.origin+'/PhysForge/?model=mech-spring-separation');
 const choose=p.getByTestId('preset-select');await choose.selectOption('incline-spring-sep');
 const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');
 await play.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.springRendered||'null')?.terminal===1);
 const state=()=>p.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.springRendered));
 const held=await state();report.held=held;
 assert.ok(Math.abs(held.t-1.60958897004505)<2e-8);
 assert.ok(held.v1>0&&held.v2<0);
 await p.getByTestId('btn-export-studio').click();
 const box=p.getByTestId('svg-preview-box');await box.locator('svg').waitFor();
 const dl=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
 const file=path.join(out,'terminal-actual-worksheet.svg');await (await dl).saveAs(file);const raw=fs.readFileSync(file);
 report.svg={sha256:createHash('sha256').update(raw).digest('hex'),bytes:raw.length};
 await p.evaluate(()=>document.fonts.ready);
 const geo=await box.locator('svg').evaluate(svg=>{
  const B=x=>{const r=x.getBBox();return {x:r.x,y:r.y,r:r.x+r.width,b:r.y+r.height,w:r.width,h:r.height};};
  const phys=[...svg.querySelectorAll('line,circle,polyline,polygon,path')].filter(e=>!e.closest('defs')).map(B);
  const text=[...svg.querySelectorAll('text')].map(e=>({font:Number(e.getAttribute('font-size')),label:e.textContent,box:B(e)}));
  return {view:svg.getAttribute('viewBox').split(/\s+/).map(Number),physicalRight:Math.max(...phys.map(x=>x.r)),physicalCount:phys.length,text};
 });
 report.geo=geo;
 const legend=geo.text.filter(x=>x.font>=16);
 assert.equal(legend.length,8);assert.equal(geo.view[2],1160);
 assert.ok(legend.every(t=>t.box.x-geo.physicalRight>=14&&t.box.r<=geo.view[2]-16&&t.box.y>=16&&t.box.b<=geo.view[3]-16),JSON.stringify(geo));
 assert.ok(legend.every((t,i)=>i===0||t.box.y-legend[i-1].box.b>=8),JSON.stringify(legend));
 assert.ok(legend.some(x=>x.label.includes('坡下左块 m₁；坡上右块 m₂'))&&legend.some(x=>x.label.includes('v₁=+2.238，v₂=-2.438')));
 await box.locator('svg').screenshot({path:path.join(out,'terminal-actual-preview.png')});
 await p.getByTestId('btn-close-export-studio').click();assert.deepEqual(await state(),held);
 assert.deepEqual(report.errors,[]);report.status='PASS_NATIVE_TERMINAL_PRINT_WITH_LEGEND';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;try{await p?.screenshot({path:path.join(out,'retained-hold.png')});}catch{}}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
