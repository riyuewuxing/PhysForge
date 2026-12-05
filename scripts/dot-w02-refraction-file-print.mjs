import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const home='artifacts/w02-refraction-file-print',model='wave-2d-ripple-fdtd',preset='fdtd-refraction-snell';
const H=x=>createHash('sha256').update(x).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
const tid=(p,k)=>p.getByTestId(k);
const data=(p,k)=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.rippleRendered));
const flush=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const active=(p,k,t)=>p.waitForFunction(([k,t])=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.rippleRendered??'null')?.fieldTime>=t,[k,t],{timeout:65000});
const shot=async(p,name)=>{const f=name+'.png';const b=await p.screenshot({path:path.join(home,f)});return {f,sha256:H(b)};};
const stock=s=>assert.deepEqual([s.mode,s.refractiveIndexN,s.wavelengthCells],['refraction-prism',1.75,11]);
const contour=async(p,box,buf)=>box.evaluate((box,xml)=>{
 const root=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
 const lines=Array.from(root.querySelectorAll('polyline')).map(q=>(q.getAttribute('points')??'').trim().split(/\s+/).length);
 return {valid:root.localName==='svg'&&!root.querySelector('script,foreignObject,image,parsererror'),lines,contours:root.querySelectorAll('line').length,
 texts:Array.from(root.querySelectorAll('text')).map(q=>q.textContent),preview:box.querySelector('svg')?.querySelectorAll('polyline').length===lines.length};
},buf.toString('utf8'));
let server,browser;
const test=async(name,fn)=>{const x={};r.cases[name]=x;try{await fn(x);x.ok=true;}catch(e){x.error=String(e.stack??e);process.exitCode=1;}};
try{
 const srv=await startDistServer();server=srv.server;browser=await launchBrowser();
 await Promise.all([
 test('file',async x=>{
  const f=path.resolve(home,model+'.html'),buf=fs.readFileSync(f);
  x.file={size:buf.length,sha256:H(buf)};x.external=[];
  const c=await browser.newContext({viewport:{width:1024,height:650},locale:'zh-CN',deviceScaleFactor:1,offline:true,serviceWorkers:'block'});
  try{
   const p=await c.newPage();p.on('pageerror',e=>r.errors.push('file: '+e.message));
   await p.route(/^https?:\/\//,q=>{x.external.push(q.request().url());return q.abort();});
   await p.goto(pathToFileURL(f).href);
   const k='sf-canvas';await active(p,k,0);await flush(p);
   const init=await data(p,k);stock(init);assert.equal(init.fieldTime,0);assert.equal(init.screenAverageSamples,0);
   x.before=await shot(p,'01-file-origin-1024-t0');
   await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await active(p,k,.015);
   const step=await data(p,k);stock(step);assert.equal(step.stepsRun,4);assert.ok(Math.abs(step.fieldTime-1/60)<1e-9);
   await p.getByLabel('播放倍速').selectOption('2');await tid(p,'sf-play-pause').click();await active(p,k,16.55);await tid(p,'sf-play-pause').click();await flush(p);
   const q=await data(p,k);stock(q);assert.ok(q.screenAverageSamples>160&&q.centerScreenIntensity>0);
   const dom=Number(await tid(p,'sf-ripple-readouts').getAttribute('data-sample-time')),plot=Number(await tid(p,'sf-uplot').getAttribute('data-last-sample-t'));
   assert.ok(Math.abs(dom-q.outerTime)<1e-8&&Math.abs(plot-q.outerTime)<1e-8);
   x.actual={t:q.fieldTime,n:q.screenAverageSamples,u2:q.centerScreenIntensity,dom,plot,img:await shot(p,'02-file-origin-1024-mean')};
   await p.getByRole('button',{name:'复位',exact:true}).press('Enter');await flush(p);assert.deepEqual(await data(p,k),init);
   await p.reload();await active(p,k,0);await flush(p);assert.deepEqual(await data(p,k),init);assert.deepEqual(x.external,[]);x.factoryReloadExact=true;
  }finally{await c.close();}
 }),
 test('print-and-presentation',async x=>{
  const c=await browser.newContext({viewport:{width:1280,height:720},acceptDownloads:true,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const p=await c.newPage();p.on('pageerror',e=>r.errors.push('web: '+e.message));
   const k='simulation-canvas';await p.goto(srv.origin+'/PhysForge/?model='+model);await tid(p,'preset-select').selectOption(preset);await active(p,k,0);
   const top=tid(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');
   await top.getByLabel('播放倍速',{exact:true}).selectOption('2');await play.click();await active(p,k,16.55);await play.click();await flush(p);
   const before=await data(p,k);stock(before);assert.ok(before.screenAverageSamples>160);
   await tid(p,'btn-export-studio').click();const box=tid(p,'svg-preview-box');await box.locator('svg').waitFor({state:'visible'});
   const dl=p.waitForEvent('download');await tid(p,'btn-download-svg').click();const file='stock-refraction-measured-worksheet.svg';await (await dl).saveAs(path.join(home,file));
   const buf=fs.readFileSync(path.join(home,file));const cc=await contour(p,box,buf);
   x.worksheet={file,sha256:H(buf),t:before.fieldTime,cc,preview:await shot(p,'03-actual-native-svg-worksheet')};
   assert.ok(cc.valid&&cc.preview&&cc.lines.includes(118)&&cc.lines.some(v=>v>=290)&&cc.contours>100);
   await tid(p,'btn-close-export-studio').click();await flush(p);assert.deepEqual(await data(p,k),before);
   for(const [width,height] of [[1024,650],[3840,2160]]){
    await p.setViewportSize({width,height});await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-controls').waitFor({state:'visible'});await flush(p);
    assert.deepEqual(await data(p,k),before);x['classroom'+width]=await shot(p,'04-direct-presentation-'+width+'-measured');
    await tid(p,'btn-exit-fullscreen-speech').click();await tid(p,'topbar').waitFor({state:'visible'});await flush(p);assert.deepEqual(await data(p,k),before);
   }
   await p.setViewportSize({width:1024,height:650});await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();await tid(p,'story-caption').waitFor({state:'visible'});
   await p.getByRole('button',{name:/第 4 镜/}).click();await flush(p);
   const beat=await data(p,k);stock(beat);assert.equal(beat.fieldTime,0);x.story={formula:await tid(p,'fullscreen-formula').locator('annotation').allTextContents(),caption:await tid(p,'story-caption').innerText(),shot:await shot(p,'05-actual-generated-story-1024')};assert.match(x.story.caption,/折射/);assert.ok(x.story.formula.some(form=>form.includes('ideal')));
   await tid(p,'btn-exit-fullscreen-speech').click();await tid(p,'topbar').waitFor({state:'visible'});await flush(p);assert.deepEqual(await data(p,k),beat);
  }finally{await c.close();}
 })
 ]);
 assert.deepEqual(r.errors,[]);
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(x=>server.close(x));fs.writeFileSync(path.join(home,'report.json'),JSON.stringify(r,null,2)+'\n');}
