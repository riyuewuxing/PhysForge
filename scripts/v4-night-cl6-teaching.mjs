import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Closed allowlist. Never discover, reset to, open Story for, or export a bundled
// standalone from the mixed-mode civilian teaching model.
const CASES={
  B5:{id:'builder-custom-ode-lab',data:'odeRendered',control:'initialPos',cases:[
    ['harmonic-undamped','harmonic-custom',1.62],['nonlinear-duffing-expr','custom-expr',4.70],
    ['kepler-elliptical-orbit','kepler-2d',3.0],['lagrangian-driven-pendulum','lagrangian-pendulum',4.35]
  ],representative:'nonlinear-duffing-expr'},
  C02:{id:'comp-chaos-normal-coriolis',data:'advancedMechanicsRendered',cases:[
    ['chaos-double-pendulum','double-pendulum',7.5,'theta1Deg'],
    ['coupled-normal-modes-beat','normal-modes',3.70,'springKw'],
    ['coriolis-rotating-disk','coriolis-disk',5.28,'diskOmegaRadps']
  ],representative:'coriolis-rotating-disk'},
  C03:{id:'comp-relativity-quantum-tunneling',data:'relativityQuantumRendered',cases:[
    ['tdse-sub-barrier-tunneling','tdse-tunneling',18,'waveMomentumK0'],
    ['tdse-double-barrier-resonance','tdse-tunneling',18,'waveMomentumK0'],
    ['minkowski-lorentz-twins','minkowski-relativity',0,'lorentzBeta']
  ],representative:'tdse-double-barrier-resonance'},
  CIV:{id:'stse-em-launch-regen-brake',data:'regenRendered',control:'v0Mps',cases:[
    ['ev-pure-em-regen-brake','regen-brake',8],['ev-blended-regen-mech','regen-brake',7.45]
  ],representative:'ev-blended-regen-mech'}
};
const S=process.argv[2];
assert.ok(Object.hasOwn(CASES,S),'one known CL6 scope is required');
const M=CASES[S],product='453365a4279b215a0aac2802737f8b9ba1d49522',
  tree='c2bab72df4534813d8b895f149c7de039f3c5151',
  distHash='d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee',
  indexHash='ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9';
const root='apps/web/dist',out='artifacts/v4-night-cl6-'+S;
fs.mkdirSync(out,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const shots={},rows=[],extras=[],issues=[];
const priorPath=process.env.CL6_PRIOR_DIR;
assert.ok(priorPath,'must reuse the already observed web/offline/print evidence');
const priorDigests={
  B5:'060fe98da51a2ac79c7db6db261d683be888734b09861db42a11f29e27cea90a',
  C02:'246837053744193525d8f97631fe0b4bcfa5f8631b05d2cbf6cb1b2bd80b8939',
  C03:'adc2942f16a05bd9059575945cf40156820a88023384be449807c6bf287fa4d3',
  CIV:'d14d94b01988da478e47e951f90e9ff2156872e782eae364726a2e85d350af24'
};
const priorArtifacts={B5:15940827818,C02:15940827863,C03:15941101589,CIV:15940388200};
const priorBytes=fs.readFileSync(path.join(priorPath,'report.json'));
assert.equal(hash(priorBytes),priorDigests[S]);
const prior=JSON.parse(priorBytes),priorVerified={report:priorDigests[S],files:{},story:[],offline:null,rows:[]};
assert.equal(prior.product,product);assert.equal(prior.tree,tree);
assert.equal(prior.harnessSource,'1c7ca29accf95b4f0bccb7376683cfb0730d761a');
assert.equal(prior.scope,S);
const verifyPrior=(name,want)=>{
  assert.equal(name,path.basename(name),'artifact member must be a file basename');
  const b=fs.readFileSync(path.join(priorPath,name));
  const sha=hash(b);assert.equal(sha,want,'prior member SHA mismatch '+name);
  priorVerified.files[name]={sha256:sha,bytes:b.length};
};
for(const [file,proof] of Object.entries(prior.shots))verifyPrior(file,proof.sha256);
for(const r of prior.rows){
  if(r.viewport!=='1920x1080')continue;
  assert.ok(r.control&&r.dynamic&&r.svg,'missing verified prior control/transport/print '+r.preset);
  verifyPrior(r.svg.file,r.svg.sha256);
  if(r.record){
    verifyPrior(r.record.file,r.record.sha256);
    verifyPrior(r.record.trace,r.record.traceSha256);
    if(r.record.pausedEndpoint)verifyPrior(r.record.pausedEndpoint.file,r.record.pausedEndpoint.sha256);
  }
  priorVerified.rows.push({preset:r.preset,control:r.control,dynamic:r.dynamic,record:r.record,svg:r.svg});
}
assert.equal(priorVerified.rows.length,M.cases.length);
if(S!=='CIV'){
  const story=prior.extras.find(e=>e.id==='story'),file=prior.extras.find(e=>e.id==='offline');
  assert.equal(story?.status,'SCOPED_STOCK_DECK_OBSERVED');
  assert.equal(file?.status,'SCOPED_FILE_PLAY_PAUSE_RESET_NO_HTTP');
  assert.equal(story.beats.length,M.cases.length);
  verifyPrior(file.html.file,file.html.sha256);
  priorVerified.story=story.beats.map(b=>({preset:b.preset,photo:b.photo,formula:b.formula?.after}));
  priorVerified.offline=file;
}
journalPrior();
function journalPrior(){
  console.log('CL6_PRIOR '+JSON.stringify({run:47539473835,artifact:priorArtifacts[S],scope:S,files:Object.keys(priorVerified.files).length,
    transport:priorVerified.rows.map(s=>({preset:s.preset,record:s.record?.file,trace:s.record?.trace,svg:s.svg.file})),
    story:priorVerified.story.map(b=>b.preset),offline:priorVerified.offline?.html.file}));
}
const source=git('rev-parse','HEAD'),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,f),hash(fs.readFileSync(f))]];
});
const manifest=walk(root);
assert.equal(build.source,product);
assert.equal(git('rev-parse',product+'^{tree}'),tree);
assert.equal(build.distSha256,distHash);assert.equal(build.indexSha256,indexHash);
assert.equal(manifest.length,651);assert.equal(hash(JSON.stringify(manifest)),distHash);
assert.equal(hash(fs.readFileSync(root+'/index.html')),indexHash);
assert.equal(git('merge-base',product,source),product);
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(f=>
  f==='LUNA_CL6_RUN_STATE.json'||f==='scripts/v4-night-cl6-teaching.mjs'||
  f==='.github/workflows/v4-night-cl6-teaching.yml'||f.startsWith('docs/v4-night-cl6-')
),'same dist cannot evidence modified product files');

const V=[
  ['1024x571',1024,571,1,'chalkboard'],['1280x720',1280,720,1,'chalkboard'],
  ['1920x1080',1920,1080,1,'chalkboard'],['2560x1440',2560,1440,1,'chalkboard'],
  ['3840x2160',3840,2160,1,'chalkboard'],['390x844',390,844,2,'chalkboard'],
  ['projector',1920,1080,1,'projector']
];
const viewSpecs=c=>V.filter(([id])=>['1024x571','1280x720','1920x1080'].includes(id)||
  c[0]===M.representative||(id==='390x844'&&c[0]==='minkowski-lorentz-twins'));
const time=s=>s?.t;
const runButton=(page,stage=false)=>page.getByTestId(stage?'fullscreen-controls':'topbar').getByTestId('btn-play-pause');
const waitPaint=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const current=(page,offline=false)=>page.getByTestId(offline?'sf-canvas':'simulation-canvas').evaluate((c,k)=>JSON.parse(c.dataset[k]??'null'),M.data);
const getView=page=>page.getByTestId('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.referenceLane??'null'));
const close=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' vs '+b);
const journal=(label,x)=>console.log('CL6_'+label+' '+JSON.stringify(x));

function installPaintProbe(){
  const list=new WeakMap(),proto=CanvasRenderingContext2D.prototype;
  window.__nightCL6Paint=list;
  const frame=ctx=>{
    const cv=ctx.canvas,tid=cv.getAttribute?.('data-testid');
    if(tid!=='simulation-canvas'&&tid!=='sf-canvas')return null;
    if(!list.has(cv))list.set(cv,{labels:[],marks:[],traces:[],path:null,cycle:0});
    return list.get(cv);
  };
  const map=(ctx,x,y)=>{
    const m=ctx.getTransform(),c=ctx.canvas;
    // Map backing-buffer device pixels to the wrapper's current CSS space.
    const w=c.clientWidth/c.width,h=c.clientHeight/c.height;
    return {x:(m.a*x+m.c*y+m.e)*w,y:(m.b*x+m.d*y+m.f)*h};
  };
  const wrap=(name,inspect)=>{
    const f=proto[name];
    proto[name]=function(...args){const r=frame(this);if(r)inspect(r,this,args);return f.apply(this,args);};
  };
  const beginFrame=(r,c,[x,y,w,h])=>{
    if(x===0&&y===0&&Math.abs(w-c.canvas.clientWidth)<=2&&Math.abs(h-c.canvas.clientHeight)<=2){
      r.labels=[];r.marks=[];r.traces=[];r.path=null;r.cycle++;
    }
  };
  // This product paints its full-surface background with fillRect, not
  // clearRect. The two dark background passes precede all model paint.
  wrap('fillRect',beginFrame);wrap('clearRect',beginFrame);
  wrap('beginPath',r=>{r.path=null;});
  const point=(r,c,[x,y])=>{
    if(!r.path)r.path={n:0,head:null,tail:null,left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
    const p=map(c,x,y),o=r.path;o.n++;o.head??=p;o.tail=p;
    o.left=Math.min(o.left,p.x);o.right=Math.max(o.right,p.x);o.top=Math.min(o.top,p.y);o.bottom=Math.max(o.bottom,p.y);
  };
  wrap('moveTo',point);wrap('lineTo',point);
  wrap('stroke',(r,c)=>{if(r.path?.n>=2&&r.traces.length<220)r.traces.push({...r.path,color:String(c.strokeStyle),width:c.lineWidth});});
  wrap('arc',(r,c,[x,y,radius])=>{if(r.marks.length<160)r.marks.push({kind:'arc',...map(c,x,y),radius});});
  wrap('strokeRect',(r,c,[x,y,w,h])=>{if(r.marks.length<160)r.marks.push({kind:'rect',...map(c,x+w/2,y+h/2),width:w,height:h});});
  wrap('fillText',(r,c,[str,x,y])=>{
    if(r.labels.length>=220)return;
    const met=c.measureText(String(str)),a=map(c,x-met.actualBoundingBoxLeft,y-met.actualBoundingBoxAscent),
      b=map(c,x+met.actualBoundingBoxRight,y+met.actualBoundingBoxDescent);
    r.labels.push({text:String(str),font:c.font,color:String(c.fillStyle),at:map(c,x,y),
      left:a.x,right:b.x,top:a.y,bottom:b.y});
  });
}
function verifyRegime(s,c){
  assert.ok(s&&Number.isFinite(time(s)),'missing parsed rendered state');
  assert.equal(S==='B5'?s.template:s.mode,c[1],'wrong displayed preset regime');
  if(S==='C03'&&c[2])assert.equal(s.params.potentialShape,c[0].includes('double')?'double-barrier':'single-barrier');
  if(S==='CIV')assert.equal(s.mechBrakeN>0,c[0]==='ev-blended-regen-mech','civilian preset did not resolve');
}
async function ready(page,c,offline=false){
  await page.waitForFunction(({d,k})=>!!document.querySelector('[data-testid="'+k+'"]')?.dataset[d],
    {d:M.data,k:offline?'sf-canvas':'simulation-canvas'});await waitPaint(page);
  const s=await current(page,offline);verifyRegime(s,c);assert.equal(time(s),0);return s;
}
async function photo(page,name){
  const f=name+'.png';
  shots[f]={sha256:hash(await page.screenshot({path:out+'/'+f,timeout:16000})),px:await page.evaluate(()=>[window.innerWidth,window.innerHeight,window.devicePixelRatio])};
  return f;
}
async function shotWithPaint(page,name,c,offline=false){
  await waitPaint(page);
  const data=await page.evaluate(({kind,data})=>{
    const q=id=>document.querySelector('[data-testid="'+id+'"]'),cv=q(kind);
    const rect=e=>e?e.getBoundingClientRect().toJSON():null;
    const p=window.__nightCL6Paint?.get(cv);
    return {dpr:devicePixelRatio,theme:document.documentElement.dataset.theme,
      canvas:rect(cv),buffer:[cv.width,cv.height],capture:p?{labels:p.labels,marks:p.marks,traces:p.traces,cycle:p.cycle}:null,
      lane:JSON.parse(cv.dataset.referenceLane??'null'),ode:JSON.parse(cv.dataset.odeView??'null'),
      render:JSON.parse(cv.dataset[data]??'null'),
      surfaces:Object.fromEntries(['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].map(id=>[id,rect(q(id))]))};
  },{kind:offline?'sf-canvas':'simulation-canvas',data:M.data});
  verifyRegime(data.render,c);assert.ok(data.canvas.width>100&&data.canvas.height>100);
  const p=data.capture;
  assert.ok(p&&p.cycle>0&&p.labels.length>0&&p.traces.length>0,'no real canvas label/trace calls observed');
  const inBox=(m,r)=>r&&m.left<r.right&&m.right>r.left&&m.top<r.bottom&&m.bottom>r.top;
  data.labelFindings=p.labels.filter(x=>x.right>x.left&&x.bottom>x.top).map(x=>{
    const o={left:data.canvas.x+x.left,right:data.canvas.x+x.right,top:data.canvas.y+x.top,bottom:data.canvas.y+x.bottom};
    return {text:x.text,font:x.font,clipped:x.left<-.1||x.top<-.1||x.right>data.canvas.width+.1||x.bottom>data.canvas.height+.1,
      intersects:Object.entries(data.surfaces).filter(([,r])=>inBox(o,r)).map(([k])=>k)};
  }).filter(x=>x.clipped||x.intersects.length);
  if(data.lane){
    const v=data.lane;
    assert.equal(v.model,M.id);assert.ok(v.scale>0);
    const ppm=Math.min(v.width,v.height)*.24*v.scale;
    const project=u=>({x:v.width*.45+v.offsetX+u.x*ppm,y:v.height*.5+v.offsetY-u.y*ppm});
    const s=data.render;
    let anchors=[];
    if(S==='B5'){
      const f=data.ode.ordinateScale;
      assert.ok(f>0&&Number.isFinite(f));if(c[1]==='kepler-2d')assert.equal(f,1);
      const stableText=p.labels.map(x=>x.text);
      const axes=c[1]==='kepler-2d'?['x (m)','y (m)']:c[1]==='lagrangian-pendulum'?['θ (rad)','ω (rad/s)']:['x (m)','v (m/s)'];
      data.axisLabels=axes.map(label=>stableText.find(text=>text.includes(label))??null);
      if(!await page.locator('[data-testid=story-hud]').isVisible())assert.ok(data.axisLabels.every(Boolean),'non-story axis units missing');
      anchors=[{x:c[1]==='lagrangian-pendulum'?s.theta:s.x,y:(c[1]==='kepler-2d'?s.y:c[1]==='lagrangian-pendulum'?s.omega:s.v)/f}];
    }else if(S==='C02'){
      anchors=c[1]==='double-pendulum'?s.bobs:c[1]==='normal-modes'?s.centers:[s.frames.lab,s.frames.rot];
    }else if(S==='C03'&&c[2]===0)anchors=[s.event];
    data.anchorMatches=anchors.map(u=>{
      const a=project(u),dist=m=>Math.hypot(m.x-a.x,m.y-a.y),best=p.marks.reduce((p,c)=>!p||dist(c)<dist(p)?c:p,null);
      const residual=best?dist(best):null;
      return {world:u,pixel:a,matchingPaint:best,distanceCssPx:residual};
    });
    // The ordinary and direct modes use their own actual fit transforms.
    // Record differences rather than reinterpreting other model graphics.
    data.anchorMisses=data.anchorMatches.filter(a=>a.distanceCssPx===null||a.distanceCssPx>2).length;
    if(S==='C03'&&c[2])data.teachingTraces=p.traces.filter(t=>t.n>=500).map(t=>({n:t.n,top:t.top,bottom:t.bottom,color:t.color}));
  }
  data.photo=await photo(page,name);return data;
}
async function formula(page,loc){
  await loc.waitFor({state:'visible'});
  const tags=loc.locator('[data-formula-id]'),n=await tags.count();
  assert.ok(n>0,'expected formula items');
  const before=await tags.evaluateAll(a=>a.map(it=>({id:it.dataset.formulaId,
    tex:[...it.querySelectorAll('annotation[encoding="application/x-tex"]')].map(x=>x.textContent),
    errors:it.querySelectorAll('.katex-error').length,glyphRows:it.querySelectorAll('.katex-html').length})));
  assert.ok(before.every(r=>r.id&&r.errors===0&&r.tex.length>0&&r.glyphRows>=r.tex.length),'not rendered as actual KaTeX');
  const tail=tags.last().locator('.katex-html').last();
  const old=await tail.evaluate(e=>{
    const a=[];
    for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(p.scrollHeight>p.clientHeight+1||p.scrollWidth>p.clientWidth+1)
      a.push([p.scrollLeft,p.scrollTop,p.clientWidth,p.clientHeight,p.scrollWidth,p.scrollHeight]);
    return a;
  });
  await tail.scrollIntoViewIfNeeded();
  await tail.evaluate(e=>{
    for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){
      const c=getComputedStyle(p);
      if(/auto|scroll/.test(c.overflowX)&&p.scrollWidth>p.clientWidth+1)p.scrollLeft=p.scrollWidth-p.clientWidth;
    }
  });
  await waitPaint(page);
  const reach=await tail.evaluate(e=>{
    const r=e.getBoundingClientRect(),a=[];
    let left=0,top=0,right=innerWidth,bottom=innerHeight;
    for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){
      const c=getComputedStyle(p),b=p.getBoundingClientRect();
      if(/auto|scroll|clip|hidden/.test(c.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right);}
      if(/auto|scroll|clip|hidden/.test(c.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}
      if(p.scrollHeight>p.clientHeight+1||p.scrollWidth>p.clientWidth+1)a.push([p.scrollLeft,p.scrollTop,p.clientWidth,p.clientHeight,p.scrollWidth,p.scrollHeight]);
    }
    return {scroll:a,rect:r.toJSON(),bounds:{left,top,right,bottom},
      rightEndReachable:r.right<=right+2&&r.right>left&&r.bottom<=bottom+2&&r.bottom>top,
      wholeTailVisible:r.left>=left-2&&r.right<=right+2&&r.top>=top-2&&r.bottom<=bottom+2};
  });
  return {count:n,items:before,initialScroll:old,after:reach};
}
async function safePage(browser,v,served,checks,offline=false){
  const [,width,height,deviceScaleFactor]=v;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  await page.addInitScript(installPaintProbe);
  page.on('pageerror',e=>checks.page.push(e.message));
  page.on('response',r=>{if(r.status()>=400)checks.response.push([r.status(),r.url()]);});
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(/^https?:$/.test(url.protocol)&&(offline||url.origin!==served.origin)){checks.external.push(url.origin);return r.abort();}
    return r.continue();
  });
  return {context,page};
}
async function open(page,c,v,origin){
  assert.ok(M.cases.includes(c));
  const url=new URL('/PhysForge/',origin);url.searchParams.set('model',M.id);url.searchParams.set('preset',c[0]);
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:20000});
  await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,M.id);
  if(await page.locator('html').getAttribute('data-theme')!==v[4]){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,v[4]);
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  }
  const select=page.getByTestId('preset-select');
  if(!await select.isVisible()){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();
  }
  // The initial model state must already be exact from its deep link before any
  // selection or button activity; never iterate the civilian model inventory.
  await page.waitForFunction(id=>document.querySelector('[data-testid=preset-select]')?.value===id,c[0]);
  assert.equal(await page.locator('html').getAttribute('data-theme'),v[4]);return ready(page,c);
}

function samePhysics(a,b,label){
  const physical=({bounds,...s})=>s;assert.deepEqual(physical(a),physical(b),label);
}
async function oneRow(browser,served,c,v){
  const checks={page:[],response:[],external:[]},r={preset:c[0],viewport:v[0],theme:v[4],checks,findings:[],step:'open'};
  const label=c[0]+'-'+v[0];rows.push(r);
  const {context,page}=await safePage(browser,v,served,checks);
  const phase=async(name,fn)=>{
    r.step=name;
    try{await fn();}
    catch(e){r.findings.push(name+': '+String(e.message??e).split('\n')[0]);await photo(page,label+'-failure-'+name).catch(()=>{});}
  };
  try{
    const init=await open(page,c,v,served.origin);r.initial=init;
    await phase('studio',async()=>{
      if(v[1]<900)await page.getByTestId('btn-close-parameter-panel').click();
      r.studio=await shotWithPaint(page,label+'-studio',c);
      if(v[1]<900){
        await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();
      }
      r.formulaStudio=await formula(page,page.getByTestId('formula-card'));
      if(v[1]<1300){r.formulaStudio.photo=await photo(page,label+'-studio-formula-tail');}
      if(v[1]<900)await page.getByTestId('btn-close-parameter-panel').click();
    });

    const prior=await current(page);verifyRegime(prior,c);
    r.step='direct-stage';
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});
    await phase('stage',async()=>{
      r.stage=await shotWithPaint(page,label+'-stage',c);
      samePhysics(r.stage.render,prior,'opening direct stage changed state');
      r.formulaStage=await formula(page,page.getByTestId('fullscreen-formula'));
      if(v[1]<1300){r.formulaStage.photo=await photo(page,label+'-stage-formula-tail');}
    });
    // Real seek-free dynamic and print evidence is recovered from the primary exact-source archive.
    const end=await current(page);
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await waitPaint(page);
    samePhysics(await current(page),end,'exiting direct stage changed physical state');

    // Independent diagnostics are kept unclassified as possible visual
    // intrusions. A bbox alone is not a human-reviewed readability verdict.
    r.geometryStatus=[r.studio,r.stage,r.late].filter(Boolean).map(x=>({file:x.photo,labels:x.capture.labels.length,
      potentialClips:x.labelFindings.filter(y=>y.clipped).map(y=>y.text),
      overlapCandidates:x.labelFindings.filter(y=>y.intersects.length).length,
      anchorMisses:x.anchorMisses??null,tdseTraceCount:x.teachingTraces?.length??null}));
    r.step='complete';
  }catch(e){
    r.findings.push(r.step+': '+String(e.message??e).split('\n')[0]);r.failureStack=String(e.stack??e);
    await photo(page,label+'-fatal').catch(()=>{});
  }finally{
    if(checks.page.length||checks.external.length||checks.response.length)r.findings.push('browser errors/nonlocal requests/HTTP failures');
    await context.close();
    if(r.findings.length)issues.push({preset:r.preset,view:r.viewport,findings:r.findings});
    journal('ROW',{preset:r.preset,view:r.viewport,findings:r.findings,geometry:r.geometryStatus,
      formula:r.formulaStage?{items:r.formulaStage.count,tail:r.formulaStage.after.rightEndReachable}:null,
      control:r.control??null,dynamic:r.dynamic??null,svg:r.svg?.sha256??null});
  }
}
async function makeContact(browser){
  const files=Object.keys(shots).filter(f=>/-1920x1080-(?:studio|stage)\.png$/.test(f));
  const late=Object.keys(prior.shots).filter(f=>/-1920x1080-failure-dynamic\.png$/.test(f));
  const concise=Object.keys(shots).filter(f=>/-(?:1024x571|390x844|projector)-stage\.png$/.test(f));
  if(!files.length)return;
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    const p=await context.newPage();
    const channels=[
      ['desktop',files.map(f=>({f,src:out+'/'+f})).concat(late.map(f=>({f:f.replace('-failure-dynamic','-late-prior'),src:path.join(priorPath,f)})))],
      ['classroom',concise.map(f=>({f,src:out+'/'+f}))]
    ],details={};
    for(const [group,members] of channels){
    const raw=members.map(({f,src})=>({f,b:fs.readFileSync(src).toString('base64')}));
    const data=await p.evaluate(async raw=>{
      const tileW=330,tileH=203,cols=3,can=document.createElement('canvas');
      can.width=tileW*cols;can.height=tileH*Math.ceil(raw.length/cols);
      const g=can.getContext('2d');g.fillStyle='#111827';g.fillRect(0,0,can.width,can.height);
      for(const [i,{f,b}] of raw.entries()){
        const x=i%cols*tileW,y=Math.floor(i/cols)*tileH;
        const im=await createImageBitmap(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:'image/png'}));
        g.drawImage(im,x,y+19,tileW,tileW*im.height/im.width);im.close();
        g.fillStyle='#fff';g.font='10px sans-serif';g.fillText(f.replace('-1920x1080',''),x+3,y+13);
      }
      return can.toDataURL('image/jpeg',.73).split(',')[1];
    },raw);
    const bytes=Buffer.from(data,'base64');
    const f='contact-'+group+'.jpg';
    fs.writeFileSync(out+'/'+f,bytes);
    for(let i=0;i<data.length;i+=6500)console.log('CL6_CONTACT_PART '+group+' '+String(i/6500)+' '+data.slice(i,i+6500));
    details[group]={file:f,sha256:hash(bytes),bytes:bytes.length,originals:members.map(m=>m.f)};
    }
    return details;
  }finally{await context.close();}
}
let browser,served,contact,error;
try{
  served=await startDistServer();browser=await launchBrowser();
  for(const c of M.cases)for(const v of viewSpecs(c))await oneRow(browser,served,c,v);
  if(S==='CIV'){
    extras.push({id:'story',status:'OUT_OF_SCOPE_MIXED_DECK'},{id:'offline',status:'OUT_OF_SCOPE_MIXED_EXECUTABLE'});
  }else{
    extras.push({id:'story',status:'REUSED_VERIFIED_EXACT_SOURCE',beats:priorVerified.story},
      {id:'offline',status:'REUSED_VERIFIED_EXACT_SOURCE',html:priorVerified.offline.html});
  }
  contact=await makeContact(browser);
}catch(e){error=String(e.stack??e);issues.push({phase:'harness',error});}
finally{
  const report={task:'PF-V4-NIGHT-CL6-20261205',scope:S,product,tree,build,
    sharedDist:{run:47538721018,artifact:15940551496,zipSha256:'75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24'},
    harnessSource:source,harnessSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),
    browser:browser?.version(),environment:{platform:process.platform,node:process.version,cjk:process.env.CL6_CJK_FONT??null},
    priorEvidence:{run:47539473835,artifact:priorArtifacts[S],verified:priorVerified},
    rows,expectedRows:M.cases.reduce((n,c)=>n+viewSpecs(c).length,0),extras,shots,contact,issues,error,
    limits:'scoped cloud teaching evidence only; physical device and strict sign-off NOT_RUN; raw geometry candidates need visual review'};
  const raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(out+'/report.json',raw);
  journal('REPORT',{scope:S,rows:rows.length,expectedRows:report.expectedRows,photos:Object.keys(shots).length,
    issues:issues.length,sha256:hash(raw),contact,product,extras:extras.map(x=>[x.id,x.status])});
  try{await browser?.close();}finally{if(served)await new Promise(resolve=>served.server.close(resolve));}
  assert.equal(rows.length,report.expectedRows);assert.deepEqual(issues,[],'one or more scoped browser probes did not establish evidence');
}
