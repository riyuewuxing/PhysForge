import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

const installPaint=()=>{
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
   const overlays=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock],[data-testid=story-hud]')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect();return{id:n.dataset.testid,l:q.left-b.left,r:q.right-b.left,u:q.top-b.top,b:q.bottom-b.top};});
   return {state:JSON.parse(c.dataset.contactRendered),view:JSON.parse(c.dataset.contactViewport),auto:c.dataset.contactAutoFit,paint:p,overlays,css:[b.width,b.height],viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,wallMs:performance.now()};
  };
 };

const specs={
 'conveyor-horizontal-startup':{event:4/2.45,theta:0,v:4,initialV:0,m:2,target:3},
 'conveyor-inclined-downward-break':{event:4/(9.8*(Math.sin(37*Math.PI/180)+.25*Math.cos(37*Math.PI/180))),theta:37,v:-4,initialV:0,m:2,target:-3},
 'conveyor-misconception-positive-friction':{event:5/2.94,theta:0,v:5,initialV:0,m:1.5,target:4},
 'plank-smooth-ground-momentum':{event:6/2.94,theta:0,v:0,initialV:6,m:2,plank:true,target:1}
};
const ids=Object.keys(specs),id=process.argv[2],spec=specs[id],index=ids.indexOf(id);
assert.ok(spec);
const dist='apps/web/dist',out='artifacts/chat-m05-strict/'+id;
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_M05_BASE||source);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||p==='CHAT_SESSION_HANDOFF.md'||p==='scripts/requalification-chat-m04-layer-proof.mjs'||p==='.github/workflows/v4-chat-m04-layer-proof.yml'||p==='scripts/requalification-chat-m05-strict.mjs'||p==='.github/workflows/v4-chat-m05-strict.yml'),'runtime source differs '+changed);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={id,spec,source,build,changed,checks:{},photos:{},failures:[],errors:[],outside:[],status:'NOT_SIGNED'};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
const {server,origin}=await startDistServer();let browser,context,page;
const a=spec.theta*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
const blockOrigin=s=>({x:s.xBlock*ca,y:s.xBlock*sa});
try{
 browser=await launchBrowser();report.browser=browser.version();
 const create=async(width,height,dpr=1)=>{
   await context?.close();
   context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
   await context.addInitScript(installPaint);
   page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
   await page.goto(origin+'/PhysForge/?model=mech-block-conveyor');await page.getByTestId('preset-select').waitFor();await selectPreset(page,id,true);await waitT(0);await settle();
 };
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const peek=()=>page.evaluate(()=>window.pfM05Peek());
 const waitT=t=>page.waitForFunction(t=>Math.abs((window.pfM05Peek()?.state.t??-1)-t)<1e-9,t);
 const btn=id=>page.locator('[data-testid="'+id+'"]:visible');
 const canvas=()=>page.getByTestId('simulation-canvas');
 const photo=async(name)=>{const f=name+'.png';report.photos[f]=hash(await page.screenshot({path:path.join(out,f)}));return f};
 const runCase=async(name,fn)=>{try{await fn()}catch(e){report.failures.push({name,error:String(e.stack||e)});if(page&&!page.isClosed())try{await photo(name+'-failure')}catch{}}};
 const bounds=q=>{
   assert.equal(q.paint.blocks.length,1,'actual block paint missing');
   const labels=q.paint.texts.filter(q=>/^(m₁|v[₁₂]=|f₁=|f地=|无限传送带|无限长木板|有限传送带|有限木板|共速锁定|相对滑动|边界)/u.test(q.t));
   assert.ok(labels.some(x=>x.t==='m₁'));
   const b=q.paint.blocks[0],v=q.view,k=.24*Math.min(v.width,v.height)*v.scale,s=q.state;
   near((b.l+b.r)/2,.45*v.width+v.offsetX+(s.xBlock*ca-.21*sa)*k,2,'physical block x');
   near((b.u+b.b)/2,.5*v.height+v.offsetY-(s.xBlock*sa+.21*ca)*k,2,'physical block y');
   const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
   const issues=[];
   for(const x of [b,...labels]){
     if(x.l<-.5||x.u<-.5||x.r>q.css[0]+.5||x.b>q.css[1]+.5)issues.push(['CLIP',x.t??'block']);
     for(const o of q.overlays)if(overlap(x,o))issues.push(['OVERLAY',x.t??'block',o.id]);
   }
   for(const [i,x] of labels.entries())for(const y of labels.slice(i+1))if(overlap(x,y))issues.push(['TEXT',x.t,y.t]);
   return issues;
 };
 const state=async()=> (await peek()).state;
 const getCanvas=()=>canvas().evaluate(c=>c.toDataURL('image/png'));
 const reset=async()=>{await btn('btn-reset').click();await waitT(0);await settle()};
 await runCase('handle',async()=>{
   await create(1280,720);
   const initial=await peek();
   const position=async(v,offset=0)=>{
     const q=await peek(),b=await canvas().boundingBox(),vp=q.view,k=.24*Math.min(vp.width,vp.height)*vp.scale,n=spec.plank?-.92:-1.14;
     return {x:b.x+.45*vp.width+vp.offsetX+(.3*v*ca-n*sa)*k+offset,y:b.y+.5*vp.height+vp.offsetY-(.3*v*sa+n*ca)*k};
   };
   const start=await position(spec.v),target=await position(spec.target);
   await page.mouse.move(start.x,start.y);await settle();
   assert.equal(await canvas().evaluate(c=>c.style.cursor),'pointer','launch handle hit');
   const label=(await peek()).paint.texts.find(q=>q.t.startsWith(spec.plank?'v板₀=':'v带='));
   assert.ok(label,'actual hover label');await photo('handle-before');
   await page.mouse.down();await page.mouse.move(target.x,target.y);await page.mouse.up();await settle();
   const after=await peek(),slider=page.getByTestId('param-slider-'+(spec.plank?'plankInitialV':'beltVelocity'));
   near(Number(await slider.inputValue()),spec.target,1e-9,'drag slider');
   near(after.state.vCarrier,spec.target,1e-9,'actual carrier initial v');near(after.state.vBlock,spec.initialV,1e-9,'unchanged initial block v');assert.equal(after.state.t,0);
   report.checks.handle={initial:initial.state,after:after.state,hover:label,start,target};await page.mouse.move(1,1);await settle();await photo('handle-after');
   if(index===0){
     await selectPreset(page,id,true);await waitT(0);
     await page.getByTestId('btn-fullscreen-speech').click();await settle();
     const p=await position(spec.v);await page.mouse.move(p.x,p.y);await settle();
     const low=(await peek()).paint.texts.find(q=>q.t.startsWith('v带='));
     await page.setViewportSize({width:3840,height:2160});await settle();
     const hi=await position(spec.v,20);
     await page.mouse.move(hi.x,hi.y);await settle();
     const high=(await peek()).paint.texts.find(q=>q.t.startsWith('v带='));
     report.checks.handle4k={low,high,cursor:await canvas().evaluate(c=>c.style.cursor),offset:20};await photo('4k-handle-hover');
     assert.ok(low?.font.includes('12px')&&high?.font.includes('36px'),'4K handle font/hit failed '+JSON.stringify(report.checks.handle4k));
     assert.equal(report.checks.handle4k.cursor,'pointer');
   }
 });
 await runCase('layers',async()=>{
   await create(1280,720);
   for(let i=0;i<12;i++){await btn('btn-step').click();await settle()}
   const cb=page.getByRole('checkbox',{name:'运动物块',exact:true});
   if(!await cb.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();
   await page.mouse.move(1,1);await settle();
   const initial=await peek(),base=await getCanvas();
   const layerChecks=[];report.checks.layers=layerChecks;
   const labels=['传送带 / 长木板本体','运动物块','相对划痕长度 Δx_rel 可视条','速度与摩擦力方向矢量'];
   for(const [i,label] of labels.entries()){
     const cb=page.getByRole('checkbox',{name:label,exact:true});assert.ok(await cb.isChecked());
     await cb.uncheck();await page.mouse.move(1,1);await settle();
     const off=await peek(),offPNG=await getCanvas();assert.deepEqual(off.state,initial.state);assert.deepEqual(off.view,initial.view);assert.notEqual(offPNG,base,'no actual canvas change '+label);
     await photo('layer-'+i+'-off');
     await cb.check();await page.mouse.move(1,1);await settle();
     const on=await peek(),onPNG=await getCanvas();assert.deepEqual(on.state,initial.state);assert.deepEqual(on.view,initial.view);assert.equal(onPNG,base,'layer restore differs '+label);
     layerChecks.push({label,offSha:hash(Buffer.from(offPNG.split(',')[1],'base64')),onSha:hash(Buffer.from(onPNG.split(',')[1],'base64')),restored:true});
   }
   await photo('layers-restored');
   if(index===0){
     await reset();
     const len=page.getByTestId('param-slider-carrierLengthM');if(!await len.isVisible())await page.locator('details').filter({has:len}).locator('summary').click();
     await len.fill('2');await waitT(0);await btn('btn-play-pause').click();
     await page.waitForFunction(()=>window.pfM05Peek()?.state.terminal===1,null,{timeout:10000});await settle();
     const event=await peek(),b=await getCanvas(),pin=page.getByRole('checkbox',{name:'共速临界突变点',exact:true});
     assert.ok(event.paint.texts.some(q=>q.t.startsWith('边界')));
     await pin.uncheck();await page.mouse.move(1,1);await settle();const off=await peek();assert.ok(!off.paint.texts.some(q=>q.t.startsWith('边界')));assert.deepEqual(off.state,event.state);assert.notEqual(await getCanvas(),b);await photo('edge-pin-off');
     await pin.check();await page.mouse.move(1,1);await settle();assert.equal(await getCanvas(),b);await photo('edge-pin-on');report.checks.edgePin={state:event.state,restored:true};
   }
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
   await ruler.click();await settle();const g=await checkMeasure('ruler',rp);
   const menu=page.getByTestId('btn-tools-menu'),sel=page.getByTestId('select-reference-frame');
   await menu.click();await sel.selectOption('block');await menu.click();await settle();
   const follow=await peek();assert.deepEqual(follow.state,initial.state);near(follow.view.offsetX,initial.view.offsetX,.01,'block follow entry x');near(follow.view.offsetY,initial.view.offsetY,.01,'block follow entry y');
   await btn('btn-step').click();await waitT(initial.state.t+1/60);await settle();
   const stepped=await peek(),o=blockOrigin(follow.state),q=blockOrigin(stepped.state),k=.24*Math.min(follow.view.width,follow.view.height)*follow.view.scale;
   near(stepped.view.offsetX+k*q.x,follow.view.offsetX+k*o.x,.02,'block lock x');near(stepped.view.offsetY-k*q.y,follow.view.offsetY-k*o.y,.02,'block lock y');
   const r=await checkMeasure('ruler',rp);await photo('block-follow-ruler');await angle.click();await settle();const ang=await checkMeasure('protractor',ap);await photo('block-follow-angle');
   await menu.click();await sel.selectOption('ground');await menu.click();await settle();assert.deepEqual(await state(),stepped.state);
   const restored=await checkMeasure('protractor',ap);await photo('ground-angle');
   report.checks.measure={g,follow:follow.view,stepped:stepped.view,r,ang,restored};
 });
 for(const cfg of [{w:1280,h:720,dpr:1},{w:1024,h:576,dpr:2}]){
   await runCase('story-'+cfg.w,async()=>{
     await create(cfg.w,cfg.h,cfg.dpr);
     const initial=await peek();await photo('compact-'+cfg.w+'-workbench');
     await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await state(),initial.state);
     await photo('compact-'+cfg.w+'-fullscreen');
     await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
     await page.getByTestId('story-hud').getByRole('button',{name:new RegExp('第 '+(index+1)+' 镜：')}).click();
     await page.waitForFunction(({idx,v,b})=>document.querySelector('[data-testid=story-progress]')?.textContent===(idx+1)+'/4'&&window.pfM05Peek()?.state.t===0&&Math.abs(window.pfM05Peek()?.state.vCarrier-v)<1e-9&&Math.abs(window.pfM05Peek()?.state.vBlock-b)<1e-9,{idx:index,v:spec.v,b:spec.initialV});await settle();
     const q=await peek(),c={cfg,initial:q,initialIssues:bounds(q)};report.checks['story'+cfg.w]=c;await photo('story-'+cfg.w+'-initial');
     await btn('btn-play-pause').click();await page.waitForFunction(t=>window.pfM05Peek()?.state.t>=t,spec.event+.3,{timeout:15000});await btn('btn-play-pause').click();await settle();
     const end=await peek();c.end=end;c.endIssues=bounds(end);await photo('story-'+cfg.w+'-post-event');
     if(spec.theta){assert.ok(end.state.frictionOnBlockN>0);assert.equal(end.state.coMovingLocked,0)}else{assert.equal(end.state.coMovingLocked,1);near(end.state.vCarrier,spec.plank?2:spec.v,1e-7,'locked carrier v')}
     near(end.state.totalMechanicalEnergy-q.state.totalMechanicalEnergy+end.state.frictionHeat+end.state.groundHeat-end.state.carrierWork,0,1e-6,'story energy');
     await page.waitForTimeout(100);assert.deepEqual(await state(),end.state);
     if(index===0&&cfg.w===1280){
       const start=await peek(),box=await canvas().boundingBox(),x=box.x+box.width*.25,y=box.y+box.height*.65;
       await page.mouse.move(x,y);await page.mouse.wheel(0,-180);await settle();const zoom=await peek();
       assert.ok(zoom.view.scale>start.view.scale);assert.equal(zoom.auto,'false');assert.deepEqual(zoom.state,start.state);
       await page.mouse.down();await page.mouse.move(x+35,y+25,{steps:5});await page.mouse.up();await settle();const pan=await peek();
       assert.ok(Math.hypot(pan.view.offsetX-zoom.view.offsetX,pan.view.offsetY-zoom.view.offsetY)>20);assert.equal(pan.auto,'false');
       await page.waitForTimeout(200);await settle();assert.deepEqual((await peek()).view,pan.view);assert.deepEqual(await state(),start.state);
       c.manual={start:start.view,zoom:zoom.view,pan:pan.view};await photo('story-manual-camera');
     }
     const nav=page.getByTestId(index===3?'btn-story-prev':'btn-story-next');await nav.click();await page.waitForFunction(()=>window.pfM05Peek()?.state.t===0);
     await page.getByTestId('story-hud').getByRole('button',{name:new RegExp('第 '+(index+1)+' 镜：')}).click();await page.waitForFunction(({idx,v})=>document.querySelector('[data-testid=story-progress]')?.textContent===(idx+1)+'/4'&&window.pfM05Peek()?.state.t===0&&window.pfM05Peek()?.state.vCarrier===v,{idx:index,v:spec.v});
     await page.getByTestId('btn-toggle-story').click();await settle();await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
     assert.deepEqual([...c.initialIssues,...c.endIssues],[],'actual Story obstruction');
   });
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);assert.deepEqual(report.failures,[],'strict supplemental failures');
 report.status='M05_STRICT_SUPPLEMENTAL_PASS';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(r=>server.close(r));
}
