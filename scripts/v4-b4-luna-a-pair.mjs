import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL='builder-mechanics-lab', CASES=[
  {id:'elastic-equal-mass',e:1,mass:1,title:'等质量完全弹性碰撞'},
  {id:'inelastic-collision',e:0,mass:2,title:'完全非弹性碰撞'}
];
const OUT=path.resolve('artifacts/v4-b4-luna-a-pair'), DIST=path.resolve('apps/web/dist');
const hash=x=>createHash('sha256').update(x).digest('hex');
const list=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?list(f):[[path.relative(DIST,f),hash(fs.readFileSync(f))]];
});
const proof={status:'STARTED',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  originalCanonical:'94a8dec8ee4f5632af1ee2cf328ee31301f6c119',
  served:{source:'6a600e24fd3bc11d3120ac316f2ad7a87b282895',run:47400511541,artifact:15873774796,
    b4Plugin:'4468210267380ac48d26ac3527c3afda3e4038d2',b4Engine:'3cc2ea8708f7de962913bb5e4b024c220b8d212e',
    zipSha256:'e6ee1f89ef2bba3304667b1ff7cfccdda95d4b23c16f1869c45e5ec20c0868ef'},
  excludes:['other presets and scenarios','continuous motion or wall replay','physical projector or printer','release'],cases:[]};
fs.mkdirSync(OUT,{recursive:true});
const near=(a,b,e,tag)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,tag+': '+JSON.stringify({a,b,e}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=canvas=>canvas.evaluate(e=>JSON.parse(e.dataset.b4Rendered||'null'));
const runPhase=(c,name)=>c.phase=name;

// Measure natural production paint commands; call the original once,
// without altering position, style, clock or renderer. Only B4 is observed.
function startPaintWitness(){
  const proto=CanvasRenderingContext2D.prototype, paints=new WeakMap(), clicks=[];
  const node=id=>document.querySelector('[data-testid="'+id+'"]');
  const ink=new Map([['#38bdf8','blue'],['#bae6fd','blue'],['#f472b6','pink'],['#fbcfe8','pink'],['#475569','steel'],['#cbd5e1','steel']]);
  let observerError=null;
  for(const method of ['clearRect','beginPath','arc','fill','fillRect','fillText']){
    const original=proto[method];
    proto[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'&&node('app-shell')?.dataset.modelId==='builder-mechanics-lab'){
          const [x,y,w,h]=args,m=this.getTransform(),kind=ink.get(String(this.fillStyle).toLowerCase());
          const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
          const b=points=>({l:Math.min(...points.map(q=>q[0])),r:Math.max(...points.map(q=>q[0])),
            t:Math.min(...points.map(q=>q[1])),b:Math.max(...points.map(q=>q[1]))});
          if((method==='fillRect'||method==='clearRect')&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2)
            paints.set(c,{arc:null,balls:{},walls:[],labels:[]});
          const row=paints.get(c);
          if(row){
            if(method==='beginPath')row.arc=null;
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
              row.arc={cx,cy,rx,ry,l:cx-rx,r:cx+rx,t:cy-ry,b:cy+ry};
            }
            if(method==='fill'&&row.arc?.rx>6&&(kind==='blue'||kind==='pink'))row.balls[kind]=row.arc;
            if(method==='fillRect'&&kind==='steel'){
              const rect=b([pt(x,y),pt(x+w,y),pt(x,y+h),pt(x+w,y+h)]);
              if(rect.b-rect.t>3*(rect.r-rect.l))row.walls.push(rect);
            }
            if(method==='fillText'&&typeof x==='string'&&/^(球[12]\s|m₂=|引擎状态：)/u.test(x)){
              const q=this.measureText(x);
              row.labels.push({text:x,font:this.font,...b([pt(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent),
                pt(y+q.actualBoundingBoxRight,w+q.actualBoundingBoxDescent)])});
            }
          }
        }
      }catch(e){observerError=String(e);}
      return original.apply(this,args);
    };
  }
  document.addEventListener('click',e=>{
    const el=e.target?.closest?.('[data-testid]'),id=el?.dataset.testid;
    if(id)clicks.push({id,trusted:e.isTrusted,detail:e.detail});
  },true);
  window.__b4PairObserve=()=>{
    if(observerError)throw Error(observerError);
    const c=node('simulation-canvas'),trace=c&&paints.get(c);
    if(!trace||!c?.dataset.b4Rendered)return null;
    const host=c.getBoundingClientRect(),sx=host.width/c.width,sy=host.height/c.height;
    const asRect=r=>({l:r.left,r:r.right,t:r.top,b:r.bottom});
    const canvasToPage=q=>({l:host.x+q.l*sx,r:host.x+q.r*sx,t:host.y+q.t*sy,b:host.y+q.b*sy});
    const chrome=Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','floating-scope-dock','right-control-panel']
      .map(id=>[id,node(id)]).filter(([,e])=>e?.getBoundingClientRect().width>0&&getComputedStyle(e).visibility!=='hidden')
      .map(([id,e])=>[id,asRect(e.getBoundingClientRect())]));
    const labels=trace.labels.map(q=>({text:q.text,font:q.font,...canvasToPage(q)}));
    const intersect=(a,b)=>Math.min(a.r,b.r)>Math.max(a.l,b.l)&&Math.min(a.b,b.b)>Math.max(a.t,b.t);
    const walls=trace.walls.map(canvasToPage).sort((a,b)=>a.l-b.l),balls=Object.fromEntries(Object.entries(trace.balls).map(([id,q])=>[id,canvasToPage(q)]));
    return {physics:JSON.parse(c.dataset.b4Rendered),camera:JSON.parse(c.dataset.b4Viewport),auto:c.dataset.b4AutoFit,
      canvas:asRect(host),size:[c.width,c.height],chrome,labels,walls,balls,theme:document.documentElement.dataset.theme,clicks:clicks.slice(),
      observations:{
        labelChrome:labels.flatMap(q=>Object.entries(chrome).filter(([,e])=>intersect(q,e)).map(([id])=>[q.text,id])),
        labelCanvas:labels.filter(q=>q.l<host.left||q.r>host.right||q.t<host.top||q.b>host.bottom).map(q=>q.text),
        labelOtherInk:labels.flatMap((q,i)=>labels.slice(i+1).filter(e=>intersect(q,e)).map(e=>[q.text,e.text])),
        bodyChrome:Object.entries(balls).flatMap(([id,q])=>Object.entries(chrome).filter(([,e])=>intersect(q,e)).map(([name])=>[id,name]))
      }};
  };
}

function actualPlot(el){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));
  for(let f=el[key],n=0;f&&n<45;f=f.return,n++)for(const v of [f,f.alternate]){
    for(let h=v?.memoizedState,i=0;h&&i<380;h=h.next,i++){
      const p=h.memoizedState?.current;
      if(root&&p?.root===root&&p.data&&Array.isArray(p.series)&&typeof p.setData==='function'){
        return {rows:p.data.map(a=>Array.from(a)),series:p.series.map(s=>[s.label,s.scale]),axes:p.axes.map(a=>[a.scale,a.side]),
          count:Number(el.dataset.sampleCount),t:Number(el.dataset.lastSampleT),a:el.dataset.plotChannelA,b:el.dataset.plotChannelB};
      }
    }
  }
  return {harnessMissing:true,foundRoot:!!root,count:Number(el.dataset.sampleCount),t:Number(el.dataset.lastSampleT)};
}

let browser,server,origin;
async function shot(p,c,name,locator=p){
  const bytes=await locator.screenshot({path:path.join(OUT,name),timeout:12000});
  c.originals[name]={sha256:hash(bytes),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}

async function useCase(name,width,height,fn){
  const c={name,phase:'new-context',originals:{},outside:[],errors:[],status:'STARTED'};proof.cases.push(c);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  p.on('pageerror',e=>c.errors.push(e.message));
  p.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(origin+'/'))c.outside.push(e.url());});
  try{
    await p.addInitScript(startPaintWitness);await fn(p,c);
    assert.deepEqual(c.errors,[]);assert.deepEqual(c.outside,[]);
    c.status='CAPTURED_WITH_SCOPE_AND_GEOMETRY_REVIEW_REQUIRED';
  }catch(e){
    c.status='FAIL_RETAINED';c.failure=String(e.stack||e);
    try{c.afterFailure=await p.evaluate(()=>window.__b4PairObserve?.());await shot(p,c,name+'--failure.png');}catch{}
  }finally{await ctx.close();}
}
async function at(p,t,ready=true){
  await p.waitForFunction(({t,ready})=>{
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b4Rendered||'null');
    return s?.scenario==='elastic-collision'&&Math.abs(s.t-t)<1e-10&&(!ready||s.rapierActive===1);
  },{t,ready});
}
async function open(p,c,sp,theme='chalkboard'){
  runPhase(c,'select-safe-preset-and-ready');
  await p.goto(origin+'/PhysForge/?model='+MODEL+'&preset='+sp.id,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(({m,id})=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m&&
    document.querySelector('[data-testid="preset-select"]')?.value===id,{m:MODEL,id:sp.id});
  const top=p.getByTestId('topbar'),canvas=p.getByTestId('simulation-canvas');
  await at(p,0,false);
  c.warmResets=0;
  for(let n=0;n<10&&(await state(canvas))?.rapierActive!==1;n++){
    await p.waitForTimeout(160);await top.getByTestId('btn-reset').click();await settle(p);await at(p,0,false);c.warmResets++;
  }
  await at(p,0);
  const html=p.locator('html');
  if(await html.getAttribute('data-theme')!==theme){
    await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-theme').click();
    await p.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
    if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  }
  await settle(p);
  const e=p.getByTestId('param-slider-restitution'),m=p.getByTestId('param-slider-massRatio');
  assert.equal(Number(await e.inputValue()),sp.e);assert.equal(Number(await m.inputValue()),sp.mass);
  assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  return {top,canvas,e,m};
}
async function observe(p){
  const w=await p.evaluate(()=>window.__b4PairObserve());
  assert.ok(w&&w.walls.length===2&&w.balls.blue&&w.balls.pink,'actual Canvas paints two distinct balls, two walls');
  return w;
}
async function exportUserSvg(p,c,sp){
  runPhase(c,'actual-svg-preview-and-user-file');
  await p.getByTestId('topbar').getByTestId('btn-export-studio').click();
  const svg=p.getByTestId('svg-preview-box').locator('svg');
  await svg.waitFor();await p.evaluate(()=>document.fonts.ready);
  const facts=el=>({viewBox:el.getAttribute('viewBox'),
    circles:[...el.querySelectorAll('circle')].map(n=>[+n.getAttribute('cx'),+n.getAttribute('cy'),+n.getAttribute('r')]),
    lines:[...el.querySelectorAll('line')].map(n=>['x1','y1','x2','y2'].map(k=>+n.getAttribute(k))),
    painted:[...el.querySelectorAll('rect,polyline,polygon,path,text')].map(n=>[n.localName,[...n.attributes].map(a=>[a.name,a.value]).sort(),n.textContent])});
  const d=await svg.evaluate(facts);c.export={desc:d,sha:null};
  await shot(p,c,sp.id+'--svg-preview.png',svg);
  const event=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
  const file=await event;assert.equal(file.suggestedFilename(),MODEL+'-diagram.svg');
  const target=path.join(OUT,sp.id+'--user-export.svg');await file.saveAs(target);const raw=fs.readFileSync(target);
  const handle=await p.evaluateHandle(text=>new DOMParser().parseFromString(text,'image/svg+xml').documentElement,raw.toString('utf8'));
  const parsed=await handle.evaluate(facts);await handle.dispose();
  assert.deepEqual(parsed,d,'downloaded SVG is the one actually previewed');
  c.export.sha=hash(raw);c.export.bytes=raw.length;
  assert.equal(d.viewBox,'0 0 720 440');
  assert.equal(d.circles.length,2);
  const [a,b]=d.circles;
  near(a[1],b[1],.002,'two balls touch one ground level');
  near(a[2],b[2],.002,'stock balls have equal physical radii');
  const ppm=a[2]/.25;near((b[0]-a[0])/ppm,2.4,.001,'stock centre separation');
  const floor=d.lines.find(q=>Math.abs(q[1]-q[3])<.002&&Math.abs(q[2]-q[0])/ppm>9);
  assert.ok(floor,'printed physical ground exists');
  near((floor[1]-a[1])/ppm,.25,.001,'stock balls contact real ground');
  c.export.actualGround=floor;
}

async function inWorkbench(p,c,sp){
  const {top,canvas,e,m}=await open(p,c,sp);
  c.first=await observe(p);c.originalState=await state(canvas);
  const scope=p.getByTestId('floating-scope-dock'),plot=p.getByTestId('uplot-container');
  if(await p.getByTestId('btn-expand-oscilloscope').isVisible())await p.getByTestId('btn-expand-oscilloscope').click();
  await scope.waitFor();
  runPhase(c,'trusted-paused-step-history-and-scope');
  await top.getByTestId('btn-step').click();await at(p,1/60);await settle(p);
  const moved=await state(canvas);c.stepped=moved;
  assert.ok(moved.primaryX>c.originalState.primaryX,'real paused step moves only the incoming ball toward contact');
  near(moved.secondaryVx,0,1e-5,'target stays still before contact');
  assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  const inspect=async (b,states)=>{
    await p.waitForFunction(({b,n,t})=>{
      const d=document.querySelector('[data-testid="uplot-container"]')?.dataset;
      return d?.plotChannelA==='totalMomentumX'&&d?.plotChannelB===b&&Number(d.sampleCount)===n&&Math.abs(Number(d.lastSampleT)-t)<1e-10;
    },{b,n:states.length,t:states.at(-1).t});
    await settle(p);
    const s=await plot.evaluate(actualPlot);
    assert.ok(!s.harnessMissing,'harness observation: cannot find attached live uPlot');
    assert.deepEqual(s.rows,[states.map(q=>q.t),states.map(q=>q.totalMomentumX),states.map(q=>q[b])]);
    assert.equal(s.series[0][0],'时间 t (s)');
    return s;
  };
  const a='totalMomentumX';c.chart=[];
  c.chart.push(await inspect('kineticEnergy',[c.originalState,moved]));
  await shot(p,c,sp.id+'--paused-step-scope.png');
  for(const b of ['primaryVx','totalMomentumX','kineticEnergy']){
    await p.getByTestId('scope-channel-b').click();
    c.chart.push(await inspect(b,[c.originalState,moved]));
    assert.deepEqual(await state(canvas),moved,'scope switches cannot change physical state');
    assert.equal(await p.getByTestId('scope-channel-a').getAttribute('data-channel-key'),a);
  }
  await top.getByTestId('btn-reset').click();await at(p,0);await settle(p);
  c.reset=await state(canvas);assert.deepEqual(c.reset,c.originalState);
  c.chart.push(await inspect('kineticEnergy',[c.reset]));

  runPhase(c,'trusted-stock-parameter-and-velocity-layer');
  const panel=p.getByTestId('right-control-panel');
  async function expose(locator){
    if(!await locator.isVisible())await panel.locator('summary').filter({hasText:'更多参数与图层'}).click();
  }
  await expose(e);await e.focus();await e.press(sp.e===1?'ArrowLeft':'ArrowRight');
  near(Number(await e.inputValue()),sp.e===1?.95:.05,1e-9,'trusted restitution change');
  await at(p,0);await e.press(sp.e===1?'ArrowRight':'ArrowLeft');
  near(Number(await e.inputValue()),sp.e,1e-9,'trusted restitution restore');await at(p,0);
  await expose(m);await m.focus();await m.press('ArrowRight');
  near(Number(await m.inputValue()),sp.mass+.5,1e-9,'trusted target mass change');
  await at(p,0);await m.press('ArrowLeft');
  near(Number(await m.inputValue()),sp.mass,1e-9,'trusted target mass restore');await at(p,0);
  c.parameter={restored:[Number(await e.inputValue()),Number(await m.inputValue())],testedArrows:true};

  const layer=panel.locator('label').filter({hasText:'瞬时速度读数标签'}).locator('input[type="checkbox"]');
  await expose(layer);assert.ok(await layer.isChecked());await settle(p);
  const before=await observe(p);assert.equal(before.labels.filter(q=>q.text.startsWith('球')).length,2);
  await layer.uncheck();await settle(p);const off=await observe(p);
  assert.equal(off.labels.filter(q=>q.text.startsWith('球')).length,0);
  assert.deepEqual(off.balls,before.balls);assert.deepEqual(off.physics,before.physics);
  await layer.check();await settle(p);const restored=await observe(p);
  assert.deepEqual(restored.labels,before.labels);assert.deepEqual(restored.physics,before.physics);
  c.layer={before:before.labels,off:off.labels,restored:restored.labels};
  await exportUserSvg(p,c,sp);
}

async function inUhd(p,c,sp){
  const {canvas}=await open(p,c,sp,'projector');
  runPhase(c,'current-4K-direct-presentation');
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();await at(p,0);await settle(p);
  c.presentation=await observe(p);
  await shot(p,c,sp.id+'--3840-projector-fullscreen.png');
  assert.equal(c.presentation.physics.t,0);
  await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('topbar').waitFor();await at(p,0);
  assert.deepEqual(await state(canvas),c.presentation.physics);
}
async function inStory(p,c){
  await open(p,c,CASES[0]);
  runPhase(c,'safe-generated-Story-beats-1-and-2');
  await p.getByTestId('btn-fullscreen-speech').click();
  await p.getByTestId('btn-toggle-story').click();
  const hud=p.getByTestId('story-hud'),progress=p.getByTestId('story-progress');
  await hud.waitFor();c.beats=[];
  async function beat(n,sp){
    await p.waitForFunction(({n,title})=>{
      const q=document.querySelector('[data-testid="story-progress"]')?.textContent?.trim();
      return q?.startsWith(n+'/')&&document.querySelector('[data-testid="story-hud"]')?.textContent?.includes(title);
    },{n,title:sp.title});
    await at(p,0);await settle(p);
    const row=await observe(p);c.beats.push({id:sp.id,progress:(await progress.textContent())?.trim(),witness:row});
    await shot(p,c,sp.id+'--compact-story-'+n+'.png');
    assert.equal(row.physics.t,0);
  }
  await beat(1,CASES[0]); // Only advance from the verified scoped first beat.
  await p.getByTestId('btn-story-next').click();await beat(2,CASES[1]);
  await p.getByTestId('btn-story-prev').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="story-progress"]')?.textContent?.trim().startsWith('1/'));
  await at(p,0);
  c.returned={progress:(await progress.textContent())?.trim(),physics:(await observe(p)).physics};
}

try{
  const d=list(DIST);proof.served.distSha=hash(JSON.stringify(d));proof.served.files=d.length;proof.served.indexSha=hash(fs.readFileSync(path.join(DIST,'index.html')));
  assert.equal(proof.served.distSha,'d40333d1a0004dc03b98ec55dd381311fb0d4619e6131f232d71298e4a16b08b');
  assert.equal(proof.served.files,647);
  assert.equal(proof.served.indexSha,'87d025c329002572a47dc1df7299739dc95ef5c0917f7034f323eb25340ffb91');
  const host=await startDistServer();server=host.server;origin=host.origin;
  browser=await launchBrowser();proof.browser=browser.version();
  for(const sp of CASES){
    await useCase(sp.id+'--workbench',1280,720,(p,c)=>inWorkbench(p,c,sp));
    await useCase(sp.id+'--presentation',3840,2160,(p,c)=>inUhd(p,c,sp));
  }
  await useCase('scoped-story',1280,720,inStory);
  const failed=proof.cases.filter(x=>x.status==='FAIL_RETAINED');
  proof.status=failed.length?'ACTUAL_PARTIAL_FAILURE_RETAINED':'ACTUAL_B4_TWO_CLASSROOM_CASES_PENDING_VISUAL_NOT_STRICT';
  if(failed.length)process.exitCode=1;
}catch(error){proof.status='PRECONDITION_FAILURE';proof.error=String(error.stack||error);process.exitCode=1;}
finally{
  await browser?.close();await new Promise(resolve=>server?.close(resolve)??resolve());
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(proof,null,2)+'\n');console.log(proof.status);
}
