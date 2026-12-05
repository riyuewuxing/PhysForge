import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Supplemental narrow interaction witness, not a substitute for the existing
// full event trace, independent VP8 decode or original-image visual review.
const WALL_PRODUCT='0c8a2ed4e6b5e908eea40abf6b624d894733caa8';
const DIST='apps/web/dist', OUT='artifacts/requalification-b4-atwood-narrow';
const MODEL='builder-mechanics-lab', PRESET='atwood-udwadia-analytical', SCENARIO='atwood-constrained';
const WIDTH=1024, HEIGHT=576, DPR=2;
const prior=[
  {run:47212756602,artifact:15779635561,zipSha256:'19f1da74645d1fbe574011aca21b703ac4d956f47600bcaec42d91a426ed891d',scope:'1280 native pre-Play-to-first-contact VP8 and 86 same-paint states'},
  {run:47210375237,artifact:15774359695,zipSha256:'a4badda0511d0ede1ee4f9f8a4993cced46f6a668cb1621ef16627b70c38f28c',scope:'1280 fit, native tooltip, signed velocities, force/layer/step/reset, fullscreen return'},
  {run:47200938010,artifact:15771497389,zipSha256:'351159851c5e9cf9b3eacbea1278ad37212425c2600a4947515838caf7518787',scope:'1920/2560/3840 dual-mode originals; 4K actual ink and hover; direct m2 parameter drag'}
];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const ppm=v=>Math.min(v.width,v.height)*.24*v.scale;
const origin=(v,x,y)=>[v.width*.45+v.offsetX+x*ppm(v),v.height*.50+v.offsetY-y*ppm(v)];
const center=b=>[(b.l+b.r)/2,(b.u+b.b)/2];
const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>.5&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>.5;
const inside=(a,b)=>a.l>=b.l-1&&a.r<=b.r+1&&a.u>=b.u-1&&a.b<=b.b+1;
function contrastOnWhite(ink){
  if(!/^#[a-f0-9]{6}$/i.test(ink))return NaN;
  const a=[1,3,5].map(i=>parseInt(ink.slice(i,i+2),16)/255)
    .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return 1.05/(a[0]*.2126+a[1]*.7152+a[2]*.0722+.05);
}
const near=(actual,expected,tolerance,key)=>assert.ok(Number.isFinite(actual)&&
  Math.abs(actual-expected)<=tolerance,JSON.stringify({key,actual,expected,tolerance}));
const delta=(a,b)=>a.map((x,i)=>x-b[i]);
const nearPoint=(a,b,eps,key)=>a.forEach((x,i)=>near(x,b[i],eps,key+'['+i+']'));
const sameState=(a,b,label)=>assert.deepEqual(a.state,b.state,label);

function walk(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const p=path.join(dir,e.name);
    assert.ok(e.isDirectory()||e.isFile(),'unexpected non-file in dist: '+p);
    return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(DIST,p),hash(fs.readFileSync(p))]];
  });
}
function productPin(source,env=process.env){
  const expected=env.PHYSFORGE_PRODUCT_SHA??'',
    distSha256=env.PHYSFORGE_PRODUCT_DIST_SHA256??'',
    run=env.PHYSFORGE_PRODUCT_BUILD_RUN??'';
  assert.match(expected,/^[a-f0-9]{40}$/,'exact PHYSFORGE_PRODUCT_SHA required');
  assert.match(distSha256,/^[a-f0-9]{64}$/,'independently pinned PHYSFORGE_PRODUCT_DIST_SHA256 required');
  assert.match(run,/^[0-9]+$/,'PHYSFORGE_PRODUCT_BUILD_RUN required');
  assert.equal(git('merge-base',WALL_PRODUCT,expected),WALL_PRODUCT);
  assert.equal(git('merge-base',expected,source),expected);
  assert.ok(git('diff','--name-only',expected,source).split('\n').filter(Boolean)
    .every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),'source/product differ in shipped files');
  const stamp=fs.readFileSync(path.join(DIST,'t02-build-provenance.json')), build=JSON.parse(stamp), rows=walk(DIST), files=new Map(rows);
  assert.deepEqual([build.source,String(build.run),build.distSha256],[expected,run,distSha256]);
  assert.equal(build.distSha256,hash(JSON.stringify(rows)),'full compiled tree hash mismatch');
  assert.equal(build.indexSha256,files.get('index.html'));
  const html=fs.readFileSync(path.join(DIST,'index.html'),'utf8');
  const entry=/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']\/PhysForge\/(assets\/[^"']+\.js)["']/.exec(html)?.[1];
  assert.ok(entry&&files.has(entry),'expected actual Pages module host');
  return {build,files,entry,stampSha256:hash(stamp)};
}
function responsesFrom(page,base,pin,report){
  const jobs=[];
  page.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin!==base||!u.pathname.startsWith('/PhysForge/'))return;
    const name=u.pathname.slice('/PhysForge/'.length)||'index.html';
    if(name!=='index.html'&&!/^assets\/.+\.(?:js|css|woff2)$/.test(name))return;
    jobs.push((async()=>{
      assert.equal(r.status(),200);
      assert.equal(r.fromServiceWorker(),false);
      const bytes=await r.body(), sha256=hash(bytes);
      assert.equal(sha256,pin.files.get(name),'live compiled response bytes '+name);
      return {name,sha256,bytes:bytes.length,hasAtwoodPreset:name.endsWith('.js')&&bytes.includes(Buffer.from(PRESET))};
    })().catch(e=>({name,error:String(e)})));
  });
  return async()=>{
    report.served=await Promise.all(jobs);
    assert.ok(report.served.every(x=>!x.error),JSON.stringify(report.served.filter(x=>x.error)));
    assert.ok(['index.html',pin.entry].every(k=>report.served.some(s=>s.name===k)));
    assert.ok(report.served.some(x=>x.hasAtwoodPreset),'browser never served compiled Atwood plugin');
  };
}

// Observe native Canvas calls and the same paint's production B4 state. The
// wrapper forwards the original call and never draws, changes state or time.
function install(){
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const proto=CanvasRenderingContext2D.prototype, paints=new WeakMap();
  const rgb=new Map([
    ['#38bdf8','left'],['#bae6fd','left'],['#f472b6','right'],['#fbcfe8','right'],['#9d174d','right'],
    ['#94a3b8','pulley'],['#cbd5e1','pulley']
  ]);
  const rect=(left,top,right,bottom)=>({l:left,u:top,r:right,b:bottom});
  const dom=o=>{const q=o.getBoundingClientRect();return rect(q.left,q.top,q.right,q.bottom);};
  let epoch=0,probeError=null;
  for(const method of ['fillRect','beginPath','arc','fill','fillText']){
    const real=proto[method];
    proto[method]=function(...a){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const [x,y,w,h]=a, m=this.getTransform();
          const pt=(u,v)=>[m.a*u+m.c*v+m.e,m.b*u+m.d*v+m.f];
          const transformed=(x1,y1,x2,y2)=>{
            const pts=[pt(x1,y1),pt(x2,y1),pt(x1,y2),pt(x2,y2)];
            const xx=pts.map(z=>z[0]),yy=pts.map(z=>z[1]);
            return rect(Math.min(...xx),Math.min(...yy),Math.max(...xx),Math.max(...yy));
          };
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2)
            paints.set(c,{epoch:++epoch,ink:[],body:{},arc:null});
          const p=paints.get(c), role=rgb.get(String(this.fillStyle).toLowerCase());
          if(p){
            if(method==='fillRect'&&(role==='left'||role==='right'))
              p.body[role]=transformed(x,y,x+w,y+h);
            if(method==='beginPath')p.arc=null;
            if(method==='arc'&&h===0&&Math.abs(a[4]-2*Math.PI)<1e-8)p.arc=transformed(x-w,y-w,x+w,y+w);
            if(method==='fill'&&role==='pulley'&&p.arc)p.body.pulley=p.arc;
            if(method==='fillText'&&/^(?:m[₁₂](?:\s+vᵧ|=)|引擎状态：)/.test(String(x))){
              const q=this.measureText(x), fontPx=Number(/\b([\d.]+)px\b/.exec(this.font)?.[1]??0)*Math.hypot(m.b,m.d);
              p.ink.push({text:x,fontPx,color:String(this.fillStyle),
                ...transformed(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent,y+q.actualBoundingBoxRight,w+q.actualBoundingBoxDescent)});
            }
          }
        }
      }catch(e){probeError=String(e);}
      return real.apply(this,a);
    };
  }
  function peek(){
    if(probeError)throw Error(probeError);
    const c=get('simulation-canvas'),p=c&&paints.get(c),state=JSON.parse(c?.dataset.b4Rendered??'null');
    // In built-in story, startup always selects the first preset. No captures,
    // measurements or interactions are made on that automatic paused beat.
    if(!p||state?.scenario!=='atwood-constrained')return null;
    const view=JSON.parse(c.dataset.b4Viewport||'null');if(!view)return null;
    const r=dom(c), scale=(b)=>({...b,l:r.l+b.l/c.width*(r.r-r.l),r:r.l+b.r/c.width*(r.r-r.l),
      u:r.u+b.u/c.height*(r.b-r.u),b:r.u+b.b/c.height*(r.b-r.u),
      ...(!('fontPx' in b)?{}:{fontPx:b.fontPx/c.height*(r.b-r.u)})});
    const mode=get('app-shell')?.dataset.appMode;
    const controls=(mode==='studio'?get('topbar'):get('fullscreen-controls'));
    const title=get('fullscreen-title')?.firstElementChild, formula=get('fullscreen-formula'), caption=get('story-caption');
    return {state,view,epoch:p.epoch,mode,theme:document.documentElement.dataset.theme,
      viewport:[innerWidth,innerHeight,devicePixelRatio],canvas:r,backing:[c.width,c.height],
      zoom:Number(get('stage-canvas-box')?.dataset.viewportZoomPercent),
      play:controls?.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label'),
      body:Object.fromEntries(Object.entries(p.body).map(([k,b])=>[k,scale(b)])),
      ink:p.ink.map(scale),
      chrome:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','topbar','right-control-panel','floating-scope-dock']
        .flatMap(id=>{const e=get(id);return e?.getClientRects().length?[{id,...dom(e)}]:[];}),
      formula:{layout:formula?.dataset.layout,katex:formula?.querySelectorAll('.katex-html').length??0},
      titleFits:!!title&&title.scrollWidth<=title.clientWidth+2,
      caption:caption?.textContent??null,
      captionFits:!caption||caption.scrollWidth<=caption.clientWidth+2&&caption.scrollHeight<=caption.clientHeight+2
    };
  }
  window.__pfAtwoodNarrow={peek};
}
function inspectPaint(f,g){
  assert.deepEqual(f.viewport,[WIDTH,HEIGHT,DPR]);
  assert.deepEqual(f.backing,[f.view.width*DPR,f.view.height*DPR]);
  assert.equal(f.state.scenario,SCENARIO);
  assert.equal(f.state.rapierActive,0);
  assert.equal(f.state.atwoodAtLimit,0,'actual narrow proof never replays the full motion');
  const s=f.state,t=s.t;
  near(s.primaryY,.1+g/6*t*t,2e-8,'actual painted left Atwood height');
  near(s.secondaryY,.1-g/6*t*t,2e-8,'actual painted right Atwood height');
  near(s.constraintTensionN,4*g/3,1e-9,'actual analytic tension');
  const {left,right,pulley}=f.body;
  assert.ok(left&&right&&pulley,'missing actual fill for a mass or pulley');
  for(const [box,x,y,size] of [[left,-.28,s.primaryY,.44],[right,.28,s.secondaryY,.48],[pulley,0,1.4,.56]]){
    const q=origin(f.view,x,y);
    nearPoint(center(box),[f.canvas.l+q[0],f.canvas.u+q[1]],.75,'paint vs effective camera');
    near(box.r-box.l,size*ppm(f.view),.75,'physical mark projected width');
  }
  const speed=f.ink.filter(i=>/^m[₁₂]\s+vᵧ=/.test(i.text));
  const status=f.ink.find(i=>i.text.startsWith('引擎状态：')), mass=f.ink.find(i=>/^m₂=2\.0kg$/.test(i.text));
  assert.ok(speed.length===2&&status&&mass,'missing actual signed speed/status/mass ink');
  assert.match(status.text,/轻绳约束/);
  for(const l of speed){
    const v=l.text.startsWith('m₁')?s.primaryVy:s.secondaryVy;
    near(parseFloat(l.text.split('=')[1]),v,.00501,'painted v_y matches ground solver sample');
  }
  return {bodies:[left,right,pulley],ink:[...speed,status,mass]};
}
function layout(f,measured){
  const {bodies,ink}=measured, holds=[];
  const ruler={l:Math.min(...bodies.map(x=>x.l)),r:Math.max(...bodies.map(x=>x.r)),
    u:Math.min(...bodies.map(x=>x.u)),b:Math.max(...bodies.map(x=>x.b))};
  const insideEach=(items,label)=>items.forEach((x,i)=>{
    if(!inside(x,f.canvas))holds.push(label+' '+(x.text??i)+' cropped by canvas');
    for(const b of f.chrome){if(overlap(x,b))holds.push(label+' '+(x.text??i)+' overlaps '+b.id);}
  });
  insideEach(bodies,'apparatus');insideEach(ink,'glyph');
  for(let i=0;i<ink.length;i++){
    if(ink[i].fontPx<(i===3?10.9:12.9))holds.push(ink[i].text+' below narrow type policy');
    if(f.theme==='projector'&&!(contrastOnWhite(ink[i].color)>=4.5))holds.push(ink[i].text+' below 4.5 projector contrast');
    for(const [j,x] of ink.entries())if(j>i&&overlap(ink[i],x))holds.push('glyph overlap: '+ink[i].text+' / '+x.text);
    if(bodies.some(x=>overlap(ink[i],x)))holds.push(ink[i].text+' obscures apparatus');
  }
  if(f.mode!=='studio'&&(f.formula.layout!=='docked'||f.formula.katex<2||!f.titleFits||!f.captionFits))
    holds.push('missing/clipped title, formula, or story caption');
  const safeHeight=f.mode==='studio'?
    Math.min(f.canvas.b,...f.chrome.filter(x=>x.id==='floating-scope-dock').map(x=>x.u))-f.canvas.u:f.canvas.b-f.canvas.u;
  return {holds,apparatusCss:{w:ruler.r-ruler.l,h:ruler.b-ruler.u},
    widthFraction:(ruler.r-ruler.l)/(f.canvas.r-f.canvas.l),heightFraction:(ruler.b-ruler.u)/safeHeight,
    safeHeightCss:safeHeight,method:'physical masses and pulley only; floor/grid omitted. Fit ratios are for review at this actual pose, not a universal threshold.'};
}
function original(bytes,filename){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[WIDTH*DPR,HEIGHT*DPR]);
  fs.writeFileSync(path.join(OUT,filename),bytes);
  return {file:filename,cssViewport:[WIDTH,HEIGHT],pixels:[WIDTH*DPR,HEIGHT*DPR],sha256:hash(bytes),bytes:bytes.length};
}
function checkScope(plot,state,channels){
  assert.deepEqual(plot.channels,channels);
  assert.equal(plot.axisTimeType,'elapsed');
  assert.ok(plot.samples>=3&&plot.plotHasCanvas,'no actual uPlot curve samples');
  assert.ok(plot.lastTime>0&&plot.lastTime<=state.t+1e-9&&state.t-plot.lastTime<=.06,
    'uPlot samples not synchronized to the paused solver clock');
}
function checkCom(ground,com){
  sameState(ground,com,'reference frame modified the ground physics');
  const p=ppm(ground.view),s=ground.state,
    shift=[-(s.primaryX+2*.28)/3*p,(s.primaryY+2*s.secondaryY)/3*p];
  near(ppm(com.view),p,1e-10,'COM does not zoom the scene');
  for(const id of ['left','right','pulley'])
    nearPoint(delta(center(com.body[id]),center(ground.body[id])),shift,.7,'native COM translation '+id);
  return {groundShiftCss:shift,mode:'mass-weighted camera origin; ground velocities/readouts unchanged'};
}

async function main(){
  const report={format:1,model:MODEL,preset:PRESET,status:'INCOMPLETE',strict:'NOT_REVIEWED',prior,
    scope:'1024×576 CSS/DPR2 projector only; no repeated full motion, no external device or font proof',
    samples:{},originals:[],layoutHolds:[],externalRequests:[],pageErrors:[],errors:[],explicitlyUntested:[
      '1024×768, real touch/iPad/projection devices; all combinations',
      'separate presenter window, authoring/editing lesson decks, generic drawing/measure tools, export',
      'all other B4 presets; only Atwood evidence is captured'
    ],notApplicable:['3D render/morph for this Canvas-only preset','authored B4 multibeat camera deck (preset fallback tested separately)']};
  let browser,host,checkHost;
  fs.mkdirSync(OUT,{recursive:true});
  try{
    report.source=git('rev-parse','HEAD');
    const pin=productPin(report.source);
    report.product={...pin.build,entry:pin.entry,stampSha256:pin.stampSha256};
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();browser=await launchBrowser();
    report.browser=browser.version();
    const page=await browser.newPage({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return route.continue();
      report.externalRequests.push(u.origin+u.pathname);return route.abort();
    });
    checkHost=responsesFrom(page,host.origin,pin,report);
    await page.addInitScript(install);
    const test=id=>page.getByTestId(id), full=test('fullscreen-controls'),top=test('topbar');
    const right=test('right-control-panel'),picker=test('preset-select'),tools=test('tools-menu');
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const grab=async()=>{await settle();const f=await page.evaluate(()=>window.__pfAtwoodNarrow.peek());assert.ok(f);return f;};
    const redraw=async before=>{await page.waitForFunction(n=>window.__pfAtwoodNarrow.peek()?.epoch>n,before.epoch);return grab();};
    const menu=async flag=>{if(await tools.isVisible()!==flag)await test('btn-tools-menu').click();};
    await page.goto(host.origin+'/PhysForge/?model='+MODEL+'&preset='+PRESET,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(([m,p])=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m&&
      document.querySelector('[data-testid="preset-select"]')?.value===p&&window.__pfAtwoodNarrow.peek()?.state.t===0,[MODEL,PRESET]);
    assert.equal(await picker.inputValue(),PRESET,'actual preset id in native selector');
    if(await page.locator('html').getAttribute('data-theme')!=='projector'){
      await menu(true);await test('btn-theme').click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');await menu(false);
    }
    const m=Number(await right.getByTestId('param-slider-massRatio').inputValue()),
      g=Number(await right.getByTestId('param-slider-gravity').inputValue());
    near(m,2,1e-10,'actual m2');near(g,9.8,.025,'actual gravity');
    const speed=top.getByLabel('播放倍速',{exact:true});
    if(!await speed.isVisible())await menu(true);
    const control=await speed.isVisible()?speed:tools.getByLabel('工具菜单播放倍速',{exact:true});
    await control.selectOption('0.5');assert.equal(await control.inputValue(),'0.5');await menu(false);
    const shot=async (name,{review=true}={})=>{
      const a=await grab(), paint=inspectPaint(a,g), geom=review?layout(a,paint):null;
      assert.equal(a.play,'运行');assert.equal(a.theme,'projector');
      const bytes=await page.screenshot({scale:'device'});
      const b=await grab();
      sameState(a,b,'original changed physical state');assert.deepEqual(a.view,b.view,'original moved camera');
      report.originals.push({...original(bytes,name+'.png'),phase:name,observed:b,geometry:geom});
      for(const h of geom?.holds??[])report.layoutHolds.push({phase:name,hold:h});
      return b;
    };
    const moveToPause=async (play,target)=>{
      const before=await grab();assert.equal(before.play,'运行');
      await play.click();assert.equal(await play.getAttribute('aria-label'),'暂停','Play never entered running state');
      await page.waitForFunction(t=>window.__pfAtwoodNarrow.peek()?.state.t>=t,target,{timeout:3000});
      await play.click();
      assert.equal(await play.getAttribute('aria-label'),'运行','manual Pause not reached');
      const after=await grab();
      assert.ok(after.state.t>=target&&after.state.t<.67&&after.state.t>before.state.t&&after.state.atwoodAtLimit===0,
        'manual pause should occur before first contact, not the automatic halt');
      await page.waitForTimeout(165);
      sameState(await grab(),after,'t/pose drifted while manually paused');
      return after;
    };

    const dock=test('floating-scope-dock'), plot=test('uplot-container');
    if(await test('btn-expand-oscilloscope').isVisible())await test('btn-expand-oscilloscope').click();
    await dock.waitFor({state:'visible'});
    const plotted=await moveToPause(top.getByTestId('btn-play-pause'),.10);
    const scope=()=>plot.evaluate(el=>({samples:Number(el.dataset.sampleCount),lastTime:Number(el.dataset.lastSampleT),
      channels:[el.dataset.plotChannelA,el.dataset.plotChannelB],axisTimeType:el.dataset.scopeTimeType,
      plotHasCanvas:getComputedStyle(el).visibility==='visible'&&Boolean(el.querySelector('canvas')?.width)}));
    const defaults=['primaryVy','secondaryVy'];
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.sampleCount)>=3);
    const before=await scope();checkScope(before,plotted.state,defaults);
    await shot('01-narrow-studio-true-paused-scope');
    await dock.getByTestId('scope-channel-b').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="uplot-container"]')?.dataset.plotChannelB==='constraintTensionN');
    const after=await scope();checkScope(after,plotted.state,['primaryVy','constraintTensionN']);
    near(after.lastTime,before.lastTime,.06,'scope switch did not drop clock history');
    assert.ok(after.samples>=before.samples,'channel switch lost accumulated samples');
    const chart=await plot.locator('.u-over').boundingBox();
    assert.ok(chart&&chart.width>32&&chart.height>20,'actual uPlot cursor surface absent');
    await page.mouse.move(chart.x+chart.width*.24,chart.y+chart.height*.5);
    const returnLatest=dock.getByRole('button',{name:/回放.*回到最新/});
    await returnLatest.waitFor({state:'visible'});
    const replay=await shot('02-narrow-scope-earlier-sample');
    assert.ok(replay.state.t>=0&&replay.state.t<plotted.state.t-.01,'scope did not expose an older retained sample');
    await returnLatest.click();
    await page.waitForFunction(t=>window.__pfAtwoodNarrow.peek()?.state.t===t,plotted.state.t);
    const returned=await grab();sameState(returned,plotted,'scope return-to-latest lost the pause pose');
    report.samples.scope={channelsBefore:before,channelsAfter:after,replayPhysicalS:replay.state.t,latestPhysicalS:returned.state.t};

    await menu(true);await tools.getByTestId('select-reference-frame').selectOption('center-of-mass');
    await menu(false);
    const com=await shot('03-narrow-mass-weighted-reference');
    report.samples.reference=checkCom(returned,com);
    await menu(true);await tools.getByTestId('select-reference-frame').selectOption('ground');await menu(false);
    const ground=await grab();sameState(ground,returned,'return to ground changed the physics');
    assert.deepEqual(ground.view,returned.view,'return to ground did not restore exact effective view');
    const empty=await page.evaluate(()=>{
      const f=window.__pfAtwoodNarrow.peek(), c=document.querySelector('[data-testid="simulation-canvas"]');
      const bx=document.querySelector('[data-testid="stage-canvas-box"]').getBoundingClientRect();
      const xx=f.canvas.r-f.canvas.l,yy=f.canvas.b-f.canvas.u,vp=f.view;
      const p=Math.min(vp.width,vp.height)*.24*vp.scale;
      const hx=f.canvas.l+vp.width*.45+vp.offsetX+.28*p;
      const hy=f.canvas.u+vp.height*.50+vp.offsetY-(f.state.secondaryY+.24+.5)*p;
      for(const u of [.22,.31,.15])for(const v of [.44,.34,.56]){
        const x=Math.round(f.canvas.l+u*xx),y=Math.round(f.canvas.u+v*yy);
        if(Math.hypot(x-hx,y-hy)>25&&[[x,y],[x+24,y+16]].every(([a,b])=>document.elementFromPoint(a,b)===c))
          return {x,y,stage:[bx.left,bx.top]};
      }
      return null;
    });
    assert.ok(empty,'no genuine uncovered camera gesture location');
    const {x,y,stage}=empty;
    await page.mouse.move(x,y);await page.mouse.wheel(0,-100);
    const zoom=await redraw(ground);inspectPaint(zoom,g);sameState(zoom,ground,'wheel zoom changed physics');
    near(zoom.view.scale/ground.view.scale,1.12,1e-9,'one native wheel notch');
    const anchor=[zoom.canvas.l+x-stage[0],zoom.canvas.u+y-stage[1]];
    for(const k of ['left','right','pulley']){
      const a=center(ground.body[k]),b=center(zoom.body[k]);
      nearPoint(b,anchor.map((q,i)=>q+(a[i]-q)*1.12),1.4,'cursor-anchored native marks '+k);
    }
    await page.mouse.down({button:'left'});
    await page.mouse.move(x+24,y+16,{steps:4});await page.mouse.up({button:'left'});
    const pan=await shot('04-narrow-camera-wheel-and-pan',{review:false});
    sameState(pan,ground,'canvas camera gesture also touched a mass parameter');
    near(pan.view.scale,zoom.view.scale,1e-10,'panning kept zoom');
    for(const k of ['left','right','pulley'])nearPoint(delta(center(pan.body[k]),center(zoom.body[k])),[24,16],1.25,'true pan '+k);
    await test('btn-reset-view').click();
    const recentered=await redraw(pan);
    assert.deepEqual(recentered.view,ground.view,'camera recenter did not restore baseline');
    sameState(recentered,ground,'camera reset must not reset simulation');
    report.samples.camera={anchorClientCss:[x,y],wheelRatio:zoom.view.scale/ground.view.scale,
      panCss:[24,16],recentered:true,simulationUnchanged:true};

    await test('btn-fullscreen-speech').click();await full.waitFor({state:'visible'});
    const stageEntry=await shot('05-narrow-fullscreen-same-pause');
    assert.equal(stageEntry.mode,'stage');sameState(stageEntry,ground,'entering fullscreen changed pause pose');
    assert.equal(await test('btn-view-3d-fullscreen').count(),0,'unexpected or changed Atwood display mode');
    assert.equal(await dock.count(),0,'workbench-only scope left over fullscreen');
    const second=await moveToPause(full.getByTestId('btn-play-pause'),.30);
    const again=await shot('06-narrow-fullscreen-resumed-then-manually-paused');
    sameState(again,second,'fullscreen manually paused pose drifted');
    assert.deepEqual(again.view,stageEntry.view,'fullscreen free camera reacted to paused pose');
    report.samples.fullscreen={entryPhysicalS:stageEntry.state.t,afterResumePhysicalS:again.state.t,manualPausePreserved:true};

    const mode=full.getByTestId('btn-toggle-story');
    assert.equal(await mode.isEnabled(),true,'B4 actual fallback story is applicable');
    await mode.click();
    // The built-in fallback automatically opens beat 1 reset-and-paused. Click
    // only the actual Atwood dot; do not play, read or capture other scenes.
    await test('story-progress').waitFor({state:'visible'});
    const hud=test('story-hud'), dot=hud.getByRole('button',{name:/^第 5 镜：.*阿特伍德机/});
    await dot.click();
    await page.waitForFunction(()=>window.__pfAtwoodNarrow.peek()?.mode==='story'&&window.__pfAtwoodNarrow.peek().state.t===0);
    assert.equal(await dot.getAttribute('aria-current'),'step');
    assert.equal(await test('story-progress').textContent(),'5/6');
    const story=await shot('07-narrow-atwood-native-story-beat');
    assert.match(story.caption,/阿特伍德机/);
    assert.equal(story.mode,'story');
    await full.getByTestId('btn-stage-blackout').click();
    const black=test('story-blackout');await black.waitFor({state:'visible'});
    assert.equal(await full.evaluate(e=>e.inert),true);
    await black.getByRole('button',{name:/解除黑屏/}).click();
    await black.waitFor({state:'hidden'});
    const revealed=await grab();
    sameState(revealed,story,'blackout/reveal advanced the paused Atwood beat');
    assert.deepEqual(revealed.view,story.view,'blackout/reveal changed the actual story view');
    await mode.click();await hud.waitFor({state:'hidden'});
    const free=await grab();assert.equal(free.mode,'stage');sameState(free,story,'free presentation resumed without Play');
    await full.getByTestId('btn-exit-fullscreen-speech').click();
    await top.waitFor({state:'visible'});
    const exit=await shot('08-narrow-exit-story-to-workbench');
    assert.equal(exit.mode,'studio');sameState(exit,story,'fullscreen exit changed the reset Atwood state');
    report.samples.story={beat:'5/6',caption:story.caption,resetPauseState:story.state,
      blackedOutAndRevealed:true,exitMode:exit.mode,scope:'Atwood dot only; the default paused first beat is not evidence'};
    await checkHost();
    assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);
    report.status=report.layoutHolds.length?'NARROW_ATWOOD_ACTUAL_CONTROLS_WITH_VISUAL_HOLDS_NOT_STRICT':'NARROW_ATWOOD_SCOPED_CONTROLS_COLLECTED_NOT_STRICT';
    if(report.layoutHolds.length)process.exitCode=2;
  }catch(e){
    report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';
    report.errors.push(String(e.stack??e));process.exitCode=1;
    if(checkHost)try{await checkHost();}catch(h){report.errors.push(String(h.message??h));}
  }finally{
    try{if(browser)await browser.close();}
    finally{if(host)await new Promise(resolve=>host.server.close(resolve));
      fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');}
  }
  console.log(JSON.stringify({status:report.status,source:report.source,product:report.product?.source,
    originals:report.originals.length,layoutHolds:report.layoutHolds,errors:report.errors}));
}
export { checkCom, checkScope, inspectPaint, layout, productPin };
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
