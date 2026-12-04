
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/o01-other-grating-native',dist='apps/web/dist',model='optics-wave-interference';
const hs=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),pin:'4ce16943f97bc672bca3c19c6776edff1dd8976f',states:[],red:[],errors:[],outbound:[]};
const set=p=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<4;k++)await new Promise(requestAnimationFrame);});
const read=p=>p.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.waveOpticsRendered??'null'));
const tid=(p,k)=>p.getByTestId(k);
const wait=p=>p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveOpticsRendered??'null')?.mode==='single-slit-grating');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hs(fs.readFileSync(f))]]});
fs.mkdirSync(out,{recursive:true});let browser,server;
function independent(s){
 assert.equal(s.mode,'single-slit-grating');assert.equal(s.t,0);assert.equal(s.outerTime,0);
 const {slitCountN:N,slitWidthMicron:a,gratingPitchMicron:d,wavelengthNm:w}=s,L=w/1000;
 const valid=N===1||d>=a;assert.equal(s.gratingValid,valid?1:0);
 if(!valid){for(const k of ['gratingMaxOrder','missingOrderCount','firstOrderQ','centerIntensity'])assert.ok(!(k in s),k+' must not invent an invalid optical image');return {valid};}
 assert.equal(s.centerIntensity,1);
 if(N===1){for(const k of ['gratingMaxOrder','missingOrderCount','firstOrderQ'])assert.ok(!(k in s));return {valid,singleSlitOrder:'NOT_APPLICABLE'};}
 const top=Math.floor(d/L+1e-12),lost=Array.from({length:top},(_,i)=>i+1).filter(k=>Math.abs(k*a/d-Math.round(k*a/d))<=1e-9);
 assert.equal(s.gratingMaxOrder,top);assert.equal(s.missingOrderCount,lost.length);assert.equal(s.firstMissingOrder,lost[0]);
 if(top){const q=L/d,z=Math.PI*a*q/L,intensity=(Math.sin(z)/z)**2;assert.ok(Math.abs(s.firstOrderQ-q)<1e-10);assert.ok(Math.abs(s.firstOrderIntensity-intensity)<1e-9);}
 return {valid,top,lost};
}
async function photo(p,n){
 const s=await read(p),physics=independent(s),name=n+'.png',original=await p.screenshot({path:path.join(out,name)});
 const native=await p.evaluate(()=>window.__gratingWorth?.get(document.querySelector('[data-testid=simulation-canvas]'))??null);
 assert.ok(native&&native.raster===(physics.valid?1:0),'actual raster present only for valid data '+JSON.stringify(native));
 report.states.push({name,sha:hs(original),size:p.viewportSize(),s,physics,native});
 if(physics.valid&&n!=='1280-physical-validity-restored-by-real input'){
   const ticks=native.labels.filter(q=>/^[-−]?\d\.\d\d$/.test(q.s));
   assert.equal(ticks.length,5,JSON.stringify(ticks));
   assert.ok(Math.max(...ticks.map(q=>q.y))-Math.min(...ticks.map(q=>q.y))<.6,JSON.stringify(ticks));
 }
 return s;
}
try{
 const pin=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=pin;
 assert.equal(pin.harness,report.source);assert.equal(pin.distSha256,hs(JSON.stringify(walk(dist))));
 const host=await startDistServer();server=host.server;browser=await launchBrowser();
 const cases=['grating-rational-missing','grating-single-slit','grating-overlap-invalid'];
 for(const [width,height] of [[1280,720],[1024,576]]){
  const p=await browser.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});p.setDefaultTimeout(9000);
  p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(host.origin+'/'))report.outbound.push(r.url());});
  await p.addInitScript(()=>{
   const cp=CanvasRenderingContext2D.prototype,table=new WeakMap();window.__gratingWorth=table;
   const main=c=>c.dataset.testid==='simulation-canvas';
   for(const k of ['clearRect','fillRect']){const old=cp[k];cp[k]=function(x,y,w,h){const c=this.canvas,m=this.getTransform();if(main(c)&&x===0&&y===0&&w*m.a>=c.width-2&&h*m.d>=c.height-2)table.set(c,{raster:0,labels:[]});return old.apply(this,arguments);};}
   const di=cp.drawImage;cp.drawImage=function(image,...a){const q=table.get(this.canvas);if(q&&image instanceof HTMLCanvasElement&&image.width>=30&&image.height>=30&&a.length===4)q.raster++;
     return di.call(this,image,...a);};
   const tx=cp.fillText;cp.fillText=function(s,x,y){const q=table.get(this.canvas);if(q)q.labels.push({s,x,y});return tx.apply(this,arguments);};
  });
  try{
   await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await tid(p,'preset-select').waitFor();
   for(const id of cases){
    await tid(p,'preset-select').selectOption(id);await wait(p);await set(p);
    if(width===1024){await tid(p,'btn-fullscreen-speech').click();await tid(p,'fullscreen-controls').waitFor();await set(p);}
    await photo(p,width+'-'+id);
    if(width===1024){await tid(p,'btn-exit-fullscreen-speech').click();await set(p);}
    if(id==='grating-overlap-invalid'&&width===1280){
     const input=p.locator('#param-slitWidthMicron');await input.focus();await p.keyboard.press('Home');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveOpticsRendered??'null')?.gratingValid===1);
     await set(p);await photo(p,'1280-physical-validity-restored-by-real input');
     await tid(p,'preset-select').selectOption(id);await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveOpticsRendered??'null')?.gratingValid===0);
     await set(p);await photo(p,'1280-invalid-stock-restored');
    }
   }
  }catch(e){report.red.push({width,msg:String(e.stack??e)});await p.screenshot({path:path.join(out,width+'-first-hold.png')}).catch(()=>{});}
  finally{await p.close();}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outbound,[]);assert.deepEqual(report.red,[]);
 report.status='SCOPED_TRUE_GRATING_WITNESSES_AWAITING_VISUAL';
}catch(e){report.status='HOLD';report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
