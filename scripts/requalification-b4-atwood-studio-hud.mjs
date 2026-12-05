import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { checkScope, productPin } from './requalification-b4-atwood-controls-narrow.mjs';

const MODEL='builder-mechanics-lab', PRESET='atwood-udwadia-analytical';
const SIZE=[1024,576], DPR=2, OUT='artifacts/requalification-b4-atwood-studio-hud';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const near=(x,y,e,label)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,JSON.stringify({label,x,y,e}));
const inside=(a,b,gap=0)=>a.l>=b.l+gap-.25&&a.r<=b.r-gap+.25&&a.u>=b.u+gap-.25&&a.b<=b.b-gap+.25;
const distinct=(a,b,gap=0)=>a.r<=b.l-gap+.25||b.r<=a.l-gap+.25||a.b<=b.u-gap+.25||b.b<=a.u-gap+.25;
const original={
  run:47223000721,artifact:15780464552,archiveSha256:'38d6b447b0e4ee582d97391418f4c416447b20c4b443646c6efc1af6e06da331',
  before:[
    {file:'02-narrow-scope-earlier-sample.png',sha256:'bac50cb6ce0bf7cd49ec04d81687e08e19f6488eadbca4252058b70401260b22'},
    {file:'03-narrow-mass-weighted-reference.png',sha256:'f7247824c6dd7cbdb63338c508293a610cbb504b8cf2a1167ed057ef4bed7e32'}
  ],
  reuse:'Other narrow workbench controls, fullscreen, story and archived 1280 first-contact motion are separate.'
};

// Native calls only. No code path draws a label, sets a time, moves a camera,
// changes a layer or supplies Canvas state to the app.
function install(){
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const P=CanvasRenderingContext2D.prototype, frames=new WeakMap();
  const box=r=>({l:r.left,r:r.right,u:r.top,b:r.bottom});
  let error=null;
  for(const method of ['fillRect','roundRect','fillText']){
    const real=P[method];
    P[method]=function(...a){
      try{
        const c=this.canvas;
        if(c?.dataset.testid==='simulation-canvas'){
          const [x,y,w,h]=a,m=this.getTransform();
          const mapped=(p,q,u,v)=>({
            l:p*m.a+m.e,r:u*m.a+m.e,u:q*m.d+m.f,b:v*m.d+m.f
          });
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2)
            frames.set(c,{ink:{},boxes:[]});
          const f=frames.get(c);
          if(f&&method==='roundRect'&&Number.isFinite(x+y+w+h))f.boxes.push({
            ...mapped(x,y,x+w,y+h),fill:String(this.fillStyle)
          });
          if(f&&method==='fillText'){
            const key=String(x).startsWith('引擎状态：')?'engine':String(x).startsWith('随动参考系锁定:')?'com':
              String(x).startsWith('时间轴回放 t =')?'replay':null;
            if(key){
              const t=this.measureText(x);
              f.ink[key]={text:x,color:String(this.fillStyle),
                ...mapped(y-t.actualBoundingBoxLeft,w-t.actualBoundingBoxAscent,y+t.actualBoundingBoxRight,w+t.actualBoundingBoxDescent)};
            }
          }
        }
      }catch(e){error=String(e);}
      return real.apply(this,a);
    };
  }
  window.__pfAtwoodStudioHud=()=>{
    if(error)throw Error(error);
    const c=get('simulation-canvas'),f=c&&frames.get(c);
    const shell=get('app-shell');
    const state=JSON.parse(c?.dataset.b4Rendered??'null');
    if(!f||state?.scenario!=='atwood-constrained'||shell?.dataset.appMode!=='studio')return null;
    const r=box(c.getBoundingClientRect());
    const mapped=b=>({...b,l:r.l+b.l/c.width*(r.r-r.l),r:r.l+b.r/c.width*(r.r-r.l),
      u:r.u+b.u/c.height*(r.b-r.u),b:r.u+b.b/c.height*(r.b-r.u)});
    const force=document.querySelector('[data-b4-atwood-force-hud] > div');
    const inspector=get('right-control-panel');
    const scope=get('floating-scope-dock');
    return {state,view:JSON.parse(c.dataset.b4Viewport),viewport:[innerWidth,innerHeight,devicePixelRatio],
      backing:[c.width,c.height],canvas:r,ink:Object.fromEntries(Object.entries(f.ink).map(([k,b])=>[k,mapped(b)])),
      rounded:f.boxes.map(mapped),inspector:inspector?box(inspector.getBoundingClientRect()):null,
      dock:scope?box(scope.getBoundingClientRect()):null,force:force?box(force.getBoundingClientRect()):null};
  };
}

function canvasReadouts(state,mode){
  const f=state;
  assert.deepEqual(f.viewport,[...SIZE,DPR]);
  assert.deepEqual(f.backing,[f.view.width*DPR,f.view.height*DPR]);
  const {engine,replay,com}=f.ink;
  assert.match(engine?.text??'',/引擎状态：.*轻绳约束/);
  assert.ok(f.inspector&&f.dock,'genuinely visible inspector and scope required');
  near(engine.l-f.canvas.l,18,1,'unchanged native engine caption x');
  assert.ok(inside(engine,f.canvas,5)&&distinct(engine,f.inspector,8));
  near(f.inspector.l-f.dock.r,12,1,'inspector to scope clearance');
  const card=com&&f.rounded.find(b=>b.fill.startsWith('rgba(11, 15, 23,')&&inside(com,b,1));
  if(mode==='replay'||mode==='combined'){
    assert.equal(replay?.text,'时间轴回放 t = '+f.state.t.toFixed(3)+' s');
    assert.equal(replay.color,'#92400e','projector replay uses readable ink');
    assert.ok(inside(replay,f.canvas,6)&&distinct(replay,f.inspector,8)&&engine.b+7<=replay.u,'native replay ink collides or clips');
  }else assert.equal(replay,undefined,'unexpected live replay glyph');
  if(mode==='com'||mode==='combined'){
    assert.ok(card,'missing real rounded COM badge enclosing actual ink');
    assert.ok(inside(card,f.canvas,6)&&distinct(card,f.inspector,8)&&engine.b+8<=card.u,'dark reference badge still covers status');
    if(replay)assert.ok(card.b+5<=replay.u,'combined replay covers reference card');
    if(f.force)assert.ok(engine.b+7<=f.force.u&&f.force.b+5<=card.u,'Auto-FBD, engine and reference share a lane');
  }else assert.equal(com,undefined,'false locked frame');
  return {engine,replay,com,card,scopeToInspectorCss:f.inspector.l-f.dock.r};
}
async function run(){
  fs.mkdirSync(OUT,{recursive:true});
  const report={schema:1,status:'INCOMPLETE',strict:'NOT_REVIEWED',original,originals:[],
    noReruns:'No Play event, full timing, 4K or story evidence. Six real paused Step actions populate the scope only.',
    external:[],pageErrors:[],errors:[]};
  let host,browser;
  try{
    const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    report.source=source;
    const pin=productPin(source);
    report.product={...pin.build,entry:pin.entry,stampSha256:pin.stampSha256};
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();browser=await launchBrowser();
    report.browser=browser.version();
    const page=await browser.newPage({viewport:{width:SIZE[0],height:SIZE[1]},deviceScaleFactor:DPR,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return route.continue();
      report.external.push(u.origin+u.pathname);return route.abort();
    });
    const served=[];
    page.on('response',r=>{
      const u=new URL(r.url());
      if(u.origin!==host.origin||!u.pathname.startsWith('/PhysForge/'))return;
      const rel=u.pathname.slice('/PhysForge/'.length)||'index.html';
      if(rel!=='index.html'&&!/^assets\/.+\.(js|css)$/.test(rel))return;
      served.push((async()=>{
        assert.equal(r.status(),200);assert.equal(r.fromServiceWorker(),false);
        const bytes=await r.body(),sha256=digest(bytes);assert.equal(sha256,pin.files.get(rel));
        return {file:rel,sha256,atwood:rel.endsWith('.js')&&bytes.includes(Buffer.from(PRESET))};
      })().catch(e=>({file:rel,error:String(e.message??e)})));
    });
    await page.addInitScript(install);
    const test=id=>page.getByTestId(id), tools=test('tools-menu'), canvas=test('simulation-canvas');
    const get=async()=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      const f=await page.evaluate(()=>window.__pfAtwoodStudioHud());assert.ok(f);return f;};
    const menu=async on=>{if(await tools.isVisible()!==on)await test('btn-tools-menu').click();};
    await page.goto(host.origin+'/PhysForge/?model='+MODEL+'&preset='+PRESET,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(p=>document.querySelector('[data-testid="preset-select"]')?.value===p&&window.__pfAtwoodStudioHud()?.state.t===0,PRESET);
    if(await page.locator('html').getAttribute('data-theme')!=='projector'){
      await menu(true);await test('btn-theme').click();await menu(false);
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
    }
    await test('right-control-panel').waitFor({state:'visible'});
    if(await test('btn-expand-oscilloscope').isVisible())await test('btn-expand-oscilloscope').click();
    const dock=test('floating-scope-dock'), plot=test('uplot-container'), over=plot.locator('.u-over');
    const scope=()=>plot.evaluate(e=>({samples:Number(e.dataset.sampleCount),lastTime:Number(e.dataset.lastSampleT),
      channels:[e.dataset.plotChannelA,e.dataset.plotChannelB],axisTimeType:e.dataset.scopeTimeType,
      plotHasCanvas:getComputedStyle(e).visibility==='visible'&&Boolean(e.querySelector('canvas')?.width)}));
    const step=test('topbar').getByTestId('btn-step');
    for(let i=1;i<=6;i++){
      await step.click();
      await page.waitForFunction(n=>Math.abs((window.__pfAtwoodStudioHud()?.state.t??0)-n/60)<1e-10,i);
    }
    const live=await get();
    assert.equal(live.state.atwoodAtLimit,0);
    assert.equal(live.state.rapierActive,0);
    assert.equal(await test('topbar').getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
    await dock.getByTestId('scope-channel-b').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="uplot-container"]')?.dataset.plotChannelB==='constraintTensionN');
    const history=await scope();
    checkScope(history,live.state,['primaryVy','constraintTensionN']);near(history.lastTime,live.state.t,1e-10,'live chart time after six actual Step actions');
    const plotBefore=await over.boundingBox();
    assert.ok(plotBefore&&plotBefore.width>100&&plotBefore.height>20);
    await page.mouse.move(plotBefore.x+plotBefore.width*.25,plotBefore.y+plotBefore.height*.5);
    const button=test('btn-b4-atwood-return-latest');
    await button.waitFor({state:'visible'});
    const replay=await get(), replayProof=canvasReadouts(replay,'replay'), plotAfter=await over.boundingBox();
    assert.ok(replay.state.t>=0&&replay.state.t<live.state.t-.01,'not a real older sample');
    for(const key of ['x','y','width','height'])near(plotAfter?.[key],plotBefore[key],1,'original chart bounds did not move on replay '+key);
    assert.deepEqual(await scope(),history,'enter replay did not alter plot history');
    const action=await button.evaluate(e=>{
      const r=document.createRange();r.selectNodeContents(e);
      const cv=x=>({l:x.left,r:x.right,u:x.top,b:x.bottom});
      const ink=cv(r.getBoundingClientRect()), rect=cv(e.getBoundingClientRect()), css=getComputedStyle(e);
      const p=document.elementFromPoint((ink.l+ink.r)/2,(ink.u+ink.b)/2);
      return {ink,rect,text:e.textContent.trim(),fits:e.scrollWidth<=e.clientWidth+1,
        pointerHits:p===e||e.contains(p),color:css.color,overflow:css.textOverflow};
    });
    assert.equal(action.text,'回放 '+replay.state.t.toFixed(2)+'s · 回到最新');
    assert.ok(action.fits&&action.pointerHits&&action.overflow==='clip','replay DOM action clips/is unreachable');
    assert.equal(action.color,'rgb(146, 64, 14)');
    assert.ok(inside(action.ink,action.rect,2)&&inside(action.rect,replay.dock,5)&&distinct(action.rect,replay.inspector,8));
    const shot=async (name,phaseData,expected)=>{
      const raw=await page.screenshot({scale:'device'});
      assert.deepEqual([raw.readUInt32BE(16),raw.readUInt32BE(20)],SIZE.map(n=>n*DPR));
      const active=await get();assert.deepEqual(active.state,expected.state);assert.deepEqual(active.view,expected.view);
      const file=name+'.png';fs.writeFileSync(path.join(OUT,file),raw);
      report.originals.push({file,sha256:digest(raw),pixels:SIZE.map(n=>n*DPR),measured:phaseData,state:active.state});
    };
    await shot('02-narrow-scope-replay-no-occlusion',{canvas:replayProof,action,plotBefore,plotAfter,history},replay);
    await button.click();
    await page.waitForFunction(t=>window.__pfAtwoodStudioHud()?.state.t===t,live.state.t);
    const ground=await get();assert.deepEqual(ground.state,live.state);
    assert.deepEqual(await scope(),history,'actual return action lost the true plot/scope history');
    await menu(true);await tools.getByTestId('select-reference-frame').selectOption('center-of-mass');await menu(false);
    const com=await get(), comProof=canvasReadouts(com,'com');
    assert.deepEqual(com.state,ground.state);
    assert.deepEqual([com.view.width,com.view.height,com.view.scale],[ground.view.width,ground.view.height,ground.view.scale]);
    const p=Math.min(ground.view.width,ground.view.height)*.24*ground.view.scale;
    const offX=-(ground.state.primaryX+2*.28)/3*p, offY=(ground.state.primaryY+2*ground.state.secondaryY)/3*p;
    near(com.view.offsetX-ground.view.offsetX,offX,1e-9,'real effective COM x');
    near(com.view.offsetY-ground.view.offsetY,offY,1e-9,'real effective COM y');
    await shot('03-narrow-atwood-green-status-and-com-distinct',{canvas:comProof,expectedComShiftCss:[offX,offY]},com);
    // No third original: check the legitimate combination also reserves a
    // force row and does not change the solver, camera or history.
    await menu(true);await tools.getByTestId('btn-auto-fbd').click();await menu(false);
    await page.locator('[data-b4-atwood-force-hud] > div').waitFor({state:'visible'});
    await page.mouse.move(plotBefore.x+plotBefore.width*.25,plotBefore.y+plotBefore.height*.5);
    await button.waitFor({state:'visible'});
    const combined=await get();report.combined={...canvasReadouts(combined,'combined'),force:combined.force};
    assert.ok(combined.force&&combined.state.t<live.state.t-.01);
    await button.click();await page.waitForFunction(t=>window.__pfAtwoodStudioHud()?.state.t===t,live.state.t);
    report.forceReferenceReplayKeepsHistory=await scope();
    assert.deepEqual(report.forceReferenceReplayKeepsHistory,history);
    assert.equal(await canvas.count(),1);
    report.served=await Promise.all(served);
    assert.ok(report.served.every(x=>!x.error)&&report.served.some(x=>x.atwood)&&report.served.some(x=>x.file===pin.entry)&&
      report.served.some(x=>x.file==='index.html')&&report.served.some(x=>x.file.endsWith('.css')));
    assert.deepEqual(report.external,[]);assert.deepEqual(report.pageErrors,[]);
    report.status='NARROW_ATWOOD_STUDIO_HUD_SCOPED_CAPTURED_NOT_STRICT';
  }catch(e){report.errors.push(String(e.stack??e));report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';process.exitCode=1;}
  finally{
    try{if(browser)await browser.close();}
    finally{if(host)await new Promise(r=>host.server.close(r));
      fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');}
  }
  console.log(JSON.stringify({status:report.status,source:report.source,product:report.product?.source,originals:report.originals,errors:report.errors}));
}
await run();
