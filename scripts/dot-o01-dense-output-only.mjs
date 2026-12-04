
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const r=path.resolve('artifacts/o01-dense-output-only'),model='optics-wave-interference',lesson='newton-dense-outer-rings';
const scope=process.env.PHYSFORGE_O01_SCOPE??'web', offline=scope==='file';
const H=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const result={source,scope,model,lesson,observed:[],fail:[],request:[],errors:[],status:'PENDING'};
const t=(p,k)=>p.getByTestId(k),cv=offline?'sf-canvas':'simulation-canvas';
const near=(a,b,e,m)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,m+': '+a+' vs '+b);
fs.mkdirSync(r,{recursive:true});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const pick=p=>t(p,offline?'sf-o01-presets':'preset-select');
const current=p=>t(p,cv).evaluate(e=>JSON.parse(e.dataset.waveOpticsRendered||'null'));
const ready=(p,w,phase)=>p.waitForFunction(({cv,w,phase})=>{
 const d=JSON.parse(document.querySelector('[data-testid="'+cv+'"]')?.dataset.waveOpticsRendered??'null');
 return d?.mode==='newtons-rings'&&d.wavelengthNm===w&&d.halfWaveLoss===phase&&d.t===0&&d.outerTime===0;
},{cv,w,phase});
const shot=async(p,k)=>{const f=k+'.png',b=await p.screenshot({path:path.join(r,f)});return {file:f,sha256:H(b),bytes:b.length};};
function oracle(s){
 assert.equal(s.mode,'newtons-rings');assert.equal(s.t,0);assert.equal(s.outerTime,0);
 assert.equal(s.lensRadiusR,.5);assert.equal(s.refractiveIndexN2,1.8);
 assert.equal(s.centerIntensity,s.halfWaveLoss?0:1);
 const h=s.wavelengthNm*1e-9/((s.halfWaveLoss?2:4)*s.refractiveIndexN2),r=1e3*Math.sqrt(2*s.lensRadiusR*h-h*h);
 near(s.newtonFirstDarkMm,r,1e-9,'actual first positive dark annulus');
 return {r,h,paraxial:r/(1e3*Math.sqrt(2*s.lensRadiusR*h)),normalization:"unit reflected-center ideal intensity; static across phase parameter edits"};
}
const phaseControl=p=>p.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});
async function actual(p,w,phase,name){
 await ready(p,w,phase);await settle(p);
 const s=await current(p),a=oracle(s);
 const pi=phase?'\\pi':'0';
 const formulas=await p.locator('annotation[encoding="application/x-tex"]').allTextContents();
 const canvas=await t(p,cv).evaluate(async d=>{
   const raw=d.getContext('2d').getImageData(0,0,d.width,d.height).data;
   const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
   return {sha,backing:[d.width,d.height],t:JSON.parse(d.dataset.waveOpticsRendered).t,axisTicks:window.__denseTickInk?.get(d)??[]};
 });
 const image=await shot(p,name);result.observed.push({s,a,formulas,canvas,image});
 assert.ok(formulas.some(e=>/r_/.test(e)),'actual displayed Newton formula');
 const ticks=canvas.axisTicks;assert.deepEqual(ticks.map(x=>x.t),['-5.0','-2.5','0.0','2.5','5.0']);
 assert.ok(Math.max(...ticks.map(x=>x.y))-Math.min(...ticks.map(x=>x.y))<=.6,'physical profile ticks share one visible reading row: '+JSON.stringify(ticks));
 if(formulas.some(f=>f.includes('\\delta=')))assert.ok(formulas.some(f=>f.includes('\\delta='+pi)));
 return result.observed.at(-1);
}
let browser,server,origin,p;
try{
 if(!offline){const local=await startDistServer();server=local.server;origin=local.origin;}
 browser=await launchBrowser();const ctx=await browser.newContext({viewport:{width:1280,height:800},offline,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 await ctx.addInitScript(()=>{
  window.__denseChanges=[];
  const cp=CanvasRenderingContext2D.prototype,ink=new WeakMap();window.__denseTickInk=ink;
  for(const k of ['clearRect','fillRect']){const prev=cp[k];cp[k]=function(x,y,w,h){
   const c=this.canvas,a=this.getTransform();if(['simulation-canvas','sf-canvas'].includes(c.dataset.testid)&&x===0&&y===0&&w*a.a>=c.width-2&&h*a.d>=c.height-2)ink.set(c,[]);
   return prev.apply(this,arguments);
  };}
  const draw=cp.fillText;cp.fillText=function(t,x,y){
    const c=this.canvas;if(['simulation-canvas','sf-canvas'].includes(c.dataset.testid)&&/^[−-]?(?:5\.0|2\.5|0\.0)$/.test(String(t))){
     const a=this.getTransform(),q=ink.get(c)??[];q.push({t:t.replace('−','-'),x:a.a*x+a.e,y:a.d*y+a.f});ink.set(c,q);}
    return draw.apply(this,arguments);
  };
  for(const k of ['change','input'])document.addEventListener(k,e=>{
   if(e.target instanceof HTMLInputElement)window.__denseChanges.push({k,id:e.target.id,kind:e.target.type,value:e.target.type==='checkbox'?e.target.checked:e.target.value,trusted:e.isTrusted});
  },true);
 });
 p=await ctx.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>result.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url())&&(offline||!x.url().startsWith(origin+'/')))result.request.push(x.url());});
 if(offline){
  const f=path.join(r,model+'.html'),b=fs.readFileSync(f);result.file={sha:H(b),bytes:b.length};
  await p.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
 }else{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
 }
 await pick(p).waitFor();if(await pick(p).inputValue()!==lesson)await pick(p).selectOption(lesson);
 const seal=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));result.seal=seal;
 assert.equal(seal.harness,'4ce16943f97bc672bca3c19c6776edff1dd8976f');assert.equal(String(seal.run),'47447690440');
 const read=async()=>{await settle(p);const s=await current(p);oracle(s);
 const sha=await t(p,cv).evaluate(async d=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',d.getContext('2d').getImageData(0,0,d.width,d.height).data))].map(q=>q.toString(16).padStart(2,'0')).join(''));
 return {s,sha};};
 const pane=t(p,'right-control-panel');const more=pane.locator('summary').filter({hasText:'更多参数与图层'});await more.click();
 const base=await read();result.layers=[];
 for(const [name,id] of [['装置剖面 / 开口几何（薄膜厚度夸大）','apparatus'],['波长示意色 · 归一化干涉/衍射图样','fringes'],['中心截面归一化光强 I/I₀','intensity']]){
  const k=pane.getByRole('checkbox',{name,exact:true});await k.uncheck();const changed=await read();
  assert.deepEqual(changed.s,base.s);assert.notEqual(changed.sha,base.sha);
  const f=await shot(p,id+'-native-off');await k.check();const restore=await read();assert.deepEqual(restore,base);
  result.layers.push({name,base,changed,restore,image:f});
 }
 await more.click();await t(p,'btn-export-studio').click();const box=t(p,'svg-preview-box');await box.locator('svg').waitFor();
 const dl=p.waitForEvent('download');await t(p,'btn-download-svg').click();
 const fname='actual-dense-stock-original.svg';await (await dl).saveAs(path.join(r,fname));const raw=fs.readFileSync(path.join(r,fname));
 const svg=await box.locator('svg').evaluate(d=>({viewBox:d.getAttribute('viewBox'),texts:[...d.querySelectorAll('text')].map(x=>x.textContent),
   primitives:[...d.children].reduce((a,x)=>(a[x.localName]=(a[x.localName]??0)+1,a),{}),foreign:d.querySelectorAll('image,foreignObject,script').length}));
 result.svg={filename:fname,sha:H(raw),bytes:raw.length,...svg,original:await shot(p,'actual-dense-native-print')};
 assert.ok(svg.foreign===0&&svg.texts.some(x=>x.includes('接触点'))&&raw.length>=1000);
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.request,[]);
 result.status='EXACT_DENSE_LAYER_RESTORE_AND_NATIVE_SVG_WITNESS';
}catch(e){result.fail.push(String(e.stack??e));process.exitCode=1;if(p)await shot(p,'first-real-hold').catch(()=>null);}
finally{await browser?.close();if(server)await new Promise(x=>server.close(x));fs.writeFileSync(path.join(r,'report.json'),JSON.stringify(result,null,2)+'\n');}
