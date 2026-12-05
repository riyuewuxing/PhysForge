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
 cdp=await c.newCDPSession(p);let pending=[];
 cdp.on('Page.screencastFrame',f=>{
  pending.push(cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{}));
  const png=Buffer.from(f.data,'base64'),name=String(r.captures.length).padStart(3,'0')+'.png';
  fs.writeFileSync(path.join(dir,'raw-cdp',name),png);r.captures.push({name,sha256:sha(png),time:f.metadata.timestamp,width:png.readUInt32BE(16),height:png.readUInt32BE(20)});
 });
 await cdp.send('Page.startScreencast',{format:'png',maxWidth:1280,maxHeight:720,everyNthFrame:1});
 await play.click();
 r.actual=await p.evaluate(()=>new Promise((yes,no)=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),out=[];const ttl=performance.now()+6500;let last=-1;
  function frame(ms){const s=JSON.parse(q('simulation-canvas')?.dataset.shmRendered??'null');if(s&&s.t>last){last=s.t;out.push({t:last,theta:s.thetaRad,linear:s.thetaLinearRad,dom:Number(q('shm-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT)});}
   if(last>=2.1)yes(out);else if(ms>ttl)no(Error('actual motion did not cover one full small-angle cycle'));else requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
 }));
 await play.click();await cdp.send('Page.stopScreencast');await Promise.all(pending);
 assert.ok(r.actual.length>=80&&new Set(r.captures.map(z=>z.sha256)).size>=38&&r.captures.every(z=>z.width===1280&&z.height===720));
 assert.ok(r.actual.some(x=>x.theta<-.034)&&r.actual.some(x=>x.t>1.8&&x.theta>.032));
 r.maxLag=Math.max(...r.actual.flatMap(x=>[Math.abs(x.t-x.dom),Math.abs(x.t-x.plot)]));assert.ok(r.maxLag<1e-10);await settle();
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
   texts:[...e.querySelectorAll('text')].map(t=>t.textContent),arcs:[...e.querySelectorAll('path')].map(x=>x.getAttribute('d'))};
 })};
 const png=await native.screenshot({path:path.join(dir,'actual-small-angle-held-svg-original.png')});r.photos.push(sha(png));await native.close();
 assert.equal(r.svg.native.vb,'0 0 640 440');assert.ok(r.svg.native.lines.length>=4&&r.svg.native.arcs.some(x=>/\bA\b/.test(x)));
 assert.ok(r.svg.native.texts.some(x=>x.includes('1.0')));r.trusted=await p.evaluate(()=>window.nativeEvents);
 assert.ok(r.trusted.some(x=>x[0]==='btn-download-svg'&&x[1]));assert.deepEqual(r.errors,[]);
 r.status='ACTUAL_DISPLACEMENT_AND_WORKSHEET_RECORDED';
}catch(e){r.status='HOLD';r.failure=String(e.stack??e);process.exitCode=1;try{await p?.screenshot({path:path.join(dir,'first-unexpected.png')});}catch{}}
finally{await c?.close();await b?.close();if(h)await new Promise(a=>h.server.close(a));fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(r,null,2));}
