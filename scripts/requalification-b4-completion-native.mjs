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
const OUT=path.resolve('artifacts/v4-b4-completion-native'), DIST=path.resolve('apps/web/dist');
const hash=x=>createHash('sha256').update(x).digest('hex');
const list=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?list(f):[[path.relative(DIST,f),hash(fs.readFileSync(f))]];
});
const proof={status:'STARTED',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  originalCanonical:'71937f2a0b23b448e9d5a8d7a641b989628472db',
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


const mid=b=>({x:(b.l+b.r)/2,y:(b.t+b.b)/2});
const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
async function visual(p,c,sp,width,height,theme){
 await open(p,c,sp,theme);
 await p.getByTestId('btn-fullscreen-speech').click();
 const transport=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
 await transport.waitFor();await settle(p);
 const pauseAt=async t=>{await transport.click();await p.waitForFunction(v=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b4Rendered||'null')?.t>=v,t);await transport.click();await settle(p);};
 c.observations=[];
 for(const [kind,t] of [['contact',.73],['near-right',sp.e===1?1.76:3.95]]){
  c.phase=kind;
  await pauseAt(t);
  const w=await observe(p),speeds=w.labels.filter(x=>/^球[12]/.test(x.text)),mass=w.labels.find(x=>x.text.startsWith('m₂='));
  const left=w.walls[0],right=w.walls[1];assert.ok(left&&right&&speeds.length===2&&mass);
  const item={kind,t:w.physics.t,speeds,mass,balls:w.balls,walls:w.walls,inkGap:gap(...speeds),canvas:w.canvas,viewport:[width,height]};
  item.massRail=Math.min(mass.l-left.r,right.l-mass.r);
  item.minClear=Math.min(...speeds.flatMap(l=>[gap(l,w.balls.pink),gap(l,w.balls.blue),gap(l,mass),l.l-left.r,right.l-l.r]));
  item.chrome=w.observations.labelChrome.filter(([name])=>/^球[12]|^m₂=/.test(name));
  c.observations.push(item);
  await shot(p,c,sp.id+'--'+width+'-'+theme+'-'+kind+'.png');
  assert.ok(item.speeds.every(l=>Number(l.font.match(/(d+)px/)?.[1])>=14));
  assert.ok(item.massRail>=4&&item.minClear>=4&&item.inkGap>=4&&!item.chrome.length,JSON.stringify(item));
 }
}
async function ruler(p,c,sp){
 await open(p,c,sp);
 const start=await observe(p), a=mid(start.balls.blue),b=mid(start.balls.pink);
 const tool=p.getByTestId('btn-tool-ruler');
 if(await tool.isVisible())await tool.click();
 else {await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-menu-tool-ruler').click();if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();}
 const targets=[a,b], holds=[];
 for(let k=0;k<2;k++){
  const handle=p.getByTestId('ruler-handle-'+k),box=await handle.boundingBox();
  assert.ok(box,'actual SVG measuring handle');
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();
  await p.mouse.move(targets[k].x,targets[k].y,{steps:5});await p.mouse.up();await settle(p);
  holds.push(await handle.boundingBox());
 }
 const reading=await p.getByTestId('ruler-measurement').textContent();
 await shot(p,c,sp.id+'--actual-center-to-center-ruler.png');
 assert.match(reading,/2.40d*s*m/);
 assert.deepEqual((await observe(p)).physics,start.physics);
 c.actual={centres:targets,handles:holds,reading};
}
try{
 const d=list(DIST),idx=hash(fs.readFileSync(path.join(DIST,'index.html')));
 const stamp=JSON.parse(fs.readFileSync(path.join(DIST,'t02-build-provenance.json'),'utf8'));
 assert.equal(stamp.source,proof.originalCanonical);assert.equal(stamp.indexSha256,idx);assert.equal(stamp.distSha256,hash(JSON.stringify(d.filter(x=>x[0]!=='t02-build-provenance.json'))));
 proof.build=stamp;
 const host=await startDistServer();server=host.server;origin=host.origin;
 browser=await launchBrowser();proof.browser=browser.version();
 for(const sp of CASES){
  for(const [width,height,theme] of [[1920,1080,'projector'],[2560,1440,'chalkboard']]){
   await useCase(sp.id+'-'+width, width,height,(p,c)=>visual(p,c,sp,width,height,theme));
  }
  await useCase(sp.id+'-ruler-studio',1280,720,(p,c)=>ruler(p,c,sp));
 }
 const failed=proof.cases.some(x=>x.status==='FAIL_RETAINED');proof.status=failed?'ACTUAL_PARTIALS_RETAINED':'PASS_MEDIUM_SIZES_AND_VIRTUAL_RULER_B4';
 if(failed)process.exitCode=1;
}catch(e){proof.status='PRECONDITION_FAILURE';proof.error=e.stack;process.exitCode=1;}
finally{await browser?.close();await new Promise(resolve=>server?.close(resolve)??resolve());fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(proof,null,2)+'\n');}
