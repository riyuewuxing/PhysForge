import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='mech-shm-resonance',PRESET='zero-angle-equilibrium',BASE='074f5e366935d201121320458217490ef97591d7',SEAL='84a7db8422c593cd85748a2c4f38fad6e3549117',title='零初角 · 稳定平衡';
const OUT=path.resolve('artifacts/v4-m11-luna-a-zero-print-step'),dist=path.resolve('apps/web/dist');
const deps=[["apps/web/src/App.tsx","86c02c53ec759e3e33464bf9df6c0429f9fb922e"],["apps/web/src/store/useClassroomStore.ts","69222fbabb9eaf071402be4d304d442b7c673092"],["apps/web/src/components/SimulationStage.tsx","ceafaf4c04bd527961d7969020d7bc2b1f0a1fcd"],["apps/web/src/components/RightControlPanel.tsx","8f7a2b7c48933eeb0c85de0e4e9f0f3c5fc96f93"],["apps/web/src/components/ExportStudioDrawer.tsx","ba24dc7b11c8422f774dc0c99d9d95d42e5b620b"],["apps/web/src/presentation/StoryStageHud.tsx","e7e95993e4993d85af35144359fa032e24d91e2e"],["apps/web/src/stage/RulerToolboxOverlay.tsx","52ac52b17efd7458bb65bfb4b4dd9f741cc1e718"],["packages/export-studio/src/svgRenderer.ts","d3b6115240e8019d0ccc101fe49027a8eeb483ce"],["packages/sim-sdk/src/storyRunner.ts","50f31e2043320ce321b9c5bc0aae4f59b1a6e684"],["simulations/mech-shm-resonance/plugin.ts","50bf45b6e054725bd3ecbe31f50355a0fcdedab0"],["simulations/mech-shm-resonance/presets.ts","a8cd62d11ea7a31cc1c644fda5d01702c74907c4"],["simulations/mech-shm-resonance/diagramGeometry.ts","7c402d6e919e1c9ad149f66453329c6dd6ea2841"],["simulations/mech-shm-resonance/engine.ts","716bf8e8ee0c98ee42a2ca418c539185c7780699"],["simulations/mech-shm-resonance/bobStudioFit.ts","f22b747612108d5cd10f99d1eeea7f20766768b0"]],git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const report={head:git('rev-parse','HEAD'),base:BASE,nativePreimage:[47418749997,15883983880],deps,scope:'Exact zero worksheet delta and outstanding Web Step/plot; no repeated Story/ruler/pointer',cases:{},screens:{}};
const test=(p,id)=>p.getByTestId(id);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(a,b,k,tol=2e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,k+': '+JSON.stringify({actual:a,expected:b,tol}));
const state=(p)=>test(p,'simulation-canvas').evaluate(c=>JSON.parse(c.dataset.shmRendered||'null'));
const snap=p=>p.evaluate(()=>window.w11.peek());
const getRect=(a,b)=>{const x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);return x>0&&y>0?[x,y]:null;};
function eq(s,t=0){
 assert.equal(s.mode,'pendulum-compare');near(s.t,t,'actual elapsed time');
 for(const k of ['initialAngleDeg','dampingGamma','driveAccelAmp','thetaRad','thetaDeg','thetaLinearRad','thetaLinearDeg','omega','kineticEnergy','potentialEnergy','mechanicalEnergy','driveWorkJ','heatLostJ','energyResidual','referenceCircleX','referenceCircleY','referenceCircleRadius','measuredPeriod'])assert.ok(s[k]===0,k+' exactly zero');
 assert.ok(!Object.hasOwn(s,'upwardZeroCrossingTime'),'zero equilibrium is not a zero crossing');
 near(s.lengthL,1,'nominal 1m');near(s.massM,1,'1 kg');near(s.gravityG,9.8,'g');near(s.tensionN,9.8,'vertical rigid reaction');near(s.w0,Math.sqrt(9.8),'analytic small-disturbance w0');
}
async function wait(p,t=0,angle=0){
 await p.waitForFunction(({t,angle})=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered||'null');return s?.mode==='pendulum-compare'&&s.initialAngleDeg===angle&&Math.abs(s.t-t)<1e-10;},{t,angle});
 await settle(p);const s=await state(p);if(angle===0)eq(s,t);return s;
}
function install(){
 const all=new WeakMap(),inputs=[];
 const test=id=>document.querySelector('[data-testid="'+id+'"]'),css=s=>String(s).toLowerCase().replace(/\s+/g,'');
 const colors={ink:['#e2e8f0','#0f172a'],blue:['#38bdf8','#0369a1'],pink:['#f472b6','#be185d'],green:['#4ade80','#166534']};
 const pos=(m,x,y)=>m.transformPoint({x,y}).toJSON(),box=(m,x,y,w,h)=>{const a=pos(m,x,y),b=pos(m,x+w,y+h);return {left:a.x,top:a.y,right:b.x,bottom:b.y};};
 let serial=0;
 for(const k of ['fillRect','beginPath','moveTo','lineTo','roundRect','arc','fill','stroke','fillText']){
  const proto=CanvasRenderingContext2D.prototype,f=proto[k];
  proto[k]=function(...z){
   const c=this.canvas;
   if(c.dataset.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='mech-shm-resonance'){
    const [x,y,a,b,e]=z,m=this.getTransform(),j=Math.hypot(m.a,m.b);
    if(k==='fillRect'&&x===0&&y===0&&Math.abs(m.a*a-c.width)<2&&Math.abs(m.d*b-c.height)<2)all.set(c,{serial:++serial,text:{},points:[],mark:1+Math.max(0,Math.min(.56,(Math.min(c.clientWidth/1600,c.clientHeight/850)-1)*.4))});
    const q=all.get(c);
    if(q){
     if(k==='beginPath'){q.points=[];q.arc=null;}
     if((k==='moveTo'||k==='lineTo')&&q.points.length<3)q.points.push(pos(m,x,y));
     if(k==='arc'&&b===0&&Math.abs(e-2*Math.PI)<1e-6)q.arc={...pos(m,x,y),r:a*j,local:a};
     if(k==='roundRect'&&a===238&&b===184)q.card=box(m,x,y,a,b);
     if(k==='fill'&&q.arc&&z.length===0){
      const col=css(this.fillStyle);
      if((colors.blue.includes(css(this.shadowColor))&&typeof this.fillStyle==='object')||col==='#bae6fd')q.bob=q.arc;
      if(colors.ink.includes(col)&&Math.abs(q.arc.local-4*q.mark)<.12)q.pivot=q.arc;
      if(colors.green.includes(col)&&q.arc.local===4)q.greenPoint=q.arc;
      if(colors.green.includes(col)&&q.arc.local===3)q.greenProjection=q.arc;
     }
     if(k==='stroke'&&z.length===0){
      const col=css(this.strokeStyle);
      if(q.points.length===2&&colors.ink.includes(col)&&Math.abs(this.lineWidth-2.2*q.mark)<.035)q.rod=q.points.slice();
      if(q.points.length===2&&colors.pink.includes(col)&&Math.abs(this.lineWidth-1.6)<1e-6&&this.getLineDash().length)q.ghost=q.points.slice();
      if(q.arc?.local===48&&colors.green.includes(col))q.circle=q.arc;
     }
     if(k==='fillText'){
      const text=String(x),key=text.startsWith('理想刚性杆')?'rod':text.startsWith('线性参考圆')?'card':text.startsWith('A = ')?'A':text.startsWith('X = Lθlin')?'X':
        /^θ₀=\d+°$/.test(text)?'handle':text.startsWith('随动参考系锁定:')?'follow':null;
      if(key){
       const d=this.measureText(text);
       q.text[key]={text,px:(Number(this.font.match(/([\d.]+)px/)?.[1])||0)*j,
        rect:box(m,y-d.actualBoundingBoxLeft,a-d.actualBoundingBoxAscent,d.actualBoundingBoxLeft+d.actualBoundingBoxRight,d.actualBoundingBoxAscent+d.actualBoundingBoxDescent)};
      }
     }
    }
   }
   return f.apply(this,z);
  };
 }
 for(const k of ['click','keydown','change','input','pointerdown','pointerup','pointermove','wheel'])document.addEventListener(k,e=>{
  if(k==='pointermove'&&!e.buttons)return;
  const el=e.target?.closest?.('button,select,input,canvas,[data-testid]')||e.target;
  if(el?.tagName)inputs.push({k,id:el.dataset?.testid,aria:el.getAttribute?.('aria-label'),value:el.value,key:e.key,x:e.clientX,y:e.clientY,
    trusted:e.isTrusted,captured:k.startsWith('pointer')?Boolean(e.target.hasPointerCapture?.(e.pointerId)):undefined});
 },true);
 const rect=n=>n?.getBoundingClientRect().toJSON()??null;
 window.w11={inputs,peek:()=>{
  const c=test('simulation-canvas'),f=c&&all.get(c);if(!f?.pivot||!f?.bob||!f?.rod||!f?.ghost||!f?.card||!f?.greenPoint)return null;
  return {f,canvas:rect(c),size:[c.width,c.height],dpr:devicePixelRatio,theme:document.documentElement.dataset.theme,
    bounds:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption','right-control-panel','floating-scope-dock','topbar'].map(id=>[id,rect(test(id))]).filter(([,q])=>q?.width&&q?.height)),
    followLayout:JSON.parse(c.dataset.m11FollowCardLayout||'null'),state:JSON.parse(c.dataset.shmRendered||'null')};
 }};
}
const cssPoint=(q,pt)=>[q.canvas.left+pt.x*q.canvas.width/q.size[0],q.canvas.top+pt.y*q.canvas.height/q.size[1]];
const cssRect=(q,r)=>({left:q.canvas.left+r.left*q.canvas.width/q.size[0],top:q.canvas.top+r.top*q.canvas.height/q.size[1],
 right:q.canvas.left+r.right*q.canvas.width/q.size[0],bottom:q.canvas.top+r.bottom*q.canvas.height/q.size[1]});
const disc=b=>({left:b.x-b.r,top:b.y-b.r,right:b.x+b.r,bottom:b.y+b.r});
function checkFrame(q,{angle=0}={}){
 assert.ok(q&&q.state);
 const f=q.f;
 if(angle===0)eq(q.state,q.state.t);
 near(f.pivot.x,f.rod[0].x,'true pivot x',.12);near(f.pivot.y,f.rod[0].y,'true pivot y',.12);
 near(f.bob.x,f.rod[1].x,'native rod reaches true bob x',.12);near(f.bob.y,f.rod[1].y,'native rod reaches true bob y',.12);
 near(Math.atan2(f.bob.x-f.pivot.x,f.bob.y-f.pivot.y),q.state.thetaRad,'actual painted angle',3e-4);
 if(angle===0){
  assert.equal(f.circle,undefined,'no actual circle at exact zero');assert.equal(f.greenProjection,undefined,'no duplicate projection illusion');
  assert.deepEqual(f.rod,f.ghost);assert.equal(f.text.A.text,'A = 0.000 m');assert.equal(f.text.X.text,'X = Lθlin = 0.000 m');
 }else assert.ok(f.circle&&f.greenProjection,'true bounded perturbation brings reference circle to life');
 const rig=cssRect(q,{left:Math.min(...f.rod.map(p=>p.x))-1,top:Math.min(...f.rod.map(p=>p.y))-1,right:Math.max(...f.rod.map(p=>p.x))+1,bottom:Math.max(...f.rod.map(p=>p.y))+1});
 const things={rod:rig,bob:cssRect(q,disc(f.bob)),pivot:cssRect(q,disc(f.pivot)),card:cssRect(q,f.card),point:cssRect(q,disc(f.greenPoint)),
   ...Object.fromEntries(Object.entries(f.text).filter(([k])=>k!=='handle'&&k!=='follow').map(([k,x])=>[k==='card'?'cardTitle':k==='rod'?'rodTitle':k,cssRect(q,x.rect)]))};
 const intersects=[];
 for(const [n,shape] of Object.entries(things))for(const [id,ob] of Object.entries(q.bounds)){
   if(id==='story-caption')continue;
   const hit=getRect(shape,ob);if(hit)intersects.push({what:n,id,hit});
 }
 const rod=[cssPoint(q,f.pivot),cssPoint(q,f.bob)],length=Math.hypot(rod[0][0]-rod[1][0],rod[0][1]-rod[1][1]);
 return {rod,cssLength:length,items:things,intersects,markCss:Object.fromEntries(Object.entries(f.text).map(([k,x])=>[k,x.px/q.dpr]))};
}
const inventory=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(d,e.name);return e.isDirectory()?inventory(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
const shot=async(p,n,loc)=>{const b=await (loc||p).screenshot({path:path.join(OUT,n),timeout:12000});report.screens[n]={sha:sha(b),size:[b.readUInt32BE(16),b.readUInt32BE(20)]};};
let browser,server,origin,failed=false;fs.mkdirSync(OUT,{recursive:true});
async function one(name,v,fn,theme='chalkboard'){
 const row=report.cases[name]={errors:[],outside:[],phase:'load exact stock zero',status:'ACTIVE'};
 const context=await browser.newContext({viewport:{width:v[0],height:v[1]},deviceScaleFactor:v[2],locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
 await context.addInitScript(install);const p=await context.newPage();p.setDefaultTimeout(11000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(origin+'/'))row.outside.push(e.url());});
 try{
  await p.goto(origin+'/PhysForge/?model='+MODEL);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
  await test(p,'preset-select').selectOption(PRESET);row.initial=await wait(p);
  const menu=test(p,'btn-tools-menu');
  if((await p.locator('html').getAttribute('data-theme'))!==theme){
   await menu.click();await test(p,'btn-theme').click();
   if(await menu.getAttribute('aria-expanded')==='true')await menu.click();
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);await settle(p);
  }
  await fn(p,row);assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);row.status='OBSERVED';
 }catch(e){failed=true;row.status='HOLD';row.error=String(e.stack||e);try{await shot(p,name+'-first-unexpected.png');}catch{}}
 finally{try{row.trusted=(await p.evaluate(()=>window.w11.inputs)).filter(e=>e.trusted);}catch{}await context.close();}
}
async function onlineStep(p,row){
 const q=await snap(p);row.phase='actual web paused step / empty measured display independent of actual reference period';
 const c=test(p,'simulation-canvas');
 await c.evaluate(e=>{const ctx=e.getContext('2d');window.w11.before=ctx.getImageData(0,0,e.width,e.height).data;});
 await test(p,'btn-step').click();row.step=await wait(p,1/60);
 row.frame=checkFrame(await snap(p));
 const after=await snap(p);
 const bob=q.f.bob;
 const label=q.f.text.handle?.rect;
 assert.equal(q.f.text.handle?.text,'θ₀=0°');
 assert.equal(after.f.text.handle,undefined);
 row.pixelDelta=await c.evaluate((e,{bob,label})=>{
  const b=window.w11.before,a=e.getContext('2d').getImageData(0,0,e.width,e.height).data;
  const hit=(x,y)=>x>=label.left-2&&x<=label.right+2&&y>=label.top-2&&y<=label.bottom+2;
  let n=0,outer=0,bodyOnly=0,handleInk=0,bad=[],rh=[e.width,e.height,-1,-1];
  for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]){
   const j=i/4,x=j%e.width,y=Math.floor(j/e.width);n++;rh=[Math.min(rh[0],x),Math.min(rh[1],y),Math.max(rh[2],x),Math.max(rh[3],y)];
   if(Math.hypot(x-bob.x,y-bob.y)<=bob.r+3)bodyOnly++;
   else if(hit(x,y))handleInk++;
   else{outer++;if(bad.length<12)bad.push([x,y]);}
  }return {n,outer,bodyOnly,handleInk,bad,rh,bob,label};
 },{bob,label});
 assert.deepEqual([after.f.pivot,after.f.bob,after.f.card,after.f.greenPoint],[q.f.pivot,q.f.bob,q.f.card,q.f.greenPoint]);
 assert.ok(row.pixelDelta.bodyOnly>0&&row.pixelDelta.handleInk>0,'native release affordance really disappears in valid elapsed history');
 assert.equal(row.pixelDelta.outer,0,'raw changes strictly at last release handle indicator and its actual text ink');
 assert.deepEqual(row.frame.rod,checkFrame(q).rod);
 const r=test(p,'shm-readouts');
 await p.waitForFunction(t=>Math.abs(Number(document.querySelector('[data-testid=shm-readouts]')?.dataset.sampleTime)-t)<1e-10,1/60);
 assert.equal(await test(p,'shm-measuredPeriod').count(),0);row.readout=await r.innerText();
 row.phase='actual uPlot and same 1/60 elapsed sample';
 const plot=test(p,'uplot-container');
 if(!await plot.isVisible()&&await test(p,'btn-expand-oscilloscope').isVisible())await test(p,'btn-expand-oscilloscope').click();
 await p.waitForFunction(()=>{const o=document.querySelector('[data-testid=uplot-container]');return o&&Math.abs(Number(o.dataset.lastSampleT)-1/60)<1e-10;});
 const plotFacts=()=>plot.evaluate(e=>{
  const root=e.querySelector('.uplot'),key=Object.getOwnPropertyNames(e).find(k=>k.startsWith('__reactFiber$'));
  for(let a=e[key],n=0;a&&n<60;a=a.return,n++)for(const q of [a,a.alternate])for(let h=q?.memoizedState,j=0;j<500&&h;h=h.next,j++){
    const z=h.memoizedState?.current;if(z?.root===root&&typeof z.setData==='function')return {rows:z.data.map(x=>Array.from(x)),axes:z.axes.map(a=>a.scale),series:z.series.map(a=>({label:a.label,scale:a.scale})),time:z.scales.x.time,channelA:e.dataset.plotChannelA,channelB:e.dataset.plotChannelB};
  }return null;
 });
 row.chart=await plotFacts();
 assert.ok(row.chart&&row.chart.time===false);assert.deepEqual(row.chart.rows,[[0,1/60],[0,0],[0,0]]);
 assert.equal(row.chart.channelA,'thetaRad');assert.equal(row.chart.channelB,'thetaLinearRad');
 assert.deepEqual(row.chart.axes,['x','y']);
 const chan=test(p,'scope-channel-a');
 const switchTo=async k=>{
  for(let i=0;i<4&&(await chan.getAttribute('data-channel-key'))!==k;i++)await chan.click();
  assert.equal(await chan.getAttribute('data-channel-key'),k);
  await p.waitForFunction(k=>document.querySelector('[data-testid=uplot-container]')?.dataset.plotChannelA===k,k);
  return plotFacts();
 };
 row.omegaScope=await switchTo('omega');assert.deepEqual(row.omegaScope.rows,row.chart.rows);
 assert.deepEqual(row.omegaScope.axes,['x','y','y2']);
 assert.ok(row.omegaScope.series[1].label.includes('(rad/s)'));
 assert.ok(row.omegaScope.series[2].label.includes('(rad)'));
 await shot(p,'zero-web-real-step-and-mixed-units.png');
 assert.deepEqual(await switchTo('thetaRad'),row.chart);
 assert.deepEqual(await wait(p,1/60),row.step);
}
function svgFacts(e){
 return {viewBox:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(n=>{const b=n.getBBox();return {text:n.textContent,x:+n.getAttribute('x'),y:+n.getAttribute('y'),box:[b.x,b.y,b.width,b.height]};}),
  geom:[...e.querySelectorAll('line,circle,path')].map(n=>[n.localName,[...n.attributes].map(a=>[a.name,a.value])])};
}
async function print(p,row){
 row.phase='actual composed svg preview and user native download at equilibrium';
 if(await test(p,'btn-export-studio').isVisible())await test(p,'btn-export-studio').click();
 else {await test(p,'btn-tools-menu').click();await test(p,'btn-export-studio-menu').click();}
 const svg=test(p,'svg-preview-box').locator('svg');await svg.waitFor();await settle(p);
 row.print=await svg.evaluate(svgFacts);await shot(p,'zero-native-black-white-svg.png',svg);
 const ev=p.waitForEvent('download');await test(p,'btn-download-svg').click();const dl=await ev;
 assert.equal(dl.suggestedFilename(),MODEL+'-diagram.svg');const pathSvg=path.join(OUT,'zero-actual-user-export.svg');await dl.saveAs(pathSvg);
 const bytes=fs.readFileSync(pathSvg);row.rawSvg={sha:sha(bytes),size:bytes.length};
 const xml=await p.evaluate(text=>new XMLSerializer().serializeToString(new DOMParser().parseFromString(text,'image/svg+xml').documentElement),bytes.toString());
 assert.equal(xml,await svg.evaluate(e=>new XMLSerializer().serializeToString(e)));
 assert.equal(row.print.viewBox,'0 0 640 440');assert.deepEqual(await state(p),row.initial);
 const prior=fs.readFileSync('simulations/mech-shm-resonance/evidence/m11-zero-real-before-print.svg','utf8');
 assert.equal(sha(prior),'9868e794ccd4eb9980ff436f508109aca3b57f1f5c42f602e177ea248702c506');
 const bare=new RegExp('^.*<path d="M 296\\.838 133\\.29 A 51\\.692 51\\.692 0 0 0 296\\.838 133\\.29".*\\n','m');
 assert.ok(bare.test(prior));assert.ok(!bare.test(bytes.toString()));
 const glyph=/^\s*<text\b[^\n]+<\/text>\n/gm;
 assert.equal(bytes.toString().replace(glyph,''),prior.replace(glyph,'').replace(bare,''),'every physical geometry and frame element unchanged');
 assert.deepEqual(row.print.labels.map(x=>x.text),['θ = 0° · 静止平衡','L = 1.0 m · ω₀ = 3.13 rad/s']);
 const [z,l]=row.print.labels,axis=320;
 const gaps={left:axis-z.box[0]-z.box[2],right:l.box[0]-axis};
 assert.ok(gaps.left>=30&&gaps.right>=50);row.print.gaps=gaps;
 const circles=row.print.geom.filter(x=>x[0]==='circle').map(([,x])=>Object.fromEntries(x));
 assert.equal(circles.length,2);assert.equal(circles[0].cx,circles[1].cx);assert.equal(circles[0].cy,circles[1].cy);
 assert.ok(!row.print.labels.some(x=>/周期|T₀|T=/.test(x.text)));
}
try{
 for(const [f,h] of deps)if(!f.endsWith('mech-shm-resonance/plugin.ts'))assert.equal(git('rev-parse','HEAD:'+f),h,f);
 report.plugin=git('rev-parse','HEAD:simulations/mech-shm-resonance/plugin.ts');
 report.build={source:report.head,distSha256:sha(JSON.stringify(inventory(dist))),indexSha256:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const s=await startDistServer();server=s.server;origin=s.origin;browser=await launchBrowser();report.browser=browser.version();
 await one('true-step-uplot',[1280,720,1],onlineStep);
 await one('native-print',[1280,720,1],print);
}catch(e){report.firstFatal=String(e.stack||e);failed=true;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));await browser?.close();if(server)await new Promise(r=>server.close(r));}
if(failed){console.error(JSON.stringify({fatal:report.firstFatal,cases:Object.fromEntries(Object.entries(report.cases).map(([k,r])=>[k,[r.phase,r.status,r.error]]))}));process.exitCode=1;}
