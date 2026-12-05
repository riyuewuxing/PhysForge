import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='mech-shm-resonance',PRESET='small-angle-pendulum-reference',BASE='074f5e366935d201121320458217490ef97591d7',SEAL='84a7db8422c593cd85748a2c4f38fad6e3549117',title='零初角 · 稳定平衡';
const OUT=path.resolve('artifacts/v4-m11-small-angle-native'),dist=path.resolve('apps/web/dist');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const report={head:git('rev-parse','HEAD'),scope:'Exact 2 degree pendulum and independent reference, real visual and clock diagnostic; reuse published physics.',cases:{},screens:{}};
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
 const row=report.cases[name]={errors:[],outside:[],phase:'load exact stock two degrees',status:'ACTIVE'};
 const context=await browser.newContext({viewport:{width:v[0],height:v[1]},deviceScaleFactor:v[2],locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
 await context.addInitScript(install);const p=await context.newPage();p.setDefaultTimeout(11000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(origin+'/'))row.outside.push(e.url());});
 try{
  await p.goto(origin+'/PhysForge/?model='+MODEL);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);
  await test(p,'preset-select').selectOption(PRESET);row.initial=await wait(p,0,2);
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
async function storySmall(p,row){
 await test(p,'btn-fullscreen-speech').click();await test(p,'btn-toggle-story').click();const hud=test(p,'story-hud');
 await hud.getByRole('button',{name:/第 1 镜/}).click();await wait(p,0,2);
 const pre=await snap(p);row.initialGeometry=checkFrame(pre,{angle:2});await shot(p,row.name+'-actual-initial-story.png');
 const play=test(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.shmRendered??'null')?.t>=.55);
 await play.click();await settle(p);const later=await snap(p);row.runningGeometry=checkFrame(later,{angle:2});await shot(p,row.name+'-actual-paused-post-zero-story.png');
 for(const g of [row.initialGeometry,row.runningGeometry])
   {assert.equal(g.intersects.some(x=>!['topbar'].includes(x.id)),false,JSON.stringify(g.intersects));
    assert.ok(g.markCss.card>=12.9&&g.markCss.A>=11.9&&g.markCss.X>=11.9,JSON.stringify(g.markCss));}
}
async function rawClock(p,r){
 const open=test(p,'btn-expand-oscilloscope');if(await open.isVisible())await open.click();
 const f=test(p,'btn-toggle-formula-values');if(await f.getAttribute('aria-pressed')!=='true')await f.click();
 const play=test(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
 const rows=await p.evaluate(()=>new Promise((res,rej)=>{
  const q=id=>document.querySelector('[data-testid="'+id+'"]'),rows=[];let last=-1,ttl=performance.now()+6500;
  function step(ms){
   const d=window.w11.peek();
   if(d&&d.state.t>last){last=d.state.t;rows.push({s:d.state,dom:Number(q('shm-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),
    actual:Math.atan2(d.f.bob.x-d.f.pivot.x,d.f.bob.y-d.f.pivot.y),ball:[d.f.bob.x,d.f.bob.y]});}
   if(last>=2.16)res(rows);else if(ms>ttl)rej(new Error('real pendulum did not complete one small-angle cycle'));else requestAnimationFrame(step);
  }requestAnimationFrame(step);
 }));
 await play.click();await settle(p);
 fs.writeFileSync(path.join(OUT,'actual-2deg-raf-state.json'),JSON.stringify(rows));
 const dt=Math.PI/90,w=Math.sqrt(9.8),m=(a,b)=>Math.max(...rows.map(q=>Math.abs(a(q)-b(q))));
 r.witness={n:rows.length,t:[rows[0]?.s.t,rows.at(-1)?.s.t],smallAngleMaxDegreeError:m(q=>q.s.thetaLinearRad,q=>dt*Math.cos(w*q.s.t))*180/Math.PI,
  actualRodMaxRadError:m(q=>q.s.thetaRad,q=>q.actual),domLag:m(q=>q.s.t,q=>q.dom),chartLag:m(q=>q.s.t,q=>q.plot),
  energyResidualMax:m(q=>q.s.energyResidual,()=>0)};
 await shot(p,'1280-workbench-real-small-angle-held.png');assert.ok(rows.length>=80&&r.witness.actualRodMaxRadError<.0005&&r.witness.domLag<=1e-10&&r.witness.chartLag<=1e-10);
}
try{
 report.distSha256=sha(JSON.stringify(inventory(dist)));const x=await startDistServer();server=x.server;origin=x.origin;browser=await launchBrowser();
 await one('1024-story',[1024,576,1],(p,r)=>{r.name='1024';return storySmall(p,r);});
 if(process.env.PF_M11_COMPACT_ONLY!=='1')await one('3840-story',[3840,2160,1],(p,r)=>{r.name='3840';return storySmall(p,r);});
 if(process.env.PF_M11_COMPACT_ONLY!=='1')await one('1280-live',[1280,720,1],rawClock);
}catch(e){report.firstFatal=String(e.stack||e);failed=true;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));await browser?.close();if(server)await new Promise(r=>server.close(r));}
if(failed)process.exitCode=1;
