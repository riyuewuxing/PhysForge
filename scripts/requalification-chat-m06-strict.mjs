import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

// Passive observation of actual Canvas geometry, not a second renderer.
const installPaint=()=>{
 const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),arcs=new WeakMap(),lines=new WeakMap();
 const isCanvas=c=>c.dataset.testid==='simulation-canvas';
 for(const op of ['fillRect','clearRect','beginPath','moveTo','lineTo','arc','fill','stroke','fillText']){
  const original=proto[op];
  proto[op]=function(...a){
   if(isCanvas(this.canvas)){
    const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
    const point=(x,y)=>({x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy});
    if((op==='fillRect'||op==='clearRect')&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-c.width)<2&&Math.abs(a[3]*m.d-c.height)<2)paints.set(c,{balls:[],tracks:[],texts:[],velocityStrokes:[]});
    const p=paints.get(c);
    if(op==='beginPath'){arcs.delete(this);lines.set(this,[]);}
    if(op==='moveTo'||op==='lineTo')lines.get(this)?.push(point(a[0],a[1]));
    if(p&&op==='stroke'&&['#166534','#4ade80'].includes(String(this.strokeStyle).toLowerCase())&&lines.get(this)?.length===2){
      p.velocityStrokes.push({points:lines.get(this).slice(),dash:this.getLineDash()});
    }
    if(op==='arc'){
      const [x,y,r,start,end]=a;
      arcs.set(this,{...point(x,y),r:Math.hypot(m.a,m.b)*r*sx,start,end});
    }
    const arc=arcs.get(this);
    if(p&&arc&&op==='fill'&&['#f472b6','#be185d'].includes(String(this.fillStyle).toLowerCase()))p.balls.push({...arc});
    if(p&&arc&&op==='stroke'&&['#cbd5e1','#334155'].includes(String(this.strokeStyle).toLowerCase()))p.tracks.push({...arc});
    if(p&&op==='fillText'){
      const [t,x,y]=a,mt=this.measureText(t),q=point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),u=point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent);
      p.texts.push({t:String(t),font:this.font,l:Math.min(q.x,u.x),r:Math.max(q.x,u.x),u:Math.min(q.y,u.y),b:Math.max(q.y,u.y)});
    }
   }
   return original.apply(this,a);
  };
 }
 window.pfM06Peek=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');
  if(!c?.dataset.verticalRendered||!paints.has(c))return null;
  const b=c.getBoundingClientRect(),state=JSON.parse(c.dataset.verticalRendered),view=JSON.parse(c.dataset.verticalViewport);
  const ppm=.24*Math.min(view.width,view.height)*view.scale;
  const expected={x:(.45*view.width+view.offsetX+state.x*ppm)*b.width/view.width,y:(.5*view.height+view.offsetY-state.y*ppm)*b.height/view.height};
  const paint=paints.get(c);
  const ball=paint.balls.find(q=>Math.hypot(q.x-expected.x,q.y-expected.y)<2);
  const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock],[data-testid=story-hud]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top};});
  return {state,view,auto:c.dataset.verticalAutoFit,paint,ball,expected,overlays,css:[b.width,b.height],viewport:[innerWidth,innerHeight],wallMs:performance.now()};
 };
};
const specs={
 'smooth-dome-derail':{R:1.6,v0:.01,t:2.8,td:2.0292738208672785,theta:48.19147298944372,outer:true},
 'inner-loop-subcritical':{R:1.4,v0:6.8,t:1.35,td:.5693585335711913,theta:62.82214502966877,outer:false},
 'light-rod-full-loop':{R:1.4,v0:7.6,t:4.2,rod:true},
 'inner-loop-critical':{R:1.6,v0:Math.sqrt(5*9.8*1.6),t:4.2,critical:true},
 'outer-launch-release':{R:1.6,v0:5,t:6,td:0,theta:30,outer:true,immediate:true},
 'inner-loop-side-turn':{R:1.6,v0:Math.sqrt(2*9.8*1.6),t:3.5,side:true}
};
const ids=Object.keys(specs),id=process.argv[2],spec=specs[id],index=ids.indexOf(id);assert.ok(spec);
const dist='apps/web/dist',out='artifacts/chat-m06-strict/'+id;fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_M06_BASE||source);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||['CHAT_SESSION_HANDOFF.md','scripts/requalification-chat-m06-strict.mjs','.github/workflows/v4-chat-m06-strict.yml'].includes(p)),'runtime source differs '+changed);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={id,spec,source,build,changed,checks:{},photos:{},failures:[],errors:[],outside:[],status:'NOT_SIGNED'};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
const {server,origin}=await startDistServer();let browser,context,page;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const create=async(width,height,dpr=1)=>{
  await context?.close();context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
  await context.addInitScript(installPaint);page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
  await page.goto(origin+'/PhysForge/?model=mech-vertical-circular');await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);await waitT(0);await settle();
 };
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const peek=()=>page.evaluate(()=>window.pfM06Peek()),state=async()=>(await peek()).state;
 const waitT=t=>page.waitForFunction(t=>Math.abs((window.pfM06Peek()?.state.t??-1)-t)<1e-9,t);
 const btn=id=>page.locator('[data-testid="'+id+'"]:visible'),canvas=()=>page.getByTestId('simulation-canvas');
 const photo=async name=>{const f=name+'.png';report.photos[f]=hash(await page.screenshot({path:path.join(out,f)}));return f};
 const runCase=async(name,fn)=>{try{await fn()}catch(e){report.failures.push({name,error:String(e.stack||e)});if(page&&!page.isClosed())try{await photo(name+'-failure')}catch{}}};
 const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
 const bounds=q=>{
  assert.ok(q.ball,'actual physical point absent');
  near(q.ball.x,q.expected.x,2,'point x');near(q.ball.y,q.expected.y,2,'point y');
  const labels=q.paint.texts.filter(q=>/^(O$|R$|θ|v$|v（方向，非比例）$|N(?:$| =)|Fᵣ(?:$| =)|mg(?:$| =)|脱轨|局部视野)/u.test(q.t));
  const ball={l:q.ball.x-q.ball.r,r:q.ball.x+q.ball.r,u:q.ball.y-q.ball.r,b:q.ball.y+q.ball.r,t:'point'},issues=[];
  for(const p of [ball,...labels]){if(p.l<-.5||p.u<-.5||p.r>q.css[0]+.5||p.b>q.css[1]+.5)issues.push([p.t,'clip']);for(const o of q.overlays)if(overlaps(p,o))issues.push([p.t,o.id])}
  for(const [i,a] of labels.entries())for(const b of labels.slice(i+1))if(overlaps(a,b))issues.push([a.t,b.t]);
  return issues;
 };
 await runCase('handle',async()=>{
  await create(1280,720);
  const initial=await peek();
  const position=async(radius,offset=0)=>{const q=await peek(),v=q.view,k=.24*Math.min(v.width,v.height)*v.scale,b=await canvas().boundingBox();return {x:b.x+.45*v.width+v.offsetX+radius*k+offset,y:b.y+.5*v.height+v.offsetY}};
  const at=await position(spec.R),target=await position(spec.R+.4);
  await page.mouse.move(at.x,at.y);await settle();assert.equal(await canvas().evaluate(c=>c.style.cursor),'pointer');
  await photo('radius-before');await page.mouse.down();await page.mouse.move(target.x,target.y);await page.mouse.up();await settle();
  const after=await peek(),r=Number(await page.getByTestId('param-slider-radius').inputValue());
  near(r,spec.R+.4,1e-9,'radius slider');near(Math.hypot(after.state.x,after.state.y),r,1e-8,'actual changed radius');near(after.state.speed,spec.v0,1e-8,'unchanged launch speed');assert.equal(after.state.t,0);
  report.checks.handle={initial:initial.state,after:after.state,r};await page.mouse.move(1,1);await settle();await photo('radius-after');
  if(index===0){
   await selectPreset(page,id,true);await waitT(0);await page.getByTestId('btn-fullscreen-speech').click();await settle();
   const p=await position(spec.R);await page.mouse.move(p.x,p.y);await settle();const low=(await peek()).paint.texts.find(q=>q.t.startsWith('R='));
   await page.setViewportSize({width:3840,height:2160});await settle();const h=await position(spec.R,20);
   await page.mouse.move(h.x,h.y);await settle();const high=(await peek()).paint.texts.find(q=>q.t.startsWith('R='));
   report.checks.handle4k={low,high,cursor:await canvas().evaluate(c=>c.style.cursor),offset:20};await photo('4k-handle-hover');
   assert.ok(low?.font.includes('12px')&&high?.font.includes('36px'),'4K label '+JSON.stringify(report.checks.handle4k));assert.equal(report.checks.handle4k.cursor,'pointer');
  }
 });
 await runCase('layers',async()=>{
  await create(1280,720);
  // Use enough actual evolution to distinguish the trace, even in the
  // tiny-perturbation dome (which begins with almost zero speed).
  await btn('btn-play-pause').click();await page.waitForFunction(t=>window.pfM06Peek()?.state.t>=t,index===0?1.4:.3);await btn('btn-play-pause').click();await settle();
  const labels=['圆弧轨道与轻杆轮廓','真实圆弧与脱轨抛体虚线','角度、半径与速度','实际受力矢量（等比例）'];
  const first=page.getByRole('checkbox',{name:labels[0],exact:true});if(!await first.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
  await page.mouse.move(1,1);await settle();const base=await peek(),png=()=>canvas().evaluate(c=>c.toDataURL('image/png')),initial=await png();
  const checks=[];report.checks.layers=checks;
  for(const [i,label] of labels.entries()){
   const cb=page.getByRole('checkbox',{name:label,exact:true}),was=await cb.isChecked();
   await cb.setChecked(!was);await page.mouse.move(1,1);await settle();const toggled=await peek(),changed=await png();
   assert.deepEqual(toggled.state,base.state);assert.deepEqual(toggled.view,base.view);
   assert.notEqual(changed,initial,'actual layer paint unchanged '+label);await photo('layer-'+i+'-toggled');
   await cb.setChecked(was);await page.mouse.move(1,1);await settle();const restored=await peek();
   assert.deepEqual(restored.state,base.state);assert.deepEqual(restored.view,base.view);assert.equal(await png(),initial,'canvas restore differs '+label);
   checks.push({label,was,restored:true,changedSHA:hash(Buffer.from(changed.split(',')[1],'base64'))});
  }
  await photo('layers-restored');
 });
 await runCase('measure',async()=>{
  await create(1280,720);for(let i=0;i<3;i++){await btn('btn-step').click();await settle()}
  const initial=await peek(),ruler=page.getByTestId('btn-tool-ruler'),angle=page.getByTestId('btn-tool-protractor');
  const checkMeasure=async(tool,pts)=>{
   const q=await peek(),v=q.view,ppm=.24*Math.min(v.width,v.height)*v.scale;
   const handles=page.getByTestId('ruler-toolbox-overlay').locator('circle.pointer-events-auto');assert.equal(await handles.count(),pts.length);
   const positions=[];for(const [i,[x,y]] of pts.entries()){
    const el=handles.nth(i),cx=Number(await el.getAttribute('cx')),cy=Number(await el.getAttribute('cy'));
    near(cx,.45*v.width+v.offsetX+x*ppm,.75,'measure x');near(cy,.5*v.height+v.offsetY-y*ppm,.75,'measure y');positions.push({cx,cy});
   }
   const label=await page.getByTestId(tool+'-measurement').textContent();
   if(tool==='ruler')assert.match(label,/L=2\.000 m/);else assert.equal(label,'45.0°');
   return {positions,label,view:v};
  };
  const rp=[[-1,.4],[1,.4]],ap=[[1.2,0],[0,0],[.9,.9]];
  await ruler.click();await settle();const ground=await checkMeasure('ruler',rp);
  const menu=page.getByTestId('btn-tools-menu'),sel=page.getByTestId('select-reference-frame');await menu.click();await sel.selectOption('circular-ball');await menu.click();await settle();
  const follow=await peek();assert.deepEqual(follow.state,initial.state);near(follow.view.offsetX,initial.view.offsetX,.01,'follow entry x');near(follow.view.offsetY,initial.view.offsetY,.01,'follow entry y');
  await btn('btn-step').click();await waitT(initial.state.t+1/60);await settle();const stepped=await peek(),k=.24*Math.min(follow.view.width,follow.view.height)*follow.view.scale;
  near(stepped.view.offsetX+k*stepped.state.x,follow.view.offsetX+k*follow.state.x,.02,'lock x');near(stepped.view.offsetY-k*stepped.state.y,follow.view.offsetY-k*follow.state.y,.02,'lock y');
  const r=await checkMeasure('ruler',rp);await photo('follow-ruler');await angle.click();await settle();const ang=await checkMeasure('protractor',ap);await photo('follow-angle');
  await menu.click();await sel.selectOption('ground');await menu.click();await settle();assert.deepEqual(await state(),stepped.state);const restored=await checkMeasure('protractor',ap);await photo('ground-angle');
  report.checks.measure={ground,follow:follow.view,stepped:stepped.view,r,ang,restored};
 });
 await runCase('compact',async()=>{
  await create(1024,index%2?768:576,2);
  const q=await peek();await photo('compact-initial-workbench');const initialIssues=bounds(q);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();const full=await peek();assert.deepEqual(full.state,q.state);await photo('compact-initial-fullscreen');const fullIssues=bounds(full);
  await btn('btn-play-pause').click();await page.waitForFunction(t=>window.pfM06Peek()?.state.t>=t,spec.immediate?2.15:spec.td===undefined?1.2:spec.td+.15,{timeout:15000});
  await btn('btn-play-pause').click();await settle();const after=await peek(),endIssues=bounds(after);await photo('compact-event-fullscreen');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();const returned=await peek(),returnIssues=bounds(returned);assert.deepEqual(returned.state,after.state);await photo('compact-event-workbench');
  report.checks.compact={q,full,after,returned,issues:[...initialIssues,...fullIssues,...endIssues,...returnIssues]};
  assert.deepEqual(report.checks.compact.issues,[],'compact obstructions');
 });
 if(index===0)for(const cfg of [{w:1280,h:720,dpr:1},{w:1024,h:576,dpr:2}]){
  await runCase('story-'+cfg.w,async()=>{
   await create(cfg.w,cfg.h,cfg.dpr);await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
   const c={cfg,beats:[]};report.checks['story'+cfg.w]=c;
   const badge=page.getByTestId('story-freeze-badge'),progress=page.getByTestId('story-progress'),play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   for(let i=0;i<3;i++){
    if(i)await page.getByTestId('btn-story-next').click();
    await page.waitForFunction(idx=>document.querySelector('[data-testid=story-progress]')?.textContent===(idx+1)+'/3',i);
    if(i<2){await badge.waitFor({state:'visible',timeout:15000});await settle();assert.equal(await play.getAttribute('aria-label'),'运行')}
    else {await page.waitForFunction(()=>window.pfM06Peek()?.state.y>1.38,{timeout:15000});await play.click();await settle()}
    const q=await peek(),issues=bounds(q),b={index:i,state:q.state,view:q.view,auto:q.auto,issues,badge:await badge.count()?await badge.textContent():null};c.beats.push(b);await photo('story-'+cfg.w+'-beat-'+i);
    if(i===0){assert.equal(q.state.derailed,1);near(q.state.normalForceN,0,1e-10,'story detached N')}
    if(i===1){assert.equal(q.state.derailed,0);assert.ok(q.state.normalForceN<=.050001&&q.state.normalForceN>=-1e-8);assert.ok(q.state.y>1.38)}
    if(i===2){assert.equal(q.state.derailed,0);assert.ok(q.state.normalForceN>0);assert.equal(await badge.count(),0)}
    await page.waitForTimeout(100);assert.deepEqual(await state(),q.state,'frozen story advanced');
    assert.equal(q.auto,'true','built-in comparison camera not active');
   }
   if(cfg.w===1280){
    const start=await peek(),box=await canvas().boundingBox(),x=box.x+box.width*.23,y=box.y+box.height*.5;
    await page.mouse.move(x,y);await page.mouse.wheel(0,-160);await settle();const zoom=await peek();
    assert.ok(zoom.view.scale>start.view.scale);assert.equal(zoom.auto,'false');assert.deepEqual(zoom.state,start.state);
    await page.mouse.down();await page.mouse.move(x+35,y+25,{steps:5});await page.mouse.up();await settle();const pan=await peek();
    assert.ok(Math.hypot(pan.view.offsetX-zoom.view.offsetX,pan.view.offsetY-zoom.view.offsetY)>20);assert.equal(pan.auto,'false');
    await page.waitForTimeout(200);await settle();assert.deepEqual((await peek()).view,pan.view);assert.deepEqual(await state(),start.state);
    c.manual={start:start.view,zoom:zoom.view,pan:pan.view};await photo('story-manual-camera');
   }
   await page.getByTestId('btn-story-prev').click();await page.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/3');await badge.waitFor({state:'visible',timeout:15000});await settle();assert.equal((await peek()).state.derailed,0);await photo('story-'+cfg.w+'-back');
   await page.getByTestId('btn-toggle-story').click();await page.getByTestId('btn-exit-fullscreen-speech').click();
   assert.deepEqual(c.beats.flatMap(b=>b.issues),[],'authored Story obstructions');
  });
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);assert.deepEqual(report.failures,[],'strict supplemental failures');
 report.status='M06_STRICT_SUPPLEMENTAL_PASS';
}finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await context?.close();await browser?.close();await new Promise(r=>server.close(r))}
