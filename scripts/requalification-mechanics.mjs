// T04–T07 preset evidence sweep. Successful capture is NOT full event/physical/visual sign-off.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { simulationCatalog } from '../simulations/catalog.ts';
import { startDistServer, launchBrowser } from './visual-audit.mjs';
const mechanics={
  'astro-orbital-mechanics':'m10Rendered','mech-block-conveyor':'contactRendered',
  'mech-collision-recoil':'collisionRendered','mech-conical-turntable':'turntableRendered',
  'mech-constrained-velocity':'constrainedRendered','mech-dynamic-equilibrium':'equilibriumRendered',
  'mech-kinematics-chase':'chaseRendered','mech-projectile-coupling':'projectileRendered',
  'mech-shm-resonance':'shmRendered','mech-spring-separation':'springRendered','mech-vertical-circular':'verticalRendered',
};
const electromagnetism={
  'builder-circuit-mna':'b2Rendered','builder-composite-em-field':'b1Time',
  'em-3d-magnetic-fields':'magneticRendered','em-ac-field-oscilloscope':'acRendered',
  'em-ac-generator-rms':'generatorRendered','em-capacitor-millikan':'capacitorRendered',
  'em-eddy-vortex-field':'eddyRendered','em-electrostatic-field':'electroRendered',
  'em-induction-double-rod':'inductionRendered','em-lc-rlc-oscillation':'lcRendered',
  'em-transformer-grid':'transformerRendered','em-wireframe-rotation':'wireRendered',
};
const waveOpticsThermal={
  'builder-optics-ray':'b3Rendered','optics-wave-interference':'waveOpticsRendered',
  'thermo-cycles-kinetic-md':'thermalRendered','thermo-piston-gas-laws':'thermoRendered',
  'wave-2d-ripple-fdtd':'rippleRendered','wave-vibration-coupling':'waveRendered',
};
const modernIntegrated={
  'builder-custom-ode-lab':'odeRendered','builder-mechanics-lab':'b4Rendered',
  'comp-chaos-normal-coriolis':'visibleReadout','comp-relativity-quantum-tunneling':'visibleReadout',
  'comp-rigid-rolling-slip':'visibleReadout','exp-electrical-error-lab':'visibleReadout',
  'exp-mechanics-error-lab':'visibleReadout','modern-nuclear-recoil-decay':'nuclearRendered',
  'modern-photoelectric-compton':'quantumRendered','modern-rutherford-bohr':'atomicRendered',
  'stse-em-devices-suite':'visibleReadout','stse-em-launch-regen-brake':'regenRendered',
  'stse-gravity-assist-rendezvous':'orbitCompareRendered','stse-tokamak-magnetic-mirror':'s01Rendered',
};
const civilian=new Set(['ev-pure-em-regen-brake','ev-blended-regen-mech']);
const pack=process.env.V4_QUAL_PACK||'T04';
const config={T04:[mechanics,58],T05:[electromagnetism,92],T06:[waveOpticsThermal,51],T07:[modernIntegrated,57]}[pack];
assert.ok(config,'unsupported qualification pack');
const [signals,expected]=config;
const inventory=new Map(fs.readFileSync('docs/v4-visual-preset-inventory.tsv','utf8').trim().split('\n').slice(1).map(line=>{
  const [model,ids]=line.split('\t');return [model,ids.split(',')];
}));
const order=Object.keys(signals).flatMap(model=>inventory.get(model).filter(preset=>
  model!=='stse-em-launch-regen-brake'||civilian.has(preset)).map(preset=>[model,preset]));
assert.equal(order.length,expected);
assert.ok(Object.keys(signals).every(id=>simulationCatalog.some(entry=>entry.meta.id===id)));
const shard=Number(process.env.T04_SHARD||'0'), parts=Number(process.env.T04_PARTS||'6');
assert.ok(Number.isInteger(shard)&&Number.isInteger(parts)&&parts>0&&shard>=0&&shard<parts);
const extended=pack==='T04'&&process.env.T04_MODE==='extended';
const extendedTargets={
  'kepler-ellipse-second-law':10,'hohmann-geo-transfer':12,
  'brake-safe-margin':12,'catchup-acceleration':12,'both-braking-lock':14,
  'small-angle-pendulum-reference':10,'large-angle-nonisochronous':12,
  'damped-phase-spiral':12,'forced-resonance-peak':16,'undamped-resonance':16,
  'light-rod-full-loop':8,'inner-loop-critical':9,
};
const only=process.env.V4_ONLY_PRESET;
const fdtdTimeline=pack==='T06'&&process.env.V4_FDTD_TIMELINE==='1';
const t04ContactTimeline=pack==='T04'&&process.env.V4_CONTACT_TIMELINE==='1';
const releaseTimes={
  'horizontal-natural-length-sep':.497,'incline-spring-sep':.555,'external-pull-early-sep':.357,
  'spring-recontact':.738,'smooth-dome-derail':2.029,'inner-loop-subcritical':.569,
};
const cradleTimeline=pack==='T07'&&only==='newtons-cradle-chain'&&process.env.V4_CRADLE_TIMELINE==='1';
const selected=only?order.filter(([,preset])=>preset===only):extended?order.filter(([,preset])=>Object.hasOwn(extendedTargets,preset)):fdtdTimeline?order.filter(([model])=>model==='wave-2d-ripple-fdtd'):
  t04ContactTimeline?order.filter(([model,preset])=>model==='mech-block-conveyor'||Object.hasOwn(releaseTimes,preset)):order;
if(only)assert.equal(selected.length,1);
const rows=selected.filter((_,i)=>i%parts===shard);
const out=process.env.PHYSFORGE_T04_OUT||(extended?'artifacts/t04-extended/':'artifacts/'+pack.toLowerCase()+'/')+shard;
fs.mkdirSync(out,{recursive:true});
const hash=value=>createHash('sha256').update(value).digest('hex');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source:sha,pack,shard,parts,extended,fdtdTimeline,scheduled:rows.length,rows:[],errors:[],visual:'NOT_REVIEWED',status:'EVIDENCE_SWEEP_ONLY'};
if(process.env.GITHUB_ACTIONS==='true'){
  report.dist=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
  const product=process.env.PHYSFORGE_PRODUCT_SHA||sha;
  assert.equal(report.dist.source,product);
  assert.equal(report.dist.indexSha256,hash(fs.readFileSync('apps/web/dist/index.html')));
  if(product!==sha){
    const changes=execFileSync('git',['diff','--name-only',product,sha],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
    assert.ok(changes.every(x=>/^(?:scripts\/|docs\/|\.github\/workflows\/)/.test(x)),'cannot reuse older product dist after a runtime change');
    assert.equal(execFileSync('git',['merge-base',product,sha],{encoding:'utf8'}).trim(),product);
  }
  const dir='apps/web/dist';
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);
    return e.isDirectory()?walk(f):f.endsWith('/t02-build-provenance.json')?[]:[[path.relative(dir,f),hash(fs.readFileSync(f))]];
  });
  assert.equal(report.dist.distSha256,hash(JSON.stringify(walk(dir))));
  report.product=product;
}
const {server,origin}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();report.browser=browser.version();
  const ctx=await browser.newContext({viewport:{width:1920,height:1080},locale:'zh-CN'});
  await ctx.addInitScript(()=>{
    const samples=[];window.__pfMechanicsSequence=samples;
    let previous;
    const tick=()=>{
      const key=window.__pfMechanicsSignal;
      const target=['magneticRendered','s01Rendered'].includes(key)?'three-stage-container':'simulation-canvas';
      const box=document.querySelector('[data-testid="'+target+'"]');
      const raw=key==='visibleReadout'&&box?JSON.stringify({
        time:document.querySelector('[data-testid=topbar]')?.textContent?.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/)?.[1],
        inspector:[...document.querySelectorAll('[data-testid=right-control-panel] [data-sample-time]')].slice(0,4).map(e=>[e.dataset.sampleTime,e.textContent?.slice(0,340)]),
      }):key&&box?.dataset[key];
      if(raw&&raw!==previous&&samples.length<600){
        const x=key==='b1Time'?{t:Number(raw),view:JSON.parse(box.dataset.b1Viewport||'null')}:JSON.parse(raw);
        samples.push({ms:performance.now(),x});
        previous=raw;
      }
      if(samples.length<600)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page=await ctx.newPage();page.setDefaultTimeout(11000);
  let current;
  page.on('pageerror',e=>current?.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))current?.errors.push('external '+r.url());});
  const test=id=>page.getByTestId(id);
  for(const [model,preset] of rows){
    const row={model,preset,marker:signals[model],frames:[],errors:[],physicalEvents:'NOT_QUALIFIED',visual:'NOT_REVIEWED'};
    current=row;report.rows.push(row);
    try{
      await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
      const select=test('preset-select');
      await select.waitFor({state:'visible'});
      const keys=await select.locator('option').evaluateAll(os=>os.filter(x=>x.value&&!x.disabled).map(o=>o.value));
      assert.deepEqual(keys,inventory.get(model));
      await select.selectOption(preset);
      assert.equal(await select.inputValue(),preset);
      await page.evaluate(key=>{window.__pfMechanicsSignal=key;},row.marker);
      const stageId=['magneticRendered','s01Rendered'].includes(row.marker)?'three-stage-container':'simulation-canvas';
      const stage=test(stageId),top=test('topbar'),play=top.getByTestId('btn-play-pause');
      const marked=()=>page.waitForFunction(({key,stageId})=>{
        const node=document.querySelector('[data-testid="'+stageId+'"]');
        return key==='visibleReadout'?!!node&&node.width>0&&node.height>0:!!node?.dataset[key];
      },{key:row.marker,stageId});
      await marked();
      const read=()=>stage.evaluate((node,key)=>{
        if(key==='visibleReadout')return {
          observation:'visible rendered canvas and available DOM readouts; not a simulation state reporter',
          dimensions:[node.width,node.height],
          readout:[...document.querySelectorAll('[data-testid=right-control-panel] [data-sample-time],[data-testid=fullscreen-formula]')].slice(0,4)
            .map(e=>[e.dataset.sampleTime??null,e.textContent?.slice(0,340)]),
        };
        return key==='b1Time'?{t:Number(node.dataset[key]),view:JSON.parse(node.dataset.b1Viewport||'null')}:JSON.parse(node.dataset[key]);
      },row.marker);
      const capture=async phase=>{
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
        await marked();
        const state=await read();
        const file=[model,preset,phase].join('--')+'.png';
        const screenshot=await page.screenshot({path:path.join(out,file)});
        row.frames.push({phase,file,sha256:hash(screenshot),state});
        return state;
      };
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      const initial=await capture('initial');
      const clock=page=>page.evaluate(()=>{
        const s=document.querySelector('[data-testid=topbar]')?.textContent||'';
        const m=s.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);return m?Number(m[1]):null;
      });
      if(model==='wave-2d-ripple-fdtd'&&preset==='fdtd-overlap-invalid'){
        assert.equal(initial.geometryValid,0);
        assert.equal(initial.outerTime,0);
        await top.getByTestId('btn-step').click();
        const rejected=await capture('invalid-geometry-rejected');
        assert.equal(rejected.geometryValid,0);
        assert.equal(rejected.outerTime,0);
        assert.equal(rejected.screenAverageSamples,0);
        row.animation='INVALID_GEOMETRY_REFUSAL_OBSERVED';
      }else if(await play.isEnabled()){
        await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
        const runUntil=async target=>{
          if(await play.getAttribute('aria-label')!=='暂停')await play.click();
          await page.waitForFunction(({target,closeAtTarget})=>{
            const h=document.querySelector('[data-testid=topbar]');const t=h?.textContent?.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
            const key=window.__pfMechanicsSignal;
            const a=document.querySelector('[data-testid="'+(['magneticRendered','s01Rendered'].includes(key)?'three-stage-container':'simulation-canvas')+'"]');
            const json=a?.dataset[key];
            const now=json&&JSON.parse(json);
            const reached=(closeAtTarget ? (now?.fieldTime??now?.t)>=target : t&&Number(t[1])>=target)||
              now?.terminal===1||now?.domainHalted===true||now?.atwoodAtLimit===1;
            // Pause in the same browser turn as the observed canvas sample.
            // An awaited round-trip click may let the solver overshoot under load.
            if(reached&&closeAtTarget)h?.querySelector('[data-testid=btn-play-pause][aria-label="暂停"]')?.click();
            return reached;
          },{target,closeAtTarget:fdtdTimeline||cradleTimeline||t04ContactTimeline},{timeout:Math.max(9000,1000*target+4000)});
          if(await play.getAttribute('aria-label')==='暂停')await play.click();
        };
        if(cradleTimeline){
          // Four equal 0.24 m balls, first spaced by 2 m, then by 0.50 m.
          // The pre-impact non-contact interval ends near (2-2*0.24)/3 s.
          await runUntil(.43);
          const before=await capture('before-chain-impact');
          assert.ok(before.t<(.5-.01)&&Math.abs(before.primaryVx-3)<.01&&Math.abs(before.lastBallVx)<.01);
          const ke0=.5*1*3**2;
          await runUntil(.69);
          const after=await capture('after-chain-transfer');
          assert.ok(after.rapierActive===1&&Math.abs(after.primaryVx)<.01&&Math.abs(after.lastBallVx-3)<.05);
          assert.ok(Math.abs(after.totalMomentumX-3)<.01&&Math.abs(after.kineticEnergy-ke0)/ke0<.02);
          row.observation={event:'equal-mass-chain-transfer-before-finite-rail-end',
            beforeTime:before.t,afterTime:after.t,totalMomentumX:after.totalMomentumX,kineticEnergy:after.kineticEnergy,lastBallVx:after.lastBallVx};
        }
        if(t04ContactTimeline){
          // Spring/track brackets come from the prior browser real-event
          // trace. Conveyor crossing uses its independent constant-a root.
          const cross=model==='mech-block-conveyor'
            ? (initial.vCarrier-initial.vBlock)/(initial.accelerationBlock-initial.accelerationCarrier)
            : releaseTimes[preset];
          assert.ok(cross>.15);
          await runUntil(cross-.10);
          const pre=await capture('before-contact-transition');
          assert.ok(pre.t<cross);
          await runUntil(cross+.12);
          const post=await capture('after-contact-transition');
          assert.ok(post.t>cross);
          if(model==='mech-block-conveyor'){
            assert.equal(pre.coMovingLocked,0);
            if(preset==='conveyor-inclined-downward-break'){
              assert.equal(post.coMovingLocked,0);
              assert.ok(pre.frictionOnBlockN<0&&post.frictionOnBlockN>0);
            }else {
              assert.equal(post.coMovingLocked,1);
              assert.ok(Math.abs(post.vBlock-post.vCarrier)<1e-8);
            }
            assert.ok(post.frictionHeat>=pre.frictionHeat);
          }else if(model==='mech-spring-separation'){
            assert.equal(pre.separated,0);
            assert.equal(post.separated,1);
            assert.ok(pre.normalForceN>0&&post.normalForceN===0&&post.gap>0);
            assert.ok(Math.abs(post.energyResidual)<1e-6);
          }else{
            assert.equal(pre.derailed,0);
            assert.equal(post.derailed,1);
            assert.ok(pre.normalForceN>0&&post.normalForceN===0);
            assert.ok(Math.abs(post.energy-pre.energy)<1e-5);
          }
          row.observation={event:'contact-transition-bracket',beforeTime:pre.t,afterTime:post.t,
            expectedOrPriorTime:cross,eventTime:post.separationTime??post.derailTime??null};
        }
        if(!t04ContactTimeline)await runUntil(.7);
        await capture('middle');
        const middle=await read();
        if(fdtdTimeline){
          assert.ok(initial.averageStartTime>0&&initial.stepsRun===0);
          // Stop conservatively before the estimator threshold; a real browser
          // may advance several fixed solver steps between RAF samples.
          await runUntil(Math.max(.72,initial.averageStartTime-.8));
          const before=await capture('before-screen-average');
          assert.equal(before.screenAverageSamples,0);
          assert.ok(before.fieldTime<initial.averageStartTime);
          await runUntil(initial.averageStartTime+1.1);
          const after=await capture('after-screen-average');
          assert.ok(after.fieldTime>=initial.averageStartTime);
          assert.ok(after.screenAverageSamples>0);
          assert.ok(after.screenIntensity.every(x=>Number.isFinite(x)&&x>=0));
          assert.ok(Math.max(...after.screenIntensity)>0,'no received screen signal after averaging starts');
          row.observation={event:'screen-estimator-activation',causalGate:initial.averageStartTime,
            beforeTime:before.fieldTime,afterTime:after.fieldTime,samples:after.screenAverageSamples};
        }else if(middle.terminal!==1&&middle.domainHalted!==true&&middle.atwoodAtLimit!==1)await runUntil(extended?extendedTargets[preset]:2.8);
        const end=await capture('observed-running-state');
        row.time=await clock(page);
        row.animation=Number(row.time)>0||end.terminal===1||end.domainHalted===true||end.atwoodAtLimit===1?'CAPTURED':'NO_PROGRESS';
        assert.equal(row.animation,'CAPTURED');
        if(model==='builder-mechanics-lab'&&preset==='atwood-udwadia-analytical'){
          assert.equal(end.atwoodAtLimit,1);
          assert.equal(end.rapierActive,0);
          row.observation='analytic Atwood stopped at first pulley contact';
        }
        if(model==='mech-block-conveyor'&&end.coMovingLocked===1&&typeof end.vBlock==='number'&&typeof end.vCarrier==='number'){
          assert.ok(Math.abs(end.vBlock-end.vCarrier)<1e-8,'co-moving lock does not share velocity');
          row.observation??='co-moving velocities agree in captured state';
        }
        if(model==='mech-spring-separation'&&end.separated===1){
          assert.ok(Math.abs(end.normalForceN)<1e-8,'normal force remains after separation');
          row.observation??='no normal force in captured separated state';
        }
      } else {
        row.animation='STATIC_OR_DISABLED_UNCLASSIFIED';
        // For the independent static families exercise a real enabled slider
        // when available, but record whether the marker responds rather than
        // assuming a static classification from a disabled button alone.
        const slider=page.locator('[data-testid=right-control-panel] input[type=range]:enabled').first();
        if(await slider.isVisible()){
          const before=await slider.inputValue();
          await slider.focus();await slider.press('ArrowRight');
          if(await slider.inputValue()===before)await slider.press('ArrowLeft');
          const after=await slider.inputValue();
          row.staticAdjustment={id:await slider.getAttribute('id'),before,after};
          if(before!==after)await capture('parameter-boundary');
          await select.selectOption(preset);
        }
      }
      row.sequence=await page.evaluate(()=>window.__pfMechanicsSequence);
      if(row.animation==='CAPTURED')assert.ok(row.sequence.length>=2);
      await test('btn-fullscreen-speech').click();await test('btn-exit-fullscreen-speech').waitFor();
      await capture('fullscreen');
      await test('btn-exit-fullscreen-speech').click();
    }catch(e){row.errors.push(String(e));try{
      await page.screenshot({path:path.join(out,[model,preset,'error'].join('--')+'.png')});
    }catch{}}
    finally{
      console.log(pack+' EVIDENCE',model,preset,row.frames.length,row.errors.join(' | '));
      fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
    }
  }
  await ctx.close();
  assert.equal(report.rows.length,rows.length);
  assert.ok(report.rows.every(r=>r.errors.length===0),'one or more presets lack a complete evidence sweep');
}catch(e){report.errors.push(String(e));console.error(e);process.exitCode=1;}
finally{
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}

