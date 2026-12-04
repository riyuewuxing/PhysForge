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
const OUT=path.resolve('artifacts/v4-b4-applicable-controls'), DIST=path.resolve('apps/web/dist');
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
  const proto=CanvasRenderingContext2D.prototype, paints=new WeakMap(), clicks=[],pointer=[];
  for(const kind of ['pointerdown','pointerup','wheel'])document.addEventListener(kind,e=>{if(e.target?.dataset?.testid==='simulation-canvas')pointer.push({kind,trusted:e.isTrusted,x:e.clientX,y:e.clientY});},true);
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
      theme:document.documentElement.dataset.theme,clicks:clicks.slice(),pointer:pointer.slice(),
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


const center=r=>({x:(r.l+r.r)/2,y:(r.t+r.b)/2});
async function newControls(p,c,sp){
 const {top,canvas,m}=await open(p,c,sp);
 c.phase='trusted physical mass drag';
 const start=await observe(p);
 assert.ok(start.massDot);
 const handle=center(start.massDot),ppm=2*(start.balls.pink.r-start.balls.pink.l);
 await p.mouse.move(handle.x,handle.y);await p.mouse.down();await p.mouse.move(handle.x,handle.y-ppm*.26);await p.mouse.up();
 await p.waitForFunction(m=>Number(document.querySelector('[data-testid=param-slider-massRatio]')?.value)===m,sp.mass+.5);
 assert.equal(Number(await m.inputValue()),sp.mass+.5);
 await settle(p);c.drag=await observe(p);
 assert.ok(c.drag.pointer.filter(e=>e.trusted&&e.kind.startsWith('pointer')).length>=2);
 assert.equal(c.drag.physics.t,0);
 await shot(p,c,sp.id+'--actual-mass-drag.png');
 await p.getByTestId('preset-select').selectOption(sp.id);await at(p,0);
 assert.equal(Number(await m.inputValue()),sp.mass);await settle(p);
 c.phase='ground to authored center-of-mass and return while paused';
 const ref=p.getByTestId('select-reference-frame');
 const ground=await observe(p);
 await ref.selectOption('center-of-mass');await settle(p);
 const com=await observe(p);assert.deepEqual(com.physics,ground.physics);
 const g=[center(ground.balls.blue).x,center(ground.balls.pink).x],v=[center(com.balls.blue).x,center(com.balls.pink).x];
 assert.ok(Math.abs(v[0]-g[0])>5,'real reference transform must move both painted balls');
 near(v[0]-g[0],v[1]-g[1],.3,'overall physical shape invariant in COM reference');
 await shot(p,c,sp.id+'--actual-com.png');
 await ref.selectOption('ground');await settle(p);
 const back=await observe(p);assert.deepEqual(back.physics,ground.physics);
 near(center(back.balls.blue).x,g[0],.3,'ground camera restored');
 c.reference={before:g,com:v,returned:[center(back.balls.blue).x,center(back.balls.pink).x]};
 c.phase='trusted wheel and pointer pan then reset view';
 const lane={x:ground.canvas.l+125,y:ground.canvas.t+135};
 await p.mouse.move(lane.x,lane.y);await p.mouse.wheel(0,-100);await settle(p);
 const zoom=await observe(p);assert.ok(zoom.camera.scale>back.camera.scale);
 assert.deepEqual(zoom.physics,ground.physics);
 await p.mouse.down();await p.mouse.move(lane.x+36,lane.y+20,{steps:4});await p.mouse.up();await settle(p);
 const pan=await observe(p);assert.deepEqual(pan.physics,ground.physics);
 near(pan.camera.offsetX-zoom.camera.offsetX,36,.3,'actual x pan');
 near(pan.camera.offsetY-zoom.camera.offsetY,20,.3,'actual y pan');
 await p.getByTestId('btn-reset-view').click();await settle(p);
 const reset=await observe(p);assert.deepEqual(reset.physics,ground.physics);
 c.camera={back:back.camera,zoom:zoom.camera,pan:pan.camera,reset:reset.camera};
 assert.deepEqual(reset.camera,ground.camera);
 c.phase='independent actual Channel A';
 await top.getByTestId('btn-step').click();await at(p,1/60);
 const hold=await state(canvas),a=p.getByTestId('scope-channel-a'),b=p.getByTestId('scope-channel-b');
 const before=await b.getAttribute('data-channel-key');
 const baselineA=await a.getAttribute('data-channel-key');
 await a.click();
 await settle(p);
 const after=await a.getAttribute('data-channel-key');
 assert.notEqual(after,baselineA);assert.ok(after);
 const scopeInk=await p.locator('[data-testid=uplot-container] canvas').evaluate(c=>{
  const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;
  for(let i=3;i<a.length;i+=4)if(a[i])n++;
  return n;
 });
 assert.ok(scopeInk>100,'actual scope canvas paints real data');
 assert.equal(await b.getAttribute('data-channel-key'),before);assert.deepEqual(await state(canvas),hold);
 c.scope={chosenA:after,unchangedB:before,simulatedT:hold.t,scopeInk};
 await shot(p,c,sp.id+'--actual-channel-a.png');
}
try{
 const d=list(DIST);proof.served={distSha:hash(JSON.stringify(d)),files:d.length,indexSha:hash(fs.readFileSync(path.join(DIST,'index.html')))};
 const shaFile=path.join(DIST,'t02-build-provenance.json');
 const stamp=JSON.parse(fs.readFileSync(shaFile));
 const rows=d.filter(x=>x[0]!=='t02-build-provenance.json');
 assert.equal(stamp.source,proof.originalCanonical);assert.equal(stamp.distSha256,hash(JSON.stringify(rows)));assert.equal(stamp.indexSha256,proof.served.indexSha);
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();proof.browser=browser.version();
 for(const sp of CASES)await useCase(sp.id+'-applicable-controls',1280,720,(p,c)=>newControls(p,c,sp));
 const failed=proof.cases.some(x=>x.status==='FAIL_RETAINED');
 proof.status=failed?'ACTUAL_PARTIALS_RETAINED':'ACTUAL_STOCK_B4_CONTROLS_SCOPED_PASS';
 if(failed)process.exitCode=1;
}catch(e){proof.status='PRECONDITION_FAILURE';proof.error=e.stack;process.exitCode=1;}
finally{await browser?.close();await new Promise(resolve=>server?.close(resolve)??resolve());fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(proof,null,2)+'\n');}
