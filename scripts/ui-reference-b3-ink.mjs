import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out='artifacts/requalification-t02/b3-reference';
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const report={source,build,rows:[],errors:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer();
let browser;
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+': '+a+' vs '+b);
try{
 browser=await launchBrowser();
 for(const [w,h,dpr,theme] of [[1024,571,1,'chalkboard'],[1920,1080,1,'chalkboard'],[3840,2160,1,'chalkboard'],[1024,571,2,'chalkboard'],[1920,1080,1,'projector'],[390,844,1,'chalkboard']]){
  const c=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(12000);
  const row={w,h,dpr,theme,frames:[],errors:[]};report.rows.push(row);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.errors.push('external '+r.url());});
  await p.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,arc=proto.arc,stroke=proto.stroke,begin=proto.beginPath,text=proto.fillText;
   const shapes=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
   proto.beginPath=function(...a){if(active(this))shapes.delete(this);return begin.apply(this,a)};
   proto.arc=function(x,y,r,a,b,...rest){if(active(this))shapes.set(this,{x,y,r,a,b});return arc.call(this,x,y,r,a,b,...rest)};
   proto.stroke=function(...args){
    const s=shapes.get(this);
    if(active(this)&&s&&Math.abs(s.b-s.a-2*Math.PI)<1e-6&&['#fcd58b','#92400e'].includes(this.strokeStyle)){
     window.__b3ReferenceInk={ring:{...s,line:this.lineWidth,blur:this.shadowBlur,dpr:this.getTransform().a},labels:[]};
    }
    return stroke.apply(this,args);
   };
   proto.fillText=function(t,x,y,...rest){
    if(active(this)&&window.__b3ReferenceInk&&/^(介质 |θ[₁₂]|入射光|反射光|全反射光|折射光)/.test(t)){
     const m=this.measureText(t);
     window.__b3ReferenceInk.labels.push({t,x,y,font:this.font,left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});
    }
    return text.call(this,t,x,y,...rest);
   };
  });
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  try{
   await p.goto(origin+'/PhysForge/?model=builder-optics-ray',{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-optics-ray');
   const portrait=w<1000;
   if(portrait){
    const picker=p.getByTestId('preset-select');
    if(!await picker.isVisible()){
     await p.getByTestId('btn-tools-menu').click();
     await p.getByTestId('btn-tools-parameter-panel').click();
    }
    await picker.waitFor({state:'visible'});
    // Exercise the real compact preset menu, not an injected store update.
    await selectPreset(p,'parallel-glass-slab');
    await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b3Rendered||'null')?.mode==='parallel-slab');
    await selectPreset(p,'tir-water-air');
    assert.equal(await picker.inputValue(),'tir-water-air');
    await p.getByTestId('btn-close-parameter-panel').click();
    await picker.waitFor({state:'detached'});
   }else await selectPreset(p,'tir-water-air',true);
   if(theme==='projector'&&await p.locator('html').getAttribute('data-theme')!==theme){
    await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();
    await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   }
   const capture=async(mode,angle)=>{
    await settle();
    await p.waitForFunction(a=>{const e=document.querySelector('[data-testid="simulation-canvas"]');return e?.dataset.b3Rendered&&JSON.parse(e.dataset.b3Rendered).incidentAngleDeg===a&&window.__b3ReferenceInk?.labels.length>=3},angle);
    const s=await p.evaluate(()=>{
     const e=document.querySelector('[data-testid="simulation-canvas"]');
     return {state:JSON.parse(e.dataset.b3Rendered),view:JSON.parse(e.dataset.b3View),ink:window.__b3ReferenceInk,canvas:{w:e.width,h:e.height},actualDpr:devicePixelRatio};
    });
    const lane=mode==='studio'?(s.view.usableWidth??s.view.width):s.view.width;
    const beam=Math.max(.76,Math.min(s.view.width,s.view.height,lane)/650),font=Math.round(17*Math.max(.82,beam));
    near(s.ink.ring.r,10*beam,.01,'actual CSS ring radius');
    near(s.ink.ring.line,2.5*beam,.01,'actual CSS ring stroke');
    near(s.ink.ring.blur,theme==='projector'?0:13*beam*s.ink.ring.dpr,.01,'actual backing-pixel glow');
    assert.ok(s.ink.labels.some(l=>l.t.startsWith('介质 1'))&&s.ink.labels.some(l=>l.t.startsWith('介质 2')));
    for(const l of s.ink.labels){
     near(Number(l.font.match(/([\d.]+)px/)?.[1]),font,.01,'actual text font');
     assert.ok(l.left>=-1&&l.right<=lane+1&&l.top>=-1&&l.bottom<=s.view.height+1,'text outside visible lane: '+JSON.stringify(l));
     if(/^(介质 1|θ₁|入射光|反射光|全反射光)/.test(l.t))assert.ok(l.bottom<s.ink.ring.y+1,'upper label crosses interface');
     if(/^(介质 2|θ₂|折射光)/.test(l.t))assert.ok(l.top>s.ink.ring.y-1,'lower label crosses interface');
    }
    if(angle===35){
     near(1.5*Math.sin(angle*Math.PI/180),Math.sin(s.state.refractedAngleDeg*Math.PI/180),1e-6,'Snell');
     near(s.state.interfaceReflectance+s.state.interfaceTransmittance,1,1e-8,'power');
    }else{
     near(s.state.interfaceTransmittance,0,1e-9,'TIR');
     assert.ok(!s.ink.labels.some(l=>l.t==='折射光'),'no fictitious transmitted beam');
    }
    const file=w+'x'+h+'-dpr'+dpr+'-'+theme+'-'+mode+'-'+angle+'.png';
    const bytes=await p.screenshot({path:out+'/'+file,timeout:20000});
    row.frames.push({mode,angle,file,sha256:hash(bytes),...s});
   };
   await capture('studio',35);
   await p.getByTestId('btn-fullscreen-speech').click();
   await p.getByTestId('fullscreen-controls').waitFor();
   await capture('direct',35);
   await p.getByTestId('btn-exit-fullscreen-speech').click();
   if(portrait){
    await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-tools-parameter-panel').click();
   }
   const slider=p.getByTestId('param-slider-incidentAngleDeg');
   if(!await slider.isVisible())await p.locator('details').filter({has:slider}).locator('summary').click();
   await slider.fill('50');
   if(portrait)await p.getByTestId('btn-close-parameter-panel').click();
   await capture('studio',50);
   assert.deepEqual(row.errors,[]);
  }catch(e){row.errors.push(String(e.stack||e));try{await p.screenshot({path:out+'/'+w+'-'+h+'-'+dpr+'-'+theme+'-HOLD.png'})}catch{}}
  finally{await c.close();fs.writeFileSync(out+'/ink-report.json',JSON.stringify(report,null,2));console.log('B3_INK',JSON.stringify({w,h,dpr,theme,frames:row.frames.map(f=>({mode:f.mode,angle:f.angle,r:f.ink.ring.r,font:f.ink.labels[0]?.font,view:f.view})),errors:row.errors}));}
 }
 assert.equal(report.rows.length,6);assert.equal(report.rows.reduce((n,r)=>n+r.frames.length,0),18);
 assert.ok(report.rows.every(r=>!r.errors.length),JSON.stringify(report.rows.map(r=>r.errors)));
}finally{fs.writeFileSync(out+'/ink-report.json',JSON.stringify(report,null,2));await browser?.close();await new Promise(r=>server.close(r));}
