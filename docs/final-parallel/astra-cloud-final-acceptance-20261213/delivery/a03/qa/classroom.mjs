import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';

const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner}=process.env;
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-cloud-final-acceptance-a03-20261213');
assert.ok(['root','pages','native'].includes(host));
const native=host==='native', base=host==='pages'?'/PhysForge/':'/';
const out='evidence/',root='bound/products/',dist=root+host+'-dist';
fs.mkdirSync(out,{recursive:true});
const sha=s=>createHash('sha256').update(s).digest('hex');
const save=(k,obj)=>fs.writeFileSync(out+k+'.json',JSON.stringify(obj,null,2)+'\n');
const json=p=>JSON.parse(fs.readFileSync(root+p+'.json'));
const manifest=json(host);
assert.equal(manifest.product,product);
assert.equal(manifest.source,build);
// Test selection is a second, smaller positive set, never the broad registry.
const selected=new Set(JSON.parse(process.env.PF_KEYS));
const approvedLessons=["builder-circuit-mna/divider-lamp-measurement","builder-custom-ode-lab/harmonic-undamped","builder-mechanics-lab/elastic-equal-mass","builder-mechanics-lab/inelastic-collision","builder-mechanics-lab/incline-slide-impact","builder-mechanics-lab/newtons-cradle-chain","builder-mechanics-lab/atwood-udwadia-analytical","builder-mechanics-lab/ideal-spring-oscillator","builder-optics-ray/tir-water-air","em-3d-magnetic-fields/finite-solenoid-3d","em-induction-double-rod/single-rod-battery-drive","mech-shm-resonance/small-angle-pendulum-reference","thermo-cycles-kinetic-md/kinetic-md-300-maxwell","wave-2d-ripple-fdtd/fdtd-double-slit-interference","wave-vibration-coupling/transverse-slope-rule","em-induction-double-rod/double-rod-momentum-conservation","mech-kinematics-chase/brake-safe-margin","mech-block-conveyor/conveyor-horizontal-startup","mech-conical-turntable/turntable-friction-flip","mech-spring-separation/horizontal-natural-length-sep","mech-vertical-circular/smooth-dome-derail","comp-rigid-rolling-slip/solid-sphere-slip-to-roll","em-ac-generator-rms/sine-ac-neutral-plane","em-lc-rlc-oscillation/lc-free-energy-exchange","em-wireframe-rotation/dual-opposite-field-2x-emf","em-transformer-grid/grid-10x-reference","optics-wave-interference/newtons-rings-standard","thermo-cycles-kinetic-md/rect-pv-wide","thermo-piston-gas-laws/mercury-horizontal-reference"];
for(const id of approvedLessons)assert.ok(selected.has(id),id);
if(native) {
  const entries=new Map(manifest.rows.map(r=>[r.model+'/'+r.preset,r]));
  assert.equal(entries.size,manifest.rows.length);
  for(const id of selected){
    const row=entries.get(id);assert.ok(row && row.file===id+'.html');
    const bytes=fs.readFileSync(root+row.file);
    assert.equal(bytes.length,row.bytes); assert.equal(sha(bytes),row.sha256);
    if(row.model==='builder-mechanics-lab') assert.ok(bytes.length<2500000);
  }
} else {
  assert.equal(manifest.base,base);assert.ok(manifest.entry.startsWith(base+'assets/'));
  const hashes=fs.readFileSync(root+host+'.SHA256SUMS');
  assert.equal(sha(hashes),manifest.manifestSha256);
  const files=fs.readdirSync(dist,{recursive:true,withFileTypes:true}).filter(d=>d.isFile())
    .map(d=>path.relative(dist,path.join(d.parentPath,d.name))).sort();
  assert.equal(files.length,manifest.count);
  const observed=files.map(k=>sha(fs.readFileSync(dist+'/'+k))+'  ./'+k+'\n').join('');
  assert.equal(observed,hashes.toString());
  const gz=gzipSync(fs.readFileSync(dist+'/'+manifest.entry.slice(base.length))).length;
  assert.equal(gz,manifest.gzip);assert.ok(gz<350000);
}
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.woff':'font/woff',
  '.ttf':'font/ttf','.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8'};
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1/');const file=decodeURIComponent(u.pathname);
  if(!file.startsWith(base)||file.includes('..')||file.includes('\\')){res.writeHead(404);res.end();return;}
  const p=path.join(dist,file.slice(base.length)||'index.html');
  if(!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);res.end();return;}
  if(u.searchParams.has('deny'))res.setHeader('Permissions-Policy','fullscreen=()');
  res.writeHead(200,{'Content-Type':mime[path.extname(p)]??'application/octet-stream','Cache-Control':'no-cache'});
  fs.createReadStream(p).pipe(res);
});
if(!native)await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=native?'file://':'http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
const report={runner,build,product,host,base,engine:browser.version(),sourceHash:sha(JSON.stringify(manifest)),
  measuredHardware:false,independentAcceptance:false,rows:[]};
const step=p=>native?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step');
async function verifyStaticControls(p){
  const buttons=p.getByTestId(native?'sf-play-pause':'btn-play-pause');
  const states=await buttons.evaluateAll(nodes=>nodes.map(n=>({visible:n.getClientRects().length>0,disabled:n.disabled})));
  assert.equal(states.filter(t=>t.visible).length,1);
  assert.ok(states.length>=1 && states.every(t=>t.disabled)); // includes the hidden studio control in stage mode
}
const shell=native?'singlefile-shell':'app-shell';
const enter=p=>p.getByTestId(native?'sf-presentation':'btn-fullscreen-speech');
const exit=p=>p.getByTestId(native?'sf-presentation':'btn-exit-fullscreen-speech');
const settle=p=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
async function shot(p,r,label){
 const file=r.tag+'-'+label+'.png';const data=await p.screenshot({path:out+file});
 r.images.push({file,bytes:data.length,sha256:sha(data)});return data;
}
async function inspect(tag,id,fn,{width=1366,height=768,deny=false,offlineReload=false}={}){
 assert.ok(approvedLessons.includes(id));assert.match(id,/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/);
 const [model,preset]=id.split('/');
 const r={tag,id,width,height,deny,offlineReload,errors:[],outside:[],images:[]};report.rows.push(r);
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline:native,
   serviceWorkers:offlineReload?'allow':'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 p.on('pageerror',e=>r.errors.push(e.message.slice(0,230)));
 p.on('request',q=>{if(/^https?:/.test(q.url())&&(native||!q.url().startsWith(origin+base)))r.outside.push(q.url().split('?')[0]);});
 if(native&&deny)await p.addInitScript(()=>{Object.defineProperty(document.documentElement??Element.prototype,'requestFullscreen',
   {configurable:true,value:()=>Promise.reject(new DOMException('Simulated refusal','NotAllowedError'))});});
 const url=native?pathToFileURL(path.resolve(root,id+'.html')).href:origin+base+'?model='+model+'&preset='+preset+(deny?'&deny=1':'');
 try{
   await p.goto(url,{waitUntil:'load',timeout:20000});
   const owned=p.locator('[data-testid="'+shell+'"][data-model-id="'+model+'"]');
   await owned.waitFor();await settle(p);
   r.entryPreset=await owned.getAttribute('data-active-preset');assert.equal(r.entryPreset,preset);
   if(offlineReload){
     if(!native){await p.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:35000});await ctx.setOffline(true);}
     await p.reload({waitUntil:'load'});await owned.waitFor();await settle(p);
     assert.equal(await owned.getAttribute('data-active-preset'),preset);
     r.offline=await p.evaluate(()=>!navigator.onLine);assert.ok(r.offline);
   }
   await fn(p,r);assert.deepEqual(r.outside,[]);assert.deepEqual(r.errors,[]);r.ok=true;
 } catch(e) {
   r.ok=false;r.why=String(e.stack||e).slice(0,1200);
   if(!p.isClosed())try{await shot(p,r,'error');}catch(err){r.capture=String(err.message).slice(0,180);}
 } finally{save('report',report); console.log(JSON.stringify([r.tag,r.ok,r.why?.slice(0,480),r.errors,r.outside]));await ctx.close();}
}
const rod='em-induction-double-rod/single-rod-battery-drive';
const wave='wave-vibration-coupling/transverse-slope-rule';
const statics=["em-transformer-grid/grid-10x-reference","optics-wave-interference/newtons-rings-standard","thermo-cycles-kinetic-md/rect-pv-wide","thermo-piston-gas-laws/mercury-horizontal-reference"];
const lenses=["em-induction-double-rod/single-rod-battery-drive","mech-shm-resonance/small-angle-pendulum-reference","mech-kinematics-chase/brake-safe-margin","mech-block-conveyor/conveyor-horizontal-startup","mech-conical-turntable/turntable-friction-flip","mech-spring-separation/horizontal-natural-length-sep","mech-vertical-circular/smooth-dome-derail","comp-rigid-rolling-slip/solid-sphere-slip-to-roll","em-ac-generator-rms/sine-ac-neutral-plane","em-lc-rlc-oscillation/lc-free-energy-exchange","em-wireframe-rotation/dual-opposite-field-2x-emf","wave-vibration-coupling/transverse-slope-rule"];
const sample=async(p,k)=>p.getByTestId('interval-sample-'+k).evaluate(e=>({t:Number(e.dataset.t),y:Number(e.dataset.y)}));
const metrics=async p=>p.locator('[data-testid^="interval-metric-"]').evaluateAll(items=>items.map(e=>Number(e.dataset.value)));
const close=(a,b,tol=1e-11)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),JSON.stringify({actual:a,expected:b,tol}));
async function openLens(p){
 if(native) {
   if(!await p.getByTestId('sf-parameter-panel').isVisible())await p.getByTestId('sf-toggle-parameters').click();
   const panel=p.getByTestId('sf-interval-panel');
   if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
 }else{await p.getByTestId('btn-analysis-lab').click();await p.getByTestId('tab-lab-interval').click();}
 await p.getByTestId('interval-lens').waitFor();
}
async function measurement(p,r){
 for(let i=0;i<8;i++)await step(p).click();
 await openLens(p);
 r.channels=await p.getByTestId('interval-channel').locator('option').allTextContents();
 r.first=await sample(p,'A'); r.last=await sample(p,'B');
 r.metrics=await metrics(p); assert.equal(r.metrics.length,4);
 const A=p.getByTestId('interval-A'), B=p.getByTestId('interval-B');
 const n=Number(await B.getAttribute('max'));assert.equal(n,8);
 r.points=[r.first]; await A.focus();
 for(let i=1;i<n;i++){await A.press('ArrowRight');r.points.push(await sample(p,'A'));}
 r.points.push(r.last);
 let sum=0;
 for(let i=1;i<=n;i++){
   const l=r.points[i-1],q=r.points[i];assert.ok(q.t>l.t);sum+=(l.y+q.y)*(q.t-l.t)*.5;
   if(r.id===rod) {close(q.t,i/60);close(q.y,4*(1-Math.exp(-q.t/4)),1e-10);}
 }
 const dt=r.last.t-r.first.t,dy=r.last.y-r.first.y;
 [dt,dy,dy/dt,sum].forEach((x,i)=>close(r.metrics[i],x));
 await A.press('Home');await A.press('ArrowRight');await B.press('ArrowLeft');
 close((await sample(p,'A')).t,r.points[1].t);close((await sample(p,'B')).t,r.points[n-1].t);
 const plot=p.locator('.lens-track');
 const box=await plot.boundingBox(); assert.ok(box.width>95);
 await plot.click({position:{x:box.width*.26,y:box.height*.55}});
 r.positioned=await sample(p,'A');close(r.positioned.t,r.points[2].t);
 if(r.id===rod||r.id===wave){
   await p.getByTestId('interval-lens').scrollIntoViewIfNeeded();await shot(p,r,'lens');
   r.layout=await p.getByTestId('interval-lens').evaluate(e=>({w:e.clientWidth,content:e.scrollWidth}));assert.ok(r.layout.content<=r.layout.w+1);
 }
 await p.getByTestId('interval-locate-A').click();
 if(!native) await p.getByTestId('analysis-lab-drawer').waitFor({state:'hidden'});
 await settle(p);
 if(r.id===rod){
   r.replay=await p.locator('canvas[data-induction-rendered]').first().evaluate(e=>JSON.parse(e.dataset.inductionRendered));
   close(r.replay.t,r.positioned.t);close(r.replay.v1,r.positioned.y);
   if(native)close(Number(await p.getByTestId('sf-summary-clock').getAttribute('data-sample-time')),r.replay.t);
   if(native){await p.getByRole('button',{name:'POE 遮罩'}).click();assert.equal(await p.getByTestId('interval-lens').count(),0);}
   else{await p.keyboard.press('p');await openLens(p);assert.equal(await p.getByTestId('interval-A').count(),0);
     assert.match(await p.getByTestId('interval-lens').innerText(),/预测遮罩/);}
 }
}

async function presentation(p,r) {
 const panel=p.getByTestId(native?'sf-parameter-panel':'right-control-panel');
 const root=p.getByTestId(shell);
 const original=await panel.isVisible();
 r.fullscreenEnabled=await p.evaluate(()=>document.fullscreenEnabled);
 r.before=await root.getAttribute('data-presentation-surface');assert.equal(r.before,'off');
 r.rounds=[];
 for(const way of r.deny?['button','key']:['button','platform','key']) {
   await enter(p).click();
   await p.waitForFunction(()=>['window','fullscreen'].includes(document.querySelector('[data-presentation-surface]')?.dataset.presentationSurface));
   await settle(p);
   const round=await p.evaluate(()=>({mode:document.querySelector('[data-presentation-surface]').dataset.presentationSurface,
     actual:document.fullscreenElement===document.documentElement,full:!!document.fullscreenElement}));
   round.way=way; r.rounds.push(round);
   assert.equal(round.actual,!r.deny);
   assert.equal(round.mode,r.deny?'window':'fullscreen');
   if(way==='button'){await shot(p,r,'stage');await exit(p).click();}
   else if(way==='platform')await p.evaluate(()=>document.exitFullscreen());
   else await p.keyboard.press('Escape');
   await p.waitForFunction(()=>!document.fullscreenElement&&document.querySelector('[data-presentation-surface]')?.dataset.presentationSurface==='off');
   await settle(p);
   round.restored=original===await panel.isVisible();assert.ok(round.restored);
 }
}
async function fixed(p,r) {
 await verifyStaticControls(p);assert.ok(await step(p).isDisabled());
 const clock=native?p.getByTestId('sf-summary-clock'):p.locator('header .tabular-nums').first();
 r.before=await clock.innerText();
 await p.keyboard.press('s');await p.keyboard.press('Space');await settle(p);
 await p.waitForTimeout(225);r.after=await clock.innerText();assert.equal(r.before,r.after);
 if(native){assert.equal(await clock.getAttribute('data-sample-time'),'0');}
 else{
   await enter(p).click();await exit(p).waitFor();
   await verifyStaticControls(p);await p.keyboard.press('Space');await settle(p);
   await exit(p).click();await settle(p);assert.equal(await clock.innerText(),r.before);
 }
}
async function motion(p,r) {
 // Live browser clock, not simulated or inferred from empty animation calls.
 await p.locator('select[aria-label="播放倍速"]').first().selectOption('2');
 r.frames=await p.evaluate(async isFile=>{
   const button=document.querySelector('[data-testid="'+(isFile?'sf-play-pause':'btn-play-pause')+'"]');
   const wall=performance.now(), track=[];let last=-1;
   button.click();
   for(let i=0;i<450&&performance.now()-wall<1750;i++){
     await new Promise(done=>requestAnimationFrame(done));
     const f=JSON.parse(document.querySelector('canvas[data-induction-rendered]').dataset.inductionRendered);
     if(f.t>last){track.push({wall:performance.now()-wall,t:f.t,v:f.v1,I:f.current,x:f.x1});last=f.t;}
   }
   button.click();return track;
 },native);
 assert.ok(r.frames.length>6);let previous=-1;
 for(const x of r.frames){
   assert.ok(x.t>previous);previous=x.t;
   close(x.v,4*(1-Math.exp(-x.t/4)),1e-9);close(x.I,3*Math.exp(-x.t/4),1e-9);
 }
 await settle(p);
 const final=await p.locator('canvas[data-induction-rendered]').first().evaluate(e=>JSON.parse(e.dataset.inductionRendered));
 r.final=final;assert.ok(final.t>=previous);
 r.actualRatio=1000*(r.frames.at(-1).t-r.frames[1].t)/(r.frames.at(-1).wall-r.frames[1].wall);
 r.span=r.frames.at(-1).wall-r.frames[1].wall;
 r.lastClock=native?Number(await p.getByTestId('sf-summary-clock').getAttribute('data-sample-time')):await p.locator('header .tabular-nums').first().innerText();
 if(native)close(r.lastClock,r.final.t);else assert.ok(r.lastClock.includes(r.final.t.toFixed(2)),r.lastClock);
 await openLens(p);close((await sample(p,'B')).t,r.final.t);close((await sample(p,'B')).y,r.final.v1);
}
const gold=[
  [rod,'01_workbench_em'],['builder-optics-ray/tir-water-air','02_optics_clean'],
  ['builder-circuit-mna/divider-lamp-measurement','03_circuit_mna'],
  ['em-3d-magnetic-fields/finite-solenoid-3d','04_fullscreen_3d']
];
async function boxes(p){
 return p.evaluate(()=>{
   const keys=['left-catalog-rail','topbar-transport','right-control-panel','stage-canvas-box',
     'stage-tool-dock','b2-component-toolbar','floating-scope-dock','fullscreen-formula',
     'fullscreen-controls','fullscreen-title','three-stage-container','sf-parameter-panel','sf-canvas'];
   const result={dpr:devicePixelRatio,innerWidth,innerHeight,scrollWidth:document.documentElement.scrollWidth};
   for(const k of keys){
     const n=document.querySelector('[data-testid="'+k+'"]');if(!n)continue;
     const b=n.getBoundingClientRect(),cs=getComputedStyle(n);
     result[k]={x:b.x,y:b.y,w:b.width,h:b.height,font:cs.fontSize,ink:cs.color,bg:cs.backgroundColor,radius:cs.borderRadius};
   }
   return result;
 });
}
async function compareGold(p,r,label) {
 if(r.id===rod) {
   for(let i=0;i<85;i++)await step(p).click();
   const rendered=await p.locator('canvas[data-induction-rendered]').first().evaluate(e=>JSON.parse(e.dataset.inductionRendered));
   r.rendered=rendered;close(rendered.t,85/60);close(rendered.v1,4*(1-Math.exp(-rendered.t/4)),1e-10);close(rendered.current,3*Math.exp(-rendered.t/4),1e-10);
 }
 if(label.startsWith('03')){
   const inputs=[['internalR',1,1.5,5],['sliderR',10,10.6,6]];r.divider=[];
   for(const [key,initial,expected,ticks] of inputs){
     const range=p.getByTestId('param-slider-'+key);assert.equal(Number(await range.inputValue()),initial);
     for(let i=0;i<ticks;i++)await range.press('ArrowRight');
     r.divider.push([key,initial,Number(await range.inputValue())]);assert.equal(r.divider.at(-1)[2],expected);
   }
   await settle(p);
   let lo=0,hi=12;
   for(let i=0;i<70;i++){
     const u=(lo+hi)/2, imbalance=(12-u)/10.9-u/10.6-.25*u/(u+1e-6)**.35;
     if(imbalance>0)lo=u;else hi=u;
   }
   const U=(lo+hi)/2,I=.25*U/(U+1e-6)**.35;
   for(const [key,expected] of Object.entries({sourceTerminalVoltage:12-1.5*(I+U/10.6),lampVoltage:U,lampCurrent:I,outputPower:U*I})){
     const displayed=parseFloat(await p.getByTestId('b2-'+key).innerText());
     r.divider.push([key,expected,displayed]);assert.ok(Math.abs(displayed-expected)<=.000501);
   }
   await p.locator('.pf-parameter-scroll').evaluate(n=>n.scrollTo(0,0));
 }
 if(label.startsWith('02')){
   r.interface=await p.getByTestId('b3-interface-T').evaluate(n=>{
     const b=n.getBoundingClientRect(),s=n.closest('.pf-parameter-scroll').getBoundingClientRect();
     return {value:n.innerText,head:b.top-s.top,tail:s.bottom-b.bottom,
       gap:b.left-n.previousElementSibling.getBoundingClientRect().right};
   });
 }
 if(label.startsWith('04')){
   await enter(p).click();await p.getByTestId('btn-view-3d-fullscreen').waitFor();
   if(!(await p.getByTestId('three-stage-container').isVisible())&&(await p.getByTestId('btn-view-3d-fullscreen').innerText()).includes('3D'))
     await p.getByTestId('btn-view-3d-fullscreen').click();
   await p.getByTestId('three-stage-container').waitFor();await p.locator('[data-testid=three-stage-container] canvas').first().waitFor();
   await p.waitForTimeout(900);assert.ok(await p.evaluate(()=>document.fullscreenElement===document.documentElement));
 }
 await settle(p);r.layout=await boxes(p);
 if(label.startsWith('03')){
   r.bottomInset=await p.getByTestId('b2-outputPower').evaluate(el=>el.closest('.pf-parameter-scroll').getBoundingClientRect().bottom-el.getBoundingClientRect().bottom);
 }
 const actual=await shot(p,r,'actual');
 const ref=fs.readFileSync('docs/ui-benchmark/'+label+'.png');
 r.reference={file:label+'.png',sha256:sha(ref)};
 const pair=await p.evaluate(async([x,y])=>{
   const load=s=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src='data:image/png;base64,'+s;});
   const a=await load(x),b=await load(y);if(a.width!==b.width||a.height!==b.height)throw Error('different viewport');
   const c=document.createElement('canvas');c.width=a.width*2;c.height=a.height;const g=c.getContext('2d');
   g.drawImage(a,0,0);g.drawImage(b,a.width,0);return c.toDataURL('image/png').split(',')[1];
 },[ref.toString('base64'),actual.toString('base64')]);
 const file=label+'-paired.png',data=Buffer.from(pair,'base64');fs.writeFileSync(out+file,data);r.images.push({file,sha256:sha(data)});
 await p.setViewportSize({width:1729,height:863});await settle(p);r.wide=await boxes(p);await shot(p,r,'wide');
 assert.equal(r.layout.dpr,1);assert.equal(r.layout.innerWidth,1024);assert.equal(r.layout.innerHeight,571);
 assert.ok(r.wide.scrollWidth<=1729);
 if(label.startsWith('01')||label.startsWith('02')){
   assert.ok(Math.abs(r.wide['left-catalog-rail'].w-87.8)<=.2);
   assert.ok(Math.abs(r.wide['right-control-panel'].w-337.7)<=.2);
   assert.ok(Math.abs(r.wide['stage-tool-dock'].w-297.17)<=.2);
   assert.ok(Math.abs(r.wide['stage-tool-dock'].h-102.77)<=.2);
 }
 if(label.startsWith('03'))assert.ok(r.bottomInset>=0,'power is cut: '+r.bottomInset);
 if(label.startsWith('04')){
   r.bearings=await p.getByTestId('three-stage-container').evaluate(el=>({
     state:JSON.parse(el.dataset.magneticRendered),
     angle:el.querySelector('[data-field-angle]').innerText,
     shown:[...el.querySelectorAll('[data-bearing]')].map(i=>[i.dataset.bearing,i.getBoundingClientRect().width,
        i.querySelector('path').getAttribute('transform'),i.querySelector('path').getAttribute('visibility')]),
     axes:el.querySelector('[data-magnetic-axis-widget]').dataset.axisOrientation.split(';').map(v=>v.split(',').map(Number))
   }));
   const {state:{velocity:v,B,a},angle,shown,axes}=r.bearings;
   const dot=(v,b)=>v.x*b.x+v.y*b.y+v.z*b.z;
   const theta=Math.acos(dot(v,B)/Math.sqrt(dot(v,v)*dot(B,B)))*180/Math.PI;
   assert.equal(angle,theta.toFixed(1)+'°');assert.equal(shown.length,3);
   const byKey={v,B,a};
   for(const [key,width,rotation,visibility] of shown){
     const vec=byKey[key];
     assert.ok(width>0);assert.equal(visibility,'visible');
     const proj=d=>vec.x*axes[0][d]+vec.y*axes[1][d]+vec.z*axes[2][d];
     const expected=-Math.atan2(proj(1),proj(0)),actual=Number(rotation.slice(7,-1))*Math.PI/180;
     assert.ok(Math.cos(actual-expected)>.99995,'legend direction '+key);
   }
 }
 if(r.interface)assert.ok(r.interface.head>=0&&r.interface.tail>=0&&r.interface.gap>=4,JSON.stringify(r.interface));
}
const phase=process.env.PF_PHASE??'complete';assert.ok(['complete','static'].includes(phase));report.phase=phase;
try {
 if(phase==='static'){
   for(const [i,id] of statics.entries())await inspect('static-'+i,id,fixed);
 }else{
 for(const [i,id] of lenses.entries())await inspect('measure-'+i,id,measurement);
 for(const [i,id] of statics.entries())await inspect('static-'+i,id,fixed);
 await inspect('real-motion',rod,motion);
 await inspect('offline-reload',rod,measurement,{width:1280,height:800,offlineReload:true});
 await inspect('presentation',wave,presentation);
 await inspect('limited',rod,presentation,{deny:true});
 if(host==='root')for(const [id,label] of gold)await inspect(label,id,(p,r)=>compareGold(p,r,label),{width:1024,height:571});
 }
}finally{await browser.close();if(server.listening)server.close();save('report',report);}
const failed=report.rows.filter(r=>!r.ok);
console.log(JSON.stringify({host,passed:report.rows.length-failed.length,total:report.rows.length,bad:failed.map(r=>r.tag)}));
assert.equal(report.rows.length,phase==='static'?statics.length:lenses.length+statics.length+4+(host==='root'?4:0));
assert.equal(failed.length,0);
