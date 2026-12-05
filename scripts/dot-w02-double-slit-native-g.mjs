import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const home='artifacts/v4-w02-double-slit-native-g',model='wave-2d-ripple-fdtd',preset='fdtd-double-slit-interference';
const H=x=>createHash('sha256').update(x).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
const tid=(p,k)=>p.getByTestId(k);
const data=(p,k)=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.rippleRendered));
const flush=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const active=(p,k,t)=>p.waitForFunction(([k,t])=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.rippleRendered??'null')?.fieldTime>=t,[k,t],{timeout:65000});
const shot=async(p,name)=>{const f=name+'.png';const b=await p.screenshot({path:path.join(home,f)});return {f,sha256:H(b)};};
const initStock=(s,sep=30)=>{
 assert.equal(s.mode,'double-slit');assert.equal(s.wavelengthCells,10);assert.equal(s.slitWidthCells,5);assert.equal(s.slitSepCells,sep);
 assert.equal(s.geometry.apertures[1].centerJ-s.geometry.apertures[0].centerJ,sep);assert.equal(s.geometryValid,1);
};
const addTrace=p=>p.addInitScript(()=>{
 const proto=CanvasRenderingContext2D.prototype,txt=proto.fillText,fill=proto.fillRect,clear=proto.clearRect;
 const tagged=c=>c.canvas?.dataset?.testid==='simulation-canvas';
 const reset=()=>window.rippleNative={strokes:[],ramps:[]};
 proto.clearRect=function(){if(tagged(this))reset();return clear.apply(this,arguments);};
 proto.fillRect=function(x,y,w,h){if(tagged(this)&&x===0&&y===0&&w>=this.canvas.clientWidth&&h>=this.canvas.clientHeight)reset();
 if(tagged(this)&&String(this.fillStyle).startsWith('#')&&w>0&&h>w*3.5&&h<w*4.0){
    const m=this.getTransform(),rec=window.rippleNative??(window.rippleNative={strokes:[],ramps:[]});rec.ramps.push([m.a*x+m.e,m.d*y+m.f,m.a*(x+w)+m.e,m.d*(y+h)+m.f]);
 }return fill.apply(this,arguments);};
 proto.fillText=function(text,x,y){if(tagged(this)&&typeof text==='string'){const m=this.getTransform(),b=this.measureText(text),rec=window.rippleNative??(window.rippleNative={strokes:[],ramps:[]});
  rec.strokes.push({text,font:this.font,box:[m.a*(x-b.actualBoundingBoxLeft)+m.e,m.d*(y-b.actualBoundingBoxAscent)+m.f,m.a*(x+b.actualBoundingBoxRight)+m.e,m.d*(y+b.actualBoundingBoxDescent)+m.f]});
 }return txt.apply(this,arguments);};
 document.addEventListener('keydown',e=>{window.nativeKeys??=[];window.nativeKeys.push({key:e.key,trusted:e.isTrusted,target:e.target?.dataset?.testid});},true);
});
fs.mkdirSync(home,{recursive:true});let server,browser;
const test=async(name,viewport,fn,offline=false)=>{const x={};r.cases[name]=x;let c,p;try{
 c=await browser.newContext({viewport,offline,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 p=await c.newPage();p.on('pageerror',z=>r.errors.push(z.message));await addTrace(p);await fn(p,x,c);x.ok=true;
}catch(e){x.error=String(e.stack??e);process.exitCode=1;try{x.partial=await shot(p,name+'-first-unexpected');}catch{}}
finally{await c?.close();}};
const score=async(p,x)=>{
 const actual=await p.evaluate(()=>window.rippleNative),q=actual.strokes.filter(s=>/^[−+]\d+\.\d+$/.test(s.text));
 const band=actual.ramps;
 x.rawCanvasInk=actual;
 assert.ok(q.length>=2&&band.length>=40,JSON.stringify({q,n:band.length}));
 const bbox=[Math.min(...band.map(z=>z[0])),Math.min(...band.map(z=>z[1])),Math.max(...band.map(z=>z[2])),Math.max(...band.map(z=>z[3]))];
 const distance=([l,t,r,b],v)=>Math.max(v[0]-r,l-v[2],t-v[3],v[1]-b);
 const nearest=q.slice(-2).map(z=>({text:z.text,font:z.font,clearance:distance(z.box,bbox),box:z.box}));
 x.nativeInk={band:bbox,endpoints:nearest,metadata:actual.strokes.find(z=>z.text.startsWith('200 × 150 网格')),unit:actual.strokes.find(z=>z.text==='y/m')};
 assert.ok(nearest.every(z=>z.clearance>=5));
};
try{
 const srv=await startDistServer();server=srv.server;browser=await launchBrowser();
 const html=path.resolve(home,'stock-double-slit.html');
 if(process.env.PF_W02_FILE_ALREADY_VERIFIED!=='1')execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:120000});
 await test('real-compact-legend-and-web-print',{width:1024,height:576},async(p,x,c)=>{
  const k='simulation-canvas';await p.goto(srv.origin+'/PhysForge/?model='+model);await tid(p,'preset-select').selectOption(preset);await flush(p);initStock(await data(p,k));
  const slider=tid(p,'param-slider-slitSepCells');
  if(!await slider.isVisible())await slider.locator('xpath=ancestor::details[not(@open)][1]').locator('summary').click();
  await slider.scrollIntoViewIfNeeded();assert.equal(await slider.getAttribute('step'),'2');await slider.press('ArrowRight');await flush(p);
  const changed=await data(p,k);initStock(changed,32);assert.equal(changed.screenAverageSamples,0);assert.equal(changed.fieldTime,0);
  assert.ok((await p.evaluate(()=>window.nativeKeys)).some(z=>z.trusted&&z.key==='ArrowRight'&&z.target==='param-slider-slitSepCells'));
  await tid(p,'preset-select').selectOption(preset);await flush(p);initStock(await data(p,k));
  if(!await tid(p,'btn-fullscreen-speech').isVisible())await tid(p,'btn-tools-menu').click();
  await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();await tid(p,'story-hud').getByRole('button',{name:/第 1 镜/}).click();
  const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();await active(p,k,10.02);await play.click();await flush(p);
  x.actual=await data(p,k);initStock(x.actual);assert.ok(x.actual.screenAverageSamples>100&&x.actual.centerScreenIntensity>0);
  x.compact=await shot(p,'actual-compact-receiver-and-separated-legend');await score(p,x);
  await tid(p,'btn-toggle-story').click();await tid(p,'btn-exit-fullscreen-speech').click();await flush(p);
  const held=await data(p,k);assert.equal(held.screenAverageSamples,x.actual.screenAverageSamples);
  if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
  await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').waitFor();
  const [download]=await Promise.all([p.waitForEvent('download'),tid(p,'btn-download-svg').click()]);
  const file=path.resolve(home,'actual-double-slit-physical-worksheet.svg');await download.saveAs(file);
  const bytes=fs.readFileSync(file),doc=await c.newPage();await doc.setViewportSize({width:1200,height:780});await doc.goto(pathToFileURL(file).href);
  x.svg={sha256:H(bytes),original:await shot(doc,'actual-double-slit-worksheet-original'),native:await doc.evaluate(()=>{const e=document.querySelector('svg');
   return {line:e.querySelectorAll('line').length,strange:e.querySelector('image, foreignObject, script')!==null, texts:[...e.querySelectorAll('text')].map(z=>z.textContent),
   curves:[...e.querySelectorAll('polyline')].map(z=>z.getAttribute('points').trim().split(/\s+/).length)};
  })};await doc.close();
  assert.ok(!x.svg.native.strange&&x.svg.native.line>100&&x.svg.native.curves.includes(118));
 });
 if(process.env.PF_W02_FILE_ALREADY_VERIFIED!=='1')await test('real-file-native-aperture-and-receiver',{width:1280,height:800},async(p,x)=>{
  x.external=[];await p.route(/^https?:/,z=>{x.external.push(z.request().url());return z.abort();});
  await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');await flush(p);
  const k='sf-canvas',initial=await data(p,k);initStock(initial);assert.equal(initial.screenAverageSamples,0);
  if(await tid(p,'sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await tid(p,'sf-toggle-parameters').click();
  const slider=tid(p,'sf-param-slitSepCells');await slider.press('ArrowRight');await flush(p);initStock(await data(p,k),32);
  const chooser=tid(p,'sf-preset-list').locator('[data-preset-id="'+preset+'"]');await chooser.click();await flush(p);assert.deepEqual(await data(p,k),initial);
  await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await active(p,k,.015);await flush(p);
  const stepped=await data(p,k);initStock(stepped);assert.equal(stepped.stepsRun,4);assert.ok(Math.abs(stepped.fieldTime-1/60)<1e-9);
  await p.getByLabel('播放倍速').selectOption('2');await tid(p,'sf-play-pause').click();await active(p,k,10.07);await tid(p,'sf-play-pause').click();await flush(p);
  x.held=await data(p,k);assert.ok(x.held.screenAverageSamples>100&&x.held.centerScreenIntensity>0);
  const dom=Number(await tid(p,'sf-ripple-readouts').getAttribute('data-sample-time')),plot=Number(await tid(p,'sf-uplot').getAttribute('data-last-sample-t'));
  assert.ok(Math.abs(dom-x.held.outerTime)<1e-9&&Math.abs(plot-x.held.outerTime)<1e-9);x.clocks=[x.held.outerTime,dom,plot];
  x.photo=await shot(p,'actual-file-held-receiver');await p.getByRole('button',{name:'复位',exact:true}).press('Enter');await flush(p);
  assert.deepEqual(await data(p,k),initial);assert.deepEqual(x.external,[]);
 },true);
 assert.deepEqual(r.errors,[]);
}catch(e){r.failure=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(q=>server.close(q));fs.writeFileSync(home+'/report.json',JSON.stringify(r,null,2));}
