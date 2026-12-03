import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { productPin } from './requalification-b4-atwood-controls-narrow.mjs';

const PRIOR_PRODUCT='c031350ffbe67957265386a2b4aafe30667e57b3';
const CORRECTION_REVIEW='14d10f8e33b9ecb3763dbbb9e5317d340c0b2d98';
// The integration can cherry-pick the correction. Bind both shipped blobs,
// not the worker commit ancestry, in addition to the exact T02 dist hash.
const CORRECTED_PRODUCT_FILES={
  'apps/web/src/stage/b4AtwoodStoryCamera.ts':'031d6f5fae99806067bac7427ecf6173edeed45c',
  'simulations/mech-free-sandbox/classroomView.ts':'56d670874a3e192ea9db20f89f4a316c9cffe8fb'
};
const MODEL='builder-mechanics-lab', PRESET='atwood-udwadia-analytical', CASE='atwood-constrained';
const W=1024, DPR=2, OUT='artifacts/requalification-b4-atwood-story-fallback-edge';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const near=(x,y,e,n)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,JSON.stringify({n,x,y,e}));
const inside=(x,b)=>x.l>=b.l-1&&x.r<=b.r+1&&x.u>=b.u-1&&x.b<=b.b+1;
const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>.5&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>.5;
const center=b=>[(b.l+b.r)/2,(b.u+b.b)/2];
const ppm=v=>Math.min(v.width,v.height)*.24*v.scale;
const correctedFullFitExpected=(w,h)=>w>=660&&w<=742&&h>=330;
const LEGACY_SHRINK_HOLD_RATIO=.85, CORRECTED_RELATIVE_JUMP_LIMIT=.01, OFFSET_JUMP_LIMIT_CSS=1.25;
// Independent full-height oracle: start at y=.10; the pulley is centered
// at 1.4 with radius .28. Each rising box first touches by its inner corner.
const contactCenter=half=>1.4-Math.sqrt(.28**2-(.28-half)**2)-half;
const envelopeBottom=Math.min(.2-contactCenter(.24)-.22,.2-contactCenter(.22)-.24);
const effectiveEnvelopeHeight=1.4+.28-envelopeBottom;
const expectedFullFitPpm=h=>.88*(h-42-24)/effectiveEnvelopeHeight;
function correctedBoundaryResult(before,after,beforeView,afterView){
  const ratio=after.observed.ppm/before.observed.ppm;
  const expectedRatio=(afterView.height-66)/(beforeView.height-66);
  const offsetJumpCss=[Math.abs(afterView.offsetX-beforeView.offsetX),Math.abs(afterView.offsetY-beforeView.offsetY)];
  const conditionalCameraHold=ratio<LEGACY_SHRINK_HOLD_RATIO
    ?'OBSERVED_SHRINK_OVER_15_PERCENT_ON_INCREASING_ONE_CSS_PX':'NO_SHRINK_OVER_15_PERCENT_OBSERVED';
  const continuityHolds=[];
  if(!Number.isFinite(ratio)||Math.abs(ratio-expectedRatio)>CORRECTED_RELATIVE_JUMP_LIMIT)
    continuityHolds.push('one-CSS-px transition did not follow the corrected envelope scale');
  if(offsetJumpCss.some(x=>!Number.isFinite(x)||x>OFFSET_JUMP_LIMIT_CSS))
    continuityHolds.push('camera offset jumped across the former 404/405 seam');
  return {actualAfterToBeforeLinearRatio:ratio,expectedRatio,offsetJumpCss,conditionalCameraHold,continuityHolds};
}
function install(){
  const id=n=>document.querySelector('[data-testid="'+n+'"]');
  const P=CanvasRenderingContext2D.prototype, frames=new WeakMap();
  const rect=b=>({l:b.left,r:b.right,u:b.top,b:b.bottom});
  const colors=new Map([['#bae6fd','left'],['#fbcfe8','right'],['#cbd5e1','pulley']]);
  let failure=null;
  for(const method of ['fillRect','beginPath','arc','fill','fillText']){
    const original=P[method];
    P[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const [x,y,w,h]=args,m=this.getTransform(), color=String(this.fillStyle).toLowerCase();
          const box=(a,b,u,v)=>{
            const ps=[[a,b],[a,v],[u,b],[u,v]].map(([x1,y1])=>[m.a*x1+m.c*y1+m.e,m.b*x1+m.d*y1+m.f]);
            const x2=ps.map(p=>p[0]),y2=ps.map(p=>p[1]);
            return {l:Math.min(...x2),r:Math.max(...x2),u:Math.min(...y2),b:Math.max(...y2)};
          };
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2)
            frames.set(c,{objects:{},labels:[],arc:null});
          const f=frames.get(c), role=colors.get(color);
          if(f){
            if(method==='beginPath')f.arc=null;
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8)f.arc=box(x-w,y-w,x+w,y+w);
            if(method==='fill'&&role==='pulley'&&f.arc)f.objects.pulley=f.arc;
            if(method==='fillRect'&&(role==='left'||role==='right'))f.objects[role]=box(x,y,x+w,y+h);
            if(method==='fillText'&&/^(?:m[₁₂](?:\s+vᵧ|=)|引擎状态：)/.test(String(x))){
              const q=this.measureText(x),px=Number(/\b([\d.]+)px\b/.exec(this.font)?.[1]??0)*Math.hypot(m.b,m.d);
              f.labels.push({text:x,px,color,...box(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent,y+q.actualBoundingBoxRight,w+q.actualBoundingBoxDescent)});
            }
          }
        }
      }catch(e){failure=String(e);}
      return original.apply(this,args);
    };
  }
  window.__pfAtwoodAtEdge=()=>{
    if(failure)throw Error(failure);
    const canvas=id('simulation-canvas'), app=id('app-shell'), f=canvas&&frames.get(canvas);
    const S=JSON.parse(canvas?.dataset.b4Rendered??'null'),V=JSON.parse(canvas?.dataset.b4Viewport??'null');
    if(!f||!V||S?.scenario!=='atwood-constrained'||app?.dataset.modelId!=='builder-mechanics-lab')return null;
    const B=rect(canvas.getBoundingClientRect()), map=o=>({...o,l:B.l+o.l*(B.r-B.l)/canvas.width,
      r:B.l+o.r*(B.r-B.l)/canvas.width,u:B.u+o.u*(B.b-B.u)/canvas.height,b:B.u+o.b*(B.b-B.u)/canvas.height,
      ...(!('px' in o)?{}:{px:o.px*(B.b-B.u)/canvas.height})});
    const hud=id('story-hud'), caption=id('story-caption'), equation=id('fullscreen-formula'), ctl=id('fullscreen-controls'), title=id('fullscreen-title');
    const surface=(a)=>a?.getClientRects().length?rect(a.getBoundingClientRect()):null;
    return {viewport:[innerWidth,innerHeight,devicePixelRatio],mode:app.dataset.appMode,theme:document.documentElement.dataset.theme,
      state:S,view:V,canvas:B,backing:[canvas.width,canvas.height],objects:Object.fromEntries(Object.entries(f.objects).map(([k,o])=>[k,map(o)])),
      labels:f.labels.map(map),chrome:{title:surface(title),formula:surface(equation),caption:surface(hud),controls:surface(ctl)},
      titleText:title?.innerText??null,formulaLayout:equation?.dataset.layout??null,katex:equation?.querySelectorAll('.katex-html').length??0,
      progress:id('story-progress')?.textContent??null,captionText:caption?.textContent??null,
      captionFits:caption?caption.scrollWidth<=caption.clientWidth+2&&caption.scrollHeight<=caption.clientHeight+2:null,
      pause:ctl?.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label')??null};
  };
}
function geometry(f,expected){
  assert.deepEqual(f.state,expected,'the same paused real Atwood state must survive natural resize');
  assert.deepEqual(f.viewport,[W,f.viewport[1],DPR]);
  assert.deepEqual(f.backing,[f.view.width*DPR,f.view.height*DPR]);
  assert.equal(f.mode,'story');assert.equal(f.theme,'projector');assert.equal(f.pause,'运行');assert.equal(f.progress,'5/6');
  assert.match(f.captionText??'',/阿特伍德机/);
  const bodies=['left','right','pulley'].map(k=>f.objects[k]); assert.ok(bodies.every(Boolean),'native painted masses/pulley missing');
  const P=ppm(f.view), O=[f.canvas.l+.45*f.view.width+f.view.offsetX,f.canvas.u+.5*f.view.height+f.view.offsetY];
  for(let i=0;i<3;i++){
    const [x,y,d]=[[-.28,.10,.44],[.28,.10,.48],[0,1.4,.56]][i], box=bodies[i], c=center(box);
    near(c[0],O[0]+x*P,.75,'native mark x');
    near(c[1],O[1]-y*P,.75,'native mark y');
    near(box.r-box.l,d*P,.75,'native physical mark size');
  }
  const ink=f.labels.filter(q=>/^(?:m[₁₂](?:\s+vᵧ|=)|引擎状态：)/.test(q.text));
  assert.equal(ink.length,4,'actual engine, two signed velocities and mass labels');
  const holds=[];
  const safe={l:f.canvas.l+24,r:f.canvas.r-24,u:f.canvas.u+42,b:f.canvas.b-24};
  const B={l:Math.min(...bodies.map(z=>z.l)),r:Math.max(...bodies.map(z=>z.r)),
    u:Math.min(...bodies.map(z=>z.u)),b:Math.max(...bodies.map(z=>z.b))};
  for(const item of [...bodies,...ink]){
    if(!inside(item,f.canvas))holds.push((item.text??'body')+' clips at the physical canvas');
    for(const [label,r] of Object.entries(f.chrome)){
      if(!r||overlap(item,r))holds.push((item.text??'body')+' intersects or lacks '+label);
    }
  }
  for(const q of ink)if(bodies.some(b=>overlap(q,b)))holds.push(q.text+' overlaps apparatus');
  if(f.formulaLayout!=='docked'||f.katex<2||!f.captionFits)holds.push('missing/clipped formula or story caption');
  const reference={canvasCm:[f.view.width,f.view.height],ppm:P,leftMassCss:bodies[0].r-bodies[0].l,
    rightMassCss:bodies[1].r-bodies[1].l,apparatusCss:{w:B.r-B.l,h:B.b-B.u},safeHeightCss:safe.b-safe.u,
    apparatusHeightFraction:(B.b-B.u)/(safe.b-safe.u),bodyWithinReferenceSafe:inside(B,safe)};
  const fullFit=correctedFullFitExpected(f.view.width,f.view.height);
  const expectedPpm=fullFit?expectedFullFitPpm(f.view.height):null;
  if(!fullFit)holds.push('stage dimensions are outside the targeted corrected full-strength Story lane');
  if(fullFit&&(!Number.isFinite(P)||Math.abs(P-expectedPpm)>.75))
    holds.push('native ruler scale does not match the corrected full-strength Story envelope');
  if(!reference.bodyWithinReferenceSafe)holds.push('actual apparatus left the fixed Story safe lane');
  return {observed:reference,expectedStoryCameraLane:fullFit?'CORRECTED_FULL_SAFE_ENVELOPE':'OUTSIDE_TARGET_FULL_STRENGTH_LANE',
    expectedPpm,holds,actualFormulaGapCss:f.chrome.formula?.l-f.canvas.r,actualCaptionGapCss:f.chrome.caption?.u-f.canvas.b};
}
async function boundedBoundary(sample,start,end){
  const points=new Map([[start.viewport[1],start],[end.viewport[1],end]]);
  let lo=start.viewport[1],hi=end.viewport[1];
  if(start.view.height>404||end.view.height<405)return {lo:start,hi:end,reached:false,tried:[lo,hi]};
  for(let i=0;i<9&&hi-lo>1;i++){
    const h=Math.floor((lo+hi)/2),f=await sample(h);points.set(h,f);
    if(f.view.height<=404)lo=h;else hi=h;
  }
  const a=points.get(lo),b=points.get(hi);
  return {lo:a,hi:b,tried:[...points.keys()].sort((a,b)=>a-b),
    reached:hi-lo===1&&a.view.width===b.view.width&&a.view.height===404&&b.view.height===405};
}
async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const report={format:2,model:MODEL,preset:PRESET,scope:'One actual paused corrected Atwood Story at 1024×768/DPR2 and the natural former 404/405 seam',
    correctionReview:CORRECTION_REVIEW,thresholds:{legacyShrinkHoldRatio:LEGACY_SHRINK_HOLD_RATIO,
      correctedRelativeJumpLimit:CORRECTED_RELATIVE_JUMP_LIMIT,offsetJumpLimitCss:OFFSET_JUMP_LIMIT_CSS,fullFitPpmErrorLimit:.75},
    strict:'NOT_REVIEWED',status:'INCOMPLETE',originals:[],samples:[],errors:[],external:[],pageErrors:[],
    prior:[{run:47225955448,artifact:15781924825,zipSha256:'e51d748146398c7023091ec4ab3b68a9133bd82c483602c60a772ab6a7e4a8e0',motionReused:false},
      {run:47212756602,artifact:15779635561,zipSha256:'19f1da74645d1fbe574011aca21b703ac4d956f47600bcaec42d91a426ed891d',motionReused:true},
      {run:47228597397,artifact:15785076766,zipSha256:'94c042b76f6c70505e49b6e5bb85ea4eaf331ba821e0806e511460a795b5f21f',
        scope:'Historical native 404/405 shrink hold; not evidence for the corrected candidate'}]};
  let host,browser;
  try{
    report.source=git('rev-parse','HEAD');
    const pinned=productPin(report.source);
    assert.equal(git('merge-base',PRIOR_PRODUCT,pinned.build.source),PRIOR_PRODUCT);
    report.correctedProductBlobs={};
    for(const [name,expected] of Object.entries(CORRECTED_PRODUCT_FILES)){
      const actual=git('rev-parse',pinned.build.source+':'+name);
      assert.equal(actual,expected,'exact corrected shipped source blob '+name);
      report.correctedProductBlobs[name]=actual;
    }
    report.product={...pinned.build,entry:pinned.entry,stampSha256:pinned.stampSha256};
    report.scriptSha256=sha(fs.readFileSync(fileURLToPath(import.meta.url)));
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();browser=await launchBrowser();report.browser=browser.version();
    const page=await browser.newPage({viewport:{width:W,height:576},deviceScaleFactor:DPR,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.route('**/*',r=>{const u=new URL(r.request().url());
      if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return r.continue();
      report.external.push(u.origin+u.pathname);return r.abort();});
    const served=[];
    page.on('response',r=>{
      const u=new URL(r.url()),p='/PhysForge/';
      if(u.origin!==host.origin||!u.pathname.startsWith(p))return;
      const k=u.pathname.slice(p.length)||'index.html';if(k!=='index.html'&&!/^assets\/.+\.(js|css)$/.test(k))return;
      served.push((async()=>{assert.equal(r.status(),200);assert.equal(r.fromServiceWorker(),false);
        const bytes=await r.body(),hash=sha(bytes);assert.equal(hash,pinned.files.get(k));
        return {file:k,sha256:hash,hasExactPreset:k.endsWith('.js')&&bytes.includes(Buffer.from(PRESET))};
      })().catch(e=>({file:k,error:String(e.message??e)})));
    });
    await page.addInitScript(install);
    const test=n=>page.getByTestId(n),full=test('fullscreen-controls');
    const peek=()=>page.evaluate(()=>window.__pfAtwoodAtEdge());
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;for(let j=0;j<3;j++)await new Promise(requestAnimationFrame);});
    let initial;
    const natural=async (h)=>{
      if(page.viewportSize().height!==h)await page.setViewportSize({width:W,height:h});
      await settle();
      await page.waitForFunction(k=>{
        const f=window.__pfAtwoodAtEdge();if(!f||f.mode!=='story'||f.viewport[1]!==k)return false;
        const bx=document.querySelector('[data-testid="stage-canvas-box"]').getBoundingClientRect();
        return f.state.t===0&&f.progress==='5/6'&&f.view.width===Math.floor(bx.width)&&f.view.height===Math.floor(bx.height);
      },h);
      await settle();const f=await peek();
      assert.equal(f.state.t,0);
      if(initial)assert.deepEqual(f.state,initial.state,'actual resize changed the paused story state');
      const next={viewport:f.viewport,stage:[f.view.width,f.view.height],view:f.view,
        expectedCorrectedFullFit:correctedFullFitExpected(f.view.width,f.view.height)};
      report.samples.push(next);return f;
    };
    await page.goto(host.origin+'/PhysForge/?model='+MODEL+'&preset='+PRESET,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(p=>document.querySelector('[data-testid="preset-select"]')?.value===p&&window.__pfAtwoodAtEdge()?.state.t===0,PRESET);
    if(await page.locator('html').getAttribute('data-theme')!=='projector'){
      await test('btn-tools-menu').click();await test('btn-theme').click();await test('btn-tools-menu').click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
    }
    await test('btn-fullscreen-speech').click();await full.getByTestId('btn-toggle-story').click();
    await test('story-progress').waitFor({state:'visible'});
    // Built-in fallback opens beat 1 paused; never interact with/capture that
    // scene. Only the actual Atwood story preset dot is selected.
    await test('story-hud').getByRole('button',{name:/^第 5 镜：.*阿特伍德机/}).click();
    initial=await natural(576);assert.equal(initial.state.scenario,CASE);
    assert.equal(initial.state.rapierActive,0);
    near(initial.state.constraintTensionN,39.2/3,1e-9,'actual story tension before any viewport move');
    report.at576=geometry(initial,initial.state);
    const original=async (name,f)=>{
      const info=geometry(f,initial.state), bytes=await page.screenshot({scale:'device'});
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      const dims=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
      assert.deepEqual(dims,[W*DPR,f.viewport[1]*DPR],name+' original screenshot size');
      await settle();const post=await peek();assert.deepEqual(post.state,f.state);assert.deepEqual(post.view,f.view);
      const file=name+'.png';fs.writeFileSync(path.join(OUT,file),bytes);
      report.originals.push({file,sha256:sha(bytes),dimensions:dims,viewport:f.viewport,view:f.view,
        geometry:info,chrome:f.chrome,nativeLabels:f.labels});return info;
    };
    const tall=await natural(768);report.at768=await original('01-native-1024x768-atwood-story',tall);
    if(tall.view.height<=405)report.at768.holds.push('tall Story did not exercise the stage above the former seam');
    const edge=await boundedBoundary(natural,initial,tall);
    report.boundary={reached:edge.reached,triedViewportCssHeights:edge.tried,
      nearestCanvases:[edge.lo.view,edge.hi.view],nearestViewportHeights:[edge.lo.viewport[1],edge.hi.viewport[1]]};
    if(edge.reached){
      // Replay one actual viewport transition in its increasing direction.
      const a=await natural(edge.lo.viewport[1]);
      assert.equal(a.view.height,404);
      const ia=await original('02-native-story-edge-stage-404',a), b=await natural(edge.hi.viewport[1]);
      assert.equal(b.view.height,405);assert.equal(b.view.width,a.view.width);
      const ib=await original('03-native-story-edge-stage-405',b);
      Object.assign(report.boundary,{before:ia,after:ib,...correctedBoundaryResult(ia,ib,a.view,b.view),
        limits:'Native CSS marks and full-page originals; interpretation/strict signoff separate. No Play, hidden stepping or source simulation.'});
    }
    report.served=await Promise.all(served);
    assert.ok(report.served.every(x=>!x.error)&&report.served.some(x=>x.hasExactPreset)&&report.served.some(x=>x.file==='index.html')&&
      report.served.some(x=>x.file===pinned.entry)&&report.served.some(x=>x.file.endsWith('.css')));
    assert.deepEqual(report.external,[]);assert.deepEqual(report.pageErrors,[]);
    report.status=edge.reached?'NATIVE_CORRECTED_1024x768_AND_EDGE_CAPTURED_NOT_STRICT':'NATIVE_1024x768_CAPTURED_EDGE_UNATTAINED_NOT_STRICT';
    if(!edge.reached)process.exitCode=2;
    if(report.at576.holds.length||report.originals.some(x=>x.geometry.holds.length)||
      report.boundary.conditionalCameraHold?.startsWith('OBSERVED_')||report.boundary.continuityHolds?.length){
      report.status='ACTUAL_ATWOOD_STORY_VISUAL_HOLD_NOT_STRICT';process.exitCode=2;
    }
  }catch(e){report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';report.errors.push(String(e.stack??e));process.exitCode=1;}
  finally{try{if(browser)await browser.close();}finally{
    if(host)await new Promise(resolve=>host.server.close(resolve));
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  }}
  console.log(JSON.stringify({status:report.status,source:report.source,product:report.product?.source,
    originals:report.originals.map(x=>x.file),boundary:report.boundary,errors:report.errors}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
