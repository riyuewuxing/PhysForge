// Independent focused browser physics proof, using the exact archived product.
// Observe the actual rendered dataset and Canvas text. All interventions are UI events.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product='250881b6034759bd0b79103b64f2e0add2023111';
const expectedDist='8cff0df8ffe2cc50fe417d7fb68a309469fe797a0707117afbc7bdb334855597';
const out='artifacts/c009-t03-s02-physics',root='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git('rev-parse','HEAD');
assert.equal(git('merge-base',source,product),product);
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>['scripts/requalification-c009-s02-physics.mjs','.github/workflows/v4-c009-t03-s02-physics.yml'].includes(p)));
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,product);assert.equal(build.distSha256,expectedDist);
assert.equal(hash(JSON.stringify(walk(root))),expectedDist);assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const q=1.602176634e-19,m=1.67262192369e-27;
const cyclotronOnly=process.env.PHYSFORGE_CYCLO_ONLY==='1';
const near=(a,b,rtol=1e-8,atol=0,label='')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=atol+rtol*Math.abs(b),label+' actual='+a+' expected='+b);
fs.mkdirSync(out,{recursive:true});
const report={source,product,build,scope:'Focused browser physical assertions only; not full visual, Story, export or offline acceptance.',rows:[],external:[]};
function installProbe(){
  const original=CanvasRenderingContext2D.prototype.fillText;
  const text=new WeakMap(),history=[];
  CanvasRenderingContext2D.prototype.fillText=function(value,...args){
    if(this.canvas.dataset.testid==='simulation-canvas'){
      const s=String(value);
      if(s.startsWith('真实洛伦兹轨迹 · ')||s.includes(' 次过缝 · t=')||s.startsWith('开路 ℰ=')||s.startsWith('开路 ε=')||s.startsWith('磁流体发电机 · P_R=')||s.startsWith('当前 K=')) {
        const prev=text.get(this.canvas)??{};
        text.set(this.canvas,{...prev,[(s.startsWith('磁流体发电机')||s.startsWith('当前 K='))?'summary':'hud']:s});
      }
    }
    return original.call(this,value,...args);
  };
  function sample(){
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const s=JSON.parse(canvas?.dataset.deviceRendered??'null');
    return s?{state:s,...text.get(canvas)}:null;
  }
  window.__pfDeviceSample=sample;
  window.__pfDeviceHistory=history;
  const tick=()=>{const s=sample();if(s&&history.length<2000&&JSON.stringify(s)!==JSON.stringify(history.at(-1)))history.push(s);requestAnimationFrame(tick);};
  requestAnimationFrame(tick);
}
const {origin,server}=await startDistServer();let browser;
async function sample(page,predicate,argument){
  const h=await page.waitForFunction(predicate,argument,{timeout:20000});
  try{return await h.jsonValue();}finally{await h.dispose();}
}
async function capture(page,row,phase,s,extra={}){
  const file=row.preset+'--'+phase+'.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
  row.observations.push({phase,...extra,sample:s,file,sha256:hash(bytes)});
}
async function reveal(control){if(!await control.isVisible())await control.locator('xpath=ancestor::details[1]/summary').click();await control.scrollIntoViewIfNeeded();}
async function playTo(page,pattern){
  const btn=page.getByTestId('topbar').getByTestId('btn-play-pause');
  assert.ok(await btn.isEnabled());await btn.click();
  const s=await sample(page,p=>{const x=window.__pfDeviceSample?.();return x&&new RegExp(p).test(x.hud??'')?x:null;},pattern);
  await btn.click();
  const end=await page.evaluate(()=>window.__pfDeviceSample());
  assert.ok(new RegExp(pattern).test(end.hud??''),'terminal changed after pause');
  assert.ok(end.state.demoTime>=s.state.demoTime);
  await page.waitForTimeout(180);
  assert.deepEqual(await page.evaluate(()=>window.__pfDeviceSample()),end,'paused state changed');
  return end;
}
async function run(preset,device,fn){
  const row={preset,device,status:'RUNNING',observations:[],errors:[]};report.rows.push(row);
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(String(e)));
    await page.route('**/*',route=>{const u=route.request().url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/')){report.external.push({preset,url:u});return route.abort();}return route.continue();});
    await page.addInitScript(installProbe);
    await page.goto(origin+'/PhysForge/?model=stse-em-devices-suite&preset='+preset,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(({preset,device})=>document.querySelector('[data-testid="preset-select"]')?.value===preset&&JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.deviceRendered??'null')?.device===device,{preset,device});
    const panel=page.getByTestId('right-control-panel');
    assert.equal(await panel.getByTestId('preset-select').inputValue(),preset);
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    await fn(page,panel,row);
    assert.deepEqual(row.errors,[]);row.status='FOCUSED_BROWSER_PASS';
  }catch(e){row.status='FAIL';row.errors.push(e.stack??String(e));}
  finally{await page.close();}
}
try{
  browser=await launchBrowser();report.browser=browser.version();
  if(!cyclotronOnly)await run('mhd-peak-power','mhd-generator',async(page,panel,row)=>{
    const load=panel.getByTestId('param-slider-mhdLoadOhm');await reveal(load);
    const eps=2*.4*1200,r=.2*.4/.1;
    row.oracle={epsilonV:eps,internalOhm:r,formula:'I=epsilon/(R+r), U=IR, P=I²R; P maximum at R=r'};
    const observations=[];
    async function measure(R,phase){
      const s=await sample(page,({R,I,P})=>{const x=window.__pfDeviceSample?.();return x&&x.state.device==='mhd-generator'&&Math.abs(x.state.mhdLoadCurrentA-I)<1e-6&&Math.abs(x.state.mhdOutputWatt-P)<1e-5&&x.summary?.includes('P_R='+Math.round(P)+' W')?x:null;},{R,I:eps/(R+r),P:(eps/(R+r))**2*R});
      const actual=await load.evaluate(el=>el.valueAsNumber);near(actual,R,0,1e-10,'load slider');
      const I=eps/(R+r),U=I*R,P=I*U;
      near(s.state.mhdLoadCurrentA,I);near(s.state.mhdTerminalVoltageV,U);near(s.state.mhdOutputWatt,P);
      near(eps*I,P+I*I*r);
      assert.ok(s.summary.includes('r=0.80 Ω'),'painted internal resistance missing');
      observations.push({R,P});await capture(page,row,phase,s,{R,I,U,P});
    }
    await measure(.8,'matched');
    for(let i=0;i<4;i++)await load.press('ArrowLeft');
    await measure(.4,'half-resistance');
    for(let i=0;i<12;i++)await load.press('ArrowRight');
    await measure(1.6,'double-resistance');
    for(let i=0;i<8;i++)await load.press('ArrowLeft');
    await measure(.8,'restored');
    assert.ok(observations[0].P>observations[1].P&&observations[0].P>observations[2].P);
    near(observations[1].P,observations[2].P);near(observations[0].P,observations[3].P);
  });
  for(const [preset,B,R,relative] of [['cyclotron-classic-vs-rel',1.5,.45,true],['cyclotron-gap-classroom',.6,.15,false]]){
    await run(preset,'cyclotron',async(page,panel,row)=>{
      const U=25000,Klim=q*q*B*B*R*R/(2*m);row.oracle={q,m,B,R,U,Klim,formula:'classical gap gain |q|U; K_limit=q²B²R²/(2m); discrete wall termination is not K_limit'};
      const start=await sample(page,()=>{const x=window.__pfDeviceSample?.();return x&&x.state.cyclotronGapCount===1&&x.hud?.includes('1 次过缝')?x:null;});
      const verifyAnalyticSummary=s=>{const match=s.summary?.match(/理想经典上限 ([\d.]+) MeV/);assert.ok(match,'missing painted analytical upper limit '+s.summary);near(Number(match[1]),Klim/(q*1e6),0,0.000501,'classical analytical upper limit in painted HUD');};
      verifyAnalyticSummary(start);near(start.state.cyclotronEnergyJ,q*U,1e-10,1e-30);
      await capture(page,row,'classical-initial',start);
      const end=await playTo(page,'到达装置外缘');
      verifyAnalyticSummary(end);near(end.state.cyclotronMaxEnergyJ,end.state.cyclotronEnergyJ,1e-9,1e-30,'actual discrete terminal energy');
      assert.ok(end.state.cyclotronEnergyJ<=Klim+q*U,'finite-wall termination beyond classical geometric allowance');
      near(end.state.cyclotronEnergyJ,end.state.cyclotronGapCount*q*U,1e-9,1e-30);
      assert.ok(end.state.cyclotronGapCount>1);near(end.state.cyclotronPhaseSlipRad,0,0,1e-8);
      const trace=(await page.evaluate(()=>window.__pfDeviceHistory)).filter(s=>s.state.device==='cyclotron'&&s.state.demoTime>0);
      assert.ok(trace.length>4,'insufficient actual rendered samples');
      for(let i=0;i<trace.length;i++){
        const s=trace[i].state;near(s.cyclotronEnergyJ,s.cyclotronGapCount*q*U,1e-9,1e-30);
        if(i)assert.ok(s.cyclotronGapCount>=trace[i-1].state.cyclotronGapCount);
      }
      row.classicalTrace=trace;await capture(page,row,'classical-wall',end);
      if(relative){
        const toggle=panel.getByLabel('启用相对论质速失谐',{exact:true});await reveal(toggle);await toggle.check();
        const initial=await sample(page,()=>{const x=window.__pfDeviceSample?.();return x&&x.state.demoTime===0&&x.state.cyclotronGapCount===1&&x.hud?.includes('1 次过缝')?x:null;});
        await capture(page,row,'relative-initial',initial);
        const detuned=await playTo(page,'失去加速同步');
        verifyAnalyticSummary(detuned);near(detuned.state.cyclotronMaxEnergyJ,detuned.state.cyclotronEnergyJ,1e-9,1e-30,'relative discrete terminal energy');
        assert.ok(detuned.state.cyclotronPhaseSlipRad>=Math.PI/2);
        assert.ok(detuned.state.cyclotronEnergyJ<end.state.cyclotronEnergyJ);
        assert.ok(detuned.state.cyclotronEnergyJ<detuned.state.cyclotronGapCount*q*U);
        await capture(page,row,'relative-detuned',detuned);
      }
    });
  }
  if(!cyclotronOnly)await run('velocity-selector-spectrometer','velocity-selector',async(page,panel,row)=>{
    const E=200000,B=1,v=200000,mass=3.34e-27,B2=.5;
    row.oracle={E,B,v,mass,B2,q,selectedSpeed:E/B,radiusM:mass*v/(q*B2),formula:'v=E/B; r=mv/(|q|B2), magnetic force does no work'};
    const initial=await sample(page,()=>{const x=window.__pfDeviceSample?.();return x&&x.state.device==='velocity-selector'&&x.hud?.includes('飞行中')?x:null;});
    near(initial.state.selectedSpeed,E/B);near(initial.state.particleSpeedMps,v);
    await capture(page,row,'matched-initial',initial);
    const exit=await playTo(page,'通过出射狭缝');
    near(exit.state.particleSpeedMps,v);assert.match(exit.hud,/t=0\.300 μs/);
    await capture(page,row,'matched-transmitted',exit);
    const device=panel.locator('#param-device');await reveal(device);await device.selectOption('mass-spectrometer');
    const spec=await sample(page,()=>{const x=window.__pfDeviceSample?.();return x&&x.state.device==='mass-spectrometer'&&x.hud?.includes('飞行中')?x:null;});
    near(spec.state.spectrometerRadiusM,mass*v/(q*B2));near(spec.state.particleSpeedMps,v);
    await capture(page,row,'spectrometer-initial',spec);
    const detection=await playTo(page,'到达探测板|未到达有效探测面');
    near(detection.state.particleSpeedMps,v);near(detection.state.spectrometerRadiusM,mass*v/(q*B2));
    assert.match(detection.hud,/到达探测板/);
    await capture(page,row,'spectrometer-detected',detection);
  });
}finally{
  if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  for(const r of report.rows)console.log(r.preset,r.status,r.errors.join('\n'));
  if(report.rows.length!==(cyclotronOnly?2:4)||report.rows.some(r=>r.status!=='FOCUSED_BROWSER_PASS')||report.external.length)process.exitCode=1;
}
