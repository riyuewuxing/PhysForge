import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// The Hall-only run adds the visible thickness/unchanged SI proof and
// must not revisit the separately archived flowmeter directional case.
const candidate='654f896c5a1fe67cb209222b582a87d549ca19fa';
const script='scripts/requalification-hall-flowmeter-directional.mjs';
const helper='scripts/visual-audit.mjs';
const model='stse-em-devices-suite';
const hallPreset='hall-electron-vs-hole',flowPreset='flowmeter-open-circuit';
const onlyPreset=process.env.V4_ONLY_PRESET??'';
assert.ok(onlyPreset===''||onlyPreset===hallPreset,'Only the named Hall preset may be selected with V4_ONLY_PRESET');
const expectedPresets=onlyPreset?[hallPreset]:[hallPreset,flowPreset];
const out='artifacts/requalification-hall-flowmeter-directional',dist='apps/web/dist';
const viewport={width:1920,height:1080};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(actual,expected,tolerance,label)=>assert.ok(
  Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,
  label+': got '+actual+', expected '+expected+' ± '+tolerance
);
const number=s=>Number(s.replace('−','-'));

function checkedBuild(){
  const source=git(['rev-parse','HEAD']);
  for(const file of [script,helper])assert.deepEqual(fs.readFileSync(file),
    execFileSync('git',['show',source+':'+file]),file+' must match the committed bytes');
  assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,candidate,'Set PHYSFORGE_PRODUCT_SHA to the exact pinned product');
  const expectedDistSha256=process.env.PHYSFORGE_DIST_SHA256??'';
  assert.match(expectedDistSha256,/^[a-f0-9]{64}$/,'Set PHYSFORGE_DIST_SHA256 from the archived dist provenance, not the ZIP');
  assert.equal(git(['merge-base',candidate,source]),candidate,'Product must be an ancestor of the harness');
  assert.ok(git(['diff','--name-only',candidate,source]).split('\n').filter(Boolean)
    .every(file=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(file)),'Product changed after the pinned build');
  const provenance=path.join(dist,'t02-build-provenance.json');
  const build=JSON.parse(fs.readFileSync(provenance,'utf8'));
  const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const file=path.join(dir,entry.name);
    return entry.isDirectory()?files(file):entry.name==='t02-build-provenance.json'?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(build.source,candidate,'Do not substitute a different product build');
  assert.equal(build.distSha256,expectedDistSha256,'Archived dist provenance must match the pinned tree digest');
  assert.equal(hash(JSON.stringify(files(dist))),expectedDistSha256,'Dist tree mismatch');
  assert.equal(build.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))),'Index HTML mismatch');
  return {source,product:candidate,expectedDistSha256,scriptSha256:hash(fs.readFileSync(script)),build};
}

// Observe real draws; the browser wrapper does not set app/solver state or
// substitute text/pixels. Bind a cue label to its actual stroked arrowhead.
function installCanvasProbe(device){
  const contexts=new WeakMap(),latest=new WeakMap();
  const proto=CanvasRenderingContext2D.prototype;
  const native={};
  for(const name of ['beginPath','moveTo','lineTo','arc','stroke','fill','fillText'])native[name]=proto[name];
  let serial=0;
  const cues=new Set(['I','电子漂移','空穴漂移','E_H','F洛','v']);
  function scope(ctx){
    return ctx.canvas.dataset.testid==='simulation-canvas'&&
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='stse-em-devices-suite'&&
      document.querySelector('#param-device')?.value===device;
  }
  function state(ctx){
    if(!scope(ctx))return null;
    let s=contexts.get(ctx);
    if(!s){
      s={path:[],arrow:null,ring:null,arrows:[],terminals:[],magneticDots:[]};
      contexts.set(ctx,s);
    }
    return s;
  }
  function pt(ctx,x,y){
    const t=ctx.getTransform();
    return {x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f};
  }
  function shape(ctx,op,x,y,extra={}){
    const s=state(ctx);
    if(s&&s.path.length<12)s.path.push({op,x,y,pixel:pt(ctx,x,y),...extra});
  }
  const same=(a,b)=>Math.abs(a.x-b.x)<1e-5&&Math.abs(a.y-b.y)<1e-5;
  proto.beginPath=function(){
    const result=native.beginPath.apply(this,arguments),s=state(this);
    if(s)s.path=[];
    return result;
  };
  proto.moveTo=function(x,y){const result=native.moveTo.apply(this,arguments);shape(this,'M',x,y);return result;};
  proto.lineTo=function(x,y){const result=native.lineTo.apply(this,arguments);shape(this,'L',x,y);return result;};
  proto.arc=function(x,y,r,begin,end){
    const result=native.arc.apply(this,arguments);
    shape(this,'A',x,y,{r,complete:Math.abs(end-begin)>=2*Math.PI-1e-6});
    return result;
  };
  proto.stroke=function(){
    const result=native.stroke.apply(this,arguments),s=state(this);
    if(!s)return result;
    s.arrow=null;s.ring=null;
    const ops=s.path.map(p=>p.op).join('');
    if(!arguments.length&&ops==='MLMLL'){
      const [start,tip,wingA,head,wingB]=s.path;
      const dx=tip.pixel.x-start.pixel.x,dy=tip.pixel.y-start.pixel.y;
      const behind=p=>(p.pixel.x-tip.pixel.x)*dx+(p.pixel.y-tip.pixel.y)*dy<0;
      if(same(tip,head)&&behind(wingA)&&behind(wingB)&&!same(wingA,wingB))
        s.arrow={start,tip,wingA,wingB,color:this.strokeStyle};
    }else if(!arguments.length&&ops==='A'&&s.path[0].complete&&s.path[0].r>2&&
      ['#38bdf8','#075985'].includes(this.strokeStyle)){
      s.ring={...s.path[0],color:this.strokeStyle};
    }
    return result;
  };
  proto.fill=function(){
    const result=native.fill.apply(this,arguments),s=state(this);
    if(s?.ring&&s.path.length===1){
      const dot=s.path[0];
      if(dot.op==='A'&&dot.complete&&dot.r<s.ring.r&&same(dot,s.ring)&&this.fillStyle===s.ring.color)
        s.magneticDots.push({pixel:dot.pixel,ringRadius:s.ring.r,dotRadius:dot.r});
      s.ring=null;
    }
    return result;
  };
  proto.fillText=function(text,x,y){
    const result=native.fillText.apply(this,arguments),s=state(this);
    if(!s||typeof text!=='string')return result;
    const drawn={text,pixel:pt(this,x,y),font:this.font};
    if(cues.has(text)&&s.arrow){
      const {start,tip,wingA,wingB,color}=s.arrow;
      // Match the Canvas label anchor to the corresponding arrow, not to an
      // unrelated stroke such as an electrode, rail or earlier visual frame.
      if(same({x,y},{x:(start.x+tip.x)/2+6,y:(start.y+tip.y)/2-8}))s.arrows.push({
        ...drawn,start:start.pixel,tip:tip.pixel,wingA:wingA.pixel,wingB:wingB.pixel,color
      });
      s.arrow=null;
    }
    if(/^(上|下) [＋−0]$/.test(text))s.terminals.push(drawn);
    if((/^I .*漂移.*U=V下−V上=/.test(text)||text.startsWith('开路 U=V下−V上='))&&text.endsWith(' · 示意慢放')){
      latest.set(this.canvas,{
        serial:++serial,canvas:[this.canvas.width,this.canvas.height],hud:drawn,
        arrows:s.arrows,terminals:s.terminals,magneticDots:s.magneticDots
      });
      contexts.delete(this);
    }
    return result;
  };
  window.__pfHallFlowPaint=()=>latest.get(document.querySelector('[data-testid="simulation-canvas"]'))??null;
}

const sIE=1.602176634e-19;
const hallInputs={I:3,B:0.8,n:2e24,d:0.0005};
const hallThicknessRangeM={min:0.0002,max:0.003,step:0.0001};
const hallSteppedThicknessM=0.0006;
const hallMagnitudeMv=1000*hallInputs.I*hallInputs.B/(hallInputs.n*sIE*hallInputs.d);
const flowInputs={B:1,D:0.2,v:100};
const flowArea=Math.PI*(flowInputs.D/2)**2;
const flowQ=flowArea*flowInputs.v;
const hallHud=/^I (→|←|静止) · (电子|空穴)漂移 (→|←|静止) · U=V下−V上=([+\-−]?\d+\.\d{4}) mV · (下[+−] \/ 上[+−]|两极等势) · 示意慢放$/u;
const flowHud=/^开路 U=V下−V上=([+\-−]?\d+\.\d{3}) V · Q=([+\-−]?\d+\.\d{3}e[+-]?\d+) m³\/s · (下[+−] \/ 上[+−]|两极等势) · 示意慢放$/u;

function terminals(frame,sign){
  const expected=sign===0?['上 0','下 0']:sign>0?['上 −','下 ＋']:['上 ＋','下 −'];
  assert.equal(frame.terminals.length,2,'Both actual painted electrodes must carry labels');
  const [upper,lower]=expected.map(label=>frame.terminals.find(x=>x.text===label));
  assert.ok(upper&&lower,'Expected both electrode labels '+expected.join(', ')+'; got '+frame.terminals.map(x=>x.text).join(', '));
  assert.ok(upper.pixel.y<lower.pixel.y,'Upper/lower labels should be in that displayed order');
}

function direction(frame,label,axis,sign){
  const matched=frame.arrows.filter(a=>a.text===label);
  assert.equal(matched.length,1,'One actual painted arrow for '+label);
  const [{start,tip}]=matched;
  const delta={x:tip.x-start.x,y:start.y-tip.y}; // screen points down; world +y is up
  assert.ok(sign*delta[axis]>1&&Math.abs(delta[axis==='x'?'y':'x'])<0.5,
    label+' wrong rendered direction: '+JSON.stringify(delta));
}

function assertHall(frame,carrier,thicknessM=hallInputs.d){
  const electron=carrier==='electron',sign=electron?-1:1;
  const m=frame.hud.text.match(hallHud);
  assert.ok(m,'Live Hall HUD was not understood: '+frame.hud.text);
  assert.equal(m[1],'→','Conventional current should stay +x');
  assert.equal(m[2],electron?'电子':'空穴');
  assert.equal(m[3],electron?'←':'→','Drift changes sign with carrier type');
  const voltageMv=number(m[4]);
  near(voltageMv,sign*hallMagnitudeMv*hallInputs.d/thicknessM,0.000050001,'Signed Hall readout (mV, four decimals)');
  assert.equal(m[5],electron?'下− / 上+':'下+ / 上−','HUD must match lower-minus-upper sign');
  terminals(frame,sign);
  direction(frame,'I','x',1);
  direction(frame,electron?'电子漂移':'空穴漂移','x',sign);
  direction(frame,'E_H','y',sign);
  direction(frame,'F洛','y',-1);
  assert.ok(frame.magneticDots.length>0,'Out-of-page B must be depicted with ring-dot marks');
  return {voltageMv};
}

function assertFlow(frame,B){
  const m=frame.hud.text.match(flowHud);
  assert.ok(m,'Live open-circuit HUD was not understood: '+frame.hud.text);
  const voltageV=number(m[1]),volumeRateM3ps=number(m[2]);
  near(voltageV,B*flowInputs.D*flowInputs.v,0.000500001,'Open-circuit lower-minus-upper voltage (V)');
  near(volumeRateM3ps,flowQ,0.000500001,'Independent circle-area volume flow (m³/s)');
  assert.equal(m[3],B===0?'两极等势':'下+ / 上−');
  terminals(frame,Math.sign(B));
  direction(frame,'v','x',1);
  assert.equal(frame.magneticDots.length>0,B>0,'Rendered ring-dots should reflect presence of +z field');
  return {voltageV,volumeRateM3ps};
}

fs.mkdirSync(out,{recursive:true});
const report={
  ...checkedBuild(),browser:null,viewport,locale:'zh-CN',
  presetScope:expectedPresets,
  scope:(onlyPreset?'Hall-only workbench thickness display and carrier reversal. ':'Two named 2D workbench directional checks, with the Hall thickness display proof. ')+
    'Not continuous-animation, strict visual, whole-module, or real-device qualification.',
  observation:'Native Canvas calls and original browser screenshots, not simulated solver state; physical signs derived independently.',
  rows:[],externalRequests:[]
};
const {origin,server}=await startDistServer();
let browser;

async function settle(page){
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}
async function snapshot(page,kind,after=0){
  await settle(page);
  const handle=await page.waitForFunction(({kind,after})=>{
    const sample=window.__pfHallFlowPaint?.();
    if(!sample||sample.serial<=after)return null;
    const text=sample.hud.text;
    return (kind==='flow'?text.startsWith('开路 '):text.includes(kind==='electron'?'电子漂移':'空穴漂移'))?sample:null;
  },{kind,after},{timeout:12000});
  try{return await handle.jsonValue();}finally{await handle.dispose();}
}
async function originals(page,row,phase,paint,values,controls){
  const file=row.preset+'--'+phase+'--1920x1080.png';
  const bytes=await page.screenshot({path:path.join(out,file)});
  row.observations.push({phase,paint,values,controls,file,sha256:hash(bytes)});
}
async function slider(panel,key){
  const control=panel.getByTestId('param-slider-'+key);
  const input=await control.evaluate(el=>({value:el.valueAsNumber,min:Number(el.min),max:Number(el.max),step:Number(el.step)}));
  return {...input,readout:await panel.getByTestId('param-value-'+key).textContent()};
}
async function reveal(control){
  if(!await control.isVisible())await control.locator('xpath=ancestor::details[1]/summary').click();
  await control.scrollIntoViewIfNeeded();
}
async function checkPreset(preset,device,test){
  const row={preset,device,status:'RUNNING',observations:[],errors:[]};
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
    await page.addInitScript(installCanvasProbe,device);
    await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(({model,preset,device})=>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model&&
      document.querySelector('[data-testid="preset-select"]')?.value===preset&&
      document.querySelector('#param-device')?.value===device,{model,preset,device},{timeout:18000});
    const view=page.getByTestId('btn-view-3d');
    if(await view.isVisible()&&(await view.textContent()).includes('切回 2D'))await view.click();
    const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    const panel=page.getByTestId('right-control-panel');
    row.selectedPreset=await panel.getByTestId('preset-select').inputValue();
    await test(page,panel,row);
    assert.deepEqual(row.errors,[],'Browser runtime errors');
    row.status='DIRECTIONAL_BROWSER_PASS';
  }catch(e){
    row.status='FAIL';
    row.errors.push(e.stack??String(e));
  }finally{await page.close();}
}

try{
  browser=await launchBrowser();
  report.browser=browser.version();
  await checkPreset(hallPreset,'hall-sensor',async(page,panel,row)=>{
    const select=panel.getByLabel('载流子类型',{exact:true});
    const thickness=panel.getByTestId('param-slider-hallThicknessM');
    await reveal(select);
    await reveal(thickness);
    row.oracle={...hallInputs,elementaryChargeC:sIE,absVoltageMv:hallMagnitudeMv,
      thicknessRangeM:hallThicknessRangeM,oneStepThicknessM:hallSteppedThicknessM,
      convention:'x right, y up, B=+Bz; I=n q v_x w d. q(E+v×B)=0 gives E_y=v_x B; U=V_lower−V_upper=E_y w=IB/(n q d).',
      expected:'I right; electron drifts left, E down, lower−/upper+; hole drifts right, E up, lower+/upper−. Magnetic force down for both.',
      limit:'Schematic drift direction only, not microscopic speed, timing, or absolute electrode potentials.'};
    const readControls=async(carrier,thicknessM,display)=>{
      assert.equal(await select.inputValue(),carrier);
      assert.equal(await panel.locator('#param-device').inputValue(),'hall-sensor');
      const B=await slider(panel,'bFieldT'),I=await slider(panel,'hallCurrentA');
      const n=await slider(panel,'hallDensityPerM3'),d=await slider(panel,'hallThicknessM');
      near(B.value,hallInputs.B,1e-12,'Hall B');
      near(I.value,hallInputs.I,1e-12,'Hall I');
      // The HTML range can round an off-lattice default. Read the adjacent
      // product parameter readout for n, not a sanitized input.valueAsNumber.
      near(parseFloat(n.readout),hallInputs.n,1e11,'Hall reported n');
      near(d.value,thicknessM,1e-12,'Actual Hall slider d (m)');
      for(const key of ['min','max','step'])near(d[key],hallThicknessRangeM[key],1e-12,'Unchanged Hall slider '+key+' (m)');
      assert.equal(d.readout?.trim(),display,'Hall thickness visible readout');
      return {carrier,B,I,n,d};
    };
    const baseline=await snapshot(page,'electron');
    const baselineVoltage=assertHall(baseline,'electron');
    await originals(page,row,'electron-0p50mm',baseline,baselineVoltage,await readControls('electron',hallInputs.d,'0.50 mm'));

    // Real keyboard events on the SI slider; do not patch the DOM or app state.
    await thickness.press('ArrowRight');
    const stepped=await snapshot(page,'electron',baseline.serial);
    const steppedVoltage=assertHall(stepped,'electron',hallSteppedThicknessM);
    await originals(page,row,'electron-0p60mm-one-step',stepped,steppedVoltage,await readControls('electron',hallSteppedThicknessM,'0.60 mm'));
    await thickness.press('ArrowLeft');
    const electron=await snapshot(page,'electron',stepped.serial);
    const a=assertHall(electron,'electron');
    assert.deepEqual(a,baselineVoltage,'Restoring SI thickness must restore signed Hall voltage');
    await originals(page,row,'electron-0p50mm-restored',electron,a,await readControls('electron',hallInputs.d,'0.50 mm'));

    await select.selectOption('hole');
    const hole=await snapshot(page,'hole',electron.serial);
    const b=assertHall(hole,'hole');
    near(a.voltageMv+b.voltageMv,0,1e-8,'Voltage magnitudes after restore and actual carrier toggle');
    await originals(page,row,'hole-0p50mm-restored',hole,b,await readControls('hole',hallInputs.d,'0.50 mm'));
  });
  if(!onlyPreset)await checkPreset(flowPreset,'em-flowmeter',async(page,panel,row)=>{
    const magnetic=panel.getByTestId('param-slider-bFieldT');
    await reveal(magnetic);
    row.oracle={...flowInputs,areaM2:flowArea,volumeRateM3ps:flowQ,
      convention:'Uniform conductive flow +x, B=+Bz, effective electrode spacing D, high-resistance open circuit. Positive charges initially pushed down, negative up, so the lower electrode is higher. U=BDv and Q=vπ(D/2)².',
      limit:'The arrow depicts bulk flow, not separate ion trajectories. Q is calculated from area and given speed, not inferred from U at B=0. Demo parameter, not real-instrument calibration.'};
    const readControls=async expectedB=>{
      assert.equal(await panel.locator('#param-device').inputValue(),'em-flowmeter');
      const B=await slider(panel,'bFieldT'),D=await slider(panel,'flowDiameterM'),v=await slider(panel,'particleSpeedMps');
      near(B.value,expectedB,1e-12,'Flowmeter B');
      near(D.value,flowInputs.D,1e-12,'Flowmeter D');
      near(v.value,flowInputs.v,1e-12,'Flowmeter v');
      return {B,D,v};
    };
    const initial=await snapshot(page,'flow');
    const a=assertFlow(initial,flowInputs.B),controls=await readControls(flowInputs.B);
    await originals(page,row,'baseline',initial,a,controls);
    const minB=controls.B.min;
    assert.ok(Number.isFinite(minB)&&minB>=0&&minB<flowInputs.B,'A nonnegative lower UI field setting is required');
    await magnetic.press('Home');
    const bound=await snapshot(page,'flow',initial.serial);
    const b=assertFlow(bound,minB);
    assert.equal(b.volumeRateM3ps,a.volumeRateM3ps,'Displayed Q must not change when only B changes');
    row.zeroField=minB===0?{status:'TESTED_VIA_UI'}:{status:'NOT_RUN_UI_RANGE',minimumSupportedT:minB};
    await originals(page,row,minB===0?'zero-field':'minimum-supported-field',bound,b,await readControls(minB));
    const turns=(flowInputs.B-minB)/controls.B.step;
    near(turns,Math.round(turns),1e-8,'Restore using actual slider keyboard steps');
    assert.ok(turns>=1&&turns<=100,'Unexpected slider step count');
    for(let i=0;i<Math.round(turns);i++)await magnetic.press('ArrowRight');
    const restored=await snapshot(page,'flow',bound.serial);
    const c=assertFlow(restored,flowInputs.B);
    assert.deepEqual(c,a,'Restoring the B control must restore the live U/Q readout');
    await originals(page,row,'restored',restored,c,await readControls(flowInputs.B));
  });
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
  const reportPath=path.join(out,'report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  const entries=report.rows.flatMap(row=>row.observations.map(o=>[o.sha256,o.file]));
  entries.push([hash(fs.readFileSync(reportPath)),'report.json']);
  fs.writeFileSync(path.join(out,'SHA256SUMS'),entries.map(([sha,file])=>sha+'  '+file).join('\n')+'\n');
  for(const row of report.rows)console.log(row.preset,row.status,row.errors.join('\n'));
  if(JSON.stringify(report.rows.map(row=>row.preset))!==JSON.stringify(expectedPresets)||
    report.rows.some(row=>row.status!=='DIRECTIONAL_BROWSER_PASS')||report.externalRequests.length)
    process.exitCode=1;
}
