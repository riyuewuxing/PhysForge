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
// Slab intersection against the real stroke, expanded by its half-width and required clearance.
function segmentHitsRect(s,r,pad){
  let lo=0,hi=1;
  for(const [a,b,min,max] of [[s.x1,s.x2,r.l-pad,r.r+pad],[s.y1,s.y2,r.u-pad,r.b+pad]]){
    const d=b-a;if(Math.abs(d)<1e-9){if(a<min||a>max)return false;continue;}
    const t1=(min-a)/d,t2=(max-a)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;
  }return true;
}
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let browser;
try{
 browser=await launchBrowser();
 const size=mode==='uhd'?{width:3840,height:2160}:{width:390,height:844};
 const context=await browser.newContext({viewport:size,deviceScaleFactor:mode==='uhd'?1:2,locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap(),strokes=new WeakMap(),paths=new WeakMap(),fill=proto.fillRect,text=proto.fillText,begin=proto.beginPath,move=proto.moveTo,line=proto.lineTo,draw=proto.stroke;
   proto.beginPath=function(...a){paths.set(this,[]);return begin.apply(this,a);};
   const point=(ctx,x,y)=>{const c=ctx.canvas,m=ctx.getTransform(),b=c.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];};
   proto.moveTo=function(x,y,...a){paths.get(this)?.push(['M',...point(this,x,y)]);return move.call(this,x,y,...a);};
   proto.lineTo=function(x,y,...a){paths.get(this)?.push(['L',...point(this,x,y)]);return line.call(this,x,y,...a);};
   proto.stroke=function(...a){const p=paths.get(this),c=this.canvas,ss=strokes.get(c);if(ss&&p?.length===2&&p[0][0]==='M'&&p[1][0]==='L'&&a.length===0){const m=this.getTransform(),b=c.getBoundingClientRect();ss.push({x1:p[0][1],y1:p[0][2],x2:p[1][1],y2:p[1][2],width:this.lineWidth*Math.max(Math.hypot(m.a,m.b)*b.width/c.width,Math.hypot(m.c,m.d)*b.height/c.height),color:this.strokeStyle});}return draw.apply(this,a);};
   proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3){paints.set(c,[]);strokes.set(c,[]);}return fill.call(this,x,y,w,h,...a);};
   proto.fillText=function(t,x,y,...a){const c=this.canvas,m=this.getTransform(),p=paints.get(c);if(p){const b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height,q=this.measureText(t),map=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];const l=map(x-q.actualBoundingBoxLeft,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,l:l[0],u:l[1],r:r[0],b:r[1]});}return text.call(this,t,x,y,...a);};
   window.pfPortraitPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?paints.get(c)??[]:[];};
   window.pfPortraitStrokes=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?strokes.get(c)??[]:[];};
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const rects=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();const rect=e=>{const r=e.getBoundingClientRect();return {id:e.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};};return {width:b.width,height:b.height,left:b.left,top:b.top,view:JSON.parse(c.dataset.wireView??c.dataset.eddyView??'null'),texts:window.pfPortraitPaint(),strokes:c.dataset.wireRendered||c.dataset.eddyRendered?window.pfPortraitStrokes():[],overlays:[...document.querySelectorAll('[data-testid=right-control-panel],[data-testid=fullscreen-formula],[data-testid=fullscreen-title],[data-testid=fullscreen-controls],[data-testid=floating-scope-dock]')].filter(e=>e.getClientRects().length).map(rect)};});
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
           if(model==='em-eddy-vortex-field'&&mode==='phone'&&['eddy-solid-vs-slotted-pendulum','eddy-zero-damping'].includes(preset)){
             const rods=m.strokes.filter(s=>['#94a3b8','#475569'].includes(s.color)&&Math.abs(s.width-2.5)<.1);
             assert.equal(rods.length,2,'two real pendulum rods');
             const [top,bottom]=rods.sort((a,b)=>a.y1-b.y1),len=s=>Math.hypot(s.x2-s.x1,s.y2-s.y1);
             assert.ok(Math.abs(top.x1-bottom.x1)<1,'portrait pivots share x');
             assert.ok(top.y1+len(top)*2<bottom.y1,'separate vertical comparison bands');
             assert.ok(Math.abs(len(top)-len(bottom))<.5&&len(top)>65,'equal, readable physical pendulum lengths');
             const glyphs=m.texts.filter(t=>/^(整块铜板|开槽铜板|θ=|等效阻尼极区|Q\/m=)/.test(t.text));
             assert.equal(glyphs.length,8,'both complete teaching readouts');
             for(const rod of rods)for(const glyph of glyphs)assert.ok(!segmentHitsRect(rod,glyph,rod.width/2+2),'pendulum glyph intersects rod '+JSON.stringify({rod,glyph}));
             row.captures.at(-1).geometry.pendulumPortrait={rods,glyphs};
           }
           if(model==='em-wireframe-rotation'&&['rotating-rod-cutting','faraday-copper-disk','disk-driven-power','disk-reverse-drive'].includes(preset)){
             const lengths=m.texts.filter(t=>/^(杆长|半径) L=/.test(t.text));
             const mark=Math.max(1,Math.min(3.2,m.width/1200,m.height/680)),expected=5*Math.max(1,.85*mark);
             const rods=m.strokes.filter(s=>['#fbbf24','#92400e'].includes(s.color)&&Math.abs(s.width-expected)<.25);
             assert.equal(lengths.length,1,'actual scalar length glyph');assert.equal(rods.length,1,'actual conductor segment');
             assert.ok(Math.hypot(rods[0].x2-rods[0].x1,rods[0].y2-rods[0].y1)>10,'nondegenerate conductor');
             const pad=rods[0].width/2+2;assert.ok(!segmentHitsRect(rods[0],lengths[0],pad),'length glyph intersects actual conductor '+JSON.stringify({rod:rods[0],glyph:lengths[0],pad}));
             row.captures.at(-1).geometry.rodClearance={rod:rods[0],glyph:lengths[0],minimumCssPx:2};
           }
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
       if(model==='em-eddy-vortex-field'&&mode==='phone'&&['eddy-solid-vs-slotted-pendulum','eddy-zero-damping'].includes(preset)){
         const dragAngle=async target=>{
           await settle();const m=await rects();
           const rods=m.strokes.filter(s=>['#94a3b8','#475569'].includes(s.color)&&Math.abs(s.width-2.5)<.1).sort((a,b)=>a.y1-b.y1);
           assert.equal(rods.length,2);const rod=rods[0],L=Math.hypot(rod.x2-rod.x1,rod.y2-rod.y1),a=target*Math.PI/180;
           await page.mouse.move(m.left+rod.x2,m.top+rod.y2);
           await page.mouse.down();
           await page.mouse.move(m.left+rod.x1+L*Math.sin(a),m.top+rod.y1+L*Math.cos(a));
           await page.mouse.up();
           await page.waitForFunction(target=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.eddyRendered);return Math.abs(s.solidAngleDeg-target)<.01&&Math.abs(s.slottedAngleDeg-target)<.01&&s.t===0;},target);
           const state=await read(key);return {target,state,sourceRod:rod};
         };
         const target=initial.solidAngleDeg>0?-20:25;
         row.directControl=[await dragAngle(target),await dragAngle(initial.solidAngleDeg)];
         assert.deepEqual(await read(key),initial,'actual portrait control roundtrip restores initial physical state');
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
