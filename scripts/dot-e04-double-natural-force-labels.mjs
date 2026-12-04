import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const dir='artifacts/e04-double-force-labels-native',model='em-induction-double-rod',preset='double-rod-momentum-conservation';
fs.mkdirSync(dir,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',errors:[],samples:[],pending:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
function observePaint(){
 const c2=CanvasRenderingContext2D.prototype, frames=new WeakMap();
 const stage=e=>e.canvas?.dataset?.testid==='simulation-canvas';
 const xy=(m,x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
 const always=(name,cb)=>{const forward=c2[name];c2[name]=function(...args){if(stage(this))cb.apply(this,args);return forward.apply(this,args);};};
 const newFrame=c=>frames.set(c,{marks:[],labels:[],path:[]});
 always('clearRect',function(x,y,w,h){const m=this.getTransform();if(x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)newFrame(this.canvas);});
 always('fillRect',function(x,y,w,h){const m=this.getTransform();if(x===0&&y===0&&w*m.a>=this.canvas.width-2&&h*m.d>=this.canvas.height-2)newFrame(this.canvas);});
 always('beginPath',function(){if(!frames.has(this.canvas))newFrame(this.canvas);frames.get(this.canvas).path=[];});
 for(const name of ['moveTo','lineTo'])always(name,function(x,y){frames.get(this.canvas)?.path.push(xy(this.getTransform(),x,y));});
 always('stroke',function(){
  const f=frames.get(this.canvas),pts=f?.path;
  if(pts?.length!==4||Math.abs(this.lineWidth-1.4)>.01)return;
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=pts;
  if(Math.abs(x1-x0-8)<.15&&Math.abs(y1-y0-8)<.15&&Math.abs(x2-x1)<.15&&Math.abs(y2-y0)<.15&&Math.abs(x3-x0)<.15&&Math.abs(y3-y1)<.15)
   f.marks.push({left:x0-.75,right:x1+.75,top:y0-.75,bottom:y1+.75});
 });
 always('fillText',function(t,x,y){
  if(typeof t!=='string'||!/^F安(?:₂)?\s*=/.test(t))return;
  const f=frames.get(this.canvas);if(!f)return;
  const m=this.getTransform(),u=this.measureText(t),a=xy(m,x-u.actualBoundingBoxLeft,y-u.actualBoundingBoxAscent),b=xy(m,x+u.actualBoundingBoxRight,y+u.actualBoundingBoxDescent);
  f.labels.push({text:t,font:this.font,left:a[0],top:a[1],right:b[0],bottom:b[1]});
 });
 window.__e04ForceRead=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),f=c&&frames.get(c);
  if(!f||!c?.dataset.inductionRendered)return null;
  const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  return {state:JSON.parse(c.dataset.inductionRendered),camera:JSON.parse(c.dataset.inductionView),
   backing:[c.width,c.height],labels:f.labels.map(l=>({...l,counts:f.marks.filter(x=>gap(l,x)<0).length,minimum:f.marks.length?Math.min(...f.marks.map(x=>gap(l,x))):null})),marks:f.marks.length};
 };
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<4;k++)await new Promise(requestAnimationFrame);});
const observed=p=>p.evaluate(()=>window.__e04ForceRead());
async function sample(p,name){
 await settle(p);const o=await observed(p);
 const bytes=await p.screenshot({type:'png'}),file=name+'.png';fs.writeFileSync(path.join(dir,file),bytes);
 report.samples.push({name,file,sha256:sha(bytes),...o});
 assert.ok(o&&o.marks>=10&&o.labels.length===2,JSON.stringify(o));
 assert.ok(o.labels.every(l=>l.counts===0&&l.minimum>=3),JSON.stringify(o.labels));
 return o;
}
let browser,server,p;
try{
 const local=await startDistServer();server=local.server;browser=await launchBrowser();report.browser=browser.version();
 p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 p.setDefaultTimeout(14000);p.on('pageerror',e=>report.errors.push(e.message));
 await p.addInitScript(observePaint);
 await p.goto(local.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
 const picker=p.getByTestId('preset-select');await picker.selectOption(preset);
 await p.waitForFunction(()=>{const o=window.__e04ForceRead();return o?.state.rodMode==='double'&&o.state.t===0&&o.state.v1===6&&o.state.v2===0&&o.labels.length===2;});
 const first=await sample(p,'01-double-stock-studio-actual-force-labels');
 assert.ok(first.labels.every(l=>l.text.includes('5.40')));
 await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-toggle-story').click();
 await p.getByTestId('story-hud').waitFor();
 for(const beat of [3,2]){
  await p.getByRole('button',{name:new RegExp('第 '+beat+' 镜')}).click();
  await p.waitForFunction(k=>document.querySelector('[data-testid=story-freeze-badge]')?.textContent?.includes(k),beat===2?'接近共速':'累计焦耳热',{timeout:30000});
  await p.waitForFunction(()=>!document.querySelector('[data-testid=three-stage-container]')&&!!window.__e04ForceRead(),undefined,{timeout:15000});
  const frame=await sample(p,'02-double-stock-story-actual-beat-'+beat);assert.ok(frame.state.t>1);
  await p.waitForTimeout(180);assert.deepEqual((await observed(p)).state,frame.state);
 }
 await p.getByTestId('btn-exit-fullscreen-speech').click();await picker.waitFor();
 report.returnedPicker=await picker.inputValue();
 if(report.returnedPicker!==preset)report.pending.push('Named identity after old authored interpolations is not restored; not approved as fixed.');
 assert.deepEqual(report.errors,[]);
 report.status='PASS_NATIVE_FORCE_TEXT_CLEARANCE_ONLY';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;if(p)try{await p.screenshot({path:path.join(dir,'actual-stopped.png')});}catch{}}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error}));}
