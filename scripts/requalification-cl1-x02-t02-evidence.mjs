import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const scope=process.argv[2],fileOnly=process.env.CL1_FILE==='1',gapOnly=process.env.CL1_NEXT_RECHECK==='1';
const directories={
  X02:{model:'exp-electrical-error-lab',marker:'electricalErrorRendered',presets:[
    'emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill']},
  T02:{model:'thermo-cycles-kinetic-md',marker:'thermalRendered',presets:[
    'kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen',
    'md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide']}
};
const code=scope.startsWith('T02')?'T02':scope,mod=directories[code];
assert.ok(mod);
const named={
  hd:[1280,720,1,'chalkboard'],compact:[1024,571,1,'chalkboard'],
  normal:[1920,1080,1,'chalkboard'],qhd:[2560,1440,1,'chalkboard'],
  large:[3840,2160,1,'chalkboard'],phone:[390,844,2,'chalkboard'],
  projector:[1920,1080,1,'projector']
};
const cases={
  X02:[[0,'hd'],[1,'hd'],[2,'hd'],[3,'hd'],[3,'compact'],[0,'normal'],[1,'qhd'],[3,'large'],[3,'phone'],[2,'projector']],
  'T02-MD':[[0,'hd'],[3,'hd'],[4,'hd'],[3,'compact'],[0,'normal'],[4,'qhd'],[3,'large'],[4,'phone']],
  'T02-PV':[[1,'hd'],[2,'hd'],[5,'hd'],[6,'hd'],[6,'compact'],[1,'large'],[5,'phone'],[6,'projector']]
};
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const witness=JSON.parse(fs.readFileSync('docs/ui-reference-replica/LUNA_CLOUD_1_INTEGRATED_DIST_20261205.json','utf8'));
const head=git('rev-parse','HEAD'),source=witness.source;
const root=path.resolve('artifacts/cl1-evidence',fileOnly?'offline-'+scope:scope);
fs.mkdirSync(root,{recursive:true});
const report={code,scope,fileOnly,product:source,sourceTree:witness.sourceTree,auditCommit:head,
  sourceDistArtifact:fileOnly?null:witness.dist.artifactId,sourceDistSha256:fileOnly?null:witness.dist.manifestSha256,
  run:process.env.GITHUB_RUN_ID,runner:process.env.ImageOS,rows:[],issues:[]};
const write=()=>fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');
const tk=(p,id)=>p.getByTestId(id);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const cvs=(p,id)=>tk(p,id),read=(p,id='simulation-canvas')=>cvs(p,id).evaluate((e,k)=>JSON.parse(e.dataset[k]||'null'),mod.marker);
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),
 'expected '+b+', got '+a+', relative tolerance '+t);
async function checkPublicSource(){
  if(fileOnly){assert.equal(git('-C','product','rev-parse','HEAD'),source);return;}
  assert.equal(git('merge-base',source,head),source);
  const whitelist=[
    /^\.github\/workflows\/v4-cl1-(?:integrated-(?:exact-dist|browser-evidence|offline)|x02-t02-evidence)\.yml$/,
    /^scripts\/requalification-cl1-(?:integrated-(?:evidence|offline)|x02-t02-evidence)\.mjs$/,
    /^scripts\/requalification-cl1-readback\.py$/,
    /^docs\/ui-reference-replica\/LUNA_CLOUD_1_[A-Z_0-9.-]+\.(?:md|json)$/,
    /^LUNA_CLOUD_1_RUN_STATE\.json$/
  ];
  const delta=git('diff','--name-only',source,head).split('\n').filter(Boolean);
  assert.ok(delta.every(f=>whitelist.some(rule=>rule.test(f))),'non-evidence change '+JSON.stringify(delta));
  const d='apps/web/dist';
  const list=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const p=path.join(dir,e.name);
    return e.isDirectory()?list(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(d,p),hash(fs.readFileSync(p))]];
  });
  const b=JSON.parse(fs.readFileSync(path.join(d,'t02-build-provenance.json'),'utf8'));
  assert.equal(b.source,source);assert.equal(b.sourceTree,witness.sourceTree);
  const files=list(d);
  assert.equal(files.length,witness.dist.files);
  assert.equal(hash(JSON.stringify(files)),witness.dist.manifestSha256);
  assert.equal(hash(fs.readFileSync(d+'/index.html')),witness.dist.indexSha256);
}
function canvasInkProbe(){
  const q=CanvasRenderingContext2D.prototype,frames=new WeakMap();
  const match=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
  const d=q.fillRect;
  q.fillRect=function(...a){if(match(this)&&a[0]===0&&a[1]===0){
    const m=this.getTransform();if(m.b===0&&m.c===0&&Math.abs(m.e)<1&&Math.abs(m.f)<1&&a[2]*m.a>=this.canvas.width-1&&a[3]*m.d>=this.canvas.height-1)frames.set(this,[]);
  }return Reflect.apply(d,this,a);};
  const f=q.fillText;
  q.fillText=function(...a){
    if(match(this)){
      const txt=String(a[0]),m=this.getTransform(),v=this.measureText(txt);
      const r=frames.get(this)??[];frames.set(this,r);
      const sx=Math.min(1,Number.isFinite(a[3])?a[3]/Math.max(1,v.width):1);
      if(r.length<500&&v.width>0)r.push({txt,font:this.font,fill:this.fillStyle,
        l:(a[1]-v.actualBoundingBoxLeft*sx)*m.a+m.e,r:(a[1]+v.actualBoundingBoxRight*sx)*m.a+m.e,
        t:(a[2]-v.actualBoundingBoxAscent)*m.d+m.f,b:(a[2]+v.actualBoundingBoxDescent)*m.d+m.f});
    }
    return Reflect.apply(f,this,a);
  };
  window.cl1Texture=e=>{
    const b=e.getBoundingClientRect(),sx=b.width/e.width,sy=b.height/e.height;
    return (frames.get(e.getContext('2d'))??[]).map(r=>({...r,l:b.left+r.l*sx,r:b.left+r.r*sx,t:b.top+r.t*sy,b:b.top+r.b*sy}));
  };
}
async function photo(p,row,tag,id='simulation-canvas'){
  await settle(p);
  const file=row.key+'--'+tag+'.png',b=await p.screenshot({path:path.join(root,file)});
  const c=await tk(p,id).evaluate(e=>{
    const r=e.getBoundingClientRect();
    return {ink:window.cl1Texture?.(e)??[],canvas:{l:r.left,r:r.right,t:r.top,b:r.bottom},dpr:devicePixelRatio,
      panels:Object.fromEntries(['right-control-panel','fullscreen-title','fullscreen-controls','fullscreen-formula'].flatMap(k=>{
        const n=document.querySelector('[data-testid="'+k+'"]');if(!n?.getClientRects().length)return [];
        const z=n.getBoundingClientRect();return [[k,{l:z.left,r:z.right,t:z.top,b:z.bottom}]];
      }))};
  });
  row.images.push({file,sha256:hash(b),dims:[b.readUInt32BE(16),b.readUInt32BE(20)],...c});
}
async function control(p,k,v,offline=false){
  const el=offline?tk(p,'sf-param-'+k):p.locator('#param-'+k);
  if(!offline){
    const d=el.locator('xpath=ancestor::details[1]');
    if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
  }
  if(typeof v==='number'){await el.fill(String(v));near(Number(await el.inputValue()),v);}
  else{await el.selectOption(v);assert.equal(await el.inputValue(),v);}
  await settle(p);
}
function emfCheck(s){
  assert.ok(s.emf.uiCurve.length>1);
  const outside=s.emfWiring==='voltmeter-across-source';
  near(s.emf.eFittedV,outside?s.E*s.rV/(s.rV+s.r):s.E);
  near(s.emf.rFittedOhm,outside?s.r*s.rV/(s.rV+s.r):s.r+s.rA);
  for(const {voltageV:U,currentA:I} of s.emf.uiCurve)near(U,outside?s.E-s.r*(I+U/s.rV):s.E-(s.r+s.rA)*I);
}
function halfCheck(s){
  const {rgMeasuredOhm:rg,rSeriesR1Ohm:r1,rgTrueOhm:r0}=s.half;
  const predicted=r0*r1/(r0+r1),parallel=r0*predicted/(r0+predicted);
  near(rg,predicted);
  near(s.halfSupply*parallel/(r1+parallel)/r0,s.halfSupply/(r1+r0)/2);
  assert.ok(rg<r0,'measured resistance should be biased below the true value');
}
function bulbCheck(s){
  const {voltageV:U,currentA:I,tap}=s.bulb;
  near(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(s.bulbWiring==='voltage-divider')near((s.E-U)/((1-tap)*s.R)-U/(tap*s.R),I,1e-6);
  else near(s.E-U,I*(1-tap)*s.R,1e-6);
}
function readInstrument(s){
  const v=Math.round(s.targetV*s.N)/s.N,m=Math.round(s.targetM*100)/100;
  near(s.instrument.vernierReadoutMm,v);
  near(s.instrument.microReadoutMm,m);
  assert.equal(s.instrument.vernierMainMm,Math.floor(v));
  assert.equal(s.instrument.microFixedHalfMmCount,Math.floor(m*2));
  return {requested:[s.targetV,s.targetM],readout:[v,m],caliperDivisions:s.N};
}
const R=8.31446261815324;
function checkCycle(s){
  assert.equal(s.t,0);assert.equal(s.outerTime,0);
  const c=s.cycle,car=s.mode==='cycle-carnot';
  if(car&&s.tHotK<=s.tColdK){
    assert.equal(s.cycleValid,0);
    assert.ok(!c.valid&&!c.segments.length&&!('sumWJ'in s)&&!('efficiencyPct'in s));
    return {valid:false,T_H:s.tHotK,T_C:s.tColdK};
  }
  assert.equal(s.cycleValid,1);assert.equal(c.segments.length,4);
  const segments=[];
  for(const [i,leg] of c.segments.entries()){
    const a=leg.points[0],b=leg.points.at(-1),next=c.segments[(i+1)%4].points[0];
    near(next.vL,b.vL);near(next.pKPa,b.pKPa);
    const n=car?i%2===0?1:5/3:null;
    let area=0;
    for(const [j,p] of leg.points.entries()){
      assert.ok(p.vL>0&&p.pKPa>0);
      if(n)near(p.vL**n*p.pKPa,a.vL**n*a.pKPa);
      else if(i%2)near(p.pKPa,a.pKPa);
      else near(p.vL,a.vL);
      if(j){const prev=leg.points[j-1];area+=(p.pKPa+prev.pKPa)*(p.vL-prev.vL)/2;}
    }
    const w=n===1?a.pKPa*a.vL*Math.log(b.vL/a.vL):n===null?area:(b.pKPa*b.vL-a.pKPa*a.vL)/(1-n);
    const Ta=a.pKPa*a.vL/(s.molesN*R),Tb=b.pKPa*b.vL/(s.molesN*R),du=1.5*s.molesN*R*(Tb-Ta);
    near(leg.wJ,w);near(leg.duJ,du);near(leg.qJ,w+du);near(area,w,.0015);
    segments.push({start:a,end:b,points:leg.points.length,W:w,dU:du,Q:w+du});
  }
  const sum=f=>segments.reduce((a,x)=>a+f(x),0),w=sum(x=>x.W),q=sum(x=>x.Q);
  near(w,q);near(sum(x=>x.dU),0);near(c.sumWJ,w);
  if(car){near(c.efficiency,1-s.tColdK/s.tHotK);assert.ok(w>0);}
  else assert.ok(w>0&&c.efficiency<c.carnotEfficiency);
  return {valid:true,segments,work:w,heat:q,efficiency:c.efficiency,temperatureRange:[s.minTemperatureK,s.maxTemperatureK]};
}
async function checkFormula(p,id,row){
  const h=tk(p,id);await h.waitFor({state:'visible'});
  const c=await h.evaluate(e=>{
    const a=[...e.querySelectorAll('.katex')];
    return {formulas:a.map(c=>({raw:c.querySelector('annotation')?.textContent,font:parseFloat(getComputedStyle(c).fontSize)})),
      errors:e.querySelectorAll('.katex-error').length,scroll:[e.clientHeight,e.scrollHeight,e.clientWidth,e.scrollWidth]};
  });
  assert.ok(c.formulas.length>0&&c.formulas.some(x=>x.raw?.trim())&&c.errors===0);
  row.formulas.push(c);
}
async function choose(p,id){
  const s=tk(p,'preset-select');
  if(!await s.isVisible()){
    await tk(p,'btn-tools-menu').click();await tk(p,'btn-tools-parameter-panel').click();
  }
  const a=await s.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value).sort());
  assert.deepEqual(a,[...mod.presets].sort());
  await s.selectOption(id);assert.equal(await s.inputValue(),id);
  await settle(p);
}
const test=(row,key,handler)=>Promise.resolve().then(handler).then(x=>{row.checks[key]='PASS';return x;},e=>{row.checks[key]='FAIL';row.errors.push(key+': '+String(e.stack??e));return null;});
async function speech(p,row,extra){
  await tk(p,'btn-fullscreen-speech').click();
  try{
    const b=tk(p,'btn-exit-fullscreen-speech');await b.waitFor();
    await photo(p,row,extra);
    await checkFormula(p,'fullscreen-formula',row);
  }finally{await tk(p,'btn-exit-fullscreen-speech').click();}
}
async function nativeSvg(p,row){
  const b=await read(p);
  await tk(p,'btn-export-studio').click();
  try{
    const p0=tk(p,'svg-preview-box');await p0.waitFor();
    const d=p.waitForEvent('download');await tk(p,'btn-download-svg').click();
    const f=row.key+'--native.svg';await (await d).saveAs(path.join(root,f));
    const bytes=fs.readFileSync(path.join(root,f)),raw=bytes.toString();
    assert.match(raw,/<svg(?:\s|>)/);assert.ok(!/(?:NaN|Infinity)|<script\b/.test(raw));
    const previewFile=row.key+'--svg-preview.png';
    const im=await p0.screenshot({path:path.join(root,previewFile)});
    row.svg={file:f,sha256:hash(bytes),bytes:bytes.length,previewFile,previewSha:hash(im)};
  }finally{await tk(p,'btn-close-export-studio').click();await settle(p);}
  assert.deepEqual(await read(p),b);
}
async function dragMeters(p,row){
  const sample=await read(p);
  for(const [k,key,n,other] of [
    ['caliperHandle','targetV','pxPerCaliperMm','targetM'],['microHandle','targetM','pxPerMicroMm','targetV']
  ]){
    const s=await read(p);readInstrument(s);
    const {x,y}=s[k],r=await tk(p,'simulation-canvas').boundingBox();
    const local=[x+r.x,y+r.y];
    assert.ok(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',local),'measurement handle is under an overlay '+k);
    await p.mouse.move(...local);await p.mouse.down();await p.mouse.move(local[0]+s[n]*2.4,local[1],{steps:8});await p.mouse.up();
    await settle(p);
    const end=await read(p);
    assert.ok(end[key]>s[key]+2&&end[key]<s[key]+3,'calibrated drag did not move requested measurement '+k);
    near(end[other],s[other]);readInstrument(end);
    row.handles??=[];row.handles.push({k,realPointer:local,sourceMm:s[key],targetMm:end[key],readout:readInstrument(end)});
  }
  await photo(p,row,'instrument-dragged');
  await control(p,'targetVernierMm',sample.targetV);await control(p,'targetMicrometerMm',sample.targetM);
  const calibrated=await read(p);near(calibrated.targetV,sample.targetV);near(calibrated.targetM,sample.targetM);
  await choose(p,row.preset);
  const stock=await read(p);near(stock.targetV,row.beforeInstrument.targetV);near(stock.targetM,row.beforeInstrument.targetM);
  row.restoreCalibrated=readInstrument(calibrated);row.restoreStock=readInstrument(stock);
}
async function electrical(p,row){
  row.observations=[];
  const apply=async(changes,check)=>{
    for(const [k,v] of changes)await control(p,k,v);
    const s=await read(p),proof=check(s);
    row.observations.push({changes,measured:proof??s});
    return s;
  };
  if(row.preset.startsWith('emf-')){
    for(const wiring of ['voltmeter-across-source','ammeter-in-series']){
      await apply([['rVoltmeterOhm',70],['emfWiring',wiring]],emfCheck);
      await speech(p,row,'wiring-'+wiring);
    }
  }else if(row.preset.startsWith('half-')){
    for(const v of [4.5,10.5])await apply([['rgTrueOhm',200],['halfBiasSupplyV',v]],halfCheck);
  }else if(row.preset.startsWith('bulb-')){
    for(const wiring of ['voltage-divider','current-limit']){
      await apply([['rheostatTapFrac',.65],['bulbWiring',wiring]],bulbCheck);
      await speech(p,row,'bulb-'+wiring);
    }
  }else{
    row.beforeInstrument=await read(p);
    await apply([['vernierDivisions','50'],['targetVernierMm',12.989],['targetMicrometerMm',5.994]],readInstrument);
    await photo(p,row,'instrument-before-round');
    await apply([['targetVernierMm',12.991],['targetMicrometerMm',5.996]],readInstrument);
    await photo(p,row,'instrument-after-round');
    await test(row,'actual-pointer-drags',()=>dragMeters(p,row));
  }
}
function mdFrame(s,base){
  assert.equal(s.gasSpeeds.length,s.particleCountN);assert.equal(s.pollenCount,Number(s.brownianPollen));
  assert.ok(s.wallGap>=-1e-10&&s.gasSpeeds.every(x=>Number.isFinite(x)&&x>=0));
  near(s.t,s.outerTime);near(s.kineticEnergy,base.kineticEnergy);
  const energy=s.gasSpeeds.reduce((a,v)=>a+v*v/2,0);
  assert.ok(energy<=s.kineticEnergy+1e-8);
  if(!s.brownianPollen)near(energy,s.kineticEnergy);
  if(s.t>0)near(s.wallPressure,s.wallImpulseTotal/(4*s.boxSize*s.t));
  return {t:s.t,energy,wallImpulse:s.wallImpulseTotal,wallPressure:s.wallPressure,collisions:s.collisions,
    trail:s.trailCount,gap:s.wallGap,minSpeed:Math.min(...s.gasSpeeds),maxSpeed:Math.max(...s.gasSpeeds)};
}
async function md(p,row){
  const initial=await read(p);assert.equal(initial.t,0);assert.equal(initial.wallPressure,undefined);
  const bar=tk(p,'topbar-transport'),play=bar.getByTestId('btn-play-pause');
  await bar.getByRole('combobox',{name:'播放倍速'}).selectOption('1');
  await p.evaluate(()=>{
    let f,pre=null;
    const frames=[];
    const cb=ts=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.thermalRendered||'null');
      if(s&&s.t!==pre&&frames.length<800){frames.push({ts,s});pre=s.t;}
      f=requestAnimationFrame(cb);
    };
    f=requestAnimationFrame(cb);window.cl1ReadMd=()=>{cancelAnimationFrame(f);return frames;};
  });
  const frozen=async(end)=>{
    assert.equal(await play.getAttribute('aria-label'),'运行');await play.click();
    await p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.thermalRendered||'null')?.t>=t,end,{timeout:25000});
    await play.click();await settle(p);
    const now=await read(p);await p.waitForTimeout(160);assert.deepEqual(await read(p),now);
    await photo(p,row,'md-'+String(end).replace('.','p'));
    return now;
  };
  let real;
  try{row.windows=[];for(const t of [1,2.5,4])row.windows.push(mdFrame(await frozen(t),initial));}
  finally{
    real=await p.evaluate(()=>window.cl1ReadMd());
    const f=row.key+'--native-raf.json',body=Buffer.from(JSON.stringify(real));
    fs.writeFileSync(path.join(root,f),body);row.trace={file:f,sha256:hash(body),samples:real.length,frames:[]};
  }
  assert.ok(real.length>=45);
  const points=real.map(q=>mdFrame(q.s,initial));
  const maxGap=Math.max(...points.slice(1).map((s,i)=>s.t-points[i].t));
  assert.ok(maxGap>0&&maxGap<.25&&points.at(-1).t>=4);
  row.trace.scope={start:points[0].t,end:points.at(-1).t,maxGap,
    maxEnergyRelativeError:Math.max(...real.map(x=>x.s.energyRelativeError))};
  for(let j=1;j<row.windows.length;j++){
    const a=row.windows[j-1],b=row.windows[j];
    assert.ok(b.collisions>a.collisions&&b.wallImpulse>a.wallImpulse);
    b.intervalPressure=(b.wallImpulse-a.wallImpulse)/(4*initial.boxSize*(b.t-a.t));
  }
  await bar.getByTestId('btn-reset').click();await settle(p);assert.deepEqual(await read(p),initial);
  await bar.getByTestId('btn-step').click();await settle(p);
  const once=await read(p);assert.ok(once.t>0&&once.t<.05);
  await p.waitForTimeout(125);assert.deepEqual(await read(p),once);
  await bar.getByTestId('btn-reset').click();await settle(p);assert.deepEqual(await read(p),initial);
}
async function cycles(p,row){
  const t=tk(p,'topbar-transport');
  assert.ok(await t.getByTestId('btn-play-pause').isDisabled()&&await t.getByTestId('btn-step').isDisabled());
  row.cycleBefore=checkCycle(await read(p));
  const action={
    'carnot-ideal-cycle':['tHotK',700],
    'carnot-crossed-reservoirs':['tHotK',500],
    'rect-pv-thermo-cycle':['compressionRatioV2OverV1',3.4],
    'rect-pv-wide':['rectPressureRatio',3.4]
  }[row.preset];
  await control(p,...action);
  const after=await read(p);near(after[action[0]],action[1]);row.cycleAfter=checkCycle(after);
  if(row.preset==='carnot-crossed-reservoirs')assert.ok(!row.cycleBefore.valid&&row.cycleAfter.valid);
  await speech(p,row,'changed-pv');
  await choose(p,row.preset);
  assert.deepEqual(checkCycle(await read(p)),row.cycleBefore);
}
async function focusedInteraction(p,row){
  const inStudio=await read(p),main=tk(p,'simulation-canvas');
  assert.equal(inStudio.t,0);
  const aside=tk(p,'right-control-panel');
  const group=aside.getByText(/更多参数与图层/).locator('xpath=ancestor::details[1]');
  const layer=code==='X02'?'MNA 误差曲线 / 刻度尺视图':'真实分子盒 / 循环路径';
  if(!await group.evaluate(e=>e.open))await group.locator('summary').click();
  const cb=group.getByRole('checkbox',{name:layer,exact:true});
  await cb.scrollIntoViewIfNeeded();
  await p.mouse.move(1,1);await settle(p);
  const pixels=()=>main.evaluate(async e=>{
    const b=e.getContext('2d').getImageData(0,0,e.width,e.height).data,
      raw=new Uint8Array(await crypto.subtle.digest('SHA-256',b));
    return [...raw].map(n=>n.toString(16).padStart(2,'0')).join('');
  });
  const before=await pixels();
  await cb.uncheck();await p.mouse.move(1,1);await settle(p);const off=await pixels();
  await cb.check();await p.mouse.move(1,1);await settle(p);const restored=await pixels();
  assert.notEqual(off,before);assert.equal(restored,before);
  row.layer={name:layer,before,off,restored};
  assert.deepEqual(await read(p),inStudio);
  const bb=await main.boundingBox(),x=bb.x+bb.width*.37,y=bb.y+bb.height*.43;
  assert.ok(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',[x,y]));
  await p.mouse.move(x,y);await p.mouse.down({button:'middle'});await p.mouse.move(x+47,y-31,{steps:5});await p.mouse.up({button:'middle'});
  await p.mouse.wheel(0,-170);await p.mouse.move(1,1);await settle(p);
  const manual=await tk(p,'viewport-zoom-badge').textContent();assert.ok(manual&&manual!=='100%');
  assert.equal((await read(p)).t,inStudio.t);
  await tk(p,'btn-reset-view').click();await settle(p);
  assert.equal(await tk(p,'viewport-zoom-badge').textContent(),'100%');
  assert.deepEqual(await read(p),inStudio);
  row.cameraManual=manual;
}
async function focusedStory(p,row){
  await tk(p,'btn-fullscreen-speech').click();await tk(p,'btn-exit-fullscreen-speech').waitFor();
  try{
    const togg=tk(p,'btn-toggle-story'),pg=tk(p,'story-progress');
    await togg.click();await pg.waitFor();
    const first=await pg.textContent();
    assert.match(first??'',/^1\/\d+$/);
    await photo(p,row,'story-first');
    await tk(p,'btn-story-next').click();
    await p.waitForFunction(()=>/^2\/\d+$/.test(document.querySelector('[data-testid="story-progress"]')?.textContent??''));
    row.story={first,second:await pg.textContent(),caption:await tk(p,'story-caption').textContent()};
    await photo(p,row,'story-second');await checkFormula(p,'fullscreen-formula',row);
    await togg.click();
  }finally{
    if(await tk(p,'app-shell').getAttribute('data-app-mode')==='story')await tk(p,'btn-toggle-story').click();
    await tk(p,'btn-exit-fullscreen-speech').click();
  }
  assert.equal(await tk(p,'app-shell').getAttribute('data-app-mode'),'studio');
}
async function recordMdClip(p,row){
  const context=p.context(),cdp=await context.newCDPSession(p),files=[];
  const bar=tk(p,'topbar-transport'),play=bar.getByTestId('btn-play-pause');
  const b0=await read(p);assert.equal(b0.t,0);
  await cdp.send('Page.enable');
  cdp.on('Page.screencastFrame',({sessionId,data,metadata})=>{
    cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    if(files.length>=120)return;
    const b=Buffer.from(data,'base64'),file=row.key+'--cdp-'+String(files.length).padStart(3,'0')+'.jpg';
    fs.writeFileSync(path.join(root,file),b);
    files.push({file,sha256:hash(b),timestamp:metadata.timestamp});
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1000,maxHeight:560,everyNthFrame:3});
  try{
    await play.click();
    await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.thermalRendered||'null')?.t>=1.6,null,{timeout:22000});
    await play.click();await settle(p);
    row.clipFinal=mdFrame(await read(p),b0);
  }finally{
    await cdp.send('Page.stopScreencast');await cdp.detach();
    const file=row.key+'--cdp-index.json',body=JSON.stringify({source:row.key,frames:files});
    fs.writeFileSync(path.join(root,file),body);
    row.trace={file,sha256:hash(body),frames:files,samples:0};
  }
  assert.ok(files.length>=12&&row.clipFinal.t>=1.6&&row.clipFinal.collisions>0);
  await photo(p,row,'clip-paused-end');
  await bar.getByTestId('btn-reset').click();await settle(p);
  assert.deepEqual(await read(p),b0);
}
async function measureFormulaTail(p,row){
  await tk(p,'btn-fullscreen-speech').click();
  try{
    const host=tk(p,'fullscreen-formula');await host.waitFor();
    const a=await host.evaluate(e=>{
      const ka=e.querySelectorAll('.katex-html'),end=ka[ka.length-1];
      if(!end)return null;
      const p0=e.scrollTop, initial=e.scrollHeight-e.clientHeight;
      end.scrollIntoView({block:'end',inline:'nearest'});
      const r=e.getBoundingClientRect(),ink=end.getBoundingClientRect();
      return {before:p0,after:e.scrollTop,requiredVerticalScroll:initial,readable:ink.top>=Math.max(0,r.top)-2&&ink.bottom<=Math.min(innerHeight,r.bottom)+2,
        notes:'Genuine native scroll position and last Katex ink.'};
    });
    assert.ok(a?.readable,'actual mobile formula tail not reachable');
    row.formulaTail=a;
    await photo(p,row,'speech-tail');
  }finally{await tk(p,'btn-exit-fullscreen-speech').click();}
}

function errors(p,row,origin){
  p.on('pageerror',e=>row.errors.push('pageerror:'+e.message));
  p.on('console',m=>{if(m.type()==='error')row.errors.push('console:'+m.text());});
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(!origin||!r.url().startsWith(origin+'/')))row.errors.push('network:'+r.url());});
  p.on('response',r=>{if(r.status()>=400&&origin&&r.url().startsWith(origin+'/'))row.errors.push('http:'+r.status()+':'+r.url());});
}
let browser,server,origin;
async function browserCase(index,tag){
  const preset=mod.presets[index],[width,height,deviceScaleFactor,theme]=named[tag];
  const row={key:code+'-'+preset+'-'+tag,preset,view:tag,model:mod.model,images:[],formulas:[],checks:{},errors:[]};
  report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor,acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
  try{
    const p=await ctx.newPage();p.setDefaultTimeout(10000);errors(p,row,origin);await p.addInitScript(canvasInkProbe);
    const go=await test(row,'stock-actual',async()=>{
      await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(mod.model),{waitUntil:'domcontentloaded',timeout:20000});
      await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,mod.model);
      if(await p.locator('html').getAttribute('data-theme')!==theme){
        await tk(p,'btn-tools-menu').click();await tk(p,'btn-theme').click();
        await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
        if(await tk(p,'tools-menu').isVisible())await tk(p,'btn-tools-menu').click();
      }
      await choose(p,preset);
      const marker=await read(p);assert.ok(marker,'painted real state missing');
      assert.equal(marker.t,0);
      row.initial={mode:marker.mode,time:marker.t};
      if(width<900)await tk(p,'btn-close-parameter-panel').click();
      await photo(p,row,'studio');
      return true;
    });
    if(!go)return;
    if(gapOnly){
      if(code==='X02')await test(row,'instrument-restore-and-drag',()=>electrical(p,row));
      if(tag==='hd')await test(row,'real-layer-and-camera',()=>focusedInteraction(p,row));
      if(scope==='T02-MD')await test(row,'actual-browser-frame-clip',()=>recordMdClip(p,row));
      if(tag==='phone')await test(row,'actual-formula-tail',()=>measureFormulaTail(p,row));
      if(tag==='hd')await test(row,'stock-story-nav',()=>focusedStory(p,row));
      return;
    }
    if(tag==='hd'){
      if(code==='X02')await test(row,'instrument-or-circuit-control',()=>electrical(p,row));
      else if(scope==='T02-MD')await test(row,'true-simulation-raf',()=>md(p,row));
      else await test(row,'cycle-control-and-oracle',()=>cycles(p,row));
      if((code==='X02'&&[0,3].includes(index))||(scope==='T02-MD'&&index===3)||(scope==='T02-PV'&&[2,5].includes(index)))
        await test(row,'download-native-svg',()=>nativeSvg(p,row));
    }
    await test(row,'speech-and-latex',()=>speech(p,row,'speech'));
  }catch(e){row.errors.push(String(e.stack??e));}
  finally{
    await ctx.close();write();
    console.log('CL1_NEXT '+JSON.stringify({key:row.key,checks:row.checks,images:row.images.length,trace:row.trace?.scope??null,
      timeline:row.trace?.samples??null,svg:row.svg?.sha256??null,errors:row.errors.map(t=>t.split('\n')[0])}));
  }
}
async function openOffline(){
  const f=mod.model+'.html',b=fs.readFileSync(path.join(root,f));
  const initial=code==='X02'?'caliper-micrometer-drill':'kinetic-md-300-maxwell';
  const row={key:code+'-file',model:mod.model,preset:initial,images:[],formulas:[],checks:{},errors:[],
    html:{file:f,bytes:b.length,gzip:gzipSync(b).length,sha256:hash(b)}};
  report.rows.push(row);
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1024,height:571},deviceScaleFactor:1,locale:'zh-CN'});
  try{
    const p=await ctx.newPage();errors(p,row,null);p.setDefaultTimeout(11000);await p.addInitScript(canvasInkProbe);
    await test(row,'real-file-collected',async()=>{
      await p.goto(pathToFileURL(path.join(root,f)).href,{waitUntil:'load'});
      assert.ok(p.url().startsWith('file:'));
      assert.equal(await tk(p,'singlefile-shell').getAttribute('data-model-id'),mod.model);
      if(await tk(p,'sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await tk(p,'sf-toggle-parameters').click();
      await checkFormula(p,'sf-parameter-panel',row);
      await photo(p,row,'opening','sf-canvas');
      if(code==='X02'){
        const a=readInstrument(await read(p,'sf-canvas'));
        await control(p,'vernierDivisions','50',true);
        await control(p,'targetVernierMm',12.991,true);await control(p,'targetMicrometerMm',5.996,true);
        const b=readInstrument(await read(p,'sf-canvas'));assert.deepEqual(b.readout,[13,6]);
        row.instrument={before:a,after:b};
      }else{
        const a=await read(p,'sf-canvas');assert.equal(a.t,0);
        const b=tk(p,'sf-play-pause');await b.click();
        await p.waitForFunction(()=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)>.15,null,{timeout:15000});
        await b.click();await settle(p);
        const frozen=await read(p,'sf-canvas');
        await p.waitForTimeout(150);assert.deepEqual(await read(p,'sf-canvas'),frozen);
        row.molecular={pauseSample:mdFrame(frozen,a)};
        const preset=tk(p,'sf-f02-presets');await preset.selectOption('carnot-crossed-reservoirs');await settle(p);
        row.invalid=checkCycle(await read(p,'sf-canvas'));assert.equal(row.invalid.valid,false);
        assert.ok(await b.isDisabled(),'invalid analytic cycle starts moving');
      }
      await checkFormula(p,'sf-parameter-panel',row);await photo(p,row,'after','sf-canvas');
      assert.deepEqual(row.errors,[]);
    });
  }finally{await ctx.close();write();console.log('CL1_NEXT_FILE '+JSON.stringify({key:row.key,checks:row.checks,html:row.html,errors:row.errors.map(t=>t.split('\n')[0])}));}
}
try{
  await checkPublicSource();
  browser=await chromium.launch({headless:true,...(process.env.CL1_CHROME==='1'?{channel:'chrome'}:{})});
  report.browser=browser.version();
  if(fileOnly)await openOffline();
  else{
    const r=await startDistServer();origin=r.origin;server=r.server;
    const select=gapOnly?{X02:[[3,'hd']], 'T02-MD':[[3,'hd']], 'T02-PV':[[6,'phone']]}[scope]:cases[scope];
    for(const [index,tag] of select)await browserCase(index,tag);
    assert.equal(report.rows.length,select.length);
  }
  if(report.rows.some(x=>x.errors.length))process.exitCode=1;
}catch(e){report.issues.push(String(e.stack??e));process.exitCode=1;}
finally{write();await browser?.close();if(server)await new Promise(r=>server.close(r));}
