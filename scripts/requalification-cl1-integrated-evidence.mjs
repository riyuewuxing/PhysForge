import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const options={
  N01:{model:'modern-photoelectric-compton',marker:'quantumRendered',presets:[
    'photoelectric-sodium-violet','photoelectric-red-below-cutoff','compton-molybdenum-90deg',
    'photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped',
    'compton-forward-zero','compton-backscatter','compton-short-xray']},
  N02:{model:'modern-rutherford-bohr',marker:'atomicRendered',presets:[
    'rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation']},
  O01:{model:'optics-wave-interference',marker:'waveOpticsRendered',presets:[
    'air-wedge-flat-fringes','air-wedge-concave-defect','newtons-rings-standard','grating-missing-order-3',
    'wedge-zero-angle','wedge-convex-defect','newton-bright-center','grating-rational-missing',
    'grating-single-slit','grating-overlap-invalid','newton-dense-outer-rings']},
  S01:{model:'stse-tokamak-magnetic-mirror',marker:'s01Rendered',presets:[
    'mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']}
};
const views={
  hd:[1280,720,1,'chalkboard'], desktop:[1920,1080,1,'chalkboard'],
  qhd:[2560,1440,1,'chalkboard'], uhd:[3840,2160,1,'chalkboard'],
  compact:[1024,571,1,'chalkboard'], phone:[390,844,2,'chalkboard'],
  projector:[1920,1080,1,'projector']
};
const matrix={
  'N01-photo':['N01',[0,1,3,4,5],[[0,'desktop'],[0,'compact'],[1,'phone'],[4,'qhd'],[5,'uhd'],[1,'projector']]],
  'N01-compton':['N01',[2,6,7,8],[[2,'desktop'],[6,'compact'],[6,'phone'],[8,'qhd'],[7,'uhd'],[7,'projector']]],
  'N02':['N02',[0,1,2],[[0,'desktop'],[0,'qhd'],[1,'uhd'],[2,'compact'],[2,'phone'],[1,'projector']]],
  'O01-axis':['O01',[0,1,2,4,5,6,10],[[4,'desktop'],[4,'uhd'],[4,'phone'],[4,'compact'],[4,'projector'],[0,'compact'],[5,'qhd'],[10,'compact']]],
  'S01':['S01',[0,1,2],[[0,'desktop'],[0,'qhd'],[0,'uhd'],[1,'compact'],[0,'phone'],[2,'projector']]]
};
const shard=process.argv[2],spec=matrix[shard];
assert.ok(spec,'specify a CL1 shard');
const [code,stock,screens]=spec,mod=options[code];
const kind=process.env.CL1_MODE||'online';
const recheck=process.env.CL1_RECHECK==='1';
assert.ok(['online','offline'].includes(kind));
const rawDir=path.resolve('artifacts/cl1-evidence',shard+(kind==='offline'?'-offline':''));
fs.mkdirSync(rawDir,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const head=git('rev-parse','HEAD');
const witness=JSON.parse(fs.readFileSync('docs/ui-reference-replica/LUNA_CLOUD_1_INTEGRATED_DIST_20261205.json','utf8'));
const source=process.env.CL1_PRODUCT||witness.source;
assert.equal(git('rev-parse',source+'^{tree}'),witness.sourceTree);
assert.equal(git('merge-base',source,head),source);
const exactAuditPaths=new Set([
  'LUNA_CLOUD_1_RUN_STATE.json',
  '.github/workflows/v4-cl1-integrated-exact-dist.yml',
  '.github/workflows/v4-cl1-integrated-browser-evidence.yml',
  '.github/workflows/v4-cl1-integrated-offline.yml',
  '.github/workflows/v4-cl1-x02-t02-evidence.yml',
  'scripts/requalification-cl1-integrated-evidence.mjs',
  'scripts/requalification-cl1-integrated-offline.mjs',
  'scripts/requalification-cl1-x02-t02-evidence.mjs',
  'scripts/requalification-cl1-readback.py'
]);
const diff=git('diff','--name-only',source,head).split('\n').filter(Boolean);
assert.ok(diff.every(f=>exactAuditPaths.has(f)||f.startsWith('docs/ui-reference-replica/LUNA_CLOUD_1_')),'unexpected runtime or runner change '+JSON.stringify(diff));
const root='apps/web/dist';
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const p=path.join(dir,e.name);
  assert.ok(e.isDirectory()||e.isFile(),'not a regular member '+p);
  return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];
});
let build=null;
if(kind==='online'){
  build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json','utf8'));
  assert.equal(build.source,source);assert.equal(build.sourceTree,witness.sourceTree);
  assert.equal(build.runId,String(witness.run));assert.equal(build.base,'/PhysForge/');
  const dist=walk(root);
  assert.equal(dist.length,witness.dist.files);
  assert.equal(hash(JSON.stringify(dist)),witness.dist.manifestSha256);
  assert.equal(build.distSha256,witness.dist.manifestSha256);
  assert.equal(hash(fs.readFileSync(root+'/index.html')),witness.dist.indexSha256);
  assert.equal(build.indexSha256,witness.dist.indexSha256);
}
const report={
  auditCommit:head,product:source,sourceTree:witness.sourceTree,code,shard,kind,build,
  inputZip:kind==='online'?witness.dist.zipSha256:null,rawArtifactScope:'Cloud desktop/phone CSS layouts, not hardware and not final strict.',
  runId:process.env.GITHUB_RUN_ID??null,runnerImage:process.env.ImageOS??null,runnerImageVersion:process.env.ImageVersion??null,
  browser:null,rows:[],notes:[],failures:[],createdAt:new Date().toISOString()
};
const write=()=>fs.writeFileSync(path.join(rawDir,'report.json'),JSON.stringify(report,null,2)+'\n');
const tk=(p,id)=>p.getByTestId(id);
const canvas=(p,mode)=>mode==='S01'?tk(p,'three-stage-container'):tk(p,'simulation-canvas');
const clock=s=>s?.outerTime??s?.t;
const cls=(x,y,tol=1e-8)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=tol,
  'oracle actual='+x+' expected='+y+' absolute tolerance='+tol);
const box=(p,id)=>tk(p,id).boundingBox();
const pauseBtn=p=>tk(p,'fullscreen-controls').getByTestId('btn-play-pause');
const active=p=>tk(p,'app-shell').getAttribute('data-app-mode');
const settle=p=>p.evaluate(async()=>{
  await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
});
const sample=async p=>{
  const c=canvas(p,code);const h=await c.evaluate((e,k)=>e.dataset[k],mod.marker);
  assert.ok(h,'missing painted state: '+mod.marker);return JSON.parse(h);
};
const waitPaint=(p,predicate,key,value)=>p.waitForFunction(([marker,three,predicate,key,value])=>{
  const n=document.querySelector('[data-testid="'+(three?'three-stage-container':'simulation-canvas')+'"]');
  if(!n?.dataset[marker])return false;
  const s=JSON.parse(n.dataset[marker]),t=s.outerTime??s.t;
  if(predicate==='exists')return Number.isFinite(t);
  if(predicate==='equals')return s[key]===value;
  if(predicate==='time')return t>=value;
  if(predicate==='event')return !!s[key];
  return false;
},[mod.marker,code==='S01',predicate,key,value],{timeout:25000});
async function menu(p,open=true){
  const m=tk(p,'tools-menu'),b=tk(p,'btn-tools-menu');
  if(await m.isVisible()!==open)await b.click();
}
async function panel(p){
  const select=tk(p,'preset-select');
  if(!await select.isVisible()){
    await menu(p);
    await tk(p,'btn-tools-parameter-panel').click();
  }
  await select.waitFor({state:'visible'});return select;
}
async function ensure3D(p){
  if(code!=='S01')return;
  const c=tk(p,'three-stage-container');
  if(!await c.isVisible()){
    if(await active(p)==='studio'){await menu(p);await tk(p,'btn-view-3d').click();await menu(p,false);}
    else await tk(p,'btn-view-3d-fullscreen').click();
  }
  await c.waitFor({state:'visible',timeout:24000});
  await p.waitForFunction(()=>
    document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT==='0',null,{timeout:20000});
}
async function setPreset(p,id){
  const select=await panel(p);
  const actual=await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value).sort());
  assert.deepEqual(actual,[...mod.presets].sort(),'actual stock list mismatch');
  await select.selectOption(id);
  assert.equal(await select.inputValue(),id);
  await settle(p);
  await ensure3D(p);
  await waitPaint(p,'exists');
  assert.equal(clock(await sample(p)),0,'stock should start paused at initial time');
  return actual;
}
async function setControl(p,key,value){
  const input=key==='halfWaveLoss'?tk(p,'right-control-panel').getByRole('checkbox',{name:'两反射束相对相移 π',exact:true}):p.locator('#param-'+key);
  await input.waitFor({state:'attached'});
  const details=input.locator('xpath=ancestor::details[1]');
  if(await details.count()&&!await details.evaluate(e=>e.open))await details.locator('summary').click();
  await input.scrollIntoViewIfNeeded();
  if(typeof value==='boolean')await input.setChecked(value);
  else if(typeof value==='number')await input.fill(String(value));
  else await input.selectOption(String(value));
  if(typeof value==='boolean')assert.equal(await input.isChecked(),value);
  else if(typeof value==='number')cls(+await input.inputValue(),value,1e-8);
  else assert.equal(await input.inputValue(),value);
  await settle(p);
}
async function stage(p,on){
  await tk(p,on?'btn-fullscreen-speech':'btn-exit-fullscreen-speech').click();
  await tk(p,on?'btn-exit-fullscreen-speech':'btn-fullscreen-speech').waitFor({state:'visible'});
  assert.equal(await active(p),on?'stage':'studio');
  await settle(p);
}
function installInk(){
  const proto=CanvasRenderingContext2D.prototype,cache=new WeakMap();
  const tracked=c=>c.canvas.dataset.testid==='simulation-canvas'||c.canvas.dataset.testid==='sf-canvas';
  const clear=proto.clearRect;
  proto.clearRect=function(...args){
    if(tracked(this)&&args[0]===0&&args[1]===0)cache.set(this,[]);
    return Reflect.apply(clear,this,args);
  };
  const background=proto.fillRect;
  proto.fillRect=function(...args){
    if(tracked(this)&&args[0]===0&&args[1]===0){
      const m=this.getTransform();
      if(m.b===0&&m.c===0&&Math.abs(m.e)<1&&Math.abs(m.f)<1&&args[2]*m.a>=this.canvas.width-1&&args[3]*m.d>=this.canvas.height-1)cache.set(this,[]);
    }
    return Reflect.apply(background,this,args);
  };
  const fill=proto.fillText;
  proto.fillText=function(...args){
    if(tracked(this)){
      const a=cache.get(this)??[];cache.set(this,a);
      const [s,x,y,maxW]=args,m=this.measureText(String(s)),matrix=this.getTransform();
      const factor=Number.isFinite(maxW)&&maxW>0?Math.min(1,maxW/m.width):1;
      if(a.length<700&&m.width>0&&matrix.b===0&&matrix.c===0){
        a.push({s:String(s),font:this.font,color:this.fillStyle,
          px:x*matrix.a+matrix.e,py:y*matrix.d+matrix.f,
          l:(x-m.actualBoundingBoxLeft*factor)*matrix.a+matrix.e,r:(x+m.actualBoundingBoxRight*factor)*matrix.a+matrix.e,
          t:(y-m.actualBoundingBoxAscent)*matrix.d+matrix.f,b:(y+m.actualBoundingBoxDescent)*matrix.d+matrix.f});
      }
    }
    return Reflect.apply(fill,this,args);
  };
  window.cl1ReadInk=(el)=>{
    const c=el.getContext('2d'),r=el.getBoundingClientRect();
    if(!c)return [];
    const sx=r.width/el.width,sy=r.height/el.height;
    return (cache.get(c)??[]).map(q=>({...q,px:r.left+q.px*sx,py:r.top+q.py*sy,
      l:r.left+q.l*sx,r:r.left+q.r*sx,t:r.top+q.t*sy,b:r.top+q.b*sy}));
  };
}
function meta(){
  const a=document.querySelector('[data-testid="app-shell"]');
  const ids=['topbar','right-control-panel','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud',
    'stage-tool-dock','floating-scope-dock','three-stage-container','simulation-canvas'];
  const rects={};const rect=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height};};
  for(const id of ids){
    const e=document.querySelector('[data-testid="'+id+'"]');
    if(e?.getClientRects().length){const q=rect(e);if(q.w>0&&q.h>0)rects[id]=q;}
  }
  const cn=document.querySelector('[data-testid="simulation-canvas"]')??document.querySelector('[data-testid="sf-canvas"]');
  const th=document.querySelector('[data-testid="three-stage-container"]');
  const ink=cn?window.cl1ReadInk?.(cn)??[]:[];
  const geometry=th?Object.fromEntries(Object.entries(th.dataset).filter(([k])=>k.startsWith('s01')||/(conductor|fieldLine)Count/.test(k))):{};
  return {view:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},theme:document.documentElement.dataset.theme,
    appMode:a?.dataset.appMode??'offline',realModel:a?.dataset.modelId??null,rects,ink,geometry,
    formulaErrors:document.querySelectorAll('.katex-error').length};
}
async function snap(p,row,label){
  await settle(p);
  const file=row.key+'--'+label+'.png',abs=path.join(rawDir,file);
  const b=await p.screenshot({path:abs,timeout:25000});
  const measured=await p.evaluate(meta);
  const dims=[b.readUInt32BE(16),b.readUInt32BE(20)],vp=measured.view;
  assert.deepEqual(dims,[vp.width*vp.dpr,vp.height*vp.dpr],'wrong screenshot dimensions');
  const item={label,file,sha256:hash(b),bytes:b.length,dims,...measured};
  row.images.push(item);return item;
}
async function verifyFormula(p,row,selector,label){
  const host=tk(p,selector);
  const m=await host.evaluate(h=>{
    const bounds=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height};};
    const vis=e=>e.getClientRects().length>0&&e.clientWidth>0;
    const rows=[...h.querySelectorAll('.pf-katex-row,.pf-live-formula-markup')].filter(vis);
    const enclosing=[];
    for(let e=h;e&&e!==document.body;e=e.parentElement)if(/auto|scroll/.test(getComputedStyle(e).overflowY))enclosing.push(e);
    const rec=rows.map(e=>{
      const k=e.querySelector('.katex'),glyphs=k?.querySelector('.katex-html'),a=k?.querySelector('annotation');
      const ink=glyphs?bounds(glyphs):null;
      let x=e;while(x!==h&&!/auto|scroll/.test(getComputedStyle(x).overflowX)){x=x.parentElement??h;}
      return {latex:a?.textContent??null,ink,error:!!e.querySelector('.katex-error'),
        font:k?Number.parseFloat(getComputedStyle(k).fontSize):null,scrollWidth:x.scrollWidth,clientWidth:x.clientWidth,local:bounds(x),isLive:e.matches('.pf-live-formula-markup')};
    });
    const clip=enclosing.map(e=>({box:bounds(e),scrollHeight:e.scrollHeight,height:e.clientHeight,scrollTop:e.scrollTop}));
    return {rows:rec,clip,viewport:heightAndWidth(),host:bounds(h),actualKaTex:h.querySelectorAll('.katex-html').length};
    function heightAndWidth(){return {width:innerWidth,height:innerHeight};}
  });
  row.formulas[label]=m;
  assert.ok(m.actualKaTex>0&&m.rows.length>0,label+' formula is not actual rendered KaTeX');
  for(const q of m.rows)assert.ok(q.latex&&q.ink?.w>0&&q.ink?.h>0&&!q.error&&q.font>0,'invalid LaTeX/ink '+JSON.stringify(q));
  if(selector!=='fullscreen-formula')return;
  const tail=host.locator('.pf-katex-row:visible,.pf-live-formula-markup:visible').last();
  const anyScroll=m.clip.some(q=>q.scrollHeight>q.height+1)||m.rows.some(q=>q.scrollWidth>q.clientWidth+1);
  if(!anyScroll)return;
  const trace=await tail.evaluate(e=>{
    const rec=()=>{
      const c=e.closest('[data-testid="fullscreen-formula"]'),k=e.querySelector('.katex-html');
      const a=c.getBoundingClientRect(),b=k.getBoundingClientRect();
      let l=Math.max(0,a.left),r=Math.min(innerWidth,a.right),t=Math.max(0,a.top),d=Math.min(innerHeight,a.bottom);
      const scroll=[];
      for(let n=e;n&&n!==c.parentElement;n=n.parentElement){
        const s=getComputedStyle(n),q=n.getBoundingClientRect();
        if(/auto|scroll|hidden|clip/.test(s.overflowX)){l=Math.max(l,q.left);r=Math.min(r,q.right);}
        if(/auto|scroll|hidden|clip/.test(s.overflowY)){t=Math.max(t,q.top);d=Math.min(d,q.bottom);}
        if(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)scroll.push({x:n.scrollLeft,y:n.scrollTop,w:n.scrollWidth,h:n.scrollHeight});
      }
      return {tailInk:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},clip:{l,r,t,d},scroll};
    };
    const prior=rec(),restore=[];
    e.scrollIntoView({block:'end',inline:'end'});
    for(let x=e;x&&!x.matches('[data-testid="fullscreen-formula"]');x=x.parentElement){
      if(x.scrollWidth>x.clientWidth+1&&/auto|scroll/.test(getComputedStyle(x).overflowX)){
        restore.push({x,left:x.scrollLeft});x.scrollLeft=x.scrollWidth;
      }
    }
    const end=rec();
    return {prior,end,tailXReachable:end.tailInk.right<=end.clip.r+2&&end.tailInk.right>=end.clip.l,
      tailYReachable:end.tailInk.bottom<=end.clip.d+2&&end.tailInk.bottom>=end.clip.t};
  });
  m.tail=trace;
  await snap(p,row,label+'-formula-tail');
  assert.ok(trace.tailXReachable&&trace.tailYReachable,'actual KaTeX tail inaccessible '+JSON.stringify(trace));
}
function auditInk(item){
  const stage=item.rects['simulation-canvas'];if(!stage)return {textCount:0,outside:[],overlap:[],axisZeroOne:[]};
  const labels=item.ink.filter(q=>q.r-q.l>.05&&q.b-q.t>.05);
  const intersection=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>.6&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>.6;
  const outside=labels.filter(q=>q.l<stage.l-1||q.r>stage.r+1||q.t<stage.t-1||q.b>stage.b+1);
  const overlap=labels.flatMap((a,i)=>labels.slice(i+1).filter(b=>intersection(a,b)).map(b=>[a.s,b.s]));
  const covered=[];
  for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
    const b=item.rects[id];if(b)for(const a of labels)if(intersection(a,b))covered.push({id,s:a.s});
  }
  return {textCount:labels.length,outside:outside.map(a=>a.s),overlap,covered,axisZeroOne:labels.filter(q=>/^[01]$/.test(q.s))};
}
async function guarded(row,tag,fn){
  try{const result=await fn();row.checks[tag]='PASS';return result;}
  catch(e){row.checks[tag]='FAIL';const m=tag+': '+String(e.stack??e);row.errors.push(m);return null;}
  finally{write();}
}
const H=6.62607015e-34,C=299792458,E=1.602176634e-19,ME=9.1093837015e-31;
const hc=H*C/E*1e9;
function checkInitial(preset,s){
  assert.equal(clock(s),0);
  if(code==='N01'){
    assert.equal(s.t,0);
    if(s.mode==='photoelectric'){
      const W={Na:2.36,Zn:4.31,custom:s.customWorkFunctionEv}[s.cathodeMetal],energy=hc/s.wavelengthNm;
      const excess=energy-W,active=excess>0&&s.intensityRel>0;
      cls(s.photonEnergyEv,energy);cls(s.workFunctionEv,W);
      assert.equal(s.thresholdPassed,Number(excess>0));assert.equal(s.emissionActive,Number(active));
      assert.equal(s.stoppingDefined,Number(active));
      if(active)cls(s.stoppingVoltageV,excess);
      else assert.equal(s.stoppingVoltageV,undefined);
      if(!active||s.anodeVoltageV<=-excess)cls(s.currentMa,0);
      else assert.ok(s.currentMa>0&&s.currentMa<=s.saturationCurrentMa+1e-9);
    }else{
      const theta=s.scatterAngleDeg*Math.PI/180,l=s.xrayWavelengthNm,
        d=H/(ME*C)*1e9*(1-Math.cos(theta)),shift=l+d;
      cls(s.deltaLambdaPm,d*1000);cls(s.scatteredWavelengthNm,shift);
      cls(s.electronKineticKev,hc/1000*(1/l-1/shift));
      cls(s.pElectronX/s.pIncident,1-l/shift*Math.cos(theta));cls(s.pElectronY/s.pIncident,-l/shift*Math.sin(theta));
      if(!theta)assert.equal(s.recoilAngleDefined,0);
    }
  }
  if(code==='N02'){
    if(s.mode==='rutherford')atomic(s);
    else{
      const n=s.excitedLevelN;
      assert.equal(s.totalCombinationLines,n*(n-1)/2);
      assert.equal(s.maxSingleAtomLines,n-1);
      assert.equal(s.bohrLinesCount,s.populationMode==='ensemble'?n*(n-1)/2:n-1);
    }
  }
  if(code==='O01'){
    assert.equal(s.t,0);assert.ok(s.centerIntensity>=0&&s.centerIntensity<=1);
    if(s.mode==='thin-film-wedge'){
      if(s.wedgeAngleDeg===0){
        assert.equal(s.wedgeFringeSpacingMm,undefined);
        if(s.defectMode==='flat')cls(s.centerIntensity,s.halfWaveLoss?0:1);
      }else cls(s.wedgeFringeSpacingMm,s.wavelengthNm*1e-6/(2*s.refractiveIndexN2*Math.tan(s.wedgeAngleDeg*Math.PI/180)));
    }
    if(s.mode==='newtons-rings')cls(s.centerIntensity,s.halfWaveLoss?0:1);
  }
  if(code==='S01')assert.ok(s.position&&s.velocity&&s.reflectionCount===0&&!s.escaped);
}
function atomic(s){
  const a=(8.9875517923e9*2*s.targetZ*E**2)/(2*s.alphaEnergyMev*1e6*E)*1e15;
  const b=Math.abs(s.impactParamFm);
  cls(s.analyticalAngleDeg,2*Math.atan2(a,b)*180/Math.PI,1e-6);
  cls(s.minDistanceFm,a+Math.hypot(a,b),1e-6);
  cls(s.currentDistanceFm,Math.hypot(s.sampleXfm,s.sampleYfm));
  cls(s.sampleTime22,s.timeOfFlight22*s.t/3,1e-8);
  assert.ok(Math.abs(s.energyDriftRel)<1e-6&&Math.abs(s.angularMomentumDriftRel)<1e-8);
}
async function paramCase(p,row,preset){
  const before=await sample(p);
  const action={
    'photoelectric-sodium-violet':['anodeVoltageV',.1],
    'photoelectric-red-below-cutoff':['wavelengthNm',285],
    'photoelectric-shutter-closed':['intensityRel',.5],
    'photoelectric-same-frequency-bright':['intensityRel',1.5],
    'photoelectric-high-energy-stopped':['anodeVoltageV',-5.1],
    'compton-molybdenum-90deg':['scatterAngleDeg',95],
    'compton-forward-zero':['scatterAngleDeg',5],
    'compton-backscatter':['scatterAngleDeg',175],
    'compton-short-xray':['scatterAngleDeg',140],
    'bohr-balmer-ensemble-vs-single':['populationMode','single-atom'],
    'bohr-photon-vs-electron-excitation':['probeKind','photon'],
    'wedge-zero-angle':['halfWaveLoss',false],
    'air-wedge-flat-fringes':['wedgeAngleDeg',.014],
    'air-wedge-concave-defect':['wedgeAngleDeg',.014],
    'wedge-convex-defect':['wedgeAngleDeg',.014],
    'newtons-rings-standard':['halfWaveLoss',false],
    'newton-bright-center':['halfWaveLoss',true],
    'newton-dense-outer-rings':['halfWaveLoss',false],
    'mirror-trapped-bounce':['pitchAngleDeg',54],
    'mirror-loss-cone-escape':['pitchAngleDeg',24],
    'tokamak-helical-confinement':['pitchAngleDeg',48]
  }[preset];
  assert.ok(action,'explicit intervention missing for '+preset);
  const [key,value]=action;
  await setControl(p,key,value);
  if(code!=='S01')await waitPaint(p,'equals',key,value);
  const after=await sample(p);
  checkInitial(preset,after);
  if(code==='N01')assert.notDeepEqual(after,before,'rendered optical or quantum readout did not move');
  if(code==='N02'){
    if(key==='populationMode')assert.ok(after.bohrLinesCount<before.bohrLinesCount);
    else assert.ok(before.excitationAccepted===1&&after.excitationAccepted===0&&after.transmittedPhotonEv===after.probeEnergyEv);
  }
  if(code==='O01'){
    if(key==='halfWaveLoss')assert.notEqual(after.centerIntensity,before.centerIntensity);
    else assert.notEqual(after.wedgeFringeSpacingMm,before.wedgeFringeSpacingMm);
  }
  if(code==='S01')assert.ok(Math.abs(after.vParallel)<Math.abs(before.vParallel),'larger pitch did not reduce initial parallel component');
  row.controls={key,value,before,after};
  const screenshot=await snap(p,row,'workbench-parameter');
  row.ink['workbench-parameter']=auditInk(screenshot);
  await setPreset(p,preset);
  await settle(p);
  const restored=await sample(p);
  assert.deepEqual(restored,before,'reloading the stock preset failed to recover its initial conditions');
  row.controls.restore=true;
}
async function startTrace(p){
  await p.evaluate(([marker,three])=>{
    const data=[];
    let token=0,lastT=0,lastKey='';
    const step=stamp=>{
      const e=document.querySelector('[data-testid="'+(three?'three-stage-container':'simulation-canvas')+'"]');
      if(e?.dataset[marker]){
        const raw=e.dataset[marker];
        const s=JSON.parse(raw),t=s.outerTime??s.t;
        const key=[t,s.reflectionCount,s.escaped].join('/');
        if(key!==lastKey&&data.length<3500){data.push({frameMs:stamp,t,s});lastKey=key;lastT=t;}
      }
      token=requestAnimationFrame(step);
    };
    token=requestAnimationFrame(step);
    window.cl1StopTrace=()=>{cancelAnimationFrame(token);return {data,lastT};};
  },[mod.marker,code==='S01']);
}
const stopTrace=p=>p.evaluate(()=>window.cl1StopTrace());
async function screencast(p,row){
  const c=await p.context().newCDPSession(p);
  const frames=[];
  await c.send('Page.enable');
  c.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    c.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    if(frames.length>=220)return;
    const b=Buffer.from(data,'base64'),file=row.key+'--motion-'+String(frames.length).padStart(3,'0')+'.jpg';
    fs.writeFileSync(path.join(rawDir,file),b);
    frames.push({file,sha256:hash(b),timestamp:metadata.timestamp,deviceWidth:metadata.deviceWidth,deviceHeight:metadata.deviceHeight});
  });
  await c.send('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:1024,maxHeight:576,everyNthFrame:2});
  return async()=>{
    await c.send('Page.stopScreencast');await c.detach();return frames;
  };
}
async function nativeMotion(p,row,preset){
  const initial=await sample(p);
  const transport=tk(p,'topbar-transport'),rate=transport.getByRole('combobox',{name:'播放倍速'});
  const play=transport.getByTestId('btn-play-pause');
  assert.ok(await play.isEnabled());
  await rate.selectOption('2');
  assert.equal(await rate.inputValue(),'2');
  const captureRate=code==='S01'?'0.5':'1';
  await rate.selectOption(captureRate);assert.equal(await rate.inputValue(),captureRate);
  await startTrace(p);
  const endCast=await screencast(p,row);
  let trace,frames;
  try{
    await play.click();
    if(code==='N02')await waitPaint(p,'time',null,3);
    else if(preset==='mirror-trapped-bounce')await waitPaint(p,'event','lastReflection');
    else if(preset==='mirror-loss-cone-escape')await waitPaint(p,'event','escapeEvent');
    else await waitPaint(p,'time',null,1.5);
    if(code==='S01'&&preset!=='tokamak-helical-confinement'){
      const eventState=await sample(p);
      await waitPaint(p,'time',null,clock(eventState)+.25);
    }
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await settle(p);
  }finally{
    trace=await stopTrace(p);frames=await endCast();
    const f=row.key+'--real-raf.json';
    const b=Buffer.from(JSON.stringify(trace,null,2)+'\n');fs.writeFileSync(path.join(rawDir,f),b);
    row.trace={file:f,sha256:hash(b),samples:trace.data.length,frames};
    write();
  }
  const parked=await sample(p);
  await p.waitForTimeout(185);assert.deepEqual(await sample(p),parked,'physical state changed while paused');
  const span=trace.data.map(q=>q.t);
  assert.ok(span.length>=16&&frames.length>=5&&span[0]<.15&&span.every((v,i)=>!i||v>=span[i-1]));
  row.trace.start=span[0];row.trace.last=span.at(-1);
  row.trace.maxGap=Math.max(...span.slice(1).map((t,i)=>t-span[i]));
  if(code==='N02'){
    for(const {s} of trace.data)atomic(s);
    cls(clock(parked),3);
    assert.ok(trace.data[0].s.sampleXfm<0&&trace.data.at(-1).s.sampleTime22>0);
    assert.ok(trace.data.some(q=>q.s.currentDistanceFm<.60*trace.data[0].s.currentDistanceFm),'no close approach sampled');
  }else{
    const speedSq=v=>v.x*v.x+v.y*v.y+v.z*v.z, v0=speedSq(initial.velocity);
    const relative=trace.data.map(({s})=>Math.abs(speedSq(s.velocity)-v0)/v0);
    assert.ok(Math.max(...relative)<1e-8,'actual drawn speed not conserved within existing engine tolerance');
    row.trace.maxRelativeSpeedSquaredError=Math.max(...relative);
    const event=preset==='mirror-trapped-bounce'?parked.lastReflection:preset==='mirror-loss-cone-escape'?parked.escapeEvent:null;
    if(event){
      const before=trace.data.filter(q=>q.t<event.time).at(-1),after=trace.data.find(q=>q.t>=event.time);
      assert.ok(before&&after&&before.t<event.time&&after.t>=event.time&&event.metrics.bracketWidth<=1e-7);
      if(preset==='mirror-trapped-bounce'){
        assert.ok(before.s.vParallel>=0&&after.s.vParallel<0,'actual painted parallel velocities did not reverse');
      }else assert.ok(!before.s.escaped&&after.s.escaped,'escape marker did not appear at boundary');
      row.trace.event={type:event.id,before:before.t,eventTime:event.time,after:after.t,physical: event.metrics};
    }else assert.ok(parked.mode==='tokamak'&&trace.data.some(({s})=>s.trailLength>10),'fresh projected motion not captured');
  }
  await snap(p,row,'workbench-paused-motion');
  await transport.getByTestId('btn-reset').click();
  await settle(p);await waitPaint(p,'time',null,0);
  const reset=await sample(p);
  assert.deepEqual(reset,initial,'reset changed the scope-stable initial state');
  await transport.getByTestId('btn-step').click();
  assert.ok(clock(reset)===0);
  await waitPaint(p,'time',null,1e-6);
  const stepped=await sample(p);
  assert.ok(clock(stepped)>0&&clock(stepped)<.05,'single physical step did not remain bounded');
  await p.waitForTimeout(120);
  assert.deepEqual(await sample(p),stepped,'stepping started playback');
  await transport.getByTestId('btn-reset').click();await settle(p);await rate.selectOption('1');
  assert.deepEqual(await sample(p),initial);
  row.motion={parked,stepped,resetClock:clock(await sample(p)),rateControlObserved:2,rateUsed:Number(captureRate)};
}
async function staticTransport(p,row){
  const t=tk(p,'topbar-transport'),b=t.getByTestId('btn-play-pause'),s=t.getByTestId('btn-step');
  assert.equal(await b.isDisabled(),true);assert.equal(await s.isDisabled(),true);
  row.staticTransport={playDisabled:true,singleStepDisabled:true,notAnAnimation:true};
}
async function layerRoundTrip(p,row,layer,hidePanel=false){
  const select=await panel(p);
  const aside=tk(p,'right-control-panel'),details=aside.getByText(/更多参数与图层/).locator('xpath=ancestor::details[1]');
  if(!await details.evaluate(e=>e.open))await details.locator('summary').click();
  const cb=details.getByRole('checkbox',{name:layer,exact:true});
  await cb.scrollIntoViewIfNeeded();
  assert.ok(await cb.isChecked());
  await p.mouse.move(1,1);
  await settle(p);
  const prior=await sample(p),target=canvas(p,code);
  const as3d=code==='S01';
  const pixel=phase=>target.evaluate(async(e,phase)=>{
    const c=e.getContext('2d'),bytes=c.getImageData(0,0,e.width,e.height).data;
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const original=window.cl1PixelBaseline;
    let differentPixels=null;
    if(phase==='baseline')window.cl1PixelBaseline=bytes;
    else if(original?.length===bytes.length){
      differentPixels=0;
      for(let i=0;i<bytes.length;i+=4)if(original[i]!==bytes[i]||original[i+1]!==bytes[i+1]||original[i+2]!==bytes[i+2]||original[i+3]!==bytes[i+3])differentPixels++;
    }
    return {hash,differentPixels,width:e.width,height:e.height};
  },phase);
  const mesh=()=>target.evaluate(e=>({field:Number(e.dataset.fieldLineCount),conductors:Number(e.dataset.conductorCount),pose:e.dataset.s01CameraPose}));
  const before=as3d?await mesh():await pixel('baseline');
  await snap(p,row,'layer-before');
  await cb.uncheck();
  await p.mouse.move(1,1);await settle(p);
  assert.equal(await cb.isChecked(),false);
  if(as3d)await p.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.fieldLineCount==='0');
  const disabled=as3d?await mesh():await pixel('off');
  await snap(p,row,'layer-disabled');
  await cb.check();
  await p.mouse.move(1,1);await settle(p);
  assert.equal(await cb.isChecked(),true);
  if(as3d)await p.waitForFunction(n=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.fieldLineCount)===n,before.field);
  const restored=as3d?await mesh():await pixel('restored');
  await snap(p,row,'layer-restored');
  row.layer={layer,before,disabled,restored,metric:as3d?'actual rendered line counts and camera receipts':'2D canvas backing-store RGBA bytes only, excludes all DOM overlay paint'};
  assert.deepEqual(await sample(p),prior,'layer changed physical state');
  if(as3d){
    assert.ok(before.field>0);
    assert.equal(disabled.field,0);assert.equal(restored.field,before.field);
    assert.equal(restored.conductors,before.conductors);
  }else{
    assert.equal(disabled.width,before.width);
    assert.equal(restored.height,before.height);
    assert.ok(disabled.differentPixels>0,'actual layer-off did not change backing-buffer pixels');
    assert.equal(restored.hash,before.hash,'actual backing-buffer differs after restoration');
    assert.equal(restored.differentPixels,0);
  }
  await select.scrollIntoViewIfNeeded();
  if(hidePanel)await tk(p,'btn-close-parameter-panel').click();
}
async function cameraRoundTrip(p,row){
  const subject=code==='S01'?tk(p,'three-stage-container').locator('canvas'):tk(p,'simulation-canvas');
  const target=await subject.boundingBox();assert.ok(target);
  const x=target.x+target.width*.35,y=target.y+target.height*.55;
  const real=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName==='CANVAS',[x,y]);
  assert.ok(real,'gesture point occluded by workbench overlays');
  const beforeState=await sample(p);
  const p0=await snap(p,row,'workbench-camera-auto');
  await p.mouse.move(x,y);
  const button=code==='S01'?'left':'middle';
  await p.mouse.down({button});
  await p.mouse.move(x+53,y-31,{steps:7});
  await p.mouse.up({button});
  if(code!=='S01')await p.mouse.wheel(0,-180);
  await p.mouse.move(1,1);
  await p.waitForTimeout(350);
  if(code==='S01')await p.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01OrbitPhase==='idle',null,{timeout:13000});
  const p1=await snap(p,row,'workbench-camera-manual');
  assert.deepEqual(await sample(p),beforeState,'camera gesture changed physical time or state');
  if(code==='S01'){
    assert.notEqual(p0.geometry.s01CameraPose,p1.geometry.s01CameraPose,'actual camera pose unchanged');
    assert.equal(p1.geometry.s01AutoFit,'false');
  }else{
    const badge=await tk(p,'viewport-zoom-badge').textContent();
    assert.notEqual(badge,'100%','manual zoom unchanged');
  }
  await tk(p,'btn-reset-view').click();await settle(p);
  const p2=await snap(p,row,'workbench-camera-reset');
  assert.deepEqual(await sample(p),beforeState);
  if(code==='S01')assert.equal(p2.geometry.s01AutoFit,'true','auto-framing did not return');
  row.camera={before:p0.geometry.s01CameraPose??null,manual:p1.geometry.s01CameraPose??null,reset:p2.geometry.s01CameraPose??null};
}
async function modeRoundTrip(p,row){
  const before=await sample(p);
  const toggle=tk(p,'btn-view-3d-fullscreen');
  await toggle.click();
  await tk(p,'three-stage-container').waitFor({state:'detached',timeout:20000});
  const c=tk(p,'simulation-canvas');
  await c.waitFor({state:'visible'});
  await settle(p);
  const flat=JSON.parse(await c.getAttribute('data-s01-screen-bounds'));
  cls(Number(await c.getAttribute('data-s01-time')),clock(before));
  const img=await snap(p,row,'speech-flat-2d');
  row.ink['speech-flat-2d']=auditInk(img);
  await toggle.click();await ensure3D(p);await waitPaint(p,'exists');
  assert.deepEqual(await sample(p),before,'mode switch changed physical state');
  row.projections={flat,restored3D:true};
}
async function exportSvg(p,row){
  const stock=await sample(p);
  await tk(p,'btn-export-studio').click();
  try{
    const preview=tk(p,'svg-preview-box');
    await preview.waitFor({state:'visible'});
    const wait=p.waitForEvent('download');
    await tk(p,'btn-download-svg').click();
    const download=await wait;
    const file=row.key+'--native.svg',abs=path.join(rawDir,file);
    await download.saveAs(abs);
    const bytes=fs.readFileSync(abs),xml=bytes.toString('utf8');
    assert.match(xml,/<svg(?:\s|>)/);
    assert.ok(xml.length>200&&!/(?:^|[^a-zA-Z])(?:NaN|Infinity)(?:[^a-zA-Z]|$)|<script\b|<image[^>]*https?:/i.test(xml),'invalid native SVG content');
    assert.match(xml,/<(?:path|line|polyline|circle|text|rect)(?:\s|>)/);
    const previewFile=row.key+'--svg-preview.png',im=await preview.screenshot({path:path.join(rawDir,previewFile)});
    row.svg={file,sha256:hash(bytes),bytes:bytes.length,previewFile,previewSha:hash(im),unchanged: true};
  }finally{
    await tk(p,'btn-close-export-studio').click();await settle(p);
  }
  assert.deepEqual(await sample(p),stock,'export changed the physical state');
}
async function story(p,row){
  const start=tk(p,'btn-toggle-story');
  assert.equal(await start.isEnabled(),true,'no applicable stock Story entry');
  await start.click();
  try{
    const progress=tk(p,'story-progress');
    await progress.waitFor({state:'visible'});
    const first=await progress.textContent();
    assert.match(first??'',/^1\/\d+$/);
    await snap(p,row,'story-first');
    await tk(p,'btn-story-next').click();
    await p.waitForFunction(()=>/^2\/\d+$/.test(document.querySelector('[data-testid="story-progress"]')?.textContent??''));
    await snap(p,row,'story-second');
    const second=await progress.textContent();
    const description=await tk(p,'story-caption').textContent();
    assert.ok(description?.trim());
    row.story={first,second,description};
    await verifyFormula(p,row,'fullscreen-formula','story-second');
  }finally{
    if(await active(p)==='story')await start.click();
    assert.equal(await active(p),'stage');
  }
}
const primary=stock.map(i=>[i,'hd']);
const targets={
  'N01-photo':[[0,'hd'],[1,'phone'],[5,'uhd']],
  'N01-compton':[[2,'hd'],[6,'phone'],[7,'projector']],
  'N02':[[0,'hd'],[2,'compact'],[2,'phone'],[1,'uhd']],
  'O01-axis':[[0,'hd'],[4,'hd'],[4,'compact'],[4,'phone'],[4,'uhd'],[4,'projector']],
  'S01':[[0,'hd'],[0,'phone'],[2,'hd']]
};
const tasks=recheck?targets[shard]:[...primary,...screens];
const settings={headless:true,args:code==='S01'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]};
if(process.env.CL1_CHROME==='1')settings.channel='chrome';
let browser,server,origin;
async function browserRow(index,vkey){
  const [width,height,deviceScaleFactor,theme]=views[vkey],preset=mod.presets[index];
  const row={key:code+'-'+preset+'-'+vkey,model:mod.model,preset,view:vkey,
    expectation:{width,height,deviceScaleFactor,theme},images:[],formulas:{},ink:{},checks:{},errors:[]};
  report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  try{
    const p=await ctx.newPage();p.setDefaultTimeout(9000);
    p.on('pageerror',e=>row.errors.push('pageerror:'+e.message));
    p.on('console',m=>{if(m.type()==='error')row.errors.push('console:'+m.text());});
    p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.errors.push('external:'+r.url());});
    p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin+'/'))row.errors.push('http '+r.status()+':'+r.url());});
    await p.addInitScript(installInk);
    const started=await guarded(row,'open-actual-ui',async()=>{
      await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(mod.model),{waitUntil:'domcontentloaded',timeout:25000});
      await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,mod.model);
      if(await p.locator('html').getAttribute('data-theme')!==theme){
        await menu(p);await tk(p,'btn-theme').click();
        await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
        await menu(p,false);
      }
      assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
      row.stockOptions=await setPreset(p,preset);
      row.initial=await sample(p);checkInitial(preset,row.initial);
      await p.mouse.move(1,1);
      if(width<900)await tk(p,'btn-close-parameter-panel').click();
      const img=await snap(p,row,'workbench-initial');
      row.ink['workbench-initial']=auditInk(img);
      assert.equal(img.theme,theme);
      assert.equal(img.realModel,mod.model);
      return true;
    });
    if(!started)return;
    if(vkey==='hd'){
      if(!recheck){
        if(code==='S01'||preset==='rutherford-gold-foil-scatter')await guarded(row,'native-playback',()=>nativeMotion(p,row,preset));
        else await guarded(row,'static-transport',()=>staticTransport(p,row));
      }
      if((!recheck&&preset!=='rutherford-gold-foil-scatter')||(recheck&&preset==='tokamak-helical-confinement'))await guarded(row,'one-real-control-roundtrip',()=>paramCase(p,row,preset));
      if(index===stock[0]||preset==='wedge-zero-angle'){
        const layer={
          N01:'光电管电路 / 动量矢量',N02:'真实轨迹 / 能级与光谱',
          O01:'中心截面归一化光强 I/I₀',S01:'3D 空间磁感线'
        }[code];
        await guarded(row,'real-layer-roundtrip',()=>layerRoundTrip(p,row,layer));
        if(!recheck)await guarded(row,'camera-roundtrip',()=>cameraRoundTrip(p,row));
      }
      if(!recheck&&(index===stock[0]||preset==='wedge-zero-angle'||code==='S01'))
        await guarded(row,'native-svg-download',()=>exportSvg(p,row));
    }
    await guarded(row,'direct-speech',async()=>{
      try{
        const prior=await sample(p);
        await stage(p,true);await ensure3D(p);await waitPaint(p,'exists');
        assert.deepEqual(await sample(p),prior,'speech entry changed physical state');
        await p.mouse.move(1,1);
        const img=await snap(p,row,'speech-initial');
        row.ink['speech-initial']=auditInk(img);
        if(row.staticTransport)assert.ok(await pauseBtn(p).isDisabled(),'static no-play lost in speech');
        if(!recheck)await guarded(row,'speech-formula',()=>verifyFormula(p,row,'fullscreen-formula','speech'));
        if(code==='S01'&&(recheck?vkey==='phone':vkey==='hd'||vkey==='uhd'||vkey==='phone'))
          await guarded(row,'real-2d-3d',()=>modeRoundTrip(p,row));
        if(!recheck&&((vkey==='hd'&&index===stock[0])||(code==='O01'&&preset==='wedge-zero-angle'&&vkey==='compact')))
          await guarded(row,'stock-story-navigation',()=>story(p,row));
      }finally{
        if(await active(p)==='stage')await stage(p,false);
      }
    });
    assert.equal(await active(p),'studio');
  }catch(e){row.errors.push(String(e.stack??e));}
  finally{
    await ctx.close();
    const stats=Object.entries(row.ink).map(([n,v])=>({n,labels:v.textCount,overlap:v.overlap.length,outside:v.outside.length,cover:v.covered?.length??0}));
    console.log('CL1_ROW '+JSON.stringify({key:row.key,checks:row.checks,images:row.images.length,layer:row.layer??null,trace:row.trace?.samples??0,
      svg:row.svg?.sha256??null,story:row.story?.second??null,ink:stats,errors:row.errors.map(e=>e.split('\n')[0])}));
    write();
  }
}
async function offlineRow(preset){
  const row={key:code+'-'+preset+'-file',model:mod.model,preset,images:[],formulas:{},ink:{},checks:{},errors:[]};
  report.rows.push(row);
  const ctx=await browser.newContext({offline:true,viewport:{width:1024,height:571},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    const file=mod.model+'.html',html=path.join(rawDir,file);
    const b=fs.readFileSync(html);row.html={file,bytes:b.length,sha256:hash(b)};
    const p=await ctx.newPage();p.setDefaultTimeout(12000);
    p.on('pageerror',e=>row.errors.push('pageerror:'+e.message));
    p.on('console',m=>{if(m.type()==='error')row.errors.push('console:'+m.text());});
    p.on('request',r=>{if(/^https?:/.test(r.url()))row.errors.push('network:'+r.url());});
    await p.addInitScript(installInk);
    await guarded(row,'file-geometry-and-control',async()=>{
      await p.goto(pathToFileURL(html).href,{waitUntil:'load'});
      const shell=tk(p,'singlefile-shell');await shell.waitFor();
      assert.equal(await shell.getAttribute('data-model-id'),mod.model);
      assert.ok(p.url().startsWith('file:'));
      const cn=tk(p,'sf-canvas');await cn.waitFor();
      const initial=await snap(p,row,'opening');
      row.ink.opening=auditInk(initial);
      const t=tk(p,'sf-toggle-parameters'),a=await t.getAttribute('aria-expanded');
      await t.click();assert.notEqual(await t.getAttribute('aria-expanded'),a);
      const run=tk(p,'sf-play-pause'),dyn=code==='S01';
      if(dyn){
        const clock=tk(p,'sf-summary-clock'),b0=Number(await clock.getAttribute('data-sample-time'));
        assert.ok(await run.isEnabled());
        await run.click();
        await p.waitForFunction(b=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)>b+.03,b0);
        await run.click();await settle(p);
        const now=Number(await clock.getAttribute('data-sample-time'));
        await p.waitForTimeout(150);
        assert.equal(Number(await clock.getAttribute('data-sample-time')),now);
        row.offlineClock={initial:b0,paused:now};
      }else assert.ok(await run.isDisabled(),'read-only lesson incorrectly exposes playback');
      const formulas=await p.locator('.katex-html').count();assert.ok(formulas>0&&!await p.locator('.katex-error').count());
      const last=await snap(p,row,'interacted');row.ink.interacted=auditInk(last);
    });
  }finally{
    await ctx.close();write();
    console.log('CL1_FILE '+JSON.stringify({key:row.key,html:row.html,checks:row.checks,errors:row.errors.map(e=>e.split('\n')[0])}));
  }
}
try{
  if(kind==='online'){const served=await startDistServer();server=served.server;origin=served.origin;}
  browser=await chromium.launch(settings);report.browser=browser.version();
  if(kind==='online'){
    for(const [index,view] of tasks)await browserRow(index,view);
    assert.equal(report.rows.length,tasks.length);
  }else{
    await offlineRow(code==='O01'?'wedge-zero-angle':mod.presets[stock[0]]);
  }
  if(report.rows.some(r=>r.errors.length))process.exitCode=1;
}catch(e){report.failures.push(String(e.stack??e));process.exitCode=1;}
finally{write();await browser?.close();if(server)await new Promise(r=>server.close(r));}
