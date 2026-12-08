// U3 scoped actual geometry, raster captures and camera ownership.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const phase=process.env.PF_UI_PHASE,entry=process.env.PF_SHELL_EXPECTED_ENTRY,product=process.env.PF_UI_PRODUCT;
assert.ok(['baseline','candidate'].includes(phase)&&entry&&product);
const targets=['thermo-cycles-kinetic-md','wave-2d-ripple-fdtd','comp-relativity-quantum-tunneling'];
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>targets.includes(k.model));
assert.equal(keys.length,16);
const cases=keys.flatMap(k=>['chalkboard','projector'].map(theme=>({...k,theme,width:1024,height:571})));
for(const preset of ['rect-pv-thermo-cycle','kinetic-md-300-maxwell','fdtd-refraction-snell','tdse-sub-barrier-tunneling'])for(const theme of ['chalkboard','projector'])cases.push({...keys.find(k=>k.preset===preset),theme,width:1733,height:864});
const out=path.resolve('artifacts/ui-t03-composition-'+phase);fs.mkdirSync(out,{recursive:true});
const rows=[],errors=[],report={source:process.env.GITHUB_SHA,phase,entry,product,rows,errors};
const basePath=process.env.PF_UI_BASELINE_REPORT;
const baseline=basePath?JSON.parse(fs.readFileSync(basePath,'utf8')):null;
if(baseline){
 assert.equal(baseline.product,'2091781c5ee6c20dc0076f632a1adca9fb48c8b6');
 assert.equal(baseline.status,'PASS');assert.equal(baseline.rows.length,40);
}
const key=(c,mode)=>[c.model,c.preset,c.width,c.height,c.theme,mode].join('/');
const prior=new Map(baseline?.rows.flatMap(r=>r.states.map(s=>[key(r,s.mode),s.ppm]))??[]);
if(baseline)assert.equal(prior.size,80);

const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const c of cases){
  const row={...c,issues:[],errors:[],external:[],states:[]};rows.push(row);
  const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
   // Inspect real native Canvas text calls, without changing their arguments.
   await ctx.addInitScript(()=>{
    const original=CanvasRenderingContext2D.prototype.fillText,fill=CanvasRenderingContext2D.prototype.fillRect;const trace=new WeakMap();
    Object.defineProperty(window,'__pfTextTrace',{value:trace});
    // Discard historical labels at the host's actual full-frame background
    // paint; do not confuse labels from a previous model with current ink.
    CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
     if(this.canvas.dataset.testid==='simulation-canvas'&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)trace.delete(this.canvas);
     return fill.call(this,x,y,w,h);
    };
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...tail){
     if(this.canvas.dataset.testid==='simulation-canvas'){
      let map=trace.get(this.canvas);if(!map){map=new Map();trace.set(this.canvas,map);}
      const m=this.measureText(text);
      map.set(String(text),{text:String(text),x,y,font:this.font,left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});
      if(map.size>250)map.delete(map.keys().next().value);
     }
     return original.call(this,text,x,y,...tail);
    };
   });
   const p=await ctx.newPage();p.setDefaultTimeout(15000);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
   await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
   const gate=(ok,msg)=>{if(!ok)row.issues.push(msg);};
   const shot=async name=>{const file=[c.model,c.preset,c.width+'x'+c.height,c.theme,name].join('--')+'.png';const b=await p.screenshot({path:path.join(out,file)});return {file,sha256:sha(b)};};
   const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const canvas=p.getByTestId('simulation-canvas');
   const read=()=>canvas.evaluate((el,model)=>{
     const b=el.getBoundingClientRect(),box=e=>{if(!e||!e.checkVisibility({visibilityProperty:true}))return null;const r=e.getBoundingClientRect();return {left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top};};
     const ids=['right-control-panel','floating-scope-dock','stage-tool-dock','fullscreen-title','fullscreen-formula','fullscreen-controls'];
     const data=(key)=>el.dataset[key]?JSON.parse(el.dataset[key]):null;
     const view=data(model==='thermo-cycles-kinetic-md'?'thermalView':model==='wave-2d-ripple-fdtd'?'rippleView':'referenceLane');
     const physics=data(model==='thermo-cycles-kinetic-md'?'thermalRendered':model==='wave-2d-ripple-fdtd'?'rippleRendered':'relativityQuantumRendered');
     const labels=[...(window.__pfTextTrace.get(el)?.values()??[])];
     // Infer baseline thermal PPM from real authored title anchors. No screenshot
     // color segmentation or synthetic camera metadata; compare candidate too.
     let measuredPpm=null;
     if(model==='thermo-cycles-kinetic-md'&&physics){
      const find=s=>labels.find(l=>l.text.startsWith(s));
      if(physics.mode==='kinetic-md-box'){
       const a=find('二维硬盘'),z=find('实测速率分布');if(a&&z)measuredPpm=(z.x-a.x)/2.42;
      }else if(physics.cycle?.valid){
       const a=find(physics.mode==='cycle-carnot'?'卡诺循环':'矩形循环'),z=find('逐段热量');if(a&&z)measuredPpm=(z.x-a.x)/2.39;
      }else{
       const a=find('当前参数无有效热机循环'),z=find('请求温度');if(a&&z)measuredPpm=(z.y-a.y)/2.2;
      }
     }
     const ppm=view?.scale*.24*Math.min(view?.width,view?.height);
     let bounds=view?.bounds;
     if(bounds&&'minX'in bounds){const {minX,maxX,minY,maxY}=bounds,x=.45*view.width+view.offsetX,y=.5*view.height+view.offsetY;bounds={left:x+ppm*minX,right:x+ppm*maxX,top:y-ppm*maxY,bottom:y-ppm*minY};}
     return {canvas:{x:b.x,y:b.y,width:b.width,height:b.height},view,ppm:Number.isFinite(ppm)?ppm:measuredPpm,measuredPpm,bounds,physics,labels,obstacles:Object.fromEntries(ids.map(id=>[id,box(document.querySelector('[data-testid="'+id+'"]'))])),entry:[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s))};
   },c.model);
   const ready=()=>p.waitForFunction(m=>{const e=document.querySelector('[data-testid=simulation-canvas]');return !!e?.dataset[m==='thermo-cycles-kinetic-md'?'thermalRendered':m==='wave-2d-ripple-fdtd'?'rippleRendered':'relativityQuantumRendered'];},c.model);
   await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(c.model)+'&preset='+encodeURIComponent(c.preset),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,c.preset,true);
   gate(await p.getByTestId('preset-select').inputValue()===c.preset,'wrong preset');
   if(await p.locator('html').getAttribute('data-theme')!==c.theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,c.theme);}
   if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   for(const mode of ['studio','stage']){
    if(mode==='stage'){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});}
    await ready();await settle();const q=await read();const state={mode,...q,screenshot:await shot(mode)};row.states.push(state);
    gate(!!q.entry&&new URL(q.entry).pathname===entry,'served entry mismatch');
    gate(q.physics&&Number.isFinite(q.ppm)&&q.ppm>0,'no actual scale/physics evidence '+mode);
    if(baseline){
     const old=prior.get(key(c,mode));gate(Number.isFinite(old)&&old>0,'missing exact baseline PPM');
     state.baselinePpm=old;state.scaleRatio=q.ppm/old;
     gate(Number.isFinite(state.scaleRatio)&&state.scaleRatio>=.999,'unjustified linear scale loss '+mode+': '+state.scaleRatio);
    }

    if(phase==='candidate'&&c.model==='thermo-cycles-kinetic-md'){
     gate(q.view?.automatic===true,'thermal automatic fit not active');
     if(q.measuredPpm&&q.physics.cycle?.valid)gate(Math.abs(q.ppm-q.measuredPpm)<2,'actual text anchor spacing inconsistent with camera');
    }
    if(q.bounds){
     const b=q.bounds,cv=q.canvas;gate(b.left>=-1&&b.right<=cv.width+1&&b.top>=-1&&b.bottom<=cv.height+1,'scene outside actual canvas '+mode);
     // Some existing C03/W02 authored bounds are conservative. Check all
     // real overlays, not a nominal viewport. Candidate checks retain 1px tolerance.
     const overlap=(a,b)=>b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
     if(phase==='candidate'&&c.model==='thermo-cycles-kinetic-md'){
      for(const [id,r] of Object.entries(q.obstacles))gate(!overlap(b,r),'thermal scene overlaps '+id+' '+mode);
      gate(q.labels.length>5,'missing current-frame thermal labels');
      for(const label of q.labels){
       gate(label.left>=-1&&label.right<=cv.width+1&&label.top>=-1&&label.bottom<=cv.height+1,'thermal label clipped '+label.text);
       for(const [id,r] of Object.entries(q.obstacles))gate(!overlap(label,r),'thermal label overlaps '+id+' '+label.text);
      }
     }
     if(c.model==='wave-2d-ripple-fdtd'&&q.view?.safe){const s=q.view.safe;gate(b.left>=s.left-1&&b.right<=s.right+1&&b.top>=s.top-1&&b.bottom<=s.bottom+1,'W02 bounds escaped qualified safe lane');if(phase==='candidate'&&mode==='stage')gate(!overlap(b,q.obstacles['fullscreen-title'])&&!overlap(b,q.obstacles['fullscreen-controls']),'W02 intersects actual fullscreen chrome');}
    }
    if(c.width===1024&&c.theme==='chalkboard'&&['kinetic-md-300-maxwell','rect-pv-thermo-cycle','fdtd-refraction-snell','tdse-sub-barrier-tunneling'].includes(c.preset)){
     // Real wheel zoom away from overlays; manual view must not be reclaimed.
     const cv=q.canvas;const pt=q.bounds?{x:cv.x+(q.bounds.left+q.bounds.right)/2,y:cv.y+(q.bounds.top+q.bounds.bottom)/2}:{x:cv.x+cv.width*.35,y:cv.y+cv.height*.35};
     if(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName==='CANVAS',pt)){
      await p.mouse.move(pt.x,pt.y);await p.mouse.wheel(0,-120);await settle();let zoom=await read();state.manual={before:q.ppm,after:zoom.ppm};
      gate(Math.abs(zoom.ppm-q.ppm)>q.ppm*.02,'actual wheel did not change camera');
      const play=p.getByTestId(mode==='stage'?'fullscreen-controls':'topbar-transport').getByTestId('btn-play-pause');
      if(await play.isVisible()&&await play.isEnabled()){
       const getTime=o=>o.outerTime??o.t;
       const before=getTime(zoom.physics);await play.click();
       await p.waitForFunction(({model,before})=>{const e=document.querySelector('[data-testid=simulation-canvas]');const k=model==='thermo-cycles-kinetic-md'?'thermalRendered':model==='wave-2d-ripple-fdtd'?'rippleRendered':'relativityQuantumRendered';const q=JSON.parse(e?.dataset[k]??'{}');return (q.outerTime??q.t)>before+.01;},{model:c.model,before});
       await play.click();await settle();const advanced=await read();
       state.manual.run={before,after:getTime(advanced.physics),ppm:advanced.ppm};
       gate(getTime(advanced.physics)>before,'physics did not advance');
       gate(Math.abs(advanced.ppm-zoom.ppm)<1e-5,'manual camera reclaimed during actual play/pause');
       if(zoom.view&&advanced.view)gate(Math.abs(advanced.view.offsetX-zoom.view.offsetX)<1e-5&&Math.abs(advanced.view.offsetY-zoom.view.offsetY)<1e-5,'manual pan reclaimed');
      }
      const reset=p.getByTestId('btn-reset-view');if(await reset.isVisible()){await reset.click();await settle();const restored=await read();state.manual.restored=restored.ppm;gate(Math.abs(restored.ppm-q.ppm)<1,'reset did not restore initial fit');}
      if(mode==='studio'){await selectPreset(p,c.preset,true);await ready();await settle();}
     }
    }
    if(baseline&&c.width===1024&&c.theme==='chalkboard'&&['kinetic-md-300-maxwell','fdtd-refraction-snell','tdse-sub-barrier-tunneling'].includes(c.preset)){
     gate(!!state.manual?.run,'required actual playback ownership case did not execute '+mode);
    }
    if(phase==='candidate'&&c.preset==='carnot-ideal-cycle'&&c.width===1024&&c.theme==='chalkboard'&&mode==='studio'){
     const cv=q.canvas,v=q.view,ppm=q.ppm,point=(x,y)=>({x:cv.x+.45*v.width+v.offsetX+x*ppm,y:cv.y+.5*v.height+v.offsetY-y*ppm});
     const railStart=point(-1.85,-1.66),railEnd=point(-.25,-1.66),from=point(-1.85+(q.physics.tHotK-400)/500*1.6,-1.66),to=point(-1.85+(650-400)/500*1.6,-1.66);
     for(const pt of [railStart,railEnd,from,to])gate(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName==='CANVAS',pt),'Carnot temperature rail obstructed');
     await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:8});await p.mouse.up();
     await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered??'{}').tHotK===650);
     const changed=await read();state.carnotDrag={from,to,before:q.physics.tHotK,after:changed.physics.tHotK,scale:changed.ppm};
     gate(Math.abs(changed.ppm-q.ppm)<1e-5,'Carnot camera changed during parameter drag');
     await selectPreset(p,c.preset,true);await ready();await settle();
    }
   }
  }catch(e){row.errors.push(String(e));}
  finally{await ctx.close();}
  console.log(c.model,c.preset,c.width,c.theme,row.states.map(s=>[s.mode,s.ppm]),row.issues,row.errors);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }
}catch(e){errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=errors.length||rows.length!==cases.length||rows.some(r=>r.issues.length||r.errors.length||r.external.length||r.states.length!==2)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
