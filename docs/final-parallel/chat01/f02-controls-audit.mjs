import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-f02-controls-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,process.env.PRODUCT_SHA);assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||p.startsWith('.github/workflows/')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);

const model='thermo-cycles-kinetic-md',ids=['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'];
const modes=['kinetic-md-box','cycle-carnot','cycle-rect-pv','kinetic-md-box','kinetic-md-box','cycle-carnot','cycle-rect-pv'];
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const R=8.31446261815324;
const relative=(a,b,r=1e-9)=>close(a,b,r*Math.max(1,Math.abs(b)));
function checkCycle(s) {
 assert.equal(s.outerTime,0);assert.equal(s.t,0);
 const C=s.cycle;
 if(s.mode==='cycle-carnot'&&s.tHotK<=s.tColdK){
  assert.equal(s.cycleValid,0);assert.equal(C.valid,false);assert.equal(C.segments.length,0);
  assert.ok(!('efficiencyPct'in s)&&!('sumWJ'in s));
  return {valid:false,tHotK:s.tHotK,tColdK:s.tColdK};
 }
 assert.equal(C.segments.length,4);assert.equal(C.valid,true);
 const w=[],q=[],entropy=[];
 for(const [i,k] of C.segments.entries()){
  const n=C.segments[(i+1)%4].points[0],a=k.points[0],b=k.points.at(-1);
  relative(b.vL,n.vL);relative(b.pKPa,n.pKPa);
  assert.ok(k.points.every(p=>p.pKPa>0&&p.vL>0));
  let trap=0;
  const isCarnot=s.mode==='cycle-carnot';
  const exp=isCarnot?(i%2===0?1:5/3):null;
  for(const [j,p] of k.points.entries()){
   if(exp!==null)relative(p.pKPa*p.vL**exp,a.pKPa*a.vL**exp);
   else if(i%2===0)relative(p.vL,a.vL);else relative(p.pKPa,a.pKPa);
   if(j)trap+=(p.pKPa+k.points[j-1].pKPa)*(p.vL-k.points[j-1].vL)/2;
  }
  const Ta=a.pKPa*a.vL/(s.molesN*R),Tb=b.pKPa*b.vL/(s.molesN*R);
  const dU=1.5*s.molesN*R*(Tb-Ta);
  const work=exp===null?trap:exp===1?a.pKPa*a.vL*Math.log(b.vL/a.vL):((b.pKPa*b.vL)-(a.pKPa*a.vL))/(1-exp);
  const heat=dU+work;
  relative(k.wJ,work);relative(k.duJ,dU);relative(k.qJ,heat);
  relative(trap,work,0.0015);w.push(work);q.push(heat);
  entropy.push(s.molesN*R*(1.5*Math.log(Tb/Ta)+Math.log(b.vL/a.vL)));
  if(isCarnot&&i%2===1)close(entropy.at(-1),0,1e-9);
 }
 const W=w.reduce((a,b)=>a+b,0),Q=q.reduce((a,b)=>a+b,0),Qin=q.reduce((a,b)=>a+Math.max(b,0),0);
 relative(W,Q);relative(C.sumWJ,W);relative(C.efficiency,W/Qin);
 close(entropy.reduce((a,b)=>a+b,0),0,1e-9);
 if(s.mode==='cycle-carnot')relative(W/Qin,1-s.tColdK/s.tHotK);
 else assert.ok(W>0&&W/Qin<C.carnotEfficiency);
 return {valid:true,W,Q,Qin,eta:W/Qin,entropy,tHotK:s.tHotK,tColdK:s.tColdK,volumeRatio:s.compressionRatioV2OverV1,pressureRatio:s.rectPressureRatio,points:C.segments.map(k=>k.points.length)};
}
function sample(s,base) {
 const N=s.particleCountN;
 assert.equal(s.gasSpeeds.length,N);assert.equal(s.pollenCount,Number(s.brownianPollen));
 assert.ok(s.wallGap>=-1e-10&&s.gasSpeeds.every(x=>Number.isFinite(x)&&x>=0));
 close(s.t,s.outerTime,1e-9);relative(s.kineticEnergy,base.kineticEnergy,1e-8);
 const gasE=s.gasSpeeds.reduce((sum,x)=>sum+x*x/2,0);
 assert.ok(gasE<=s.kineticEnergy+1e-8);
 if(!s.brownianPollen)relative(gasE,s.kineticEnergy);
 if(s.t>0)relative(s.wallPressure,s.wallImpulseTotal/(4*s.boxSize*s.t));
 else assert.ok(!('wallPressure'in s));
 const a=[...s.gasSpeeds].sort((x,y)=>x-y);
 return {t:s.t,n:N,gasE,totalE:s.kineticEnergy,minimumGap:s.wallGap,impulse:s.wallImpulseTotal,pressure:s.wallPressure,collisions:s.collisions,trail:s.trailCount,median:a[Math.floor(N/2)],p90:a[Math.floor(.9*N)]};
}

function verify(s){
assert.ok(s&&modes.includes(s.mode));if(s.mode==='kinetic-md-box'){const q=sample(s,{kineticEnergy:s.initialKineticEnergy});const mean=s.gasSpeeds.reduce((a,b)=>a+b,0)/s.gasSpeeds.length,ms=s.gasSpeeds.reduce((a,b)=>a+b*b,0)/s.gasSpeeds.length;relative(s.meanSpeed,mean);relative(s.rmsSpeed,Math.sqrt(ms));relative(s.temperatureProxy,ms/2);const speeds=[...s.gasSpeeds].sort((a,b)=>a-b),n=speeds.length;let d=0;for(let i=0;i<n;i++){const f=1-Math.exp(-(speeds[i]**2)/ms);d=Math.max(d,Math.abs(i/n-f),Math.abs((i+1)/n-f));}relative(s.maxwellKs,d);return q;}return checkCycle(s);
}
function paintHook(){
 const P=CanvasRenderingContext2D.prototype,frames=new WeakMap(),rails=new WeakMap(),paths=new WeakMap(),knobs=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(n,f)=>{const o=P[n];P[n]=function(...a){if(active(this))f(this,a);return Reflect.apply(o,this,a);};};
 const map=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
 for(const n of ['clearRect','fillRect'])wrap(n,(c,[x,y,w,h])=>{const t=c.getTransform();if(Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3){frames.set(c.canvas,[]);rails.set(c.canvas,[]);knobs.set(c.canvas,[]);}});
 wrap('fillText',(c,[text,x,y])=>{const a=frames.get(c.canvas);if(a){const m=c.measureText(text);a.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent),font:c.font});}});
 wrap('beginPath',c=>paths.set(c.canvas,[]));
 for(const n of ['moveTo','lineTo'])wrap(n,(c,[x,y])=>paths.get(c.canvas)?.push(map(c,x,y)));
 wrap('stroke',c=>{const p=paths.get(c.canvas);if(p?.length===2)rails.get(c.canvas)?.push({a:p[0],b:p[1],color:String(c.strokeStyle)});});
 wrap('arc',(c,[x,y,r])=>{if(String(c.strokeStyle).toLowerCase()==='#ffffff'&&String(c.fillStyle).toLowerCase()==='#fbbf24'||String(c.strokeStyle).toLowerCase()==='#ffffff'&&String(c.fillStyle).toLowerCase()==='#fb7185')knobs.get(c.canvas)?.push({...map(c,x,y),r,color:String(c.fillStyle)});});
 window.__f02Handles=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return {rails:rails.get(c)||[],knobs:knobs.get(c)||[]};};
 window.__f02Ink=()=>frames.get(document.querySelector('[data-testid=simulation-canvas]'))||[];
}
fs.mkdirSync(out,{recursive:true});const site=await startDistServer(),browser=await launchBrowser(),report={source,build,mode,theme,rows:[],errors:[],external:[],status:'RUNNING'};
const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});await context.addInitScript(paintHook);
const page=await context.newPage();page.setDefaultTimeout(16000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
const cv=page.getByTestId('simulation-canvas'),menu=page.getByTestId('preset-select'),panel=page.getByTestId('right-control-panel');
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.thermalRendered||'null'));
const shot=async(row,tag,loc=page)=>{const file=row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await loc.screenshot({path:out+'/'+file,animations:'disabled'}))});};
const ensure=async()=>{if(!await menu.isVisible())await page.getByTestId('rail-btn-parameters').click();await menu.waitFor();};
const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
const choose=async(id)=>{await ensure();await selectPreset(page,id,true);await page.waitForFunction(m=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null')?.mode===m,modes[ids.indexOf(id)]);await settle();const s=await read();assert.equal(s.t,0);verify(s);return s;};
const themeSet=async()=>{if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}};
const physics=s=>s;
async function capture(row,tag){
 await settle();const s=await read();verify(s);
 const g=await cv.evaluate(n=>({rect:n.getBoundingClientRect().toJSON(),ink:window.__f02Ink(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return[];const r=e.getBoundingClientRect(),st=getComputedStyle(e);return r.width>0&&r.height>0&&st.visibility!=='hidden'?[{id,...r.toJSON()}]:[];})}));
 const issues=[],important=g.ink.filter(t=>!(/^[\d.−-]+$/.test(t.text)));
 for(const t of important){const l=g.rect.left+t.a.x,r=g.rect.left+t.b.x,top=g.rect.top+t.a.y,b=g.rect.top+t.b.y;
  if(t.a.x<-.5||t.b.x>g.rect.width+.5||t.a.y<-.5||t.b.y>g.rect.height+.5)issues.push({kind:'text-clip',text:t.text,a:t.a,b:t.b});
  if(g.masks.some(m=>l<m.right-1&&r>m.left+1&&top<m.bottom-1&&b>m.top+1))issues.push({kind:'text-mask',text:t.text});}
 assert.ok(important.length>=5,'missing actual thermal diagram ink');
 row.checks.push({tag,state:s,geom:g,issues});await shot(row,tag);return s;
}
async function open(){await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await themeSet();}
async function change(key,value){await ensure();const input=page.locator('#param-'+key);if(!await input.isVisible()){const d=panel.locator('details').filter({has:input});if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();}if(typeof value==='number')await input.fill(String(value));else await input.selectOption(value);await settle();const q=await read();verify(q);return q;}


try{
for(const id of ids){const row={id,status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(row);
try{
 await open();const init=await choose(id);
 const detail=panel.locator('details').filter({hasText:'图层'});const sample=async()=>{await hide();await page.mouse.move(5,5);await settle();return cv.evaluate(c=>c.toDataURL());};
 row.layers=[];
 if(init.mode==='kinetic-md-box'||init.cycle.valid){
 for(const label of ['真实分子盒 / 循环路径','统计 / 逐段热功账本']){
 const box=panel.getByRole('checkbox',{name:label,exact:true});
 const reopen=async()=>{await ensure();if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();await box.scrollIntoViewIfNeeded();};
 await reopen();assert.ok(await box.isChecked());const before=await sample();await reopen();await box.uncheck();const hidden=await sample();await reopen();await box.check();const restored=await sample();assert.notEqual(hash(before),hash(hidden));assert.equal(hash(restored),hash(before));assert.deepEqual(await read(),init);row.layers.push({label,before:hash(before),hidden:hash(hidden),restored:hash(restored)});
 }
 }else{row.layerApplicability='No valid PV path/ledger exists; not a fabricated cycle';await hide();}
 if(id===ids[0]){
 const bounds=await cv.boundingBox(),ink=()=>page.evaluate(()=>window.__f02Ink());const base=await ink();let point;
 for(const [fx,fy] of [[.15,.12],[.75,.15],[.15,.45],[.6,.25],[.25,.6],[.7,.55]]){const x=bounds.x+bounds.width*fx,y=bounds.y+bounds.height*fy;if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='simulation-canvas',{x,y}))continue;await page.mouse.move(x,y);await settle();if(await cv.evaluate(c=>c.style.cursor)==='grab'){point={x,y};break;}}
 assert.ok(point);const key=base.find(t=>t.text.includes('总动能'))?.text;assert.ok(key);const find=a=>a.find(t=>t.text===key).a;
 await page.mouse.down();await page.mouse.move(point.x+20,point.y+14,{steps:5});await page.mouse.up();await settle();const pan=await ink();close(find(pan).x-find(base).x,20,2);close(find(pan).y-find(base).y,14,2);assert.deepEqual(await read(),init);
 await page.mouse.wheel(0,-100);await settle();const zoom=await ink();assert.notDeepEqual(zoom,pan);assert.deepEqual(await read(),init);await shot(row,'camera');
 await page.getByTestId('btn-reset-view').click();await page.mouse.move(5,5);await settle();const reset=await ink();close(find(reset).x,find(base).x,2);close(find(reset).y,find(base).y,2);assert.deepEqual(await read(),init);row.camera={base:find(base),pan:find(pan),zoom:find(zoom),reset:find(reset)};
 }
 if([ids[0],ids[1],ids[5]].includes(id)){
 await page.getByTestId('btn-fullscreen-speech').click();await settle();await page.mouse.move(5,5);await settle();
 const s=await read(),g=await page.evaluate(()=>window.__f02Handles()),k=g.knobs.at(-1);assert.ok(k,'actual painted handle missing');
 const md=s.mode==='kinetic-md-box',valid=s.cycle.valid;
 const candidates=g.rails.filter(l=>(md||valid?['#475569','#94a3b8'].includes(l.color):['#fb7185','#b91c1c'].includes(l.color))&&(md?Math.abs(l.a.x-l.b.x)<.5&&Math.abs(l.a.x-k.x)<2&&k.y>=Math.min(l.a.y,l.b.y)-2&&k.y<=Math.max(l.a.y,l.b.y)+2:Math.abs(l.a.y-l.b.y)<.5&&Math.abs(l.a.y-k.y)<2&&k.x>=Math.min(l.a.x,l.b.x)-2&&k.x<=Math.max(l.a.x,l.b.x)+2));
 const rail=candidates.sort((a,b)=>Math.hypot(b.b.x-b.a.x,b.b.y-b.a.y)-Math.hypot(a.b.x-a.a.x,a.b.y-a.a.y))[0];assert.ok(rail,'painted control rail missing '+JSON.stringify({k,candidates}));
 const ppm=md?Math.abs(rail.b.y-rail.a.y)/1.55:Math.abs(rail.b.x-rail.a.x)/(valid?1.6:3*s.tHotK/1000);
 const target=md?1.5:valid?750:450,delta=md?-(target-s.mdSpeedScale)/1.5*1.55*ppm:valid?(target-s.tHotK)/500*1.6*ppm:(target-s.tHotK)/1000*3*ppm;
 const rect=await cv.boundingBox(),x=rect.x+k.x,y=rect.y+k.y;
 await page.mouse.move(x,y);await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.style.cursor==='pointer');await page.mouse.down();await page.mouse.move(x+(md?0:delta),y+(md?delta:0),{steps:12});await page.mouse.up();await page.mouse.move(5,5);await settle();const q=await read();verify(q);assert.equal(md?q.mdSpeedScale:q.tHotK,target);assert.equal(q.t,0);row.drag={before:s,after:q,k,rail,target};await shot(row,'drag');
  if(id===ids[5]){
   // At equality the invalid geometry still applies. Re-read the painted
   // rail and handle after the first gesture, then cross in one pointer move
   // so the changed rail coordinates cannot corrupt the in-flight target.
   assert.equal(q.tHotK,q.tColdK);assert.equal(q.cycle.valid,false);
   const fresh=await page.evaluate(()=>window.__f02Handles()),knob=fresh.knobs.at(-1);assert.ok(knob);
   const hot=fresh.rails.filter(l=>['#fb7185','#b91c1c'].includes(l.color)&&Math.abs(l.a.y-l.b.y)<.5&&Math.abs(l.a.y-knob.y)<2&&knob.x>=Math.min(l.a.x,l.b.x)-2&&knob.x<=Math.max(l.a.x,l.b.x)+2).sort((a,b)=>Math.abs(b.b.x-b.a.x)-Math.abs(a.b.x-a.a.x))[0];assert.ok(hot);
   const scale=Math.abs(hot.b.x-hot.a.x)/(3*q.tHotK/1000),box=await cv.boundingBox(),xx=box.x+knob.x,yy=box.y+knob.y;
   await page.mouse.move(xx,yy);await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.style.cursor==='pointer');await page.mouse.down();await page.mouse.move(xx+3*(600-q.tHotK)/1000*scale,yy);await page.mouse.up();await page.mouse.move(5,5);await settle();
   const recovered=await read();assert.equal(recovered.tHotK,600);assert.equal(recovered.tColdK,q.tColdK);assert.equal(recovered.cycle.valid,true);row.crossing={equal:q,recovered,oracle:verify(recovered),hot,knob};await shot(row,'crossed-to-valid');
  }
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  if(id===ids[5]){const restored=await choose(id);assert.deepEqual(restored,init);row.crossing.restored=restored;await hide();await shot(row,'invalid-restored');}
 }
 await shot(row,'restored');row.status='PASS_SCOPED';
}catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
}
assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.map(r=>({id:r.id,status:r.status,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
