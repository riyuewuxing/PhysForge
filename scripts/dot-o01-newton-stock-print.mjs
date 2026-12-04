import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='c394c32d7ee6a5edea87a7bdf261e6344118502e';

const model='optics-wave-interference',preset='newtons-rings-standard',out=process.env.PHYSFORGE_O01_RAIL_OUT||'artifacts/o01-newton-stock-print';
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

const presets=[{id:'newtons-rings-standard',phase:true,center:0},{id:'newton-bright-center',phase:false,center:1}];
r.print=[];
let browser,server;
try {
 verify();const local=await startDistServer();server=local.server;browser=await launchBrowser();r.browser=browser.version();
 const p=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 p.setDefaultTimeout(9000);p.on('pageerror',e=>r.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')r.consoleErrors.push(m.text());});
 p.on('request',x=>{if(/^https?:/.test(x.url())&&!x.url().startsWith(local.origin+'/'))r.external.push(x.url());});
 await p.addInitScript(instrument);await p.goto(local.origin+'/PhysForge/?model='+model);
 for(const c of presets){
  await pick(p).selectOption(c.id);
  const q=await readAfter(p,{...target,halfWaveLoss:c.phase});assert.equal(q.state.centerIntensity,c.center);
  await p.getByTestId('btn-export-studio').click();
  const box=p.getByTestId('svg-preview-box');await box.locator('svg').waitFor();
  const dl=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
  const file=c.id+'.svg';const here=path.join(out,file);await (await dl).saveAs(here);
  const buf=fs.readFileSync(here);
  const dom=await p.evaluate(xml=>{
   const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
   const p=Array.from(svg.querySelectorAll('polyline')).map(el=>(el.getAttribute('points')??'').trim().split(/\s+/).filter(Boolean).map(piece=>piece.split(',').map(Number)));
   return {view:svg.getAttribute('viewBox'),labels:Array.from(svg.querySelectorAll('text'),x=>x.textContent),fonts:Array.from(svg.querySelectorAll('text'),x=>Number(x.getAttribute('font-size'))),curve:p[0],shapePoints:p.slice(1).map(x=>x.length)};
  },buf.toString('utf8'));
  const baseline=fs.readFileSync(path.join('retained-o01-newton-worksheets',file),'utf8');
  const changed=buf.toString('utf8');assert.equal(changed.replace(/font-size="(?:24|28)"/g,'font-size="12"'),baseline);
  assert.equal(dom.fonts.length,12);assert.deepEqual([...new Set(dom.fonts)].sort((a,b)=>a-b),[24,28]);
  const details={id:c.id,file,sha256:d(buf),state:q.state,view:dom.view,labels:dom.labels,fonts:dom.fonts,baselineSHA:d(baseline),fontOnly:true,points:dom.curve?.length,shapePoints:dom.shapePoints};
  assert.ok(dom.view&&dom.curve?.length>=1000&&dom.curve.every(x=>x.length===2&&x.every(Number.isFinite)));
  const center=dom.curve[(dom.curve.length-1)/2],edge=dom.curve[0];
  assert.ok(center&&edge);
  // Recover normalized intensity from the actual axes, not the renderer's curve generation.
  const axes=await p.evaluate(xml=>Array.from(new DOMParser().parseFromString(xml,'image/svg+xml').documentElement.querySelectorAll('line')).filter(el=>!el.closest('defs')).slice(0,2).map(n=>['x1','y1','x2','y2'].map(k=>Number(n.getAttribute(k)))),buf.toString('utf8'));
  const [x0,y0,x1]=axes[0], peak=axes[1][3];assert.ok(x1>x0&&y0>peak);
  const normalization=(y0-center[1])/(y0-peak);assert.ok(Math.abs(normalization-c.center)<.002);
  assert.ok(Math.abs(center[0]-(x0+x1)/2)<.015);
  details.normalizedPrintCenter=normalization;details.axes=axes;details.preview=await picture(p,'svg-'+c.id,box);
  r.print.push(details);
  // Reset UI chrome using a fresh navigation, not a render shim.
  await p.goto(local.origin+'/PhysForge/?model='+model);
 }
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
 r.status='PASS_REAL_SVG_NEWTON_PROFILE_BOTH_PHASES';
} catch(e){r.status='HOLD_RETAINED';r.failures.push(String(e.stack??e));}
finally {fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2));await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
if(r.status==='HOLD_RETAINED')process.exitCode=1;
