import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// One selected B4 preset, one genuine archived product, no solver changes.
// The older transfer bracket stays authoritative for that earlier event.
const MODEL = 'builder-mechanics-lab', PRESET = 'newtons-cradle-chain', SCENARIO = 'newtons-cradle';
const BASE_PRODUCT = 'bf26285de266ea15b8dc6168eaeb3a537ccc2713';
const DIST = 'apps/web/dist', OUT = 'artifacts/requalification-b4-cradle-rail-exit';
const SIZE = [1920, 1080], G = 9.8, R = .24, EDGE = 5, RAIL_TOP = -1.2, RAIL_BOTTOM = -1.5;
const BALLS = ['blue', 'pink', 'amber', 'green'];
const WINDOW = Object.freeze({startS:1.60, endByS:2.45, afterClearS:.24, levelMinX:4.65,
  levelToleranceM:.004, descentDeltaM:.005, beyondRightM:.02});
const FINAL_PHASE = 'measured-free-fall-end';
const PRIOR = {
  claim:'Pre/post chain momentum transfer only; no exact internal impact ordering or impulse',
  run:46934092359, artifact:15637117466, source:'969cf62507e3a9d25700465b35298a7a769390f4',
  product:'dcd04be82a2567d53cbf9dc66efe8fd833021b2f',
  archiveSha256:'b666ceb3471343cde9ee16838a5204eecc3de5a233b73b53ecceb9e318679921',
  reportSha256:'7bfda23be1d6cbfd3a7a8be15b6968a909c0c7b986451e21cf8b1192d7f0e25a',
  originalTimesS:[.4624999999999996,.6958333333333321],
  renderedTelemetryTransitionS:[.49999999999999944,.5333333333333327]
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { encoding:'utf8' }).trim();
function near(got, want, tolerance, label) {
  assert.ok(Number.isFinite(got) && Math.abs(got-want)<=tolerance,
    [label,'actual',got,'expected',want,'tolerance',tolerance].join(' '));
}
function distEntries(directory) {
  return fs.readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const filename=path.join(directory,entry.name);
    assert.ok(entry.isDirectory()||entry.isFile(),'unexpected non-file dist entry '+filename);
    return entry.isDirectory()?distEntries(filename):entry.name==='t02-build-provenance.json'?[]:
      [[path.relative(DIST,filename),hash(fs.readFileSync(filename))]];
  });
}
function verifyBuild(product, run, source, expectedDist) {
  assert.match(product,/^[0-9a-f]{40}$/,'PHYSFORGE_PRODUCT_SHA is required (exact)');
  assert.match(run,/^[0-9]+$/,'PHYSFORGE_PRODUCT_BUILD_RUN is required (exact T02 artifact run)');
  assert.equal(git('merge-base',BASE_PRODUCT,product),BASE_PRODUCT,'requested product predates the scoped B4 baseline');
  assert.equal(git('merge-base',product,source),product,'archived product is not an ancestor of the harness');
  assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean)
    .every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),'harness source contains unbuilt product changes');
  const raw=fs.readFileSync(path.join(DIST,'t02-build-provenance.json'));
  const build=JSON.parse(raw), all=distEntries(DIST), files=new Map(all);
  assert.equal(build.source,product);
  assert.equal(String(build.run),run);
  assert.equal(build.indexSha256,files.get('index.html'));
  assert.equal(build.distSha256,hash(JSON.stringify(all)),'actual dist file tree must match T02 manifest');
  if(expectedDist){
    assert.match(expectedDist,/^[0-9a-f]{64}$/,'expected SHA-256 of the T02 dist manifest file list');
    assert.equal(build.distSha256,expectedDist,'downloaded product did not match the caller-pinned file tree');
  }
  const html=fs.readFileSync(path.join(DIST,'index.html'),'utf8');
  const entry=/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']\/PhysForge\/(assets\/[^"']+\.js)["']/.exec(html)?.[1];
  assert.ok(entry&&files.has(entry),'could not bind the HTML module entry to the verified artifact');
  return {build,files,entry,manifestSha256:hash(raw)};
}

// Browser instrumentation records actual Canvas calls and never changes how
// the app paints or advances. Coordinates are backing pixels until decoded.
function installObserver(){
  const proto=CanvasRenderingContext2D.prototype, paints=new WeakMap();
  const colors=new Map([['#38bdf8','blue'],['#f472b6','pink'],['#fbbf24','amber'],['#4ade80','green']]);
  const fresh=()=>({discs:[],rail:[],labels:[],pathDisc:null});
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>get('simulation-canvas');
  let hookError=null, sweep=null;
  const box=el=>{
    const r=el.getBoundingClientRect();
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
  };
  for(const method of ['beginPath','arc','fill','fillRect','fillText']){
    const original=proto[method];
    proto[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const [x,y,w,h]=args, m=this.getTransform();
          const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2){
            paints.set(c,fresh());
          }else{
            if(!paints.has(c))paints.set(c,fresh());
            const p=paints.get(c), ink=String(this.fillStyle).toLowerCase(), color=colors.get(ink);
            if(method==='beginPath')p.pathDisc=null;
            if(method==='arc'&&x===0&&y===0&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              p.pathDisc={center:pt(x,y),rx:w*Math.hypot(m.a,m.c),ry:w*Math.hypot(m.b,m.d)};
            }
            if(method==='fill'&&p.pathDisc&&color)p.discs.push({color,...p.pathDisc});
            if(method==='fillRect'&&ink==='#475569'&&w>20*h&&h>0){
              p.rail.push({corners:[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)]});
            }
            if(method==='fillText'&&/^球[1-4]\s+vₓ=/.test(String(x)))p.labels.push({text:x,anchor:pt(y,w),font:this.font});
          }
        }
      }catch(e){hookError=String(e);}
      return original.apply(this,args);
    };
  }
  function peek(){
    if(hookError)throw Error('B4 original-paint hook: '+hookError);
    const c=canvas(), p=c&&paints.get(c);
    if(!c?.dataset.b4Rendered||!c.dataset.b4Viewport||!p)return null;
    return {
      state:JSON.parse(c.dataset.b4Rendered),view:JSON.parse(c.dataset.b4Viewport),
      autoFit:c.dataset.b4AutoFit==='true',
      canvas:box(c),backing:[c.width,c.height],viewport:[innerWidth,innerHeight],
      dpr:devicePixelRatio,theme:document.documentElement.dataset.theme,
      fullscreen:!!get('btn-exit-fullscreen-speech'),discs:p.discs,rail:p.rail,labels:p.labels,
      overlays:['fullscreen-title','fullscreen-formula','fullscreen-controls']
        .map(id=>[id,get(id)]).filter(([,el])=>el?.getClientRects().length).map(([id,el])=>({id,...box(el)}))
    };
  }
  function arm(config){
    if(sweep)throw Error('sweep already armed');
    const c=canvas(), p=peek();
    if(!p||p.state.t!==0||!p.fullscreen||p.state.scenario!==config.scenario)
      throw Error('arm only at the selected fullscreen zero-time pose');
    sweep={trace:[],captures:new Map(),level:null,descent:null,clear:null,error:null,done:false};
    const capture=(phase,frame,definition)=>{
      const bmp=sweep.captures.get(phase)?.bmp||document.createElement('canvas');
      if(bmp.width!==c.width||bmp.height!==c.height){bmp.width=c.width;bmp.height=c.height;}
      bmp.getContext('2d').drawImage(c,0,0);
      sweep.captures.set(phase,{bmp,frame,definition});
    };
    const observe=()=>{
      try{
        if(sweep.done||sweep.error)return;
        const f=peek(), s=f?.state;
        if(!s||s.scenario!==config.scenario||!f.fullscreen||f.dpr!==1||f.theme!=='chalkboard'||
          f.viewport.join('x')!==config.size.join('x')||f.backing.join('x')!==p.backing.join('x'))
          throw Error('preset/route/viewport drift during rail-exit capture');
        if(s.engineUnavailable)throw Error('Rapier engine unavailable');
        const w=config.window, t=s.t;
        if(t<w.startS)return;
        const prior=sweep.trace.at(-1);
        if(prior?.state.t===t)return;
        if(prior&&prior.state.t>t)throw Error('painted physical time moved backward');
        if(sweep.trace.length>=200||t>w.endByS)throw Error('bounded rail-exit interval finished without all measurements');
        sweep.trace.push(f);
        const target=f.discs.find(b=>b.color==='green'), v=f.view;
        if(!target||f.rail.length!==1||f.discs.length!==4)throw Error('one rail and four actual ball paint calls required');
        const ppm=Math.min(v.width,v.height)*.24*v.scale;
        if(!(ppm>0))throw Error('invalid same-paint camera');
        const x=(target.center[0]/f.dpr-.45*v.width-v.offsetX)/ppm;
        const y=(.50*v.height+v.offsetY-target.center[1]/f.dpr)/ppm;
        const tag={t,x,y};
        if(!sweep.descent&&x>=w.levelMinX&&x<=config.edge&&Math.abs(y-(config.railTop+config.radius))<=w.levelToleranceM){
          sweep.level=tag;
          capture('last-level-before-right-edge',f,'last observed near-level ball centre still inside the finite rail');
        }
        if(sweep.level&&!sweep.descent&&x>=config.edge-.03&&y<sweep.level.y-w.descentDeltaM){
          sweep.descent=tag;
          capture('first-measurable-descent-near-edge',f,'first observed fall above the declared displacement resolution, not exact contact loss');
        }
        if(!sweep.clear&&x-config.radius>config.edge+w.beyondRightM){
          sweep.clear=tag;
          capture('first-disc-clear-to-right',f,'entire disc is horizontally beyond the finite rectangular rail, with explicit margin');
        }
        if(sweep.clear&&sweep.descent&&t>=sweep.clear.t+w.afterClearS){
          capture(config.finalPhase,f,'measured post-clearance motion; QA manually pauses, engine has no rail-exit halt');
          const play=get('fullscreen-controls')?.querySelector('[data-testid="btn-play-pause"][aria-label="暂停"]');
          if(!play)throw Error('failed to bind actual fullscreen pause');
          play.click();
          sweep.done=true;
        }
      }catch(e){sweep.error=String(e);}
    };
    sweep.observer=new MutationObserver(observe);
    sweep.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
  }
  function finish(){
    if(!sweep)return null;
    sweep.observer.disconnect();
    const {trace,level,descent,clear,error,done}=sweep;
    const images=Array.from(sweep.captures,([phase,{bmp,frame,definition}])=>({
      phase,frame,definition,png:bmp.toDataURL('image/png').split(',')[1]
    }));
    sweep=null;
    return {trace,level,descent,clear,error,done,images};
  }
  window.__pfCradleRailExit={peek,arm,finish,ready:()=>Boolean(sweep?.done||sweep?.error)};
}

// Invert each frame's actual auto-fit transform. Comparing raw pixel motion
// would confuse camera recentering at the rail end with physical acceleration.
export function decodeFrame(frame){
  const {state:s,view:v,dpr,backing,discs,rail,canvas}=frame;
  assert.ok(s&&v&&canvas&&v.width>0&&v.height>0&&v.scale>0,'missing B4 paint and view binding');
  assert.equal(s.scenario,SCENARIO);
  assert.equal(dpr,1);
  assert.deepEqual(frame.viewport,SIZE);
  assert.equal(frame.theme,'chalkboard');
  near(backing[0]/dpr,v.width,1,'backing/view width');
  near(backing[1]/dpr,v.height,1,'backing/view height');
  near(canvas.width,v.width,1.1,'CSS/view width');
  near(canvas.height,v.height,1.1,'CSS/view height');
  const ppm=Math.min(v.width,v.height)*.24*v.scale;
  const inv=([a,b])=>({x:(a/dpr-.45*v.width-v.offsetX)/ppm,y:(.50*v.height+v.offsetY-b/dpr)/ppm});
  assert.equal(discs.length,4,'four physical disc paints required');
  assert.equal(rail.length,1,'one physical finite rail paint required');
  const bodies=BALLS.map(color=>{
    const matches=discs.filter(p=>p.color===color);
    assert.equal(matches.length,1,'unique painted disc '+color);
    const p=matches[0], xy=inv(p.center);
    near(p.rx/(dpr*ppm),R,.00003,color+' world radius x');
    near(p.ry/(dpr*ppm),R,.00003,color+' world radius y');
    assert.ok(Number.isFinite(xy.x)&&Number.isFinite(xy.y),'non-finite projected body');
    return {color,...xy,px:{x:p.center[0]/dpr,y:p.center[1]/dpr,rx:p.rx/dpr,ry:p.ry/dpr}};
  });
  const corners=rail[0].corners.map(inv);
  const bounds={
    left:Math.min(...corners.map(q=>q.x)),right:Math.max(...corners.map(q=>q.x)),
    bottom:Math.min(...corners.map(q=>q.y)),top:Math.max(...corners.map(q=>q.y))
  };
  for(const [key,want] of Object.entries({left:-EDGE,right:EDGE,bottom:RAIL_BOTTOM,top:RAIL_TOP})){
    near(bounds[key],want,.00003,'visible rail paint geometry '+key);
  }
  near(bodies[0].x,s.primaryX,.00003,'paint corresponds to the exact telemetry state');
  const projectedU=G*bodies.reduce((sum,b)=>sum+b.y-RAIL_TOP,0);
  near(s.potentialEnergy,projectedU,.003,'potential energy independently read from four actual painted heights');
  return {...frame,bodies,railWorld:bounds,projectedU,ball:bodies[3]};
}

function checkVisibleEvent(f){
  assert.equal(f.fullscreen,true);
  const {width:w,height:h}=f.view, d=.5;
  for(const ball of f.bodies){
    const {x,y,rx,ry}=ball.px;
    assert.ok(x-rx>=d&&x+rx<=w-d&&y-ry>=d&&y+ry<=h-d,'event original lost a named physical disc');
  }
  const right=f.rail[0].corners[1];
  assert.ok(right[0]/f.dpr>=d&&right[0]/f.dpr<=w-d&&right[1]/f.dpr>=d&&right[1]/f.dpr<=h-d,
    'event original lost the actual rail tip (no visual pass from off-canvas coordinates)');
}
const clearRight=f=>f.ball.x-R>EDGE+WINDOW.beyondRightM;
const nearLevel=f=>f.ball.x>=WINDOW.levelMinX&&f.ball.x<=EDGE&&Math.abs(f.ball.y-(RAIL_TOP+R))<=WINDOW.levelToleranceM;
const sTime=f=>f.state.t;

// Independent directed oracle: do not name an exact Rapier detach time, use
// full geometric clearance plus a fitted gravitational arc and energy balance.
export function verifyTrace(trace, marks){
  const rows=trace.map(decodeFrame);
  assert.ok(rows.length>=14&&rows.every((f,i)=>i===0||sTime(f)>sTime(rows[i-1])),'need actual ordered unique physical samples');
  for(const f of rows){
    assert.equal(f.fullscreen,true);
    assert.equal(f.state.rapierActive,1);
    assert.equal(f.state.engineUnavailable,0);
    assert.ok(Number.isFinite(sTime(f))&&Number.isFinite(f.state.kineticEnergy)&&Number.isFinite(f.state.totalMomentumX));
    if(f.ball.x<EDGE-.03)near(f.ball.y,RAIL_TOP+R,WINDOW.levelToleranceM,'no early descent over interior of rail');
  }
  const {level,descent,clear}=marks;
  assert.ok(level&&descent&&clear,'missing last level / first resolved descent / full clearance');
  const held=rows.find(q=>sTime(q)===level.t), down=rows.find(q=>sTime(q)===descent.t), passed=rows.find(q=>sTime(q)===clear.t);
  assert.ok(held&&down&&passed&&nearLevel(held)&&clearRight(passed),'marks did not refer to actual bracketing samples');
  assert.ok(sTime(held)<sTime(down)&&sTime(down)<=sTime(passed)&&sTime(down)-sTime(held)<=.13,
    'rail-end neighborhood must be resolved without asserting exact loss-of-normal-force time');
  assert.equal(rows.filter(q=>sTime(q)<sTime(down)&&nearLevel(q)).at(-1),held);
  assert.equal(rows.find(q=>sTime(q)>sTime(held)&&q.ball.x>=EDGE-.03&&q.ball.y<held.ball.y-WINDOW.descentDeltaM),down);
  assert.equal(rows.find(clearRight),passed);
  assert.ok(held.ball.x>EDGE-.24&&down.ball.x>=EDGE-.03&&down.ball.x<=EDGE+.40,
    'near-level and descending states must bracket the visible rail tip');
  const free=rows.filter(q=>sTime(q)>=sTime(passed)), end=free.at(-1), span=sTime(end)-sTime(passed);
  assert.ok(free.length>=4&&free.every(clearRight)&&span>=WINDOW.afterClearS&&span<=.34,
    'need a measurable post-clearance flight segment with no rail intersection');
  const mid=free.reduce((best,q)=>Math.abs(sTime(q)-sTime(passed)-span/2)<Math.abs(sTime(best)-sTime(passed)-span/2)?q:best);
  const dt1=sTime(mid)-sTime(passed),dt2=sTime(end)-sTime(mid);
  assert.ok(dt1>=.065&&dt2>=.065,'projected acceleration samples were too close to resolve curvature');
  for(const f of [held,down,passed,end])checkVisibleEvent(f);
  const vx=(end.ball.x-passed.ball.x)/span;
  const ay=2*((end.ball.y-mid.ball.y)/dt2-(mid.ball.y-passed.ball.y)/dt1)/span;
  near(ay,-G,.35,'post-clearance acceleration from same-paint height samples');
  near(vx,passed.state.lastBallVx,.035,'post-clearance horizontal motion vs live last-ball readout');
  assert.ok(end.ball.y<passed.ball.y-.24,'free fall must actually lower the last ball');
  const startingVy=(end.ball.y-passed.ball.y+.5*G*span**2)/span;
  assert.ok(startingVy<0,'last disc already descending after clear, no fabricated bounce/reset');
  near(held.state.kineticEnergy,4.5,.06,'near-level baseline kinetic energy from existing transfer');
  near(held.state.totalMomentumX,3,.05,'near-level horizontal momentum');
  for(const f of free){
    const t=sTime(f)-sTime(passed);
    near(f.ball.x,passed.ball.x+vx*t,.005,'linear horizontal free flight');
    near(f.ball.y,passed.ball.y+startingVy*t-.5*G*t*t,.006,'parabolic vertical free flight');
    near(f.state.lastBallVx,vx,.035,'no horizontal speed change during free flight');
    near(f.state.totalMomentumX,held.state.totalMomentumX,.035,'horizontal momentum during the post-clearance segment');
    for(let j=0;j<3;j++){
      near(f.bodies[j].x,held.bodies[j].x,.005,'other ball remained at its settled rail position x');
      near(f.bodies[j].y,held.bodies[j].y,.005,'other ball remained at its settled rail position y');
    }
    const k=f.state.kineticEnergy-held.state.kineticEnergy, u=f.state.potentialEnergy-held.state.potentialEnergy;
    near(k+u,0,.065,'gravitational-to-kinetic energy closure, not continued conservation of kinetic energy');
  }
  const dK=end.state.kineticEnergy-held.state.kineticEnergy,dU=end.state.potentialEnergy-held.state.potentialEnergy;
  assert.ok(dK>.35&&dU<-.35,'measurable K gain must accompany U loss');
  const physical=q=>({t:sTime(q),x:q.ball.x,y:q.ball.y,vx:q.state.lastBallVx,railWorld:q.railWorld});
  return {
    levels:{lastNearLevel:physical(held),firstResolvedDescent:physical(down),earliestFullClearance:physical(passed),freeFallEnd:physical(end)},
    resolution:{levelToleranceM:WINDOW.levelToleranceM,descentDeltaM:WINDOW.descentDeltaM,
      guaranteedDiscBeyondRailM:passed.ball.x-R-EDGE,maxFrameGapS:Math.max(...rows.slice(1).map((q,i)=>sTime(q)-sTime(rows[i])))},
    freeFall:{samples:free.length,spanS:span,intermediatePhysicalTimeS:sTime(mid),vxMps:vx,ayMps2:ay,initialVyMps:startingVy},
    energy:{deltaKJ:dK,deltaUJ:dU,residualJ:dK+dU},sampleCount:rows.length
  };
}

function storePng(output,filename,bytes,dimensions){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.toString('ascii',12,16),'IHDR');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions,'unexpected artifact dimensions');
  fs.writeFileSync(path.join(output,filename),bytes);
  return {file:filename,dimensions,bytes:bytes.length,sha256:hash(bytes)};
}
function watchExactHost(page, origin, files, entry, report){
  const reads=[];
  page.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin!==origin||!u.pathname.startsWith('/PhysForge/'))return;
    const name=u.pathname.slice('/PhysForge/'.length)||'index.html';
    if(name!=='index.html'&&!/^assets\/.+\.(js|wasm)$/.test(name))return;
    reads.push((async()=>{
      assert.equal(r.status(),200,'actual archived resource '+name);
      assert.equal(r.fromServiceWorker(),false);
      const b=await r.body(), digest=hash(b);
      assert.equal(digest,files.get(name),'browser resource did not come from the verified dist file: '+name);
      return {ok:true,name,sha256:digest,bytes:b.length,
        cradlePlugin:name.endsWith('.js')&&b.includes(Buffer.from(PRESET))&&b.includes(Buffer.from('newtons-cradle')),
        rapier:name.endsWith('.wasm')||/^assets\/rapier[-.]/i.test(name)};
    })().catch(e=>({ok:false,name,error:String(e)})));
  });
  return async()=>{
    const results=await Promise.all(reads);
    report.served=results;
    assert.ok(results.every(q=>q.ok),'local preview served non-matching product bytes: '+JSON.stringify(results.filter(q=>!q.ok)));
    assert.ok(results.some(q=>q.name==='index.html')&&results.some(q=>q.name===entry),
      'actual archived page and verified module entry were not loaded');
    assert.ok(results.some(q=>q.cradlePlugin)&&results.some(q=>q.rapier),
      'actual cradle plugin and Rapier bundles must both load from the exact pinned host');
  };
}

async function main(){
  const report={
    format:1,model:MODEL,preset:PRESET,scenario:SCENARIO,
    status:'INCOMPLETE',strictVisual:'NOT_REVIEWED',
    scope:'Four free equal disks on finite frictionless rectangular rail, a cradle analogue, not a suspension/pendulum experiment.',
    semantics:'Last near-level sample and first resolved descent are painted-state bounds; no solver contact flag, exact separation time, impulse order, or automatic stop are asserted.',
    originalPolicy:'Direct same-paint Canvas PNGs; optional paused full-page PNG is separately identified. No drawing, crop, interpolation or synthesized frames.',
    priorContact:PRIOR,limits:WINDOW,events:[],trace:[],served:[],pageErrors:[],externalRequests:[],errors:[]
  };
  let browser,host,page,observed=false;
  fs.mkdirSync(OUT,{recursive:true});
  try{
    report.source=git('rev-parse','HEAD');
    const pinned=verifyBuild(process.env.PHYSFORGE_PRODUCT_SHA??'',process.env.PHYSFORGE_PRODUCT_BUILD_RUN??'',
      report.source,process.env.PHYSFORGE_PRODUCT_DIST_SHA256);
    report.product={...pinned.build,manifestSha256:pinned.manifestSha256,entry:pinned.entry};
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();
    browser=await launchBrowser();
    report.browser=browser.version();
    page=await browser.newPage({viewport:{width:SIZE[0],height:SIZE[1]},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(16000);
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return route.continue();
      report.externalRequests.push(u.origin+u.pathname);
      return route.abort();
    });
    const verifyServed=watchExactHost(page,host.origin,pinned.files,pinned.entry,report);
    await page.addInitScript(installObserver);
    await page.goto(host.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    const picker=page.getByTestId('preset-select');
    await picker.waitFor({state:'visible'});
    assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),MODEL);
    if(await page.locator('html').getAttribute('data-theme')!=='chalkboard'){
      const menu=page.getByTestId('tools-menu');
      if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-theme').click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');
      if(await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
    }
    await picker.selectOption(PRESET);
    assert.equal(await picker.inputValue(),PRESET);
    await page.waitForFunction(s=>{
      const v=window.__pfCradleRailExit.peek();
      return v?.state.scenario===s&&v.state.t===0;
    },SCENARIO);
    for(const [id,n] of [['gravity',G],['restitution',1]]){
      near(Number(await page.getByTestId('param-slider-'+id).inputValue()),n,1e-9,'selected real control '+id);
    }
    report.controls={gravityMps2:G,restitution:1,friction:0,frictionSource:'preset configuration, intentionally not a visible slider in cradle mode'};
    const full=page.getByTestId('fullscreen-controls');
    await page.getByTestId('btn-fullscreen-speech').click();
    await full.waitFor({state:'visible'});
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const peek=()=>page.evaluate(()=>window.__pfCradleRailExit.peek());
    const play=full.getByTestId('btn-play-pause');
    await settle();
    const zero=decodeFrame(await peek());
    assert.equal(zero.state.t,0);
    assert.equal(zero.fullscreen,true);
    assert.equal(zero.autoFit,true,'selected untouched ground-frame automatic camera');
    for(const [i,x] of [-2,0,.5,1].entries()){
      near(zero.bodies[i].x,x,.00003,'real selected initial disc at zero time');
      near(zero.bodies[i].y,RAIL_TOP+R,.00003,'all four initial discs rest on same rail');
    }
    report.initialZero={t:zero.state.t,bodies:zero.bodies,rail:zero.railWorld,view:zero.view,viewport:zero.viewport};
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await page.evaluate(config=>window.__pfCradleRailExit.arm(config),
      {scenario:SCENARIO,size:SIZE,window:WINDOW,edge:EDGE,radius:R,railTop:RAIL_TOP,finalPhase:FINAL_PHASE});
    observed=true;
    await play.click();
    let timedOut=null;
    try{
      await page.waitForFunction(()=>window.__pfCradleRailExit.ready(),null,{timeout:13500});
    }catch(e){timedOut=e;}
    const read=await page.evaluate(()=>window.__pfCradleRailExit.finish());
    observed=false;
    assert.ok(read,'the live hook did not return evidence');
    report.trace=read.trace;
    report.capturedMarks={level:read.level,descent:read.descent,clear:read.clear};
    for(const f of read.images){
      report.events.push({...storePng(OUT,PRESET+'-'+f.phase+'.png',Buffer.from(f.png,'base64'),f.frame.backing),
        phase:f.phase,definition:f.definition,frame:f.frame});
    }
    if(timedOut)throw timedOut;
    assert.ok(read.done&&!read.error,read.error||'incomplete rail-exit capture');
    assert.deepEqual(report.events.map(q=>q.phase),[
      'last-level-before-right-edge','first-measurable-descent-near-edge','first-disc-clear-to-right',FINAL_PHASE
    ],'all four ordered native keyframes are required');
    report.proof=verifyTrace(report.trace,read);
    await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')
      ?.getAttribute('aria-label')==='运行');
    await settle();
    const paused=await peek();
    const last=report.events.at(-1).frame;
    near(paused.state.t,last.state.t,.067,'pause remained at the final measured neighborhood');
    assert.ok(paused.state.t>=last.state.t,'post-pause screenshot moved backward in time');
    await page.waitForTimeout(100);
    const screenshotBefore=await peek();
    assert.deepEqual(screenshotBefore.state,paused.state,'QA pause did not freeze the measured scene');
    const bytes=await page.screenshot();
    const screenshotAfter=await peek();
    checkVisibleEvent(decodeFrame(screenshotAfter));
    assert.deepEqual(screenshotAfter.state,paused.state,'the paused original and tagged state differ');
    report.pausedOriginal={...storePng(OUT,PRESET+'-paused-fullscreen.png',bytes,SIZE),frame:screenshotAfter};
    await verifyServed();
    assert.deepEqual(report.externalRequests,[],'only the verified hashed localhost product may be used');
    assert.deepEqual(report.pageErrors,[]);
    report.status='CAPTURE_COMPLETE_DIRECTIONAL_RAIL_EXIT_ONLY_NOT_STRICT';
  }catch(e){
    report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';
    report.errors.push(String(e.stack||e));
    process.exitCode=1;
  }finally{
    if(observed&&page)await page.evaluate(()=>window.__pfCradleRailExit?.finish()).catch(()=>{});
    try{if(browser)await browser.close();}
    finally{
      if(host)await new Promise(resolve=>host.server.close(resolve));
      fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
  console.log(JSON.stringify({status:report.status,source:report.source,product:report.product?.source,
    originalCount:report.events.length+(report.pausedOriginal?1:0),proof:report.proof,errors:report.errors}));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
