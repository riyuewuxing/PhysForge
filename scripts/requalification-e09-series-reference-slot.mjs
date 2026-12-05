import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-series-resonance-peak';
const oldRoot='7e22af7eb1cca418ebd3c666ef681b05ee325a58';
const oldShotSHA='984ce85d8b5e35c79268d1c5eb85aa324ad0cabc23d6a98580e63e300505454a';
const out=process.env.PHYSFORGE_FOLLOWUP_OUT,old=process.env.PHYSFORGE_ORIGINAL_ROOT;
if(!out||!old)throw new Error('Exact old raw and output are required');
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const original=fs.readFileSync(path.join(old,'1024-actual-Story2-held.png'));
assert.equal(hash(original),oldShotSHA);
fs.writeFileSync(path.join(out,'00-root-combined-native-held-before.png'),original);
const pre=JSON.parse(fs.readFileSync(path.join(old,'report.json'),'utf8'));
assert.equal(pre.source,oldRoot);
const held=pre.actualStory1024.held,preNote=held.labels.find(x=>x.s.startsWith('参考 Iₘ=')&&x.s.includes('非瞬时电流'));
const phaseText=['X_C=','X_L=','|Z|=','解析响应参考','Iₘ(ω)','ω₀='];
const lcs=prefix=>held.labels.find(x=>x.s.startsWith(prefix));
const area=(a,b)=>a&&b?[
 Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),
 Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))]:null;
assert.ok(preNote&&area(preNote,held.groups.ledger)[1]>=8);
const report={scope:'one E09 exact series reference caption vs native ledger, and adjacent non-stock negative',
 fixture:oldRoot,localProduct:process.env.PHYSFORGE_SLOT_PRODUCT,sourceBlob:process.env.PHYSFORGE_SLOT_BLOB,
 original:{action:47464686128,artifact:15908183646,sha256:oldShotSHA,filename:'00-root-combined-native-held-before.png',
  time:held.stateT,caption:preNote,ledger:held.groups.ledger,overlapCSS:area(preNote,held.groups.ledger),
  neighbors:Object.fromEntries(phaseText.map(k=>[k,lcs(k)])),viewport:held.view},errors:[],outside:[],phases:{},red:[],captures:{}};

function painter(){
 const p=CanvasRenderingContext2D.prototype,all=new WeakMap();
 const id=c=>c.canvas.dataset.testid==='simulation-canvas';
 const data=c=>{let d=all.get(c.canvas);if(!d){d={text:[],stroke:[],fill:[]};all.set(c.canvas,d);}return d;};
 const reset=(c,x,y,w,h)=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){const d=data(c);d.text=[];d.stroke=[];d.fill=[];}};
 const transform=(c,x,y)=>{const m=c.getTransform(),d=c.canvas,b=d.getBoundingClientRect();return {
  x:(m.a*x+m.c*y+m.e)*b.width/d.width,y:(m.b*x+m.d*y+m.f)*b.height/d.height};};
 const bounds=(a,b)=>({left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)});
 const box=(c,x,y,w,h)=>bounds(transform(c,x,y),transform(c,x+w,y+h));
 const clear=p.clearRect,fill=p.fillRect,border=p.strokeRect,text=p.fillText;
 p.clearRect=function(x,y,w,h){if(id(this))reset(this,x,y,w,h);return clear.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){if(id(this)){reset(this,x,y,w,h);if(w>1&&h>1)data(this).fill.push(box(this,x,y,w,h));}return fill.apply(this,arguments);};
 p.strokeRect=function(x,y,w,h){if(id(this)){const b=box(this,x,y,w,h);data(this).stroke.push({...b,cssBorder:Math.abs(b.right-b.left)*this.lineWidth/Math.abs(w)});}
  return border.apply(this,arguments);};
 p.fillText=function(s,x,y,maxWidth){
  if(id(this)){
   const m=this.measureText(String(s)),ratio=maxWidth>0?Math.min(1,maxWidth/Math.max(1e-9,m.width)):1;
   const a=transform(this,x-m.actualBoundingBoxLeft*ratio,y-m.actualBoundingBoxAscent),b=transform(this,x+m.actualBoundingBoxRight*ratio,y+m.actualBoundingBoxDescent);
   data(this).text.push({...bounds(a,b),s:String(s),at:transform(this,x,y),color:this.fillStyle,font:this.font,maxWidth:maxWidth??null,ratio});
  }
  return text.apply(this,arguments);
 };
 window.__seriesReferenceNative=()=>{
  const cv=document.querySelector('canvas[data-testid=simulation-canvas]'),box=cv.getBoundingClientRect();
  const rect={x:box.x,y:box.y,width:box.width,height:box.height,back:[cv.width,cv.height]};
  const extras=['fullscreen-title','fullscreen-formula','story-hud','fullscreen-controls'].flatMap(id=>{
   const b=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
   return b&&b.width&&b.height?[{id,left:b.left-box.left,right:b.right-box.left,top:b.top-box.top,bottom:b.bottom-box.top}]:[];
  });
  return {canvas:rect,view:JSON.parse(cv.dataset.lcView),state:JSON.parse(cv.dataset.lcRendered),...all.get(cv),overlays:extras};
 };
}
const by=(p,id)=>p.getByTestId(id), raw=p=>p.evaluate(()=>window.__seriesReferenceNative());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const close=(a,b,t,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+': '+a+' vs '+b);
const intersects=(a,b)=>{const v=area(a,b);return v&&v[0]>.25&&v[1]>.25;};
const getRef=d=>d.text.filter(x=>x.s.startsWith('参考 Iₘ=')&&x.s.includes('非瞬时电流'));
const renderDims=d=>{const v=d.view,k=.24*Math.min(v.width,v.height)*v.scale;return {k,x:.45*v.width+v.offsetX,y:.5*v.height+v.offsetY};};
function ledger(d){
 const {k,x,y}=renderDims(d),left=x-2.8*k,right=x+2.8*k,top=y+1.26*k,bottom=y+1.38*k;
 const actual=d.stroke.find(q=>Math.abs(q.left-left)<.65&&Math.abs(q.right-right)<.65&&Math.abs(q.top-top)<.65&&Math.abs(q.bottom-bottom)<.65);
 assert.ok(actual,'real native energy border at unchanged geometry');
 return actual;
}
async function photo(p,key){
 const f=key+'.png',d=await p.screenshot({path:path.join(out,f),animations:'allow',timeout:10000});
 report.captures[f]={sha256:hash(d),bytes:d.length,viewport:p.viewportSize(),origin:'actual browser visual original'};
 return f;
}
async function open(p,origin,selected){
 await p.goto(origin+'/PhysForge/?model='+model+'&preset='+selected,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 const field=by(p,'preset-select');if(await field.inputValue()!==selected)await field.selectOption(selected);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.mode==='rlc-ac-resonance');
 await settle(p);
}
const selected=(p,n)=>p.getByTestId('story-hud').getByRole('button',{name:new RegExp('第\\s*'+n+'\\s*镜')});
let browser,server,error;
async function phase(name,p,f){
 try{await f();report.phases[name]='ACTUAL_SCOPE_PASS';}
 catch(e){error??=e;report.phases[name]='RED_PRESERVE_RAW';report.red.push({name,error:String(e.stack??e)});await photo(p,'stopped-'+name).catch(()=>{});}
}
try{
 const o=await startDistServer();server=o.server;
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 const c=await browser.newContext({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await c.addInitScript(painter);const p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(String(e.message)));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(o.origin+'/'))report.outside.push(r.url());});
 await phase('actual-1024-series-story-2-held-caption-and-neighbor-ink',p,async()=>{
  await open(p,o.origin,preset);
  const vals=by(p,'btn-toggle-formula-values');if(await vals.getAttribute('aria-pressed')!=='true')await vals.click();
  await by(p,'btn-fullscreen-speech').click();await by(p,'btn-exit-fullscreen-speech').waitFor();
  await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
  const beat=selected(p,2);await beat.waitFor({state:'visible'});await beat.click();
  await p.waitForFunction(()=>{const c=document.querySelector('canvas[data-testid=simulation-canvas]');
   const s=JSON.parse(c?.dataset.lcRendered??'null'),v=JSON.parse(c?.dataset.lcView??'null');
   return s?.mode==='rlc-ac-resonance'&&s.resistanceR===2&&s.driveVoltAmpUm===10&&Math.abs(s.driveOmega-Math.sqrt(40))<1e-12&&v?.stockStory===true;});
  await settle(p);
  const play=by(p,'fullscreen-controls').getByTestId('btn-play-pause');
  const first=await raw(p);assert.equal(first.state.t,0);assert.equal(await play.getAttribute('aria-label'),'运行');
  await p.evaluate(()=>{window.__slotObserved=[];document.addEventListener('click',e=>{
   if(e.target.closest('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]'))window.__slotObserved.push({trust:e.isTrusted,x:e.clientX,y:e.clientY});},true);});
  await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.t>=.433);
  assert.equal(await play.getAttribute('aria-label'),'暂停');await play.click();await settle(p);
  const data=await raw(p),state=data.state,notes=getRef(data),bar=ledger(data),m=renderDims(data);
  const neighbors=Object.fromEntries(phaseText.map(k=>[k,data.text.find(x=>x.s.startsWith(k))]));
  const events=await p.evaluate(()=>window.__slotObserved),caption=await by(p,'story-caption').innerText(),progress=await by(p,'story-progress').innerText();
  const x=report.held={state,caption,progress,view:data.view,canvas:data.canvas,events,captionInk:notes[0]??null,bar,neighbors,overlays:data.overlays,
   allVisibleLabels:data.text,barFills:data.fill.filter(v=>area(v,bar)[1]>.55),shot:await photo(p,'01-native-1024-story2-held-caption-clear')};
  assert.equal(notes.length,1,'exact unique physically rendered reference caption');
  const note=notes[0],near=neighbors['X_C='];
  x.gapAboveLedger=bar.top-note.bottom-bar.cssBorder*.5;
  x.gapAfterCapacitiveInk=near?note.left-near.right:null;
  x.otherTextIntersections=data.text.filter(t=>t!==note&&intersects(t,note)).map(t=>t.s);
  x.hostIntersections=data.overlays.filter(t=>intersects(note,t)).map(t=>t.id);
  assert.ok(state.t>=.43&&state.t<.70&&state.sourceWorkJ>3&&x.barFills.length>=2,'true native held with filled heat/work ledger');
  assert.equal(progress,'2/9');assert.match(caption,/谐振峰/);
  assert.ok(events.length===2&&events.every(e=>e.trust));
  close(data.view.scale,held.view.scale,1e-10,'exact same source camera scale');
  close(data.view.offsetX,held.view.offsetX,1e-9,'exact same X camera');
  close(data.view.offsetY,held.view.offsetY,1e-9,'exact same Y camera');
  close(bar.top,held.groups.ledger.top,1e-8,'same physical energy bar location');
  assert.equal(note.font,preNote.font,'same actual 12px font');
  assert.equal(note.s,preNote.s,'reference copy and number unchanged');
  assert.ok(note.maxWidth>0&&note.ratio>=.99999,'real anchored ink with enough capacity');
  close(note.at.y,m.y+.91*m.k,.6,'reference label anchors in its own original world-height band');
  assert.ok(x.gapAboveLedger>=10&&x.gapAfterCapacitiveInk>=4,'actual separated band and adjacent physical label');
  assert.deepEqual(x.otherTextIntersections,[]);assert.deepEqual(x.hostIntersections,[]);
  for(const k of phaseText){
   const a=neighbors[k],b=lcs(k);assert.ok(a&&b,'native neighboring label exists: '+k);
   assert.equal(a.s,b.s);close(a.at.x,b.at.x,.8,k+' same source X');close(a.at.y,b.at.y,.8,k+' same source Y');
  }
  await p.waitForTimeout(140);assert.equal((await raw(p)).state.t,state.t);
 });
 await phase('actual-adjacent-non-stock-detuned-label-remains-generic',p,async()=>{
  await open(p,o.origin,'rlc-detuned-driven');
  const d=await raw(p),a=getRef(d);report.adjacent={state:d.state,canvas:d.canvas,appearance:a,shot:await photo(p,'02-native-detuned-no-local-slot-negative')};
  assert.equal(d.state.mode,'rlc-ac-resonance');close(d.state.resistanceR,.8,1e-12,'actual detuned resistance');
  close(d.state.driveOmega,4,1e-12,'actual detuned frequency');assert.equal(a.length,1);
  assert.equal(a[0].maxWidth,null,'unmodified non-stock resolver, not an anchored slot');
 });
 await c.close();
 assert.deepEqual(report.outside,[]);assert.deepEqual(report.errors,[]);
}catch(e){error??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=error?'ACTUAL_RED_NOT_ACCEPTED':'ACTUAL_HELD_CAPTION_AND_ADJACENT_NEGATIVE_PASS';
 fs.writeFileSync(path.join(out,'reference-caption-report.json'),JSON.stringify(report,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
