import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/v4-o01-zero-phase',preset='wedge-zero-angle';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const expected='266bca94784f6904b22d25d6c16ced85ab43e8dd';
const dist='apps/web/dist';
const stampPath=dist+'/t02-build-provenance.json',stamp=JSON.parse(fs.readFileSync(stampPath,'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const q=path.join(d,e.name);return e.isDirectory()?walk(q):q===stampPath?[]:[[path.relative(dist,q),hash(fs.readFileSync(q))]];
});
assert.equal(stamp.source,expected);assert.equal(stamp.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
assert.equal(stamp.distSha256,hash(JSON.stringify(walk(dist))));
fs.mkdirSync(out,{recursive:true});
const report={scope:'O01 zero-angle direct phase toggle and representative paused view only; not strict acceptance',product:stamp,photos:{},drawings:{},errors:[],external:[]};
const {origin,server}=await startDistServer();
let browser;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
 await page.addInitScript(()=>{
  const map=new WeakMap(),p=CanvasRenderingContext2D.prototype,draw=p.drawImage,fill=p.fillRect;
  window.__wedge={events:[],samples:c=>{
   const s=map.get(c);if(!s)return null;
   const pixels=s.getContext('2d').getImageData(0,0,s.width,s.height).data;
   const sample=(x,y)=>Array.from(pixels.slice((y*s.width+x)*4,(y*s.width+x)*4+4));
   let min=765,max=0,alpha=255;
   for(let i=0;i<pixels.length;i+=4){
    const v=pixels[i]+pixels[i+1]+pixels[i+2];min=Math.min(v,min);max=Math.max(v,max);alpha=Math.min(alpha,pixels[i+3]);
   }
   return {dimensions:[s.width,s.height],center:sample(s.width>>1,s.height>>1),minRgbSum:min,maxRgbSum:max,minAlpha:alpha};
  }};
  document.addEventListener('click',e=>{const t=e.target;if(t instanceof HTMLInputElement)window.__wedge.events.push([e.isTrusted,t.type,t.checked]);},true);
  p.fillRect=function(x,y,w,h){const t=this.getTransform();if(this.canvas.dataset.testid==='simulation-canvas'&&x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2)map.delete(this.canvas);return fill.apply(this,arguments);};
  p.drawImage=function(s,...a){if(this.canvas.dataset.testid==='simulation-canvas'&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32)map.set(this.canvas,s);return draw.call(this,s,...a);};
 });
 await page.goto(origin+'/PhysForge/?model=optics-wave-interference');const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const phase=async v=>page.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveOpticsRendered||'null')?.halfWaveLoss===v,v);
 const visual=async(name)=>{
  await settle();
  const data=await canvas.evaluate(c=>({sample:window.__wedge.samples(c),state:JSON.parse(c.dataset.waveOpticsRendered||'null')}));
  assert.equal(data.state.t,0);assert.equal(data.state.outerTime,0);assert.equal(data.state.wedgeAngleDeg,0);
  assert.ok(data.sample);
  assert.equal(data.sample.minRgbSum,data.sample.maxRgbSum,'parallel zero-contact field must remain uniform');
  const filename=name+'.png'; const bytes=await page.screenshot({path:path.join(out,filename)});
  report.photos[name]={filename,sha256:hash(bytes),bytes:bytes.length};report.drawings[name]=data;
  return data;
 };
 const open=page.getByTestId('btn-fullscreen-speech');
 const leave=page.getByTestId('btn-exit-fullscreen-speech');
 await page.getByTestId('preset-select').selectOption(preset);await phase(true);
 await open.click();const first=await visual('01-dark-1280');await leave.click();
 let input=page.getByLabel('两反射束相对相移 π',{exact:true});
 if(!await input.isVisible()){
  const expander=page.locator('[data-testid=right-control-panel] details summary');
  assert.ok(await expander.count());for(const d of await expander.all())if(!await input.isVisible())await d.click();
 }
 assert.ok(await input.isChecked());
 await input.uncheck();await phase(false);
 await open.click();const second=await visual('02-bright-1280');await leave.click();
 assert.ok(second.sample.minRgbSum>first.sample.maxRgbSum+80,'dark/bright phase split must be authentic rendered bitmap');
 assert.equal(first.state.wavelengthNm,second.state.wavelengthNm);
 await input.check();await phase(true);
 await open.click();const restored=await visual('03-dark-restored-1280');await leave.click();
 assert.deepEqual(restored,first);
 await page.setViewportSize({width:3840,height:2160});await open.click();const hi=await visual('04-dark-3840');
 assert.equal(hi.sample.minRgbSum,first.sample.minRgbSum);assert.deepEqual(hi.state,first.state);
 assert.ok(await page.locator('[data-testid="btn-play-pause"]:visible').isDisabled());
 report.events=await page.evaluate(()=>window.__wedge.events);
 assert.ok(report.events.filter(e=>e[0]&&e[1]==='checkbox').length>=2);
 assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
 report.status='PASS_SCOPED_STATIC_PHASE_AND_FULLSCREEN_RETURN';
}catch(e){report.error=e.stack;throw e}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
}
