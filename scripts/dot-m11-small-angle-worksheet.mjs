import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir=path.resolve('artifacts/v4-m11-small-angle-worksheet'),model='mech-shm-resonance',stock='small-angle-pendulum-reference';
fs.mkdirSync(path.join(dir,'raw-cdp'),{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'STARTED',errors:[],photos:[],captures:[],outside:[]};let b,h,p,c,cdp;
try{
 h=await startDistServer();b=await launchBrowser();c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true});p=await c.newPage();p.on('pageerror',e=>r.errors.push(e.message));
 const id=k=>p.getByTestId(k), settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 await p.addInitScript(()=>{window.nativeEvents=[];document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)window.nativeEvents.push([b.dataset.testid??b.textContent.trim(),e.isTrusted]);},true);});
 await p.goto(h.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(stock);await settle();
 const scope=id('btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
 const values=id('btn-toggle-formula-values');if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 await settle();const play=id('topbar-transport').getByTestId('btn-play-pause');
 await play.click();
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered??'null');return s?.t>=.91&&s.thetaDeg<0;});
 await play.click();await settle();
 const current=await id('simulation-canvas').evaluate(el=>JSON.parse(el.dataset.shmRendered));
 r.held=current;
 if(await id('btn-export-studio').isVisible())await id('btn-export-studio').click();
 else{await id('btn-tools-menu').click();await id('btn-export-studio-menu').click();}
 await id('tab-export-svg').click();await id('svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const [download]=await Promise.all([p.waitForEvent('download'),id('btn-download-svg').click()]);
 const svg=path.join(dir,'actual-small-angle-held.svg');await download.saveAs(svg);const bytes=fs.readFileSync(svg);
 const native=await c.newPage();await native.setViewportSize({width:640,height:440});await native.goto(pathToFileURL(svg).href);
 r.svg={sha256:sha(bytes),bytes:bytes.length,native:await native.evaluate(()=>{
  const e=document.querySelector('svg');
  return {vb:e?.getAttribute('viewBox'),lines:[...e.querySelectorAll('line')].map(l=>['x1','y1','x2','y2'].map(k=>+l.getAttribute(k))),
   texts:[...e.querySelectorAll('text')].map(t=>{const b=t.getBBox();return {text:t.textContent,box:{l:b.x,r:b.x+b.width,t:b.y,b:b.y+b.height}};}),arcs:[...e.querySelectorAll('path')].map(x=>x.getAttribute('d'))};
 })};
 const png=await native.screenshot({path:path.join(dir,'actual-small-angle-held-svg-original.png')});r.photos.push(sha(png));await native.close();
 assert.equal(r.svg.native.vb,'0 0 640 440');assert.equal(r.svg.native.lines.length,5);
 assert.equal(r.svg.native.arcs.filter(x=>/\bA\b/.test(x)).length,0,'no invented minimum-size angle arc');
 const signed=current.thetaDeg.toFixed(3),lin=current.thetaLinearDeg.toFixed(3);
 assert.ok(r.svg.native.texts.some(x=>x.text==='实线：θ = '+signed+'°')&&r.svg.native.texts.some(x=>x.text==='虚线参考：θlin = '+lin+'°')&&r.svg.native.texts.some(x=>x.text.includes('1.0 m · ω₀ = 3.130 rad/s')));
 assert.ok(r.svg.native.texts.every(x=>x.box.l>340&&x.box.r<640));
 const actual=r.svg.native.lines[3],ref=r.svg.native.lines[4],angle=(x)=>Math.atan2(x[2]-x[0],x[3]-x[1])*180/Math.PI;
 assert.ok(Math.abs(angle(actual)-current.thetaDeg)<.0005&&Math.abs(angle(ref)-current.thetaLinearDeg)<.0005);
 r.trusted=await p.evaluate(()=>window.nativeEvents);
 assert.ok(r.trusted.some(x=>x[0]==='btn-download-svg'&&x[1]));assert.deepEqual(r.errors,[]);
 r.status='ACTUAL_SIGNED_SMALL_ANGLE_WORKSHEET_FIXED';
}catch(e){r.status='HOLD';r.failure=String(e.stack??e);process.exitCode=1;try{await p?.screenshot({path:path.join(dir,'first-unexpected.png')});}catch{}}
finally{await c?.close();await b?.close();if(h)await new Promise(a=>h.server.close(a));fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(r,null,2));}
