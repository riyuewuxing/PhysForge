import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='c394c32d7ee6a5edea87a7bdf261e6344118502e';

const model='optics-wave-interference',preset='newtons-rings-standard',out=process.env.PHYSFORGE_O01_RAIL_OUT||'artifacts/o01-newton-stock-story-rail';
const target={mode:'newtons-rings',wavelengthNm:589,lensRadiusR:2,refractiveIndexN2:1,halfWaveLoss:true};
const phaseLabel='两反射束相对相移 π';
const r={base,model,preset,status:'NOT_RUN',images:[],phases:{},failures:[],errors:[],consoleErrors:[],external:[],control:{},formula:{},svg:{}};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
function verify(){
 const root='apps/web/dist';
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
  const f=dir+'/'+e.name;return e.isDirectory()?walk(f):[[f.slice(root.length+1),d(fs.readFileSync(f))]];
 });
 r.source=git('rev-parse','HEAD');
 if(process.env.GITHUB_SHA)assert.equal(r.source,process.env.GITHUB_SHA);
 r.indexSha256=d(fs.readFileSync(root+'/index.html'));r.distSha256=d(JSON.stringify(walk(root)));
}
function instrument(){
  const id='simulation-canvas',root=()=>document.querySelector('[data-testid="simulation-canvas"]'),f=new WeakMap(),p=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText,beginPath,moveTo,lineTo,stroke,arc,drawImage}=p,events=[];
  const pt=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{const a=pt(m,x,y),b=pt(m,x+w,y+h);return {left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};};
  p.fillRect=function(x,y,w,h){if(this.canvas?.dataset?.testid===id&&x===0&&y===0){const m=this.getTransform();if(Math.abs(w*m.a-this.canvas.width)<2&&Math.abs(h*m.d-this.canvas.height)<2)f.set(this.canvas,{labels:[],arcs:[],raster:null,rail:null,n:0});}return fillRect.apply(this,arguments);};
  p.fillText=function(t,x,y){const g=f.get(this.canvas);if(g){const m=this.getTransform(),k=this.measureText(t);
    g.labels.push({text:String(t),anchor:pt(m,x,y),ink:box(m,x-k.actualBoundingBoxLeft,y-k.actualBoundingBoxAscent,k.actualBoundingBoxLeft+k.actualBoundingBoxRight,k.actualBoundingBoxAscent+k.actualBoundingBoxDescent)});}
    return fillText.apply(this,arguments);};
  p.beginPath=function(){const g=f.get(this.canvas);if(g){g.n=0;g.start=null;g.end=null;}return beginPath.apply(this,arguments);};
  p.moveTo=function(x,y){const g=f.get(this.canvas);if(g){g.start=[x,y];g.n++;}return moveTo.apply(this,arguments);};
  p.lineTo=function(x,y){const g=f.get(this.canvas);if(g){g.end=[x,y];g.n++;}return lineTo.apply(this,arguments);};
  p.stroke=function(){
    const g=f.get(this.canvas);if(g?.n===2&&g.start&&g.end&&Math.abs(this.lineWidth-2)<.001&&['#fbbf24','#92400e'].includes(this.strokeStyle)&&
      Math.abs(g.start[1]-g.end[1])<.001&&Math.abs(g.end[0]-g.start[0])>40){const m=this.getTransform();g.rail={a:pt(m,...g.start),b:pt(m,...g.end)};}
    return stroke.apply(this,arguments);
  };
  p.arc=function(x,y,rad,a,b){const g=f.get(this.canvas);if(g&&rad>=5&&rad<=15&&a===0&&b>6.2)g.arcs.push({...pt(this.getTransform(),x,y),rad});return arc.apply(this,arguments);};
  p.drawImage=function(s,...a){const g=f.get(this.canvas);if(g&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32)g.raster={source:s,coords:box(this.getTransform(),...a)};return drawImage.call(this,s,...a);};
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','wheel'])
    document.addEventListener(type,e=>{if(e.target?.dataset?.testid!==id||(type==='pointermove'&&!(e.buttons&1)))return;
      events.push({type,x:e.clientX,y:e.clientY,buttons:e.buttons,trust:e.isTrusted,capture:'pointerId'in e&&e.target.hasPointerCapture(e.pointerId)});},true);
  window.__zeroF={events,async read(){
    const c=root(),g=c&&f.get(c);if(!g)return null;
    const v=c.getBoundingClientRect(),sx=v.width/c.width,sy=v.height/c.height,pt=q=>({x:q.x*sx,y:q.y*sy});
    const box=q=>({left:q.left*sx,right:q.right*sx,top:q.top*sy,bottom:q.bottom*sy});
    const hex=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),s=>s.toString(16).padStart(2,'0')).join('');
    const st=JSON.parse(c.dataset.waveOpticsRendered||'null');
    const raw=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const raster=g.raster?.source;const input=raster?.getContext('2d').getImageData(0,0,raster.width,raster.height).data;
    const [canvasSha,rasterSha]=await Promise.all([hex(raw),input?hex(input):null]);
    const chrome={};
    for(const key of ['fullscreen-title','story-hud','fullscreen-controls']){
      const e=document.querySelector('[data-testid="'+key+'"]');if(!e?.getClientRects().length)continue;
      chrome[key]=[...e.children].map(v=>{const q=v.getBoundingClientRect();return {left:q.left-v0().left,right:q.right-v0().left,top:q.top-v0().top,bottom:q.bottom-v0().top};});
    }
    function v0(){return v;}
    return {state:st,canvasSha,rasterSha,viewport:{x:v.left,y:v.top,w:v.width,h:v.height,backing:[c.width,c.height]},chrome,
      raster:g.raster?box(g.raster.coords):null,rail:g.rail?{a:pt(g.rail.a),b:pt(g.rail.b)}:null,arcs:g.arcs.map(pt),
      labels:g.labels.map(l=>({text:l.text,anchor:pt(l.anchor),ink:box(l.ink)}))};
  }};
}
const read=p=>p.evaluate(()=>window.__zeroF.read());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const away=p=>p.mouse.move(2,2);
const pick=p=>p.getByTestId('preset-select');
async function state(p,e=target){
  await p.waitForFunction(expected=>{const f=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.waveOpticsRendered||'null');
    return f?.t===0&&f?.outerTime===0&&Object.entries(expected).every(([k,v])=>f[k]===v);},e,{timeout:9000});
}
async function readAfter(p,e=target){await state(p,e);await settle(p);return read(p);}
async function picture(p,n,locator){
  const file=n+'.png',o={path:path.join(out,file)},q=locator?await locator.screenshot(o):await p.screenshot(o);
  r.images.push({file,bytes:q.length,sha256:d(q),source:locator?'native locator crop':'native viewport original'});return file;
}
async function hold(p,x,y){assert.ok(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',[x,y]),'gesture must target real canvas');}
async function full(p,on){
  await p.getByTestId(on?'btn-fullscreen-speech':'btn-exit-fullscreen-speech').click();
  await p.getByTestId(on?'btn-exit-fullscreen-speech':'btn-fullscreen-speech').waitFor({state:'visible'});await settle(p);
}


let browser,server,p;
try {
 verify();const run=await startDistServer();server=run.server;browser=await launchBrowser();
 p=await browser.newPage({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 p.setDefaultTimeout(12000);p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(run.origin+'/'))r.external.push(q.url());});
 await p.addInitScript(instrument);await p.goto(run.origin+'/PhysForge/?model='+model);
 await pick(p).selectOption(preset);await state(p);
 await full(p,true);await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
 await hud.getByRole('button',{name:/第 3 镜：牛顿环/}).click();await state(p);
 const before=await readAfter(p);assert.ok(before.rail&&before.raster&&before.rasterSha);
 const {a,b}=before.rail,x=before.viewport.x+a.x+(b.x-a.x)*(589-400)/300,y=before.viewport.y+a.y,x2=before.viewport.x+a.x+(b.x-a.x)*(530-400)/300;
 r.picBefore=await picture(p,'exact-stock-story-before-trusted-wavelength');
 r.before={rail:before.rail,raster:before.raster,state:before.state,sha:before.rasterSha};
 await p.evaluate(()=>{window.__railTrust=[];for(const k of ['pointerdown','pointerup','gotpointercapture'])document.addEventListener(k,e=>{if(e.target.closest?.('[data-testid="simulation-canvas"]'))window.__railTrust.push({type:k,isTrusted:e.isTrusted});},true);});
 await p.mouse.move(x,y);await p.mouse.down();try {await p.mouse.move(x2,y,{steps:12});}finally {await p.mouse.up();}
 await p.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"]'),s=c&&JSON.parse(c.dataset.waveOpticsRendered||'null');return s&&s.wavelengthNm===530&&s.t===0&&s.outerTime===0;});
 const after=await readAfter(p,{...target,wavelengthNm:530});
 r.after={rail:after.rail,raster:after.raster,state:after.state,sha:after.rasterSha};
 r.events=await p.evaluate(()=>window.__railTrust);
 assert.ok(r.events.some(x=>x.type==='pointerdown'&&x.isTrusted)&&r.events.some(x=>x.type==='pointerup'&&x.isTrusted),JSON.stringify(r.events));
 assert.deepEqual(after.rail,before.rail);assert.deepEqual(after.raster,before.raster);
 assert.notEqual(before.rasterSha,after.rasterSha);assert.equal(after.state.centerIntensity,0);
 const H=530e-9/2,oracle=1000*Math.sqrt(H*(4-H));
 assert.ok(Math.abs(after.state.newtonFirstDarkMm-oracle)<1e-7);
 await p.waitForFunction(v=>document.querySelector('[data-readout-id="wave-optics-eq"] annotation')?.textContent?.includes(v),oracle.toFixed(5));
 const tickList=after.labels.filter(x=>/^(?:-5\.0|-2\.5|0\.0|2\.5|5\.0)$/.test(x.text));
 const axis=after.labels.find(x=>x.text.includes('径向截面 / mm'));
 const hover=after.labels.find(x=>x.text==='λ=530nm');
 assert.equal(tickList.length,5);assert.equal(new Set(tickList.map(x=>x.anchor.y)).size,1);
 assert.ok(axis&&hover&&axis.ink.left>hover.ink.right+6);
 r.after.ink={ticks:tickList,axis,hover};
 r.picAfter=await picture(p,'actual-530-nm-story-stays-framed');
 await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'detached'});await full(p,false);
 await p.getByText('更多参数与图层',{exact:false}).first().click();
 const layer=p.getByRole('checkbox',{name:'波长示意色 · 归一化干涉/衍射图样',exact:true});
 const control=await layer.count()?layer:p.getByRole('checkbox',{name:/干涉.*图样|明暗.*条纹/}).first();
 // Record actual layer coverage only if the UI exposes the current canvas layer toggle.
 if(await control.count()){
   const original=await readAfter(p,{...target,wavelengthNm:530});await control.uncheck();await settle(p);const removed=await read(p);
   await control.check();await settle(p);const restored=await read(p);
   assert.ok(original.raster&&removed.raster===null&&restored.raster);
   assert.equal(restored.rasterSha,original.rasterSha);assert.deepEqual(restored.state,original.state);
   r.layer='TRUE_TOGGLE_AND_RESTORE';
 }else throw new Error('actual optics layer locator missing');
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);
 r.status='PASS_ACTUAL_TRUSTED_NEWTON_STORY_WAVELENGTH';
} catch(e) {r.status='HOLD_RETAINED';r.failures.push(String(e.stack??e));try {await picture(p,'retained-native-hold');}catch{}}
finally {fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2));await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
if(r.status==='HOLD_RETAINED')process.exitCode=1;
