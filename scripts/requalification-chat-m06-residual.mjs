import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';
const candidate='d9bfc3a7017a0ae6db0209b2279201244fa56b9f';
const id=process.argv[2];assert.ok(['force','limits','ruler'].includes(id));
const out='artifacts/chat-m06-residual/'+id,dist='apps/web/dist';fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];});
assert.equal(build.source,candidate);assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={candidate,testSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build,id,photos:{},checks:[],errors:[],outside:[],status:'NOT_SIGNED'};
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+' '+JSON.stringify({a,b,t}));
const {server,origin}=await startDistServer();let browser,context,page;
const install=()=>{
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap();
 for(const op of ['fillRect','clearRect','beginPath','moveTo','lineTo','stroke','fillText']){
  const original=proto[op];
  proto[op]=function(...args){
   const c=this.canvas;if(c.dataset.testid==='simulation-canvas'){
    const m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
    const point=(x,y)=>({x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy});
    if((op==='fillRect'||op==='clearRect')&&args[0]===0&&args[1]===0&&Math.abs(args[2]*m.a-c.width)<2&&Math.abs(args[3]*m.d-c.height)<2)frames.set(c,{texts:[],strokes:[]});
    const f=frames.get(c);
    if(op==='beginPath')paths.set(this,[]);
    if(op==='moveTo'||op==='lineTo')paths.get(this)?.push(point(args[0],args[1]));
    if(f&&op==='stroke'&&paths.get(this)?.length>=2)f.strokes.push({points:paths.get(this).slice(),color:String(this.strokeStyle).toLowerCase(),width:this.lineWidth,dash:this.getLineDash()});
    if(f&&op==='fillText'){const [t,x,y]=args,mt=this.measureText(t),p=point(x-mt.actualBoundingBoxLeft,y-mt.actualBoundingBoxAscent),q=point(x+mt.actualBoundingBoxRight,y+mt.actualBoundingBoxDescent);f.texts.push({t:String(t),l:Math.min(p.x,q.x),r:Math.max(p.x,q.x),u:Math.min(p.y,q.y),b:Math.max(p.y,q.y)});}
   }
   return original.apply(this,args);
  };
 }
 window.pfM06Residual=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');if(!c?.dataset.verticalRendered||!frames.has(c))return null;
  const state=JSON.parse(c.dataset.verticalRendered),view=JSON.parse(c.dataset.verticalViewport),b=c.getBoundingClientRect(),ppm=.24*Math.min(view.width,view.height)*view.scale;
  return {state,view,paint:frames.get(c),ball:{x:(.45*view.width+view.offsetX+state.x*ppm)*b.width/view.width,y:(.5*view.height+view.offsetY-state.y*ppm)*b.height/view.height},css:[b.width,b.height],theme:document.documentElement.dataset.theme};
 };
};
try{
 browser=await launchBrowser();report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(install);page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url())});
 await page.goto(origin+'/PhysForge/?model=mech-vertical-circular');
 await page.waitForFunction(()=>window.pfM06Residual());
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const peek=()=>page.evaluate(()=>window.pfM06Residual());
 const select=async p=>{await selectPreset(page,p,true);await page.waitForFunction(()=>window.pfM06Residual()?.state.t===0);await settle()};
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const playTo=async t=>{await visible('btn-play-pause').click();await page.waitForFunction(t=>window.pfM06Residual()?.state.t>=t,t,{timeout:20000});await visible('btn-play-pause').click();await settle();return peek()};
 const snap=async n=>{const f=n+'.png';report.photos[f]=hash(await page.screenshot({path:out+'/'+f}));return f};
 const forceToggle=page.getByLabel('实际受力矢量（等比例）',{exact:true});
 const reveal=async e=>{if(!await e.isVisible())await page.locator('details').filter({has:e}).locator('summary').click()};
 const sync=async()=>{
  await page.waitForFunction(()=>{const s=window.pfM06Residual()?.state,t=Number(document.querySelector('[data-testid=vertical-readouts]')?.dataset.sampleTime),p=Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT);return s&&Math.abs(s.t-t)<1e-10&&Math.abs(s.t-p)<1e-10},null,{timeout:5000});
  const q=await peek();
  for(const key of ['normalForceN','speed','energy']){const v=parseFloat(await page.getByTestId('vertical-'+key).textContent());near(v,q.state[key],.000501,'readout '+key)}
  return q.state;
 };
 const expand=async()=>{const e=page.getByTestId('btn-expand-oscilloscope');if(await e.isVisible())await e.click()};
 if(id==='force'){
  const cases=[['smooth-dome-derail',.9],['inner-loop-subcritical',.3],['light-rod-full-loop',1.2],['inner-loop-critical',.65],['outer-launch-release',.3],['inner-loop-side-turn',.5]];
  for(const [preset,t] of cases){
   await select(preset);await expand();await playTo(t);const frozen=await sync();
   await reveal(forceToggle);await forceToggle.check();await settle();
   const native=await peek();assert.ok(native.paint.texts.some(q=>q.t==='mg'));
   await page.getByTestId('btn-fullscreen-speech').click();await settle();
   const button=page.getByTestId('btn-stage-fbd');if(await button.getAttribute('aria-pressed')!=='true')await button.click();await settle();
   const both=await peek();assert.deepEqual(both.state,frozen);
   const expected=(!frozen.derailed&&Math.abs(frozen.normalForceN)>1e-12)?2:1;
   const fLabels=both.paint.texts.filter(q=>/^(mg|N|Fᵣ) = /.test(q.t));
   assert.equal(fLabels.length,expected,preset+' incorrect number of FBD labels');
   if(frozen.mode==='light-rod'){const label=fLabels.find(x=>x.t.startsWith('Fᵣ = '));assert.ok(label);near(parseFloat(label.t.split(' = ')[1]),frozen.normalForceN,.005001,'signed rod label agrees with readout');}
   assert.equal(both.paint.texts.filter(q=>/^(mg|N|Fᵣ)$/.test(q.t)).length,0,preset+' duplicate native force labels');
   const strokes=both.paint.strokes.filter(x=>x.points.length===2&&['#fbbf24','#38bdf8','#92400e','#075985'].includes(x.color)&&Math.hypot(x.points[0].x-both.ball.x,x.points[0].y-both.ball.y)<2&&x.dash.length===0);
   assert.equal(strokes.length,expected,preset+' duplicate or missing actual shafts');
   const mg=strokes.find(x=>['#fbbf24','#92400e'].includes(x.color));assert.ok(mg);near(mg.points[1].x,mg.points[0].x,1e-6,'gravity vertical');assert.ok(mg.points[1].y>mg.points[0].y);
   if(expected===2){
    const n=strokes.find(x=>['#38bdf8','#075985'].includes(x.color));assert.ok(n);
    const dx=n.points[1].x-n.points[0].x,dy=n.points[0].y-n.points[1].y,r=Math.hypot(frozen.x,frozen.y),signed=(frozen.mode==='outer-dome'?1:-1)*Math.sign(frozen.normalForceN);
    near(dx/Math.hypot(dx,dy),signed*frozen.x/r,1e-7,'force direction x');near(dy/Math.hypot(dx,dy),signed*frozen.y/r,1e-7,'force direction y');
    near(Math.hypot(dx,dy)/Math.hypot(mg.points[1].x-mg.points[0].x,mg.points[1].y-mg.points[0].y),Math.abs(frozen.normalForceN)/9.8,1e-7,'common force scale');
   }
   for(const q of fLabels){assert.ok(q.l>=0&&q.u>=0&&q.r<=both.css[0]&&q.b<=both.css[1],preset+' FBD caption clip')}
   const file=await snap(preset+'-both-fullscreen');
   await button.click();await settle();assert.ok((await peek()).paint.texts.some(q=>q.t==='mg'),'native restored');
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
   await reveal(forceToggle);await forceToggle.uncheck();await settle();
   assert.ok(!(await peek()).paint.texts.some(q=>q.t==='mg'));
   await page.getByTestId('btn-fullscreen-speech').click();await settle();await button.click();await settle();
   const generic=await peek();assert.equal(generic.paint.texts.filter(q=>/^(mg|N|Fᵣ) = /.test(q.t)).length,expected);
   assert.deepEqual(generic.state,frozen);const genericFile=await snap(preset+'-fbd-only');
   await button.click();await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
   assert.deepEqual((await peek()).state,frozen);
   report.checks.push({preset,frozen,labels:fLabels,strokes,file,genericFile});
  }
 }else if(id==='limits'){
  const set=async(k,v)=>{const el=page.getByTestId('param-slider-'+k);await reveal(el);await el.fill(String(v));await settle();near(Number(await el.inputValue()),v,1e-9,'slider '+k)};
  for(const [v,expected] of [[6.2,'turn'],[6.4,'release'],[9.8,'release'],[10,'loop']]){
   await select('inner-loop-critical');await set('radius',2);await set('vLaunch',v);await expand();
   const init=(await peek()).state;near(init.speed,v,1e-9,'actual initial v');near(Math.hypot(init.x,init.y),2,1e-9,'actual initial R');
   assert.equal(init.derailed,0);
   await page.getByTestId('btn-step').click();await settle();const single=await sync();near(single.t,1/60,1e-9,'single step');
   let observed=false,previous=single,states=[single];
   await visible('btn-play-pause').click();
   await page.waitForFunction(({expected})=>{const s=window.pfM06Residual()?.state;return s&&(expected==='release'?s.derailed===1:expected==='turn'?s.t>1&&s.vy<0&&s.x>0:s.t>2&&s.y>1.9)}, {expected},{timeout:12000});
   await visible('btn-play-pause').click();await settle();const end=await sync();
   if(expected==='release'){assert.equal(end.derailed,1);near(end.normalForceN,0,1e-12,'detached N');const cos=(v*v/(9.8*2)-2)/3;near(end.derailAngleDeg,Math.acos(cos)*180/Math.PI,1e-5,'independent energy release angle')}
   else{assert.equal(end.derailed,0);near(Math.hypot(end.x,end.y),2,1e-8,'constraint radius')}
   const file=await snap('nonstock-'+v+'-'+expected);report.checks.push({v,expected,init,single,end,file});
  }
 }else{
  await select('outer-launch-release');await expand();
  const ruler=page.getByTestId('btn-tool-ruler');await ruler.click();await settle();
  const check=async n=>{
   const p=await peek(),v=p.view,ppm=.24*Math.min(v.width,v.height)*v.scale,handles=[];
   for(const [i,wx] of [[0,-1],[1,1]]){const el=page.getByTestId('ruler-handle-'+i),cx=Number(await el.getAttribute('cx')),cy=Number(await el.getAttribute('cy'));near(cx,.45*v.width+v.offsetX+wx*ppm,.75,'ruler x');near(cy,.5*v.height+v.offsetY-.4*ppm,.75,'ruler y');handles.push({cx,cy})}
   const label=await page.getByTestId('ruler-measurement').textContent();assert.match(label,/L=2\.000 m/);
   const file=await snap(n);return {state:p.state,view:v,handles,label,file};
  };
  const a=await check('ruler-before');await playTo(1.1);const mid=await check('ruler-mid');await playTo(3);const late=await check('ruler-late');
  assert.ok(Math.abs(a.view.scale-late.view.scale)>.01||Math.hypot(a.view.offsetX-late.view.offsetX,a.view.offsetY-late.view.offsetY)>30);
  await ruler.click();await settle();const frozen=await sync();
  await ruler.click();await settle();const resumed=await check('ruler-reopened');assert.deepEqual(resumed.state,frozen);
  const recover=page.getByTestId('btn-recover-ruler');await recover.waitFor({state:'visible'});await recover.click();await settle();
  const recovered=await peek();assert.deepEqual(recovered.state,frozen);assert.equal(await recover.count(),0,'recovery button should disappear when both endpoints are visible');
  const handles=[];for(let i=0;i<2;i++){const el=page.getByTestId('ruler-handle-'+i),box=await el.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=1280&&box.y+box.height<=720);handles.push(box);}
  assert.match(await page.getByTestId('ruler-measurement').textContent(),/L=2\.000 m/);
  const recoveredFile=await snap('ruler-explicitly-replaced');
  const pt=handles[1];await page.mouse.move(pt.x+pt.width/2,pt.y+pt.height/2);await page.mouse.down();await page.mouse.move(pt.x+pt.width/2+20,pt.y+pt.height/2,{steps:5});await page.mouse.up();await settle();
  const newMeasurement=await page.getByTestId('ruler-measurement').textContent();assert.notEqual(newMeasurement,'L=2.000 m (Δx=2.00, Δy=0.00)');assert.deepEqual((await peek()).state,frozen);
  const dragFile=await snap('ruler-recovered-and-dragged');report.checks.push({a,mid,late,resumed,recoveredFile,dragFile,newMeasurement,handles});
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);report.status='FOCUSED_INTERACTION_CAPTURED_NOT_STRICT_SIGNED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
