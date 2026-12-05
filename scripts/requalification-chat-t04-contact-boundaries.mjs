import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

const installM05=()=>{
  const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),paths=new WeakMap();
  const isCanvas=c=>c.dataset.testid==='simulation-canvas';
  // Observe actual Canvas paths rather than reconstructing the force from engine state.
  for(const op of ['beginPath','moveTo','lineTo','stroke']){
    const original=proto[op];
    proto[op]=function(...a){
      if(isCanvas(this.canvas)){
        const c=this.canvas;
        if(op==='beginPath')paths.set(this,[]);
        else if(op==='moveTo'||op==='lineTo'){
          const m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
          const p={x:(m.a*a[0]+m.c*a[1]+m.e)*sx,y:(m.b*a[0]+m.d*a[1]+m.f)*sy};
          paths.get(this)?.push(p);
        }else if(paths.get(this)?.length===2){
          const line={points:paths.get(this).slice(),color:String(this.strokeStyle).toLowerCase()};
          if(Math.abs(this.lineWidth-2.4)<.015)paints.get(c)?.fbdShafts.push(line);
          if(['#166534','#4ade80'].includes(line.color))paints.get(c)?.velocityShafts.push(line);
        }
      }
      return original.apply(this,a);
    };
  }
  for(const op of ['fillRect','strokeRect','fillText']){
   const original=proto[op];
   proto[op]=function(...a){
    if(isCanvas(this.canvas)){
     const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
     const point=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];
     const box=ps=>({l:Math.min(...ps.map(p=>p[0])),r:Math.max(...ps.map(p=>p[0])),u:Math.min(...ps.map(p=>p[1])),b:Math.max(...ps.map(p=>p[1]))});
     if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-c.width)<2&&Math.abs(a[3]*m.d-c.height)<2)paints.set(c,{blocks:[],texts:[],fbdShafts:[],velocityShafts:[]});
     const p=paints.get(c);
     if(p&&op==='strokeRect'&&['#38bdf8','#0369a1'].includes(String(this.strokeStyle).toLowerCase())){
      const [x,y,w,h]=a;p.blocks.push(box([point(x,y),point(x+w,y),point(x,y+h),point(x+w,y+h)]));
     }
     if(p&&op==='fillText'){
      const [t,x,y]=a,mt=this.measureText(t);
      p.texts.push({t:String(t),font:this.font,...box([point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent)])});
     }
    }
    return original.apply(this,a);
   };
  }
  window.pfM05Peek=()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');
   if(!c||!c.dataset.contactRendered||!paints.has(c))return null;
   const b=c.getBoundingClientRect(),p=paints.get(c);
   const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top};});
   return {state:JSON.parse(c.dataset.contactRendered),view:JSON.parse(c.dataset.contactViewport),auto:c.dataset.contactAutoFit,paint:p,overlays,css:[b.width,b.height],viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,wallMs:performance.now()};
  };
 };

const installM06=()=>{
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap();
 for(const op of ['fillRect','clearRect','beginPath','moveTo','lineTo','stroke','fillText']){
  const original=proto[op];
  proto[op]=function(...args){
   const c=this.canvas;if(c.dataset.testid==='simulation-canvas'){
    const m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
    const point=(x,y)=>({x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy});
    if((op==='fillRect'||op==='clearRect')&&args[0]===0&&args[1]===0&&Math.abs(args[2]*m.a-c.width)<2&&Math.abs(args[3]*m.d-c.height)<2)frames.set(c,{texts:[],strokes:[]});
    const f=frames.get(c);
    if(op==='beginPath')paths.set(this,[]);
    if(op==='moveTo'||op==='lineTo')paths.get(this)?.push(point(args[0],args[1]));
    if(f&&op==='stroke'&&paths.get(this)?.length>=2)f.strokes.push({points:paths.get(this).slice(),color:String(this.strokeStyle).toLowerCase(),width:this.lineWidth,dash:this.getLineDash()});
    if(f&&op==='fillText'){const [t,x,y]=args,mt=this.measureText(t),p=point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),q=point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent);f.texts.push({t:String(t),l:Math.min(p.x,q.x),r:Math.max(p.x,q.x),u:Math.min(p.y,q.y),b:Math.max(p.y,q.y)});}
   }
   return original.apply(this,args);
  };
 }
 window.pfM06Residual=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');if(!c?.dataset.verticalRendered||!frames.has(c))return null;
  const state=JSON.parse(c.dataset.verticalRendered),view=JSON.parse(c.dataset.verticalViewport),b=c.getBoundingClientRect(),ppm=.24*Math.min(view.width,view.height)*view.scale;
  return {state,view,paint:frames.get(c),ball:{x:(.45*view.width+view.offsetX+state.x*ppm)*b.width/view.width,y:(.5*view.height+view.offsetY-state.y*ppm)*b.height/view.height},css:[b.width,b.height],theme:document.documentElement.dataset.theme};
 };
};
const id=process.argv[2];assert.ok(['m05','m06'].includes(id));
const candidate='91805d2b8a9491c9d7d3bc4ab52e5b698199e269';
const out='artifacts/chat-t04-contact-boundaries/'+id,dist='apps/web/dist';fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex'),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]]});
assert.equal(build.source,candidate);assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={id,candidate,testSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build,photos:{},checks:[],errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,page;
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+' '+JSON.stringify({a,b,t}));
const g=9.8;
try{
 browser=await launchBrowser();context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});await context.addInitScript(id==='m05'?installM05:installM06);page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url())});
 await page.goto(origin+'/PhysForge/?model='+(id==='m05'?'mech-block-conveyor':'mech-vertical-circular'));await page.getByTestId('preset-select').waitFor();
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const peek=()=>page.evaluate(id=>id==='m05'?window.pfM05Peek():window.pfM06Residual(),id);
 const select=async p=>{await selectPreset(page,p,true);await page.waitForFunction(id=>(id==='m05'?window.pfM05Peek():window.pfM06Residual())?.state.t===0,id);await settle()};
 const set=async(k,v)=>{const el=page.getByTestId('param-slider-'+k);if(!await el.isVisible())await page.locator('details').filter({has:el}).locator('summary').click();await el.fill(String(v));await settle();near(Number(await el.inputValue()),v,1e-9,'parameter '+k)};
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const start=()=>visible('btn-play-pause').click();
 const pause=async()=>{await visible('btn-play-pause').click();await settle();return (await peek()).state};
 const playTo=async t=>{await start();await page.waitForFunction(({id,t})=>(id==='m05'?window.pfM05Peek():window.pfM06Residual())?.state.t>=t,{id,t},{timeout:15000});return pause()};
 const terminal=async()=>{await start();await page.waitForFunction(()=>window.pfM05Peek()?.state.terminal===1,null,{timeout:15000});await page.waitForFunction(()=>document.querySelector('[data-testid="topbar"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');await settle();return (await peek()).state};
 const snap=async n=>{const file=n+'.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));return file};
 const fullscreen=async n=>{const frozen=(await peek()).state;await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual((await peek()).state,frozen);const file=await snap(n);await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual((await peek()).state,frozen);return file};
 const paintedM05=async(theta,s)=>{
  const p=await peek(),v=p.view,ppm=.24*Math.min(v.width,v.height)*v.scale;
  assert.equal(p.paint.blocks.length,1);const block=p.paint.blocks[0];
  near((block.l+block.r)/2,.45*v.width+v.offsetX+(s.xBlock*Math.cos(theta)-.21*Math.sin(theta))*ppm,2,'painted block x');
  near((block.u+block.b)/2,.5*v.height+v.offsetY-(s.xBlock*Math.sin(theta)+.21*Math.cos(theta))*ppm,2,'painted block y');
  return p.paint.texts.map(x=>x.t);
 };
 if(id==='m05'){
  const theta=20*Math.PI/180,m=2,v0=-2;
  for(const mu of [.4,.2]){
   await select('conveyor-inclined-downward-break');for(const [k,v] of [['inclineDeg',20],['massBlock',m],['muBlockCarrier',mu],['beltVelocity',v0],['blockInitialV',0],['carrierLengthM',mu===.2?2:0]])await set(k,v);
   const init=(await peek()).state,a0=-g*(Math.sin(theta)+mu*Math.cos(theta)),tc=v0/a0,xc=.5*a0*tc*tc;
   near(init.accelerationBlock,a0,1e-8,'before co-speed acceleration');near(init.frictionOnBlockN,-mu*m*g*Math.cos(theta),1e-8,'initial friction');
   const pre=await playTo(tc*.35);assert.equal(pre.coMovingLocked,0);near(pre.vBlock,a0*pre.t,1e-8,'initial real velocity');const preFile=await snap('incline-mu-'+mu+'-before');
   if(mu===.4){
    const end=await playTo(tc+.6);assert.equal(end.coMovingLocked,1);near(end.vBlock,v0,1e-8,'co-moving speed');near(end.frictionOnBlockN,m*g*Math.sin(theta),1e-8,'static friction');near(end.xBlock,xc+v0*(end.t-tc),1e-7,'locked position');
    const labels=await paintedM05(theta,end);assert.ok(labels.some(x=>x.startsWith('共速锁定')));
    near(end.totalMechanicalEnergy-init.totalMechanicalEnergy+end.frictionHeat+end.groundHeat-end.carrierWork,0,1e-7,'energy ledger');
    report.checks.push({mu,init,pre,end,tc,preFile,file:await fullscreen('incline-static-lock')});
   }else{
    const end=await terminal(),a1=-g*(Math.sin(theta)-mu*Math.cos(theta)),dt=(-v0-Math.sqrt(v0*v0+2*a1*(-1-xc)))/a1;
    near(end.t,tc+dt,1e-7,'finite inclined exact edge time');near(end.xBlock,-1,1e-8,'finite inclined edge');near(end.vBlock,v0+a1*dt,1e-7,'finite inclined terminal velocity');
    near(end.frictionOnBlockN,mu*m*g*Math.cos(theta),1e-8,'friction reverses');assert.equal(end.coMovingLocked,0);
    const labels=await paintedM05(theta,end);assert.ok(labels.some(x=>x.startsWith('边界')));
    near(end.totalMechanicalEnergy-init.totalMechanicalEnergy+end.frictionHeat+end.groundHeat-end.carrierWork,0,1e-7,'finite inclined energy');
    await page.getByTestId('btn-step').click();await settle();assert.deepEqual((await peek()).state,end);
    report.checks.push({mu,init,pre,end,tc,preFile,file:await fullscreen('incline-friction-reversal-edge')});
   }
  }
  await select('plank-smooth-ground-momentum');for(const [k,v] of [['massBlock',1],['massPlank',1],['muBlockCarrier',.2],['muGround',0],['externalForcePlank',0],['blockInitialV',4],['plankInitialV',0],['carrierLengthM',2]])await set(k,v);
  const init=(await peek()).state,end=await terminal(),t=(4-Math.sqrt(16-4*.2*g))/(2*.2*g);
  near(end.t,t,1e-7,'moving plank relative terminal time');near(end.xBlock-end.xCarrier,1,1e-8,'relative edge not world edge');near(end.xCarrier,.5*.2*g*t*t,1e-8,'moving carrier');near(end.vBlock+end.vCarrier,4,1e-8,'momentum');
  near(end.totalMechanicalEnergy-init.totalMechanicalEnergy+end.frictionHeat,0,1e-7,'energy heat');
  const labels=await paintedM05(0,end);assert.ok(labels.some(x=>x.startsWith('有限木板')));
  await page.getByTestId('btn-step').click();await settle();assert.deepEqual((await peek()).state,end);
  report.checks.push({case:'moving-plank-relative-edge',init,end,file:await fullscreen('plank-relative-edge')});
 }else{
  const R=2,m=1.5,theta=30*Math.PI/180;
  for(const v0 of [4,4.2]){
   await select('outer-launch-release');for(const [k,v] of [['radius',R],['mass',m],['startAngleDeg',30],['vLaunch',v0]])await set(k,v);
   const init=(await peek()).state,N=m*(g*Math.cos(theta)-v0*v0/R),immediate=N<=0;
   near(init.x,R*Math.sin(theta),1e-8,'initial x');near(init.y,R*Math.cos(theta),1e-8,'initial y');near(init.normalForceN,Math.max(0,N),1e-8,'mass-aware initial reaction');assert.equal(init.derailed,Number(immediate));
   const initialFile=await snap('outer-'+v0+'-initial');
   const end=await playTo(.65);assert.equal(end.derailed,1);near(end.normalForceN,0,1e-12,'detached reaction zero');
   const releaseTheta=immediate?theta:Math.acos((2*Math.cos(theta)+v0*v0/(g*R))/3);
   near(end.derailAngleDeg,releaseTheta*180/Math.PI,1e-6,'independent release angle');if(immediate)near(end.derailTime,0,1e-9,'immediate release time');else assert.ok(end.derailTime>0);
   const dt=end.t-end.derailTime,vr=immediate?v0:Math.sqrt(g*R*Math.cos(releaseTheta));
   near(end.x,R*Math.sin(releaseTheta)+vr*Math.cos(releaseTheta)*dt,3e-6,'ballistic x');near(end.y,R*Math.cos(releaseTheta)-vr*Math.sin(releaseTheta)*dt-.5*g*dt*dt,3e-6,'ballistic y');near(end.energy,init.energy,1e-7,'mass-aware energy');
   await page.getByTestId('btn-fullscreen-speech').click();await settle();const btn=page.getByTestId('btn-stage-fbd');if(await btn.getAttribute('aria-pressed')!=='true')await btn.click();await settle();
   const p=await peek(),labels=p.paint.texts.map(x=>x.t);assert.deepEqual(p.state,end);assert.ok(labels.some(x=>x==='mg = 14.70 N'));assert.ok(!labels.some(x=>/^(N|Fᵣ)( = |$)/.test(x)));
   const file=await snap('outer-'+v0+'-release-fbd');await btn.click();await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
   report.checks.push({v0,init,end,immediate,releaseTheta,initialFile,file});
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);report.status='FOCUSED_NONSTOCK_BOUNDARIES_PASS_NOT_STRICT_SIGNED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
