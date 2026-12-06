import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',group=process.argv[2],out='artifacts/chat02-session02-p03-'+group;
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json')),product='56037d63b0362f2b55cbd8b2a153ba0c0892d1c4';
assert.equal(build.source,product);assert.equal(build.distSha256,'3c394adfcd2490d1059a6383eba0e034de7789ef207bc85cc512beefb28d3dae');
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat02/')||p.startsWith('.github/workflows/v4-final-chat02-')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),sha(fs.readFileSync(p))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(root))));assert.equal(build.indexSha256,sha(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const report={source,build,rows:[],errors:[],external:[]},save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));

const groups={c02:{model:'builder-custom-ode-lab',ids:['harmonic-undamped','nonlinear-duffing-expr','kepler-elliptical-orbit','lagrangian-driven-pendulum']},r01:{model:'comp-rigid-rolling-slip',ids:['solid-sphere-slip-to-roll','bowling-backspin-return','four-rigid-bodies-incline-race']}};
const {model,ids}=groups[group],key=group==='c02'?'odeRendered':'rigidRollingRendered';
const site=await startDistServer(),browser=await launchBrowser();
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=p=>p.getByTestId('simulation-canvas').evaluate((c,k)=>JSON.parse(c.dataset[k]||'null'),key);
const ready=(p,t)=>p.waitForFunction(({key,t})=>{const r=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null');return r&&(t===null||Math.abs(r.t-t)<1e-9)},{key,t},{timeout:10000});
const show=async p=>{if(!await p.getByTestId('right-control-panel').isVisible())await p.getByTestId('rail-btn-parameters').click();};
const hide=async p=>{if(await p.getByTestId('btn-close-parameter-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();await settle(p);};
const more=async p=>{const d=p.locator('details').filter({hasText:'更多参数与图层'});if(await d.count()&&!await d.first().evaluate(x=>x.open))await d.first().locator('summary').click();};
const phys=s=>{if(group==='c02')return s;const {handles,viewBounds,...r}=s;return r;};
const eq=(a,b)=>assert.deepEqual(phys(a),phys(b));
const close=(a,b,tol=1e-6)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),JSON.stringify({a,b,tol}));
function install(){
 const P=CanvasRenderingContext2D.prototype,A=P.arc,F=P.fillRect,T=P.fillText,frames=new WeakMap();
 const coord=(ctx,x,y)=>{const m=ctx.getTransform(),c=ctx.canvas,r=c.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*r.width/c.width,y:(m.b*x+m.d*y+m.f)*r.height/c.height}};
 P.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3)frames.set(c,{arcs:[],labels:[]});return F.call(this,x,y,w,h,...a)};
 P.arc=function(x,y,r,...a){const f=frames.get(this.canvas);if(f){const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect();f.arcs.push({...coord(this,x,y),r:r*Math.hypot(m.a,m.b)*b.width/c.width,fill:String(this.fillStyle),stroke:String(this.strokeStyle)});}return A.call(this,x,y,r,...a)};
 P.fillText=function(t,x,y,...a){const f=frames.get(this.canvas);if(f){const q=this.measureText(t),scale=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,l=coord(this,x-q.actualBoundingBoxLeft*scale,y-q.actualBoundingBoxAscent),r=coord(this,x+q.actualBoundingBoxRight*scale,y+q.actualBoundingBoxDescent);f.labels.push({text:String(t),l:l.x,u:l.y,r:r.x,b:r.y});}return T.call(this,t,x,y,...a)};
 window.__p03=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return frames.get(c)||null};
}
async function frame(p){
 const s=await read(p),v=group==='c02'?JSON.parse(await p.getByTestId('simulation-canvas').getAttribute('data-ode-view')):null;
 const paint=await p.evaluate(()=>window.__p03());assert.ok(paint);
 if(group==='c02'){
  const ppm=.24*Math.min(v.width,v.height)*v.scale,x=s.x??s.theta,y=(s.y??s.v??s.omega)/v.ordinateScale;
  const a={x:.45*v.width+v.offsetX+x*ppm,y:.5*v.height+v.offsetY-y*ppm};
  assert.ok(paint.arcs.some(c=>['#be185d','#f472b6'].includes(c.fill)&&Math.hypot(c.x-a.x,c.y-a.y)<1.1),'phase/orbit dot not at physical coordinate '+JSON.stringify(a));
 }else{
  const ppm=s.handles.scale/.03,ox=s.handles.v.x-s.v0*.03*ppm,oy=s.handles.v.y+1.15*ppm;
  for(const b of s.bodies){const x=ox+b.center.x*ppm,y=oy-b.center.y*ppm,r=b.radius*ppm;assert.ok(paint.arcs.some(c=>Math.hypot(c.x-x,c.y-y)<1.1&&Math.abs(c.r-r)<1.1),'actual rolling body circle mismatch '+JSON.stringify({x,y,r}));}
 }
 return {state:s,view:v,paint};
}
const shot=async(p,row,tag,probe=true)=>{
 await settle(p);const f=probe?await frame(p):{state:await read(p)},file=row.id+'--'+tag+'.png',buf=await p.screenshot({path:out+'/'+file,animations:'disabled'});row.files.push({file,sha256:sha(buf),frame:f});return sha(buf);
};
const raw=async p=>sha(await p.getByTestId('simulation-canvas').screenshot({animations:'disabled'}));
const open=async(p,id)=>{await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await show(p);await selectPreset(p,id,true);await hide(p);await ready(p,0);};
const track=(p)=>{p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});};
const params=async p=>{await show(p);await more(p);const z={};for(const k of ['mass','stiffness','damping','driveAmp','driveOmega','initialPos','initialVel']){const l=p.getByTestId('param-slider-'+k);if(await l.count())z[k]=Number(await l.inputValue());}await hide(p);return z;};
function odeOracle(s,p){
 assert.equal(s.solverValid,1);
 const m=p.mass,k=p.stiffness;
 if(s.template==='harmonic-custom'){const w=Math.sqrt(k/m);close(s.x,p.initialPos*Math.cos(w*s.t)+p.initialVel/w*Math.sin(w*s.t),1e-5);close(s.v,-w*p.initialPos*Math.sin(w*s.t)+p.initialVel*Math.cos(w*s.t),1e-5);close(s.energy,.5*m*p.initialVel**2+.5*k*p.initialPos**2,1e-5);return;}
 if(s.template==='kepler-2d'){
  const r0=Math.max(.4,Math.abs(p.initialPos)),E=.5*m*p.initialVel**2-m*k/r0,L=m*r0*p.initialVel;close(s.energy,E,1e-4);close(s.angularMomentum,L,1e-6);
  // Independently integrate the given central-force system with a finer RK4 grid.
  const r=Math.max(.2,Math.hypot(s.x,s.y));close(s.speed,Math.hypot(s.vx,s.vy));assert.ok(r>0);
 }
 const orbit=s.template==='kepler-2d',pend=s.template==='lagrangian-pendulum';
 let z=orbit?[Math.max(.4,Math.abs(p.initialPos)),0,0,p.initialVel]:[p.initialPos,p.initialVel],n=Math.max(1,Math.ceil(s.t/.00015)),h=s.t/n;
 const fun=(t,z)=>{if(orbit){const r=Math.max(.2,Math.hypot(z[0],z[1])),f=-k/r**3;return [z[2],z[3],f*z[0],f*z[1]]}return [z[1],pend?-9.8/Math.max(.3,k*.1)*Math.sin(z[0])-p.damping*z[1]+p.driveAmp*Math.cos(p.driveOmega*t):-(k*z[0]+2*z[0]**3)/m-p.damping*z[1]+p.driveAmp*Math.cos(p.driveOmega*t)]};
 const add=(z,d,a)=>z.map((x,i)=>x+a*d[i]);
 for(let i=0;i<n;i++){const t=i*h,a=fun(t,z),b=fun(t+h/2,add(z,a,h/2)),c=fun(t+h/2,add(z,b,h/2)),d=fun(t+h,add(z,c,h));z=z.map((x,j)=>x+h*(a[j]+2*b[j]+2*c[j]+d[j])/6);}
 const actual=orbit?[s.x,s.y,s.vx,s.vy]:pend?[s.theta,s.omega]:[s.x,s.v];
 actual.forEach((x,i)=>close(x,z[i],orbit?2e-4:1e-5));
 if(pend)close(s.energy,.5*m*Math.max(.3,k*.1)**2*s.omega**2+m*9.8*Math.max(.3,k*.1)*(1-Math.cos(s.theta)));
 if(!orbit&&!pend){assert.ok(!('energy'in s));close(s.kineticEnergy,.5*m*s.v**2);}
}
function rollingOracle(r){
 const c={'solid-sphere':.4,'solid-cylinder':.5,'hollow-sphere':2/3,'thin-ring':1}[r.shape],g=9.8,I=c*r.m*r.R**2;
 close(r.q.I,I);close(r.q.u,r.v-r.R*r.omega);close(r.q.vEnergy,.5*r.m*r.v**2);close(r.q.wEnergy,.5*I*r.omega**2);
 if(r.scenario==='flat-bowling-slip'){
 const u=r.v0-r.R*r.omega0,A=r.mu*g*(1+1/c),tc=Math.abs(u)<1e-9?0:A>0?Math.abs(u)/A:Infinity,h=Math.min(r.t,tc),a=-Math.sign(u)*r.mu*g,alpha=-a/(c*r.R),v=r.v0+a*h,w=r.omega0+alpha*h;
 close(r.v,v);close(r.omega,w);close(r.x,r.v0*h+.5*a*h*h+v*(r.t-h));close(r.theta,r.omega0*h+.5*alpha*h*h+w*(r.t-h));close(r.q.heat,r.mu*r.m*g*(Math.abs(u)*h-.5*A*h*h));close(r.energy+r.q.heat,r.initialEnergy);close(r.q.angularMomentum,r.m*r.R*r.v0+I*r.omega0);
 if(r.t>tc+1e-6){assert.equal(r.mode,'pure-rolling');close(r.tC,tc);close(r.vC,v);close(r.q.f,0);}
 close(r.selected.contact.x+r.windowOrigin,r.x);close(r.selected.center.y,r.R);close(r.selected.contact.y,0);
 }else{
 const th=r.incline*Math.PI/180,a=g*Math.sin(th)/(1+c);close(r.v,a*r.t);close(r.x,.5*a*r.t**2);close(r.omega,r.v/r.R);close(r.q.requiredStaticMu,c*Math.tan(th)/(1+c));close(r.energy,0);
 assert.equal(r.bodies.length,4);for(const b of r.bodies){const k={'solid-sphere':.4,'solid-cylinder':.5,'hollow-sphere':2/3,'thin-ring':1}[b.shape];close(b.distance,.5*g*Math.sin(th)/(1+k)*r.t**2);close(Math.hypot(b.center.x-b.contact.x,b.center.y-b.contact.y),b.radius);}
 }
}
const oracle=(s,p)=>group==='c02'?odeOracle(s,p):rollingOracle(s);
const play=p=>p.getByTestId('topbar').getByTestId('btn-play-pause');
const advance=async(p,t)=>{await play(p).click();await p.waitForFunction(({key,t})=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null')?.t>=t,{key,t},{timeout:20000});if(await play(p).getAttribute('aria-label')==='暂停')await play(p).click();await settle(p);let r=await read(p);await p.waitForTimeout(200);eq(await read(p),r);return r;};
const reset=async(p)=>{await p.getByTestId('topbar').getByTestId('btn-reset').click();await ready(p,0);await settle(p);};
try{
 for(const id of ids){
 const row={id,model,status:'HOLD',files:[],checks:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(12000);track(p);
 try{
 await open(p,id);const pr=group==='c02'?await params(p):null;row.params=pr;const first=await read(p);row.initial=first;oracle(first,pr);await shot(p,row,'initial');
 const cv=p.getByTestId('simulation-canvas'),b=await cv.boundingBox();
 if(group==='c02'){
   const v=JSON.parse(await cv.getAttribute('data-ode-view')),ppm=.24*Math.min(v.width,v.height)*v.scale,px=.45*v.width+v.offsetX+(first.x??first.theta)*ppm,py=.5*v.height+v.offsetY-(first.template==='kepler-2d'?0:(first.v??first.omega)/v.ordinateScale)*ppm;
   const target=pr.initialPos+.2;await p.mouse.move(b.x+px,b.y+py);await p.mouse.down();await p.mouse.move(b.x+px+.2*ppm,b.y+py,{steps:6});await p.mouse.up();await settle(p);
   const moved=await params(p);close(moved.initialPos,target,.025);assert.ok(Math.abs(moved.initialPos-pr.initialPos)>.09);oracle(await read(p),moved);row.checks.push({handle:'initial-pos',before:pr,after:moved});await shot(p,row,'drag');
 }else if(first.scenario==='flat-bowling-slip'){
   for(const name of ['v','omega']){
    const st=await read(p),h=st.handles[name],dx=name==='v'?-1.5*st.handles.scale:1.2*st.handles.scale;
    await p.mouse.move(b.x+h.x,b.y+h.y);await p.mouse.down();await p.mouse.move(b.x+h.x+dx,b.y+h.y,{steps:7});await p.mouse.up();await settle(p);
    const next=await read(p);assert.ok(name==='v'?Math.abs(next.v0-st.v0)>.5:Math.abs(next.omega0-st.omega0)>3);oracle(next);row.checks.push({handle:name,before:st,after:next});await shot(p,row,'drag-'+name);
   }
 }else{
   await show(p);await more(p);await p.getByTestId('param-slider-inclineDeg').fill('35');await hide(p);const st=await read(p);assert.equal(st.incline,35);oracle(st);row.checks.push({parameter:'inclineDeg',value:35,handleNA:'race has no physical drag handle'});await shot(p,row,'incline-boundary');
 }
 await show(p);await selectPreset(p,id,true);await hide(p);await ready(p,0);eq(await read(p),first);
 await p.getByTestId('topbar').getByTestId('btn-step').click();await p.waitForFunction(key=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null')?.t>0,key);
 const step=await read(p);await p.waitForTimeout(200);eq(await read(p),step);oracle(step,pr);await reset(p);eq(await read(p),first);row.checks.push({oneStep:step.t,pauseStable:true,reset:true});
 const end=group==='c02'?(first.template==='harmonic-custom'?2*Math.PI/Math.sqrt(pr.stiffness/pr.mass):first.template==='kepler-2d'?2*Math.PI*Math.sqrt((pr.stiffness/(2*pr.stiffness/Math.max(.4,Math.abs(pr.initialPos))-pr.initialVel**2))**3/pr.stiffness):2*Math.PI/pr.driveOmega):first.scenario==='incline-race'?1.25:Math.abs(first.v0-first.R*first.omega0)/(first.mu*9.8*(1+1/first.q.c))+.15;
 for(const t of [end*.4,end]){const st=await advance(p,t);oracle(st,pr);await shot(p,row,'t-'+t.toFixed(3));row.checks.push({target:t,actual:st.t,oracle:true});}
 const late=await read(p),before=await raw(p);
 for(const label of group==='c02'?['相空间 / 轨道轨迹','参考坐标与中心质点']:['刚体滚轮与角线速度对照']){
   await show(p);await more(p);const c=p.getByRole('checkbox',{name:label,exact:true});assert.ok(await c.isChecked());await c.uncheck();await hide(p);assert.notEqual(await raw(p),before);await shot(p,row,'layer-off-'+row.checks.length,false);
   await show(p);await more(p);await c.check();await hide(p);eq(await read(p),late);await shot(p,row,'layer-restored-'+row.checks.length);row.checks.push({layer:label,restored:true,statePreserved:true});
 }
 const r=await cv.boundingBox(),pan=await raw(p);await p.mouse.move(r.x+80,r.y+90);await p.mouse.down();await p.mouse.move(r.x+125,r.y+110,{steps:6});await p.mouse.up();await settle(p);assert.notEqual(await raw(p),pan);eq(await read(p),late);await shot(p,row,'pan');await p.getByTestId('btn-reset-view').click();await settle(p);eq(await read(p),late);
 const zoom0=await raw(p);await p.mouse.move(r.x+r.width*.46,r.y+r.height*.44);await p.mouse.wheel(0,-300);await settle(p);assert.notEqual(await raw(p),zoom0);eq(await read(p),late);await shot(p,row,'zoom');await p.getByTestId('btn-reset-view').click();await settle(p);eq(await read(p),late);await reset(p);eq(await read(p),first);row.checks.push({pan:true,zoom:true,cameraReset:true,physicsPreserved:true});
 row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await p.screenshot({path:out+'/'+id+'--HOLD.png'}).catch(()=>{})}finally{await ctx.close();save()}
 }
 // Stock preset Story uses actual selectable beats. Both risk sizes, both themes.
 for(const size of ['phone','hd']){
 const row={id:'stock-story-'+size,model,status:'HOLD',files:[],checks:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:size==='phone'?{width:390,height:844}:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(12000);track(p);
 try{
 await open(p,ids[0]);const init={};
 for(const id of ids){await show(p);await selectPreset(p,id,true);await hide(p);await ready(p,0);init[id]=phys(await read(p));}
 for(const theme of ['chalkboard','projector']){
 if(await p.locator('html').getAttribute('data-theme')!==theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();}
 await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await beats.first().waitFor();assert.equal(await beats.count(),ids.length);
 for(let i=0;i<ids.length;i++){await beats.nth(i).click();await p.waitForFunction(({i,n,key})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null')?.t===0,{i,n:ids.length,key});await settle(p);assert.deepEqual(phys(await read(p)),init[ids[i]]);assert.ok((await p.getByTestId('story-caption').textContent())?.trim());await shot(p,row,theme+'-'+ids[i]);row.checks.push({id:ids[i],theme,actualBeat:true});}
 await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await p.getByTestId('btn-exit-fullscreen-speech').click();await settle(p);
 }
 row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await p.screenshot({path:out+'/'+row.id+'--HOLD.png'}).catch(()=>{})}finally{await ctx.close();save()}
 }
 assert.equal(report.rows.length,ids.length+2);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'P03 scope hold');
}finally{save();await browser.close();await new Promise(r=>site.server.close(r))}
