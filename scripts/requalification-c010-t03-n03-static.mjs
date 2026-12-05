// Native Canvas recoil tracks and independent two-body kinematics.
// These are classroom model parameters; beta-minus is only the endpoint limit.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product='7022f7e19be205fd9193fa3a7184f7edd869f39d';
const root='apps/web/dist',out='artifacts/c010-t03-n03-static';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git('rev-parse','HEAD'),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(git('merge-base',source,product),product);
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>['scripts/requalification-c010-t03-n03-static.mjs','.github/workflows/v4-c010-t03-n03-static.yml'].includes(p)));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,product);assert.equal(build.distSha256,'5112d015b15be51a0f46188a72d5d309871fe24ef074be5d8cf2311646b7eeed');assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);assert.equal(hash(fs.readFileSync(root+'/index.html')),build.indexSha256);
const e=1.602176634e-19,c=299792458,u=1.6605390666e-27,amuMeV=u*c*c/(e*1e6);
const near=(a,b,rtol=1e-8,atol=0,label='')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=atol+rtol*Math.abs(b),label+' actual='+a+' expected='+b);
function installProbe(){
  const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap();
  const active=c=>c.canvas.dataset.testid==='simulation-canvas';
  const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){observe(this,args);return original.apply(this,args);};};
  const p=(c,x,y)=>{const t=c.getTransform();return{x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f};};
  wrap('fillRect',(c,[x,y,w,h])=>{
    if(!active(c)||x!==0||y!==0)return;
    const a=p(c,0,0),b=p(c,w,h);
    if(Math.abs(b.x-a.x-c.canvas.width)<2&&Math.abs(b.y-a.y-c.canvas.height)<2)frames.set(c.canvas,{tracks:[],labels:[]});
  });
  wrap('beginPath',c=>{if(active(c))paths.set(c,[]);});
  for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>{if(active(c))paths.get(c)?.push(p(c,x,y));});
  wrap('stroke',c=>{
    if(!active(c)||!frames.has(c.canvas))return;
    const color=String(c.strokeStyle).toLowerCase(),points=paths.get(c);
    if(points?.length>50&&['#38bdf8','#f59e0b','#0369a1','#b45309'].includes(color))frames.get(c.canvas).tracks.push({color,points:points.slice(),dash:c.getLineDash()});
  });
  wrap('fillText',(c,[s])=>{
    if(active(c)&&frames.has(c.canvas)&&/^(α 二体理想化|β⁻ 端点理想化|数值拟合 R₁\/R₂|无有限圆半径|子核局部放大|×)/.test(String(s)))frames.get(c.canvas).labels.push(String(s));
  });
  window.__pfRecoilSample=()=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]'),state=JSON.parse(canvas?.dataset.nuclearRendered??'null');
    return state&&frames.has(canvas)?{state,...frames.get(canvas)}:null;
  };
}
function fit(points){
  const origin=points[0],p=points[Math.floor(points.length/2)],q=points.at(-1);
  const a={x:p.x-origin.x,y:p.y-origin.y},b={x:q.x-origin.x,y:q.y-origin.y};
  const d=2*(a.x*b.y-a.y*b.x);
  assert.ok(Math.abs(d)>1e-10,'nonfinite or collinear drawn track');
  const aa=a.x*a.x+a.y*a.y,bb=b.x*b.x+b.y*b.y;
  const x=(aa*b.y-bb*a.y)/d,y=(a.x*bb-b.x*aa)/d;
  return {x:origin.x+x,y:origin.y+y,r:Math.hypot(x,y),origin};
}
function check(s,B,expected){
  const d=s.state;
  near(d.magneticFieldT,B,0,1e-8,'actual B control');assert.equal(d.outerTime,0);assert.equal(d.t,0);
  near(d.qValueMev,expected.Q);near(d.emittedKineticMev,expected.K1,1e-9);near(d.daughterKineticMev,expected.K2,1e-9,1e-12);
  assert.ok(s.labels.some(t=>t.startsWith(expected.alpha?'α 二体理想化':'β⁻ 端点理想化')),'model assumption not painted');
  const a=s.tracks.find(t=>!t.dash.length),b=s.tracks.find(t=>t.dash.length);
  assert.ok(a&&b,'missing original emitted and daughter paint tracks');
  near(a.points[0].x,b.points[0].x,0,1e-7);near(a.points[0].y,b.points[0].y,0,1e-7);
  assert.ok(a.points[1].x>a.points[0].x&&b.points[1].x<b.points[0].x,'initial tracks not oppositely directed');
  if(B===0){
    for(const t of [a,b])assert.ok(t.points.every(p=>Math.abs(p.y-t.points[0].y)<1e-7),'zero field painted a curved track');
    assert.equal(d.radiusRatio,undefined);assert.equal(d.radiusEmittedM,undefined);assert.equal(d.radiusDaughterM,undefined);
    assert.ok(s.labels.includes('无有限圆半径／无法拟合'));return {straight:true};
  }
  const one=fit(a.points),two=fit(b.points),ratio=one.r/two.r;
  near(ratio,expected.ratio,1e-6,1e-8,'independent fit of actual native Canvas main tracks');
  near(d.radiusRatio,expected.ratio,1e-6);near(d.radiusEmittedM,expected.p/(Math.abs(expected.z1)*e*Math.abs(B)),2e-6);
  near(d.radiusDaughterM,expected.p/(expected.z2*e*Math.abs(B)),2e-6);
  const dy1=one.y-one.origin.y,dy2=two.y-two.origin.y;
  assert.equal(Math.sign(dy1),Math.sign(expected.z1*B));assert.equal(Math.sign(dy2),-Math.sign(B));
  assert.ok(s.labels.some(t=>t.startsWith('数值拟合 R₁/R₂ = '+expected.ratio.toFixed(6))));
  const insets=s.tracks.filter(t=>t.dash.length).slice(1);
  if(insets.length){
    const inset=fit(insets[0].points),factor=inset.r/two.r;
    const label=s.labels.find(t=>/^×[\d.e+−-]+（相对主图）$/.test(t));
    assert.ok(label,'magnified inset without scale disclosure');
    const displayed=Number(label.slice(1).split('（')[0]);near(displayed,factor,5e-4);
  }
  return {one,two,ratio,centerSide:Math.sign(dy1*dy2),insetCount:insets.length};
}
fs.mkdirSync(out,{recursive:true});
const report={source,product,build,scope:'Two educational recoil presets: native 2D tracks, opposite momenta, signed field reversal and zero-field limit; not actual isotope decay measurements or whole-module acceptance.',rows:[],external:[]};
const {origin,server}=await startDistServer();let browser;
async function reveal(control){if(!await control.isVisible())await control.locator('xpath=ancestor::details[1]/summary').click();await control.scrollIntoViewIfNeeded();}
try{
  browser=await launchBrowser();report.browser=browser.version();
  for(const [preset,alpha,Z,M,dm,B] of [['cloud-chamber-alpha-external',true,88,226.0254,.00522,1.2],['cloud-chamber-beta-internal',false,90,234.0436,.00029,.4]]){
    const row={preset,status:'RUNNING',observations:[],errors:[]};report.rows.push(row);
    const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    try{
      page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(String(e)));
      await page.route('**/*',route=>{const url=route.request().url();if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){report.external.push({preset,url});return route.abort();}return route.continue();});
      await page.addInitScript(installProbe);await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset='+preset,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(p=>document.querySelector('[data-testid="preset-select"]')?.value===p,preset);
      const panel=page.getByTestId('right-control-panel'),mag=panel.getByTestId('param-slider-magneticFieldT');await reveal(mag);
      const m1=(alpha?4.001506179127:.000548579909)*amuMeV,m2=M*amuMeV-m1-dm*amuMeV,Q=dm*amuMeV;
      const K1=Q*(2*m2+Q)/(2*(m1+m2+Q)),K2=Q-K1,p=Math.sqrt(K1*(K1+2*m1))*1e6*e/c,z1=alpha?2:-1,z2=alpha?Z-2:Z+1;
      const expected={alpha,Z,M,dm,m1,m2,Q,K1,K2,p,z1,z2,ratio:Math.abs(z2/z1)};row.oracle=expected;
      const capture=async(field,phase)=>{
        const handle=await page.waitForFunction(({field,alpha})=>{const s=window.__pfRecoilSample?.();return s&&s.state.decayKind===(alpha?'alpha':'beta-minus')&&Math.abs(s.state.magneticFieldT-field)<1e-8&&s.tracks.length>=2?s:null;},{field,alpha},{timeout:15000});
        let s;try{s=await handle.jsonValue();}finally{await handle.dispose();}
        near(await mag.evaluate(el=>el.valueAsNumber),field,0,1e-8);
        near(s.state.parentMassU,M,0,1e-8);near(s.state.massDefectU,dm,0,1e-10);
        const geometry=check(s,field,expected);
        const file=preset+'--'+phase+'.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
        row.observations.push({field,phase,geometry,sample:s,file,sha256:hash(bytes)});
      };
      await capture(B,'positive');
      for(let i=0;i<Math.round(B/.1);i++)await mag.press('ArrowLeft');
      await capture(0,'zero');
      for(let i=0;i<Math.round(B/.1);i++)await mag.press('ArrowLeft');
      await capture(-B,'negative');
      for(let i=0;i<Math.round(2*B/.1);i++)await mag.press('ArrowRight');
      await capture(B,'restored');
      // Static mode must not acquire fake elapsed time in the host.
      const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
      const step=page.getByTestId('topbar').getByTestId('btn-step');
      assert.ok(await play.isDisabled());assert.ok(await step.isDisabled());
      const before=await page.evaluate(()=>window.__pfRecoilSample().state);
      await page.getByTestId('btn-fullscreen-speech').click();
      const full=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
      await full.waitFor();assert.ok(await full.isDisabled());
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
      assert.deepEqual(await page.evaluate(()=>window.__pfRecoilSample().state),before);
      const f=await page.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.nuclearFraming));
      assert.ok(f.automatic&&f.lane.right>f.lane.left&&f.lane.bottom>f.lane.top);
      assert.ok(f.bounds.left>=f.lane.left-1&&f.bounds.right<=f.lane.right+1&&f.bounds.top>=f.lane.top-1&&f.bounds.bottom<=f.lane.bottom+1);
      const file=preset+'--fullscreen-static.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
      row.fullscreen={file,sha256:hash(bytes),state:before,framing:f};
      await page.getByTestId('btn-exit-fullscreen-speech').click();await play.waitFor();
      assert.ok(await play.isDisabled());assert.deepEqual(await page.evaluate(()=>window.__pfRecoilSample().state),before);
      assert.deepEqual(row.errors,[]);row.status='FOCUSED_BROWSER_PASS';
    }catch(e){row.status='FAIL';row.errors.push(e.stack??String(e));}
    finally{await page.close();}
  }
  // The fourth preset is a static abstract mathematical illustration only.
  // Check transport/mode isolation, not physical operating parameters.
  const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
  try{
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',route=>{const url=route.request().url();if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){report.external.push({url});return route.abort();}return route.continue();});
    await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset=chain-fission-control-rod',{waitUntil:'domcontentloaded'});
    const cv=page.getByTestId('simulation-canvas');
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.nuclearRendered??'null')?.mode==='chain-fission');
    const read=()=>cv.evaluate(c=>{const s=JSON.parse(c.dataset.nuclearRendered);return {mode:s.mode,t:s.t,outerTime:s.outerTime,unrelated:['remainingCount','qValueMev','radiusRatio'].filter(k=>k in s)}});
    const before=await read();assert.deepEqual(before,{mode:'chain-fission',t:0,outerTime:0,unrelated:[]});
    const top=page.getByTestId('topbar');assert.ok(await top.getByTestId('btn-play-pause').isDisabled());assert.ok(await top.getByTestId('btn-step').isDisabled());
    assert.equal(await page.getByTestId('param-slider-halfLifeS').count(),0);
    await page.getByTestId('btn-fullscreen-speech').click();
    const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');await play.waitFor();assert.ok(await play.isDisabled());
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
    assert.deepEqual(await read(),before);
    const file='abstract-static-fullscreen.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
    await page.getByTestId('btn-exit-fullscreen-speech').click();await top.getByTestId('btn-play-pause').waitFor();assert.deepEqual(await read(),before);
    assert.deepEqual(errors,[]);report.abstractStatic={file,sha256:hash(bytes),state:before,status:'SCOPED_PASS'};
  }catch(e){report.abstractStatic={status:'FAIL',error:String(e.stack??e)};}finally{await page.close();}
}finally{
  if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  for(const r of report.rows)console.log(r.preset,r.status,r.errors.join('\n'));
  if(report.rows.length!==2||report.rows.some(r=>r.status!=='FOCUSED_BROWSER_PASS')||report.external.length||report.abstractStatic?.status!=='SCOPED_PASS')process.exitCode=1;
}
