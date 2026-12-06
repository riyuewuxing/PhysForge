import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/chat02-session02-n01-boundary',hash=b=>createHash('sha256').update(b).digest('hex');
const product='56037d63b0362f2b55cbd8b2a153ba0c0892d1c4';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const changed=execFileSync('git',['diff','--name-only',product,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/final-parallel/chat02/')||p.startsWith('.github/workflows/v4-final-chat02-')),'unexpected product changes');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json'));
assert.equal(build.source,product);assert.equal(build.distSha256,'3c394adfcd2490d1059a6383eba0e034de7789ef207bc85cc512beefb28d3dae');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const model='modern-photoelectric-compton';
const cases={
 'photoelectric-sodium-violet':[{wavelengthNm:530},{wavelengthNm:525},{wavelengthNm:405,anodeVoltageV:-7}],
 'photoelectric-red-below-cutoff':[{wavelengthNm:285},{wavelengthNm:290}],
 'photoelectric-shutter-closed':[{intensityRel:1},{intensityRel:0}],
 'photoelectric-same-frequency-bright':[{intensityRel:1},{intensityRel:3,anodeVoltageV:-7}],
 'photoelectric-high-energy-stopped':[{anodeVoltageV:0},{anodeVoltageV:-7}],
 'compton-molybdenum-90deg':[{scatterAngleDeg:0},{scatterAngleDeg:180}],
 'compton-forward-zero':[{scatterAngleDeg:90},{scatterAngleDeg:0}],
 'compton-backscatter':[{scatterAngleDeg:90},{scatterAngleDeg:180}],
 'compton-short-xray':[{scatterAngleDeg:0},{scatterAngleDeg:180}],
};
const report={source,product,build,changed,rows:[],errors:[],external:[]};
fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
function checkF03(s){
 const h=6.62607015e-34,e=1.602176634e-19,c=299792458,m=9.1093837015e-31,HC=h*c/e*1e9;
 const near=(a,b,tol=1e-9)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b));
 const must=(ok,msg)=>{if(!ok)throw Error('F03 '+msg+' '+JSON.stringify(s));};
 must(s.t===0&&s.outerTime===0,'fictitious time');
 if(s.mode==='photoelectric'){
  const W=s.cathodeMetal==='custom'?s.customWorkFunctionEv:({Na:2.36,Cs:2.14,Zn:4.31,Pt:5.65})[s.cathodeMetal],E=HC/s.wavelengthNm,K=Math.max(0,E-W),allowed=E-W>1e-12,active=allowed&&s.intensityRel>0;
  const sat=allowed?2.4*s.intensityRel*(1-.15*Math.exp(-K)):0;
  const I=active&&s.anodeVoltageV>-K?sat*(1-Math.exp(-2.8*(s.anodeVoltageV+K)/Math.max(.6,.75*K+.5))):0;
  must(near(s.photonEnergyEv,E)&&near(s.workFunctionEv,W)&&near(s.cutoffFreqHz,W*e/h)&&near(s.cutoffWavelengthNm,HC/W),'photon/threshold');
  must(s.thresholdPassed===Number(allowed)&&s.emissionActive===Number(active)&&s.stoppingDefined===Number(active),'threshold vs illumination');
  must(near(s.saturationCurrentMa,sat)&&near(s.currentMa,I),'actual current/saturation');
  if(allowed)must(near(s.maxKineticEv,K),'kinematic energy');else must(!('maxKineticEv'in s),'below threshold fake initial kinetic measurement');
  if(active)must(near(s.stoppingVoltageV,K),'stopping voltage');else must(!('stoppingVoltageV'in s),'false stopping voltage measurement');
  must(!('deltaLambdaPm'in s),'mixed Compton readings');
 }else{
  const theta=s.scatterAngleDeg*Math.PI/180,lam=s.xrayWavelengthNm,d=h/(m*c)*1e9*2*Math.sin(theta/2)**2,lp=lam+d;
  const p=h/(lam*1e-9),pp=h/(lp*1e-9),K=HC/1000*d/(lam*lp);
  const x=p-pp*Math.cos(theta),y=-pp*Math.sin(theta),pe=Math.sqrt(K*e*1000*(K*e*1000+2*m*c*c))/c;
  must(near(s.deltaLambdaPm,1000*d)&&near(s.scatteredWavelengthNm,lp)&&near(s.incidentWavelengthNm,lam),'Compton wavelength shift');
  must(near(s.incidentEnergyKev,HC/(1000*lam))&&near(s.scatteredEnergyKev,HC/(1000*lp))&&near(s.electronKineticKev,K),'energy ledger');
  must(near(s.pElectron/p,pe/p)&&near(s.pElectronX/p,x/p)&&near(s.pElectronY/p,y/p),'scaled common signed momentum');
  must(s.momentumResidualRel<1e-10&&s.massShellResidualRel<1e-10&&s.energyResidualRel<1e-10,'independent conservation');
  if(s.scatterAngleDeg===0)must(s.recoilAngleDefined===0&&!('recoilAngleDeg'in s)&&s.pElectron===0,'undefined forward recoil');
  else must(s.recoilAngleDefined===1&&near(s.recoilAngleDeg,Math.atan2(y,x)*180/Math.PI),'signed recoil angle');
  must(!('currentMa'in s),'mixed photoelectric readings');
 }
 return s;
}
async function syncF03(page,offline,expected){
 const canvasId=offline?'sf-canvas':'simulation-canvas',prefix=offline?'sf-f03':'f03';
 await page.waitForFunction(({canvasId,expected})=>{const s=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.quantumRendered||'null');return s&&Object.entries(expected).every(([k,v])=>s[k]===v);},{canvasId,expected},{timeout:10000});
 const s=checkF03(JSON.parse(await page.getByTestId(canvasId).getAttribute('data-quantum-rendered')));
 await page.getByTestId(prefix+'-status').waitFor({state:'visible'});
 const play=offline?page.getByTestId('sf-play-pause'):page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
 if(!await play.isDisabled())throw Error('F03 false physical play');
 if(offline?await page.getByTestId('sf-uplot').isVisible():(await page.getByTestId('floating-scope-dock').count()||await page.getByTestId('btn-expand-oscilloscope').count()))throw Error('F03 irrelevant scope');
 const input=key=>page.getByTestId((offline?'sf-param-':'param-slider-')+key);
 const read=async(key,v)=>page.waitForFunction(({id,v})=>Math.abs(parseFloat(document.querySelector('[data-testid="'+id+'"]')?.textContent||'NaN')-v)<.0000006,{id:prefix+'-'+key,v});
 if(s.mode==='photoelectric'){
  if(await input('scatterAngleDeg').count())throw Error('F03 irrelevant scatter angle');
  await read('currentMa',s.currentMa);
  if(s.stoppingDefined===1)await read('stoppingVoltageV',s.stoppingVoltageV);
  else await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.textContent?.includes('未测得'),prefix+'-stoppingVoltageV');
 }else{
  if(await input('wavelengthNm').count()||await input('intensityRel').count()||await input('anodeVoltageV').count())throw Error('F03 irrelevant photoelectric control');
  await read('deltaLambdaPm',s.deltaLambdaPm);await read('electronKineticKev',s.electronKineticKev);
  if(s.recoilAngleDefined===1)await read('recoilAngleDeg',s.recoilAngleDeg);
  else await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.textContent?.includes('未定义'),prefix+'-recoilAngleDeg');
 }
 return s;
}

const {server,origin}=await startDistServer();let browser;
try{
 browser=await launchBrowser();
 const context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),strokes=new WeakMap(),paths=new WeakMap(),fill=proto.fillRect,text=proto.fillText,begin=proto.beginPath,move=proto.moveTo,line=proto.lineTo,draw=proto.stroke;
   proto.beginPath=function(...a){paths.set(this,[]);return begin.apply(this,a);};
   const point=(ctx,x,y)=>{const c=ctx.canvas,m=ctx.getTransform(),b=c.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];};
   proto.moveTo=function(x,y,...a){paths.get(this)?.push(['M',...point(this,x,y)]);return move.call(this,x,y,...a);};
   proto.lineTo=function(x,y,...a){paths.get(this)?.push(['L',...point(this,x,y)]);return line.call(this,x,y,...a);};
   proto.stroke=function(...a){const p=paths.get(this),c=this.canvas,ss=strokes.get(c);if(ss&&p?.length===2&&p[0][0]==='M'&&p[1][0]==='L'&&a.length===0){const m=this.getTransform(),b=c.getBoundingClientRect();ss.push({x1:p[0][1],y1:p[0][2],x2:p[1][1],y2:p[1][2],width:this.lineWidth*Math.max(Math.hypot(m.a,m.b)*b.width/c.width,Math.hypot(m.c,m.d)*b.height/c.height),color:this.strokeStyle});}return draw.apply(this,a);};
   proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3){paints.set(c,[]);strokes.set(c,[]);}return fill.call(this,x,y,w,h,...a);};
   proto.fillText=function(t,x,y,...a){const c=this.canvas,m=this.getTransform(),p=paints.get(c);if(p){const b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height,q=this.measureText(t),map=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];const shrink=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,l=map(x-q.actualBoundingBoxLeft*shrink,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*shrink,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,l:l[0],u:l[1],r:r[0],b:r[1]});}return text.call(this,t,x,y,...a);};
   window.pfPortraitPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?paints.get(c)??[]:[];};
   window.pfPortraitStrokes=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?strokes.get(c)??[]:[];};
 });

 const page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.quantumRendered));
 const rects=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();const rect=e=>{const r=e.getBoundingClientRect();return {id:e.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};};return {width:b.width,height:b.height,left:b.left,top:b.top,view:JSON.parse(c.dataset.quantumView),texts:window.pfPortraitPaint(),strokes:window.pfPortraitStrokes(),overlays:[...document.querySelectorAll('[data-testid=right-control-panel],[data-testid=fullscreen-formula],[data-testid=fullscreen-title],[data-testid=fullscreen-controls],[data-testid=floating-scope-dock],[data-testid=stage-tool-dock]')].filter(e=>e.getClientRects().length).map(rect)};});
 const near=(a,b,tol=1)=>Math.abs(a-b)<=tol;
 const close=(a,b,tol=1e-8)=>assert.ok(near(a,b,tol),JSON.stringify({a,b,tol}));
 const physical=(m,s,layer,x,y)=>{
   const portrait=m.width<=500&&m.height>=1.25*m.width;
   const shift=!portrait?[0,0]:s.mode==='compton'?(layer==='apparatus'?[.60,1.65]:[-1.64,-1.65]):(layer==='apparatus'?[1.20,1.82]:[-1.21,-1.72]);
   const v=m.view,ppm=.24*Math.min(v.width,v.height)*v.scale;
   return {x:.45*v.width+v.offsetX+(x+shift[0])*ppm,y:.5*v.height+v.offsetY-(y+shift[1])*ppm};
 };
 const checkStroke=(m,a,b)=>assert.ok(m.strokes.some(s=>near(s.x1,a.x)&&near(s.y1,a.y)&&near(s.x2,b.x)&&near(s.y2,b.y)),JSON.stringify({missingStroke:{a,b}}));

 const show=async()=>{if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();await page.getByTestId('right-control-panel').waitFor({state:'visible'});};
 const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await page.getByTestId('right-control-panel').waitFor({state:'hidden'});await settle();};
 const set=async(key,value)=>{
  await show();const input=page.getByTestId('param-slider-'+key);
  if(!await input.isVisible()){const details=page.locator('details').filter({hasText:'更多参数与图层'});if(await details.count()&&!await details.first().evaluate(d=>d.open))await details.first().locator('summary').click();}
  await input.fill(String(value));await page.waitForFunction(({key,value})=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.quantumRendered)[key]===value,{key,value});
 };
 const capture=async(row,tag,expected)=>{
  await hide();const s=checkF03(await read()),m=await rects(),a=(layer,x,y)=>physical(m,s,layer,x,y);
  assert.deepEqual(s,expected,'physical state changed closing panel');
  assert.ok(m.texts.length>10,'actual teaching glyphs');
  // At theta=0 recoil momentum and angle arc vanish; enforce actual incident/outgoing segment endpoints below, not a nonphysical generic stroke count.
  if(s.mode==='photoelectric'||s.scatterAngleDeg!==0)assert.ok(m.strokes.length>5,'actual drawn path data');
  else {assert.equal(s.pElectron,0);assert.equal(s.recoilAngleDefined,0);assert.ok(m.strokes.length>=2,'both physical photon segments must be drawn');}
  if(s.mode==='photoelectric'){
   checkStroke(m,a('characteristic',.18,.26),a('characteristic',2.24,.26));
   checkStroke(m,a('characteristic',.18,-1.58),a('characteristic',2.24,-1.58));
   checkStroke(m,a('apparatus',-1.55,.72),a('apparatus',-1.55,.14));
   const caption=m.texts.find(t=>/有电子被收集|逸出但未收集|无入射光|未过阈 · 无逸出/.test(t.text));
   assert.ok(caption,'missing actual apparatus status glyph');
  }else{
   const theta=s.scatterAngleDeg*Math.PI/180,L=.95*s.xrayWavelengthNm/s.scatteredWavelengthNm;
   checkStroke(m,a('apparatus',-1.75,0),a('apparatus',-.8,0));
   checkStroke(m,a('apparatus',-.8,0),a('apparatus',-.8+L*Math.cos(theta),L*Math.sin(theta)));
  }
  const name=row.id+'--'+tag+'.png',buf=await page.screenshot({path:out+'/'+name,animations:'disabled'});
  row.captures.push({name,sha256:hash(buf),state:s,geometry:m});
 };
 for(const [id,steps] of Object.entries(cases).filter(([id])=>['compton-molybdenum-90deg','compton-forward-zero','compton-short-xray'].includes(id))){
  const row={id,model,status:'HOLD',captures:[],transitions:[]};report.rows.push(row);
  try{
   await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await show();await selectPreset(page,id,true);await settle();const initial=await syncF03(page,false,{});row.initial=initial;
   await capture(row,'initial',initial);
   for(const [index,step] of steps.entries()){
    for(const [key,value] of Object.entries(step))await set(key,value);
    const s=await syncF03(page,false,step);row.transitions.push({step,state:s});
    if(id==='photoelectric-sodium-violet'){if(index===0)assert.equal(s.thresholdPassed,0);if(index===1)assert.equal(s.thresholdPassed,1);if(index===2)assert.equal(s.currentMa,0);}
    if(id==='photoelectric-red-below-cutoff')assert.equal(s.thresholdPassed,index===0?1:0);
    if(id==='photoelectric-shutter-closed')assert.equal(s.emissionActive,index===0?1:0);
    if(id==='photoelectric-same-frequency-bright'){if(index===0){assert.ok(s.currentMa>0);assert.ok(Math.abs(s.currentMa*3-initial.currentMa)<1e-9);assert.equal(s.stoppingVoltageV,initial.stoppingVoltageV);}else assert.equal(s.currentMa,0);}
    if(id==='photoelectric-high-energy-stopped'){if(index===0)assert.ok(s.currentMa>0);else assert.equal(s.currentMa,0);}
    await capture(row,'boundary-'+(index+1),s);
   }
   const keys=[...new Set(steps.flatMap(Object.keys))];
   for(const key of keys)await set(key,initial[key]);
   const restored=await syncF03(page,false,Object.fromEntries(keys.map(k=>[k,initial[k]])));
   assert.deepEqual(restored,initial);row.restored=true;await capture(row,'restored',initial);
   row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);await page.screenshot({path:out+'/'+id+'--HOLD.png'}).catch(()=>{});}finally{save();}
 }
 await context.close();assert.equal(report.rows.length,3);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'actual boundary gate HOLD');
}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));}
