import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const STOCK='transverse-slope-rule',MODEL='wave-vibration-coupling';
const OUT=path.resolve('artifacts/v4-w01-luna-a-slope-file-ink'),DIR=path.resolve('artifacts/w01-r1');
const oldFile=path.join(DIR,'w01-slope-user-json.html'),preset=path.join(DIR,'w01-user-export-preset.json'),newFile=path.join(OUT,'w01-slope-file-text-lanes.html');
const oldFileSha='3cb9c9242ff19d65174eb6358f9b53d8c79a1044b07c83ef3cff8ad675680b50',presetSha='5d8b0f135f4d734d5c37b7bf8f40f3c9250138a3094577abd4c00ae410310aa2';
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const keys=['-4','-3','-2','-1','0','1','2','3','4','0.60','-0.60'];
const report={phase:'preflight',source:git('rev-parse','HEAD'),diagram:git('rev-parse','HEAD:simulations/wave-vibration-coupling/diagram.ts'),model:MODEL,preset:STOCK,clippedOriginal:[47415516675,15885160862],runs:{},native:{}};
const near=(a,b,id,e=2e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,id+': '+JSON.stringify({a,b,e}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const wait=(p,t,f)=>p.waitForFunction(({t,f})=>{const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveRendered||'null');return s?.mode==='transverse'&&Math.abs(s.t-t)<1e-10&&Math.abs(s.frequency-f)<1e-10;},{t,f});
fs.mkdirSync(OUT,{recursive:true});let browser;

async function shot(p,n){
 const b=await p.screenshot({path:path.join(OUT,n),timeout:12000});
 assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[1280,800]);report.native[n]=sha(b);
}
async function instrument(p){
 await p.addInitScript(keys=>{
  const C=CanvasRenderingContext2D.prototype,old={},paths=new WeakMap();
  for(const k of ['beginPath','moveTo','lineTo','stroke','fillText'])old[k]=C[k];
  const isSF=c=>c.canvas.dataset.testid==='sf-canvas';
  const data={glyphs:{},paths:{},inputs:[]};window._w01Ink=data;
  C.beginPath=function(){if(isSF(this))paths.set(this,[]);return old.beginPath.call(this);};
  for(const k of ['moveTo','lineTo'])C[k]=function(x,y,...arg){
   if(isSF(this)){const q=paths.get(this);if(q)q.push([x,y]);}
   return old[k].call(this,x,y,...arg);
  };
  C.stroke=function(...a){
   if(isSF(this)){
    const q=paths.get(this);
    if(q?.length>=300&&['#67e8f9','#fbbf24'].includes(this.strokeStyle)){
     data.paths[this.strokeStyle]={points:q,dash:this.getLineDash(),width:this.lineWidth};
    }
   }
   return old.stroke.call(this,...a);
  };
  C.fillText=function(q,x,y,...a){
   if(isSF(this)&&keys.includes(String(q))){
    const m=this.measureText(q),T=this.getTransform(),p=T.transformPoint({x,y}),k=Math.hypot(T.a,T.b);
    data.glyphs[q]={l:p.x-m.actualBoundingBoxLeft*k,r:p.x+m.actualBoundingBoxRight*k,
      t:p.y-m.actualBoundingBoxAscent*k,b:p.y+m.actualBoundingBoxDescent*k,x:p.x,y:p.y,font:this.font,color:this.fillStyle};
   }
   return old.fillText.call(this,q,x,y,...a);
  };
  for(const k of ['click','keydown','input','change'])document.addEventListener(k,e=>{
   const n=e.target?.closest?.('button,input');
   if(n)data.inputs.push({kind:k,id:n.dataset.testid,text:n.textContent.trim().slice(0,36),key:e.key,trusted:e.isTrusted,value:n.value});
  },true);
 },keys);
}
async function witness(name,file){
 const r=report.runs[name]={errors:[],outside:[]},ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(11000);
 await instrument(p);
 await p.route(/^https?:/,x=>{r.outside.push(x.request().url());return x.abort();});
 p.on('pageerror',e=>r.errors.push(e.message));
 const read=()=>p.getByTestId('sf-canvas').evaluate(c=>{
  const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let s='';for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));
  return {dimensions:[c.width,c.height],canvasHost:[c.dataset.testid,c.ownerDocument.location.protocol],
    view:JSON.parse(c.dataset.waveView),state:JSON.parse(c.dataset.waveRendered),glyphs:window._w01Ink.glyphs,
    curves:window._w01Ink.paths,buffer:btoa(s)};
 });
 const keep=(tag,x)=>{
  const {buffer,curves,...other}=x;r[tag]={...other,backingSha:sha(Buffer.from(buffer,'base64')),
    curvesSHA:sha(JSON.stringify(curves)),points:Object.fromEntries(Object.entries(curves).map(([k,v])=>[k,v.points.length]))};
  assert.deepEqual(x.canvasHost,['sf-canvas','file:']);assert.equal(x.curves['#67e8f9'].points.length,401);
  assert.equal(x.curves['#fbbf24'].points.length,321);assert.equal(Object.keys(x.glyphs).length,keys.length);
 };
 try{
  await p.goto(pathToFileURL(file).href);assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
  await wait(p,0,.8);await settle(p);
  const stock=await read();keep('stock',stock);
  if(name==='new')await shot(p,'w01-file-stock-after-original.png');
  else await shot(p,'w01-file-stock-before-original.png');
  const slider=p.getByTestId('sf-param-frequency');await slider.focus();await slider.press('ArrowRight');
  assert.equal(await slider.inputValue(),'0.9');await wait(p,0,.9);await settle(p);
  const changed=await read();keep('changedFrequency',changed);
  // One model-local negative, no browser matrices or repeated waveform replay.
  if(name==='new'){
   await shot(p,'w01-file-custom-frequency-negative-original.png');
   await p.getByTestId('sf-preset-list').locator('button[data-preset-id="'+STOCK+'"]').click();
   await wait(p,0,.8);await p.getByRole('button',{name:'单步',exact:true}).click();await wait(p,1/60,.8);await settle(p);
   const phase=await read();keep('firstPhase',phase);
   const a=phase.state,w=2*Math.PI*.8,angle=w*a.t-2*Math.PI/2.4*1.5;
   near(a.probeY,.6*Math.sin(angle),'real phase y');near(a.probeVy,.6*w*Math.cos(angle),'real phase velocity');
   near(a.historyLast.x,1/60,'real attached history endpoint');
   assert.deepEqual(phase.glyphs,stock.glyphs,'fixed physical slots do not jump at first new phase');
  }
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
  r.trusted=(await p.evaluate(()=>window._w01Ink.inputs)).filter(q=>q.trusted);
  assert.ok(r.trusted.some(x=>x.id==='sf-param-frequency'&&x.kind==='keydown'&&x.key==='ArrowRight'));
  return {stock,changed};
 }catch(e){
   r.error=String(e.stack||e);try{await shot(p,'w01-file-'+name+'-first-unexpected.png');}catch{}throw e;
 }finally{await ctx.close();}
}
function imageDiff(a,b){
 const X=Buffer.from(a.buffer,'base64'),Y=Buffer.from(b.buffer,'base64'),[w,h]=a.dimensions;
 assert.deepEqual(a.dimensions,b.dimensions);assert.equal(X.length,w*h*4);assert.equal(Y.length,X.length);
 const box=[...Object.values(a.glyphs),...Object.values(b.glyphs)];
 let n=0,others=0,roi=[w,h,-1,-1],bad=[];
 for(let i=0;i<X.length;i+=4)if(X[i]!==Y[i]||X[i+1]!==Y[i+1]||X[i+2]!==Y[i+2]||X[i+3]!==Y[i+3]){
  const j=i/4,x=j%w,y=Math.floor(j/w);n++;roi=[Math.min(roi[0],x),Math.min(roi[1],y),Math.max(roi[2],x),Math.max(roi[3],y)];
  if(!box.some(b=>x>=b.l-2&&x<=b.r+2&&y>=b.t-2&&y<=b.b+2)){
   others++;if(bad.length<10)bad.push([x,y]);
  }
 }
 return {n,others,roi,bad};
}
try{
 assert.equal(sha(fs.readFileSync(oldFile)),oldFileSha);
 assert.equal(sha(fs.readFileSync(preset)),presetSha);
 for(const [f,h] of [
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','3a8df5f895209e2e7da85d040cbf241dbacaa0a3'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['simulations/wave-vibration-coupling/engine.ts','537f61863b659607af66596db356bd36d2f29bea'],
  ['simulations/wave-vibration-coupling/plugin.ts','96be2d7595e652ed2a87797978d36b07b7f5046c']
 ])assert.equal(git('rev-parse','HEAD:'+f),h,f);
 execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',STOCK,'--preset-file',preset,'--out',newFile],{stdio:'inherit',timeout:120000});
 report.html={before:oldFileSha,input:presetSha,after:sha(fs.readFileSync(newFile)),size:fs.statSync(newFile).size};
 browser=await launchBrowser();report.browser=browser.version();
 report.phase='actual stock and one changed-frequency negative in each file';
 const results=await Promise.allSettled([witness('old',oldFile),witness('new',newFile)]);
 for(const x of results)if(x.status==='rejected')throw x.reason;
 const [a,b]=results.map(x=>x.value);
 report.phase='exact phase / identical physics and backing movement limited to natural text lanes';
 assert.deepEqual(a.stock.state,b.stock.state);assert.deepEqual(a.stock.view,b.stock.view);
 assert.deepEqual(a.stock.curves,b.stock.curves);
 assert.deepEqual(a.changed,b.changed,'real changed configuration is a strict byte-for-byte negative');
 report.rgb=imageDiff(a.stock,b.stock);
 assert.ok(report.rgb.n>0&&report.rgb.others===0,'raw file changes must be restricted to the eleven actual glyph unions');
 const {glyphs:g,view:v}=b.stock,ppm=.24*Math.min(v.width,v.height)*v.scale;
 const bottom=v.height*.5+v.offsetY+.6*ppm,caption=v.height*.5+v.offsetY+1.06*ppm,L=v.width*.45+v.offsetX-4*ppm;
 report.clearances={
  crest:Math.min(...keys.slice(0,9).map(k=>g[k].t-bottom)),
  yCaption:Math.min(...keys.slice(0,9).map(k=>caption-g[k].b)),
  left:Math.min(...keys.slice(9).map(k=>L-g[k].r))
 };
 assert.ok(Object.values(report.clearances).every(x=>x>=7),'fixed label margins around both true diagrams');
 assert.equal(new Set(keys.slice(0,9).map(k=>g[k].y)).size,1);
 assert.ok(keys.every(k=>g[k].font===a.stock.glyphs[k].font));
 report.status='FILE_REAL_INK_SCOPE_ONLY_PASS';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);console.error(report.error);process.exitCode=1;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));await browser?.close();}
