import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const home='artifacts/v4-w02-double-slit-print',model='wave-2d-ripple-fdtd',preset='fdtd-double-slit-interference';
const H=x=>createHash('sha256').update(x).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
const tid=(p,k)=>p.getByTestId(k);
const data=(p,k)=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.rippleRendered));
const flush=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const active=(p,k,t)=>p.waitForFunction(([k,t])=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.rippleRendered??'null')?.fieldTime>=t,[k,t],{timeout:65000});
const shot=async(p,name)=>{const f=name+'.png';const b=await p.screenshot({path:path.join(home,f)});return {f,sha256:H(b)};};
fs.mkdirSync(home,{recursive:true});let b,h,p;
try{
 h=await startDistServer();b=await launchBrowser();const c=await b.newContext({viewport:{width:1280,height:720},acceptDownloads:true,locale:'zh-CN',deviceScaleFactor:1});p=await c.newPage();
 const k='simulation-canvas';p.on('pageerror',e=>r.errors.push(e.message));
 await p.goto(h.origin+'/PhysForge/?model='+model);await tid(p,'preset-select').selectOption(preset);await flush(p);
 const top=tid(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 await play.click();await active(p,k,10.01);await play.click();await flush(p);
 const state=await data(p,k);r.held={t:state.fieldTime,N:state.screenAverageSamples};assert.ok(state.screenAverageSamples>100&&state.geometry.apertures.length===2);
 await tid(p,'btn-export-studio').click();await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').waitFor();
 const [dl]=await Promise.all([p.waitForEvent('download'),tid(p,'btn-download-svg').click()]);const file=path.resolve(home,'actual-slit-captions-fixed.svg');await dl.saveAs(file);
 const native=await c.newPage();await native.setViewportSize({width:1200,height:780});await native.goto(pathToFileURL(file).href);await flush(native);
 r.svg=await native.evaluate(()=>{
  const root=document.querySelector('svg'),a=[...root.querySelectorAll('text')].map(x=>{const b=x.getBBox();return {text:x.textContent,b:[b.x,b.y,b.x+b.width,b.y+b.height]};});
  return {texts:a,curveLengths:[...root.querySelectorAll('polyline')].map(x=>x.getAttribute('points').trim().split(/\s+/).length),
   contours:root.querySelectorAll('line:not(defs line)').length,realTank:[...root.querySelectorAll('rect')].filter(x=>+x.getAttribute('width')>500).map(x=>+x.getAttribute('y'))};
 });
 const glyph=r.svg.texts.find(x=>x.text==='S1 +0.75 m · S2 −0.75 m · d=1.50 m');
 r.original=await shot(native,'actual-fixed-slit-print-native');r.sha=H(fs.readFileSync(file));
 assert.ok(glyph&&r.svg.realTank.some(y=>y-glyph.b[3]>3));
 assert.ok(r.svg.curveLengths.includes(118)&&r.svg.contours>100);
 const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
 assert.ok(r.svg.texts.filter(x=>x!==glyph).every(x=>!overlap(glyph.b,x.b)));
 assert.deepEqual(r.errors,[]);r.status='ACTUAL_SIGNED_SLIT_CAPTION_PRINT_FIX';await c.close();
}catch(e){r.status='HOLD';r.failure=String(e.stack||e);process.exitCode=1;}
finally{await b?.close();if(h)await new Promise(q=>h.server.close(q));fs.writeFileSync(home+'/report.json',JSON.stringify(r,null,2));}
