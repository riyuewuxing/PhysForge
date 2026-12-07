import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const model='stse-em-devices-suite',out='artifacts/recovery-chat02-t2-sensor-controls';
const cases=[['hall-electron-vs-hole','hall-sensor'],['mhd-peak-power','mhd-generator'],['flowmeter-open-circuit','em-flowmeter']];
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(build.source,source);
fs.mkdirSync(out,{recursive:true});const report={source,build,rows:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
function paintProbe(){
 const P=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),begin=P.beginPath,move=P.moveTo,line=P.lineTo,arc=P.arc,stroke=P.stroke,fill=P.fill,clear=P.fillRect;
 const point=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 P.fillRect=function(x,y,w,h,...a){const m=this.getTransform(),c=this.canvas;if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3)frames.set(c,{strokes:[],arcs:[]});return clear.call(this,x,y,w,h,...a);};
 P.beginPath=function(...a){paths.set(this,{points:[],arcs:[]});return begin.apply(this,a);};
 P.moveTo=function(x,y){paths.get(this)?.points.push(point(this,x,y));return move.call(this,x,y);};
 P.lineTo=function(x,y){paths.get(this)?.points.push(point(this,x,y));return line.call(this,x,y);};
 P.arc=function(x,y,r,...a){const q=point(this,x,y),b=this.canvas.getBoundingClientRect(),m=this.getTransform();paths.get(this)?.arcs.push({...q,r:r*Math.hypot(m.a,m.b)*b.width/this.canvas.width});return arc.call(this,x,y,r,...a);};
 P.stroke=function(...a){const p=paths.get(this),f=frames.get(this.canvas);if(f&&p&&p.points.length>1)f.strokes.push({points:p.points,color:String(this.strokeStyle)});return stroke.apply(this,a);};
 P.fill=function(...a){const p=paths.get(this),f=frames.get(this.canvas);if(f&&p)for(const a of p.arcs)f.arcs.push({...a,color:String(this.fillStyle)});return fill.apply(this,a);};
 window.__sensorFrame=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return {paint:frames.get(c),data:JSON.parse(c.dataset.deviceRendered||'null'),view:JSON.parse(c.dataset.deviceFraming||'null')};};
}
const close=(a,b,message,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-20),message+' '+a+' vs '+b);
function verify(frame,device,values){
 const {paint,data,view}=frame;assert.ok(paint?.arcs.length&&paint?.strokes.length&&view,'real painted frame missing');
 assert.equal(data.device,device);
 const p=Math.min(view.width,view.height)*.24*view.scale;
 const map=(x,y)=>({x:.45*view.width+view.offsetX+p*x,y:.5*view.height+view.offsetY-p*y});
 const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1.0;
 const actual=(id,x,y,dx,dy)=>{
   const a=map(x,y),b=map(x+dx,y+dy);
   const line=paint.strokes.find(s=>s.points.length>=2&&near(s.points[0],a)&&near(s.points[1],b));
   assert.ok(line,'actual arrow missing '+id);return {id,from:line.points[0],to:line.points[1],color:line.color};
 };
 const arrows=[];let drift=1;
 if(device==='hall-sensor'){
  drift=values.carrier==='hole'?1:-1;const u=drift*3*.8/(2e24*1.602176634e-19*.0005);
  close(data.hallVoltageMv,u*1000,'Hall voltage');
  arrows.push(actual('current',-1.18,-.68,1.86,0),actual('carrier',-.25-drift*.48,0,drift*.96,0),actual('Hall electric',-.72,-drift*.13,0,drift*.26),actual('magnetic force',.38,.13,0,-.26));
 }else if(device==='mhd-generator'){
  const r=.2*.4/.1,e=2*.4*1200,i=e/(r+values.load);
  close(data.mhdLoadCurrentA,i,'MHD current');close(data.mhdTerminalVoltageV,i*values.load,'MHD terminal');close(data.mhdOutputWatt,i*i*values.load,'MHD load power');
  arrows.push(actual('flow',-1.3,0,2.1,0),actual('external current',.4,1.35,-1.3,0));
 }else{
  close(data.flowVoltageMv,1000*values.D*100,'flowmeter voltage');close(data.flowRateM3ps,Math.PI*values.D**2*100/4,'flow rate');
  arrows.push(actual('flow',-1.3,0,2.1,0));
 }
 const t=data.demoTime,raw=-drift*1.35+drift*1.2*t,wrap=raw>1.35||raw< -1.35?((raw+1.35)%2.7+2.7)%2.7-1.35:raw,expected=map(-.25+.7*wrap,0);
 const color=device==='hall-sensor'&&values.carrier==='hole'?'#f43f5e':'#4ade80';
 const particle=paint.arcs.find(a=>near(a,expected)&&a.color.toLowerCase()===color);
 assert.ok(particle,'actual sensor tracer center not found '+JSON.stringify({t,expected,color,arcs:paint.arcs.slice(-10)}));
 return {t,arrows,particle,expected,maxPositionErrorPx:Math.hypot(particle.x-expected.x,particle.y-expected.y),readout:data};
}
try{
 for(const [id,device] of cases){
 const row={id,device,status:'HOLD',files:[],frames:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});await ctx.addInitScript(paintProbe);const page=await ctx.newPage();
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const show=async()=>{if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();const detail=page.locator('details summary').filter({hasText:'更多参数与图层'}).first();if(await detail.count()&&!await detail.evaluate(e=>e.parentElement.open))await detail.click();await settle();};
 const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
 const shot=async tag=>{const name=id+'-'+tag+'.png',b=await page.screenshot({path:path.join(out,name)});row.files.push({name,sha256:hash(b)});};
 const sample=async(tag,values)=>{await settle();const result=verify(await page.evaluate(()=>window.__sensorFrame()),device,values);row.frames.push({tag,...result});await shot(tag);return result;};
 const slider=async(key,target)=>{await show();const input=page.getByTestId('param-slider-'+key);await input.focus();await input.press('Home');const min=Number(await input.getAttribute('min')),step=Number(await input.getAttribute('step'));const n=Math.round((target-min)/step);assert.ok(n>=0&&n<=50);for(let i=0;i<n;i++)await input.press('ArrowRight');assert.ok(Math.abs(Number(await input.inputValue())-target)<1e-10);await hide();};
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await show();await selectPreset(page,id,true);await hide();
  const stock={carrier:'electron',load:.8,D:.2};
  const initial=await sample('stock',stock);assert.equal(initial.t,0);
  const step=page.getByTestId('topbar').getByTestId('btn-step');await step.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered||'null')?.demoTime>0);
  const stepped=await sample('single-step',stock);assert.ok(stepped.t>0&&stepped.t<.1);
  const play=page.getByTestId('topbar').getByTestId('btn-play-pause');await play.click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered||'null')?.demoTime>2.4,null,{timeout:30000});
  if(await play.getAttribute('aria-label')==='暂停')await play.click();const late=await sample('late-wrapped',stock);await page.waitForTimeout(250);assert.equal((await page.evaluate(()=>window.__sensorFrame())).data.demoTime,late.t);
  await page.getByTestId('topbar').getByTestId('btn-reset').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered||'null')?.demoTime===0);await sample('reset',stock);
  if(device==='hall-sensor'){
   await show();await page.locator('#param-carrierType').selectOption('hole');await hide();await sample('hole',{...stock,carrier:'hole'});
  }else if(device==='mhd-generator'){
   await slider('mhdLoadOhm',.4);const lo=await sample('load-below',{...stock,load:.4});
   await slider('mhdLoadOhm',1.6);const hi=await sample('load-above',{...stock,load:1.6});
   assert.ok(initial.readout.mhdOutputWatt>lo.readout.mhdOutputWatt&&initial.readout.mhdOutputWatt>hi.readout.mhdOutputWatt,'load match not maximum');
  }else{
   await slider('flowDiameterM',.3);await sample('diameter-change',{...stock,D:.3});
  }
  await show();await selectPreset(page,id,true);await hide();const restored=await sample('restored',stock);assert.equal(restored.t,0);
  row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);await shot('HOLD').catch(()=>{});}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===3&&report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.external.length&&!report.errors.length?'PASS_SCOPED':'HOLD';assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
