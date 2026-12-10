// Exact candidate, isolated classroom optics-free suite.
// Observe genuine canvas publications and drive only the allowlisted user controls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';

const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(product,process.env.PF_PRODUCT_SHA);
const out=path.resolve('artifacts/p02-sol-temporal'), sha=b=>createHash('sha256').update(b).digest('hex');
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry?.startsWith('/PhysForge/assets/'));
const fixtures=[
  ['kinetic-md-300-maxwell','md',300,true,1],
  ['md-400-pollen','md',400,true,1],
  ['md-fast-sample','md',200,false,2],
  ['carnot-ideal-cycle','carnot'],
  ['carnot-crossed-reservoirs','invalid'],
  ['rect-pv-thermo-cycle','rect'],
  ['rect-pv-wide','rect'],
  ['half-life-mc-ensemble','sample'],
];
const report={schema:'physforge.p02.sol.temporal.v1',product,driver:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,
  entry,effectiveDist:sha(fs.readFileSync(path.join(out,'dist.SHA256SUMS'))),
  scope:'All seven T02 stocks: three genuine MD animations and four static physics/transport negatives; one synthetic half-life stock only. No stock or formal promotion.',rows:[],status:'HOLD'};
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' vs '+b+' (±'+t+')');
const waitPaint=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
async function frame(c,k){return c.evaluate((e,k)=>JSON.parse(e.dataset[k]??'null'),k);}
async function waitState(p,sel,k,minimum){return p.waitForFunction(({sel,k,minimum})=>{
  const s=JSON.parse(document.querySelector(sel)?.dataset[k]??'null');return s&&s.t>=minimum;
},{sel,k,minimum},{timeout:32000});}
function select(q,type){
  if(type==='sample')return {t:q.t,outerTime:q.outerTime,n:q.remainingCount,fraction:q.remainingFraction,expect:q.expectedRemainingCount};
  return {t:q.t,outerTime:q.outerTime,wall:q.wallPressure,impulse:q.wallImpulseTotal,L:q.boxSize,
    e:q.kineticEnergy,gasE:q.gasSpeeds.reduce((v,s)=>v+s*s/2,0),temperature:q.temperatureProxy,
    n:q.gasCount,pollen:q.pollenCount,particles:q.particleCount,trails:q.trailCount,gap:q.wallGap,
    collisions:q.collisions,substeps:q.substepsLast,energyRelativeError:q.energyRelativeError};
}
async function collect(p,sel,k,type){
  // Observe DOM mutations from the product's real render loop; never advance it directly.
  await p.evaluate(({sel,k,type})=>{
    const c=document.querySelector(sel),a=k==='nuclearRendered'?'data-nuclear-rendered':'data-thermal-rendered',arr=[];
    window.__p02FrameSamples=arr;
    const sample=()=>{const q=JSON.parse(c.dataset[k]??'null');if(!q||arr.at(-1)?.t===q.t||arr.length>=1800)return;
      arr.push(type==='sample'?{t:q.t,outerTime:q.outerTime,n:q.remainingCount,fraction:q.remainingFraction,expect:q.expectedRemainingCount,q0:q.nucleiCountN0,halfLife:q.halfLifeS,mode:q.mode}:{
        t:q.t,outerTime:q.outerTime,wall:q.wallPressure,impulse:q.wallImpulseTotal,L:q.boxSize,e:q.kineticEnergy,
        gasE:q.gasSpeeds.reduce((v,s)=>v+s*s/2,0),temperature:q.temperatureProxy,n:q.gasCount,pollen:q.pollenCount,
        particles:q.particleCount,trails:q.trailCount,gap:q.wallGap,collisions:q.collisions,substeps:q.substepsLast,
        energyRelativeError:q.energyRelativeError,mode:q.mode,physicalSpeed:q.mdSpeedScale});};
    new MutationObserver(sample).observe(c,{attributeFilter:[a]});sample();
  },{sel,k,type});
}
async function shot(p,r,label){const b=await p.screenshot({animations:'disabled'}),file=r.stock+'-'+r.host+'-'+label+'.png';
  fs.writeFileSync(path.join(out,file),b);r.images.push({file,bytes:b.length,sha256:sha(b)});}
async function raster(c){const v=await c.screenshot({animations:'disabled'});return sha(v);}

function staticOracle(q,type){
  assert.equal(q.t,0);assert.equal(q.outerTime,0);assert.equal(q.pollenCount,0);assert.deepEqual(q.gasSpeeds,[]);
  const c=q.cycle;
  if(type==='invalid'){
    assert.equal(q.mode,'cycle-carnot');assert.equal(q.cycleValid,0);assert.equal(q.tHotK,400);assert.equal(q.tColdK,450);
    assert.ok(!Object.hasOwn(q,'efficiencyPct')&&!Object.hasOwn(q,'sumWJ'));assert.equal(c.segments.length,0);
    return {valid:false,noEfficiency:true,request:[q.tHotK,q.tColdK]};
  }
  assert.equal(q.cycleValid,1);assert.equal(c.segments.length,4);
  const n=q.molesN,R=8.31446261815324,r=q.compressionRatioV2OverV1,C=q.tColdK,H=q.tHotK,rp=q.rectPressureRatio;
  const expectedWork=type==='carnot'?n*R*(H-C)*Math.log(r):n*R*C*(rp-1)*(r-1);
  const expectedMax=type==='carnot'?H:C*rp*r;
  near(q.minTemperatureK,C,1e-8,'min T');near(q.maxTemperatureK,expectedMax,1e-8,'max T');
  near(q.sumWJ,expectedWork,1e-8,'cycle work');near(q.sumQJ,q.sumWJ,1e-8,'cycle Q=W');near(q.sumDuJ,0,1e-10,'cycle dU');
  near(q.carnotEfficiencyPct,100*(1-C/expectedMax),1e-8,'temperature bound');
  c.segments.forEach((seg,i)=>{
    near(seg.qJ-seg.wJ,seg.duJ,1e-8,'segment first law');
    const first=seg.points[0],last=seg.points.at(-1),next=c.segments[(i+1)%4].points[0];
    near(last.vL,next.vL,1e-8,'closed segment V');near(last.pKPa,next.pKPa,1e-8,'closed segment p');
    near(seg.duJ,1.5*(last.vL*last.pKPa-first.vL*first.pKPa),1e-8,'monatomic segment dU from endpoints');
    if(type==='carnot'){
      const exponent=i%2===0?1:5/3,norm=first.pKPa*first.vL**exponent;
      for(const p of seg.points)near(p.pKPa*p.vL**exponent,norm,Math.max(1,norm)*1e-10,'entire reversible PV curve');
    }
  });
  if(type==='carnot')near(q.efficiencyPct,100*(1-C/H),1e-8,'Carnot efficiency');
  else assert.ok(q.efficiencyPct<q.carnotEfficiencyPct);
  return {valid:true,W:q.sumWJ,Q:q.sumQJ,dU:q.sumDuJ,eta:q.efficiencyPct,minK:q.minTemperatureK,maxK:q.maxTemperatureK,segments:c.segments.length};
}
function mdOracle(samples,initial,N,pollen,speed){
  const E0=initial.kineticEnergy;let impulse=0,maxRelE=0,maxPressureError=0,maxPollenEnergy=0,maxCollision=0;
  for(const s of samples){
    assert.equal(s.mode,'kinetic-md-box');assert.equal(s.n,N);assert.equal(s.pollen,Number(pollen));assert.equal(s.particles,N+Number(pollen));assert.equal(s.physicalSpeed,speed);
    near(s.t,s.outerTime,1e-9,'model versus host time');near(s.gasE/N,s.temperature,1e-9,'gas-only temperature');assert.ok(s.gap>=-1e-10);
    assert.ok(s.impulse>=impulse-1e-9);impulse=s.impulse;
    const rel=Math.abs(E0-s.e)/E0;assert.ok(rel<1e-8);near(s.energyRelativeError,rel,1e-10,'energy report');
    const tracer=s.e-s.gasE;assert.ok(tracer>=-1e-8);if(!pollen){near(tracer,0,1e-8,'no fictitious pollen');assert.equal(s.trails,0);}else assert.ok(s.trails>=1);
    if(s.t>0){const pressureError=Math.abs(s.wall*4*s.L*s.t-s.impulse);assert.ok(pressureError<1e-7);maxPressureError=Math.max(maxPressureError,pressureError);
      assert.ok(Number.isInteger(s.substeps)&&s.substeps>0);}
    else assert.equal(s.wall,undefined,'no pressure at zero time');
    maxRelE=Math.max(maxRelE,rel);maxPollenEnergy=Math.max(maxPollenEnergy,tracer);maxCollision=Math.max(maxCollision,s.collisions);
  }
  assert.ok(maxCollision>0&&impulse>0);if(pollen)assert.ok(maxPollenEnergy>1e-6);
  return {N,pollen,speed,E0,maxRelE,maxPressureError,maxPollenEnergy,maxCollision,impulse};
}
function sampleOracle(samples){
  let previous=1600,maxTheoryError=0,maxStandardizedResidual=0;
  assert.equal(samples[0].n,1600);
  for(const s of samples){
    assert.equal(s.mode,'half-life-mc');assert.equal(s.q0,1600);assert.equal(s.halfLife,2);
    near(s.t,s.outerTime,1e-9,'sample versus host time');assert.ok(Number.isInteger(s.n)&&s.n>=0&&s.n<=previous);previous=s.n;
    const probability=2**(-s.t/2),theory=1600*probability;
    near(s.expect,theory,1e-8,'theoretical mean');near(s.fraction,s.n/1600,1e-12,'empirical fraction');
    maxTheoryError=Math.max(maxTheoryError,Math.abs(s.expect-theory));
    if(s.t>=.25&&s.t<=4.25){
      const sigma=Math.sqrt(1600*probability*(1-probability)),z=Math.abs(s.n-theory)/sigma;
      assert.ok(z<5,'gross departure of deterministic sample from binomial reference');maxStandardizedResidual=Math.max(maxStandardizedResidual,z);
    }
  }
  const actual=[];
  for(const t of [.5,1,2,3,4]){
    const s=samples.find(s=>s.t>=t-1e-8);assert.ok(s&&s.t-t<.21,'no actual frame close to requested checkpoint: '+t);
    actual.push({floor:t,...s});
  }
  assert.ok(previous<1600&&previous>0);
  assert.ok(actual.some(s=>Math.abs(s.n-s.expect)>1),'sample is not an animation of the theoretical curve');
  return {maxTheoryError,maxStandardizedResidual,actual,n0:1600,halfLife:2};
}
let server,browser;
async function single(spec,host){
  const [stock,type,N,pollen,speed]=spec,file=host==='file',model=type==='sample'?'modern-nuclear-recoil-decay':'thermo-cycles-kinetic-md';
  const k=type==='sample'?'nuclearRendered':'thermalRendered',cvName=file?'sf-canvas':'simulation-canvas',sel='[data-testid="'+cvName+'"]';
  const r={stock,type,host,model,status:'HOLD',images:[],errors:[],external:[]};report.rows.push(r);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  let p;
  try{
    await ctx.route('**/*',rt=>{const u=new URL(rt.request().url());if(['http:','https:'].includes(u.protocol)&&(file||u.origin!==server.origin)){r.external.push(u.origin);return rt.abort();}return rt.continue();});
    p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>r.errors.push(e.message));
    await p.addInitScript(()=>{
      window.__p02Trusted=[];
      document.addEventListener('click',ev=>{const b=ev.target?.closest?.('button');if(ev.isTrusted&&b)window.__p02Trusted.push([b.getAttribute('data-testid'),b.getAttribute('aria-label')??b.innerText.trim()]);},true);
    });
    const h=path.join(out,stock+'.html'), url=file?pathToFileURL(h).href:server.origin+'/PhysForge/?model='+model+'&preset='+stock;
    await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
    const cv=p.getByTestId(cvName);await cv.waitFor({state:'visible'});await waitState(p,sel,k,0);await waitPaint(p);
    if(file){assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
      assert.equal(await p.getByTestId(type==='sample'?'sf-f05-presets':'sf-f02-presets').inputValue(),stock);
      const b=fs.readFileSync(h);assert.ok(b.length>200000&&b.length<=2500000);r.html={bytes:b.length,sha256:sha(b)};
    }else{assert.equal(await p.getByTestId('preset-select').inputValue(),stock);
      assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname))).includes(entry));}
    const play=p.getByTestId(file?'sf-play-pause':'btn-play-pause'),step=file?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step'),
      reset=file?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset');
    const init=await frame(cv,k);assert.equal(init.t,0);assert.equal(init.outerTime,0);
    r.initialRaster=await raster(cv);await shot(p,r,'initial');
    if(!['md','sample'].includes(type)){
      r.science=staticOracle(init,type);assert.ok(await play.isDisabled());assert.ok(await step.isDisabled());
      assert.ok(await p.getByRole('combobox',{name:'播放倍速',exact:true}).isDisabled());
      await p.waitForTimeout(360);assert.deepEqual(await frame(cv,k),init);r.stableRaster=await raster(cv);
      assert.equal(r.stableRaster,r.initialRaster);r.transport='PLAY_STEP_SPEED_DISABLED_AND_T_ZERO';r.status='PASS';
    }else{
      assert.ok(await play.isEnabled());await collect(p,sel,k,type);
      if(type==='md'){const d=await frame(cv,'thermalDirectTargets');assert.ok(d.handles.some(x=>x.id==='md-speed-scale'));
        assert.equal(init.pressureMeasured,0);assert.ok(!Object.hasOwn(init,'wallPressure'));assert.equal(init.gasSpeeds.length,N);
      }else{assert.equal(init.mode,'half-life-mc');assert.equal(init.nucleiCountN0,1600);assert.equal(init.halfLifeS,2);}
      await play.click();await waitState(p,sel,k,type==='sample'?4.15:1.25);
      if(type==='md'){const d=await frame(cv,'thermalDirectTargets');assert.ok(d.playing&&!d.handles.some(x=>x.id==='md-speed-scale'));
        assert.equal(await p.getByTestId('direct-scalar-md-ensemble-inputs').count(),0);}
      await play.click();await waitPaint(p);
      const paused=await frame(cv,k);r.paused=select(paused,type);r.pausedRaster=await raster(cv);
      assert.notEqual(r.pausedRaster,r.initialRaster,'real new drawing, not just a changed readout');
      await shot(p,r,'paused');await p.waitForTimeout(250);assert.deepEqual(await frame(cv,k),paused);
      const samples=await p.evaluate(()=>window.__p02FrameSamples);r.sampleCount=samples.length;assert.ok(samples.length>=12);
      assert.ok(samples.every((s,i)=>i===0||s.t>samples[i-1].t));
      r.science=type==='md'?mdOracle(samples,init,N,pollen,speed):sampleOracle(samples);
      const sampleFile=stock+'-'+host+'-frames.json',bytes=JSON.stringify(samples,null,2)+'\n';
      fs.writeFileSync(path.join(out,sampleFile),bytes);r.frameFile={file:sampleFile,sha256:sha(bytes),bytes:Buffer.byteLength(bytes)};
      if(type==='md'){
        const d=await frame(cv,'thermalDirectTargets');assert.ok(!d.playing&&!d.handles.some(x=>x.id==='md-speed-scale'));
        r.pausedInitialOwner={visible:await p.getByTestId('direct-scalar-md-ensemble-inputs').isVisible()};
        if(r.pausedInitialOwner.visible&&stock==='md-fast-sample'){
          const owner=p.getByTestId('direct-scalar-md-ensemble-inputs');await owner.click();
          const field=p.getByTestId('direct-scalar-value-particleCountN');await field.waitFor({state:'visible'});
          await field.fill('250');assert.equal(await field.evaluate(el=>el.checkValidity()),true);
          const form=field.locator('xpath=ancestor::form');await shot(p,r,'paused-editor');
          await form.getByRole('button',{name:'应用',exact:true}).click();await waitPaint(p);
          const after=await frame(cv,k);r.pausedInitialOwner.nativeApplyAttempt={entered:250,actual:after.particleCountN,timeBefore:paused.t,timeAfter:after.t,silentlyIgnored:after.particleCountN===N&&after.t===paused.t};
          if(await owner.getAttribute('aria-expanded')==='true'){await field.focus();await p.keyboard.press('Escape');}
        }
      }
      await reset.click();await waitPaint(p);assert.deepEqual(await frame(cv,k),init);
      if(type==='md')assert.ok((await frame(cv,'thermalDirectTargets')).handles.some(x=>x.id==='md-speed-scale'));
      await shot(p,r,'reset');r.trusted=await p.evaluate(()=>window.__p02Trusted);
      assert.equal(r.trusted.filter(([id])=>id===(file?'sf-play-pause':'btn-play-pause')).length,2);
      assert.ok(r.trusted.some(([id,label])=>file?label==='复位':id==='btn-reset'));
      r.status='PASS';
    }
    assert.deepEqual(r.external,[]);assert.deepEqual(r.errors,[]);
  }catch(e){r.status='HOLD';r.error=String(e.stack??e);if(p)await shot(p,r,'failure').catch(()=>{});}
  finally{await ctx.close();}
}
try{
  browser=await launchBrowser();server=await startDistServer();report.browser=browser.version();
  for(const spec of fixtures)for(const h of ['web','file'])await single(spec,h);
  report.observedPausedEditor=(report.rows.filter(r=>r.pausedInitialOwner?.nativeApplyAttempt?.silentlyIgnored).map(r=>r.host));
  report.staticPairs=report.rows.filter(r=>r.transport&&r.status==='PASS').length/2;
  if(report.rows.length===16&&report.rows.every(r=>r.status==='PASS'))report.status=report.observedPausedEditor.length?'PASS_SCIENCE_AND_STATIC_TRANSPORT_WITH_PAUSED_OWNER_DEFECT':'PASS_EXACT_CANDIDATE_SCOPED';
}
finally{
  if(browser)await browser.close();if(server)await new Promise(r=>server.server.close(r));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log('P02_SOL_TEMPORAL '+JSON.stringify(report));
  if(report.status==='HOLD')process.exitCode=1;
}
