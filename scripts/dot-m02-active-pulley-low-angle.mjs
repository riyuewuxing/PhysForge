import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='b8f101dd65178f62bb2016b91b827d09e5b2f65b';
const stage='a3f50baabad8c90209cf94ae750d54de15032a8e';
const earlier='4350afbc0b5da9520045e8078d8fc4b556165373';
const model='mech-dynamic-equilibrium',stock='active-pulley-symmetry';
const folder='simulations/'+model+'/',dist=path.resolve('apps/web/dist');
const baseRed=folder+'evidence/active-pulley-live-sync/studio-theta10-crossing-red.jpg';
const baseHigh=folder+'evidence/active-pulley-live-sync/studio-theta85-native.jpg';
const dest=path.resolve('artifacts/v4-m02-active-pulley-low-angle');
fs.mkdirSync(dest,{recursive:true});
const file=f=>path.join(dest,f), hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={scope:'native studio theta≈10 visual remedy, one shallow scan to bracket, no repeated whole cycle and no SVG rerun',
  source:git('rev-parse','HEAD'),base,earlier,stage,run:process.env.GITHUB_RUN_ID,originals:{},frames:[],failures:[],errors:[],otherNetwork:[]};
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const capture=async(p,f)=>{
  const png=await p.screenshot({path:file(f)});
  return {file:f,bytes:png.length,sha256:hash(png)};
};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const tid=(p,k)=>p.getByTestId(k);
const cv=p=>tid(p,'simulation-canvas');
const play=p=>tid(p,'topbar-transport').getByTestId('btn-play-pause');
const state=p=>cv(p).evaluate(c=>JSON.parse(c.dataset.equilibriumRendered??'null'));
const info=p=>cv(p).evaluate(c=>{
 const r=c.getBoundingClientRect(), b={};
 for(const k of ['floating-scope-dock','right-control-panel']){
  const a=document.querySelector('[data-testid="'+k+'"]')?.getBoundingClientRect();
  if(a?.width&&a?.height)b[k]={left:a.left,top:a.top,right:a.right,bottom:a.bottom};
 }
 return {s:JSON.parse(c.dataset.equilibriumRendered??'null'),vp:JSON.parse(c.dataset.equilibriumViewport??'null'),
   view:c.dataset.equilibriumView,paint:window.__m02Last,
   rect:{left:r.left,top:r.top,width:r.width,height:r.height,dpr:devicePixelRatio},claimedPreset:document.querySelector('[data-testid=preset-select]')?.value,
   cursor:c.style.cursor,boxes:b,viewport:[innerWidth,innerHeight]};
});
const fmt=(r,x,y,relative=true)=>{
  const m=Math.min(r.vp.width,r.vp.height)*.24*r.vp.scale;
  return {x:(relative?0:r.rect.left)+.45*r.vp.width+r.vp.offsetX+x*m,y:(relative?0:r.rect.top)+.5*r.vp.height+r.vp.offsetY-y*m};
};
const vector=(a,b)=>({x:b.x-a.x,y:b.y-a.y});
const xy=(aa,bb,tol,label)=>{
 assert.ok(Math.abs(aa.x-bb.x)<tol&&Math.abs(aa.y-bb.y)<tol,label+': '+JSON.stringify({aa,bb,tol}));
};
const near=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,label+': '+a+' vs '+b);
const demoAngle=t=>47.5+37.5*Math.sin(.9*t+Math.asin(-2.5/37.5));
function physics(s,angle){
  near(s.angleDeg,angle,2e-8,'actual Canvas phase oracle');
  near(s.force1,9.8/Math.sin(angle*Math.PI/180),1e-8,'active tension law');
  near(s.force2,s.force1,1e-12,'equal rope tensions');near(s.netResidualN,0,1e-10,'true force closure');assert.equal(s.solutionDefined,1);
}
const add=(a,x,y)=>({x:a.x+x,y:a.y+y});
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const pointDistance=(p,a,b)=>{
  const {x:dx,y:dy}=vector(a,b);const z=dx*dx+dy*dy;
  const t=z?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/z)):0;
  return distance(p,add(a,t*dx,t*dy));
};
function segmentToBox(a,b,box){
  const corners=[{x:box.left,y:box.top},{x:box.right,y:box.top},{x:box.right,y:box.bottom},{x:box.left,y:box.bottom}];
  let lo=0,hi=1;const d=vector(a,b);
  for(const [u,v,m,n] of [[a.x,d.x,box.left,box.right],[a.y,d.y,box.top,box.bottom]]){
    if(Math.abs(v)<1e-12){if(u<m||u>n){lo=2;break;}continue;}
    const k=(m-u)/v,l=(n-u)/v;lo=Math.max(lo,Math.min(k,l));hi=Math.min(hi,Math.max(k,l));
  }
  if(lo<=hi)return 0;
  const pointToBox=p=>Math.hypot(Math.max(0,box.left-p.x,p.x-box.right),Math.max(0,box.top-p.y,p.y-box.bottom));
  return Math.min(pointToBox(a),pointToBox(b),...corners.map(c=>pointDistance(c,a,b)));
}
function bounds(p,radius){return {left:p.x-radius,top:p.y-radius,right:p.x+radius,bottom:p.y+radius};}
function deepPaint(r,lo,hovered=false){
  assert.equal(r.claimedPreset,stock);assert.equal(r.view,'triangle');assert.equal(r.rect.dpr,1);
  const s=r.s;physics(s,demoAngle(s.t));
  const a=s.angleDeg*Math.PI/180,m=Math.max(1,Math.min(3,r.vp.width/1280,r.vp.height/720));
  const names=['#38bdf8','#f472b6','#fbbf24'];
  const shafts=r.paint?.segments?.filter(q=>names.includes(q.ink)&&q.dash.length===0&&Math.abs(q.px-2.6*m)<1e-5);
  assert.equal(shafts?.length,6,'actual shafts before generic handle overlay');
  assert.deepEqual(shafts.map(x=>x.ink),[...names,names[2],names[0],names[1]]);
  const origin=fmt(r,0,0);
  const reach=fmt(r,1.48*Math.cos(a),1.48*Math.sin(a));
  const circle=r.paint.circles.find(q=>distance(q.position,reach)<1e-5&&q.fill==='#f472b6'&&Math.abs(q.r-(hovered?9:7)*m)<1e-5);
  assert.ok(circle,'actual handle body preserved at world rope end');
  const ropes=r.paint.segments.filter(q=>q.ink==='#cbd5e1'&&q.dash.length===0&&Math.abs(q.px-1.8*m)<1e-5);
  assert.ok(ropes.some(q=>distance(q.points[0],origin)<1e-5&&distance(q.points[1],reach)<1e-5),'actual right strand reaches the unchanged grip');
  const law=1.12/Math.max(s.force1,s.force2,19.6);
  const expectedVectors=[
    fmt(r,-s.force1*Math.cos(a)*law,s.force1*Math.sin(a)*law),
    fmt(r,+s.force2*Math.cos(a)*law,s.force2*Math.sin(a)*law),
    fmt(r,0,-19.6*law)
  ].map(q=>vector(origin,q));
  shafts.slice(0,3).forEach((q,j)=>{
    xy(q.points[0],origin,1e-6,'structural force origin');
    xy(vector(...q.points),expectedVectors[j],1e-6,'true structural force magnitude/direction');
  });
  const tri=shafts.slice(3);
  tri.forEach((q,j)=>xy(vector(...q.points),expectedVectors[[2,0,1][j]],1e-6,'true triangle vector unchanged'));
  for(let j=0;j<3;j++)xy(tri[j].points[1],tri[(j+1)%3].points[0],1e-6,'triangle closes head-to-tail');
  const old=fmt(r,2.25,.55);
  const translated=vector(old,tri[0].points[0]);
  near(translated.x,0,1e-6,'only vertical illustration translation');
  if(lo)assert.ok(translated.y>10&&translated.y<90*m,'finite local drop at low angle '+translated.y);
  else near(translated.y,0,1e-6,'high angle keeps original triangle pose');
  const expectedLabel='θ='+s.angleDeg.toFixed(0)+'°';
  const caption=r.paint.labels.find(t=>t.t===expectedLabel&&t.ink==='#f472b6');
  assert.ok(caption,'actual shared-painter label text remains');
  const labelAt=caption.at;
  if(!hovered){near(labelAt.x,reach.x+10*m,1e-5,'Stage caption .x remains at handle +10');near(labelAt.y,reach.y+4*m,1e-5,'Stage caption .y remains at handle +4');}
  const edges=[];
  for(const q of tri){
    const [p,x]=q.points, d=vector(p,x), angle=Math.atan2(d.y,d.x);
    edges.push([p,x]);
    const n=Math.min(9*m,Math.hypot(d.x,d.y)*.34);
    const a=add(x,-n*Math.cos(angle-.4),-n*Math.sin(angle-.4));
    const b=add(x,-n*Math.cos(angle+.4),-n*Math.sin(angle+.4));
    edges.push([x,a],[x,b],[a,b]);
  }
  const fontBox={...caption.box};
  const glyphMin=Math.min(...edges.map(([a,b])=>segmentToBox(a,b,fontBox)))-1.3*m;
  const bodyMin=Math.min(...edges.map(([a,b])=>pointDistance(reach,a,b)))-(circle.r+1*m)-1.3*m;
  assert.ok(glyphMin>=5*m,'measured blue/pink/weight ink clearance from actual caption glyphs '+glyphMin);
  assert.ok(bodyMin>=5*m,'measured triangle clearance from actual draggable marker '+bodyMin);
  const panel=r.boxes['right-control-panel'],scope=r.boxes['floating-scope-dock'];
  for(const q of tri)for(const pt of q.points){
    assert.ok(pt.x>0&&pt.x<r.rect.width&&pt.y>0&&pt.y<r.rect.height,'triangle vector inside native canvas');
    const x=pt.x+r.rect.left,y=pt.y+r.rect.top;
    assert.ok(!panel||x<panel.left||y<panel.top||y>panel.bottom,'triangle clear of actual inspector');
    assert.ok(!scope||x<scope.left||x>scope.right||y<scope.top,'triangle clear of scope dock');
  }
  return {translated,caption,handle:circle,glyphMin,bodyMin,polygon:tri,structure:shafts.slice(0,3),s,
    boxes:r.boxes,viewport:r.viewport,view:r.vp,localCoords:true};
}
async function seek(p,goal){
  const over=tid(p,'uplot-container').locator('.u-over');
  const b=await over.boundingBox();assert.ok(b?.width>80&&b?.height>20);
  const y=b.y+b.height*.52;
  let l=b.x+1,h=b.x+b.width-1,best=null;
  const tried=[];
  for(let i=0;i<13;i++){
    const x=(l+h)/2;
    await p.mouse.move(x,y);
    await settle(p);
    const c=await state(p);
    const hit={x,y,t:c.t};tried.push(hit);
    if(!best||Math.abs(c.t-goal)<Math.abs(best.t-goal))best=hit;
    if(Math.abs(c.t-goal)<.006)break;
    if(c.t<goal)l=x;else h=x;
  }
  assert.ok(best&&Math.abs(best.t-goal)<.022,'true chart cursor could not seek the exact representative pause index: '+JSON.stringify(tried));
  await p.mouse.move(best.x,y);await settle(p);
  const picked=await state(p);
  near(picked.t,best.t,1e-8,'genuine chart selected exact retained sample');
  await p.mouse.move(20,22);await settle(p);
  near((await state(p)).t,best.t,1e-8,'retained visual state after leaving chart');
  return {goal,picked,points:tried};
}

let browser,server,p,ctx;
try{
  if(process.env.GITHUB_SHA)assert.equal(report.source,process.env.GITHUB_SHA);
  const stageText=git('show','HEAD:apps/web/src/components/SimulationStage.tsx');
  assert.ok(stageText.includes('flushSync(()=>emitTelemetrySummary(true))')&&stageText.includes('dataset.pulleyLiveSample'));
  const canonical='8b5d04f9b3f71b4a3cf165b593ed1f9b25b16ab4';
  assert.equal(git('diff','--name-only',canonical,'HEAD','--','apps','packages'),'apps/web/src/components/SimulationStage.tsx');
  assert.equal(git('diff','--name-only',base,'HEAD','--',folder+'engine.ts',folder+'analysis.ts',folder+'presets.ts',folder+'PHYSICS_SPEC.md',folder+'activePulleyWorksheet.test.ts'),'');
  report.plugin=git('rev-parse','HEAD:'+folder+'plugin.ts');
  const oldPlugin=git('show',base+':'+folder+'plugin.ts'),newPlugin=git('show','HEAD:'+folder+'plugin.ts');
  const part=(s,key,stop)=>s.slice(s.indexOf(key),s.indexOf(stop));
  for(const [from,to] of [['  getControlHandles:','  getForceVectors:'],['export function equilibriumGeometry','export const mechDynamicEquilibriumPlugin'],['  exportDiagramIR:','  renderCanvas:']]){
    assert.ok(oldPlugin.indexOf(from)>=0&&oldPlugin.indexOf(to)>oldPlugin.indexOf(from),'preimage region present '+from);
    assert.equal(part(oldPlugin,from,to),part(newPlugin,from,to),'byte-for-byte preserved '+from);
  }
  report.exactSourceRegions=['physical equilibriumGeometry','getControlHandles','exportDiagramIR and formatFormulas'];
  const read=(p,sha,name)=>{
    const raw=fs.readFileSync(p);assert.equal(hash(raw),sha);fs.writeFileSync(file(name),raw);
    report.originals[name]={sha,bytes:raw.length};
  };
  read(baseRed,'85a5f151b75f7357cff0b4a5e21741e98ff708c19b60659304994149568f9501','00-before-real-theta10-cdp.jpg');
  read(baseHigh,'d4e387c48d221f1c8b073788d47e8b97b84989f084196ca13d576e6c1d7426fe','00-before-real-theta85-cdp.jpg');
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
    const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),hash(fs.readFileSync(n))]];
  });
  const items=walk(dist);report.dist={files:items.length,sha256:hash(JSON.stringify(items)),indexSha256:hash(fs.readFileSync(path.join(dist,'index.html')))};
  const host=await startDistServer();server=host.server;
  browser=await launchBrowser();report.browser=browser.version();
  ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p=await ctx.newPage();p.setDefaultTimeout(11500);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&!u.startsWith(host.origin+'/'))report.otherNetwork.push(u);});
  await p.addInitScript(()=>{
  const cp=CanvasRenderingContext2D.prototype,orig=cp.fillText;
  const tagged=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const pos=(ctx,x,y)=>{
   const q=ctx.getTransform(),b=ctx.canvas.getBoundingClientRect();
   return {x:(q.a*x+q.c*y+q.e)*(b.width/ctx.canvas.width),y:(q.b*x+q.d*y+q.f)*(b.height/ctx.canvas.height)};
  };
  const fill=cp.fillRect,clear=cp.clearRect,stroke=cp.stroke,mp=cp.moveTo,lp=cp.lineTo,arc=cp.arc,bp=cp.beginPath;
  cp.fillRect=function(x,y,w,h){ if(tagged(this.canvas)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)window.__m02Last={labels:[],segments:[],circles:[]};return fill.apply(this,arguments);};
  cp.clearRect=function(...a){if(tagged(this.canvas))window.__m02Last={labels:[],segments:[],circles:[]};return clear.apply(this,a);};
  cp.beginPath=function(...a){if(tagged(this.canvas))this.__m02Path=[];return bp.apply(this,a);};
  cp.moveTo=function(x,y){if(tagged(this.canvas)&&this.__m02Path)this.__m02Path.push(pos(this,x,y));return mp.apply(this,arguments);};
  cp.lineTo=function(x,y){if(tagged(this.canvas)&&this.__m02Path)this.__m02Path.push(pos(this,x,y));return lp.apply(this,arguments);};
  cp.arc=function(x,y,r,...a){const o=window.__m02Last;if(o&&tagged(this.canvas)&&o.circles.length<600)o.circles.push({position:pos(this,x,y),r,stroke:this.strokeStyle,fill:this.fillStyle});return arc.apply(this,arguments);};
  cp.stroke=function(...a){const o=window.__m02Last;if(o&&tagged(this.canvas)&&this.__m02Path?.length===2&&o.segments.length<2500)o.segments.push({points:this.__m02Path,ink:this.strokeStyle,px:this.lineWidth,dash:this.getLineDash()});return stroke.apply(this,a);};
  cp.fillText=function(t,x,y,...rest){
   const o=window.__m02Last;
   if(o&&tagged(this.canvas)&&o.labels.length<800){
    const p=pos(this,x,y),b=this.measureText(t);
    o.labels.push({t:String(t),font:this.font,at:p,ink:this.fillStyle,box:{left:p.x-b.actualBoundingBoxLeft,right:p.x+b.actualBoundingBoxRight,top:p.y-b.actualBoundingBoxAscent,bottom:p.y+b.actualBoundingBoxDescent}});
   }
   return orig.call(this,t,x,y,...rest);
  };
  window.__proofInput=[];
  document.addEventListener('pointermove',e=>{
   const n=e.target.closest?.('[data-testid]')?.dataset.testid;
   if(n==='simulation-canvas' && e.buttons && window.__proofInput.length<130)
     window.__proofInput.push(['dragmove',n,e.isTrusted,[e.clientX,e.clientY]]);
  },true);
  for(const k of ['pointerdown','pointerup','click','keydown','input'])document.addEventListener(k,e=>{
   const node=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(node&&window.__proofInput.length<100)window.__proofInput.push([k,node,e.isTrusted,e.key??null]);
  },true);
 });
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await tid(p,'preset-select').selectOption(stock);
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered??'null')?.angleDeg===45);
  await settle(p);
  // M02 starts with the temporal instrument collapsed. Open the actual
  // user control, not chart internals, before seeking retained frames.
  const expand=tid(p,'btn-expand-oscilloscope');
  const wasCollapsed=await expand.isVisible();
  if(wasCollapsed)await expand.click();
  await tid(p,'uplot-container').locator('.u-over').waitFor({state:'attached'});
  report.scopeSetup={wasCollapsed,actualOpen:await tid(p,'floating-scope-dock').isVisible()};
  assert.ok(report.scopeSetup.actualOpen);
  const speed=tid(p,'topbar-transport').getByLabel('播放倍速',{exact:true});
  await speed.selectOption('2');
  assert.equal(await speed.inputValue(),'2');
  await play(p).click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered??'null')?.t>=5.40);
  await play(p).click();await settle(p);
  report.playBoundary=await state(p);
  assert.ok(report.playBoundary.t>=5.40&&report.playBoundary.t<6.8,'only the minimum bracket was run');
  report.seekHigh=await seek(p,1.8166666666666667);
  const snap=async(key,low,hover=false)=>{
    const frame=await info(p);
    const shot=await capture(p,key+'.png');
    const row={key,shot,s:frame.s,view:frame.vp,rect:frame.rect,viewport:frame.viewport};
    report.frames.push(row);save();
    // Preserve drawing trace on failure, then keep summary small on success.
    fs.writeFileSync(file(key+'-paint.json'),JSON.stringify(frame,null,2)+'\n');
    row.proof=deepPaint(frame,low,hover);
    save();
    return frame;
  };
  assert.ok(report.seekHigh.picked.angleDeg>84.99);
  await snap('01-after-1280-theta85-native-negative',false);
  report.seekLow=await seek(p,5.316666666666666);
  assert.ok(report.seekLow.picked.angleDeg<10.01);
  await snap('02-after-1280-theta10-native',true);
  for(const [w,h] of [[1024,576],[3840,2160]]){
    await p.setViewportSize({width:w,height:h});
    await p.waitForFunction(({w,h})=>innerWidth===w&&innerHeight===h,{w,h});await settle(p);
    assert.deepEqual(await state(p),report.seekLow.picked);
    await snap('03-after-'+w+'-theta10-native',true);
  }
  await p.setViewportSize({width:1280,height:720});await settle(p);
  const low=await info(p), a=low.s.angleDeg*Math.PI/180;
  assert.deepEqual(low.s,report.seekLow.picked);
  const from=fmt(low,1.48*Math.cos(a),1.48*Math.sin(a),false);
  const target=await p.evaluate(q=>document.elementFromPoint(q.x,q.y)?.closest('[data-testid]')?.dataset.testid,from);
  assert.equal(target,'simulation-canvas','right angle handle still has the actual Canvas hit target');
  await p.mouse.move(from.x,from.y);await settle(p);
  const hover=await snap('04-after-real-theta10-handle-hover',true,true);
  assert.equal(hover.cursor,'pointer');
  const aim=32*Math.PI/180,to=fmt(low,1.48*Math.cos(aim),1.48*Math.sin(aim),false);
  await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:6});await p.mouse.up();await settle(p);
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered??'null')?.angleDeg===32);
  const changed=await state(p);physics(changed,32);assert.equal(changed.t,0);
  const panel=tid(p,'right-control-panel').locator('summary').filter({hasText:/更多参数与图层/});
  if(!await panel.evaluate(e=>e.parentElement.open))await panel.click();
  const manual=p.getByRole('checkbox',{name:'连续准静态扫描',exact:true});
  assert.equal(await manual.isChecked(),false);
  report.pointer={from,to,target,changed,autoSweep:false};
  const arrowShot=await capture(p,'05-after-trusted-angle-grip-32deg.png'); report.pointer.shot=arrowShot;
  report.input=await p.evaluate(()=>window.__proofInput);
  assert.ok(report.input.some(x=>x[0]==='pointerdown'&&x[1]==='simulation-canvas'&&x[2]===true));
  assert.ok(report.input.some(x=>x[0]==='pointerup'&&x[1]==='simulation-canvas'&&x[2]===true));
  assert.ok(report.input.some(x=>x[0]==='dragmove'&&x[1]==='simulation-canvas'&&x[2]===true));
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.otherNetwork,[]);
  report.status='SCOPED_NATIVE_WITNESS_NOT_STRICT';
}catch(e){
  report.status='SCOPED_HOLD';report.failures.push(String(e.stack??e));process.exitCode=1;
  if(p)report.failureShot=await capture(p,'failed-current-native.png').catch(()=>null);
}finally{
  if(p&&!report.input)report.input=await p.evaluate(()=>window.__proofInput).catch(()=>[]);
  save();
  await ctx?.close();await browser?.close();
  if(server)await new Promise(r=>server.close(r));
  console.log(JSON.stringify({status:report.status,failures:report.failures,frames:report.frames.map(x=>[x.key,x.shot.sha256,x.proof?.translated,x.proof?.glyphMin]),pointer:report.pointer??null}));
}
