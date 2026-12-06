// Independent analytical references and actual Canvas paths for civilian teaching devices.
// No simulator/solver imports, no store setters, no synthetic screenshots.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product='602b69dbfaa8277f27e3be786c79cdcf989ed716',source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),root='apps/web/dist',hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
assert.equal(git('merge-base',product,source),product);assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>['scripts/requalification-c010-t05-s02-motion.mjs','scripts/requalification-c010-t05-s02-pointer.mjs','.github/workflows/v4-c010-t05-s02-pointer-native.yml'].includes(p)));
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});assert.equal(build.source,product);assert.equal(build.distSha256,'43acf5070e52f6fa9da688087e413a646723b306c16a5fdedb26f8a41dbc98c6');assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const group=process.argv[2],q=1.602176634e-19,m=1.67262192369e-27,c=299792458,U=25000;
const cases={
 beams:[{id:'selector',preset:'velocity-selector-spectrometer',device:'velocity-selector'},{id:'spectrometer',preset:'velocity-selector-spectrometer',device:'mass-spectrometer'}],
 classic:[{id:'classic',preset:'cyclotron-classic-vs-rel',device:'cyclotron',B:1.5,R:.45,relative:false}],
 relative:[{id:'relative',preset:'cyclotron-classic-vs-rel',device:'cyclotron',B:1.5,R:.45,relative:true},{id:'low',preset:'cyclotron-gap-classroom',device:'cyclotron',B:.6,R:.15,relative:false}],
 sensors:[{id:'hall',preset:'hall-electron-vs-hole',device:'hall-sensor',vx:-1.2},{id:'mhd',preset:'mhd-peak-power',device:'mhd-generator',vx:1.2},{id:'flow',preset:'flowmeter-open-circuit',device:'em-flowmeter',vx:1.2}]
}[group];assert.ok(cases);
const out=path.resolve('artifacts/c010-t05-s02-motion',group);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,group,rows:[],external:[],scope:'Actual browser Canvas trajectory head/trace and independent physical references, 8 stock/variant trajectories; scoped not strict'};
const close=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+' '+JSON.stringify({a,b,tol}));
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap();
 const active=c=>c.canvas instanceof HTMLCanvasElement&&c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,observe)=>{const old=proto[name];proto[name]=function(...args){observe(this,args);return old.apply(this,args)}};
 const pt=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return{x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{if(!active(c)||x!==0||y!==0)return;const a=pt(c,x,y),b=pt(c,x+w,y+h),r=c.canvas.getBoundingClientRect();if(Math.abs(b.x-a.x-r.width)<2&&Math.abs(b.y-a.y-r.height)<2)frames.set(c.canvas,{heads:[],trails:[],hud:[],labels:[]})});
 wrap('beginPath',c=>{if(active(c))paths.set(c,{points:[],arcs:[]})});
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>{if(active(c))paths.get(c)?.points.push(pt(c,x,y))});
 wrap('arc',(c,[x,y,r])=>{if(active(c))paths.get(c)?.arcs.push({...pt(c,x,y),radius:r})});
 wrap('fill',c=>{if(!active(c))return;const f=frames.get(c.canvas),p=paths.get(c),color=String(c.fillStyle).toLowerCase();if(f&&p?.arcs.length===1&&['#fff1c7','#4ade80','#f43f5e'].includes(color))f.heads.push({...p.arcs[0],color})});
 wrap('stroke',c=>{if(!active(c))return;const f=frames.get(c.canvas),p=paths.get(c),color=String(c.strokeStyle).toLowerCase();if(f&&p?.points.length>1&&['#ffd37a','#38bdf8'].includes(color))f.trails.push({points:p.points.slice(),color,width:c.lineWidth})});
 wrap('fillText',(c,[v])=>{const f=frames.get(c.canvas);if(!active(c)||!f)return;const t=String(v);if(t.startsWith('真实洛伦兹轨迹 · ')||t.includes(' 次过缝 · t=')||t.endsWith('示意慢放'))f.hud.push(t)});
 window.__pfDevicePaint=()=>{const el=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(el?.dataset.deviceRendered??'null'),g=JSON.parse(el?.dataset.deviceFraming??'null'),f=el&&frames.get(el);if(!s||!g||!f)return null;return {s,g,paint:f}};
}
// Independent semicircle geometry. Solve the wall intersection analytically
// from circle-circle intersection (not the model's event bisection).
function cyclReference(spec){
 let K=0,tau=0,y=0;const arcs=[],unit=m/(q*spec.B),mc2=m*c*c;let terminal='detuned';
 for(let i=0;i<2000;i++){
  const phi=tau-i*Math.PI;if(spec.relative&&phi>=Math.PI/2)break;
  K+=q*U*Math.cos(phi);const gamma=spec.relative?1+K/mc2:1,pr=spec.relative?Math.sqrt(K*(K+2*mc2))/c:Math.sqrt(2*m*K);
  const rho=pr/(q*spec.B*spec.R),sign=i%2?-1:1,cy=y-sign*rho;let end=Math.PI;
  if(Math.abs(cy-sign*rho)>=1){const cosine=(1-rho*rho-cy*cy)/(2*cy*sign*rho);end=Math.acos(Math.max(-1,Math.min(1,cosine)));terminal='wall'}
  arcs.push({start:tau,end:tau+end*gamma,y,cy,rho,sign,gamma,K,phi});tau+=end*gamma;y=cy+sign*rho*Math.cos(end);
  if(terminal==='wall')break;
 }
 assert.ok(arcs.length>0&&arcs.length<2000);const rate=Math.max(1.5*Math.PI,tau/8);
 return {arcs,endTau:tau,rate,unit,terminal};
}
function reference(spec,t,cyc,actualGap){
 if(cyc){const tau=Math.min(cyc.endTau,t*cyc.rate),a=cyc.arcs[actualGap-1];assert.ok(a,'invalid actual gap count');assert.ok(tau>=a.start-1e-6&&tau<=a.end+1e-6,'actual gap is inconsistent with independent time/phase');
  const theta=Math.min((a.end-a.start)/a.gamma,Math.max(0,(tau-a.start)/a.gamma));
  return {x:-.25+.85*a.sign*a.rho*Math.sin(theta),y:.85*(a.cy+a.sign*a.rho*Math.cos(theta)),energy:a.K,phase:cyc.terminal==='detuned'&&tau===cyc.endTau?tau-cyc.arcs.length*Math.PI:a.phi,terminal:tau===cyc.endTau};
 }
 if(spec.vx){const raw=(spec.vx<0?1.35:-1.35)+spec.vx*t,wrap=((raw+1.35)%2.7+2.7)%2.7-1.35;return {x:-.25+.7*(t===0?(spec.vx<0?1.35:-1.35):wrap),y:0,period:2.7/Math.abs(spec.vx)}}
 const L=.02,v=2e5,mass=3.34e-27;
 if(spec.device==='velocity-selector'){const omega=q/mass,a=q*2e5/mass,timeUnit=Math.min(3*L/v,8/omega,Math.sqrt(4*L/a)),physical=Math.min(3*L/v,t*timeUnit);return {x:-.25+.7*(-1.5+v*physical/L),y:0,speed:v,terminal:physical===3*L/v}}
 const omega=q*.5/mass,entry=1.5*L/v,timeUnit=2*L/v,physical=Math.min(entry+Math.PI/omega,t*timeUnit),theta=omega*Math.max(0,physical-entry),radius=v/(omega*L);
 return physical<entry?{x:-.25+.7*(-1.5+v*physical/L),y:0,speed:v}:{x:-.25+.7*radius*Math.sin(theta),y:-.7*radius*(1-Math.cos(theta)),speed:v,terminal:physical===entry+Math.PI/omega};
}
function validate(f,spec,cyc){
 const {s,g,paint}=f;assert.equal(s.device,spec.device);close(s.t,s.demoTime,1e-8,'host clock');assert.ok(g.automatic&&g.scale>0);assert.equal(paint.heads.length,1,'actual head count');
 const ppm=Math.min(g.width,g.height)*.24*g.scale,origin={x:g.width*.45+g.offsetX,y:g.height*.5+g.offsetY},head=paint.heads[0],world=p=>({x:(p.x-origin.x)/ppm,y:(origin.y-p.y)/ppm}),w=world(head),r=reference(spec,s.demoTime,cyc,s.cyclotronGapCount);
 // At the exact periodic seam either endpoint is the same display phase.
 if(spec.vx&&Math.abs(Math.abs(w.x-r.x)-.7*2.7)<1e-6){assert.ok(Math.abs((w.x+.25)/.7)>.349999); }else close(w.x,r.x,2e-6,'native head x');close(w.y,r.y,2e-6,'native head y');
 if(cyc){close(s.cyclotronEnergyJ,r.energy,Math.max(1e-30,r.energy*1e-8),'gap energy');close(s.cyclotronPhaseSlipRad,r.phase,1e-7,'gap phase');assert.ok(Math.hypot(w.x+.25,w.y)<=.850001,'head outside actual chamber')}
 if(r.speed)close(s.particleSpeedMps,r.speed,1e-5,'beam speed');
 const trail=paint.trails.filter(p=>Math.hypot(p.points.at(-1).x-head.x,p.points.at(-1).y-head.y)<.01).sort((a,b)=>b.points.length-a.points.length)[0];
 if(spec.vx&&trail){for(let i=1;i<trail.points.length;i++){const a=world(trail.points[i-1]),b=world(trail.points[i]);assert.ok(Math.abs(a.x-b.x)<.05,'fictitious wrap line');close(a.y,b.y,1e-8,'sensor trail horizontal')}}
 if(!spec.vx&&s.demoTime>0)assert.ok(trail?.points.length>=2,'native beam/cyclotron trail missing');
 const hud=paint.hud.at(-1);assert.ok(hud,'actual readout missing');
 const lane=g.lane;assert.ok(head.x>=lane.left-1&&head.x<=lane.right+1&&head.y>=lane.top-1&&head.y<=lane.bottom+1,'actual particle outside classroom lane');
 return {t:s.demoTime,head:w,want:r,screen:head,trailPoints:trail?.points.length??0,hud,gaps:s.cyclotronGapCount,energy:s.cyclotronEnergyJ,phase:s.cyclotronPhaseSlipRad};
}
let browser,server;
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const reveal=async c=>{if(!await c.isVisible())await c.locator('xpath=ancestor::details[1]/summary').click();await c.scrollIntoViewIfNeeded()};
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();server=site.server;const origin=site.origin;
 for(const spec of cases){
  const row={id:spec.id,preset:spec.preset,status:'OPEN',frames:[],images:[],errors:[]};report.rows.push(row);const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
   page.setDefaultTimeout(18000);page.on('pageerror',e=>row.errors.push(e.message));await page.route('**/*',route=>{const u=route.request().url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/')){report.external.push(u);return route.abort()}return route.continue()});
   await page.addInitScript(install);await page.goto(origin+'/PhysForge/?model=stse-em-devices-suite&preset='+spec.preset,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.__pfDevicePaint()?.s.demoTime===0);
   const panel=page.getByTestId('right-control-panel');
   if(spec.relative){const toggle=panel.getByLabel('启用相对论质速失谐',{exact:true});await reveal(toggle);await toggle.check()}
   if(spec.device==='mass-spectrometer'){const d=panel.locator('#param-device');await reveal(d);await d.selectOption('mass-spectrometer')}
   await page.waitForFunction(device=>window.__pfDevicePaint()?.s.device===device&&window.__pfDevicePaint()?.s.demoTime===0,spec.device);
   await page.getByTestId('btn-fullscreen-speech').click();const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');await play.waitFor();await settle(page);
   const read=()=>page.evaluate(()=>window.__pfDevicePaint()),cyc=spec.device==='cyclotron'?cyclReference(spec):null;row.initial=validate(await read(),spec,cyc);
   const photo=async(name)=>{const file=spec.id+'-'+name+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:path.join(out,file),animations:'disabled'}))})};
   await photo('initial');
   await page.evaluate(()=>{const cv=document.querySelector('[data-testid=simulation-canvas]'),t={frames:[],pics:[],next:0,invalid:0,observer:null};const capture=()=>{const f=window.__pfDevicePaint();if(!f){t.invalid++;return}if(t.frames.at(-1)?.s.demoTime===f.s.demoTime)return;if(t.frames.length>=1400){t.invalid++;return}t.frames.push(f);if(f.s.demoTime>=t.next){t.pics.push({t:f.s.demoTime,data:cv.toDataURL('image/png')});t.next+=.5}};capture();t.observer=new MutationObserver(capture);t.observer.observe(cv,{attributes:true,attributeFilter:['data-device-rendered']});window.__pfTrace=t});
   await play.click();const terminal=spec.vx?null:spec.id==='selector'?'通过出射狭缝':spec.id==='spectrometer'?'到达探测板':spec.relative?'失去加速同步':'到达装置外缘';
   await page.waitForFunction(({terminal})=>{const f=window.__pfDevicePaint();return f&&(terminal?f.paint.hud.some(h=>h.includes(terminal)):f.s.demoTime>=4.65)},{terminal},{timeout:30000});
   if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle(page);await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
   const meta=await page.evaluate(()=>{const t=window.__pfTrace;t.observer.disconnect();return {n:t.frames.length,pics:t.pics.length,invalid:t.invalid}});assert.equal(meta.invalid,0);assert.ok(meta.n>=15);
   for(let i=0;i<meta.n;i+=30){const block=await page.evaluate(i=>window.__pfTrace.frames.slice(i,i+30),i);for(const f of block){const v=validate(f,spec,cyc),last=row.frames.at(-1);if(last)assert.ok(v.t>last.t&&v.t-last.t<.5,'missing rendered interval');row.frames.push(v)}}
   for(let i=0;i<meta.pics;i++){const p=await page.evaluate(i=>window.__pfTrace.pics[i],i),b=Buffer.from(p.data.split(',')[1],'base64'),file=spec.id+'-canvas-'+String(i).padStart(2,'0')+'.png';fs.writeFileSync(path.join(out,file),b);row.images.push({file,sha256:hash(b),t:p.t})}
   await page.evaluate(()=>{delete window.__pfTrace});const end=await read();row.final=validate(end,spec,cyc);assert.equal(row.frames.at(-1).t,end.s.demoTime);if(terminal)assert.ok(row.final.hud.includes(terminal));if(cyc)assert.equal(row.final.gaps,cyc.arcs.length);
   if(spec.vx){const wraps=row.frames.slice(1).filter((f,i)=>Math.abs(f.head.x-row.frames[i].head.x)>1.3);assert.ok(wraps.length>=2);row.wraps=wraps.map(x=>x.t)}
   await page.waitForTimeout(180);assert.deepEqual((await read()).s,end.s,'pause changed state');await photo('paused');
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);assert.deepEqual((await read()).s,end.s,'fullscreen exit changed state');
   await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(()=>window.__pfDevicePaint()?.s.demoTime===0);await settle(page);row.reset=validate(await read(),spec,cyc);await photo('reset');assert.deepEqual(row.errors,[]);row.status='SCOPED_PASS';
  }catch(e){row.status='FAIL';row.errors.push(e.stack??String(e));try{const file=spec.id+'-failure.png';row.images.push({file,sha256:hash(await page.screenshot({path:path.join(out,file)}))})}catch{}}
  finally{await page.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
 }
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));report.status=report.rows.length===cases.length&&report.rows.every(r=>r.status==='SCOPED_PASS')&&!report.external.length?'SCOPED_PASS_NOT_STRICT':'HOLD';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({group,status:report.status,rows:report.rows.map(r=>({id:r.id,status:r.status,frames:r.frames.length,images:r.images.length,errors:r.errors}))}));if(report.status==='HOLD')process.exitCode=1}
