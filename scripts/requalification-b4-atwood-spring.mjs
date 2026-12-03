import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Directed B4-only browser tests: the two analytic presets were not yet qualified.
// No preset enumeration or unrelated model activity is performed by this harness.
const model='builder-mechanics-lab', marker='b4Rendered';
const cases=[
  {preset:'atwood-udwadia-analytical',scenario:'atwood-constrained',target:.38,gravity:9.8,massRatio:2},
  {preset:'ideal-spring-oscillator',scenario:'spring-oscillator',target:.60,springK:20,mass:1,x0:-.45,xInitial:.8}
];
const out='artifacts/requalification-b4-atwood-spring',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const product=process.env.PHYSFORGE_PRODUCT_SHA??'';
assert.match(product,/^[a-f0-9]{40}$/,'Pin the exact archived production build');
assert.equal(build.source,product);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),
  'The archived production product may only be tested against harness/docs/workflow-only descendants.');

fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const report={source,product,build,browser:null,scope:'two B4 analytic classroom presets only; actual rendered numeric trajectories, pause/freeze, formulas, viewport and fullscreen continuity; no broad visual/strict sign-off',rows:[],errors:[],external:[]};
let browser;
const close=(actual,expected,tol,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol,
  JSON.stringify({label,actual,expected,tol}));
try{
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:18000});
  const canvas=page.getByTestId('simulation-canvas'),top=page.getByTestId('topbar');
  const select=page.getByTestId('preset-select'),play=top.getByTestId('btn-play-pause');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const read=async()=>canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),marker);
  const waitRendered=spec=>page.waitForFunction(({marker,scenario,preset})=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset[marker]||'null');
    return document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='builder-mechanics-lab'&&
      document.querySelector('[data-testid=preset-select]')?.value===preset&&s?.scenario===scenario&&Number.isFinite(s.t);
  },{marker,scenario:spec.scenario,preset:spec.preset},{timeout:12000});
  const clock=()=>page.evaluate(()=>{const s=document.querySelector('[data-testid=topbar]')?.textContent||'';const m=s.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);return m?Number(m[1]):null;});
  const screenshot=async(name,phase,row)=>{
    await settle();const bytes=await page.screenshot({path:path.join(out,name)});
    row.images.push({file:name,sha256:digest(bytes),phase,viewport:[...await page.evaluate(()=>[innerWidth,innerHeight])]});
    return bytes;
  };
  const assertAtwood=s=>{
    const a=(2-1)*9.8/(1+2),t=s.t;
    assert.equal(s.scenario,'atwood-constrained');assert.equal(s.rapierActive,0);
    assert.equal(s.engineUnavailable,0);assert.equal(s.atwoodAtLimit,0);
    close(s.constraintTensionN,2*1*2*9.8/(1+2),1e-9,'Atwood exact string tension');
    close(s.primaryY,.1+.5*a*t*t,2e-8,'m1 position vs constant acceleration');
    close(s.secondaryY,.1-.5*a*t*t,2e-8,'m2 position vs constant acceleration');
    close(s.primaryVy,a*t,2e-8,'m1 velocity vs constant acceleration');
    close(s.secondaryVy,-a*t,2e-8,'m2 velocity vs constant acceleration');
    close(s.primaryY+s.secondaryY,.2,2e-9,'inextensible rope');
  };
  const assertSpring=s=>{
    const w=Math.sqrt(20/1),t=s.t,q=1.25*Math.cos(w*t),v=-1.25*w*Math.sin(w*t);
    assert.equal(s.scenario,'spring-oscillator');assert.equal(s.rapierActive,0);
    assert.equal(s.engineUnavailable,0);
    close(s.primaryX,-.45+q,2e-8,'mass position vs exact harmonic solution');
    close(s.primaryVx,v,2e-8,'mass velocity vs exact harmonic solution');
    close(s.springPotentialEnergy,.5*20*q*q,2e-8,'spring potential readout');
    close(s.springMechanicalEnergy,.5*v*v+.5*20*q*q,3e-8,'spring energy conservation');
  };

  for(const spec of cases){
    const row={model,preset:spec.preset,scenario:spec.scenario,frames:[],trace:[],images:[],status:'RUNNING'};
    report.rows.push(row);
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await select.selectOption(spec.preset);
    assert.equal(await select.inputValue(),spec.preset);
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await waitRendered(spec);
    let initial=await read();
    close(initial.t,0,1e-12,'preset initial time');
    if(spec.scenario==='atwood-constrained'){
      assertAtwood(initial);close(initial.primaryY,.1,1e-12,'Atwood initial left mass');close(initial.secondaryY,.1,1e-12,'Atwood initial right mass');
      row.independentOracle={aMps2:9.8/3,tensionN:39.2/3,contactGuardTimeS:'.38s selected before first pulley contact'};
    }else{
      assertSpring(initial);close(initial.primaryX,.8,1e-12,'spring initial mass position');close(initial.primaryVx,0,1e-12,'spring initial velocity');
      row.independentOracle={omegaRadS:Math.sqrt(20),equilibriumM:-.45,initialDisplacementM:1.25,analytic:'x(t)=-.45+1.25 cos(sqrt(20)t); vx(t)=-1.25 sqrt(20) sin(sqrt(20)t)'};
    }
    row.frames.push({phase:'initial',state:initial,headerTimeS:await clock()});
    await screenshot(spec.preset+'-initial-1280x720.png','initial',row);

    await page.evaluate(({marker})=>{
      const c=document.querySelector('[data-testid=simulation-canvas]'),r={frames:[],error:null,observer:null};
      const save=()=>{try{
        const s=JSON.parse(c.dataset[marker]||'null');if(!s)return;
        const p=r.frames.at(-1);if(!p||s.t!==p.t)r.frames.push(s);
      }catch(e){r.error=String(e);}};
      save();r.observer=new MutationObserver(save);r.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
      window.__pfB4Trace=r;
    },{marker});
    await page.getByLabel('播放倍速',{exact:true}).selectOption('1');
    assert.equal(await play.getAttribute('aria-label'),'运行','selected analytic preset should start paused');
    const target=spec.target;
    await play.click();
    await page.waitForFunction(({marker,preset,scenario,target})=>{
      const top=document.querySelector('[data-testid=topbar]'),m=top?.textContent?.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
      const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset[marker]||'null');
      const reached=!!s&&s.scenario===scenario&&s.t>=target&&top?.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='暂停';
      if(reached&&preset==='atwood-udwadia-analytical'&&s.atwoodAtLimit!==0)return false;
      if(reached)top.querySelector('[data-testid=btn-play-pause]')?.click();
      return reached&&!!m;
    },{marker,preset:spec.preset,scenario:spec.scenario,target},{timeout:14000});
    await page.waitForFunction(()=>document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:5000});
    await settle();
    const trace=await page.evaluate(()=>{const r=window.__pfB4Trace;r.observer.disconnect();delete window.__pfB4Trace;return r;});
    assert.equal(trace.error,null);assert.ok(trace.frames.length>=8,'expected continuous rendered samples');
    assert.equal(trace.frames[0].t,0);for(let i=1;i<trace.frames.length;i++)assert.ok(trace.frames[i].t>trace.frames[i-1].t);
    for(const s of trace.frames){if(spec.scenario==='atwood-constrained')assertAtwood(s);else assertSpring(s);}
    const paused=await read();assert.ok(paused.t>=target);
    if(spec.scenario==='atwood-constrained')assert.ok(paused.t<.46&&paused.atwoodAtLimit===0,'stop before pulley contact');
    for(const s of trace.frames)row.trace.push({t:s.t,...s});
    row.frames.push({phase:'paused',state:paused,headerTimeS:await clock(),renderedSamples:trace.frames.length});
    await page.waitForTimeout(180);assert.deepEqual(await read(),paused,'simulation should remain frozen after pause');
    const freezeHeader=await clock();await page.waitForTimeout(120);assert.equal(await clock(),freezeHeader,'visible clock should remain frozen');
    await screenshot(spec.preset+'-paused-1280x720.png','paused',row);

    for(const [width,height] of [[1920,1080],[3840,2160]]){
      await page.setViewportSize({width,height});await settle();
      await waitRendered(spec);
      assert.deepEqual(await read(),paused,'viewport resize must not alter analytic state');
      await screenshot(spec.preset+'-studio-'+width+'x'+height+'.png','studio',row);
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      await settle();
      const layout=await page.evaluate(()=>{
        const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
        const t=document.querySelector('[data-testid=fullscreen-title]')?.firstElementChild;
        const f=document.querySelector('[data-testid=fullscreen-formula]');
        return {viewport:[innerWidth,innerHeight],canvas:{x:r.x,y:r.y,width:r.width,height:r.height},titleFits:!t||t.scrollWidth<=t.clientWidth+2,
          formulaVisible:!!f?.querySelector('.katex-html'),titleFormulaClear:!t||!f||t.getBoundingClientRect().bottom<=f.getBoundingClientRect().top+1||
          f.getBoundingClientRect().bottom<=t.getBoundingClientRect().top+1||
          t.getBoundingClientRect().right<=f.getBoundingClientRect().left||f.getBoundingClientRect().right<=t.getBoundingClientRect().left,
          documentFits:document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1};
      });
      assert.deepEqual(await read(),paused,'fullscreen transition must not change physics');
      assert.ok(layout.canvas.width>220&&layout.canvas.height>160,JSON.stringify(layout));
      assert.ok(layout.titleFits&&layout.formulaVisible&&layout.titleFormulaClear&&layout.documentFits,JSON.stringify(layout));
      row.frames.push({phase:'fullscreen-layout',layout,state:await read()});
      await screenshot(spec.preset+'-fullscreen-'+width+'x'+height+'.png','fullscreen',row);
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await settle();assert.deepEqual(await read(),paused,'fullscreen exit must preserve state');
    }
    row.status='DIRECTED_PHYSICS_AND_LAYOUT_PASS_NOT_STRICT_SIGNOFF';
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.status='PASS_TWO_ANALYTIC_B4_PRESETS_ONLY';
}catch(error){
  report.status='FAIL';
  report.errors.push(String(error?.stack??error));
  throw error;
}finally{
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}
}