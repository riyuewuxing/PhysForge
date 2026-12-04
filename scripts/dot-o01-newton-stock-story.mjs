import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='c394c32d7ee6a5edea87a7bdf261e6344118502e';

const model='optics-wave-interference',preset='newtons-rings-standard',out=process.env.PHYSFORGE_O01_RAIL_OUT||'artifacts/o01-newton-stock-story';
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

const cases=[{nth:3,phase:true,center:0,id:'newtons-rings-standard'},{nth:7,phase:false,center:1,id:'newton-bright-center'}];
r.views=[];
let browser,server;
try {
 verify();const local=await startDistServer();server=local.server;browser=await launchBrowser();r.browser=browser.version();
 for(const [w,h] of [[1024,576],[1280,720]]) {
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>r.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')r.consoleErrors.push(m.text());});
  page.on('request',x=>{if(/^https?:/.test(x.url())&&!x.url().startsWith(local.origin+'/'))r.external.push(x.url());});
  let row={w,h,scenes:[]};r.views.push(row);
  try {
   await page.addInitScript(instrument);await page.goto(local.origin+'/PhysForge/?model='+model);
   await pick(page).selectOption('air-wedge-flat-fringes');await state(page,{mode:'thin-film-wedge',wedgeAngleDeg:.012});
   await full(page,true);await page.getByTestId('btn-toggle-story').click();
   const hud=page.getByTestId('story-hud');await hud.waitFor({state:'visible'});
   for(const c of cases) {
    const shot={id:c.id};row.scenes.push(shot);
    await hud.getByRole('button',{name:new RegExp('第 '+c.nth+' 镜：牛顿环')}).click();
    assert.equal(await page.getByTestId('story-progress').innerText(),c.nth+'/11');
    const x=await readAfter(page,{...target,halfWaveLoss:c.phase});
    assert.ok(x&&x.raster,'expected true adapted Newton annulus paint');
    const t=c.phase?589e-9/2:589e-9/4;
    const theory=1000*Math.sqrt(t*(4-t));
    assert.ok(Math.abs(x.state.newtonFirstDarkMm-theory)<1e-7,JSON.stringify({theory,state:x.state}));
    assert.ok(Math.abs(x.state.centerIntensity-c.center)<1e-10);
    const co=page.getByTestId('fullscreen-controls');
    assert.ok(await co.getByTestId('btn-play-pause').isDisabled());
    const live=page.getByTestId('fullscreen-formula').getByTestId('live-formula-newton-ring-spacing');await live.waitFor();
    shot.math=await page.getByTestId('fullscreen-formula').locator('[data-readout-id="wave-optics-eq"] annotation').textContent();
    shot.theory=theory;shot.state=x.state;shot.raster=x.raster;shot.viewport=x.viewport;shot.chrome=x.chrome;shot.labels=x.labels;
    shot.file=await picture(page,w+'-story-'+c.id);
    const bounds=x.chrome['fullscreen-title']??[];
    shot.actualTitleIntersections=x.labels.flatMap(a=>bounds.filter(b=>Math.min(b.right,a.ink.right)-Math.max(b.left,a.ink.left)>1&&Math.min(b.bottom,a.ink.bottom)-Math.max(b.top,a.ink.top)>1).map(()=>a.text));
    assert.deepEqual(shot.actualTitleIntersections,[],JSON.stringify(shot.actualTitleIntersections));
    const ticks=x.labels.filter(a=>/^(?:-5\.0|-2\.5|0\.0|2\.5|5\.0)$/.test(a.text));
    const axis=x.labels.find(a=>a.text.includes('径向截面 / mm')),wave=x.labels.find(a=>a.text.includes('波长 λ='));
    assert.equal(ticks.length,5);assert.ok(axis&&wave&&x.rail);
    const tickSpread=Math.max(...ticks.map(a=>a.anchor.y))-Math.min(...ticks.map(a=>a.anchor.y)),railGap=x.rail.a.y-axis.ink.bottom;
    shot.separation={tickSpread,railGap,axisTick:axis.ink.top-Math.max(...ticks.map(a=>a.ink.bottom))};
    assert.ok(tickSpread<1&&railGap>4&&shot.separation.axisTick>1,JSON.stringify(shot.separation));
   }
   await page.getByTestId('btn-toggle-story').click();
   await hud.waitFor({state:'detached'});await state(page,{...target,halfWaveLoss:false});row.storyExitKeepsLastPhysicalScene=true;
   await full(page,false);await pick(page).selectOption('air-wedge-flat-fringes');await state(page,{mode:'thin-film-wedge',wedgeAngleDeg:.012,wavelengthNm:589,halfWaveLoss:true});row.explicitPresetReturn=true;
  } catch(e) {r.failures.push([w,String(e.stack??e)]);try {await picture(page,w+'-retained-hold');}catch{}}
  finally {await page.close();}
 }
 assert.equal(r.errors.length+r.consoleErrors.length+r.external.length,0);
 r.status=r.failures.length?'HOLD_RETAINED':'PASS_ACTUAL_STOCK_NEWTON_STORY_STATIC_ONLY';
} catch(e) {r.status='HOLD_RETAINED';r.failures.push(String(e.stack??e));}
finally {fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2));await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
if(r.status==='HOLD_RETAINED')process.exitCode=1;
