import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const out='artifacts/c012-n01-portrait',dist='apps/web/dist',mode=process.argv[2],source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
const model='modern-photoelectric-compton',ids=['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'];
const rows=[],errors=[],external=[];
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
   proto.fillText=function(t,x,y,...a){const c=this.canvas,m=this.getTransform(),p=paints.get(c);if(p){const b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height,q=this.measureText(t),map=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];const shrink=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,l=map(x-q.actualBoundingBoxLeft*shrink,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*shrink,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,l:l[0],u:l[1],r:r[0],b:r[1]});}return text.call(this,t,x,y,...a);};
   window.pfPortraitPaint=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?paints.get(c)??[]:[];};
   window.pfPortraitStrokes=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?strokes.get(c)??[]:[];};
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const canvas=page.getByTestId('simulation-canvas');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.quantumRendered));
 const rects=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();const rect=e=>{const r=e.getBoundingClientRect();return {id:e.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};};return {width:b.width,height:b.height,left:b.left,top:b.top,view:JSON.parse(c.dataset.quantumView),texts:window.pfPortraitPaint(),strokes:window.pfPortraitStrokes(),overlays:[...document.querySelectorAll('[data-testid=right-control-panel],[data-testid=fullscreen-formula],[data-testid=fullscreen-title],[data-testid=fullscreen-controls],[data-testid=floating-scope-dock],[data-testid=stage-tool-dock]')].filter(e=>e.getClientRects().length).map(rect)};});
 const near=(a,b,tol=1)=>Math.abs(a-b)<=tol;
 const close=(a,b,tol=1e-8)=>assert.ok(near(a,b,tol),JSON.stringify({a,b,tol}));
 const physical=(m,s,layer,x,y)=>{
   const portrait=m.width<=500&&m.height>=1.25*m.width;
   const shift=!portrait?[0,0]:s.mode==='compton'?(layer==='apparatus'?[.60,1.65]:[-1.64,-1.65]):(layer==='apparatus'?[1.20,1.82]:[-1.21,-1.72]);
   const v=m.view,ppm=.24*Math.min(v.width,v.height)*v.scale;
   return {x:.45*v.width+v.offsetX+(x+shift[0])*ppm,y:.5*v.height+v.offsetY-(y+shift[1])*ppm};
 };
 const checkStroke=(m,a,b)=>assert.ok(m.strokes.some(s=>near(s.x1,a.x)&&near(s.y1,a.y)&&near(s.x2,b.x)&&near(s.y2,b.y)),JSON.stringify({missingStroke:{a,b}}));
 const hit=(a,b)=>a.l<b.r-1&&a.r>b.l+1&&a.u<b.b-1&&a.b>b.u+1;
 const angleRad=x=>x*Math.PI/180;
 const oracle=s=>{if(s.mode==='compton'){const delta=6.62607015e-34/(9.1093837015e-31*299792458)*1e9*(1-Math.cos(angleRad(s.scatterAngleDeg)));close(s.scatteredWavelengthNm,s.xrayWavelengthNm+delta,1e-10);}else{const E=6.62607015e-34*299792458/1.602176634e-19*1e9/s.wavelengthNm;close(s.photonEnergyEv,E,1e-9);}assert.equal(s.outerTime,0);};
 for(const preset of ids){
   const row={preset,mode,status:'HOLD',issues:[],captures:[],controls:[]};rows.push(row);
   try{
     await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
     await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='modern-photoelectric-compton');
     if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
     await selectPreset(page,preset,true);await settle();const initial=await read();oracle(initial);
     await page.getByTestId('btn-close-parameter-panel').click();await page.getByTestId('right-control-panel').waitFor({state:'detached'});await settle();assert.deepEqual(await read(),initial);
     const capture=async tag=>{
       await settle();const m=await rects(),s=await read(),name=preset+'--'+tag+'.png';oracle(s);const buf=await page.screenshot({path:out+'/'+name});
       row.captures.push({name,sha256:hash(buf),geometry:m,state:s});
       assert.ok(m.texts.length>10,'actual teaching glyphs');assert.ok(!m.overlays.some(o=>o.id==='right-control-panel'));
       const clip=m.texts.filter(t=>t.r-t.l>1&&t.b-t.u>1&&(t.l< -2||t.r>m.width+2||t.u< -2||t.b>m.height+2));
       assert.deepEqual(clip,[],'actual glyph clip');
       assert.deepEqual(m.texts.flatMap(t=>m.overlays.filter(o=>hit(t,o)).map(o=>({t:t.text,o:o.id}))),[],'host glyph occlusion');
       const a=(layer,x,y)=>physical(m,s,layer,x,y);
       if(s.mode==='photoelectric'){
         checkStroke(m,a('characteristic',.18,.26),a('characteristic',2.24,.26));
         checkStroke(m,a('characteristic',.18,-1.58),a('characteristic',2.24,-1.58));
         checkStroke(m,a('apparatus',-1.55,.72),a('apparatus',-1.55,.14));
         const caption=m.texts.find(t=>/有电子被收集|逸出但未收集|无入射光|未过阈 · 无逸出/.test(t.text));
         const upper=a('apparatus',-1.20,-.30).y,lower=a('apparatus',-1.20,-.62).y;
         assert.ok(caption&&caption.u>=upper+1&&caption.b<=lower-1,'actual caption outside electrodes and supply');
         const legend=m.texts.find(t=>/虚线[：同]/.test(t.text));
         if(legend)assert.ok(legend.b<=a('characteristic',.18,1.24).y-2,'actual legend clear of top plot grid');
         assert.ok(Math.abs(a('characteristic',2.24,.26).x-a('characteristic',.18,.26).x)>85,'actual chart width');
       }else{
         const theta=angleRad(s.scatterAngleDeg),L=.95*s.xrayWavelengthNm/s.scatteredWavelengthNm;
         checkStroke(m,a('apparatus',-1.75,0),a('apparatus',-.8,0));
         checkStroke(m,a('apparatus',-.8,0),a('apparatus',-.8+L*Math.cos(theta),L*Math.sin(theta)));
       }
       if(mode==='phone'){
         assert.ok(m.width<=500&&m.height>=1.25*m.width,'phone workbench and classroom must both use portrait panels');
         const upper=m.texts.find(t=>/真空光电管|康普顿散射 ·/.test(t.text)),lower=m.texts.find(t=>/I–U|光子与电子能量账本/.test(t.text));
         assert.ok(upper&&lower&&lower.u-upper.b>m.height*.15,'actual separated portrait panels');
       }
     };
     const theme=()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pf-bg').trim());
     const changeTheme=async()=>{const before=await theme(),menu=page.getByTestId('tools-menu');if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await menu.isVisible())await page.getByTestId('btn-tools-menu').click();await settle();assert.notEqual(await theme(),before);assert.deepEqual(await read(),initial);};
     const classroom=async tag=>{await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});await settle();assert.equal(await page.getByTestId('fullscreen-formula').getAttribute('data-layout'),'docked');assert.deepEqual(await read(),initial);await capture(tag);await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();};
     await capture('clean-a');await classroom('classroom-a');await changeTheme();await capture('clean-b');await classroom('classroom-b');await changeTheme();
     if(mode==='phone'){
       const drag=async (kind,target)=>{
         await settle();const m=await rects(),s=await read(),a=(layer,x,y)=>physical(m,s,layer,x,y);let start,end,key;
         if(kind==='voltage'){key='anodeVoltageV';start=a('characteristic',.18+(s.anodeVoltageV+7)/13*2.06,.26+s.currentMa/7.5*.98);end=a('characteristic',.18+(target+7)/13*2.06,.26+s.currentMa/7.5*.98);}
         else if(kind==='wavelength'){key='wavelengthNm';start=a('apparatus',-2.28,-.15+(750-s.wavelengthNm)/550*.80);end=a('apparatus',-2.28,-.15+(750-target)/550*.80);}
         else{key='scatterAngleDeg';const L=.95*s.xrayWavelengthNm/s.scatteredWavelengthNm,t=angleRad(s.scatterAngleDeg),u=angleRad(target);start=a('apparatus',-.8+L*Math.cos(t),L*Math.sin(t));end=a('apparatus',-.8+L*Math.cos(u),L*Math.sin(u));}
         await page.mouse.move(m.left+start.x,m.top+start.y);await page.mouse.down();await page.mouse.move(m.left+end.x,m.top+end.y);await page.mouse.up();
         await page.waitForFunction(({key,target})=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.quantumRendered)[key]-target)<.01,{key,target});
         const after=await read();oracle(after);row.controls.push({kind,target,after,start,end});
       };
       if(initial.mode==='photoelectric'){await drag('voltage',initial.anodeVoltageV===1.4?-2:1.4);await drag('voltage',initial.anodeVoltageV);await drag('wavelength',initial.wavelengthNm===450?550:450);await drag('wavelength',initial.wavelengthNm);}
       else{await drag('angle',initial.scatterAngleDeg===60?120:60);await drag('angle',initial.scatterAngleDeg);}
       assert.deepEqual(await read(),initial,'actual portrait input roundtrip restores all physical values');
     }
     row.status='PASS_SCOPED';
   }catch(e){row.issues.push({kind:'exception',message:String(e)});await page.screenshot({path:out+'/'+preset+'--HOLD.png'}).catch(()=>{});}
   fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,mode,rows,errors,external},null,2));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(rows.length,9);if(rows.some(r=>r.status==='HOLD'))process.exitCode=1;
}finally{await browser?.close();await new Promise(r=>server.close(r));}
