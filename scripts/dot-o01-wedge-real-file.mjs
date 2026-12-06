import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const r='artifacts/o01-wedge-real-file',model='optics-wave-interference';
fs.mkdirSync(r,{recursive:true});
const H=x=>createHash('sha256').update(x).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const res={source,status:'PENDING',cases:[],issues:[],errors:[],requests:[]};
const d=(p,k)=>p.getByTestId(k);
const wait=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const pix=(p)=>p.evaluate(()=>window.__drawWedge(document.querySelector('[data-testid=sf-canvas]')));
const rd=p=>d(p,'sf-canvas').evaluate(c=>JSON.parse(c.dataset.waveOpticsRendered??'null'));
const state=(p,def)=>p.waitForFunction(def=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveOpticsRendered??'null')?.defectMode===def,def);
const cases=[['air-wedge-flat-fringes','flat'],['air-wedge-concave-defect','pit'],['wedge-convex-defect','bump']];
const abs=Math.abs,near=(x,y,t,m)=>assert.ok(Number.isFinite(x)&&abs(x-y)<=t,m+': '+x+' vs '+y);
function spectral(s,raw){
 assert.equal(s.mode,'thin-film-wedge');assert.equal(s.t,0);assert.equal(s.outerTime,0);
 const lambda=s.wavelengthNm*1e-9,n=s.refractiveIndexN2,tan=Math.tan(s.wedgeAngleDeg*Math.PI/180);
 const h=(x,y,kind)=>Math.max(0,x*.001*tan+({flat:0,pit:1,bump:-1}[kind])*(.4e-6)*Math.exp(-((x-10)**2+y*y)/4));
 const I=(a)=>Math.pow(s.halfWaveLoss?Math.sin(a):Math.cos(a),2);
 near(s.wedgeFringeSpacingMm,1e3*lambda/(2*n*tan),1e-9,'far-from-defect ideal spacing');
 near(s.centerIntensity,I(2*Math.PI*n*h(10,0,s.defectMode)/lambda),1e-9,'native central readback');
 // Compute independently over the actual pixel bounds, marginalizing the pixel footprint.
 const [W,H]=raw.size;
 const pred=(px,py,k)=>{
  let t=0;
  for(let i=0;i<9;i++)for(let j=0;j<9;j++){
   const x=20*(px+(i+.5)/9)/W,y=8*((py+(j+.5)/9)/H-.5);
   t+=I(2*Math.PI*n*h(x,y,k)/lambda);
  }return t/81;
 };
 const v=raw.samples.map(q=>q.v);
 const cov=(a,b)=>{const mx=a.reduce((u,x)=>u+x,0)/a.length,my=b.reduce((u,x)=>u+x,0)/b.length;
  return a.reduce((u,x,i)=>u+(x-mx)*(b[i]-my),0)/Math.sqrt(a.reduce((u,x)=>u+(x-mx)**2,0)*b.reduce((u,x)=>u+(x-my)**2,0));};
 const correlations=Object.fromEntries(['flat','pit','bump'].map(k=>[k,cov(v,raw.samples.map(q=>pred(q.px,q.py,k)))]));
 assert.ok(correlations[s.defectMode]>.98&&['flat','pit','bump'].filter(x=>x!==s.defectMode).every(x=>correlations[s.defectMode]-correlations[x]>.04),JSON.stringify(correlations));
 return {lambda,n,angle:s.wedgeAngleDeg,idealFringe:s.wedgeFringeSpacingMm,actualMidHmicron:1e6*h(10,0,s.defectMode),correlations};
}

let b,p;
try{
 const f=path.join(r,model+'.html'),binary=fs.readFileSync(f);
 res.file={bytes:binary.length,sha:H(binary)};assert.ok(binary.length<3*1024*1024);
 b=await launchBrowser();const c=await b.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await c.addInitScript(()=>{
  const cp=CanvasRenderingContext2D.prototype,draw=cp.drawImage,refs=new WeakMap();
  cp.drawImage=function(img,...a){if(this.canvas.dataset.testid==='sf-canvas'&&img instanceof HTMLCanvasElement&&a.length===4&&img.width>=32&&img.height>=32)refs.set(this.canvas,img);return draw.call(this,img,...a);};
  window.__drawWedge=cv=>{const img=refs.get(cv);if(!img)return null;const w=img.width,h=img.height,k=img.getContext('2d'),samples=[];
    for(const vy of [.12,.29,.47,.52,.70,.88])for(let n=0;n<36;n++){
      const px=Math.floor(w*(.24+n*.015)),py=Math.floor(h*vy),q=k.getImageData(px,py,1,1).data;
      samples.push({px,py,v:Math.max(q[0],q[1],q[2]),alpha:q[3]});
    }return {size:[w,h],samples};};
 });
 p=await c.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>res.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url()))res.requests.push(q.url());});
 await p.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
 const select=d(p,'sf-o01-presets');await select.waitFor();
 assert.equal(await select.inputValue(),cases[0][0]);
 async function snap(name){
  await wait(p);const s=await rd(p),raw=await pix(p);assert.ok(raw?.samples.every(q=>q.alpha===255));
  const proof=spectral(s,raw),file=name+'.png',bytes=await p.screenshot({path:path.join(r,file)});
  const text=await p.locator('[data-formula-id=wave-optics-eq] annotation').allTextContents();
  assert.ok(text.some(x=>x.includes('\\Delta x')&&x.includes('\\delta=')),JSON.stringify(text));
  res.cases.push({name,file,sha:H(bytes),s,proof,text,size:raw.size});return s;
 }
 for(const [id,defect] of cases){
  if(await select.inputValue()!==id)await select.selectOption(id);await state(p,defect);await snap(id);
  assert.equal(await p.getByRole('button',{name:'运行',exact:true}).isDisabled(),true);
  assert.equal(await p.getByRole('button',{name:'单步',exact:true}).isDisabled(),true);
 }
 const chk=p.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});await chk.uncheck();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveOpticsRendered??'null')?.halfWaveLoss===false);
 const s=await snap('convex-actual-phase-off');assert.equal(s.halfWaveLoss,false);
 await p.reload({waitUntil:'domcontentloaded'});await select.waitFor();assert.equal(await select.inputValue(),cases[0][0]);await state(p,'flat');
 await snap('original-flat-reload');
 assert.deepEqual(res.errors,[]);assert.deepEqual(res.requests,[]);res.status='ACTUAL_WEDGE_OFFLINE_PHASE_AND_RECOVERY';
}catch(e){res.status='HOLD';res.fail=String(e.stack??e);process.exitCode=1;if(p)await p.screenshot({path:path.join(r,'first-hold.png')}).catch(()=>{});}
finally{await b?.close();fs.writeFileSync(path.join(r,'report.json'),JSON.stringify(res,null,2)+'\n');}
