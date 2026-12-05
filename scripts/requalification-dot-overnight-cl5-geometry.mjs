// PF-V4-NIGHT-CL5-20261205: real-browser evidence, not strict or hardware sign-off.
// Existing stock classroom simulations only. No product state or render override.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const E10='em-3d-magnetic-fields', B1='builder-composite-em-field';
const entries={
  E10:[
    ['helmholtz-uniform-core-3d','helmholtz-coil',.8,2,2,1],
    ['single-loop-biot-savart','single-loop',.8,1,2.5,1],
    ['finite-solenoid-3d','finite-solenoid',.8,10,2,1],
    ['uniform-3d-helical-pitch','uniform-helix',3.17,0,2,0],
    ['uniform-negative-charge','uniform-helix',.41,0,2,0],
    ['uniform-negative-field','uniform-helix',.41,0,2,0],
    ['uniform-zero-field','uniform-helix',1,0,2,0],
    ['uniform-parallel-only','uniform-helix',1,0,2,0],
    ['finite-wire-reverse','straight-wire',.8,1,-2.5,-1]
  ],
  B1:[
    ['circle-magnetic-focusing','circular',1.12,5],
    ['halfspace-rotating-circles','half-space',1.75,5],
    ['circle-scaling-circles','circular',2.10,5],
    ['crossed-eb-cycloid','crossed-eb',3.2,0],
    ['misconception-lorentz-work','rectangular',1.25,1]
  ]
};
const desks={hd:[1920,1080,1,'chalkboard'],compact:[1024,571,1,'chalkboard'],
  small:[1280,720,1,'chalkboard'],qhd:[2560,1440,1,'chalkboard'],
  uhd:[3840,2160,1,'chalkboard'],phone:[390,844,2,'chalkboard'],
  paper:[1920,1080,1,'projector']};
const samples={
  E10:{compact:[0,2],small:[2,8],qhd:[2,3],uhd:[2,6],phone:[2,3],paper:[2,5]},
  B1:{compact:[0,1,4],small:[1],qhd:[2],uhd:[2,4],phone:[0,3],paper:[2,3]}
};
const runs={
  'e10-core':{code:'E10',matrix:[['hd',[0,1,2,3,4,5,6,7,8]]]},
  'e10-views':{code:'E10',matrix:Object.entries(samples.E10)},
  'b1-core':{code:'B1',matrix:[['hd',[0,1,2,3,4]]]},
  'b1-views':{code:'B1',matrix:Object.entries(samples.B1)},
  'e10-story':{code:'E10',story:true},
  'b1-story':{code:'B1',story:true},
  'e10-native':{code:'E10',native:[2,3,6]},
  'b1-native':{code:'B1',native:[0,3,4]}
};
const shard=process.argv[2], cfg=runs[shard];
assert.ok(cfg,'known CL5 shard required');
const code=cfg.code, id=code==='E10'?E10:B1;
const out=path.resolve('artifacts/cl5-overnight',shard), dist=path.resolve('apps/web/dist');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...argv)=>execFileSync('git',argv,{encoding:'utf8'}).trim();
const lock='453365a4279b215a0aac2802737f8b9ba1d49522';
const buildRun='47538721018', buildArtifact=15940551496;
const distDigest='d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee';
const indexDigest='ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9';
const zipDigest='75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24';
const tree='c2bab72df4534813d8b895f149c7de039f3c5151';
const head=git('rev-parse','HEAD');
fs.mkdirSync(out,{recursive:true});
const report={task:'PF-V4-NIGHT-CL5-20261205',status:'INCOMPLETE',model:id,shard,
  harnessSha:head,productSha:lock,workflowRun:process.env.GITHUB_RUN_ID??null,
  evidenceScope:'existing classroom geometry/controls; software browser; visual observations require review',
  rows:[], errors:[]};
const writeReport=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const name=f=>path.join(out,f);
const parse=s=>s?JSON.parse(s):null;
const approx=(actual,expected,tolerance,msg)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,msg+' '+actual+' != '+expected+' ±'+tolerance);
const xyz=p=>[p.x,p.y,p.z];
const magnitude=p=>Math.hypot(...xyz(p));
const pure=(a,b)=>{assert.equal(a.t,b.t,'paused view changed painted time');assert.deepEqual(a.physics,b.physics,'paused input/geometry change changed painted state');};
const visible=(page,id)=>page.locator('[data-testid="'+id+'"]:visible');
const stage=(page)=>page.getByTestId('three-stage-container');
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const rafSettle=page=>page.waitForTimeout(230).then(()=>settle(page));
const core=(tag)=>tag==='hd';
const options=entries[code].map(e=>e[0]);
let browser, server, origin;
function verifyInput(){
  assert.equal(git('rev-parse',lock+'^{tree}'),tree);
  assert.equal(git('merge-base',head,lock),lock);
  const changed=git('diff','--name-only',lock,head).split('\n').filter(Boolean);
  const allowed=new Set(['LUNA_RUN_STATE_CL5_OVERNIGHT_20261205.json',
    'docs/ui-reference-replica/DOT_OVERNIGHT_CL5_GEOMETRY_20261205.md',
    'scripts/requalification-dot-overnight-cl5-geometry.mjs',
    '.github/workflows/v4-dot-overnight-cl5-geometry.yml']);
  assert.ok(changed.every(p=>allowed.has(p)),'audit HEAD contains product or another line edits: '+JSON.stringify(changed));
  const stamp=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);
    if(e.isDirectory())return walk(f);
    assert.ok(e.isFile(),'unexpected dist entry type: '+f);
    return e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
  });
  const files=walk(dist);
  assert.equal(files.length,651);
  assert.equal(sha(JSON.stringify(files)),distDigest);
  assert.equal(sha(fs.readFileSync(path.join(dist,'index.html'))),indexDigest);
  assert.equal(stamp.source,lock);
  assert.equal(stamp.runId,buildRun);
  assert.equal(stamp.sourceTree,tree);
  assert.equal(stamp.base,'/PhysForge/');
  assert.equal(stamp.visibleRepo,'riyuewuxing/PhysForge');
  assert.equal(stamp.distFiles,files.length);
  assert.equal(stamp.lockfileSha256,sha(fs.readFileSync('pnpm-lock.yaml')));
  assert.equal(stamp.distSha256,distDigest);
  assert.equal(stamp.indexSha256,indexDigest);
  assert.ok(fs.readFileSync(path.join(dist,'index.html'),'utf8').includes('/PhysForge/assets/'),'wrong Pages base');
  const bundle=process.env.PHYSFORGE_CL5_EXACT_ZIP;
  assert.ok(bundle&&fs.existsSync(bundle),'pinned API archive was not downloaded');
  assert.equal(sha(fs.readFileSync(bundle)),zipDigest);
  report.build={producerRun:buildRun,artifact:buildArtifact,source:lock,tree,zipDigest,
    manifestDigest:distDigest,indexDigest,entries:files.length,stamp,changed};
  writeReport();
}
async function configurePage(tag,row,{video=false,offline=false}={}){
  const [width,height,deviceScaleFactor,theme]=desks[tag];
  const opts={viewport:{width,height},deviceScaleFactor,locale:'zh-CN',offline,
    acceptDownloads:true,serviceWorkers:'block'};
  if(video)opts.recordVideo={dir:name('video-raw'),size:{width:1280,height:720}};
  const context=await browser.newContext(opts), page=await context.newPage();
  row.env={width,height,deviceScaleFactor,theme,offline};
  row.pageErrors=[];row.outsideRequests=[];row.shots=[];row.diagnostics=[];row.actions={};
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>row.pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.outsideRequests.push(r.url());});
  await page.addInitScript(()=>{
    // Observe actual Canvas2D text/geometry call counts where the page has no
    // glyph instrumentation. Canvas methods keep their original receivers/args.
    let seq=0, current=null;
    const C=CanvasRenderingContext2D.prototype;
    const update=(ctx,key,args)=>{
      if(!['simulation-canvas','sf-canvas'].includes(ctx.canvas?.dataset?.testid))return;
      const [x,y,w,h]=args, transform=key==='fillRect'?ctx.getTransform():null;
      const backgrounds=key==='clearRect'||(key==='fillRect'&&x===0&&y===0&&w>0&&h>0
        &&Math.abs(w*transform.a-ctx.canvas.width)<=2&&Math.abs(h*transform.d-ctx.canvas.height)<=2);
      // The candidate paints an opaque full-canvas background rather than
      // clearRect in both hosts; this is just a per-paint observation boundary.
      if(backgrounds){
        current={seq:++seq,text:[],stats:{}};window.pfCl5Paint=current;
      }
      if(!current)return;
      current.stats[key]=(current.stats[key]??0)+1;
      if(key==='fillText'&&current.text.length<64){
        const [value,x,y]=args, m=ctx.measureText(String(value)), tr=ctx.getTransform();
        const w=m.width, right=m.actualBoundingBoxRight, left=m.actualBoundingBoxLeft;
        current.text.push({value:String(value),x,y,font:ctx.font,color:String(ctx.fillStyle),
          box:[x-left,y-m.actualBoundingBoxAscent,x+right,y+m.actualBoundingBoxDescent],
          width:w,backingScale:[tr.a,tr.d],align:ctx.textAlign});
      }
    };
    for(const key of ['clearRect','fillText','arc','lineTo','stroke','strokeRect','fillRect','fill']){
      const fn=C[key];
      C[key]=function(...args){const ret=fn.apply(this,args);update(this,key,args);return ret;};
    }
  });
  return {page,context,theme,video:page.video()};
}
async function shot(page,row,tail,locator){
  const file=row.key+'-'+tail+'.png';
  const target=locator??page;
  const b=await target.screenshot({path:name(file),timeout:16000,animations:'disabled'});
  assert.equal(b.subarray(1,4).toString(),'PNG');
  const width=b.readUInt32BE(16),height=b.readUInt32BE(20);
  if(!locator)assert.deepEqual([width,height],[row.env.width*row.env.deviceScaleFactor,row.env.height*row.env.deviceScaleFactor]);
  const item={file,sha256:sha(b),width,height};
  row.shots.push(item);
  return item;
}
async function saveVideo(ctx,row){
  if(!ctx.video)return;
  const file=row.key+'.webm';
  await ctx.video.saveAs(name(file));
  const bytes=fs.readFileSync(name(file));
  assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3','not recorded WebM');
  row.video={file,sha256:sha(bytes),bytes:bytes.length,
    capture:'Chromium Playwright recorder; untrimmed scene interaction; physical clock in trace'};
}
async function openMenu(page){
  if(!await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
}
async function closeMenu(page){
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
}
async function ensurePanel(page){
  const select=page.getByTestId('preset-select');
  if(!await select.isVisible()){
    await openMenu(page);
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
  await select.waitFor({state:'visible'});
  return select;
}
async function choosePreset(page,row,preset){
  const select=await ensurePanel(page);
  const actual=await select.locator('option[value]:not([value=""])').evaluateAll(e=>e.map(o=>o.value));
  assert.deepEqual([...actual].sort(),[...options].sort(),'actual stock preset inventory changed');
  await select.selectOption(preset);
  assert.equal(await select.inputValue(),preset);
  if(row.env.width<900)await page.getByTestId('btn-close-parameter-panel').click();
  await closeMenu(page);
}
async function loadOnline(ctx,row,preset){
  const {page,theme}=ctx;
  const u=new URL('/PhysForge/',origin);u.searchParams.set('model',id);u.searchParams.set('preset',preset);
  await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:17000});
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,id);
  if(await page.locator('html').getAttribute('data-theme')!==theme){
    await openMenu(page);await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    await closeMenu(page);
  }
  assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
  await choosePreset(page,row,preset);
  await settle(page);
}
const wait3=page=>page.waitForFunction(c=>{
  const n=document.querySelector('[data-testid="three-stage-container"]'),d=n?.dataset;
  if(!d||d.morphT!=='0'||!n.querySelector('canvas'))return false;
  return c==='E10'?!!d.magneticRendered:!!d.b1RenderPrimary;
},code,{timeout:11000});
async function ensure3(page,fullscreen){
  const toggle=page.getByTestId(fullscreen?'btn-view-3d-fullscreen':'btn-view-3d');
  if(!fullscreen){
    // 3D-native E10 should already be mounted. B1 uses its actual fullscreen control.
    await wait3(page);
    return;
  }
  await toggle.waitFor({state:'visible'});
  if((await toggle.innerText()).includes('3D 空间'))await toggle.click();
  await wait3(page);
}
async function snapshot(page){
  return stage(page).evaluate((e,c)=>{
    const d=e.dataset;
    return c==='E10'
      ?{t:JSON.parse(d.magneticRendered).t,physics:JSON.parse(d.magneticRendered),
        auto:d.e10AutoFit,morph:Number(d.morphT),lines:Number(d.fieldLineCount),objects:Number(d.conductorCount),
        arrowDirection:Number(d.currentArrowDirection),arrows:[d.renderedVelocityArrow,d.renderedFieldArrow,d.renderedForceArrow],
        solenoid:JSON.parse(d.e10SolenoidBounds||'null'),wire:JSON.parse(d.e10WireBounds||'null'),
        particle:JSON.parse(d.e10ParticleProjection||'null')}
      :{t:Number(d.b1RenderTime),physics:{mode:d.b1RenderMode,primary:JSON.parse(d.b1RenderPrimary),exits:JSON.parse(d.b1RenderExits||'[]')},
        auto:d.b1AutoFit,morph:Number(d.morphT),count:Number(d.b1RenderCount),
        bounds:JSON.parse(d.b1ScreenBounds||'null')};
  },code);
}
async function geometry(page,row,phase,is3){
  const data=await page.evaluate(is3=>{
    const el=document.querySelector(is3?'[data-testid="three-stage-container"]':'[data-testid="simulation-canvas"]');
    if(!el)return null;
    const c=is3?el.querySelector('canvas'):el;
    const box=n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,w:r.width,h:r.height};};
    const shown=n=>{const b=box(n),s=getComputedStyle(n);return b.w>0&&b.h>0&&s.display!=='none'&&s.visibility!=='hidden';};
    const obstacles=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','e10-legend-stack','three-vector-legend','e10-focus-legend','three-axis-widget','b1-field-caption'];
    const panels=obstacles.flatMap(key=>{const n=document.querySelector('[data-testid="'+key+'"]');return n&&shown(n)?[{key,box:box(n),font:parseFloat(getComputedStyle(n).fontSize),text:n.textContent?.trim().slice(0,180)}]:[];});
    const labels=[...el.querySelectorAll('.pf-3d-label')].filter(shown).map(n=>({text:n.textContent,box:box(n),font:parseFloat(getComputedStyle(n).fontSize)}));
    let gl=null;
    if(is3&&c){const g=c.getContext('webgl2');if(g){
      const debug=g.getExtension('WEBGL_debug_renderer_info');
      gl={renderer:g.getParameter(debug?.UNMASKED_RENDERER_WEBGL??g.RENDERER),version:g.getParameter(g.VERSION),
        drawingBuffer:[g.drawingBufferWidth,g.drawingBufferHeight],lost:g.isContextLost()};
    }}
    const d=el.dataset;
    const title=document.querySelector('[data-testid="fullscreen-title"]')?.firstElementChild;
    return {box:box(el),backing:[c?.width,c?.height],gl,labels,panels,
      title:title?{visible:title.clientWidth,actual:title.scrollWidth}:null,
      flat:!is3?{t:Number(d.b1Time),callouts:JSON.parse(d.b1EventCallouts||'null'),viewport:JSON.parse(d.b1Viewport||'null'),paint:window.pfCl5Paint}:null};
  },is3);
  assert.ok(data&&data.box.w>0&&data.box.h>0&&data.backing.every(v=>v>0),'actual painted lane absent');
  if(is3)assert.ok(data.gl&&!data.gl.lost&&data.gl.drawingBuffer.every(v=>v>0),'WebGL2 unavailable on actual stage canvas');
  else assert.ok(data.flat.paint?.stats.stroke>0,'actual 2D draw calls unavailable');
  const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
  const contain=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
  const diag=[];
  if(data.title&&data.title.actual>data.title.visible+1)diag.push('title ellipsis: '+data.title.actual+' > '+data.title.visible);
  for(const [idx,l] of data.labels.entries()){
    if(!contain(l.box,data.box))diag.push('clipped 3D label '+l.text);
    for(const o of data.labels.slice(0,idx))if(overlap(l.box,o.box))diag.push('3D label overlap '+l.text+' / '+o.text);
    const obstruction=data.panels.filter(p=>overlap(l.box,p.box)).map(p=>p.key);
    if(obstruction.length)diag.push('3D ink vs overlay: '+l.text+' / '+obstruction.join(','));
  }
  if(!is3&&code==='B1'&&data.flat.callouts){
    const calls=data.flat.callouts.callouts??[];
    for(const [index,item] of calls.entries()){
      if(item.trackHits)diag.push('event label hits trace: '+item.text);
      if(calls.slice(0,index).some(o=>overlap(o.box,item.box)))diag.push('event labels overlap: '+item.text);
      const b=item.box,r=data.box,a={left:b.left+r.left,right:b.right+r.left,top:b.top+r.top,bottom:b.bottom+r.top};
      if(!contain(a,r))diag.push('event caption falls off stage: '+item.text);
      for(const p of data.panels)if(overlap(a,p.box))diag.push('event label vs '+p.key+': '+item.text);
    }
  }
  data.diagnostics=diag;
  row.diagnostics.push(...diag.map(x=>phase+': '+x));row.geometry??={};row.geometry[phase]=data;
}

async function formula(page,row,full){
  const host=page.getByTestId(full?'fullscreen-formula':'right-control-panel');
  const item=host.locator('.katex-html').first();
  await item.waitFor({state:'attached'});
  const result=await host.evaluate(root=>{
    const boxes=[...root.querySelectorAll('.katex')].filter(n=>n.getBoundingClientRect().width>0);
    const tail=boxes.at(-1);if(!tail)return null;
    const scroll=[];
    for(let node=tail.parentElement;node&&node!==root.parentElement;node=node.parentElement){
      const x=getComputedStyle(node),y=/auto|scroll/.test(x.overflowY),xx=/auto|scroll/.test(x.overflowX);
      if(y||xx)scroll.push({node,y,xx,t:node.scrollTop,l:node.scrollLeft});
    }
    const box=n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom};};
    const ss=()=>scroll.map(({node,y,xx})=>({y,xx,t:node.scrollTop,l:node.scrollLeft,
      sh:node.scrollHeight,ch:node.clientHeight,sw:node.scrollWidth,cw:node.clientWidth,box:box(node)}));
    const initial=ss();
    tail.scrollIntoView({block:'nearest',inline:'nearest'});
    const final=ss(),ink=box(tail.querySelector('.katex-html')??tail),errors=root.querySelectorAll('.katex-error').length;
    const maths=boxes.map(n=>({annotation:n.querySelector('annotation')?.textContent||null,
      ink:n.querySelector('.katex-html')?.textContent||'',font:parseFloat(getComputedStyle(n).fontSize)}));
    for(const {node,t,l} of scroll){node.scrollTop=t;node.scrollLeft=l;}
    return {maths,root:box(root),ink,errors,initial,final};
  });
  assert.ok(result?.maths.length>0&&result.maths.every(m=>m.annotation?.trim()&&m.ink.trim()),'KaTeX maths missing rendered annotations or ink');
  assert.equal(result.errors,0,'KaTeX renderer error');
  const tailClip=result.final.filter(s=>(s.y&&(result.ink.bottom>s.box.bottom+1||result.ink.top<s.box.top-1))||
    (s.xx&&(result.ink.right>s.box.right+1||result.ink.left<s.box.left-1)));
  if(tailClip.length)row.diagnostics.push((full?'direct':'studio')+' formula tail clipped within '+tailClip.length+' scroller(s)');
  return {...result,tailClip};
}
async function flatReady(page){
  const flat=page.getByTestId('simulation-canvas');
  await flat.waitFor({state:'visible',timeout:11000});
  await page.waitForFunction(()=>!!window.pfCl5Paint?.stats.stroke);
  await settle(page);
  return flat;
}
async function enterDirect(page){
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
  await settle(page);
}
async function stopAndRead(page){
  await rafSettle(page);
  return snapshot(page);
}
async function waitTime(page,t){
  await page.waitForFunction(([code,t])=>{
    const d=document.querySelector('[data-testid="three-stage-container"]')?.dataset;
    const value=code==='E10'?(d?.magneticRendered?JSON.parse(d.magneticRendered).t:null):Number(d?.b1RenderTime);
    return Number.isFinite(value)&&value>=t;
  },[code,t],{timeout:23000});
}
function checkStockInitial(s,e){
  assert.equal(s.t,0);
  if(code==='E10'){
    assert.equal(s.physics.geometryType,e[1]);
    assert.equal(s.objects,e[3]);
    assert.equal(s.physics.currentI,e[4]);
    assert.equal(s.arrowDirection,e[5]);
    assert.equal(s.physics.fieldDefined,true);
    assert.equal(s.arrows[0],'true','velocity glyph absent at nonzero speed');
    const zero=e[0]==='uniform-zero-field', parallel=e[0]==='uniform-parallel-only';
    assert.equal(s.arrows[1],String(!zero));
    assert.equal(s.arrows[2],String(!zero&&!parallel));
    assert.equal(s.lines===0,zero,'zero field did not match native field line absence');
    if(e[0]==='uniform-negative-charge')assert.ok(s.physics.qOverM<0&&s.physics.B.z>0&&s.physics.a.y>0);
    if(e[0]==='uniform-negative-field')assert.ok(s.physics.qOverM>0&&s.physics.B.z<0&&s.physics.a.y>0);
  }else{
    assert.equal(s.physics.mode,e[1]);
    assert.equal(s.physics.primary.t,0);
    assert.equal(s.physics.exits.length,0);
    assert.ok(s.bounds?.visible,'actual 3D boundary/particle bounds unavailable');
  }
}
async function startTrace(page){
  await page.evaluate(c=>{
    cancelAnimationFrame(window.pfCl5TraceId);window.pfCl5Trace=[];
    const loop=()=>{
      const d=document.querySelector('[data-testid="three-stage-container"]')?.dataset;
      const trace=window.pfCl5Trace;
      if(d?.magneticRendered&&c==='E10'){
        const state=JSON.parse(d.magneticRendered);
        if(state.t>(trace.at(-1)?.t??-1))trace.push({t:state.t,state,particle:JSON.parse(d.e10ParticleProjection||'null'),ms:performance.now()});
      }
      if(d?.b1RenderPrimary&&c==='B1'){
        const t=Number(d.b1RenderTime);
        if(t>(trace.at(-1)?.t??-1))trace.push({t,state:JSON.parse(d.b1RenderPrimary),exits:JSON.parse(d.b1RenderExits||'[]'),
          bounds:JSON.parse(d.b1ScreenBounds||'null'),ms:performance.now()});
      }
      if(trace.length<1000)window.pfCl5TraceId=requestAnimationFrame(loop);
    };
    loop();
  },code);
}
async function finishTrace(page,row,initial,late,e){
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfCl5TraceId);return window.pfCl5Trace});
  assert.ok(trace.length>=Math.max(8,Math.floor(e[2]*12)),e[0]+' insufficient distinct actual rendered times: '+trace.length);
  assert.equal(trace[0].t,initial.t);
  approx(trace.at(-1).t,late.t,1e-8,'trace not synchronized to actual paused final frame');
  let maxStep=0,maxResidual=0,events=[],previous=initial.physics.exits?.length??0;
  const anchors=[];
  for(const [i,p] of trace.entries()){
    if(i){assert.ok(p.t>trace[i-1].t);maxStep=Math.max(maxStep,p.t-trace[i-1].t);}
    assert.ok(xyz(p.state.position).every(Number.isFinite)&&xyz(p.state.velocity).every(Number.isFinite),'nonfinite painted geometry');
    if(code==='E10'){
      if(p.state.fieldDefined){
        const {velocity:v,a,B}=p.state,dot=v.x*a.x+v.y*a.y+v.z*a.z;
        const residual=Math.abs(dot);
        approx(magnitude(v),magnitude(initial.physics.velocity),2e-7,'nonconservation in stock magnetic view');
        approx(residual,0,1e-7,'perpendicularity in stock magnetic view');
        maxResidual=Math.max(maxResidual,residual);
        if(e[0]==='uniform-zero-field'||e[0]==='uniform-parallel-only')approx(magnitude(a),0,1e-10,'field-free or parallel acceleration');
        if(e[1]==='uniform-helix')approx(B.z,initial.physics.B.z,1e-12,'uniform B value changed');
      }else{
        row.diagnostics.push('rendered model domain undefined at t='+p.t);
      }
      if(p.particle?.visible)anchors.push([p.particle.x,p.particle.y]);
    }else{
      approx(p.state.t,p.t,1e-9,'displayed simulation and sample clocks disagree');
      const before=initial.physics.primary;
      const residual=e[1]==='crossed-eb'
        ?.5*(magnitude(p.state.velocity)**2-magnitude(before.velocity)**2)-3*(p.state.position.y-before.position.y)
        :.5*(magnitude(p.state.velocity)**2-magnitude(before.velocity)**2);
      approx(residual,0,3e-6,'classroom work/kinetic energy relation in actual rendered state');
      maxResidual=Math.max(maxResidual,Math.abs(residual));
      assert.ok(p.exits.length>=previous,'disappearing real event anchors');
      if(p.exits.length>previous){
        for(const point of p.exits.slice(previous)){
          const err=e[1]==='circular'?Math.abs(Math.hypot(point.x,point.y)-1.2):e[1]==='half-space'?Math.abs(point.x)
            :Math.min(Math.abs(point.x),Math.abs(point.x-1.5),Math.abs(Math.abs(point.y)-1.2));
          approx(err,0,3e-6,'actual exit pin is not on textbook field boundary');
        }
        events.push({before:trace[i-1]?.t,after:p.t,from:previous,to:p.exits.length});
        previous=p.exits.length;
      }
    }
  }
  if(code==='B1')assert.equal(late.physics.exits.length,e[3],'stock event count in rendered 3D');
  if(maxStep>.12)row.diagnostics.push('rendered model-time sampling gap >.12 s: '+maxStep);
  if(code==='E10'&&anchors.length<2)row.diagnostics.push('fewer than two visible actual marker projections');
  row.trace={samples:trace.length,from:trace[0].t,until:trace.at(-1).t,maxStep,maxResidual,events,projectedAnchorCount:anchors.length,trace};
}
async function axisRead(page){
  return stage(page).locator('[data-magnetic-axis-widget]').getAttribute('data-axis-orientation');
}
async function manual3(page,row,paused){
  const before=await axisRead(page),canvas=stage(page).locator('canvas');
  assert.ok(before,'native orientation missing');
  const b=await canvas.boundingBox();
  assert.ok(b&&b.width>300&&b.height>200);
  // Discover a native interactive renderer area, not glass UI on top.
  const point=await canvas.evaluate(c=>{
    const r=c.getBoundingClientRect();
    for(const y of [.44,.52,.37])for(const x of [.45,.37,.5,.3]){
      const px=r.x+r.width*x,py=r.y+r.height*y;
      if(document.elementFromPoint(px,py)===c)return {x:px,y:py};
    }return null;
  });
  assert.ok(point,'no hit-testable 3D canvas centre');
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();await page.mouse.move(point.x+71,point.y+44,{steps:9});await page.mouse.up();
  await page.waitForFunction(before=>{
    const a=document.querySelector('[data-magnetic-axis-widget]');return !!a&&a.getAttribute('data-axis-orientation')!==before;
  },before);
  await rafSettle(page);
  const manual=await snapshot(page);
  pure(paused,manual);
  assert.equal(manual.auto,'false','manual OrbitControls drag did not take ownership');
  row.actions.manualOrbit={before,after:await axisRead(page),samePhysicalState:true};
  await shot(page,row,'manual-orbit');
}
async function layerAndParam(page,row,entry){
  const check=code==='E10'?'3D Biot-Savart 空间磁感线':'磁场边界与磁感线符号';
  await ensurePanel(page);
  const toggle=page.getByRole('checkbox',{name:check,exact:true});
  if(!await toggle.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
  assert.ok(await toggle.isChecked(),'initial field layer is not enabled');
  const canvas=page.getByTestId('simulation-canvas');
  const before=code==='E10'?await snapshot(page):await canvas.evaluate(()=>window.pfCl5Paint);
  await toggle.uncheck();
  if(code==='E10')await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.fieldLineCount==='0');
  else await page.waitForFunction(before=>window.pfCl5Paint?.seq>before&&window.pfCl5Paint?.stats.stroke>0,before.seq);
  await settle(page);
  const hidden=code==='E10'?await snapshot(page):await canvas.evaluate(()=>window.pfCl5Paint);
  if(code==='E10')pure(before,hidden);
  else assert.notDeepEqual(hidden?.stats,before?.stats,'field-region toggle did not change Canvas2D draw calls');
  await toggle.check();
  if(code==='E10')await page.waitForFunction(count=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.fieldLineCount)===count,before.lines);
  else await page.waitForFunction(seq=>window.pfCl5Paint?.seq>seq,hidden.seq);
  await settle(page);
  const restored=code==='E10'?await snapshot(page):await canvas.evaluate(()=>window.pfCl5Paint);
  if(code==='E10')pure(before,restored);
  else assert.deepEqual(restored?.stats,before?.stats,'field-region renderer did not restore');
  row.actions.fieldLayer=code==='E10'?{before:before.lines,hidden:hidden.lines,restored:restored.lines}:{before:before.stats,hidden:hidden.stats,restored:restored.stats};
  const key=code==='E10'?'currentI':'magneticFieldZ', slider=page.getByTestId('param-slider-'+key);
  await slider.waitFor({state:'visible'});
  const b=Number(await slider.inputValue());
  await slider.focus();await slider.press('ArrowRight');
  const a=Number(await slider.inputValue());
  assert.ok(a>b,'real parameter keyboard change was not accepted');
  const label=await page.getByTestId('param-value-'+key).innerText();
  approx(Number.parseFloat(label),a,.005,'displayed parameter out of sync');
  if(code==='E10'){
    await page.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.magneticRendered||'null')?.currentI===v,a);
    assert.equal((await snapshot(page)).t,0);
  }else{
    const beforeText=before.text.map(g=>g.value);
    row.actions.changedB1Paint=await canvas.evaluate(()=>window.pfCl5Paint?.text.map(g=>g.value));
    assert.equal(await canvas.getAttribute('data-b1-time'),'0');
    assert.ok(row.actions.changedB1Paint.length>0&&beforeText.length>0,'missing actual label ink');
  }
  row.actions.parameter={key,before:b,after:a,display:label,physicalTime:0};
  await choosePreset(page,row,entry[0]);
  if(code==='E10')pure(before,await snapshot(page));
}
async function formulaAndFirst(page,row){
  // Phone is tested on direct view for a mandatory formula row and tail; its
  // workbench inspector is intentionally closed after selecting the preset.
  if(row.env.width>=900)row.studioFormula=await formula(page,row,false);
  await enterDirect(page);row.directFormula=await formula(page,row,true);
}
async function matrixRow(tag,e){
  const row={key:tag+'-'+e[0],preset:e[0],status:'INCOMPLETE'};
  const returnOnly=shard==='b1-views'&&process.env.PHYSFORGE_CL5_B1_RETURN_ONLY==='1';
  report.rows.push(row);
  let ctx;
  try{
    const wantsVideo=tag==='hd'&&e===entries[code][code==='E10'?3:3];
    ctx=await configurePage(tag,row,{video:wantsVideo});
    const {page}=ctx;
    await loadOnline(ctx,row,e[0]);
    const oneLayer=tag==='hd'&&e[0]===(code==='E10'?'finite-solenoid-3d':'circle-magnetic-focusing');
    let studio,flat;
    if(code==='E10'){
      await ensure3(page,false);studio=await snapshot(page);checkStockInitial(studio,e);
      if(oneLayer)await layerAndParam(page,row,e);
      if(core(tag)){
        await visible(page,'btn-step').click();
        await waitTime(page,.001);
        const stepped=await stopAndRead(page);
        assert.ok(stepped.t<=.06,'paused single step made a running jump');
        const hold=await stopAndRead(page);
        pure(stepped,hold);
        await visible(page,'btn-reset').click();await rafSettle(page);
        pure(studio,await snapshot(page));
        row.actions.step={before:0,after:stepped.t,reset:0};
      }
    }else{
      flat=await flatReady(page);
      assert.equal(await flat.getAttribute('data-b1-time'),'0');
      if(oneLayer)await layerAndParam(page,row,e);
      if(core(tag)){
        await visible(page,'btn-step').click();
        await page.waitForFunction(()=>Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time)>0);
        const stepped=Number(await flat.getAttribute('data-b1-time'));
        assert.ok(stepped<=.06,'paused step made running jump');
        await rafSettle(page);
        assert.equal(Number(await flat.getAttribute('data-b1-time')),stepped,'paused step kept moving');
        await visible(page,'btn-reset').click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time==='0');
        row.actions.step={before:0,after:stepped,reset:0};
      }
    }
    await geometry(page,row,'studio',code==='E10');if(!returnOnly)await shot(page,row,'studio');
    await formulaAndFirst(page,row);
    if(code==='B1'){await flatReady(page);await geometry(page,row,'direct-flat-initial',false);}
    await ensure3(page,true);
    const initial=await snapshot(page);
    checkStockInitial(initial,e);
    if(studio)pure(studio,initial);
    row.initial=initial;
    await geometry(page,row,'direct-3d-initial',true);if(!returnOnly)await shot(page,row,'direct-3d-initial');
    if(core(tag)){
      const play=visible(page,'btn-play-pause');
      assert.equal(await play.getAttribute('aria-label'),'运行');
      if(code==='E10'&&e[0]==='finite-solenoid-3d'){
        const button=page.getByTestId('e10-frame-domain');
        if(await button.isVisible()){
          await button.click();
          await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10SolenoidBounds||'null')?.mode==='domain');
          const domain=await snapshot(page);
          pure(initial,domain);assert.equal(initial.solenoid.samples,domain.solenoid.samples);
          const bw=o=>o.body.right-o.body.left;
          assert.ok(bw(initial.solenoid)>bw(domain.solenoid)*1.25,'conductor closeup lost its scale separation');
          await shot(page,row,'direct-domain');
          await page.getByTestId('e10-frame-body').click();
          await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10SolenoidBounds||'null')?.mode==='body');
          row.actions.domainBody={body:initial.solenoid,domain:domain.solenoid,unchangedState:true};
        }
      }
      await startTrace(page);
      await play.click();await waitTime(page,e[2]*.42);
      await shot(page,row,'direct-mid');
      await waitTime(page,e[2]);
      if(code==='B1'&&e[3])await page.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid="three-stage-container"]')?.dataset.b1RenderExits||'[]').length===n,e[3],{timeout:18000});
      await play.click();
      const late=await stopAndRead(page);
      assert.ok(late.t>0);pure(late,await stopAndRead(page));
      row.late=late;
      await finishTrace(page,row,initial,late,e);
      await geometry(page,row,'direct-late',true);await shot(page,row,'direct-late');
      if(oneLayer)await manual3(page,row,late);
      if(code==='B1'){
        await page.getByTestId('btn-view-3d-fullscreen').click();
        await flatReady(page);
        await page.waitForFunction(t=>Math.abs(Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time)-t)<1e-8,late.t);
        await geometry(page,row,'flat-late',false);await shot(page,row,'direct-flat-late');
        if(e[3]&&row.geometry['flat-late'].flat.callouts?.pins?.length!==2)row.diagnostics.push('late 2D frame lacks the intended two primary boundary markers');
      }
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await page.getByTestId('btn-fullscreen-speech').waitFor();
      if(code==='E10'){
        await ensure3(page,false);pure(late,await snapshot(page));
      }else{
        flat=await flatReady(page);approx(Number(await flat.getAttribute('data-b1-time')),late.t,1e-8,'leaving direct presentation changed paused clock');
      }
      if(oneLayer){
        const reset=page.getByTestId('btn-reset-view');
        await reset.click();
        if(code==='E10'){
          await page.waitForFunction(()=>document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10AutoFit==='true');
          pure(late,await snapshot(page));
        }else{
          await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1AutoFit==='true');
          approx(Number(await (await flatReady(page)).getAttribute('data-b1-time')),late.t,1e-8,'camera reset changed clock');
        }
        row.actions.manualOrbit.resetRestoredAutomatic=true;
      }
    }else{
      if(code==='B1'){
        // Fullscreen exit alone intentionally preserves the selected view. Use
        // the actual 2D control before testing the reverse morph and exit.
        await page.getByTestId('btn-view-3d-fullscreen').click();
        const reprojected=await flatReady(page);
        assert.equal(await reprojected.getAttribute('data-b1-time'),'0','3D to 2D changed paused state');
        await geometry(page,row,'direct-flat-return',false);
      }
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await page.getByTestId('btn-fullscreen-speech').waitFor();
      if(code==='E10'){await ensure3(page,false);pure(initial,await snapshot(page));}
      else {
        assert.equal(await (await flatReady(page)).getAttribute('data-b1-time'),'0');
        row.actions.returnView={after:'flat workbench',sameTime:true,t:0};
        if(returnOnly)await shot(page,row,'studio-return');
      }
    }
    row.status=row.diagnostics.length?'BROWSER_EXECUTED_WITH_VISUAL_DIAGNOSTICS':'SCOPED_BROWSER_ASSERTIONS_PASS_NOT_SIGNED';
  }catch(e){
    row.status='FAIL';
    row.error=String(e.stack??e);
    if(ctx)try{await shot(ctx.page,row,'failure');}catch(e){row.captureError=String(e);}
  }finally{
    if(ctx){await ctx.context.close();try{await saveVideo(ctx,row);}catch(e){row.status='FAIL';row.videoError=String(e);}}
    if(row.outsideRequests?.length||row.pageErrors?.length)row.status='FAIL';
    console.log('CL5_ROW '+JSON.stringify({key:row.key,status:row.status,shots:row.shots?.length,diag:row.diagnostics,error:row.error?.split('\n')[0],
      outsideRequests:row.outsideRequests,pageErrors:row.pageErrors}));
    writeReport();
  }
}

async function storyRow(tag){
  const row={key:tag+'-authored-story',status:'INCOMPLETE',beats:[]};
  report.rows.push(row);
  let ctx;
  try{
    ctx=await configurePage(tag,row);
    const {page}=ctx;
    await loadOnline(ctx,row,options[code==='E10'?2:0]);
    await enterDirect(page);
    const trigger=page.getByTestId('btn-toggle-story');
    assert.ok(await trigger.isEnabled(),'authored deck unavailable');
    await trigger.click();
    const expected=code==='E10'
      ?[['磁感线具有方向',true,null],['洛伦兹力改变速度方向',true,'理论回旋周期'],
        ['沿磁场方向匀速',true,'轴向位置达到 0.8 m'],['侧视只保留',false,null]]
      :[['改变方向，不改变速率',true,null],['观察磁聚焦',false,null],['回旋半径随速率成比例',false,null]];
    const progress=page.getByTestId('story-progress');
    for(const [idx,[caption,is3,freeze]] of expected.entries()){
      const current=(idx+1)+'/'+expected.length;
      await page.waitForFunction(value=>document.querySelector('[data-testid="story-progress"]')?.textContent.trim()===value,current);
      assert.ok((await page.getByTestId('story-caption').innerText()).includes(caption),'wrong actual Story caption for '+current);
      if(is3)await wait3(page);
      else await flatReady(page);
      const play=visible(page,'btn-play-pause');
      if(freeze){
        await page.getByTestId('story-freeze-badge').waitFor({state:'visible',timeout:24000});
        assert.ok((await page.getByTestId('story-freeze-badge').innerText()).includes(freeze));
        await rafSettle(page);
        const frozen=await snapshot(page);
        pure(frozen,await stopAndRead(page));
        if(idx===1)assert.ok(frozen.t>=Math.PI&&frozen.t<Math.PI+.05,'full theory-period event not captured');
        if(idx===2)assert.ok(frozen.physics.position.z>=.8&&frozen.physics.position.z<.87,'axial position event not captured');
      }else if(is3&&idx===0&&code==='E10'){
        const paused=await snapshot(page);pure(paused,await stopAndRead(page));
      }else if(is3&&code==='B1'){
        await waitTime(page,.12);
      }
      await geometry(page,row,'story-'+(idx+1),is3);
      await shot(page,row,'story-'+(idx+1));
      const rendered=is3?await snapshot(page):await page.getByTestId('simulation-canvas').evaluate(c=>({t:c.dataset.b1Time??null,paint:window.pfCl5Paint}));
      const playback=await play.getAttribute('aria-label');
      row.beats.push({index:await progress.innerText(),caption,expected3D:is3,rendered,playback,freeze:freeze??null});
      if(idx+1<expected.length)await page.getByTestId('btn-story-next').click();
    }
    await trigger.click();
    await page.getByTestId('story-hud').waitFor({state:'hidden'});
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
    row.status=row.diagnostics.length?'STORY_EXECUTED_WITH_VISUAL_DIAGNOSTICS':'SCOPED_STORY_ASSERTIONS_PASS_NOT_SIGNED';
  }catch(e){
    row.status='FAIL';row.error=String(e.stack??e);
    if(ctx)try{await shot(ctx.page,row,'failure');}catch(e){row.captureError=String(e);}
  }finally{
    await ctx?.context.close();
    if(row.outsideRequests?.length||row.pageErrors?.length)row.status='FAIL';
    console.log('CL5_ROW '+JSON.stringify({key:row.key,status:row.status,shots:row.shots?.length,diag:row.diagnostics,error:row.error?.split('\n')[0]}));
    writeReport();
  }
}
async function download(page,testid,file){
  const [dl]=await Promise.all([page.waitForEvent('download'),page.getByTestId(testid).click()]);
  await dl.saveAs(name(file));
  const b=fs.readFileSync(name(file));
  assert.ok(b.length>80,'downloaded artifact is empty');
  return {file,sha256:sha(b),bytes:b.length};
}
async function inspectSvg(page,raw){
  return page.evaluate(raw=>{
    const doc=new DOMParser().parseFromString(raw,'image/svg+xml');
    if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')return {xmlError:true};
    const root=document.importNode(doc.documentElement,true);
    root.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden';document.body.append(root);
    try{
      const v=root.viewBox.baseVal;
      const geometry=[...root.querySelectorAll('path,polyline,line,circle,rect,polygon')].map(e=>[e.localName,e.getAttribute('stroke-dasharray')]);
      const text=[...root.querySelectorAll('text')].map(e=>{const b=e.getBBox();return {ink:e.textContent,x:b.x,y:b.y,w:b.width,h:b.height};});
      return {viewBox:[v.x,v.y,v.width,v.height],title:root.querySelector('title')?.textContent??null,geometry,text};
    }finally{root.remove();}
  },raw);
}
async function actualSvg(page,row,e){
  await page.getByTestId('btn-export-studio').click();
  const preview=page.getByTestId('svg-preview-box');
  await preview.waitFor({state:'visible'});
  const init=await download(page,'btn-download-svg',row.key+'-initial.svg');
  const before=fs.readFileSync(name(init.file),'utf8');
  const first=await inspectSvg(page,before);
  assert.ok(!first.xmlError&&first.viewBox?.slice(2).every(x=>x>0)&&first.geometry.length>2,'invalid SVG geometry');
  await page.getByTestId('btn-close-export-studio').click();
  if(code==='E10'){
    await ensure3(page,false);
    await visible(page,'btn-play-pause').click();await waitTime(page,.35);
    await visible(page,'btn-play-pause').click();await rafSettle(page);
  }else{
    await flatReady(page);
    await visible(page,'btn-play-pause').click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Time)>.65);
    await visible(page,'btn-play-pause').click();await rafSettle(page);
  }
  const current=async()=>{if(code==='E10'){const s=await snapshot(page);return {t:s.t,physics:s.physics};}return Number(await page.getByTestId('simulation-canvas').getAttribute('data-b1-time'));}
  const frozen=await current();
  await page.getByTestId('btn-export-studio').click();await preview.waitFor({state:'visible'});
  const final=await download(page,'btn-download-svg',row.key+'-paused.svg');
  const raw=fs.readFileSync(name(final.file),'utf8'), measured=await inspectSvg(page,raw);
  assert.ok(!measured.xmlError&&measured.geometry.length>2&&measured.text.every(g=>Number.isFinite(g.w)));
  for(const s of [before,raw])assert.ok(!/NaN|Infinity|<script\b/i.test(s),'invalid SVG numeric ink or script');
  assert.notEqual(final.sha256,init.sha256,'paused export identical to initial bytes');
  await shot(page,row,'svg-preview',preview);
  await page.getByTestId('tab-export-media').click();
  const json=await download(page,'btn-export-preset-json',row.key+'-authored-scene.json');
  const scene=JSON.parse(fs.readFileSync(name(json.file),'utf8'));
  assert.equal(scene.modelId,id);
  await page.getByTestId('btn-close-export-studio').click();await rafSettle(page);
  assert.deepEqual(await current(),frozen,'export changed physical time or geometry');
  row.svg={init:{...init,...first},paused:{...final,...measured},pausedT:code==='E10'?frozen.t:frozen};
  row.scene={...json,model:scene.modelId,scope:'authored scene parameters; not a motion recording'};
}
async function actualOffline(page,row,e){
  const file=row.key+'.html',output=name(file);
  assert.ok(fs.existsSync(output),'single-file exporter did not produce expected plate for '+row.key);
  const b=fs.readFileSync(output);
  assert.ok(b.length>10000&&b.toString('utf8',0,120).toLowerCase().includes('<!doctype'));
  row.html={file,sha256:sha(b),bytes:b.length,source:lock,method:'single-file exporter from CL5 audit-only descendant; tracked runtime unchanged'};
  await page.goto(pathToFileURL(output).href,{waitUntil:'domcontentloaded',timeout:17000});
  const shell=page.getByTestId('singlefile-shell'),cv=page.getByTestId('sf-canvas'),clock=page.getByTestId('sf-summary-clock');
  await shell.waitFor({state:'visible'});assert.equal(await shell.getAttribute('data-model-id'),id);
  await cv.waitFor({state:'visible'});
  const time=async()=>Number(await clock.getAttribute('data-sample-time'));
  const wait=async t=>page.waitForFunction(t=>Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)>=t,t);
  await page.waitForFunction(()=>window.pfCl5Paint?.stats.stroke>0);
  const read=()=>cv.evaluate(c=>({paint:window.pfCl5Paint,magnetic:JSON.parse(c.dataset.magneticRendered||'null')}));
  const init=await read();assert.equal(await time(),0);
  if(code==='E10')assert.equal(init.magnetic.geometryType,e[1]);
  const open=page.getByTestId('sf-toggle-parameters');
  if(await open.getAttribute('aria-expanded')==='false')await open.click();
  assert.equal(await page.locator('[data-preset-id="'+e[0]+'"]').getAttribute('aria-pressed'),'true');
  assert.ok(await page.getByTestId('sf-parameter-panel').locator('.katex-html').count()>0,'missing offline formula markup');
  const param=page.getByTestId('sf-param-'+(code==='E10'?(e[1]==='uniform-helix'?'uniformBz':'currentI'):'magneticFieldZ'));
  await param.waitFor({state:'visible'});
  const v=Number(await param.inputValue());await param.focus();await param.press('ArrowRight');
  const n=Number(await param.inputValue());assert.ok(n>v,'offline slider did not move');
  if(code==='E10'){
    const key=e[1]==='uniform-helix'?'uniformBz':'currentI';
    await page.waitForFunction(([key,value])=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.magneticRendered||'null')?.[key]===value,[key,n]);
  }
  await page.locator('[data-preset-id="'+e[0]+'"]').click();assert.equal(await time(),0);
  assert.equal(Number(await param.inputValue()),v,'offline preset did not restore the parameter');
  if(await open.getAttribute('aria-expanded')==='true')await open.click();
  await settle(page);await shot(page,row,'file-initial');
  const play=page.getByTestId('sf-play-pause');
  assert.equal(await play.innerText(),'运行');
  await play.click();await wait(.30);await play.click();await rafSettle(page);
  const paused=await time(),late=await read();
  assert.ok(paused>=.30&&late.paint?.stats.stroke>0);
  await rafSettle(page);approx(await time(),paused,1e-10,'offline pause changed time');
  await shot(page,row,'file-paused');
  await page.getByRole('button',{name:'单步',exact:true}).click();await wait(paused+1e-4);
  const stepped=await time();assert.ok(stepped-paused<.06);
  await page.getByRole('button',{name:'复位',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime==='0');
  assert.equal(await time(),0);
  row.file={origin:new URL(page.url()).protocol,initial:0,paused,stepped,reset:0,parameter:{initial:v,changed:n,restored:v},init,late};
}
async function nativeRow(e){
  const row={key:e[0],preset:e[0],status:'INCOMPLETE',parts:{}};
  report.rows.push(row);
  const phases=code==='E10'&&process.env.PHYSFORGE_CL5_E10_FILE_ONLY==='1'?['file']:['svg','file'];
  row.nativeCoverage=phases;
  for(const phase of phases){
    const p={key:e[0],status:'INCOMPLETE'};row.parts[phase]=p;
    let ctx;
    try{
      ctx=await configurePage(phase==='svg'?'hd':'small',p,{offline:phase==='file'});
      if(phase==='svg'){await loadOnline(ctx,p,e[0]);await actualSvg(ctx.page,p,e);}
      else await actualOffline(ctx.page,p,e);
      p.status='SCOPED_NATIVE_ASSERTIONS_PASS_NOT_SIGNED';
    }catch(e){
      p.status='FAIL';p.error=String(e.stack??e);
      if(ctx)try{await shot(ctx.page,p,phase+'-failure');}catch(e){p.captureError=String(e);}
    }finally{
      await ctx?.context.close();
      if(p.outsideRequests?.length||p.pageErrors?.length)p.status='FAIL';
      console.log('CL5_ROW '+JSON.stringify({key:p.key,phase,status:p.status,shots:p.shots?.length,error:p.error?.split('\n')[0],
        svg:[p.svg?.init?.sha256,p.svg?.paused?.sha256],html:p.html?.sha256,
        errors:p.pageErrors,outside:p.outsideRequests}));
      writeReport();
    }
  }
  row.status=Object.values(row.parts).some(p=>p.status==='FAIL')?'FAIL':'SCOPED_NATIVE_ASSERTIONS_PASS_NOT_SIGNED';
  writeReport();
}

try{
  verifyInput();
  ({server,origin}=await startDistServer());
  browser=await launchBrowser();
  report.browser=browser.version();
  report.runner={os:process.platform,image:process.env.ImageOS??null,node:process.version};
  if(cfg.matrix)for(const [tag,indexes] of cfg.matrix)for(const idx of indexes)await matrixRow(tag,entries[code][idx]);
  if(cfg.story)for(const tag of ['hd','phone','paper'])await storyRow(tag);
  if(cfg.native)for(const idx of cfg.native)await nativeRow(entries[code][idx]);
  const expected=cfg.matrix?cfg.matrix.reduce((v,x)=>v+x[1].length,0):cfg.story?3:cfg.native.length;
  assert.equal(report.rows.length,expected,'incomplete assigned audit row count');
  if(report.rows.some(r=>r.status==='FAIL'))throw new Error('one or more browser rows failed; see report.json');
  report.status=report.rows.some(r=>r.diagnostics?.length)?'EXECUTED_WITH_OPEN_VISUAL_DIAGNOSTICS':'SCOPED_BROWSER_ASSERTIONS_PASS_NOT_SIGNED';
}catch(e){report.status='FAIL';report.errors.push(String(e.stack??e));process.exitCode=1;}
finally{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  // Per-file hash inventory includes the real downloaded/recorded bytes and
  // the final JSON, independent of the archive's Action service digest.
  writeReport();
  const scan=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(d=>{
    const f=path.join(dir,d.name);if(d.isDirectory())return d.name==='video-raw'?[]:scan(f);
    return d.name==='SHA256SUMS'?[]:[sha(fs.readFileSync(f))+'  '+path.relative(out,f)];
  });
  fs.writeFileSync(name('SHA256SUMS'),scan(out).join('\n')+'\n');
  console.log('CL5_SUMMARY '+JSON.stringify({product:lock,source:head,run:process.env.GITHUB_RUN_ID,shard,status:report.status,
    rows:report.rows.length,failed:report.rows.filter(r=>r.status==='FAIL').map(r=>r.key),errors:report.errors.map(x=>x.split('\n').slice(0,8).join('\n')),
    reportSha256:sha(fs.readFileSync(name('report.json'))),manifestSha256:sha(fs.readFileSync(name('SHA256SUMS')))}));
}
