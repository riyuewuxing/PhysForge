import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const chosen=process.argv[2],specs={
 m08:{model:'mech-collision-recoil',preset:'boat-person-recoil',view:'collisionViewport',physics:'collisionRendered',group:'m08-boat-initial',initial:s=>s.mode==='boat-recoil'&&s.v10===2&&s.t===0},
 e04:{model:'em-induction-double-rod',preset:'single-rod-capacitor',view:'inductionView',physics:'inductionRendered',group:'rod1-inputs',initial:s=>s.rodMode==='single'&&s.v1===4},
 b4:{model:'builder-mechanics-lab',preset:'elastic-equal-mass',view:'b4Viewport',physics:'b4Rendered',group:null,initial:s=>s.scenario==='elastic-collision'&&s.primaryVx>0},
 b5:{model:'builder-custom-ode-lab',preset:'harmonic-undamped',view:'odeView',physics:'odeRendered',group:'b5-model-inputs',initial:s=>s.template==='harmonic-custom'&&s.x===1.5},
 m03:{model:'mech-constrained-velocity',preset:'dual-rope-asymmetric',view:'constrainedViewport',physics:'constrainedRendered',group:'m03-right-rope',initial:s=>s.mode==='dual-rope-pull'&&s.xA===1.5},
 c02:{model:'comp-chaos-normal-coriolis',preset:'coupled-normal-modes-beat',view:'advancedMechanicsView',physics:'advancedMechanicsRendered',group:'normal-mode-inputs',initial:s=>s.mode==='normal-modes'&&s.params.normalExcite==='single-beat'},
 m02:{model:'mech-dynamic-equilibrium',preset:'dead-knot-triangle',view:'equilibriumViewport',physics:'equilibriumRendered',group:null,initial:s=>s.angleDeg===37&&s.solutionDefined===1},
 m06:{model:'mech-vertical-circular',preset:'light-rod-full-loop',view:'verticalViewport',physics:'verticalRendered',group:null,initial:s=>s.mode==='light-rod'&&s.y===-1.4},
 e07:{model:'em-ac-generator-rms',preset:'sine-ac-neutral-plane',view:'generatorView',physics:'generatorRendered',group:'generator-source',initial:s=>s.waveform==='sine'&&s.sourceEmfV===0},
 m09:{model:'mech-spring-separation',preset:'horizontal-natural-length-sep',view:'springViewport',physics:'springRendered',group:'m09-spring-stiffness',initial:s=>s.t===0&&s.s1===-1&&s.initialComp===1},
 e05:{model:'em-wireframe-rotation',preset:'faraday-copper-disk',view:'wireView',physics:'wireRendered',group:'rotation-rate',initial:s=>s.mode==='faraday-disk'&&s.omegaRadS===5},
 m07:{model:'mech-conical-turntable',preset:'conical-pendulum-rest',view:'turntableViewport',physics:'turntableRendered',group:'conical-pendulum-operating-conditions',initial:s=>s.mode==='conical-pendulum'&&s.rotatingCone===0}
},spec=specs[chosen],html=process.argv[3],source=process.env.GITHUB_SHA;
const webOnly=html==='--web-only';
assert.ok(spec&&html);assert.match(source??'',/^[a-f0-9]{40}$/);
const raw=webOnly?null:fs.readFileSync(html),h=x=>createHash('sha256').update(x).digest('hex');
const out='artifacts/dot-direct-classroom-camera-'+chosen;
fs.mkdirSync(out,{recursive:true});
const report={source,model:spec.model,preset:spec.preset,scope:'Trusted pointer and 2-contact browser camera on a safe classroom preset. No actual device and no trace replay of already verified physics.',hostRows:[],html:raw?{bytes:raw.length,sha256:h(raw)}:null,status:'HOLD'};
const near=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+' '+a+' != '+b);
const trans=v=>[v.scale,v.offsetX,v.offsetY];
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const offline of webOnly?[false]:[false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,status:'HOLD',images:[],errors:[]};
  report.hostRows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(9000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const cv=p.getByTestId(id),read=()=>cv.evaluate((el,{view,physics})=>({r:el.getBoundingClientRect().toJSON(),v:JSON.parse(el.dataset[view]||'null'),s:JSON.parse(el.dataset[physics]||'null')}),{view:spec.view,physics:spec.physics});
  const capture=async tag=>{const file=host+'-'+tag+'.png',buf=await p.screenshot({path:out+'/'+file});row.images.push({file,bytes:buf.length,sha256:h(buf)});};
  const stable=s=>['b4','c02'].includes(chosen)?Object.fromEntries(Object.entries(s).filter(([key])=>key!==(chosen==='b4'?'rapierActive':'bounds'))):s;
  async function scaleChange(prior){await p.waitForFunction(({id,key,prior})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[key]).scale-prior)>1e-5,{id,key:spec.view,prior},{timeout:3500});return (await read()).v;}
  try {
   await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+spec.model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,spec.model);await selectPreset(p,spec.preset,true);}
   await p.waitForFunction(({id,key,phys})=>{const c=document.querySelector('[data-testid="'+id+'"]');return !!c?.dataset[key]&&JSON.parse(c.dataset[phys]||'null')?.t===0;},{id,key:spec.view,phys:spec.physics});
   const before=await read();assert.ok(spec.initial(before.s));
   await p.evaluate(()=>{
    window.__classroomCamera=[];
    for(const type of ['pointerdown','gotpointercapture','lostpointercapture','pointercancel','pointerup','wheel','dblclick'])
     document.addEventListener(type,e=>window.__classroomCamera.push({type,trusted:e.isTrusted,pointerId:e.pointerId,kind:e.pointerType,id:e.target?.getAttribute?.('data-testid')}),true);
   });
   const points=await cv.evaluate(el=>{const r=el.getBoundingClientRect();return [.14,.20,.29,.36,.47,.65].flatMap(x=>[.12,.18,.24,.32].map(y=>({x:r.left+r.width*x,y:r.top+r.height*y}))).filter(q=>[[-98,0],[-57,0],[0,0],[57,0],[98,0],[27,16]].every(([dx,dy])=>document.elementFromPoint(q.x+dx,q.y+dy)===el));});
   let at;
   for(const q of points){
    await p.mouse.move(q.x,q.y);
    if(await cv.evaluate(el=>getComputedStyle(el).cursor!=='pointer')){at=q;break;}
   }
   assert.ok(at,'actual uncovered non-control background path');
   await capture('baseline');
   await p.mouse.down();await p.mouse.move(at.x+24,at.y+12,{steps:6});await p.mouse.up();
   const panned=(await read()).v;near(panned.scale,before.v.scale,1e-7,'pan scale stable');near(panned.offsetX-before.v.offsetX,24,1.5,'native pan x');near(panned.offsetY-before.v.offsetY,12,1.5,'native pan y');
   await p.mouse.move(at.x,at.y);await p.mouse.wheel(0,-125);
   const zoomed=await scaleChange(panned.scale),ratio=zoomed.scale/panned.scale;assert.ok(ratio>1);
   for(const [size,off,local,frac] of [['width','offsetX',at.x-before.r.left,.45],['height','offsetY',at.y-before.r.top,.50]]){
    near(zoomed[off],local-frac*zoomed[size]-(local-frac*panned[size]-panned[off])*ratio,2,'cursor-anchor '+size);
   }
   const cdp=await ctx.newCDPSession(p),f=d=>[{x:at.x-d,y:at.y,id:1},{x:at.x+d,y:at.y,id:2}];
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:f(57)});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:f(96)});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const pinched=await scaleChange(zoomed.scale);assert.ok(pinched.scale>zoomed.scale);
   assert.deepEqual(stable((await read()).s),stable(before.s));await capture('native-pan-wheel-pinch');
   await p.mouse.dblclick(at.x,at.y);
   const reset=await scaleChange(pinched.scale);
   near(reset.scale,before.v.scale,.005,'reset initial scale');near(reset.offsetX,before.v.offsetX,2,'reset offset x');near(reset.offsetY,before.v.offsetY,2,'reset offset y');
   assert.deepEqual(stable((await read()).s),stable(before.s));
   await capture('reset');
   const trace=await p.evaluate(()=>window.__classroomCamera);row.native=trace;
   for(const kind of ['wheel','dblclick'])assert.ok(trace.some(v=>v.type===kind&&v.trusted&&v.id===id),'actual canvas '+kind);
   assert.ok(new Set(trace.filter(v=>v.type==='pointerdown'&&v.trusted&&v.kind==='touch'&&v.id===id).map(v=>v.pointerId)).size>=2,'two genuine active browser contacts');
   row.transforms={start:trans(before.v),panned:trans(panned),zoomed:trans(zoomed),pinched:trans(pinched),reset:trans(reset)};
   const chip=spec.group?p.getByTestId('direct-scalar-'+spec.group):null;
   const box=chip?await chip.boundingBox():null;
   if(offline)await p.getByRole('button',{name:'POE 遮罩',exact:true}).click();
   else{
    if(!await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-poe-mask').click();
   }
   const reveal=p.getByRole('button',{name:offline?'POE 预测阶段 · 点击揭晓观察':'揭晓观察（Observe）',exact:true});
   await reveal.waitFor({state:'visible'});if(chip)await chip.waitFor({state:'hidden'});
   const maskedPoint=box?{x:box.x+box.width/2,y:box.y+box.height/2}:at;
   assert.ok(await p.evaluate(({x,y,file})=>{const m=file?[...document.querySelectorAll('button')].find(o=>o.textContent.trim()==='POE 预测阶段 · 点击揭晓观察')?.parentElement:document.querySelector('[data-testid=poe-mask-overlay]');const hit=document.elementFromPoint(x,y);return Boolean(m&&hit&&m.contains(hit)&&!hit.closest('button'));},{...maskedPoint,file:offline}),'actual overlay owns former native input spot');
   const m=await read();await p.mouse.click(maskedPoint.x,maskedPoint.y);await p.mouse.wheel(0,-125);await p.waitForTimeout(120);
   const m2=await read();assert.deepEqual(trans(m.v),trans(m2.v));assert.deepEqual(stable(m.s),stable(m2.s));await capture('masked-noop');
   await reveal.click();if(chip)await chip.waitFor({state:'visible'});
   assert.deepEqual(stable((await read()).s),stable(before.s));assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await capture('hold')}catch{}}
  finally{await ctx.close();}
 }
}finally{
 report.status=report.hostRows.length===(webOnly?1:2)&&report.hostRows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.hostRows.map(x=>[x.host,x.status,x.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
