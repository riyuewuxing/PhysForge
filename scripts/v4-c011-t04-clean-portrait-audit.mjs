import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out='artifacts/c011-t04-portrait',dist='apps/web/dist',mode=process.argv[2],source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
const groups={"em-wireframe-rotation":["dual-opposite-field-2x-emf","triangle-loop-linear-emf","rotating-rod-cutting","faraday-copper-disk","wireframe-offgrid-flux","disk-driven-power","disk-reverse-drive","circle-gradient-flux"],"em-eddy-vortex-field":["betatron-vortex-acceleration","eddy-solid-vs-slotted-pendulum","outer-region-1overr-decay","vortex-negative-charge","vortex-neutral-crossing","vortex-zero-ramp","eddy-zero-damping"],"builder-custom-ode-lab":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"comp-chaos-normal-coriolis":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"],"thermo-cycles-kinetic-md":["kinetic-md-300-maxwell","carnot-ideal-cycle","rect-pv-thermo-cycle","md-400-pollen","md-fast-sample","carnot-crossed-reservoirs","rect-pv-wide"]};
const keys={'em-wireframe-rotation':'wireRendered','em-eddy-vortex-field':'eddyRendered','builder-custom-ode-lab':'odeRendered','comp-chaos-normal-coriolis':'advancedRendered','thermo-cycles-kinetic-md':'thermalRendered'};
const rows=[],errors=[],external=[];
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
try{
 browser=await launchBrowser();
 const size=mode==='uhd'?{width:3840,height:2160}:{width:390,height:844};
 const context=await browser.newContext({viewport:size,deviceScaleFactor:mode==='uhd'?1:2,locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),fill=proto.fillRect,text=proto.fillText;
   proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3)paints.set(c,[]);return fill.call(this,x,y,w,h,...a);};
   proto.fillText=function(t,x,y,...a){const c=this.canvas,m=this.getTransform(),p=paints.get(c);if(p){const b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height,q=this.measureText(t),map=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];const l=map(x-q.actualBoundingBoxLeft,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,l:l[0],u:l[1],r:r[0],b:r[1]});}return text.call(this,t,x,y,...a);};
   window.pfPortraitPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?paints.get(c)??[]:[];};
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const rects=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();const rect=e=>{const r=e.getBoundingClientRect();return {id:e.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};};return {width:b.width,height:b.height,left:b.left,top:b.top,view:JSON.parse(c.dataset.wireView??c.dataset.eddyView??'null'),texts:window.pfPortraitPaint(),overlays:[...document.querySelectorAll('[data-testid=right-control-panel],[data-testid=fullscreen-formula],[data-testid=fullscreen-title],[data-testid=fullscreen-controls],[data-testid=floating-scope-dock]')].filter(e=>e.getClientRects().length).map(rect)};});
 const read=key=>page.getByTestId('simulation-canvas').evaluate((c,key)=>{if(c.dataset[key])return JSON.parse(c.dataset[key]);const k=Object.keys(c.dataset).find(k=>k.endsWith('Rendered'));return k?JSON.parse(c.dataset[k]):null;},key);
 for(const [model,ids] of Object.entries(groups)){
   const q02=model.startsWith('em-');if(mode!=='phone'&&!q02)continue;
   for(const preset of ids){
     const row={model,preset,mode,status:'HOLD',issues:[],captures:[]};rows.push(row);
     try{
       await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
       await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
       if(!await page.getByTestId('preset-select').count()){
         await page.getByTestId('rail-btn-parameters').click();
       }
       await selectPreset(page,preset,true);await settle();
       const key=keys[model];
       await page.waitForFunction(k=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c&&(c.dataset[k]||Object.keys(c.dataset).some(k=>k.endsWith('Rendered')));},key);
       const initial=await read(key);assert.ok(initial,'actual initial state');if(q02)assert.equal(initial.t,0);
       await page.getByTestId('btn-close-parameter-panel').click();await page.getByTestId('right-control-panel').waitFor({state:'detached'});await settle();
       assert.deepEqual(await read(key),initial,'inspector close changed physical state');
       const capture=async tag=>{
         await settle();const m=await rects(),name=model+'--'+preset+'--'+tag+'.png',buf=await page.screenshot({path:out+'/'+name});
         row.captures.push({name,sha256:hash(buf),geometry:m});
         assert.ok(m.width>=(mode==='uhd'?2500:320)&&m.height>=180,'usable stage dimensions');
         assert.ok(!m.overlays.some(o=>o.id==='right-control-panel'),'inspector not closed');
         if(q02){assert.ok(m.view&&m.texts.length>=2,'real view and painted teaching labels missing');
           const v=m.view,a=v.safe,b=v.bounds,ppm=.24*Math.min(v.width,v.height)*v.scale;
           assert.ok(a&&a.right>a.left&&a.bottom>a.top,'positive measured camera lane '+JSON.stringify(a));
           const envelope={l:.45*v.width+v.offsetX+b.minX*ppm,r:.45*v.width+v.offsetX+b.maxX*ppm,u:.5*v.height+v.offsetY-b.maxY*ppm,b:.5*v.height+v.offsetY-b.minY*ppm};
           const utilization=Math.max((envelope.r-envelope.l)/(a.right-a.left),(envelope.b-envelope.u)/(a.bottom-a.top));
           row.captures.at(-1).geometry.envelope=envelope;row.captures.at(-1).geometry.utilization=utilization;
           assert.ok(envelope.l>=a.left-2&&envelope.r<=a.right+2&&envelope.u>=a.top-2&&envelope.b<=a.bottom+2,'camera envelope outside measured lane '+JSON.stringify({envelope,a}));
           assert.ok(utilization>=.75,'subject does not use enough available lane '+utilization);
           const bad=m.texts.filter(t=>t.r-t.l>1&&t.b-t.u>1&&(t.l< -2||t.r>m.width+2||t.u< -2||t.b>m.height+2));
           if(bad.length)row.issues.push({tag,kind:'glyph-clipped',bad});
           const hit=(a,b)=>a.l<b.r-1&&a.r>b.l+1&&a.u<b.b-1&&a.b>b.u+1;
           const overlap=m.texts.flatMap(t=>m.overlays.filter(o=>hit(t,o)).map(o=>({text:t.text,overlay:o.id})));
           if(overlap.length)row.issues.push({tag,kind:'glyph-host-overlap',overlap});
           if(mode==='uhd'&&!m.texts.some(t=>Number(t.font.match(/([0-9.]+)px/)?.[1])>=24))row.issues.push({tag,kind:'UHD-teaching-font-not-scaled'});
         }
       };
       const themeToken=()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
       const changeTheme=async()=>{const before=await themeToken(),menu=page.getByTestId('tools-menu');if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await menu.isVisible())await page.getByTestId('btn-tools-menu').click();await settle();assert.notEqual(await themeToken(),before);assert.deepEqual(await read(key),initial,'theme changed physical state');};
       const classroom=async(tag)=>{
         await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});await settle();
         assert.equal(await page.getByTestId('fullscreen-formula').getAttribute('data-layout'),'docked');
         assert.deepEqual(await read(key),initial,'entering fullscreen changed physical state');
         await capture(tag);await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
       };
       await capture('clean-a');
       if(q02){
         if(mode==='phone')await classroom('classroom-a');
         await changeTheme();await capture('clean-b');
         if(mode==='phone')await classroom('classroom-b');
         await changeTheme();
       }
       row.status=row.issues.length?'HOLD':'PASS_SCOPED';
     }catch(e){row.issues.push({kind:'exception',message:String(e)});await page.screenshot({path:out+'/'+model+'--'+preset+'--HOLD.png'}).catch(()=>{});}
     fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors,external},null,2));
   }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.equal(rows.length,mode==='phone'?29:15);
 if(rows.some(r=>r.status==='HOLD'))process.exitCode=1;
}finally{await browser?.close();await new Promise(r=>server.close(r));}
