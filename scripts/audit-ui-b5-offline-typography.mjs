// Actual isolated B5 standalone export. No service worker or network.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,product='ce69b87ff250ef5fcd32378bcf20838c40895c80';
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys.filter(k=>k.model==='builder-custom-ode-lab');assert.equal(keys.length,4);
const cases=keys.flatMap(k=>[[1024,571],[3840,2160]].flatMap(([width,height])=>['chalkboard','projector'].map(theme=>({...k,width,height,theme}))));
const out=path.resolve('artifacts/ui-b5-offline-typography');fs.mkdirSync(out,{recursive:true});
const html=path.join(out,'b5.html'),sha=b=>createHash('sha256').update(b).digest('hex');
const built=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','builder-custom-ode-lab','--preset','harmonic-undamped','--out',html],{encoding:'utf8',timeout:120000});
assert.equal(built.status,0,built.stderr||built.error?.message||built.stdout);
const bytes=fs.readFileSync(html);
const report={source,product,scope:'B5_NATIVE_DISCONNECTED_MODEL_TEXT_AND_PLAYBACK',html:{file:'b5.html',bytes:bytes.length,sha256:sha(bytes)},rows:[],errors:[]};
const browser=await launchBrowser();
try{for(const c of cases){
 const row={...c,issues:[],errors:[],external:[],states:[]};report.rows.push(row);
 const ctx=await browser.newContext({offline:true,viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(()=>{
   const frames=new WeakMap();window.__pfB5OfflineFrames=frames;
   const proto=CanvasRenderingContext2D.prototype,fillRect=proto.fillRect,fillText=proto.fillText;
   proto.fillRect=function(x,y,w,h){
    if(this.canvas?.getAttribute('data-testid')==='sf-canvas'){
     const t=this.getTransform();
     if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1)frames.set(this.canvas,{width:w,height:h,labels:[]});
    }
    return fillRect.apply(this,arguments);
   };
   proto.fillText=function(text,x,y,maxWidth){
    const f=frames.get(this.canvas),s=String(text),axis=/system-ui/.test(this.font)&&/^(x \(m\)|v \(m\/s\)|y \(m\)|θ \(rad\)|ω \(rad\/s\))( · 独立刻度)?$/.test(s);
    if(f&&(/ui-monospace/.test(this.font)||axis)){
     const m=this.measureText(s),t=this.getTransform(),r=this.canvas.getBoundingClientRect(),sx=r.width/this.canvas.width,sy=r.height/this.canvas.height;
     const pts=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+r.left,y:(t.b*a+t.d*b+t.f)*sy+r.top}));
     f.labels.push({text:s,role:axis?'axis':'tick',fontPx:Number(this.font.match(/([0-9.]+)px/)?.[1]??0)*Math.hypot(t.c*sx,t.d*sy),box:{left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))}});
    }
    return fillText.apply(this,arguments);
   };
  });
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))row.external.push(r.url());});
  await p.goto(pathToFileURL(html).href);
  await p.getByTestId('singlefile-shell').waitFor();assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),c.model);
  const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
  const preset=p.locator('[data-preset-id="'+c.preset+'"]');await preset.click();assert.equal(await preset.getAttribute('aria-pressed'),'true');
  const theme=p.getByRole('button',{name:c.theme==='chalkboard'?'投影白底':'黑板深蓝',exact:true});if(await theme.isVisible())await theme.click();
  if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  const canvas=p.getByTestId('sf-canvas');
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const capture=async tag=>{
   await settle();
   const state={tag,...await canvas.evaluate(e=>{const r=e.getBoundingClientRect(),f=window.__pfB5OfflineFrames.get(e);return {width:f.width,height:f.height,canvas:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},labels:f.labels,physics:JSON.parse(e.dataset.odeRendered)};})};row.states.push(state);
   const scale=Math.max(1,Math.min(state.width/1024,state.height/571)),gate=(ok,msg)=>{if(!ok)row.issues.push(tag+':'+msg);};
   const l=state.labels,cv=state.canvas;
   gate(l.filter(q=>q.role==='axis').length===2,'axis title missing');gate(l.some(q=>q.role==='tick'&&/^(x=|θ=|\()/.test(q.text)),'state caption missing');
   for(let i=0;i<l.length;i++){
    const b=l[i].box;gate(Math.abs(l[i].fontPx-Math.round((l[i].role==='axis'?12:10.5)*scale))<=1,'font mismatch '+l[i].text);
    gate(b.left>=cv.left-1&&b.right<=cv.right+1&&b.top>=cv.top-1&&b.bottom<=cv.bottom+1,'edge ink '+l[i].text);
    for(let j=0;j<i;j++){const a=l[j].box;gate(!(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1),'label overlap '+l[j].text+' / '+l[i].text);}
   }
   const filename=[c.preset,c.width+'x'+c.height,c.theme,tag].join('--')+'.png';const png=await p.screenshot({path:path.join(out,filename)});state.screenshot={file:filename,sha256:sha(png)};
   return state;
  };
  await p.waitForFunction(()=>{const e=document.querySelector('[data-testid=sf-canvas]');return e?.dataset.odeRendered&&(window.__pfB5OfflineFrames.get(e)?.labels.filter(l=>l.role==='axis').length??0)>=2;});
  const initial=await capture('initial');assert.equal(initial.physics.t,0);
  const play=p.getByTestId('sf-play-pause');assert.ok(await play.isEnabled());await play.click();
  await p.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.odeRendered??'{}').t)>.12);
  await play.click();const paused=await capture('played');assert.ok(paused.physics.t>.12&&paused.physics.solverValid===1);
  if(c.preset==='harmonic-undamped'){
   const {x,v,t}=paused.physics;assert.ok(Math.abs(x-1.5*Math.cos(4*t))<2e-6&&Math.abs(v+6*Math.sin(4*t))<5e-6,'independent harmonic trajectory mismatch');
  }
  await p.getByRole('button',{name:'复位',exact:true}).click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.odeRendered??'{}').t===0);
  const reset=await capture('reset');assert.deepEqual(reset.physics,initial.physics);
 }catch(e){row.errors.push(String(e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.preset,c.width,c.theme,row.states.length,row.issues,row.errors);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.errors.length||r.issues.length||r.external.length||r.states.length!==3)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
