
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/o01-other-grating-file',dist='apps/web/dist',model='optics-wave-interference';
const hs=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),pin:'4ce16943f97bc672bca3c19c6776edff1dd8976f',states:[],red:[],errors:[],outbound:[]};
const set=p=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<4;k++)await new Promise(requestAnimationFrame);});
const read=p=>p.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.waveOpticsRendered??'null'));
const tid=(p,k)=>p.getByTestId(k);
const wait=p=>p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveOpticsRendered??'null')?.mode==='single-slit-grating');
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
 const native=await p.evaluate(()=>window.__gratingWorth?.get(document.querySelector('[data-testid=sf-canvas]'))??null);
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
 const f=path.join(out,model+'.html'),bytes=fs.readFileSync(f);report.file={bytes:bytes.length,sha:hs(bytes)};
 assert.ok(bytes.length>40000&&bytes.length<3*1024*1024);
 browser=await launchBrowser();const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.addInitScript(()=>{
   const cp=CanvasRenderingContext2D.prototype,table=new WeakMap();window.__gratingWorth=table;
   const main=c=>c.dataset.testid==='sf-canvas';
   for(const k of ['clearRect','fillRect']){const old=cp[k];cp[k]=function(x,y,w,h){const c=this.canvas,m=this.getTransform();if(main(c)&&x===0&&y===0&&w*m.a>=c.width-2&&h*m.d>=c.height-2)table.set(c,{raster:0,labels:[]});return old.apply(this,arguments);};}
   const di=cp.drawImage;cp.drawImage=function(image,...a){const q=table.get(this.canvas);if(q&&image instanceof HTMLCanvasElement&&image.width>=30&&image.height>=30&&a.length===4)q.raster++;
     return di.call(this,image,...a);};
   const tx=cp.fillText;cp.fillText=function(s,x,y){const q=table.get(this.canvas);if(q)q.labels.push({s,x,y});return tx.apply(this,arguments);};
 });
 const p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',x=>report.errors.push(x.message));p.on('request',x=>{if(/^https?:/.test(x.url()))report.outbound.push(x.url());});
 try{
  await p.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  const list=tid(p,'sf-o01-presets');await list.waitFor();assert.equal(await list.inputValue(),'grating-rational-missing');
  for(const id of ['grating-rational-missing','grating-single-slit','grating-overlap-invalid']){
   if(await list.inputValue()!==id)await list.selectOption(id);await wait(p);await set(p);
   const s=await photo(p,id);
   assert.equal(await p.getByRole('button',{name:'运行',exact:true}).isDisabled(),true);
   assert.equal(await p.getByRole('button',{name:'单步',exact:true}).isDisabled(),true);
   if(id==='grating-overlap-invalid'){assert.equal(s.gratingValid,0);assert.equal(s.slitWidthMicron,8);assert.equal(s.gratingPitchMicron,4);}
   if(id==='grating-single-slit')assert.equal(s.slitCountN,1);
  }
  await p.reload({waitUntil:'domcontentloaded'});await list.waitFor();assert.equal(await list.inputValue(),'grating-rational-missing');await wait(p);
  await set(p);await photo(p,'rational-stock-reload');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.outbound,[]);
 }catch(e){report.red.push({fail:String(e.stack??e)});await p.screenshot({path:path.join(out,'first-actual-file-hold.png')}).catch(()=>{});throw e;}finally{await ctx.close();}
 report.status='ACTUAL_FILE_RATIONAL_SINGLE_AND_INVALID_PASS';
}catch(e){report.status='HOLD';report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
