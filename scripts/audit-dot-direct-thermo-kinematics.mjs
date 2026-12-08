import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const offline=process.argv[2]==='offline';
const out='artifacts/dot-direct-thermo-kinematics-'+(offline?'offline':'web');
const canvasId=offline?'sf-canvas':'simulation-canvas';
const report={source:process.env.GITHUB_SHA??process.env.GITHUB_COMMIT??null,mode:offline?'file':'web',rows:[],images:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
const site=offline?null:await startDistServer();
const browser=await launchBrowser();

function close(actual,expected,tol,label){
  assert.ok(Number.isFinite(actual),label+' is not finite: '+actual);
  assert.ok(Math.abs(actual-expected)<=tol,label+' mismatch: '+actual+' vs '+expected+' (tol '+tol+')');
}
const paramId=key=>(offline?'sf-param-':'param-slider-')+key;
async function valueOf(p,key){return Number(await p.getByTestId(paramId(key)).inputValue());}
async function read(p,key){
  return await p.getByTestId(canvasId).evaluate((e,k)=>{
    const raw=e.dataset[k];return raw?JSON.parse(raw):null;
  },key);
}
async function waitData(p,key){
  await p.waitForFunction(({canvasId,key})=>{
    const e=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!e||!e.dataset[key])return false;
    try{return JSON.parse(e.dataset[key])!==null;}catch{return false;}
  },{canvasId,key});
}
async function waitParam(p,key,want){
  await p.waitForFunction(({id,want})=>{
    const e=document.querySelector('[data-testid="'+id+'"]');
    return e&&Number.isFinite(Number(e.value))&&Math.abs(Number(e.value)-want)<1e-8;
  },{id:paramId(key),want});
}
async function screenshot(p,name){
  const file=name+'.png',bytes=await p.screenshot({path:out+'/'+file});
  report.images.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function contextFor(model,preset,readyKey,readyDataKey,baseline){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  await p.addInitScript(()=>{
    // Observe the real Stage's Canvas handle circles without changing its drawing.
    // The marker is found from the painted arc itself, not from a synthetic DOM target.
    const proto=CanvasRenderingContext2D.prototype,states=new WeakMap();
    Object.defineProperty(window,'__pfAuditCircles',{value:[],writable:true,configurable:true});
    const state=c=>states.get(c)||{arcs:[],other:false,record:null};
    const begin=proto.beginPath,arc=proto.arc,fill=proto.fill,stroke=proto.stroke;
    proto.beginPath=function(...a){states.set(this,{arcs:[],other:false,record:null});return begin.apply(this,a);};
    proto.arc=function(x,y,r,...a){
      const s=state(this);s.arcs.push({x,y,r});states.set(this,s);
      return arc.call(this,x,y,r,...a);
    };
    for(const name of ['moveTo','lineTo','rect','quadraticCurveTo','bezierCurveTo','closePath']){
      const original=proto[name];
      proto[name]=function(...a){
        const s=state(this);if(s.arcs.length)s.other=true;states.set(this,s);
        return original.apply(this,a);
      };
    }
    proto.fill=function(...a){
      const s=state(this);
      if(s.arcs.length===1&&!s.other){
        const q=s.arcs[0],rec={testid:this.canvas&&this.canvas.dataset?this.canvas.dataset.testid:null,
          x:q.x,y:q.y,r:q.r,fill:String(this.fillStyle).toLowerCase(),stroke:null,lineWidth:null,stroked:false};
        window.__pfAuditCircles.push(rec);s.record=rec;
        if(window.__pfAuditCircles.length>3000)window.__pfAuditCircles.splice(0,1000);
        states.set(this,s);
      }
      return fill.apply(this,a);
    };
    proto.stroke=function(...a){
      const s=state(this);
      if(s.record&&s.arcs.length===1&&!s.other){
        s.record.stroked=true;s.record.stroke=String(this.strokeStyle).toLowerCase();s.record.lineWidth=this.lineWidth;
        states.set(this,s);
      }
      return stroke.apply(this,a);
    };
  });
  p.on('pageerror',e=>report.errors.push(model+': '+e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(model+': external request '+r.url());});
  try{
    await p.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/'+model+'.html').href:site.origin+'/PhysForge/?model='+model);
    if(!offline){
      await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
      await p.getByTestId('preset-select').selectOption(preset);
    }else if(await p.getByTestId('preset-select').count()){
      await p.getByTestId('preset-select').selectOption(preset);
    }
    await p.getByTestId(canvasId).waitFor({state:'visible'});
    await waitData(p,readyKey);
    const ready=await read(p,readyKey);
    assert.ok(ready,'rendered-state dataset missing for '+model);
    if(readyDataKey)assert.ok(Number.isFinite(ready[readyDataKey]),model+' ready-state sentinel missing');
    for(const [key,want] of Object.entries(baseline)){
      // Baseline can be intentionally off the HTML range lattice or not editable in this mode.
      const actual=typeof ready[key]==='number'?ready[key]:await valueOf(p,key);
      close(actual,want,1e-8,model+' initial '+key+' (offline fixture must use named preset)');
    }
    const cv=p.getByTestId(canvasId);await cv.scrollIntoViewIfNeeded();
    return {ctx,p,cv};
  }catch(e){await ctx.close();throw e;}
}
async function edit(p,group,key,want){
  await p.getByTestId('direct-scalar-'+group).click();
  const field=p.getByTestId('direct-scalar-value-'+key);
  await field.fill(String(want));
  await field.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  await waitParam(p,key,want);
}
async function clientPoint(cv,local){
  const r=await cv.evaluate(e=>e.getBoundingClientRect().toJSON());
  const w=await cv.evaluate(e=>({width:e.clientWidth,height:e.clientHeight}));
  return {x:r.left+local.x*r.width/Math.max(1,w.width),y:r.top+local.y*r.height/Math.max(1,w.height)};
}
async function assertCanvasHit(p,point){
  const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),point);
  assert.equal(hit,canvasId,'native pointer must target the real simulation Canvas');
}
async function waitPaintedHandle(p,color){
  await p.waitForFunction(({canvasId,color})=>(window.__pfAuditCircles||[]).some(q=>q.testid===canvasId&&q.stroked&&q.fill===color&&q.stroke==='#ffffff'&&q.r>=6&&q.r<=16),{canvasId,color});
}
async function findPaintedHandle(cv,color){
  const groups=await cv.evaluate((e,wanted)=>{
    const id=e.dataset.testid,all=(window.__pfAuditCircles||[]).filter(q=>q.testid===id&&q.stroked&&
      q.fill===wanted&&q.stroke==='#ffffff'&&q.r>=6&&q.r<=16);
    const map=new Map();
    for(const q of all){
      const key=[Math.round(q.x),Math.round(q.y),Math.round(q.r)].join(':');
      const old=map.get(key);
      if(old)old.count++;else map.set(key,{x:q.x,y:q.y,r:q.r,count:1});
    }
    return [...map.values()].sort((a,b)=>b.count-a.count);
  },color);
  assert.ok(groups.length>0,'could not locate painted '+color+' control handle; candidates='+JSON.stringify(groups.slice(0,12)));
  assert.ok(groups[0].count>=2,'control marker was not observed in two real paint frames');
  assert.ok(!groups[1]||groups[0].count>=groups[1].count*1.5,
    'ambiguous painted handle pixels: '+JSON.stringify(groups.slice(0,8)));
  return groups[0];
}
async function dragVisibleRailToValue(p,cv,point,axis,key,target,direction,maxPixels=240){
  await assertCanvasHit(p,point);
  await p.mouse.move(point.x,point.y);
  await p.mouse.down();
  let actual=await valueOf(p,key),pixels=0;
  try{
    for(let i=1;i<=maxPixels&&actual!==target;i++){
      const x=point.x+(axis==='x'?direction*i:0),y=point.y+(axis==='y'?direction*i:0);
      await p.mouse.move(x,y,{steps:1});await p.waitForTimeout(18);
      actual=await valueOf(p,key);pixels=i;
      if(axis==='x'&&direction>0&&actual>target||axis==='x'&&direction<0&&actual<target||
         axis==='y'&&direction>0&&actual<target||axis==='y'&&direction<0&&actual>target)
        throw new Error('direct handle overshot target '+target+' at '+actual);
    }
  }finally{await p.mouse.up();}
  close(actual,target,1e-8,'native drag '+key);
  return {pixels,from:{x:point.x,y:point.y},axis,direction,value:actual};
}
function worldScreen(view,world){
  const ppm=Math.max(1,Math.min(view.width,view.height))*.24*view.scale;
  return {x:view.width*.45+view.offsetX+world.x*ppm,y:view.height*.5+view.offsetY-world.y*ppm};
}
async function mapWorldPoint(cv,viewKey,world){
  const view=await cv.evaluate((e,k)=>JSON.parse(e.dataset[k]),viewKey);
  const local=worldScreen(view,world),r=await cv.evaluate(e=>e.getBoundingClientRect().toJSON());
  const w=await cv.evaluate(e=>({width:e.clientWidth,height:e.clientHeight}));
  return {x:r.left+local.x*r.width/Math.max(1,w.width),y:r.top+local.y*r.height/Math.max(1,w.height)};
}
async function dragChaseToX(p,cv,initial,desired){
  const startWorld={x:initial.xB0,y:-initial.lane};
  const start=await mapWorldPoint(cv,'chaseViewport',startWorld);await assertCanvasHit(p,start);
  await p.mouse.move(start.x,start.y);await p.mouse.down();
  let actual=await valueOf(p,'xB0'),iterations=0;
  try{
    for(;iterations<10&&actual!==desired;iterations++){
      const point=await mapWorldPoint(cv,'chaseViewport',{x:desired,y:startWorld.y});
      await p.mouse.move(point.x,start.y,{steps:1});await p.waitForTimeout(50);
      actual=await valueOf(p,'xB0');
    }
  }finally{await p.mouse.up();}
  close(actual,desired,1e-8,'M01 direct xB0 drag');
  return {from:start,to:await mapWorldPoint(cv,'chaseViewport',{x:desired,y:startWorld.y}),worldStart:startWorld,worldTarget:{x:desired,y:startWorld.y},iterations};
}
async function dragPendulumPose(p,cv,desired){
  const before=await read(p,'shmRendered');
  const angle=before.initialAngleDeg*Math.PI/180;
  const startWorld={x:before.lengthL*Math.sin(angle),y:-before.lengthL*Math.cos(angle)};
  const start=await mapWorldPoint(cv,'pendulumFraming',startWorld);await assertCanvasHit(p,start);
  await p.mouse.move(start.x,start.y);await p.mouse.down();
  let state=before,iterations=0;
  try{
    for(;iterations<10;iterations++){
      if(Math.abs(state.lengthL-desired.lengthL)<1e-8&&Math.abs(state.initialAngleDeg-desired.angleDeg)<1e-8)break;
      const point=await mapWorldPoint(cv,'pendulumFraming',desired.world);
      await p.mouse.move(point.x,point.y,{steps:1});await p.waitForTimeout(50);
      state=await read(p,'shmRendered');
    }
  }finally{await p.mouse.up();}
  close(state.lengthL,desired.lengthL,1e-8,'M11 direct length drag');
  close(state.initialAngleDeg,desired.angleDeg,1e-8,'M11 direct angle drag');
  return {from:start,to:await mapWorldPoint(cv,'pendulumFraming',desired.world),worldStart:startWorld,worldTarget:desired.world,iterations};
}
async function playUntil(p,key,threshold){
  const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
  await play.click();
  try{
    await p.waitForFunction(({canvasId,key,threshold})=>{
      const e=document.querySelector('[data-testid="'+canvasId+'"]');
      if(!e?.dataset[key])return false;
      const q=JSON.parse(e.dataset[key]);return Number(q.t??q.outerTime)>=threshold;
    },{canvasId,key,threshold},{timeout:7000});
  }finally{await play.click();}
  await p.waitForTimeout(40);
  return await read(p,key);
}

async function runT01(){
  const {ctx,p,cv}=await contextFor('thermo-piston-gas-laws','cylinder-pin-detach','thermoRendered','outerTime',{
    pinVolumeL:5,molesN:.25,initialTempK:260,targetTempK:420,heatingRateKPerS:60,pistonAreaCm2:50,pistonMassKg:10
  });
  try{
    const before=await read(p,'thermoRendered');close(before.outerTime,0,1e-8,'T01 idle gate');
    let drag;
    if(offline){
      // The real right stop is drawn at the cylinder wall; use the fixture's
      // own rendered physical volume and the independent fixed display inverse.
      const balancedP=101325+before.pistonMassKg*9.8/(before.pistonAreaCm2*1e-4);
      const maxL=1.08*Math.max(before.pinVolumeL,before.volumeL,before.molesN*8.31446261815324*Math.max(before.initialTempK,before.targetTempK)*1000/balancedP);
      const world=litres=>({x:-.65,y:-.96+litres*1.74/maxL});
      const projected=await mapWorldPoint(cv,'thermoDirectViewport',world(5)),end=await mapWorldPoint(cv,'thermoDirectViewport',world(7));
      const targets=await cv.evaluate(el=>JSON.parse(el.dataset.thermoDirectTargets||'null'));
      report.offlinePinDiagnostic={targets,projected,end,frame:before};
      await screenshot(p,'t01-actual-stop-before');
      const anchor=targets?.handles?.find(h=>h.id==='pin-volume');
      assert.ok(anchor,'actual visible canvas target absent; inspect layer/time/POE report');
      close(anchor.world.x,world(5).x,1e-8,'actual physical pin x');
      close(anchor.world.y,world(5).y,1e-8,'actual independently predicted physical pin y');
      const point=await clientPoint(cv,anchor.screen);
      close(point.x,projected.x,1,'painted stop x with current DOM rect');
      close(point.y,projected.y,1,'painted stop y with current DOM rect');
      await assertCanvasHit(p,point);
      await p.mouse.move(point.x,point.y);
      report.offlinePinDiagnostic.cursor=await cv.evaluate(el=>getComputedStyle(el).cursor);
      await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId,{timeout:2500});
      await p.mouse.down();try{await p.mouse.move(end.x,end.y,{steps:8});}finally{await p.mouse.up();}
      await waitParam(p,'pinVolumeL',7);
      drag={from:point,to:end,value:7,physicalPin:true};
    }else{
      await waitPaintedHandle(p,'#38bdf8');
      const handle=await findPaintedHandle(cv,'#38bdf8');
      const point=await clientPoint(cv,{x:handle.x,y:handle.y});
      drag=await dragVisibleRailToValue(p,cv,point,'y','pinVolumeL',7,-1);
    }
    await edit(p,'cylinder-gas-load','molesN',.3);
    await p.waitForFunction(({canvasId})=>{
      const e=document.querySelector('[data-testid="'+canvasId+'"]');if(!e?.dataset.thermoRendered)return false;
      const q=JSON.parse(e.dataset.thermoRendered);return q.pinVolumeL===7&&q.molesN===.3&&q.outerTime===0;
    },{canvasId});
    const q=await read(p,'thermoRendered'),R=8.31446261815324,g=9.8,area=q.pistonAreaCm2*1e-4;
    const expectedPressure=q.molesN*R*q.initialTempK/(q.pinVolumeL*1e-3);
    const equilibrium=101325+q.pistonMassKg*g/area;
    const expectedReaction=Math.max(0,(equilibrium-expectedPressure)*area);
    assert.equal(q.floating,0);close(q.volumeL,q.pinVolumeL,1e-8,'T01 gas volume equals pinned limit');
    close(q.pressureKPa*1000,expectedPressure,1e-5,'T01 ideal-gas pressure');
    close(q.pvOverNrt,1,1e-10,'T01 pV=nRT');
    close(q.pinReactionN,expectedReaction,1e-6,'T01 one-way stop support reaction');
    report.rows.push({model:'T01',status:'PASS_SCOPED',preset:'cylinder-pin-detach',geometry:drag,scalar:{key:'molesN',value:q.molesN},physics:{outerTime:q.outerTime,pinVolumeL:q.pinVolumeL,volumeL:q.volumeL,temperatureK:q.temperatureK,pressureKPa:q.pressureKPa,pvOverNrt:q.pvOverNrt,pinReactionN:q.pinReactionN,independentPressurePa:expectedPressure,independentReactionN:expectedReaction}});
    await screenshot(p,'t01-pin-and-independent-pv');
  }finally{await ctx.close();}
}
async function runT02(){
  const {ctx,p,cv}=await contextFor('thermo-cycles-kinetic-md','carnot-ideal-cycle','thermalRendered','outerTime',{
    tHotK:600,tColdK:300,compressionRatioV2OverV1:2.5,molesN:1
  });
  try{
    const before=await read(p,'thermalRendered');close(before.outerTime,0,1e-8,'T02 static cycle');
    let drag;
    if(offline){
      const world=k=>({x:-1.85+(k-400)*1.6/500,y:-1.66});
      const point=await mapWorldPoint(cv,'thermalDirectViewport',world(600));
      const end=await mapWorldPoint(cv,'thermalDirectViewport',world(700));
      await assertCanvasHit(p,point);
      await p.mouse.move(point.x,point.y);
      await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
      await p.mouse.down();try{await p.mouse.move(end.x,end.y,{steps:8});}finally{await p.mouse.up();}
      await waitParam(p,'tHotK',700);
      drag={from:point,to:end,value:700,physicalRail:true};
    }else{
      await waitPaintedHandle(p,'#fb7185');
      const handle=await findPaintedHandle(cv,'#fb7185');
      const point=await clientPoint(cv,{x:handle.x,y:handle.y});
      drag=await dragVisibleRailToValue(p,cv,point,'x','tHotK',700,1);
    }
    await edit(p,'carnot-cycle-scalars','compressionRatioV2OverV1',2.8);
    await p.waitForFunction(({canvasId})=>{
      const e=document.querySelector('[data-testid="'+canvasId+'"]');if(!e?.dataset.thermalRendered)return false;
      const q=JSON.parse(e.dataset.thermalRendered);return q.tHotK===700&&q.compressionRatioV2OverV1===2.8&&q.outerTime===0;
    },{canvasId});
    const q=await read(p,'thermalRendered'),R=8.31446261815324;
    const eta=1-q.tColdK/q.tHotK;
    const expectedWork=q.molesN*R*(q.tHotK-q.tColdK)*Math.log(q.compressionRatioV2OverV1);
    const expectedQIn=q.molesN*R*q.tHotK*Math.log(q.compressionRatioV2OverV1);
    assert.equal(q.cycleValid,1);close(q.carnotEfficiencyPct,100*eta,1e-7,'T02 Carnot bound');
    close(q.efficiencyPct,100*eta,1e-7,'T02 reversible cycle efficiency');
    close(q.sumWJ,expectedWork,1e-5,'T02 independent net work');
    close(q.qInJ,expectedQIn,1e-5,'T02 isothermal absorbed heat');
    close(q.sumQJ,q.sumWJ,1e-7,'T02 cyclic first law');
    close(q.sumDuJ,0,1e-7,'T02 net internal-energy change');
    report.rows.push({model:'T02',status:'PASS_SCOPED',preset:'carnot-ideal-cycle',geometry:drag,scalar:{key:'compressionRatioV2OverV1',value:q.compressionRatioV2OverV1},physics:{cycleValid:q.cycleValid,tHotK:q.tHotK,tColdK:q.tColdK,efficiencyPct:q.efficiencyPct,independentEfficiencyPct:100*eta,sumWJ:q.sumWJ,independentWorkJ:expectedWork,qInJ:q.qInJ,independentQInJ:expectedQIn,sumQJ:q.sumQJ,sumDuJ:q.sumDuJ}});
    await screenshot(p,'t02-carnot-rail-and-closure');
  }finally{await ctx.close();}
}
async function runM01(){
  const {ctx,p,cv}=await contextFor('mech-kinematics-chase','catchup-acceleration','chaseRendered','t',{
    xB0:16,vA0:0,aA:2,reactionTime:0,vB0:8,aB:0
  });
  try{
    const initial=await read(p,'chaseRendered');close(initial.t,0,1e-8,'M01 initial-only gate');
    const t=10,xA=0+0*t+.5*2*t*t,xB=16+8*t+.5*0*t*t;
    const lane=Math.max(30,xA,xB,16)*1.04*.085;
    const drag=await dragChaseToX(p,cv,{xB0:16,lane},24);
    await edit(p,'chase-a-initial-inputs','vA0',2);
    await p.waitForFunction(({canvasId})=>{
      const e=document.querySelector('[data-testid="'+canvasId+'"]');if(!e?.dataset.chaseRendered)return false;
      const q=JSON.parse(e.dataset.chaseRendered);return Math.abs(q.t)<1e-8&&Math.abs(q.xB-24)<1e-8&&Math.abs(q.xA)<1e-8;
    },{canvasId});
    const q=await playUntil(p,'chaseRendered',.25),actualT=q.t;
    const ax=2*actualT+.5*2*actualT*actualT,bx=24+8*actualT;
    const av=2+2*actualT,bv=8;
    close(q.xA,ax,1e-5,'M01 independently integrated A position');
    close(q.xB,bx,1e-5,'M01 independently integrated B position');
    close(q.vA,av,1e-5,'M01 independently integrated A velocity');
    close(q.vB,bv,1e-5,'M01 independently integrated B velocity');
    close(q.deltaX,bx-ax,1e-5,'M01 signed separation');
    report.rows.push({model:'M01',status:'PASS_SCOPED',preset:'catchup-acceleration',geometry:drag,scalar:{key:'vA0',value:2},physics:{t:actualT,xA:q.xA,independentXA:ax,xB:q.xB,independentXB:bx,vA:q.vA,independentVA:av,vB:q.vB,deltaX:q.deltaX,independentGap:bx-ax}});
    await screenshot(p,'m01-chase-actual-trajectory');
  }finally{await ctx.close();}
}
async function runM11(){
  const {ctx,p,cv}=await contextFor('mech-shm-resonance','small-angle-pendulum-reference','shmRendered','t',{
    lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:2,dampingGamma:0,driveAccelAmp:0
  });
  try{
    const pose={angleDeg:30,lengthL:1.5,world:{x:1.5*Math.sin(Math.PI/6),y:-1.5*Math.cos(Math.PI/6)}};
    const drag=await dragPendulumPose(p,cv,pose);
    await edit(p,'pendulum-dynamic-inputs','massM',2);
    let q=await read(p,'shmRendered'),m=2,g=q.gravityG,L=q.lengthL,theta=Math.PI/6;
    close(q.t,0,1e-8,'M11 initial-only gate');close(q.initialAngleDeg,30,1e-8,'M11 direct angle');
    close(q.w0,Math.sqrt(g/L),1e-10,'M11 small-angle natural angular frequency');
    close(q.potentialEnergy,m*g*L*(1-Math.cos(theta)),1e-8,'M11 initial gravitational potential energy');
    close(q.tensionN,m*g*Math.cos(theta),1e-8,'M11 initial string tension');
    const initialEnergy=q.mechanicalEnergy;
    q=await playUntil(p,'shmRendered',.2);
    const actualTheta=q.thetaRad,actualOmega=q.omega;
    const independentK=.5*m*L*L*actualOmega*actualOmega;
    const independentU=m*g*L*(1-Math.cos(actualTheta));
    const independentTension=m*g*Math.cos(actualTheta)+m*L*actualOmega*actualOmega;
    close(q.kineticEnergy,independentK,1e-8,'M11 state-based kinetic energy');
    close(q.potentialEnergy,independentU,1e-8,'M11 state-based potential energy');
    close(q.tensionN,independentTension,1e-8,'M11 state-based tension');
    close(q.mechanicalEnergy,independentK+independentU,1e-8,'M11 state-based mechanical energy');
    assert.ok(Math.abs(q.mechanicalEnergy-initialEnergy)<=Math.max(1e-9,initialEnergy*.01),
      'M11 conservative pendulum energy drift exceeded 1%');
    report.rows.push({model:'M11',status:'PASS_SCOPED',preset:'small-angle-pendulum-reference',geometry:drag,scalar:{key:'massM',value:m},physics:{t:q.t,lengthL:L,gravityG:g,angleDeg:q.thetaDeg,omega:q.omega,w0:q.w0,independentW0:Math.sqrt(g/L),mechanicalEnergy:q.mechanicalEnergy,independentMechanicalEnergy:independentK+independentU,energyDrift:Math.abs(q.mechanicalEnergy-initialEnergy),tensionN:q.tensionN,independentTensionN:independentTension}});
    await screenshot(p,'m11-direct-bob-pose-and-readback');
  }finally{await ctx.close();}
}

const cases=[['T01',runT01],['T02',runT02],['M01',runM01],['M11',runM11]].filter(([id])=>process.env.PF_DIRECT_CASE?id===process.env.PF_DIRECT_CASE:offline||process.env.PF_THERMOKIN_WEB_GAPS!=='1'||id==='T02'||id==='M11');
assert.ok(cases.length>0,'at least one selected explicit case');
for(const [name,fn] of cases){
  try{await fn();}
  catch(e){
    report.errors.push(name+': '+String(e.stack??e));
    report.rows.push({model:name,status:'HOLD',error:String(e.message??e)});
  }
}
report.rows.sort((a,b)=>a.model.localeCompare(b.model));
try{
  assert.deepEqual(report.errors,[]);
  assert.equal(report.rows.length,cases.length);
  assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'));
}catch(e){report.validationError=String(e.message??e);process.exitCode=1;}
finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
