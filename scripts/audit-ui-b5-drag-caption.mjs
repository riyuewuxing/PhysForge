// B5 actual mouse drag and caption readability; preserves existing paired idle/hover gates against the qualified product.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const phase='candidate',source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
const shard=Number(process.env.PF_B5_SHARD??0);
assert.ok(['baseline','candidate'].includes(phase)&&source&&product&&entry&&[0,1].includes(shard));
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>k.model==='builder-custom-ode-lab');
assert.equal(keys.length,4);
const cases=keys.filter((_,i)=>i%2===shard).flatMap(k=>[[1024,571],[1733,864],[3840,2160]].flatMap(([width,height])=>['chalkboard','projector'].flatMap(theme=>['studio','stage'].map(mode=>({...k,width,height,theme,mode})))));
const out=path.resolve('artifacts/ui-b5-drag-'+shard);fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={phase,source,product,entry,shard,scope:'B5_ACTUAL_DRAG_HELD_RELEASE_AND_PAIRED_IDLE_HOVER',rows:[],errors:[]};
const old=JSON.parse(fs.readFileSync('artifacts/ui-b5-handle-caption-candidate-'+shard+'/report.json'));
assert.equal(old.product,'02c52b3bbd9e6b4758d4dae01e6620880e52532e');assert.equal(old.source,'c378e3381e5d7cc355694cf72ebc1079c81c5af3');assert.equal(old.status,'PASS');
const key=r=>[r.preset,r.width,r.height,r.theme].join('/');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{for(const c of cases){
 const row={...c,issues:[],errors:[],external:[],states:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(()=>{
   // Observe actual paint calls. Reset only when the simulation background is
   // filled, so repeated frames do not create false duplicate label collisions.
   const frames=new WeakMap();window.__pfB5Frames=frames;
   const proto=CanvasRenderingContext2D.prototype,fillRect=proto.fillRect,fillText=proto.fillText,arc=proto.arc;
   const arcs=new WeakMap();window.__pfB5Arcs=arcs;
   proto.fillRect=function(x,y,w,h){
    if(this.canvas?.getAttribute('data-testid')==='simulation-canvas'){
     const t=this.getTransform();
     if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1){frames.set(this.canvas,[]);arcs.set(this.canvas,[]);}
    }
    return fillRect.apply(this,arguments);
   };
   proto.arc=function(x,y,r,start,end,ccw){
    if(arcs.has(this.canvas))arcs.get(this.canvas).push({x,y,r,start,end,ccw:!!ccw});
    return arc.apply(this,arguments);
   };
   proto.fillText=function(text,x,y,maxWidth){
    const frame=frames.get(this.canvas),s=String(text);
    // The model's own tick font, axis titles, center and live state badge.
    const host=/^bold [0-9.]+px sans-serif$/.test(this.font)&&/^(初始相点|初始半径|初始角相点)$/.test(s);
    if(frame&&(host||/ui-monospace/.test(this.font)||(/system-ui/.test(this.font)&&/^(x \(m\)|v \(m\/s\)|y \(m\)|θ \(rad\)|ω \(rad\/s\))( · 独立刻度)?$/.test(s)))){
     const m=this.measureText(s),t=this.getTransform(),r=this.canvas.getBoundingClientRect(),sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
     const pts=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+r.left,y:(t.b*a+t.d*b+t.f)*sy+r.top}));
     const fontPx=Number(this.font.match(/([0-9.]+)px/)?.[1]??0)*Math.hypot(t.c*sx,t.d*sy);
     frame.push({text:s,font:this.font,fontPx,role:host?'host':/ui-monospace/.test(this.font)?'tick':'axis',box:{left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))},maxWidth:maxWidth??null});
    }
    return fillText.apply(this,arguments);
   };
  });
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
  await p.goto(origin+'/PhysForge/?model='+c.model+'&preset='+c.preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
  await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,c.preset,true);assert.equal(await p.getByTestId('preset-select').inputValue(),c.preset);
  if(await p.locator('html').getAttribute('data-theme')!==c.theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,c.theme);}
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));assert.equal(new URL(actual).pathname,entry);
  for(const mode of [c.mode]){
   if(mode==='stage'){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});}
   await p.mouse.move(1,1);
   await p.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?.dataset.odeView&&(window.__pfB5Frames.get(c)?.filter(r=>r.role==='axis').length??0)>=2;});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   for(const interaction of ['idle','hover','held','released']){
   if(interaction==='hover'){
     const idle=row.states.at(-1),v=idle.view,f=idle.physics,cv=idle.canvas,ppm=.24*Math.min(v.width,v.height)*v.scale;
     const x=cv.left+(.45*v.width+v.offsetX+(f.x??f.theta)*ppm)*cv.width/v.width;
     const y=cv.top+(.5*v.height+v.offsetY-(c.preset==='kepler-elliptical-orbit'?0:(f.v??f.omega)/v.ordinateScale)*ppm)*cv.height/v.height;
     row.hoverTarget={x,y};await p.mouse.move(x,y);
     await p.waitForFunction(({phase})=>{const c=document.querySelector('[data-testid=simulation-canvas]'),v=JSON.parse(c?.dataset.odeView??'{}'),scale=Math.min(v.width/1024,v.height/571),font=phase==='candidate'&&scale>1.15?Math.round(12*scale):12;return window.__pfB5Frames.get(c)?.some(l=>l.role==='host'&&Math.abs(l.fontPx-font)<=.1);},{phase});
     await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   }
   if(interaction==='held'){
    const prior=row.states.at(-1),v=prior.view,f=prior.physics,cv=prior.canvas,ppm=.24*Math.min(v.width,v.height)*v.scale,orbit=c.preset==='kepler-elliptical-orbit';
    const pos=Math.round(((f.x??f.theta)-.3)*10)/10,vel=orbit?f.vy:.4;
    const target={x:cv.left+(.45*v.width+v.offsetX+pos*ppm)*cv.width/v.width,y:cv.top+(.5*v.height+v.offsetY-(orbit?0:vel/v.ordinateScale)*ppm)*cv.height/v.height};
    row.drag={from:row.hoverTarget,to:target,pos,vel,orbit};
    const cursor=await p.getByTestId('simulation-canvas').evaluate(e=>e.style.cursor);assert.equal(cursor,'pointer','actual hover must pick the handle');
    await p.mouse.down();await p.mouse.move(target.x,target.y);
    await p.waitForFunction(({pos,vel,orbit})=>{const f=JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.odeRendered??'{}');return f.t===0&&Math.abs((f.x??f.theta)-pos)<1e-8&&Math.abs((orbit?f.vy:(f.v??f.omega))-vel)<1e-8;},row.drag);
    assert.equal(await p.getByTestId('simulation-canvas').evaluate(e=>e.style.cursor),'grabbing');
    await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   }
   if(interaction==='released'){
    await p.mouse.up();await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   }
   const state={mode,interaction,...await p.evaluate(()=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]'),r=canvas.getBoundingClientRect();
    const box=n=>{if(!n||!n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;const q=n.getBoundingClientRect();return q.width>0&&q.height>0?{left:q.left,right:q.right,top:q.top,bottom:q.bottom}:null;};
    const obstacles=Object.fromEntries(['left-catalog-rail','right-control-panel','topbar-transport','stage-tool-dock','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls'].map(id=>[id,box(document.querySelector('[data-testid="'+id+'"]'))]).filter(([,v])=>v));
    return {canvas:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height},view:JSON.parse(canvas.dataset.odeView),physics:JSON.parse(canvas.dataset.referenceLane).physics,labels:[...window.__pfB5Frames.get(canvas)],arcs:[...window.__pfB5Arcs.get(canvas)],obstacles};
   }),issues:[]};row.states.push(state);
   const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
   const l=state.labels,ids=l.map((q,i)=>q.role+':'+q.text+'#'+l.slice(0,i).filter(x=>x.role===q.role&&x.text===q.text).length);
   state.defects=[];
   for(let i=0;i<l.length;i++){
    const b=l[i].box,cv=state.canvas;
    if(b.left<cv.left-1||b.right>cv.right+1||b.top<cv.top-1||b.bottom>cv.bottom+1)state.defects.push('edge:'+ids[i]);
    for(const [id,q] of Object.entries(state.obstacles))if(intersects(b,q))state.defects.push('host:'+id+':'+ids[i]);
    for(let j=0;j<i;j++)if(intersects(b,l[j].box))state.defects.push('pair:'+ids[j]+':'+ids[i]);
   }
   const gate=(ok,msg)=>{if(!ok)state.issues.push(msg);};
   gate(l.filter(q=>q.role==='axis').length===2,'expected both actual axis labels');
   gate(l.filter(q=>q.role==='host').length===1,'expected actual initial phase caption');
   gate(l.some(q=>q.role==='tick'&&(/^(x=|θ=|\()/.test(q.text))),'missing state readout');
   const scale=Math.min(state.view.width/1024,state.view.height/571);
   const expectedFont=Math.round((interaction==='idle'?11:12)*(scale>1.15?scale:1));
   gate(l.filter(q=>q.role==='host').every(q=>Math.abs(q.fontPx-expectedFont)<=.1),'host caption not scaled to expected '+expectedFont);
   if(interaction==='idle'||interaction==='hover'){
    const prior=old.rows.find(r=>key(r)===key(c))?.states.find(s=>s.mode===mode&&s.interaction===interaction);assert.ok(prior);
    gate(JSON.stringify(state.view)===JSON.stringify(prior.view),'camera/world mapping changed');
    gate(JSON.stringify(state.physics)===JSON.stringify(prior.physics),'initial physics changed');
    gate(JSON.stringify(state.arcs)===JSON.stringify(prior.arcs),'actual arc/handle radius or position changed');
    gate(JSON.stringify(l.map(q=>q.role+':'+q.text).sort())===JSON.stringify(prior.labels.map(q=>q.role+':'+q.text).sort()),'label identities/count changed');
    for(const q of l.filter(q=>q.role!=='host')){
      const p=prior.labels.find(x=>x.role===q.role&&x.text===q.text);gate(!!p&&Math.abs(q.fontPx-p.fontPx)<=.1,'model font changed '+q.text);
    }
    for(const d of state.defects)gate(prior.defects.includes(d),'new ink collision '+d);
   }
   gate(state.defects.length===0,'absolute caption/model ink defects '+state.defects.join('; '));
   if(interaction==='held'||interaction==='released'){
    const f=state.physics;gate(f.solverValid===1&&Math.abs((f.x??f.theta)-row.drag.pos)<1e-8&&Math.abs((row.drag.orbit?f.vy:(f.v??f.omega))-row.drag.vel)<1e-8,'dragged physical initial state not preserved');
   }
   const file=[c.preset,c.width+'x'+c.height,c.theme,mode,interaction].join('--')+'.png',png=await p.screenshot({path:path.join(out,file)});state.screenshot={file,sha256:sha(png)};
   }
  }
 }catch(e){row.errors.push(String(e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.preset,c.width,c.theme,row.states.map(s=>({mode:s.mode,fonts:[...new Set(s.labels.map(l=>l.fontPx))],defects:s.defects,issues:s.issues})),row.errors);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.errors.length||r.external.length||r.states.length!==4||r.states.some(s=>s.issues.length))?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
