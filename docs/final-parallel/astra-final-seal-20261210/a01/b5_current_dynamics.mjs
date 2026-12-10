import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

// Directed B5 evidence only. Deliberately do not invoke the umbrella audit or
// discover/run arbitrary presets. The dist must be the exact archived product.
const model='builder-custom-ode-lab',dist='apps/web/dist',out='artifacts/requalification-b5-dynamics';
const cases=[
  {id:'harmonic-undamped',template:'harmonic-custom',channels:['x','v'],limits:[.46,3.28]},
  {id:'nonlinear-duffing-expr',template:'custom-expr',channels:['x','v'],limits:[1.51,4.68]},
  {id:'kepler-elliptical-orbit',template:'kepler-2d',channels:['x','y'],limits:[1.49,2.96]},
  {id:'lagrangian-driven-pendulum',template:'lagrangian-pendulum',channels:['theta','omega'],limits:[1.21,4.30]}
];
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git('rev-parse','HEAD'),harnessSha256=digest(fs.readFileSync(fileURLToPath(import.meta.url)));
const build=JSON.parse(fs.readFileSync('artifacts/premerge/exact-selected-build.json','utf8'));
const product=process.env.PHYSFORGE_PRODUCT_SHA??'b3ce8b45d9629c2a6afdf5d53baabe769db0d3a7';
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.match(product,/^[a-f0-9]{40}$/);
assert.equal(build.source,product);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git('merge-base',build.source,source),build.source);
assert.ok(git('diff','--name-only',build.source,source).split('\n').filter(Boolean).every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),
  'archive must be rebuilt if product code differs from the harness checkout');

const dt=1/240,near=(actual,wanted,tol,label)=>{
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-wanted)<=tol,JSON.stringify({label,actual,wanted,tol}));
};
const energy=(q,v,I,U)=>.5*I*v*v+U(q);
const harmonicT=2*Math.PI/4;
const mu=6,orbitR0=1.4,orbitV0=1.7;
const orbitE=.5*orbitV0*orbitV0-mu/orbitR0,orbitL=orbitR0*orbitV0;
const a=-mu/(2*orbitE),e=orbitR0/a-1,b=a*Math.sqrt(1-e*e),n=Math.sqrt(mu/a**3),orbitT=2*Math.PI/n;

function signBracket(trace,f,want,rising){
  for(let i=1;i<trace.length;i++){
    const l=trace[i-1],r=trace[i],u=f(l),v=f(r);
    if(l.t<=want+2e-6&&r.t>=want-2e-6&&(rising?u<0&&v>=0:u>0&&v<=0))return [l.t,r.t];
  }
  assert.fail('No observed sign bracket around '+want+' s');
}

// A small-step midpoint reference requires no production integrator, AST or
// energy helper. Q and W are integration diagnostics, not product readouts.
function drivenReference(trace,{q0,v0,I,gamma,A,w,restore,U,pendulum},requireFullRun=true){
  let now=0,q=q0,v=v0,Q=0,W=0;
  const E0=energy(q,v,I,U);
  const accel=(t,x,u)=>restore(x)-gamma*u+A*Math.cos(w*t);
  const max={q:0,v:0,workBalanceJ:0};
  for(const s of trace){
    const count=Math.max(1,Math.ceil((s.t-now)/.0001)),h=(s.t-now)/count;
    for(let j=0;j<count;j++){
      const t=now+j*h,tm=t+.5*h,qm=q+.5*h*v,vm=v+.5*h*accel(t,q,v);
      q+=h*vm;v+=h*accel(tm,qm,vm);
      Q+=h*I*gamma*vm*vm;W+=h*I*A*Math.cos(w*tm)*vm;
    }
    now=s.t;
    const qb=pendulum?s.theta:s.x,vb=pendulum?s.omega:s.v,E=energy(qb,vb,I,U);
    near(qb,q,3e-5,'driven position/angle vs independent midpoint');
    near(vb,v,6e-5,'driven linear/angular velocity vs independent midpoint');
    near(E+Q-W,E0,2e-4,'independent drive/dissipation energy balance');
    max.q=Math.max(max.q,Math.abs(qb-q));max.v=Math.max(max.v,Math.abs(vb-v));
    max.workBalanceJ=Math.max(max.workBalanceJ,Math.abs(E+Q-W-E0));
    if(pendulum)near(s.energy,E,1e-9,'pendulum reported mechanical energy');
    else{
      near(s.kineticEnergy,.5*I*vb*vb,1e-9,'custom reported kinetic energy');
      assert.ok(!('energy' in s)&&!('angularMomentum' in s),'arbitrary expression must not invent mechanical energy or angular momentum');
    }
  }
  if(requireFullRun)assert.ok(Q>.02&&Math.abs(W)>.02,'exercise actual driven/damped trajectory');
  return {referenceStepMaxS:.0001,initialEnergyJ:E0,diagnosticHeatJ:Q,diagnosticDriveWorkJ:W,max};
}

function validateTrace(c,trace){
  assert.equal(trace[0]?.t,0);
  assert.ok(trace.at(-1)?.t>=c.limits.at(-1)&&trace.length>=Math.floor(c.limits.at(-1)*12));
  for(const [i,s] of trace.entries()){
    assert.equal(s.template,c.template);assert.equal(s.solverValid,1);
    near(s.t/dt,Math.round(s.t/dt),1e-7,'physical clock on 240 Hz grid');
    if(i)assert.ok(s.t>trace[i-1].t&&s.t-trace[i-1].t<=.071,'missing or nonmonotone rendered interval');
  }
  switch(c.template){
    case 'harmonic-custom':{
      for(const s of trace){
        near(s.x,1.5*Math.cos(4*s.t),2e-6,'closed-form harmonic x');
        near(s.v,-6*Math.sin(4*s.t),5e-6,'closed-form harmonic v');
        near(s.kineticEnergy,.5*s.v*s.v,1e-9,'reported harmonic K');
        near(s.energy,.5*s.v*s.v+8*s.x*s.x,1e-9,'reported harmonic E');
        near(s.energy,18,2e-5,'undamped energy conservation');
      }
      return {periodS:harmonicT,zeroCrossings:[0,1,2,3].map(i=>signBracket(trace,s=>s.x,harmonicT*(.25+.5*i),i%2===1))};
    }
    case 'custom-expr':
      return drivenReference(trace,{q0:1,v0:0,I:1,gamma:.12,A:2.2,w:2.8,
        restore:x=>-8*x-2*x**3,U:x=>4*x*x+.5*x**4,pendulum:false});
    case 'lagrangian-pendulum':
      // Preset k=10 => L=1 m; default m=1 kg. No conservation claim for a driven pendulum.
      return drivenReference(trace,{q0:1.1,v0:0,I:1,gamma:.15,A:1.2,w:2.5,
        restore:q=>-9.8*Math.sin(q),U:q=>9.8*(1-Math.cos(q)),pendulum:true});
    case 'kepler-2d':{
      for(const s of trace){
        const M=Math.PI+n*s.t;let E=M;
        for(let i=0;i<9;i++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
        near(E-e*Math.sin(E),M,1e-12,'independent Kepler equation');
        const d=n/(1-e*Math.cos(E)),r=Math.hypot(s.x,s.y);
        near(s.x,a*(e-Math.cos(E)),5e-5,'Kepler x from eccentric anomaly');
        near(s.y,-b*Math.sin(E),5e-5,'Kepler y from eccentric anomaly');
        near(s.vx,a*Math.sin(E)*d,1.5e-4,'Kepler vx from eccentric anomaly');
        near(s.vy,-b*Math.cos(E)*d,1.5e-4,'Kepler vy from eccentric anomaly');
        near(s.speed,Math.hypot(s.vx,s.vy),1e-9,'reported orbital speed');
        near(s.energy,.5*(s.vx*s.vx+s.vy*s.vy)-mu/r,1e-9,'reported total orbital energy');
        near(s.angularMomentum,s.x*s.vy-s.y*s.vx,1e-9,'reported total angular momentum');
        near(s.energy,orbitE,3e-5,'external-orbit energy drift');
        near(s.angularMomentum,orbitL,1e-7,'external-orbit Lz drift');
        assert.ok(r>.2&&s.insideCore===0,'default ellipse should not enter the finite core');
      }
      const radial=s=>s.x*s.vx+s.y*s.vy;
      return {periodS:orbitT,periapsis:signBracket(trace,radial,orbitT/2,true),nextApoapsis:signBracket(trace,radial,orbitT,false)};
    }
    default:assert.fail('unlisted template');
  }
}

fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const rows={},invalid={},photos={},errors=[],external=[];
let browser,status='failed',failure=null;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(/^https?:$/.test(url.protocol)&&url.origin!==origin){external.push(url.origin);return route.abort();}
    return route.continue();
  });
  await page.goto(origin+'/PhysForge/?model='+model);
  const top=page.getByTestId('topbar'),canvas=page.getByTestId('simulation-canvas');
  const play=top.getByTestId('btn-play-pause'),step=top.getByTestId('btn-step');
  const expr=page.getByTestId('ode-expression-input'),apply=page.getByTestId('ode-expression-apply');
  const caption=page.getByTestId('ode-equation-caption'),warning=page.getByTestId('ode-invalid');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-ode-rendered'));
  const settle=()=>page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
  });
  const shot=async name=>{const f=name+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));};
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model);
  await top.getByRole('combobox',{name:'播放倍速'}).selectOption('1');
  const expand=page.getByTestId('btn-expand-oscilloscope');
  if(await expand.isVisible())await expand.click();

  async function paused(c,min,max,valid=1){
    const h=await page.waitForFunction(({model,template,channels,min,max,valid})=>{
      const canvas=document.querySelector('[data-testid=simulation-canvas]');
      const top=document.querySelector('[data-testid=topbar]');
      const scope=document.querySelector('[data-testid=uplot-container]')?.dataset;
      const s=JSON.parse(canvas?.dataset.odeRendered||'null');
      const label=top?.textContent?.match(/t\s*=\s*(\d+(?:\.\d+)?)\s*s/i)?.[1];
      if(document.querySelector('[data-testid=app-shell]')?.dataset.modelId!==model||s?.template!==template||
        s.solverValid!==valid||!Number.isFinite(s.t)||s.t<min||s.t>max||top?.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')!=='运行'||
        !scope?.lastSampleT||!Number.isFinite(Number(scope.lastSampleT))||Math.abs(Number(scope.lastSampleT)-s.t)>1e-9||
        !label||Number(label)!==Number(s.t.toFixed(2))||
        scope.plotChannelA!==channels[0]||scope.plotChannelB!==channels[1])return false;
      return {state:s,headerTimeS:Number(label),scopeTimeS:Number(scope.lastSampleT),scopeSamples:Number(scope.sampleCount),
        scopeChannels:[scope.plotChannelA,scope.plotChannelB]};
    },{model,template:c.template,channels:c.channels,min,max,valid},{timeout:10000});
    const r=await h.jsonValue();await h.dispose();await settle();
    assert.ok(Number.isInteger(r.scopeSamples)&&r.scopeSamples>=1);
    assert.deepEqual(await read(),r.state,'paused rendered state changed');
    return r;
  }

  async function prepare(c){
    assert.ok(cases.some(row=>row.id===c.id));
    await selectPreset(page,c.id);
    assert.equal(await page.getByTestId('preset-select').inputValue(),c.id);
    const r=await paused(c,0,0);
    assert.equal(r.scopeSamples,1,'an unstarted preset must not have a history');
    await page.getByTestId('ode-scope-empty').waitFor({state:'visible'});
    assert.equal(await expr.count(),c.template==='custom-expr'?1:0);
    return r;
  }

  async function startTrace(c){
    await page.evaluate(({model,template})=>{
      const canvas=document.querySelector('[data-testid=simulation-canvas]');
      const record={frames:[],error:null,observer:null};
      const save=()=>{
        try{
          const s=JSON.parse(canvas.dataset.odeRendered);
          if(s.template!==template||document.querySelector('[data-testid=app-shell]')?.dataset.modelId!==model)throw Error('wrong model during render sampling');
          const previous=record.frames.at(-1);
          if(previous&&s.t<previous.t)throw Error('unexpected render clock reset');
          if(!previous||s.t!==previous.t||s.solverValid!==previous.solverValid)record.frames.push(s);
        }catch(error){record.error??=String(error);}
      };
      save();
      record.observer=new MutationObserver(save);
      record.observer.observe(canvas,{attributes:true,attributeFilter:['data-ode-rendered']});
      window.__pfB5Audit=record;
    },{model,template:c.template});
  }

  async function takeTrace(){
    const r=await page.evaluate(()=>{
      const r=window.__pfB5Audit;r.observer.disconnect();delete window.__pfB5Audit;
      return {frames:r.frames,error:r.error};
    });
    assert.equal(r.error,null);
    return r.frames;
  }

  for(const c of cases){
    const r=rows[c.id]={initial:await prepare(c),checkpoints:[]};
    await shot(c.id+'-initial');
    await startTrace(c);
    await step.click();
    r.singleStep=await paused(c,4*dt-1e-9,4*dt+1e-9);
    assert.equal(r.singleStep.scopeSamples,2);
    for(const [i,target] of c.limits.entries()){
      assert.equal(await play.getAttribute('aria-label'),'运行');
      await play.click();
      await page.waitForFunction(({target,template})=>{
        const x=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.odeRendered||'null');
        return x?.template===template&&x.solverValid===1&&x.t>=target;
      },{target,template:c.template},{timeout:20000});
      assert.equal(await play.getAttribute('aria-label'),'暂停');await play.click();
      r.checkpoints.push(await paused(c,target,target+.30));
      await shot(c.id+'-paused-'+(i+1));
    }
    r.trace=await takeTrace();
    assert.deepEqual(r.trace.at(-1),r.checkpoints.at(-1).state);
    r.oracles=validateTrace(c,r.trace);
    const end=r.checkpoints.at(-1).state;
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});await settle();
    r.fullscreen=await read();assert.deepEqual(r.fullscreen,end);
    await shot(c.id+'-fullscreen-same-state');
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    r.returned=await paused(c,end.t,end.t);
    assert.deepEqual(r.returned.state,end);
  }

  const custom=cases[1];
  const before=(await prepare(custom)).state,captionBefore=await caption.textContent();
  await expr.fill('1 / 0');await settle();
  assert.deepEqual(await read(),before);assert.equal(await caption.textContent(),captionBefore);
  await apply.click();
  await warning.waitFor({state:'visible'});
  assert.match(await caption.textContent(),/求解停止/);
  invalid.initialDomain={first:await paused(custom,0,0,0)};
  await step.click();await settle();
  invalid.initialDomain.afterStep=await paused(custom,0,0,0);
  assert.deepEqual(invalid.initialDomain.afterStep,invalid.initialDomain.first);
  await shot('custom-initial-domain-rejected');

  // A harmless expression initially valid on [0, 1/4]; beyond that the
  // acceleration is not real. Verify the clock preserves the last accepted step.
  const T=.25;
  await expr.fill('sqrt(0.25 - t)');await apply.click();
  await warning.waitFor({state:'hidden'});
  invalid.runtimeDomain={first:await paused(custom,0,0)};
  await startTrace(custom);await play.click();
  await warning.waitFor({state:'visible',timeout:15000});
  const terminal=invalid.runtimeDomain.terminal=await paused(custom,T-dt-1e-9,T+1e-9,0);
  invalid.runtimeDomain.trace=await takeTrace();
  assert.ok(invalid.runtimeDomain.trace.some(s=>s.solverValid===1&&s.t>0));
  assert.deepEqual(invalid.runtimeDomain.trace.at(-1),terminal.state);
  const t=terminal.state.t,rem=Math.max(0,T-t);
  const v=2/3*(T**1.5-rem**1.5),x=1+2/3*T**1.5*t-4/15*(T**2.5-rem**2.5);
  near(terminal.state.x,x,2e-5,'last accepted position before the real-domain boundary');
  near(terminal.state.v,v,1e-4,'last accepted velocity before the real-domain boundary');
  assert.match(await caption.textContent(),/求解停止/);
  await step.click();await settle();await step.click();await settle();
  invalid.runtimeDomain.afterRepeatedStep=await paused(custom,t,t,0);
  assert.deepEqual(invalid.runtimeDomain.afterRepeatedStep,terminal);
  await shot('custom-runtime-domain-terminal');

  invalid.restored={initial:await prepare(custom)};
  assert.match(await caption.textContent(),/k \* x \+ 2 \* x\^3/);
  await step.click();invalid.restored.firstStep=await paused(custom,4*dt-1e-9,4*dt+1e-9);
  drivenReference([invalid.restored.initial.state,invalid.restored.firstStep.state],
    {q0:1,v0:0,I:1,gamma:.12,A:2.2,w:2.8,restore:x=>-8*x-2*x**3,U:x=>4*x*x+.5*x**4,pendulum:false},false);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  status='pass';
}catch(error){failure=String(error?.stack??error);throw error;}
finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source,harnessSha256,build,browser:browser?.version(),status,failure,model,
    scope:'four allowlisted B5 presets; default rendered dynamics, clock agreement, safe expression-domain checks; no visual sign-off',
    rows,invalid,photos,errors,external},null,2)+'\n');
  try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}
}
