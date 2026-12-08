// X01 measured host-caption gate: actual idle and hover ink, unchanged physical view and marker geometry.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const phase=process.env.PF_UI_PHASE,source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
const shard=Number(process.env.PF_TYPOGRAPHY_SHARD??0);
assert.ok(['baseline','candidate'].includes(phase)&&source&&product&&entry&&[0,1].includes(shard));
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>k.model==='exp-mechanics-error-lab');
assert.equal(keys.length,4);
const cases=keys.filter((_,i)=>i%2===shard).flatMap(k=>[[1024,571],[1733,864],[3840,2160]].flatMap(([width,height])=>['chalkboard','projector'].map(theme=>({...k,width,height,theme}))));
const out=path.resolve('artifacts/ui-x01-handle-caption-'+phase+'-'+shard);fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={phase,source,product,entry,shard,scope:'X01_ACTUAL_IDLE_HOVER_CAPTION_AND_UNCHANGED_MARKER',rows:[],errors:[]};
const old=phase==='candidate'?JSON.parse(fs.readFileSync('artifacts/ui-x01-handle-caption-baseline-'+shard+'/report.json')):null;
if(old){assert.equal(old.product,'ffc84abeeafbd1623c1c70884267b081a4207fb5');assert.equal(old.status,'PASS');}
const key=r=>[r.preset,r.width,r.height,r.theme].join('/');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{for(const c of cases){
 const row={...c,issues:[],errors:[],external:[],states:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(()=>{
   // Observe actual paint calls. Reset only when the simulation background is
   // filled, so repeated frames do not create false duplicate label collisions.
   const frames=new WeakMap(),arcs=new WeakMap();window.__pfTypographyFrames=frames;window.__pfCaptionArcs=arcs;
   const proto=CanvasRenderingContext2D.prototype,fillRect=proto.fillRect,fillText=proto.fillText,arc=proto.arc;
   proto.fillRect=function(x,y,w,h){
    if(this.canvas?.getAttribute('data-testid')==='simulation-canvas'){
     const t=this.getTransform();
     if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1){frames.set(this.canvas,[]);arcs.set(this.canvas,[]);}
    }
    return fillRect.apply(this,arguments);
   };
   proto.arc=function(x,y,r,start,end,ccw){if(arcs.has(this.canvas))arcs.get(this.canvas).push({x,y,r,start,end,ccw:!!ccw});return arc.apply(this,arguments);};
   proto.fillText=function(text,x,y,maxWidth){
    const frame=frames.get(this.canvas),s=String(text);
    const model=document.querySelector('[data-testid=app-shell]')?.dataset.modelId;
    const role=model==='exp-mechanics-error-lab'&&/^(?:bold )?[0-9.]+px ui-sans-serif, system-ui$/.test(this.font)?'model':/^bold [0-9.]+px sans-serif$/.test(this.font)?'host':null;
    if(frame&&role){
     const m=this.measureText(s),t=this.getTransform(),r=this.canvas.getBoundingClientRect(),sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
     const pts=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+r.left,y:(t.b*a+t.d*b+t.f)*sy+r.top}));
     const fontPx=Number(this.font.match(/([0-9.]+)px/)?.[1]??0)*Math.hypot(t.c*sx,t.d*sy);
     frame.push({text:s,font:this.font,fontPx,role,box:{left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))},maxWidth:maxWidth??null});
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
  for(const mode of ['studio','stage']){
   if(mode==='stage'){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});}
   await p.mouse.move(1,1);
   await p.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return c?.dataset.mechanicsErrorRendered&&(window.__pfTypographyFrames.get(c)?.filter(r=>r.role==='model').length??0)>=3;});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   for(const interaction of ['idle','hover']){
   if(interaction==='hover'){
    const target=await p.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect(),f=JSON.parse(c.dataset.mechanicsErrorRendered),[a,b]=f.screenBounds;return {x:r.left+a.x+(f.zeroX+1.75)*(b.x-a.x)/3.5,y:r.top+a.y+(1.34-1.20)*(b.y-a.y)/2.44};});
    await p.mouse.move(target.x,target.y);
    await p.waitForFunction(({phase})=>{const c=document.querySelector('[data-testid=simulation-canvas]'),v=c.getBoundingClientRect(),scale=Math.min(v.width/1024,v.height/571),expected=Math.round(12*(phase==='candidate'&&scale>1.15?scale:1));return window.__pfTypographyFrames.get(c)?.some(l=>l.role==='host'&&Math.abs(l.fontPx-expected)<=.1);},{phase});
    await p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   }
   const state={mode,interaction,...await p.evaluate(()=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]'),r=canvas.getBoundingClientRect();
    const box=n=>{if(!n||!n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;const q=n.getBoundingClientRect();return q.width>0&&q.height>0?{left:q.left,right:q.right,top:q.top,bottom:q.bottom}:null;};
    const obstacles=Object.fromEntries(['left-catalog-rail','right-control-panel','topbar-transport','stage-tool-dock','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls'].map(id=>[id,box(document.querySelector('[data-testid="'+id+'"]'))]).filter(([,v])=>v));
    return {canvas:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height},view:{width:r.width,height:r.height,screenBounds:JSON.parse(canvas.dataset.mechanicsErrorRendered).screenBounds},physics:JSON.parse(canvas.dataset.mechanicsErrorRendered),labels:[...window.__pfTypographyFrames.get(canvas)],arcs:[...window.__pfCaptionArcs.get(canvas)],handles:[{label:'零点 '+JSON.parse(canvas.dataset.mechanicsErrorRendered).offset.toFixed(1)+'cm',x:JSON.parse(canvas.dataset.mechanicsErrorRendered).zeroX,y:1.20}],obstacles};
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
   gate(l.filter(q=>q.role==='model').length>=3,'missing actual model labels');
   const scale=Math.min(state.view.width/1024,state.view.height/571),expected=Math.round((interaction==='hover'?12:11)*(phase==='candidate'&&scale>1.15?scale:1));
   const host=l.filter(q=>q.role==='host');gate(host.length===1&&host[0].text===state.handles[0]?.label,'missing or changed actual control caption');gate(host.every(q=>Math.abs(q.fontPx-expected)<=.1),'incorrect actual caption font '+expected);
   if(old){
    // The calibrated paper occupies exactly x=-1.75..1.75, y=.88..1.34.
    // The actual render's readback supplies both projected endpoints.
    const [a,b]=state.view.screenBounds,cv=state.canvas;
    const paper={left:cv.left+a.x,right:cv.left+b.x,top:cv.top+a.y,bottom:cv.top+a.y+(.46/2.44)*(b.y-a.y)};
    state.paper=paper;
    gate(host.every(q=>!intersects(q.box,paper)),'host caption overlaps actual calibrated paper');
    const prior=old.rows.find(r=>key(r)===key(c))?.states.find(s=>s.mode===mode&&s.interaction===interaction);assert.ok(prior);
    gate(JSON.stringify(state.view)===JSON.stringify(prior.view),'camera/world mapping changed');
    gate(JSON.stringify(state.physics)===JSON.stringify(prior.physics),'initial physics changed');
    gate(JSON.stringify(l.map(q=>q.role+':'+q.text).sort())===JSON.stringify(prior.labels.map(q=>q.role+':'+q.text).sort()),'label identities/count changed');
    gate(JSON.stringify(state.arcs)===JSON.stringify(prior.arcs),'actual marker/arc geometry changed');
    gate(JSON.stringify(state.handles)===JSON.stringify(prior.handles),'physical handle anchor changed');
    for(const q of l){
     const previous=prior.labels.find(x=>x.role===q.role&&x.text===q.text);gate(!!previous,'missing prior label '+q.text);
     if(!previous)continue;
     if(q.role==='model')gate(Math.abs(q.fontPx-previous.fontPx)<=.1,'model label font changed '+q.text);
    }
    for(const d of state.defects)gate(prior.defects.includes(d),'new ink collision '+d);
    gate(state.defects.length===0,'absolute measured ink defects '+state.defects.join('; '));
   }
   const file=[c.preset,c.width+'x'+c.height,c.theme,mode,interaction].join('--')+'.png',png=await p.screenshot({path:path.join(out,file)});state.screenshot={file,sha256:sha(png)};
   }
  }
 }catch(e){row.errors.push(String(e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.preset,c.width,c.theme,row.states.map(s=>({mode:s.mode,fonts:[...new Set(s.labels.map(l=>l.fontPx))],defects:s.defects,issues:s.issues})),row.errors);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.errors.length||r.external.length||r.states.length!==4||r.states.some(s=>s.issues.length))?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
