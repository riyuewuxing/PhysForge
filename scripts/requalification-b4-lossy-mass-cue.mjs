import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL='builder-mechanics-lab', CASES=[
  {id:'inelastic-collision',e:0,mass:2,title:'完全非弹性碰撞'}
];
const OUT=path.resolve('artifacts/v4-b4-lossy-mass-cue'), DIST=path.resolve('apps/web/dist');
const hash=x=>createHash('sha256').update(x).digest('hex');
const list=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?list(f):[[path.relative(DIST,f),hash(fs.readFileSync(f))]];
});
const proof={status:'STARTED',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  originalCanonical:'6ce73035411ddefaa9dfc6501412bb10d3e81a81',
  before:{source:'b5cbc6b4f5ecf0b2fa29c6748eefc586cad499a8',run:47403167814,artifact:15878268704,
    sha256:'c215d116674ae7bd531deb0d3245bd48d7e2f240e773a83bb60cc7259b99e2d3'},
  excludes:['other presets and scenarios','continuous animation recordings','physical projector or printer','release'],cases:[]};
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
            paints.set(c,{arc:null,balls:{},walls:[],labels:[],dots:[]});
          const row=paints.get(c);
          if(row){
            if(method==='beginPath')row.arc=null;
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
              row.arc={cx,cy,rx,ry,l:cx-rx,r:cx+rx,t:cy-ry,b:cy+ry};
            }
            if(method==='fill'&&row.arc&&(kind==='blue'||kind==='pink')){
              // The shell also draws a much smaller pink interactive marker.
              // The largest same-color painted circle is the physical ball.
              if(row.arc.rx>(row.balls[kind]?.rx??0))row.balls[kind]=row.arc;
              if(row.arc.rx>=5&&row.arc.rx<16&&kind==='pink')row.dots.push(row.arc);
            }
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
      canvas:asRect(host),size:[c.width,c.height],chrome,labels,walls,balls,massDot:trace.dots.length?canvasToPage(trace.dots.at(-1)):null,
      theme:document.documentElement.dataset.theme,clicks:clicks.slice(),
      observations:{
        labelChrome:labels.flatMap(q=>Object.entries(chrome).filter(([,e])=>intersect(q,e)).map(([id])=>[q.text,id])),
        labelCanvas:labels.filter(q=>q.l<host.left||q.r>host.right||q.t<host.top||q.b>host.bottom).map(q=>q.text),
        labelOtherInk:labels.flatMap((q,i)=>labels.slice(i+1).filter(e=>intersect(q,e)).map(e=>[q.text,e.text])),
        bodyChrome:Object.entries(balls).flatMap(([id,q])=>Object.entries(chrome).filter(([,e])=>intersect(q,e)).map(([name])=>[id,name]))
      }};
  };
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

function prove(c,where,w){
  c.poses??=[];c.poses.push({where,w});
  const speeds=w.labels.filter(x=>x.text.startsWith('球'));
  const mass=w.labels.filter(x=>x.text.startsWith('m₂='));
  const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
  assert.equal(speeds.length,2);assert.ok(mass.length>0,'live mass caption/hover');
  assert.ok(speeds.every(q=>/^bold 22px /.test(q.font)),JSON.stringify(speeds));
  const [left,right]=w.walls;
  assert.ok(w.massDot,'the control remains painted at its actual anchor');
  assert.equal(mass.length,1);
  assert.ok(mass[0].l>=left.r+6&&mass[0].r<=right.l-6,'mass caption must remain inside both plates '+JSON.stringify({mass,left,right}));
  assert.ok(mass[0].r+6<=w.massDot.l,'wide e=0 label must stay on the same inboard side of the control');
  assert.ok(speeds.every(q=>!q.text.includes('=-0.00 ')),'negative rounded zero is not a directional readout');
  assert.ok(w.balls.blue.r-w.balls.blue.l>100&&w.balls.pink.r-w.balls.pink.l>100,'large recorded arcs are the true bodies');
  for(const q of speeds){
    assert.ok(q.l>=left.r+5.5&&q.r<=right.l-5.5,'22px ink must remain inside the actual visible plates');
    for(const b of [...mass,...Object.values(w.balls)])assert.ok(gap(q,b)>=4,'label collides with actual mass ink or sphere '+JSON.stringify({q,b}));
  }
  assert.ok(gap(speeds[0],speeds[1])>=4,'actual speed labels collide');
  assert.deepEqual(w.observations.labelCanvas,[]);
  assert.ok(!w.observations.labelChrome.some(x=>x[0].startsWith('球')),'actual speed text hits presentation chrome');
  c.poses.at(-1).clearances={
    speedGap:gap(speeds[0],speeds[1]),
    massToRightSteel:right.l-mass[0].r,
    massToAnchor:w.massDot.l-mass[0].r,
    minMassGap:Math.min(...speeds.flatMap(x=>mass.map(y=>gap(x,y)))),
    minBallGap:Math.min(...speeds.flatMap(x=>Object.values(w.balls).map(y=>gap(x,y)))),
    minSteelGap:Math.min(...speeds.flatMap(x=>[x.l-left.r,right.l-x.r]))
  };
}
async function inDense(p,c,sp){
  await open(p,c,sp,'projector');
  const full=p.getByTestId('fullscreen-controls'),cv=p.getByTestId('simulation-canvas');
  await p.getByTestId('btn-fullscreen-speech').click();await full.waitFor();await at(p,0);await settle(p);
  runPhase(c,'3840-stock-start');
  const first=await observe(p);
  await shot(p,c,sp.id+'--dense-stock.png');
  prove(c,'stock',first);
  const play=full.getByTestId('btn-play-pause');
  async function pauseAt(t){
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await play.click();
    await p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b4Rendered||'null')?.t>=t,t);
    assert.equal(await play.getAttribute('aria-label'),'暂停');
    await play.click();await settle(p);
    assert.equal(await play.getAttribute('aria-label'),'运行');
    return observe(p);
  }
  runPhase(c,'3840-real-near-contact');
  const nearContact=await pauseAt(.71);
  await shot(p,c,sp.id+'--dense-near-contact.png');
  const [a,b]=[nearContact.balls.blue,nearContact.balls.pink];
  const separation=(b.l+b.r-a.l-a.r)/2;
  assert.ok(nearContact.physics.t>=.71&&nearContact.physics.t<.98&&separation>100&&separation<310,
    'actual pause must place both real ball captions in the crowding range '+JSON.stringify({separation,t:nearContact.physics.t}));
  prove(c,'near-contact',nearContact);
  runPhase(c,'3840-known-right-lane-and-trusted-hover');
  const right=await pauseAt(sp.e===1?1.78:3.93);
  prove(c,'near-right',right);
  assert.ok(right.walls[1].l-right.balls.pink.r<100,'actual target is close to right plate');
  assert.ok(right.massDot,'real painted m2 handle observed');
  const dot=right.massDot;
  await p.mouse.move((dot.l+dot.r)/2,(dot.t+dot.b)/2);await settle(p);
  const hover=await observe(p);
  await shot(p,c,sp.id+'--dense-right-target-hover.png');
  assert.deepEqual(hover.physics,right.physics,'hover must keep physical pose');
  assert.deepEqual(hover.camera,right.camera,'hover must keep camera');
  assert.ok(hover.labels.filter(x=>x.text.startsWith('球')).every(x=>x.text.includes('=0.00 ')),'the final arrested pair must read zero without negative sign');
  assert.ok(hover.labels.some(x=>x.text.startsWith('m₂=')&&/^bold 12px /.test(x.font)),'actual m2 hover label was painted');
  assert.deepEqual(hover.labels.filter(x=>x.text.startsWith('球')),right.labels.filter(x=>x.text.startsWith('球')),'hover must not shift classroom caption');
  prove(c,'right-hover',hover);
}

async function compactNegative(p,c,sp,old){
  await open(p,c,sp);
  runPhase(c,'same-pose-compact-layout-exact-negative');
  const now=await observe(p);
  assert.deepEqual(now.camera,old.camera);
  assert.deepEqual(now.labels,old.labels,'all stock compact captions/positions byte exact');
  assert.deepEqual(now.physics,old.physics);
  c.same={ink:now.labels,state:now.physics,camera:now.camera};
}

try{
  const d=list(DIST);proof.served={distSha:hash(JSON.stringify(d)),files:d.length,indexSha:hash(fs.readFileSync(path.join(DIST,'index.html'))),
    plugin:execFileSync('git',['hash-object','simulations/mech-free-sandbox/plugin.ts'],{encoding:'utf8'}).trim(),
    stage:execFileSync('git',['rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'],{encoding:'utf8'}).trim()};
  const beforeBytes=fs.readFileSync('artifacts/b4-pair-before/report.json');
  assert.equal(hash(beforeBytes),proof.before.sha256);
  const before=JSON.parse(beforeBytes);
  const host=await startDistServer();server=host.server;origin=host.origin;
  browser=await launchBrowser();proof.browser=browser.version();
  for(const sp of CASES){
    await useCase(sp.id+'--native-4K-captions',3840,2160,(p,c)=>inDense(p,c,sp));
    await useCase(sp.id+'--compact-negative',1280,720,(p,c)=>
      compactNegative(p,c,sp,before.cases.find(x=>x.name===sp.id+'--workbench').first));
  }
  const failed=proof.cases.filter(x=>x.status==='FAIL_RETAINED');
  proof.status=failed.length?'ACTUAL_PARTIAL_FAILURE_RETAINED':'ACTUAL_4K_STOCK_LOSSY_CUE_AND_COMPACT_NEGATIVE_PENDING_VISUAL';
  if(failed.length)process.exitCode=1;
}catch(error){proof.status='PRECONDITION_FAILURE';proof.error=String(error.stack||error);process.exitCode=1;}
finally{
  await browser?.close();await new Promise(resolve=>server?.close(resolve)??resolve());
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(proof,null,2)+'\n');console.log(proof.status);
}
