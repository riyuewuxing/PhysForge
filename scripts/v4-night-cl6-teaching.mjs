import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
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
  wrap('clearRect',(r,c,[x,y,w,h])=>{
    if(x===0&&y===0&&w>c.canvas.clientWidth*.78&&h>c.canvas.clientHeight*.78){
      r.labels=[];r.marks=[];r.traces=[];r.path=null;r.cycle++;
    }
  });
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
  await tail.scrollIntoViewIfNeeded();await waitPaint(page);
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
async function useControl(page,c,r){
  const key=c[3]??M.control,input=page.getByTestId('param-slider-'+key);
  if(!await input.isVisible()){
    const details=page.locator('details').filter({has:input});
    assert.equal(await details.count(),1,'numeric control hidden without a real expander '+key);
    if(!await details.evaluate(e=>e.open))await details.locator('summary').click();
  }
  await input.scrollIntoViewIfNeeded();
  const a=await input.evaluate(e=>({value:Number(e.value),min:Number(e.min),max:Number(e.max),step:Number(e.step)}));
  const v=Number((a.value+(a.value+a.step<=a.max?a.step:-a.step)).toFixed(6));
  assert.ok(v>=a.min&&v<=a.max&&v!==a.value,'no legal perturbation');
  const readMetric=s=>S==='B5'?(c[1]==='lagrangian-pendulum'?s.theta:s.x):S==='CIV'?s.v0Mps:s.params[key];
  const r0=await current(page);verifyRegime(r0,c);
  await input.fill(String(v));await waitPaint(page);
  const changed=await current(page);verifyRegime(changed,c);
  close(Math.abs(readMetric(changed)-readMetric(r0)),Math.abs(v-a.value),1e-6,'slider change not present in rendered state');
  assert.equal(changed.t,0,'a parameter edit should update the initial state, not advance it');
  await input.fill(String(a.value));await waitPaint(page);
  const reset=await current(page);verifyRegime(reset,c);samePhysics(reset,r0,'parameter round-trip not reversible');
  r.control={key,before:a.value,requested:v,renderBefore:readMetric(r0),renderChanged:readMetric(changed),renderRestored:readMetric(reset)};
}
async function checkHarmlessInvalid(page,c,r,label){
  if(S!=='B5'||c[1]!=='custom-expr')return;
  const expr=page.getByTestId('ode-expression-input'),apply=page.getByTestId('ode-expression-apply');
  const before=await current(page);const caption=page.getByTestId('ode-equation-caption');
  await expr.scrollIntoViewIfNeeded();
  // This only checks the normal classroom UI on an undefined real operation.
  await expr.fill('1 / 0');samePhysics(await current(page),before,'draft applied without submit');
  await apply.click();
  const warning=page.getByTestId('ode-invalid');await warning.waitFor({state:'visible'});
  const stopped=await current(page);assert.equal(stopped.solverValid,0);assert.equal(stopped.t,0);
  await page.getByTestId('topbar').getByTestId('btn-step').click();await waitPaint(page);
  samePhysics(await current(page),stopped,'undefined expression advanced');
  assert.match(await caption.textContent(),/求解停止/);
  r.harmlessDomain={status:'INVALID_REFUSES_STEP',photo:await photo(page,label+'-undefined-input')};
}
async function checkCamera(page,c,r){
  if(S==='CIV')return;
  const c0=await current(page),v0=await getView(page),box=await page.getByTestId('simulation-canvas').boundingBox();
  assert.ok(v0&&v0.automatic);
  const x=box.x+box.width*.45,y=box.y+box.height*.43;
  await page.mouse.move(x,y);
  await page.mouse.down({button:'middle'});await page.mouse.move(x+42,y-28,{steps:5});await page.mouse.up({button:'middle'});
  await waitPaint(page);const pan=await getView(page);
  assert.ok(pan&&!pan.automatic&&Math.hypot(pan.offsetX-v0.offsetX,pan.offsetY-v0.offsetY)>15,'manual pan not visible');
  await page.mouse.wheel(0,-180);await waitPaint(page);
  await page.waitForFunction(prior=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.referenceLane??'null');
    return s&&!s.automatic&&s.scale>prior;
  },pan.scale);
  const zoom=await getView(page);
  samePhysics(await current(page),c0,'manual pan/zoom modified physics');
  await page.getByTestId('btn-reset-view').click();await waitPaint(page);
  const returned=await getView(page);assert.equal(returned.automatic,true,'reset view did not restore fit authority');
  close(returned.scale,v0.scale,1e-8,'fit scale restore');
  close(returned.offsetX,v0.offsetX,1,'fit X restore');close(returned.offsetY,v0.offsetY,1,'fit Y restore');
  samePhysics(await current(page),c0,'view reset modified physics');
  r.camera={start:v0,pan,zoom,restored:returned};
}
async function layerRoundTrip(page,c,r,label){
  if(S==='CIV')return;
  const expected=S==='B5'?'相空间 / 轨道轨迹':S==='C02'?'混沌分叉 / 简正波形 / 双系对照':'概率密度分布 / 时空光锥图';
  const labelUI=page.locator('label').filter({hasText:expected});
  const cb=labelUI.locator('input[type=checkbox]');
  if(await cb.count()!==1){r.layer={status:'NOT_LOCATED',expected};return;}
  const parent=page.locator('details').filter({has:cb});
  if(await parent.count()===1&&!await parent.evaluate(e=>e.open))await parent.locator('summary').click();
  assert.equal(await cb.isChecked(),true);
  await cb.scrollIntoViewIfNeeded();await cb.uncheck();await waitPaint(page);
  r.layer={status:'CONTROL_ROUND_TRIP',expected,hidden:await photo(page,label+'-layer-off')};
  await cb.check();await waitPaint(page);assert.equal(await cb.isChecked(),true);verifyRegime(await current(page),c);
}
async function beginRecord(page,c){
  await page.evaluate(({key,mode})=>{
    const cv=document.querySelector('[data-testid=simulation-canvas]');
    const found=()=>JSON.parse(cv?.dataset[key]??'null');
    const r={samples:[],error:null,lastT:-1,lastOuter:-1,start:performance.now(),req:0};
    const take=now=>{
      try{
        const q=found();
        if(!q||q.mode!==undefined&&q.mode!==mode||q.template!==undefined&&q.template!==mode)throw Error('render state changed scope');
        const outer=q.outerTime??q.t;
        if(q.t<r.lastT||outer<r.lastOuter)throw Error('rendered clock reversed');
        if(q.t!==r.lastT||outer!==r.lastOuter){
          const {bounds,points,...kinematic}=q;
          r.samples.push({...kinematic,sectionPoints:points?.length,wallMs:now-r.start});
          r.lastT=q.t;r.lastOuter=outer;
        }
      }catch(e){r.error??=String(e);}
      if(r.samples.length<3500)r.req=requestAnimationFrame(take);
    };
    take(performance.now());
    const stream=cv.captureStream(30);
    const type='video/webm;codecs=vp8',chunks=[];
    if(!MediaRecorder.isTypeSupported(type))throw Error('native VP8 canvas capture unavailable');
    const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:1800000});
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    rec.start(250);
    window.__nightCL6Record={r,rec,stream,chunks};
  },{key:M.data,mode:c[1]});
}
async function finishRecord(page,prefix){
  const d=await page.evaluate(async()=>{
    const x=window.__nightCL6Record;
    cancelAnimationFrame(x.r.req);
    await new Promise((resolve,reject)=>{
      x.rec.onstop=resolve;x.rec.onerror=reject;x.rec.stop();
    });
    for(const t of x.stream.getTracks())t.stop();
    const blob=new Blob(x.chunks,{type:'video/webm'});
    const reader=new FileReader();
    const u=await new Promise((resolve,reject)=>{reader.onerror=reject;reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
    return {recorderMime:x.rec.mimeType,wallMs:performance.now()-x.r.start,samples:x.r.samples,error:x.r.error,base64:u.split(',')[1]};
  });
  const bytes=Buffer.from(d.base64,'base64');delete d.base64;
  const file=prefix+'-motion.webm',trace=prefix+'-rendered-trace.json';
  fs.writeFileSync(out+'/'+file,bytes);
  const raw=JSON.stringify({s:S,product,...d},null,2)+'\n';
  fs.writeFileSync(out+'/'+trace,raw);
  return {...d,file,sha256:hash(bytes),bytes:bytes.length,trace,traceSha256:hash(raw)};
}
function oracles(c,qs){
  assert.ok(qs.length>=30,'insufficient independent real rendered time samples');
  const a=qs[0],z=qs.at(-1);
  assert.equal(a.t,0);
  const maxGap=Math.max(...qs.slice(1).map((q,i)=>q.t-qs[i].t));
  assert.ok(maxGap<.21,'large actual model-time sampling interval: '+maxGap);
  const report={sampleCount:qs.length,modelTime:tspan(a,z),maxGap,boundary:null};
  if(S==='B5'){
    assert.ok(qs.every(s=>s.solverValid===1));
    if(c[1]==='harmonic-custom'){
      for(const s of qs){close(s.x,1.5*Math.cos(4*s.t),3e-6,'x(t)');close(s.v,-6*Math.sin(4*s.t),6e-6,'v(t)');}
      report.harmonicPeriodS=2*Math.PI/4;
    }else if(c[1]==='kepler-2d'){
      for(const s of qs){
        close(s.energy,.5*(s.vx*s.vx+s.vy*s.vy)-6/Math.hypot(s.x,s.y),1e-8,'E reproduces from actual coordinates');
        close(s.angularMomentum,s.x*s.vy-s.y*s.vx,1e-8,'L reproduces from actual coordinates');
        close(s.angularMomentum,a.angularMomentum,1e-7,'L drift');
      }
      assert.ok(Math.min(...qs.map(s=>s.y))<-.15&&Math.max(...qs.map(s=>s.y))>.15,'ellipse did not sample both sides');
    }else {
      const key=c[1]==='lagrangian-pendulum'?'theta':'x';
      assert.ok(qs.some(s=>Math.abs(s[key]-a[key])>.15),'forced trajectory did not move physically');
      report.forcedOracle='visible excursion only; independent differential checks in historical B5 receipt';
    }
  }
  if(S==='C02'){
    if(c[1]==='double-pendulum'){
      const E=(s)=>{
        const [a,b,u,v]=s.state,{m1Kg:m,m2Kg:n,l1M:L,l2M:l}=s.params;
        const vx=L*u*Math.cos(a),vy=L*u*Math.sin(a),wx=vx+l*v*Math.cos(b),wy=vy+l*v*Math.sin(b);
        return .5*m*(vx*vx+vy*vy)+.5*n*(wx*wx+wy*wy)-9.8*((m+n)*L*Math.cos(a)+n*l*Math.cos(b));
      };
      for(const q of qs){close(E(q),E(a),2.94e-5,'main double-pendulum short-window energy');close(E(q),q.obs.dpEnergyJ,1e-8,'painted energy');}
      report.sectionPoints=z.sectionPoints;report.chaos='finite observation; no Lyapunov estimate';
    }else if(c[1]==='normal-modes'){
      for(const p of qs){
        const t=p.t,S=.4*Math.cos(5*t),A=.4*Math.cos(Math.sqrt(45)*t);
        close(p.q.x1,S+A,3e-5,'oscillator 1');close(p.q.x2,S-A,3e-5,'oscillator 2');
        close(p.q.Es+p.q.Ea,11.2,3e-5,'independent modal ledger');
      }
      report.beatPeriodS=2*Math.PI/(Math.sqrt(45)-5);
    }else {
      for(const s of qs){
        const w=s.params.diskOmegaRadps,V=s.params.puckSpeedMps;
        close(s.labPos.x,V*s.t,1e-6,'fixed lab x');close(s.labPos.y,0,1e-8,'fixed lab y');
        close(s.q.x,V*s.t*Math.cos(w*s.t),1e-6,'rotated x');close(s.q.y,-V*s.t*Math.sin(w*s.t),1e-6,'rotated y');
      }
      report.fullTurnS=2*Math.PI/Math.abs(a.params.diskOmegaRadps);
    }
  }
  if(S==='C03'){
    for(const s of qs){
      const {totalNorm,reflectionProb,middleProb,transmissionProb,energyExpectation,maxBoundaryProb}=s.obs;
      close(totalNorm,1,1e-8,'finite-box norm');
      close(reflectionProb+middleProb+transmissionProb,1,1e-8,'finite-box occupation partition');
      close(energyExpectation,a.obs.energyExpectation,1e-8,'discrete expectation drift');
      assert.ok([reflectionProb,middleProb,transmissionProb].every(x=>x>=0)&&maxBoundaryProb<.01);
    }
    assert.ok(Math.max(...qs.map(s=>s.obs.middleProb))>.01&&z.obs.transmissionProb>a.obs.transmissionProb+.005,'no interaction and separated packet observed');
    report.occupations={atStart:a.obs,atEnd:z.obs,meaning:'finite-region occupation, not asymptotic transmission or resonance'};
  }
  if(S==='CIV'){
    for(const [i,s] of qs.entries()){
      assert.ok(s.v>=0&&s.x>=0&&s.currentA>=0,'civilian braking reversed');
      close(s.energyKineticKj+s.energyRegenKj+s.energyJouleKj+s.energyDragMechKj,s.energyInitialKj,1e-6,'civilian kinetic/recovery/heat balance');
      if(i){
        const p=qs[i-1];assert.ok(s.v<=p.v+1e-8&&s.x+1e-8>=p.x,'an expected deceleration or monotone travel failed');
        for(const key of ['energyRegenKj','energyJouleKj','energyDragMechKj'])assert.ok(s[key]+1e-8>=p[key],'energy channel decreased');
      }
    }
    if(c[0]==='ev-blended-regen-mech'){
      const i=qs.findIndex(s=>s.v===0);
      assert.ok(i>0&&qs[i-1].v>0,'no terminal transition bracketed by true browser samples');
      const br=qs[i];assert.ok(br.t>5.9&&br.t<6.45,'terminal is not in previous scoped physical window');
      for(const s of qs.slice(i)){for(const k of ['v','x','currentA','energyKineticKj','energyRegenKj','energyJouleKj','energyDragMechKj'])close(s[k],br[k],1e-8,'frozen terminal '+k);}
      assert.ok(z.wallMs-br.wallMs>=650,'no actual post-stop time captured');
      report.boundary={before:qs[i-1],at:br,after:z};
    }else{
      assert.ok(z.v>0&&z.v<a.v*.05,'pure case is a positive asymptotic tail, not a finite stop');
    }
  }
  return report;
}
const tspan=(a,z)=>[a.t,z.t];
async function dynamic(page,c,r,label){
  const start=await current(page);verifyRegime(start,c);assert.equal(start.t,0);
  const play=runButton(page,true);
  if(c[2]===0){
    const p=start.params,b=p.lorentzBeta,g=1/Math.sqrt(1-b*b),o=start.obs;
    close(o.eventXPrime,g*(p.eventX-b*p.eventCt),1e-9,'transformed x');
    close(o.eventCtPrime,g*(p.eventCt-b*p.eventX),1e-9,'transformed ct');
    close(o.twinTravelerProperTime,10/g,1e-9,'proper time');
    const enabled=await play.isEnabled();
    if(enabled){await play.click();await waitPaint(page);}
    samePhysics(await current(page),start,'static case advanced or changed on play');
    r.dynamic={status:'STATIC',playDisabled:!enabled,transportLabel:await play.getAttribute('aria-label'),restoredTime:0};
    if(enabled&&await play.getAttribute('aria-label')==='暂停'){r.findings.push('STATIC_TRANSPORT_SHOWS_PLAYING');await play.click();}
    return;
  }
  await beginRecord(page,c);
  let trace,paused;
  try{
    await play.click();
    await page.waitForFunction(({key,target,civ,b})=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]??'null');
      return s&&(b?s.v===0:(civ?s.outerTime:s.t)>=target);
    },{key:M.data,target:c[2],civ:S==='CIV',b:c[0]==='ev-blended-regen-mech'},{timeout:28000});
    if(c[0]==='ev-blended-regen-mech')await page.waitForTimeout(930);
    if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await waitPaint(page);paused=await current(page);verifyRegime(paused,c);
    await page.waitForTimeout(160);samePhysics(await current(page),paused,'paused physics drifted');
  }finally{
    trace=await finishRecord(page,label);
    const {samples,...min}=trace;r.record=min;
    assert.ok(trace.bytes>1500&&!trace.error,'native capture or sampling failure');
  }
  // If an auto-disabled terminal time stops changing, retain an actual frozen
  // observation at the final wall timestamp; never invent a model event.
  if(c[0]==='ev-blended-regen-mech'&&trace.samples.at(-1)?.v===0){
    const actual=await current(page);verifyRegime(actual,c);
    trace.samples.push({...actual,wallMs:trace.wallMs});
    const name=label+'-actual-paused-endpoint.json',raw=JSON.stringify({product,state:actual,wallMs:trace.wallMs},null,2)+'\n';
    fs.writeFileSync(out+'/'+name,raw);r.record.pausedEndpoint={file:name,sha256:hash(raw)};
  }
  r.dynamic=oracles(c,trace.samples);
  r.late=await shotWithPaint(page,label+'-late',c);
}
async function exportSvg(page,c,r,name){
  const before=await current(page);verifyRegime(before,c);
  await page.getByTestId('btn-export-studio').click();
  const preview=page.getByTestId('svg-preview-box').locator('svg');await preview.waitFor({state:'visible'});
  const [d]=await Promise.all([page.waitForEvent('download'),page.getByTestId('btn-download-svg').click()]);
  const f=name+'.svg';await d.saveAs(out+'/'+f);
  const bytes=fs.readFileSync(out+'/'+f);
  const structure=await page.evaluate(svg=>{
    const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),root=doc.documentElement;
    return {root:root.localName,ns:root.namespaceURI,viewBox:root.getAttribute('viewBox'),
      primitives:root.querySelectorAll('line,polyline,path,rect,circle,ellipse').length,
      text:root.querySelectorAll('text').length,unsafe:root.querySelectorAll('script,foreignObject,iframe').length};
  },bytes.toString('utf8'));
  assert.ok(structure.root==='svg'&&structure.ns==='http://www.w3.org/2000/svg'&&structure.primitives>4&&structure.text>=2&&structure.unsafe===0);
  r.svg={file:f,sha256:hash(bytes),bytes:bytes.length,structure,time:before.t};
  await page.getByTestId('btn-close-export-studio').click();await waitPaint(page);
  samePhysics(await current(page),before,'print export changed current state');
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
    if(v[0]==='1920x1080'){
      await phase('control',()=>useControl(page,c,r));
      if(S==='B5'&&c[1]==='custom-expr')await phase('classroom-domain-refusal',()=>checkHarmlessInvalid(page,c,r,label));
      // Recover the original stock configuration by selecting the same allowed
      // preset or, for the mixed model, reopening only its verified deep link.
      if(S==='CIV')await open(page,c,v,served.origin);
      else{
        const sel=page.getByTestId('preset-select');await sel.scrollIntoViewIfNeeded();await sel.selectOption(c[0]);await ready(page,c);
      }
      if(c[0]===M.representative&&S!=='CIV'){
        await phase('camera',()=>checkCamera(page,c,r));
        await phase('layer',()=>layerRoundTrip(page,c,r,label));
      }
      if(c[2]>0){
        await phase('single-step',async()=>{
          const p=page.getByTestId('topbar');
          await p.getByTestId('btn-step').click();await waitPaint(page);
          const st=await current(page);verifyRegime(st,c);assert.ok(st.t>0&&st.t<.10,'single step did not make a bounded transition');r.singleStep=st.t;
          await p.getByTestId('btn-reset').click();await ready(page,c);
        });
      }
    }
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
    if(v[0]==='1920x1080')await phase('dynamic',()=>dynamic(page,c,r,label));
    const end=await current(page);
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await waitPaint(page);
    samePhysics(await current(page),end,'exiting direct stage changed physical state');
    if(v[0]==='1920x1080')await phase('print',()=>exportSvg(page,c,r,label));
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
async function story(browser,served){
  if(S==='CIV'){
    extras.push({id:'story',status:'OUT_OF_SCOPE_MIXED_DECK'});return;
  }
  const r={id:'story',checks:{page:[],response:[],external:[]},beats:[]};extras.push(r);
  const {context,page}=await safePage(browser,V[5],served,r.checks);
  try{
    await open(page,M.cases[0],V[5],served.origin);
    await page.getByTestId('btn-close-parameter-panel').click();
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('btn-toggle-story').click();
    await page.getByTestId('story-hud').waitFor({state:'visible'});
    for(let i=0;i<M.cases.length;i++){
      if(i)await page.getByTestId('btn-story-next').click();
      await page.waitForFunction(x=>document.querySelector('[data-testid=story-progress]')?.textContent?.replace(/\s/g,'')===x,
        (i+1)+'/'+M.cases.length);
      const c=M.cases[i];await ready(page,c);
      const caption=await page.getByTestId('story-caption').textContent();
      assert.ok(caption?.trim());
      const b={preset:c[0],caption,photo:await photo(page,c[0]+'-390x844-story-'+(i+1))};
      b.formula=await formula(page,page.getByTestId('fullscreen-formula'));
      r.beats.push(b);
    }
    await page.getByTestId('btn-toggle-story').click();
    await page.getByTestId('story-hud').waitFor({state:'hidden'});
    assert.deepEqual(r.checks,{page:[],response:[],external:[]});
    r.status='SCOPED_STOCK_DECK_OBSERVED';
  }catch(e){r.status='FAILED';r.error=String(e.stack??e);issues.push({phase:'story',error:String(e.message??e).split('\n')[0]});}
  finally{await context.close();journal('EXTRA',{id:r.id,status:r.status,beats:r.beats.map(x=>x.preset),checks:r.checks,error:r.error?.split('\n')[0]});}
}
async function offline(browser,served){
  if(S==='CIV'){
    extras.push({id:'offline',status:'OUT_OF_SCOPE_MIXED_EXECUTABLE'});return;
  }
  const v=V[0],c=M.cases.find(c=>c[0]===M.representative);
  const r={id:'offline',preset:c[0],checks:{page:[],response:[],external:[]}};extras.push(r);
  const {context,page}=await safePage(browser,v,served,r.checks,true);
  try{
    const f=path.resolve(out,c[0]+'-file.html');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',M.id,'--preset',c[0],'--out',f],
      {encoding:'utf8',timeout:145000,stdio:'pipe'});
    const bytes=fs.readFileSync(f);r.html={file:path.basename(f),sha256:hash(bytes),bytes:bytes.length};
    await page.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded',timeout:22000});
    assert.equal(new URL(page.url()).protocol,'file:');
    const init=await ready(page,c,true);
    r.initial=await photo(page,c[0]+'-file-initial');
    const play=page.getByTestId('sf-play-pause');await play.click();
    await page.waitForFunction(d=>{
      const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset[d]??'null');
      return s&&s.t>.45;
    },M.data,{timeout:12000});
    await play.click();await waitPaint(page);
    const t=await current(page,true);verifyRegime(t,c);assert.ok(t.t>.45);
    r.paused={time:t.t,photo:await photo(page,c[0]+'-file-paused')};
    await page.getByRole('button',{name:'复位',exact:true}).click();await ready(page,c,true);
    samePhysics(await current(page,true),init,'offline reset changed initial state');
    assert.deepEqual(r.checks,{page:[],response:[],external:[]});
    r.status='SCOPED_FILE_PLAY_PAUSE_RESET_NO_HTTP';
  }catch(e){r.status='FAILED';r.error=String(e.stack??e);issues.push({phase:'offline',error:String(e.message??e).split('\n')[0]});}
  finally{await context.close();journal('EXTRA',{id:r.id,status:r.status,html:r.html,paused:r.paused,checks:r.checks,error:r.error?.split('\n')[0]});}
}
async function makeContact(browser){
  const files=Object.keys(shots).filter(f=>/-1920x1080-(?:studio|stage|late)\.png$/.test(f));
  if(!files.length)return;
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    const p=await context.newPage(),raw=files.map(f=>({f,b:fs.readFileSync(out+'/'+f).toString('base64')}));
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
    fs.writeFileSync(out+'/contact-1080.jpg',bytes);
    for(let i=0;i<data.length;i+=6500)console.log('CL6_CONTACT_PART '+String(i/6500)+' '+data.slice(i,i+6500));
    return {file:'contact-1080.jpg',sha256:hash(bytes),bytes:bytes.length,originals:files};
  }finally{await context.close();}
}
let browser,served,contact,error;
try{
  served=await startDistServer();browser=await launchBrowser();
  for(const c of M.cases)for(const v of viewSpecs(c))await oneRow(browser,served,c,v);
  await story(browser,served);await offline(browser,served);
  contact=await makeContact(browser);
}catch(e){error=String(e.stack??e);issues.push({phase:'harness',error});}
finally{
  const report={task:'PF-V4-NIGHT-CL6-20261205',scope:S,product,tree,build,
    sharedDist:{run:47538721018,artifact:15940551496,zipSha256:'75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24'},
    harnessSource:source,harnessSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),
    browser:browser?.version(),environment:{platform:process.platform,node:process.version,cjk:process.env.CL6_CJK_FONT??null},
    rows,expectedRows:M.cases.reduce((n,c)=>n+viewSpecs(c).length,0),extras,shots,contact,issues,error,
    limits:'scoped cloud teaching evidence only; physical device and strict sign-off NOT_RUN; raw geometry candidates need visual review'};
  const raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(out+'/report.json',raw);
  journal('REPORT',{scope:S,rows:rows.length,expectedRows:report.expectedRows,photos:Object.keys(shots).length,
    issues:issues.length,sha256:hash(raw),contact:contact?.sha256,product,extras:extras.map(x=>[x.id,x.status])});
  try{await browser?.close();}finally{if(served)await new Promise(resolve=>served.server.close(resolve));}
  assert.equal(rows.length,report.expectedRows);assert.deepEqual(issues,[],'one or more scoped browser probes did not establish evidence');
}
