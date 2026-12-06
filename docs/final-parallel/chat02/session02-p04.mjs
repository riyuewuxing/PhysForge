import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',group=process.argv[2],out='artifacts/chat02-session02-p04-'+group;
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json')),product='7e3d88cf0c66e09bc612a5b0add76ea1896b3d0a';
assert.equal(build.source,product);assert.equal(build.distSha256,'db58a21ada4e2a17c8306d3fd6424eab3c385f133a89913aa3be21139a3508a5');
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat02/')||p.startsWith('.github/workflows/v4-final-chat02-')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),sha(fs.readFileSync(p))]];});
assert.equal(build.distSha256,sha(JSON.stringify(walk(root))));assert.equal(build.indexSha256,sha(fs.readFileSync(root+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const report={source,build,rows:[],errors:[],external:[]},save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));

const groups={r02:{model:'comp-chaos-normal-coriolis',ids:['chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk'],key:'advancedMechanicsRendered'},r03:{model:'comp-relativity-quantum-tunneling',ids:['tdse-sub-barrier-tunneling','tdse-double-barrier-resonance','minkowski-lorentz-twins'],key:'relativityQuantumRendered'}};
const {model,ids,key}=groups[group];
const site=await startDistServer(),browser=await launchBrowser();
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=p=>p.getByTestId('simulation-canvas').evaluate((c,k)=>JSON.parse(c.dataset[k]||'null'),key);
const ready=(p,t)=>p.waitForFunction(({key,t})=>{const r=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null');return r&&(t===null||Math.abs(r.t-t)<1e-9)},{key,t},{timeout:10000});
const show=async p=>{if(!await p.getByTestId('right-control-panel').isVisible())await p.getByTestId('rail-btn-parameters').click();};
const hide=async p=>{if(await p.getByTestId('btn-close-parameter-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();await settle(p);};
const more=async p=>{const d=p.locator('details').filter({hasText:'更多参数与图层'});if(await d.count()&&!await d.first().evaluate(x=>x.open))await d.first().locator('summary').click();};
const phys=s=>{const {bounds,...r}=s;return r;};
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

function mapper(r,w){
 const p=r.params,b=r.bounds;
 let x0,y0,x1,y1;
 if(r.mode==='double-pendulum'){const a=p.l1M+p.l2M;[x0,y0,x1,y1]=[-a-.30,-a-.58,2.65*a+.30,a+.72];}
 else if(r.mode==='normal-modes')[x0,y0,x1,y1]=[-3.1,-2.02,3.1,1.8];
 else if(r.mode==='coriolis-disk'){const a=r.frames.r,d=r.frames.right.x,pad=Math.max(.39,.09*a),u=Math.max(.18,.05*a);[x0,y0,x1,y1]=[-d-a-pad,-a-3*u,d+a+pad,a+3.5*u];}
 else if(r.mode==='tdse-tunneling')[x0,y0,x1,y1]=w<480?[-5.4,-6.7,4.1,2.95]:[-4.4,-2.65,4.1,2.66];
 else [x0,y0,x1,y1]=w<480?[-5.18,-11,.98,3.25]:[-4.55,-2.66,4.55,2.66];
 const ppm=(b.right-b.left)/(x1-x0);close(ppm,(b.bottom-b.top)/(y1-y0));return {ppm,to:q=>({x:b.left+(q.x-x0)*ppm,y:b.top+(y1-q.y)*ppm})};
}
function oracle(r){
 const p=r.params,o=r.obs,t=r.t;
 if(r.mode==='double-pendulum'){for(const [s,b] of [[r.state,r.bobs],[r.shadowState,r.shadow]]){close(b[0].x,p.l1M*Math.sin(s[0]));close(b[0].y,-p.l1M*Math.cos(s[0]));close(b[1].x-b[0].x,p.l2M*Math.sin(s[1]));close(b[1].y-b[0].y,-p.l2M*Math.cos(s[1]));}assert.ok(o.dpEnergyDriftRel<1e-6);for(const q of r.points){assert.ok(q.t<=t&&q.bracketWidth<1e-7&&q.w1>0&&Math.abs(Math.sin(q.th1))<1e-6);}}
 else if(r.mode==='normal-modes'){const w1=Math.sqrt(p.springKw/p.m1Kg),w2=Math.sqrt((p.springKw+2*p.springKc)/p.m1Kg),S=p.normalExcite==='antisymmetric'?0:p.normalExcite==='symmetric'?.6:.4,A=p.normalExcite==='symmetric'?0:p.normalExcite==='antisymmetric'?.6:.4;
 close(r.q.x1,S*Math.cos(w1*t)+A*Math.cos(w2*t),3e-5);close(r.q.x2,S*Math.cos(w1*t)-A*Math.cos(w2*t),3e-5);close(r.q.E,p.springKw*S*S+(p.springKw+2*p.springKc)*A*A,3e-5);close(r.q.E,r.q.Es+r.q.Ea);}
 else if(r.mode==='coriolis-disk'){const w=p.diskOmegaRadps,V=p.puckSpeedMps,x=V*t*Math.cos(w*t),y=-V*t*Math.sin(w*t);close(r.q.x,x);close(r.q.y,y);close(r.labPos.x,V*t);close(r.q.positionError,0);close(r.q.velocityError,0);}
 else if(r.mode==='tdse-tunneling'){assert.equal(r.N,512);close(o.totalNorm,1,1e-9);close(o.reflectionProb+o.middleProb+o.transmissionProb,1,1e-9);assert.ok(Math.abs(r.energy-r.initialEnergy)<1e-8&&r.peakDensity>0);}
 else{const g=1/Math.sqrt(1-p.lorentzBeta**2),x=g*(p.eventX-p.lorentzBeta*p.eventCt),ct=g*(p.eventCt-p.lorentzBeta*p.eventX);close(r.lorentz.xPrime,x);close(r.lorentz.ctPrime,ct);close(ct*ct-x*x,p.eventCt*p.eventCt-p.eventX*p.eventX);close(r.turn.x,5*p.lorentzBeta);assert.equal(t,0);}
}
async function frame(p){
 const r=await read(p),b=await p.getByTestId('simulation-canvas').boundingBox(),m=mapper(r,b.width),paint=await p.evaluate(()=>window.__p03());assert.ok(paint);oracle(r);
 const pts=r.mode==='double-pendulum'?r.bobs:r.mode==='coriolis-disk'?[r.frames.lab,r.frames.rot]:r.mode==='minkowski-relativity'?[r.event]:[];
 for(const q of pts){const a=m.to(q);assert.ok(paint.arcs.some(c=>Math.hypot(c.x-a.x,c.y-a.y)<1.2),'actual drawn point missing '+JSON.stringify(a));}
 return {state:r,paint};
}
const shot=async(p,row,tag,probe=true)=>{await settle(p);const f=probe?await frame(p):{state:await read(p)},file=row.id+'--'+tag+'.png',buf=await p.screenshot({path:out+'/'+file,animations:'disabled'});row.files.push({file,sha256:sha(buf),frame:f});return sha(buf);};
const raw=async p=>sha(await p.getByTestId('simulation-canvas').screenshot({animations:'disabled'}));
const open=async(p,id)=>{await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await show(p);await selectPreset(p,id,true);await hide(p);await ready(p,0);};
const track=p=>{p.on('pageerror',e=>report.errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url())});};
const grid=async(p,r)=>{await show(p);await more(p);const bad=[],actual={};for(const [k,v] of Object.entries(r.params)){if(typeof v!=='number')continue;const l=p.getByTestId('param-slider-'+k);if(await l.count()&&await l.isVisible()){actual[k]=Number(await l.inputValue());if(Math.abs(actual[k]-v)>1e-9)bad.push({k,expected:v,actual:actual[k]});}}await hide(p);return {actual,bad};};
const play=p=>p.getByTestId('topbar').getByTestId('btn-play-pause'),step=p=>p.getByTestId('topbar').getByTestId('btn-step'),reset=async p=>{await p.getByTestId('topbar').getByTestId('btn-reset').click();await ready(p,0);await settle(p);};
try{
for(const id of ids){
 const row={id,model,status:'HOLD',files:[],checks:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(12000);track(p);
 try{
 await open(p,id);const first=await read(p);row.initial=first;row.grid=await grid(p,first);await shot(p,row,'initial');
 const cv=p.getByTestId('simulation-canvas'),b=await cv.boundingBox(),m=mapper(first,b.width),drag=async(a,z)=>{await p.mouse.move(b.x+a.x,b.y+a.y);await p.mouse.down();await p.mouse.move(b.x+z.x,b.y+z.y,{steps:8});await p.mouse.up();await settle(p);};
 if(first.mode==='double-pendulum'){const a=m.to(first.bobs[0]),q=first.params,theta=110*Math.PI/180,z=m.to({x:q.l1M*Math.sin(theta),y:-q.l1M*Math.cos(theta)});await drag(a,z);const r=await read(p);assert.ok(Math.abs(r.params.theta1Deg-110)<2);row.checks.push({drag:'bob1',actual:r.params.theta1Deg});await shot(p,row,'drag');}
 else if(first.mode==='minkowski-relativity'){const a=m.to(first.event),z=m.to({x:first.event.x+.225,y:first.event.y-.225});await drag(a,z);const r=await read(p);close(r.params.eventX,first.params.eventX+1);close(r.params.eventCt,first.params.eventCt-1);row.checks.push({drag:'event',actual:r.params});await shot(p,row,'drag');}
 else if(first.mode==='tdse-tunneling'){const paint=await p.evaluate(()=>window.__p03()),h=paint.arcs.filter(a=>a.fill==='#fbbf24').at(-1);assert.ok(h,'actual potential height handle missing');await drag(h,{x:h.x,y:h.y-.075*m.ppm});const r=await read(p);assert.ok(Math.abs(r.params.barrierHeightV0-first.params.barrierHeightV0)>.4);row.checks.push({drag:'potential-height',actual:r.params.barrierHeightV0});await shot(p,row,'drag');}
 else{const k=first.mode==='normal-modes'?'springKw':'diskOmegaRadps',v=first.mode==='normal-modes'?35:-1.6;await show(p);await more(p);await p.getByTestId('param-slider-'+k).fill(String(v));await hide(p);const r=await read(p);close(r.params[k],v);row.checks.push({parameter:k,actual:v,handleNA:'model does not expose a handle in this mode'});await shot(p,row,'parameter');}
 await show(p);await selectPreset(p,id,true);await hide(p);await ready(p,0);eq(await read(p),first);
 if(first.mode==='minkowski-relativity'){assert.ok(await play(p).isDisabled()&&await step(p).isDisabled());await p.waitForTimeout(200);eq(await read(p),first);row.checks.push({static:true});}
 else{await step(p).click();await p.waitForFunction(key=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null')?.t>0,key);const one=await read(p);await p.waitForTimeout(200);eq(await read(p),one);oracle(one);await reset(p);eq(await read(p),first);row.checks.push({oneStep:one.t,pauseStable:true,reset:true});
 const target=first.mode==='double-pendulum'?3.4:first.mode==='normal-modes'?1.2:first.mode==='coriolis-disk'?1.8:first.params.potentialShape==='single-barrier'?15:2;
 await play(p).click();await p.waitForFunction(({key,target})=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]||'null')?.t>=target,{key,target},{timeout:45000});if(await play(p).getAttribute('aria-label')==='暂停')await play(p).click();await settle(p);const late=await read(p);await p.waitForTimeout(200);eq(await read(p),late);oracle(late);if(target===15){assert.ok(late.obs.transmissionProb>.005&&late.obs.maxBoundaryProb<.01);}await shot(p,row,'late');row.checks.push({target,actual:late.t});}
 const last=await read(p),before=await raw(p);await show(p);await more(p);const label=group==='r02'?'混沌分叉 / 简正波形 / 双系对照':'概率密度分布 / 时空光锥图',c=p.getByRole('checkbox',{name:label,exact:true});assert.ok(await c.isChecked());await c.uncheck();await hide(p);assert.notEqual(await raw(p),before);await show(p);await more(p);await c.check();await hide(p);eq(await read(p),last);await shot(p,row,'layer-restored');
 const rr=await cv.boundingBox(),pan=await raw(p);await p.mouse.move(rr.x+70,rr.y+90);await p.mouse.down();await p.mouse.move(rr.x+115,rr.y+115,{steps:6});await p.mouse.up();await settle(p);assert.notEqual(await raw(p),pan);eq(await read(p),last);await shot(p,row,'pan');await p.getByTestId('btn-reset-view').click();await settle(p);eq(await read(p),last);
 const zoom0=await raw(p);await p.mouse.move(rr.x+rr.width*.5,rr.y+rr.height*.5);await p.mouse.wheel(0,-250);await settle(p);assert.notEqual(await raw(p),zoom0);eq(await read(p),last);await shot(p,row,'zoom');await p.getByTestId('btn-reset-view').click();await settle(p);eq(await read(p),last);await reset(p);eq(await read(p),first);row.checks.push({layer:true,pan:true,zoom:true,reset:true});
 row.status=row.grid.bad.length?'HOLD_GRID':'PASS_SCOPED';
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

 assert.equal(report.rows.length,ids.length+2);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'P04 scope HOLD');
}finally{save();await browser.close();await new Promise(r=>site.server.close(r))}
