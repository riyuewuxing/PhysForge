// T02 layout checks. Reuse the T01 catalog, real distribution server and
// browser launcher. This is not the 259-preset dynamic qualification.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { simulationCatalog } from '../simulations/catalog.ts';
import { startDistServer, launchBrowser } from './visual-audit.mjs';

const shard = Number(process.env.SHARD);
const matrixMode = process.env.V4_QUAL_LAYOUT_MATRIX === '1';
const shardCount = matrixMode ? Number(process.env.V4_QUAL_LAYOUT_PARTS) : 6;
assert.ok(Number.isInteger(shardCount) && shardCount > 0);
assert.ok(Number.isInteger(shard) && shard >= 0 && shard < shardCount);
const ids = simulationCatalog.map(p => p.meta.id);
assert.equal(ids.length, 43);
assert.equal(new Set(ids).size, 43);
const key = ['em-induction-double-rod','builder-optics-ray','builder-circuit-mna',
  'em-3d-magnetic-fields','mech-block-conveyor','stse-gravity-assist-rendezvous'];
const regular = [1920,1080];
const sizes = [[1280,720],[2560,1440],[3840,2160]];
const originalSlate = ids.filter((_,i)=>i%6===shard).map(model=>({model,size:regular}));
for(const size of sizes) originalSlate.push({model:key[shard],size,representative:true});
if(shard<4) originalSlate.push({model:key[shard],size:[1024,576],gold:true,representative:true});
if(shard<3) originalSlate.push({model:key[shard],size:[[1024,768],[820,1180],[760,600]][shard],representative:true});
if(shard===3) originalSlate.push({model:key[3],size:[1440,900],benchmark:true,representative:true});
if(shard===5) originalSlate.push({model:key[5],size:[1920,1080],dpr:2,representative:true});
// Rotate ordering so each shard has a balanced mixture of resolutions.
const slate = matrixMode ? ids.flatMap((model,i)=>[regular,...sizes].map((_,k)=>({
  model, size:[regular,...sizes][(k+i)%4],
}))).filter((_,i)=>i%shardCount===shard) : originalSlate;
const expected = slate.map(({model,size,dpr=1})=>[model,...size,dpr].join(':'));
assert.equal(new Set(expected).size, expected.length);
const out = path.resolve(matrixMode ? 'artifacts/requalification-t08-matrix' : 'artifacts/requalification-t02',String(shard));
fs.mkdirSync(out,{recursive:true});
const hash = bytes=>createHash('sha256').update(bytes).digest('hex');
const brain = JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
const here = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const product = matrixMode ? process.env.PHYSFORGE_PRODUCT_SHA : here;
assert.equal(brain.source, product);
if(product!==here){
  assert.equal(execFileSync('git',['merge-base',product,here],{encoding:'utf8'}).trim(),product);
  const changes=execFileSync('git',['diff','--name-only',product,here],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
  assert.ok(changes.every(x=>/^(?:scripts\/|docs\/|\.github\/workflows\/)/.test(x)),'old dist must not qualify runtime changes');
}
assert.equal(brain.indexSha256,hash(fs.readFileSync('apps/web/dist/index.html')));
const distRoot = 'apps/web/dist';
function hashDist(dir) {
  return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    .flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?hashDist(p):
      e.name==='t02-build-provenance.json'?[]:[[path.relative(distRoot,p),hash(fs.readFileSync(p))]];});
}
assert.equal(brain.distSha256,hash(JSON.stringify(hashDist(distRoot))));
const report={scope:matrixMode?'T08 default or civilian public UI, no visual sign-off':'T02 default public UI only; no full-preset or hardware sign-off',product,
  sourceSha:here,dist:brain,shard,expected,rows:[],errors:[],
  environment:{os:os.release(),process:process.version,locale:process.env.LANG,
    font:execFileSync('fc-match',['-f','%{family} [%{lang}]','sans-serif:lang=zh-cn'],{encoding:'utf8'})}};
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
const by=(p,id)=>p.getByTestId(id);
const frame=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const timeRE=/(?:t\*?\s*=|演示时间)\s*([\d.]+)/;
const intersects=(a,b)=>a&&b&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>2;
async function ready(page,model){
  await page.waitForFunction(model=>{
    const three=document.querySelector('[data-testid="three-stage-container"]');
    const c=three?.querySelector('canvas')??document.querySelector('[data-testid="simulation-canvas"]');
    if(!c||!c.width||!c.height||!c.getBoundingClientRect().width)return false;
    if(three&&model==='em-3d-magnetic-fields')return Boolean(three.getAttribute('data-magnetic-rendered'));
    if(three&&model==='stse-tokamak-magnetic-mirror')return Boolean(three.getAttribute('data-s01-rendered'));
    return true;
  },model,{timeout:20000});
  await frame(page);
}
const layout=page=>page.evaluate(()=>{
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const geo=e=>{if(!e)return null;const r=e.getBoundingClientRect(), s=getComputedStyle(e);
    return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'?
      {x:r.x,y:r.y,w:r.width,h:r.height,font:parseFloat(s.fontSize),lineHeight:s.lineHeight}:null;};
  const inspect=e=>{const g=geo(e);if(!g)return null;const n=document.elementFromPoint(g.x+g.w/2,g.y+g.h/2);
    return {...g,id:e.dataset.testid??e.id??'',label:e.getAttribute('aria-label')??e.textContent?.trim().slice(0,80),
      disabled:e.matches(':disabled'),centerHit:n===e||e.contains(n),
      inViewport:g.x>=-1&&g.y>=-1&&g.x+g.w<=innerWidth+1&&g.y+g.h<=innerHeight+1};};
  const selectors='topbar topbar-transport topbar-actions left-catalog-rail right-control-panel preset-select simulation-canvas three-stage-container floating-scope-dock stage-tool-dock fullscreen-title fullscreen-formula fullscreen-controls';
  const boxes=Object.fromEntries(selectors.split(' ').map(id=>[id,geo(get(id))]));
  const scope=get('floating-scope-dock');
  const activeCover=Array.from(document.querySelectorAll('[data-testid="stage-canvas-box"] canvas')).map(geo).find(Boolean)??null;
  const large=innerWidth>=1600&&innerHeight>=850;
  const rulers=[...document.querySelectorAll('[data-testid="topbar-transport"] > :is(button,select),[data-testid="topbar-actions"] > button,[data-testid="fullscreen-controls"] > :is(button,select)')].map(inspect).filter(Boolean);
  const formulaRows=[...document.querySelectorAll('[data-testid="right-control-panel"] .pf-katex-row,[data-testid="fullscreen-formula"] .pf-katex-row,[data-testid="fullscreen-formula"] .pf-live-formula-markup')].map(e=>{
    const g=geo(e);if(!g)return null;const range=document.createRange();const katex=e.querySelector('.katex-html');
    if(katex)range.selectNodeContents(katex);
    const rect=katex?range.getBoundingClientRect():null;
    const scrollParent=e.closest('.overflow-x-auto');
    return {id:e.closest('[data-formula-id]')?.getAttribute('data-formula-id')??e.dataset.testid??null,
      box:g,contentWidth:Math.max(e.scrollWidth,rect?.width??0),horizontalScroll:!!scrollParent&&
      /auto|scroll/.test(getComputedStyle(scrollParent).overflowX), font:geo(e.querySelector('.katex'))?.font??null};
  }).filter(Boolean);
  const body=get('right-control-panel')?.querySelector('.pf-parameter-scroll');
  const slider=[...document.querySelectorAll('[data-testid="right-control-panel"] input[type="range"]')].map(inspect).find(s=>s&&s.centerHit)??null;
  const fsTitle=get('fullscreen-title')?.firstElementChild;
  return {viewport:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio},large,boxes,rulers,formulaRows,
    activeCover,canvasArea:activeCover?activeCover.w*activeCover.h/(innerWidth*innerHeight):0,
    slider,title:geo(get('topbar')?.firstElementChild.firstElementChild),fsTitle:geo(fsTitle),
    fsTitleClipped:!!fsTitle&&fsTitle.clientWidth>0&&fsTitle.scrollWidth>fsTitle.clientWidth+2,
    panelScroll:body?{client:body.clientHeight,total:body.scrollHeight}:null,
    referenceCount:document.querySelectorAll('[data-testid="topbar-actions"] > button').length,
    actualScope:!!scope&&!!geo(scope),zoom:get('viewport-zoom-badge')?.textContent??null};
});
function check(row,phase,m) {
  const b=m.boxes;
  if(!m.activeCover)row.issues.push(phase+': actual canvas is missing');
  for(const x of m.rulers) {
    if(!x.inViewport||(!x.disabled&&!x.centerHit))row.issues.push(phase+': unavailable control '+(x.id||x.label));
    if(m.large&&(x.h<(phase==='fullscreen'?43:35)||x.w<(phase==='fullscreen'?43:35)))
      row.issues.push(phase+': undersized control '+(x.id||x.label));
  }
  for(const f of m.formulaRows) {
    if(f.contentWidth>f.box.w+3&&!f.horizontalScroll)row.issues.push(phase+': clipped formula '+(f.id??'unnamed'));
  }
  if(phase==='studio'){
    if(m.referenceCount!==3||!b['right-control-panel']||!b['topbar']||!b['left-catalog-rail'])
      row.issues.push('studio: common shell elements missing');
    // The user explicitly replaced the historical 48/272px shell spec
    // with the immutable 1024x571 original reference proportions. Preserve
    // all functional, clipping and reachability assertions below; replace
    // only obsolete dimensional expectations with independently computed ones.
    const ref=m.viewport.w>=1000&&m.viewport.h>=500&&m.viewport.w>m.viewport.h;
    if(ref){
      const u=Math.min(m.viewport.w/1024,m.viewport.h/571),w=m.viewport.w,h=m.viewport.h;
      const rail=52*w/1024,inspector=200*w/1024,header=62*u,transport=208*w/1024;
      for(const [id,dimension,target] of [['topbar','h',header],['left-catalog-rail','w',rail],['right-control-panel','w',inspector],['topbar-transport','w',transport]]){
        if(!b[id]||Math.abs(b[id][dimension]-target)>2)row.issues.push('studio: reference geometry '+id);
      }
      const expectedArea=(w-rail)*(h-header)/(w*h);
      if(m.canvasArea+0.006<expectedArea)row.issues.push('studio: stage area smaller than measured reference shell '+expectedArea.toFixed(4));
      if(b['left-catalog-rail']&&Math.abs(b['left-catalog-rail'].y)>1)row.issues.push('studio: reference rail top');
      if(intersects(b['stage-tool-dock'],b['floating-scope-dock']))row.issues.push('studio: scope and tools overlap');
      if(intersects(b['topbar-transport'],b['topbar-actions']))row.issues.push('studio: transport and actions overlap');
    }else{
      if(b['topbar']&&((m.large&&b['topbar'].h<58)||(!m.large&&m.viewport.w>600&&Math.abs(b['topbar'].h-48)>1)))
        row.issues.push('studio: header geometry violated');
      if(b['right-control-panel']&&((m.large&&b['right-control-panel'].w<303)||(!m.large&&m.viewport.w>=1024&&Math.abs(b['right-control-panel'].w-272)>1)))
        row.issues.push('studio: inspector geometry violated');
      if(!m.large&&m.viewport.w>=1024&&b['left-catalog-rail']&&Math.abs(b['left-catalog-rail'].w-48)>1)
        row.issues.push('studio: collapsed rail changed at benchmark size');
      const stageMin=(!m.actualScope&&['builder-optics-ray','builder-circuit-mna'].includes(row.model)) ? .85 : .72;
      if(m.viewport.w>=1024&&m.canvasArea+0.002<stageMin)row.issues.push('studio: canvas area below '+stageMin);
    }
    if(intersects(b['floating-scope-dock'],b['right-control-panel'])) row.issues.push('studio: scope and inspector overlap');
  }
  if(phase==='fullscreen'){
    if(!b['fullscreen-controls']||!b['fullscreen-title'])row.issues.push('fullscreen: common shell elements missing');
    const ids=['fullscreen-title','fullscreen-formula','fullscreen-controls'];
    ids.forEach((a,i)=>ids.slice(i+1).forEach(c=>{if(intersects(b[a],b[c]))row.issues.push('fullscreen: '+a+' overlaps '+c);}));
    if(m.fsTitleClipped)row.issues.push('fullscreen: title is truncated');
  }
}
async function capture(page,row,phase) {
  await ready(page,row.model);
  const m=await layout(page);
  const name=row.id.replaceAll(':','-')+'-'+phase+'.png';
  const png=await page.screenshot({path:path.join(out,name),timeout:12000});
  row.frames.push({phase,name,sha256:hash(png),metrics:m});
  check(row,phase,m);
}
async function probeFonts(context,page){
  const probe=await page.evaluate(()=>{
    const dom=document.createElement('div');
    dom.id='t02-font-probe';
    Object.assign(dom.style,{position:'fixed',inset:'24px auto auto 24px',zIndex:'99999',color:'#fff',background:'#171923',padding:'14px',fontSize:'26px'});
    dom.textContent='物理实验：传送带和电磁感应';
    const c=document.createElement('canvas');
    c.width=460;c.height=54;c.style.display='block';dom.append(c);document.body.append(dom);
    const ctx=c.getContext('2d');
    ctx.fillStyle='#171923';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#fff';ctx.font='26px '+getComputedStyle(dom).fontFamily;
    ctx.fillText('画布标签：位移与实时速度',6,36);
    return {font:getComputedStyle(dom).fontFamily,canvasFont:ctx.font,width:ctx.measureText('画布标签：位移与实时速度').width};
  });
  await frame(page);
  const session=await context.newCDPSession(page);
  await session.send('DOM.enable');await session.send('CSS.enable');
  const {root}=await session.send('DOM.getDocument');
  const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#t02-font-probe'});
  probe.platform=(await session.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
  const png=await page.locator('#t02-font-probe').screenshot({path:path.join(out,'cjk-dom-and-canvas.png')});
  probe.sha256=hash(png);
  await page.locator('#t02-font-probe').evaluate(e=>e.remove());
  await session.detach();
  report.fontProbe=probe;
  assert.ok(probe.platform.some(f=>/Noto Sans CJK/i.test(f.familyName)&&f.glyphCount>=8),'Chromium did not use CJK glyphs');
}
async function interaction(page,row){
  const rail=by(page,'rail-btn-parameters');
  const close=by(page,'btn-close-parameter-panel');
  const panel=by(page,'right-control-panel');
  await close.click();await panel.waitFor({state:'hidden'});
  await rail.click();await panel.waitFor({state:'visible'});
  const scroll=panel.locator('.pf-parameter-scroll');
  row.scroll=await scroll.evaluate(n=>{n.scrollTop=n.scrollHeight;const moved=n.scrollTop;n.scrollTop=0;return{moved,max:n.scrollHeight-n.clientHeight};});
  if(row.scroll.max>5&&row.scroll.moved<5)row.issues.push('parameter contents could not scroll');
  const formula=by(page,'btn-toggle-formula-values');
  if(await formula.isVisible()){
    const before=await formula.textContent();await formula.click();
    row.formulaToggle=before!==(await formula.textContent());
    await formula.click();
  }
  const slider=panel.locator('input[type="range"]:enabled').first();
  if(await slider.isVisible()){
    const before=await slider.inputValue();
    const r=await slider.boundingBox();
    const fractions=await slider.evaluate(e=>(Number(e.value)-Number(e.min||0))/(Number(e.max||100)-Number(e.min||0)));
    await page.mouse.move(r.x+r.width*(fractions > .5 ? .2 : .8),r.y+r.height/2);
    await page.mouse.down();await page.mouse.move(r.x+r.width*(fractions > .5 ? .26 : .74),r.y+r.height/2,{steps:5});await page.mouse.up();
    const after=await slider.inputValue();row.drag={id:await slider.getAttribute('id'),before,after};
    if(before===after)row.issues.push('representative slider drag did not update the value');
  }
}
async function readTime(page){const t=(await by(page,'topbar').textContent())?.match(timeRE);return t?Number(t[1]):null;}
async function inspect(browser,origin,entry){
  const [width,height]=entry.size,dpr=entry.dpr??1;
  const row={id:[entry.model,width,height,dpr].join(':'),model:entry.model,preset:null,
    purpose:entry.gold?'gold':entry.representative?'representative':'default',frames:[],issues:[],visual:'NOT_REVIEWED'};
  report.rows.push(row);write();
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block',locale:'zh-CN'});
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  if(entry.representative)await ctx.tracing.start({screenshots:true,snapshots:true});
  page.on('pageerror',e=>row.issues.push('page: '+e.message));
  page.on('console',e=>{if(e.type()==='error')row.issues.push('console: '+e.text().slice(0,280));});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.issues.push('external: '+r.url());});
  page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))row.issues.push('HTTP '+r.status()+': '+r.url());});
  try{
    const u=new URL('/PhysForge/',origin);u.searchParams.set('model',entry.model);
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:18000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,entry.model,{timeout:15000});
    const preset=by(page,'preset-select');await preset.waitFor({state:'visible'});
    // The shared-layout gate samples the civilian braking mode only for this
    // mixed-use module; it never exercises the launch scenario.
    if(entry.model==='stse-em-launch-regen-brake'){
      await preset.selectOption('ev-pure-em-regen-brake');
      row.presetPolicy='civilian-braking-only';
    }
    row.preset=await preset.inputValue();
    if(!row.preset)row.issues.push('default preset missing');
    if(shard===0&&!report.fontProbe)await probeFonts(ctx,page);
    await capture(page,row,'studio');
    const risk=!matrixMode&&['mech-block-conveyor','stse-gravity-assist-rendezvous'].includes(entry.model)&&width===1920&&dpr===1;
    const doRun=risk||entry.gold===true;
    const play=by(page,'topbar').getByTestId('btn-play-pause');
    if(doRun&&await play.isEnabled()){
      const target=risk?(entry.model==='mech-block-conveyor'?4.5:10.68):.3;
      row.run={before:await readTime(page),target};
      if(await play.getAttribute('aria-label')!=='暂停')await play.click();
      await page.waitForFunction(({t,src})=>{const text=document.querySelector('[data-testid="topbar"]')?.textContent??'';
        const n=text.match(new RegExp(src));return n&&Number(n[1])>=t;},{t:target,src:timeRE.source},{timeout:risk?26000:8000});
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      row.run.after=await readTime(page);
      if(risk)await capture(page,row,'late');
    }else if(doRun)row.run={status:'PLAY_UNAVAILABLE'};
    await by(page,'btn-fullscreen-speech').click();
    const exit=by(page,'btn-exit-fullscreen-speech');await exit.waitFor({state:'visible'});
    if(entry.gold&&entry.model==='em-3d-magnetic-fields'&&!await by(page,'three-stage-container').isVisible()){
      await by(page,'btn-view-3d-fullscreen').click();
    }
    await capture(page,row,'fullscreen');
    await exit.click();await by(page,'topbar').waitFor({state:'visible'});
    if(entry.representative&&width>=1024)await interaction(page,row);
  }catch(e){
    row.issues.push(String(e));
    try{await page.screenshot({path:path.join(out,row.id.replaceAll(':','-')+'-failure.png'),timeout:3500});}catch{}
    try{await ctx.tracing.stop({path:path.join(out,row.id.replaceAll(':','-')+'-trace.zip')});}catch{}
  }finally{
    await ctx.close();write();
    console.log('T02_ROW '+JSON.stringify({id:row.id,preset:row.preset,frames:row.frames.length,issues:row.issues,visual:row.visual}));
  }
}
let server,browser;
try{
  const served=await startDistServer();server=served.server;
  browser=await launchBrowser();report.browser=browser.version();
  for(const entry of slate)await inspect(browser,served.origin,entry);
}catch(error){report.errors.push(String(error));}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));write();}
const complete=report.rows.filter(r=>['studio','fullscreen'].every(p=>r.frames.some(f=>f.phase===p)));
console.log('T02_SUMMARY '+JSON.stringify({shard,planned:expected.length,complete:complete.length,issues:report.rows.flatMap(r=>r.issues).length,errors:report.errors}));
if(complete.length!==expected.length||report.errors.length||report.rows.some(r=>r.issues.length))process.exitCode=1;
