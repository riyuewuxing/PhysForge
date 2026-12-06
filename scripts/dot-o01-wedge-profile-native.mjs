import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const r='artifacts/o01-wedge-profile-native',model='optics-wave-interference';
fs.mkdirSync(r,{recursive:true});
const H=x=>createHash('sha256').update(x).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const res={source,status:'PENDING',cases:[],issues:[],errors:[],requests:[]};
const d=(p,k)=>p.getByTestId(k);
const wait=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const pix=(p)=>p.evaluate(()=>window.__drawWedge(document.querySelector('[data-testid=simulation-canvas]')));
const rd=p=>d(p,'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.waveOpticsRendered??'null'));
const state=(p,def)=>p.waitForFunction(def=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveOpticsRendered??'null')?.defectMode===def,def);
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
let b,server,origin;
try{
 assert.equal(process.env.GITHUB_SHA,source);
 ({server,origin}=await startDistServer());b=await launchBrowser();
 for(const [width,height] of [[1280,800],[1024,576]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await c.addInitScript(()=>{
   const cp=CanvasRenderingContext2D.prototype,draw=cp.drawImage,refs=new WeakMap(),ink=new WeakMap();
   for(const k of ['clearRect','fillRect']){const fn=cp[k];cp[k]=function(x,y,w,h){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&w*m.a>=c.width-2&&h*m.d>=c.height-2)ink.set(c,[]);return fn.apply(this,arguments);};}
   const text=cp.fillText;cp.fillText=function(value,x,y){const c=this.canvas;if(c.dataset.testid==='simulation-canvas'){const m=this.measureText(value),q=ink.get(c)??[];q.push({value,x,y,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});ink.set(c,q);}return text.apply(this,arguments);};
   cp.drawImage=function(img,...a){if(this.canvas.dataset.testid==='simulation-canvas'&&img instanceof HTMLCanvasElement&&a.length===4&&img.width>=32&&img.height>=32)refs.set(this.canvas,img);return draw.call(this,img,...a);};
   window.__drawWedge=cv=>{const img=refs.get(cv);if(!img)return null;const w=img.width,h=img.height,k=img.getContext('2d'),samples=[];
    for(const vy of [.12,.29,.47,.52,.70,.88])for(let n=0;n<36;n++){
      const px=Math.floor(w*(.24+n*.015)),py=Math.floor(h*vy),q=k.getImageData(px,py,1,1).data;
      samples.push({px,py,v:Math.max(q[0],q[1],q[2]),alpha:q[3]});
    }const banner=document.querySelector('[data-testid=fullscreen-title]')?.getBoundingClientRect(),a=cv.getBoundingClientRect();return {size:[w,h],samples,ink:ink.get(cv),bannerEnd:banner?banner.bottom-a.top:null};};
  });
  const p=await c.newPage();p.setDefaultTimeout(9500);
  p.on('pageerror',e=>res.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))res.requests.push(q.url());});
  try{
   await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   for(const [preset,defect] of cases){
    await d(p,'preset-select').selectOption(preset);await state(p,defect);await wait(p);
    if(width===1024){await d(p,'btn-fullscreen-speech').click();await d(p,'fullscreen-controls').waitFor();await wait(p);}
    const z=await rd(p),raw=await pix(p);assert.ok(raw?.samples.every(q=>q.alpha===255));const proof=spectral(z,raw);
    const file=width+'-'+preset+'.png',image=await p.screenshot({path:path.join(r,file)});
    res.cases.push({preset,width,height,file,sha:H(image),s:z,proof,raw});
    const ticks=raw.ink.filter(x=>/^(?:0|5|10|15|20)\.0$/.test(x.value));
    assert.equal(ticks.length,5,JSON.stringify(ticks));assert.ok(Math.max(...ticks.map(x=>x.y))-Math.min(...ticks.map(x=>x.y))<.6,JSON.stringify(ticks));
    if(width===1024){
      const axis=raw.ink.find(x=>x.value==='x / mm'),baseline=ticks[2].y;
      const wlabel=raw.ink.find(x=>x.value.startsWith('波长 λ='));
      assert.ok(axis&&wlabel&&axis.top>baseline+5&&axis.bottom<wlabel.y-33,JSON.stringify({axis,baseline,wlabel}));
      for(const value of ['劈尖剖面 · 厚度夸大','等厚干涉俯视图']){
       const q=raw.ink.find(x=>x.value===value);
       assert.ok(q&&q.top>=raw.bannerEnd+2,JSON.stringify({value,q,bannerEnd:raw.bannerEnd}));
      }
    }
    if(width===1024){await d(p,'btn-exit-fullscreen-speech').click();await wait(p);}
   }
  }catch(e){res.issues.push({width,error:String(e.stack??e)});await p.screenshot({path:path.join(r,width+'-vestige.png')}).catch(()=>{});}finally{await c.close();}
 }
 assert.deepEqual(res.issues,[]);assert.deepEqual(res.errors,[]);assert.deepEqual(res.requests,[]);
 res.status='SCOPED_STATIC_ACTUAL_WEDGE_WITNESSES';
}catch(e){res.status='HOLD';res.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(server)await new Promise(x=>server.close(x));fs.writeFileSync(path.join(r,'report.json'),JSON.stringify(res,null,2)+'\n');}
