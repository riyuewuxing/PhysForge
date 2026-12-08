// N02/C02/S04 actual rendered ink during playback, pause and reset, including native file://. Observational only: no parameter/gesture/physics changes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const host=process.env.PF_DYNAMIC_HOST,source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.ok(['web','offline'].includes(host)&&source&&product);
const model=process.env.PF_DYNAMIC_MODEL;
const models=['modern-rutherford-bohr','comp-chaos-normal-coriolis','stse-gravity-assist-rendezvous'];
assert.ok(models.includes(model));
const datasetKey={ 'modern-rutherford-bohr':'atomicRendered','comp-chaos-normal-coriolis':'advancedMechanicsRendered','stse-gravity-assist-rendezvous':'orbitCompareRendered'}[model];
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>k.model===model);
assert.equal(keys.length,3);
const shard=Number(process.env.PF_DYNAMIC_SHARD??0);assert.ok([0,1].includes(shard));
const sizes=host==='web'?[[1024,571],[3840,2160],[390,844]]:[[1024,800],[3840,2160],[390,844]];
const cases=keys.flatMap(k=>sizes.flatMap(([width,height])=>['chalkboard','projector'].map(theme=>({...k,width,height,theme}))));
const out=path.resolve('artifacts/ui-dynamic-'+model+'-'+host+'-'+shard);fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source,product,model,host,entry,shard,scope:'ACTUAL_MODEL_LIVE_AND_RESET_INK',rows:[],errors:[]};
let server,origin,html;
if(host==='offline'){
 html=path.join(out,'model.html');
 if(process.env.PF_DYNAMIC_HTML){const bytes=fs.readFileSync(process.env.PF_DYNAMIC_HTML);assert.equal(sha(bytes),process.env.PF_DYNAMIC_HTML_SHA256);fs.writeFileSync(html,bytes);}
 else{
  const built=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',keys[0].preset,'--out',html],{encoding:'utf8',timeout:120000});
  assert.equal(built.status,0,built.stderr||built.error?.message||built.stdout);
 }
 const bytes=fs.readFileSync(html);
 report.html={file:'model.html',bytes:bytes.length,sha256:sha(bytes)};
}else({server,origin}=await startDistServer());
const browser=await launchBrowser(),canvasId=host==='web'?'simulation-canvas':'sf-canvas';
const elapsed=q=>q.outerTime??q.t;
const stable=q=>{const {bounds,readoutLane,screenBounds,...v}=q;return v;};
try{for(const c of cases){
 const staticAnalytic=model==='modern-rutherford-bohr'&&c.preset.startsWith('bohr-');
 const times=model==='stse-gravity-assist-rendezvous'?[.12,.8,1.5,2.2]:[.12];
 const row={...c,timeSemantics:staticAnalytic?'static-analytic':'evolving',expectedStates:(host==='web'?2:1)*(staticAnalytic?2:times.length+3),issues:[],errors:[],external:[],states:[]};report.rows.push(row);
 const ctx=await browser.newContext({offline:host==='offline',viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(({model})=>{
   const frames=new WeakMap();window.__pfDynamicFrames=frames;
   const proto=CanvasRenderingContext2D.prototype,fillRect=proto.fillRect,fillText=proto.fillText;
   proto.fillRect=function(x,y,w,h){
    if(['simulation-canvas','sf-canvas'].includes(this.canvas?.getAttribute('data-testid'))){
      const t=this.getTransform();
      if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1)frames.set(this.canvas,[]);
    }
    return fillRect.apply(this,arguments);
   };
   proto.fillText=function(text,x,y,maxWidth){
    const frame=frames.get(this.canvas),s=String(text);
    const role=model==='modern-rutherford-bohr'&&/^[0-9.]+px sans-serif$/.test(this.font)?'model':model==='comp-chaos-normal-coriolis'&&/^500 [0-9.]+px system-ui, sans-serif$/.test(this.font)?'model':model==='stse-gravity-assist-rendezvous'&&/^(?:600 )?[0-9.]+px (?:system-ui, "Noto Sans CJK SC", sans-serif|ui-sans-serif, system-ui)$/.test(this.font)?'model':/^bold [0-9.]+px sans-serif$/.test(this.font)?'handle':null;
    if(frame&&role){
     const m=this.measureText(s),t=this.getTransform(),r=this.canvas.getBoundingClientRect(),sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
     const pts=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+r.left,y:(t.b*a+t.d*b+t.f)*sy+r.top}));
     frame.push({text:s,role,font:this.font,box:{left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))}});
    }
    return fillText.apply(this,arguments);
   };
  },{model});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(host==='offline'||new URL(r.url()).origin!==new URL(origin).origin))row.external.push(r.url());});
  if(host==='web')await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin)return r.abort();return r.continue();});
  if(host==='web'){
   await p.goto(origin+'/PhysForge/?model='+model+'&preset='+c.preset,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   if(!await p.getByTestId('preset-select').isVisible()){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();}
   await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,c.preset,true);assert.equal(await p.getByTestId('preset-select').inputValue(),c.preset);
   if(await p.locator('html').getAttribute('data-theme')!==c.theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,c.theme);}
   if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   if(c.width<500&&await p.getByTestId('right-control-panel').isVisible()){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();}
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));assert.equal(new URL(actual).pathname,entry);
  }else{
   await p.goto(pathToFileURL(html).href);await p.getByTestId('singlefile-shell').waitFor();assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
   const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
   const selectId=model==='modern-rutherford-bohr'?'sf-f04-presets':model==='stse-gravity-assist-rendezvous'?'sf-f07-presets':null;
   if(selectId){const preset=p.getByTestId(selectId);await preset.selectOption(c.preset);assert.equal(await preset.inputValue(),c.preset);}
   else{const preset=p.locator('[data-preset-id="'+c.preset+'"]');await preset.click();assert.equal(await preset.getAttribute('aria-pressed'),'true');}
   const theme=p.getByRole('button',{name:c.theme==='chalkboard'?'投影白底':'黑板深蓝',exact:true});if(await theme.isVisible())await theme.click();
   if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  }
  const read=()=>p.getByTestId(canvasId).evaluate((e,key)=>JSON.parse(e.dataset[key]),datasetKey);
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const snap=async(mode,tag)=>{
   await settle();
   const state={mode,tag,...await p.evaluate(({id,key})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]'),r=canvas.getBoundingClientRect();
    const box=n=>{if(!n||!n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;const q=n.getBoundingClientRect();return q.width>0&&q.height>0?{left:q.left,right:q.right,top:q.top,bottom:q.bottom}:null;};
    const obstacles=Object.fromEntries(['right-control-panel','stage-tool-dock','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','sf-parameter-panel'].map(id=>[id,box(document.querySelector('[data-testid="'+id+'"]'))]).filter(([,v])=>v));
    return {canvas:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height},physics:JSON.parse(canvas.dataset[key]),labels:[...(window.__pfDynamicFrames.get(canvas)??[])],obstacles};
   },{id:canvasId,key:datasetKey}),defects:[]};row.states.push(state);
   const l=state.labels,ids=l.map((q,i)=>q.role+':'+q.text+'#'+l.slice(0,i).filter(x=>x.role===q.role&&x.text===q.text).length);
   const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
   const gate=(ok,msg)=>{if(!ok)row.issues.push(mode+'/'+tag+':'+msg);};
   gate(l.filter(q=>q.role==='model').length>=3,'missing actual model ink');
   gate(Number.isFinite(elapsed(state.physics)),'missing rendered physical time');
   for(let i=0;i<l.length;i++){
    const b=l[i].box,cv=state.canvas;
    if(b.left<cv.left-1||b.right>cv.right+1||b.top<cv.top-1||b.bottom>cv.bottom+1)state.defects.push('edge:'+ids[i]);
    for(const [id,q] of Object.entries(state.obstacles))if(overlaps(b,q))state.defects.push('host:'+id+':'+ids[i]);
    for(let j=0;j<i;j++)if(overlaps(b,l[j].box))state.defects.push('pair:'+ids[j]+':'+ids[i]);
   }
   // Absolute clearance; report any red diagnostic, never promote a partial case.
   gate(state.defects.length===0,'absolute ink defects '+state.defects.join('; '));
   const file=[c.preset,c.width+'x'+c.height,c.theme,mode,tag].join('--')+'.png';state.screenshot={file,sha256:sha(await p.screenshot({path:path.join(out,file)}))};
   return state;
  };
  for(const mode of host==='web'?['studio','stage']:['file']){
   if(mode==='stage'){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});}
   await p.waitForFunction(({id,key})=>{const c=document.querySelector('[data-testid="'+id+'"]');return c?.dataset[key]&&(window.__pfDynamicFrames.get(c)?.filter(l=>l.role==='model').length??0)>=3;},{id:canvasId,key:datasetKey});
   const initial=await snap(mode,'initial');assert.equal(elapsed(initial.physics),0);
   const transport=host==='web'?p.getByTestId(mode==='stage'?'fullscreen-controls':'topbar'):p;
   const play=transport.getByTestId(host==='web'?'btn-play-pause':'sf-play-pause');
   assert.ok(await play.isVisible());
   if(staticAnalytic){
     assert.equal(initial.physics.mode,'bohr');
     assert.equal(await play.isEnabled(),false,'static-analytic Bohr must not expose physical time evolution');
     const still=await snap(mode,'static-disabled');assert.deepEqual(stable(still.physics),stable(initial.physics));
     continue;
   }
   assert.ok(await play.isEnabled());await play.click();
   const advance=({id,key,target})=>{const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[key]);return (q.outerTime??q.t)>target;};
   let running;
   for(let i=0;i<times.length;i++){
     const target=Math.max(times[i],running?elapsed(running.physics)+.12:0);
     await p.waitForFunction(advance,{id:canvasId,key:datasetKey,target});
     running=await snap(mode,i===0?'running':'running-'+i);assert.ok(elapsed(running.physics)>target);
   }
   await play.click();const paused=await snap(mode,'paused');assert.ok(elapsed(paused.physics)>=elapsed(running.physics));await settle();assert.equal(elapsed(await read()),elapsed(paused.physics));
   const reset=host==='web'?transport.getByTestId('btn-reset'):transport.getByRole('button',{name:'复位',exact:true});await reset.click();
   await p.waitForFunction(({id,key})=>{const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset[key]);return (q.outerTime??q.t)===0;},{id:canvasId,key:datasetKey});
   const restored=await snap(mode,'reset');assert.deepEqual(stable(restored.physics),stable(initial.physics),'reset state changed');

  }
 }catch(e){row.errors.push(String(e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.preset,c.width,c.theme,row.states.map(s=>({mode:s.mode,tag:s.tag,defects:s.defects.length})),row.errors,row.issues);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();if(server)await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.errors.length||r.issues.length||r.external.length||r.states.length!==r.expectedStates)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
