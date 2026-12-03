import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Two named optical classroom presets. Parameter changes are static model
// comparisons, not measurements of real transition timing, intensity or linewidth.
const product='654f896c5a1fe67cb209222b582a87d549ca19fa';
const buildRun='47201815271',distArtifact=15773980455,fontArtifact=15773870824;
const expectedDistSha256='3b12d7e1538c742e87dc2a62b38b9b0f792ba73a3c5a06a2153924f94c389ab6';
const expectedIndexSha256='a6b9ac6d4895706571c85f7e6b6029ff7b57427c92b99770357cc2585fa30031';
const script='scripts/requalification-bohr-population-probe.mjs',helper='scripts/visual-audit.mjs';
const model='modern-rutherford-bohr';
const balmer='bohr-balmer-ensemble-vs-single',excitation='bohr-photon-vs-electron-excitation';
const out='artifacts/requalification-bohr-population-probe',dist='apps/web/dist';
const viewport={width:1920,height:1080};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(actual,expected,tolerance,label)=>assert.ok(
  Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,
  label+': got '+actual+', expected '+expected+' ± '+tolerance
);

function checkedBuild(){
  const source=git(['rev-parse','HEAD']);
  for(const file of [script,helper])assert.deepEqual(fs.readFileSync(file),
    execFileSync('git',['show',source+':'+file]),file+' must match its committed bytes');
  assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,product,'Set the exact PHYSFORGE_PRODUCT_SHA');
  assert.equal(process.env.PHYSFORGE_DIST_SHA256,expectedDistSha256,'Set the exact extracted-tree PHYSFORGE_DIST_SHA256');
  assert.equal(git(['merge-base',product,source]),product,'Product must be an ancestor of the harness');
  assert.ok(git(['diff','--name-only',product,source]).split('\n').filter(Boolean)
    .every(file=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(file)),'Product source changed after the pinned build');
  const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
  const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const file=path.join(dir,entry.name);
    return entry.isDirectory()?files(file):entry.name==='t02-build-provenance.json'?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(build.source,product);
  assert.equal(build.run,buildRun);
  assert.equal(build.distSha256,expectedDistSha256);
  assert.equal(build.indexSha256,expectedIndexSha256);
  assert.equal(hash(JSON.stringify(files(dist))),expectedDistSha256,'Dist tree did not match archive provenance');
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),expectedIndexSha256,'Index HTML did not match archive provenance');
  return {source,product,scriptSha256:hash(fs.readFileSync(script)),build,distArtifact,fontArtifact};
}

// Observe the actual studio Canvas, passively forwarding all native drawing.
// Capture a batch only after the background repaint of the requested Bohr mode.
function installPaintProbe(model){
  const batches=new WeakMap();
  const p=CanvasRenderingContext2D.prototype;
  const native={};
  for(const name of ['fillRect','beginPath','moveTo','lineTo','stroke','fillText'])native[name]=p[name];
  let serial=0;
  function inScope(canvas){
    return canvas?.dataset?.testid==='simulation-canvas'&&
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model&&
      document.querySelector('#param-mode')?.value==='bohr';
  }
  function point(ctx,x,y){
    const t=ctx.getTransform();
    return {x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f};
  }
  const batch=ctx=>batches.get(ctx.canvas);
  p.fillRect=function(x,y,w,h){
    const result=native.fillRect.apply(this,arguments);
    if(x===0&&y===0&&inScope(this.canvas)){
      const a=point(this,x,y),b=point(this,w,h);
      if(Math.abs(a.x)<2&&Math.abs(a.y)<2&&Math.abs(b.x-this.canvas.width)<2&&Math.abs(b.y-this.canvas.height)<2)
        batches.set(this.canvas,{serial:++serial,size:[this.canvas.width,this.canvas.height],path:[],lines:[],texts:[],truncated:false});
    }
    return result;
  };
  p.beginPath=function(){
    const result=native.beginPath.apply(this,arguments),f=batch(this);
    if(f)f.path=[];
    return result;
  };
  p.moveTo=function(x,y){
    const result=native.moveTo.apply(this,arguments),f=batch(this);
    if(f&&f.path.length<3)f.path.push({op:'M',...point(this,x,y)});
    return result;
  };
  p.lineTo=function(x,y){
    const result=native.lineTo.apply(this,arguments),f=batch(this);
    if(f&&f.path.length<3)f.path.push({op:'L',...point(this,x,y)});
    return result;
  };
  p.stroke=function(){
    const result=native.stroke.apply(this,arguments),f=batch(this);
    if(f){
      if(f.lines.length>=1500)f.truncated=true;
      else if(!arguments.length&&f.path.length===2&&f.path[0].op==='M'&&f.path[1].op==='L')
        f.lines.push({a:f.path[0],b:f.path[1],ink:this.strokeStyle});
    }
    return result;
  };
  p.fillText=function(text,x,y){
    const result=native.fillText.apply(this,arguments),f=batch(this);
    if(f&&typeof text==='string'){
      if(f.texts.length>=240)f.truncated=true;
      else f.texts.push({text,...point(this,x,y)});
    }
    return result;
  };
  window.__pfBohrPaintSample=canvas=>{
    if(!inScope(canvas))return null;
    const f=batches.get(canvas);
    return f?{serial:f.serial,size:f.size,lines:f.lines,texts:f.texts,truncated:f.truncated}:null;
  };
}

const h=6.62607015e-34,c=299792458,e=1.602176634e-19;
const hcEvNm=h*c/e*1e9;
const energy=n=>-13.6/n**2;
const gap=n=>energy(n)-energy(1);
const wavelength=(upper,lower)=>hcEvNm/(energy(upper)-energy(lower));
function expectedSpectrum(n,population){
  const pairs=[];
  for(let upper=n;upper>=2;upper--){
    if(population==='single-atom')pairs.push([upper,upper-1]);
    else for(let lower=1;lower<upper;lower++)pairs.push([upper,lower]);
  }
  const visible=pairs.map(([upper,lower])=>({upper,lower,nm:wavelength(upper,lower)}))
    .filter(line=>line.nm>=380&&line.nm<=780).sort((a,b)=>a.nm-b.nm);
  return {n,population,count:pairs.length,ensembleLimit:n*(n-1)/2,singleLimit:n-1,visible};
}

// Do not identify a spectrum from expected peaks. Discover the drawn linear
// rail from its baseline plus the four actual descending calibration ticks;
// use only the contiguous rising strokes belonging to that rail, not the log axis.
function measureVisibleRail(paint){
  if(!paint||paint.truncated)return {status:'NOT_MEASURED',reason:'No complete native Canvas stroke batch'};
  const labels=new Set(paint.texts.map(x=>x.text));
  if(!['380','780','可见光谱线（线性 nm 轴）'].every(s=>labels.has(s)))
    return {status:'NOT_MEASURED',reason:'Visible linear-axis labels were not all identified in native Canvas text'};
  const matches=[],lines=paint.lines;
  const approx=(a,b,tolerance)=>Math.abs(a-b)<=tolerance;
  for(let i=0;i+4<lines.length;i++){
    const {a,b}=lines[i],span=b.x-a.x,eps=1.1;
    if(span<100||!approx(a.y,b.y,eps))continue;
    const ticks=lines.slice(i+1,i+5);
    const heights=ticks.map(tick=>tick.b.y-tick.a.y);
    if(!ticks.every((tick,j)=>approx(tick.a.x,a.x+span*[0,.3,.55,1][j],eps)&&approx(tick.a.x,tick.b.x,eps)&&
      approx(tick.a.y,a.y,eps)&&heights[j]>1.5&&approx(heights[j],heights[0],eps)))continue;
    matches.push({i,a,b,ticks,span,tickHeight:heights[0]});
  }
  if(matches.length!==1)return {status:'NOT_MEASURED',reason:'Linear-axis calibration did not uniquely identify the rendered stroke rail',candidates:matches.length};
  const r=matches[0],peaks=[];
  for(let i=r.i+5;i<lines.length;i++){
    const {a,b,ink}=lines[i];
    if(Math.abs(a.y-r.a.y)>1.1||Math.abs(a.x-b.x)>1.1||a.y-b.y<=2*r.tickHeight||
      a.x<r.a.x-1.1||a.x>r.b.x+1.1)break;
    peaks.push({start:a,tip:b,ink,nm:380+400*(a.x-r.a.x)/r.span});
  }
  peaks.sort((a,b)=>a.nm-b.nm);
  return {status:'MEASURED',axis:{a:r.a,b:r.b,ticks:r.ticks},resolutionNmPerPx:400/r.span,peaks};
}

function checkSpectrum(observation,expected){
  const s=observation.marker;
  assert.equal(s.t,0,'Static Bohr engine time');
  assert.equal(s.outerTime,0,'Static workbench time');
  assert.equal(s.bohrLinesCount,expected.count,'Number of selected transitions');
  assert.equal(s.totalCombinationLines,expected.ensembleLimit);
  assert.equal(s.maxSingleAtomLines,expected.singleLimit);
  near(s.hAlphaNm,wavelength(3,2),2e-7,'Hα on actual rendered state');
  const visibleRail=measureVisibleRail(observation.paint);
  if(visibleRail.status==='MEASURED'){
    assert.equal(visibleRail.peaks.length,expected.visible.length,'Actual visible-spectrum rail stroke count');
    for(let i=0;i<expected.visible.length;i++)near(visibleRail.peaks[i].nm,expected.visible[i].nm,
      Math.max(.1,1.5*visibleRail.resolutionNmPerPx),'Measured linear-axis peak wavelength for '+expected.visible[i].upper+'→'+expected.visible[i].lower);
  }
  return visibleRail;
}

const delta3=gap(3),delta4=gap(4);
function checkProbe(s,kind,incident){
  assert.equal(s.ionized,0,'Scoped probe comparison stays below ionization');
  if(kind==='electron'){
    assert.ok(incident>=delta3&&incident<delta4,'Independent modeled excitation bracket');
    assert.equal(s.excitationAccepted,1);assert.equal(s.reachedLevel,3);
    near(s.absorbedEnergyEv,delta3,1e-10,'Energy transferred by incident electron');
    near(s.residualElectronEv,incident-delta3,1e-10,'Residual electron kinetic energy');
    near(s.absorbedEnergyEv+s.residualElectronEv,incident,1e-10,'Electron incident energy budget');
    assert.ok(!Object.hasOwn(s,'transmittedPhotonEv')&&!Object.hasOwn(s,'resonanceMismatchEv'),'Do not report photon channels for electron impact');
    return ['独立基态探针：电子 12.50 eV','激发至 n=3','入射电子剩余动能 0.411 eV'];
  }
  const misses=Array.from({length:7},(_,i)=>Math.abs(incident-gap(i+2)));
  if(incident===12.09){
    const rounding=incident-delta3;
    assert.ok(Math.abs(rounding)<.005&&misses.filter(v=>v<=.005).length===1,'Rounded N=3 input is uniquely within the model tolerance');
    assert.equal(s.excitationAccepted,1);assert.equal(s.reachedLevel,3);
    near(s.absorbedEnergyEv,delta3,1e-10,'Rounded-resonance photon excitation energy');
    near(s.resonanceMismatchEv,rounding,1e-10,'Input rounding mismatch, not a linewidth');
    near(s.absorbedEnergyEv+s.resonanceMismatchEv,incident,1e-10,'Photon input energy budget with rounding');
    assert.ok(!Object.hasOwn(s,'transmittedPhotonEv')&&!Object.hasOwn(s,'residualElectronEv'));
    return ['独立基态探针：光子 12.09 eV','激发至 n=3','吸收能级差 12.0889 eV','输入共振容差 ±0.005 eV（非线宽）'];
  }
  assert.equal(incident,12.5);
  assert.ok(Math.min(...misses)>.005,'Incident photon is outside all modeled ground-state excitation windows');
  assert.equal(s.excitationAccepted,0);assert.equal(s.reachedLevel,1);
  near(s.transmittedPhotonEv,incident,1e-10,'Off-resonance photon retained incident energy');
  for(const key of ['absorbedEnergyEv','residualElectronEv','resonanceMismatchEv'])assert.ok(!Object.hasOwn(s,key),'Off-resonance frame must not report '+key);
  return ['独立基态探针：光子 12.50 eV','未激发，仍为基态','光子未吸收 12.500 eV','输入共振容差 ±0.005 eV（非线宽）'];
}

function checkPaintedReadouts(paint,spectrum,probeTexts){
  const wanted=['实际选中谱线 '+spectrum.count+' 条',
    '群体上限 '+spectrum.ensembleLimit+'；单原子最多 '+spectrum.singleLimit,
    spectrum.population==='ensemble'?'群体：全部允许的 n 对（不表示强度）':'单原子：一种逐级级联示例',
    ...probeTexts];
  if(!paint||paint.truncated||!paint.texts.some(t=>t.text.startsWith('氢原子能级 ·')))
    return {status:'NOT_MEASURED',reason:'No complete recognized Bohr Canvas text frame'};
  const observed=wanted.map(text=>paint.texts.find(t=>t.text===text));
  for(let i=0;i<wanted.length;i++)assert.ok(observed[i],'Missing actual Bohr Canvas readout: '+wanted[i]);
  return {status:'MEASURED',observed};
}

function checkNextPaint(before,after){
  if(before.readouts.status==='MEASURED'&&after.readouts.status==='MEASURED')
    assert.ok(after.paintSerial>before.paintSerial,'A new actual Canvas frame must follow the user selection');
}

fs.mkdirSync(out,{recursive:true});
const report={...checkedBuild(),browser:null,viewport,locale:'zh-CN',
  scope:'Static 2D workbench comparison of two named optical Bohr presets only. Verify actual controls, state and measurable Canvas strokes; not full visual sign-off.',
  limits:'n-only energies and one illustrated cascade; no measured intensities, transition probabilities, linewidths, or real time/collision dynamics. Model tolerance for rounded photon input is ±0.005 eV.',
  constants:{hcEvNm,deltaE12Ev:gap(2),deltaE13Ev:delta3,deltaE14Ev:delta4},rows:[],externalRequests:[]};
const {server,origin}=await startDistServer();
let browser;
const canvasMarkerKeys=['mode','t','outerTime','excitedLevelN','populationMode','probeKind','probeEnergyEv','bohrLinesCount','totalCombinationLines','maxSingleAtomLines',
  'hAlphaNm','excitationAccepted','reachedLevel','ionized','absorbedEnergyEv','transmittedPhotonEv','residualElectronEv','resonanceMismatchEv'];

async function reveal(input){
  if(!await input.isVisible())await input.locator('xpath=ancestor::details[1]/summary').click();
  await input.scrollIntoViewIfNeeded();
}
async function readRendered(page,target){
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const handle=await page.waitForFunction(({target,keys,model})=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const shell=document.querySelector('[data-testid="app-shell"]');
    if(!canvas||shell?.dataset.modelId!==model||document.querySelector('#param-mode')?.value!=='bohr')return null;
    const raw=JSON.parse(canvas.dataset.atomicRendered||'null');
    if(raw?.mode!=='bohr'||Object.keys(target).some(key=>raw[key]!==target[key]))return null;
    const marker=Object.fromEntries(keys.filter(key=>Object.hasOwn(raw,key)).map(key=>[key,raw[key]]));
    return {marker,paint:window.__pfBohrPaintSample?.(canvas)??null};
  },{target,keys:canvasMarkerKeys,model},{timeout:12500});
  try{return await handle.jsonValue();}finally{await handle.dispose();}
}

async function sample(page,panel,row,phase,target){
  const observation=await readRendered(page,target);
  const controlValue=key=>panel.locator('#param-'+key).inputValue();
  const inputs={mode:await controlValue('mode'),excitedLevelN:Number(await controlValue('excitedLevelN')),
    populationMode:await controlValue('populationMode'),probeKind:await controlValue('probeKind'),probeEnergyEv:Number(await controlValue('probeEnergyEv'))};
  assert.deepEqual(inputs,{mode:'bohr',...target},'Real controls must agree with the active scoped comparison');
  const independent=expectedSpectrum(target.excitedLevelN,target.populationMode);
  const visibleRail=checkSpectrum(observation,independent);
  const probe=checkProbe(observation.marker,target.probeKind,target.probeEnergyEv);
  const readouts=checkPaintedReadouts(observation.paint,independent,probe);
  const file=row.preset+'--'+phase+'--1920x1080.png';
  const bytes=await page.screenshot({path:path.join(out,file)});
  const receipt={phase,inputs,marker:observation.marker,independent,visibleRail,readouts,
    paintSerial:observation.paint?.serial??null,file,sha256:hash(bytes)};
  row.frames.push(receipt);
  return receipt;
}

async function checkPreset(preset,test){
  const row={preset,status:'RUNNING',frames:[],errors:[]};
  report.rows.push(row);
  const page=await browser.newPage({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    page.setDefaultTimeout(16000);
    page.on('pageerror',e=>row.errors.push(String(e)));
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){
        report.externalRequests.push({preset,url});
        return route.abort();
      }
      return route.continue();
    });
    await page.addInitScript(installPaintProbe,model);
    await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(({model,preset})=>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model&&
      document.querySelector('[data-testid="preset-select"]')?.value===preset&&
      document.querySelector('#param-mode')?.value==='bohr',{model,preset},{timeout:18000});
    const panel=page.getByTestId('right-control-panel');
    assert.equal(await panel.getByTestId('preset-select').inputValue(),preset);
    await test(page,panel,row);
    assert.deepEqual(row.errors,[],'Scoped runtime should not report errors');
    row.status=row.frames.every(f=>f.visibleRail.status==='MEASURED'&&f.readouts.status==='MEASURED')
      ?'DIRECTIONAL_BROWSER_PASS':'DIRECTIONAL_MARKER_PASS_CANVAS_LIMITED';
  }catch(error){
    row.status='FAIL';
    row.errors.push(error.stack??String(error));
  }finally{await page.close();}
}

try{
  browser=await launchBrowser();report.browser=browser.version();
  await checkPreset(balmer,async(page,panel,row)=>{
    const selector=panel.getByLabel('发光初态群体（独立于探针）',{exact:true});
    await reveal(selector);
    const target={excitedLevelN:6,populationMode:'ensemble',probeKind:'photon',probeEnergyEv:12.09};
    const before=await sample(page,panel,row,'ensemble',target);
    await selector.selectOption('single-atom');
    const after=await sample(page,panel,row,'one-adjacent-cascade',{...target,populationMode:'single-atom'});
    checkNextPaint(before,after);
    assert.equal(before.marker.reachedLevel,after.marker.reachedLevel,'Changing the emission population must not change the separate probe result');
    near(after.marker.absorbedEnergyEv,before.marker.absorbedEnergyEv,1e-12,'Same independent rounded-resonance probe');
  });
  await checkPreset(excitation,async(page,panel,row)=>{
    const selector=panel.getByLabel('基态激发探针类型',{exact:true});
    await reveal(selector);
    const target={excitedLevelN:4,populationMode:'single-atom',probeKind:'electron',probeEnergyEv:12.5};
    const before=await sample(page,panel,row,'electron-n3',target);
    await selector.selectOption('photon');
    const after=await sample(page,panel,row,'photon-transmitted',{...target,probeKind:'photon'});
    checkNextPaint(before,after);
    for(const key of ['bohrLinesCount','totalCombinationLines','maxSingleAtomLines','hAlphaNm'])
      assert.equal(after.marker[key],before.marker[key],'Changing the probe must not change the emission spectrum: '+key);
    if(before.visibleRail.status==='MEASURED'&&after.visibleRail.status==='MEASURED')
      for(let i=0;i<before.visibleRail.peaks.length;i++)near(after.visibleRail.peaks[i].nm,before.visibleRail.peaks[i].nm,.1,'Same drawn emission wavelength after probe switch');
  });
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
  const reportPath=path.join(out,'report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  const entries=report.rows.flatMap(row=>row.frames.map(f=>[f.sha256,f.file]));
  entries.push([hash(fs.readFileSync(reportPath)),'report.json']);
  fs.writeFileSync(path.join(out,'SHA256SUMS'),entries.map(([sha,file])=>sha+'  '+file).join('\n')+'\n');
  for(const row of report.rows)console.log(row.preset,row.status,row.frames.map(f=>f.visibleRail.status).join(','),row.errors.join('\n'));
  if(report.rows.map(row=>row.preset).join(',')!==[balmer,excitation].join(',')||
    report.rows.some(row=>!row.status.startsWith('DIRECTIONAL_'))||report.externalRequests.length)process.exitCode=1;
}
