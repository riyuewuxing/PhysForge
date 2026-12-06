import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='optics-wave-interference',out='artifacts/requalification-o01-raster',dist='apps/web/dist';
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
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
// Read the actual optical raster supplied to drawImage for the visible Canvas.
// No production code changes. The checks distinguish physical point intensity
// from the display footprint; unresolved rings should lose contrast, not alias.
const ids=['air-wedge-flat-fringes','air-wedge-concave-defect','wedge-convex-defect','wedge-zero-angle','newtons-rings-standard','newton-bright-center','newton-dense-outer-rings','grating-missing-order-3','grating-rational-missing','grating-single-slit','grating-overlap-invalid'];
const rows={},photos={},pageErrors=[],external=[];
const mean=a=>a.reduce((p,q)=>p+q,0)/a.length;
const amp=a=>Math.max(...a)-Math.min(...a);
const sinc=x=>x===0?1:Math.sin(x)/x;
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
   const images=new WeakMap();
   const original=CanvasRenderingContext2D.prototype.drawImage;
   const fill=CanvasRenderingContext2D.prototype.fillRect;
   CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
    const t=this.getTransform();
    if(this.canvas.dataset.testid==='simulation-canvas'&&x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2)images.delete(this.canvas);
    return fill.call(this,x,y,w,h);
   };
   CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
    if(this.canvas.dataset.testid==='simulation-canvas'&&source instanceof HTMLCanvasElement&&args.length===4&&source.width>=32&&source.height>=32){
     images.set(this.canvas,source);
    }
    return original.call(this,source,...args);
   };
   window.o01Raster=c=>{
    const s=images.get(c);if(!s)return null;
    const w=s.width,h=s.height,ctx=s.getContext('2d');
    const sample=py=>{
     const rgba=ctx.getImageData(0,Math.floor(py*h),w,1).data,v=[],alpha=[];
     for(let i=0;i<w;i++){v.push(rgba[4*i]+rgba[4*i+1]+rgba[4*i+2]);alpha.push(rgba[4*i+3]);}
     return {v,alpha};
    };
    return {w,h,center:sample(.5),far:sample(.125)};
   };
 });
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 for(const id of ids){
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(([model,id])=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model&&
    [...document.querySelectorAll('[data-testid=preset-select] option')].some(e=>e.value===id),[model,id]);
  await selectPreset(page,id,true);
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const {state:s,raster:r}=await canvas.evaluate(c=>({state:JSON.parse(c.dataset.waveOpticsRendered||'null'),raster:window.o01Raster(c)}));
  assert.equal(s.t,0);assert.equal(s.outerTime,0);
  assert.ok(await page.locator('[data-testid="btn-play-pause"]:visible').isDisabled());
  const n=id+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));
  const checks={};rows[id]={state:s,checks,png:n};
  if(id==='grating-overlap-invalid'){
   assert.equal(s.gratingValid,0);assert.ok(!('centerIntensity'in s));assert.ok(r===null,'invalid geometry still painted a raster in the same frame');
   checks.renderedRaster=false;continue;
  }
  assert.ok(r&&r.w>=32&&r.h>=32);
  checks.rasterDimensions=[r.w,r.h];
  const idx=u=>Math.max(0,Math.min(r.w-1,Math.round(u*r.w-.5))), U=(i)=>(i+.5)/r.w;
  const data=r.center.v,far=r.far.v,max=Math.max(...data,...far);
  if(id==='wedge-zero-angle'){
   assert.equal(max,0);
   assert.ok(!('wedgeFringeSpacingMm'in s));checks.uniformBlack=max===0;continue;
  }
  assert.ok(max>50);
  const light=data.map(v=>v/max);
  if(s.mode==='thin-film-wedge'){
   const T=Math.tan(s.wedgeAngleDeg*Math.PI/180),lambda=s.wavelengthNm*1e-9,k=2*Math.PI*s.refractiveIndexN2/lambda;
   close(s.wedgeFringeSpacingMm,lambda*1e3/(2*s.refractiveIndexN2*T),1e-8);
   const J=(x,y)=>{
    const d=(s.defectMode==='pit'?1:s.defectMode==='bump'?-1:0)*.4e-6*Math.exp(-((x-10)**2+y*y)/4);
    const h=Math.max(0,x*.001*T+d);
    return (s.halfWaveLoss?Math.sin(k*h):Math.cos(k*h))**2;
   };
   const deltas=light.map((v,i)=>Math.abs(v-J(20*U(i),0)));
   const avg=mean(deltas);assert.ok(avg<.07,JSON.stringify({id,avg}));
   checks.meanIntensityError=avg;
   const localIndices=light.map((_,i)=>i).filter(i=>Math.abs(20*U(i)-10)<1.8);
   const deformation=mean(localIndices.map(i=>Math.abs(light[i]-far[i]/max)));
   if(s.defectMode==='flat')close(deformation,0,1e-8);
   else assert.ok(deformation>.08,JSON.stringify({id,deformation}));
   checks.centerVsRemoteMeanDifference=deformation;
  }else if(s.mode==='newtons-rings'){
   const inner=light.filter((_,i)=>Math.abs(10*U(i)-5)<.6),outer=light.filter((_,i)=>{const r=Math.abs(10*U(i)-5);return r>4.2&&r<4.85;});
   const center=light[idx(.5)],iA=amp(inner),oA=amp(outer);
   assert.ok(s.halfWaveLoss?center<.12:center>.88);
   const thickness=s.wavelengthNm*1e-9/((s.halfWaveLoss?2:4)*s.refractiveIndexN2);
   close(s.newtonFirstDarkMm,1e3*Math.sqrt(2*s.lensRadiusR*thickness-thickness**2),1e-8);
   if(id==='newton-dense-outer-rings')assert.ok(oA<iA*.6,JSON.stringify({iA,oA}));
   checks.centerIntensityRendered=center;checks.innerContrast=iA;checks.outerContrast=oA;
  }else{
   const lambda=s.wavelengthNm/1000,a=s.slitWidthMicron,d=s.gratingPitchMicron;
   const qmax=Math.min(1,Math.max(.25,2.2*lambda/a));
   const at=q=>light[idx((q+qmax)/(2*qmax))];
   assert.ok(at(0)>.9);
   if(s.slitCountN===1){
    assert.ok(!('firstMissingOrder'in s));
    const zero=at(lambda/a),shoulder=at(lambda/(2*a));
    assert.ok(zero<.07&&Math.abs(shoulder-sinc(Math.PI/2)**2)<.09,JSON.stringify({zero,shoulder}));
    checks.singleSlitFirstZero=zero;checks.singleSlitHalfAngleIntensity=shoulder;
   }else{
    const first=at(lambda/d),minimum=at(s.firstMissingOrder*lambda/d);
    assert.ok(first>.4&&minimum<.09&&minimum<first*.22,JSON.stringify({id,first,minimum}));
    checks.firstOrderIntensity=first;checks.missingOrderIntensity=minimum;checks.missingOrder=s.firstMissingOrder;
   }
  }
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
