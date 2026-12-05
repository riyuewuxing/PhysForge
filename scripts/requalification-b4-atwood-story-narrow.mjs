import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { inspectPaint, layout, productPin } from './requalification-b4-atwood-controls-narrow.mjs';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Only the actual t=0 Atwood fallback story at narrow CSS dimensions.
// The prior motion, scope/replay, COM and other B4 graphics are not retested.
const FIX='c031350ffbe67957265386a2b4aafe30667e57b3';
const SCRIPT='scripts/requalification-b4-atwood-story-narrow.mjs';
const OUT='artifacts/requalification-b4-atwood-story-narrow';
const MODEL='builder-mechanics-lab', PRESET='atwood-udwadia-analytical';
const WIDTH=1024, HEIGHT=576, DPR=2;
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();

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
  const presses=[];
  document.addEventListener('click',e=>{
    const button=e.target?.closest?.('button');
    if(button)presses.push({id:button.dataset.testid??null,label:button.getAttribute('aria-label'),trusted:e.isTrusted});
  },{capture:true});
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
  window.__pfAtwoodStory={peek,presses};
}

function checkStoryPaint(f,g){
  assert.equal(f.mode,'story');assert.equal(f.theme,'projector');assert.equal(f.play,'运行');
  assert.equal(f.state.t,0,'The real fallback Atwood beat stayed at its paused reset');
  assert.match(f.caption,/阿特伍德机/);
  const g0=layout(f,inspectPaint(f,g));
  assert.deepEqual(g0.holds,[],'Actual story marks or signed text overlap or clip');
  const leftPx=f.body.left.r-f.body.left.l,rightPx=f.body.right.r-f.body.right.l;
  assert.ok(leftPx>=42&&rightPx>=46,'Native Atwood story mass width below 42/46 CSS px: '+JSON.stringify({leftPx,rightPx}));
  const formula=f.chrome.find(x=>x.id==='fullscreen-formula'),hud=f.chrome.find(x=>x.id==='story-hud');
  assert.equal(f.formula.layout,'docked');assert.ok(f.formula.katex>=2&&f.captionFits);
  assert.ok(formula&&hud&&formula.r>formula.l&&hud.b>hud.u,'Missing actual formula or story caption rail');
  const formulaGap= formula.l-f.canvas.r,captionGap=hud.u-f.canvas.b;
  assert.ok(formulaGap>=0&&captionGap>=0,'Formula or caption is not in its own actual lane');
  return {leftMassCssPx:leftPx,rightMassCssPx:rightPx,apparatusCss:g0.apparatusCss,formulaGapCssPx:formulaGap,captionGapCssPx:captionGap};
}

fs.mkdirSync(OUT,{recursive:true});
const report={format:1,scope:'1024×576 CSS/DPR2 projector native Atwood preset-story only, no Play or strict sign-off',
  prior:{run:47223000721,artifact:15780464552,zipSha256:'38d6b447b0e4ee582d97391418f4c416447b20c4b443646c6efc1af6e06da331',
    phase:'07-narrow-atwood-native-story-beat',leftMassCssPx:22.2514,rightMassCssPx:24.2743},
  status:'INCOMPLETE',phase:'pin-exact-product',originals:[],presses:[],externalRequests:[],pageErrors:[],errors:[]};
let host,browser,page;
const served=[];
const snap=async name=>{
  const bytes=await page.screenshot({type:'png',scale:'device'}),file=name+'.png';
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[WIDTH*DPR,HEIGHT*DPR]);
  fs.writeFileSync(path.join(OUT,file),bytes);
  report.originals.push({file,sha256:hash(bytes),bytes:bytes.length,pixels:[WIDTH*DPR,HEIGHT*DPR]});
};

try{
  report.source=git('rev-parse','HEAD');
  const pin=productPin(report.source);
  report.product={...pin.build,entry:pin.entry};
  assert.equal(git('merge-base',FIX,pin.build.source),FIX,'Exact product predates the narrow Atwood story fix');
  for(const file of [SCRIPT,'scripts/requalification-b4-atwood-controls-narrow.mjs','scripts/visual-audit.mjs']){
    assert.deepEqual(fs.readFileSync(file),execFileSync('git',['show',report.source+':'+file]),'Uncommitted harness bytes: '+file);
  }
  report.scriptSha256=hash(fs.readFileSync(SCRIPT));
  host=await startDistServer();browser=await launchBrowser();
  report.browser=browser.version();
  page=await browser.newPage({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>report.pageErrors.push(String(error)));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return route.continue();
    report.externalRequests.push(u.origin+u.pathname);return route.abort();
  });
  page.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin!==host.origin||!u.pathname.startsWith('/PhysForge/'))return;
    const name=u.pathname.slice('/PhysForge/'.length)||'index.html';
    if(name!=='index.html'&&!/^assets\/.+\.js$/.test(name))return;
    served.push((async()=>{
      const body=await r.body(),sha256=hash(body);
      assert.equal(r.status(),200);assert.equal(r.fromServiceWorker(),false);
      assert.equal(sha256,pin.files.get(name),'Actual served JavaScript/HTML hash differs: '+name);
      return {name,sha256,hasAtwoodPreset:name.endsWith('.js')&&body.includes(Buffer.from(PRESET))};
    })().catch(e=>({name,error:String(e)})));
  });
  await page.addInitScript(install);
  const test=id=>page.getByTestId(id),full=test('fullscreen-controls'),top=test('topbar'),hud=test('story-hud');
  const grab=async()=>{
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const v=await page.evaluate(()=>window.__pfAtwoodStory.peek());assert.ok(v,'Missing actual Atwood paint');return v;
  };
  const unchanged=(a,b,label)=>assert.deepEqual(a.state,b.state,label);
  report.phase='actual-preset';
  await page.goto(host.origin+'/PhysForge/?model='+MODEL+'&preset='+PRESET,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(([m,p])=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m&&
    document.querySelector('[data-testid="preset-select"]')?.value===p&&window.__pfAtwoodStory.peek()?.state.t===0,[MODEL,PRESET]);
  if(await page.locator('html').getAttribute('data-theme')!=='projector'){
    const menu=test('tools-menu');
    if(!await menu.isVisible())await test('btn-tools-menu').click();
    await test('btn-theme').click();
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
    if(await menu.isVisible())await test('btn-tools-menu').click();
  }
  const prepared=await grab(),picker=test('preset-select'),right=test('right-control-panel');
  const g=Number(await right.getByTestId('param-slider-gravity').inputValue());
  assert.equal(await picker.inputValue(),PRESET);
  assert.equal(+await right.getByTestId('param-slider-massRatio').inputValue(),2);
  assert.ok(Math.abs(g-9.8)<.025);assert.equal(prepared.state.t,0);assert.equal(prepared.play,'运行');

  report.phase='actual-story-press';
  await test('btn-fullscreen-speech').click();await full.waitFor({state:'visible'});
  const mode=full.getByTestId('btn-toggle-story');assert.ok(await mode.isEnabled());
  await mode.click();await test('story-progress').waitFor({state:'visible'});
  // The shell automatically opens beat one. Do not measure it or interact
  // with its simulation. Select the Atwood fallback beat with its real dot.
  const dot=hud.getByRole('button',{name:/^第 5 镜：.*阿特伍德机/});
  await dot.click();
  await page.waitForFunction(()=>window.__pfAtwoodStory.peek()?.mode==='story'&&window.__pfAtwoodStory.peek().state.t===0);
  assert.equal(await dot.getAttribute('aria-current'),'step');assert.equal(await test('story-progress').textContent(),'5/6');
  const story=await grab();report.story=story;
  await snap('01-actual-atwood-story-beat');
  report.phase='native-sized-story-and-rails';
  report.geometry=checkStoryPaint(story,g);
  const displayed=await grab();
  unchanged(displayed,prepared,'Story fallback changed the original reset physics');
  assert.deepEqual([displayed.view,displayed.body],[story.view,story.body],'Story original was not captured on a stable camera and pose');

  report.phase='actual-blackout-and-reveal';
  await full.getByTestId('btn-stage-blackout').click();
  const black=test('story-blackout');await black.waitFor({state:'visible'});
  assert.equal(await full.evaluate(x=>x.inert),true);
  assert.equal(await test('presentation-stage-layout').evaluate(x=>x.inert),true);
  await snap('02-actual-atwood-story-blackout');
  await black.getByRole('button',{name:/解除黑屏/}).click();await black.waitFor({state:'hidden'});
  const shown=await grab();unchanged(shown,story,'Blackout/reveal advanced the actual paused state');
  assert.equal(await full.evaluate(x=>x.inert),false);
  assert.deepEqual([shown.view,shown.body,shown.ink],[story.view,story.body,story.ink],'Blackout/reveal changed the native story geometry');
  report.revealGeometry=checkStoryPaint(shown,g);

  report.phase='actual-exit-to-stage-then-workbench';
  await mode.click();await hud.waitFor({state:'hidden'});
  const stage=await grab();assert.equal(stage.mode,'stage');assert.equal(stage.play,'运行');unchanged(stage,story,'Story exit changed time/state');
  await full.getByTestId('btn-exit-fullscreen-speech').click();await top.waitFor({state:'visible'});
  const exit=await grab();assert.equal(exit.mode,'studio');assert.equal(exit.play,'运行');unchanged(exit,story,'Fullscreen exit changed time/state');
  await snap('03-actual-atwood-workbench-return');
  report.exit={stage:stage.mode,workbench:exit.mode,pause:exit.play,time:exit.state.t};

  report.presses=await page.evaluate(()=>window.__pfAtwoodStory.presses);
  const pressIds=report.presses.filter(p=>['btn-fullscreen-speech','btn-toggle-story','btn-stage-blackout','btn-exit-fullscreen-speech'].includes(p.id)||
    /^第 5 镜：.*阿特伍德机/.test(p.label??'')||p.label?.startsWith('解除黑屏'));
  assert.ok(pressIds.every(p=>p.trusted),'A real story control was not pressed through trusted UI input');
  assert.deepEqual(pressIds.map(p=>p.id??(p.label.startsWith('第 5 镜')?'atwood-dot':'reveal')),
    ['btn-fullscreen-speech','btn-toggle-story','atwood-dot','btn-stage-blackout','reveal','btn-toggle-story','btn-exit-fullscreen-speech']);
  assert.ok(report.presses.every(p=>p.id!=='btn-play-pause'),'Story evidence must never start Play');
  report.served=await Promise.all(served);
  assert.ok(report.served.every(x=>!x.error),JSON.stringify(report.served.filter(x=>x.error)));
  for(const name of ['index.html',pin.entry])assert.ok(report.served.some(x=>x.name===name),'Missing actual served '+name);
  assert.ok(report.served.some(x=>x.hasAtwoodPreset),'Missing actual compiled Atwood response');
  assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);
  report.status='PASS_SCOPED_NARROW_ATWOOD_STORY_NOT_STRICT_SIGNOFF';report.phase='complete';
}catch(error){
  report.errors.push(error.stack??String(error));report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';process.exitCode=1;
  if(page){
    try{report.presses=await page.evaluate(()=>window.__pfAtwoodStory?.presses??[]);await snap('debug-failure');}
    catch(e){report.errors.push(String(e));}
  }
  if(!report.served)report.served=await Promise.all(served);
}finally{
  if(browser)await browser.close();
  if(host)await new Promise(resolve=>host.server.close(resolve));
  const json=JSON.stringify(report,null,2)+'\n';
  fs.writeFileSync(path.join(OUT,'report.json'),json);
  fs.writeFileSync(path.join(OUT,'SHA256SUMS'),[...report.originals,{file:'report.json',sha256:hash(json)}]
    .map(f=>f.sha256+'  '+f.file).join('\n')+'\n');
}
console.log(JSON.stringify({source:report.source,status:report.status,phase:report.phase,geometry:report.geometry,errors:report.errors}));
