import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-optics-ray',out='artifacts/requalification-b3-slab',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const conditions=[[50,1.5,1],[0,1.5,1],[50,1,1],[50,1.5,.5],[50,1.5,1.8],[30,1.55,1],[68,1.85,1.4]];
const photos={},results=[],errors=[],outside=[],rad=Math.PI/180;
const near=(a,b,e=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype,st=new WeakMap(),targets=new Set(['#fcd58b','#67e8f9','#86efac']);
  for(const op of ['fillRect','beginPath','moveTo','lineTo','stroke']){
   const native=p[op];
   p[op]=function(...a){
    if(this.canvas.dataset.testid==='simulation-canvas'){
     if(!st.has(this))st.set(this,{points:[],lines:[]});
     const q=st.get(this);
     if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*this.getTransform().a-this.canvas.width)<2&&Math.abs(a[3]*this.getTransform().d-this.canvas.height)<2){q.lines=[];window.pfrSlab=q.lines;}
     if(op==='beginPath')q.points=[];
     if(op==='moveTo'||op==='lineTo')q.points.push(a.slice(0,2));
     if(op==='stroke'&&q.points.length===2&&targets.has(this.strokeStyle)&&Math.hypot(q.points[0][0]-q.points[1][0],q.points[0][1]-q.points[1][1])>20){
      q.lines.push({color:this.strokeStyle,a:q.points[0],b:q.points[1]});window.pfrSlab=q.lines;
     }
    }
    return native.apply(this,a);
   };
  }
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-optics-ray');
 await selectPreset(page,'parallel-glass-slab',true);
 const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const set=async(k,v)=>{
  const loc=page.getByTestId('param-slider-'+k);
  if(!await loc.isVisible())await page.locator('details').filter({has:loc}).locator('summary').click();
  await loc.fill(String(v));near(Number(await loc.inputValue()),v);
 };
 const read=async()=>JSON.parse(await canvas.getAttribute('data-b3-rendered'));
 const shot=async tail=>{const n=tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
 for(const [j,[deg,n,d]] of conditions.entries()){
  await set('incidentAngleDeg',deg);await set('n1',n);await set('slabThickness',d);await settle();
  const s=await read(),i=deg*rad,r=Math.asin(Math.sin(i)/n),shift=d*Math.sin(i-r)/Math.cos(r);
  const Rs=((Math.cos(i)-n*Math.cos(r))/(Math.cos(i)+n*Math.cos(r)))**2;
  const Rp=((n*Math.cos(i)-Math.cos(r))/(n*Math.cos(i)+Math.cos(r)))**2;
  const P=((1-Rs)**2+(1-Rp)**2)/2;
  assert.equal(s.mode,'parallel-slab');near(s.incidentAngleDeg,deg);
  near(s.refractedAngleDeg,r/rad);near(s.lateralShift,shift);near(s.slabDirectTransmittance,P);
  const strokes=await page.evaluate(()=>window.pfrSlab??[]);
  const line=color=>strokes.filter(q=>q.color===color).sort((x,y)=>Math.hypot(y.a[0]-y.b[0],y.a[1]-y.b[1])-Math.hypot(x.a[0]-x.b[0],x.a[1]-x.b[1]))[0];
  const [incoming,internal,output]=['#fcd58b','#67e8f9','#86efac'].map(line);
  const direction=s=>Math.atan2(s.b[0]-s.a[0],s.b[1]-s.a[1]);
  assert.ok(incoming&&internal&&output,'missing painted rays '+JSON.stringify(strokes));
  for(const [g,want] of [[incoming,i],[internal,r],[output,i]])near(direction(g),want,1e-7);
  near(Math.hypot(incoming.b[0]-internal.a[0],incoming.b[1]-internal.a[1]),0,1e-6);
  near(Math.hypot(internal.b[0]-output.a[0],internal.b[1]-output.a[1]),0,1e-6);
  const delta=[output.a[0]-incoming.b[0],output.a[1]-incoming.b[1]],ppm=(internal.b[1]-internal.a[1])/d;
  const paintedShift=Math.abs(delta[0]*Math.cos(i)-delta[1]*Math.sin(i))/ppm;
  near(paintedShift,shift,1e-7);
  await shot('slab-'+j+'-bench');
  if(j===0||j===2||j===6){await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),s);await shot('slab-'+j+'-full');await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();}
  results.push({deg,n,d,s,paintedShift,strokes:[incoming,internal,output]});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
