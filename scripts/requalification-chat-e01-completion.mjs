import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out=path.resolve('artifacts/chat-e01-completion'),model='em-electrostatic-field';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],holds:[]};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const near=(x,y,tol=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,'actual '+x+' expected '+y);
const cv=p=>p.getByTestId('simulation-canvas');
const state=p=>cv(p).evaluate(e=>JSON.parse(e.dataset.electroRendered));
const canvasInk=p=>cv(p).evaluate(e=>window.__e01.get(e)||{text:[],points:[],segments:[]});
const waitState=(p,key,value)=>p.waitForFunction(({key,value})=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electroRendered||'{}')[key]===value,{key,value});
const presets=[
 {id:'uniform-three-point-trisection',phi:[0,4,12]},
 {id:'uniform-reordered-potential',phi:[4,12,0]},
 {id:'uniform-equal-potential',phi:[4,4,4]},
 {id:'deflection-capacitor-tube',eta:1,U1:16,U2:8},
 {id:'deflection-plate-contact',eta:2,U1:4,U2:16,hit:true},
 {id:'deflection-negative-charge',eta:-1,U1:16,U2:8},
 {id:'deflection-neutral',eta:0,U1:16,U2:8}
];
let browser,server,origin;
async function phase(name,options,fn){
 const row={name,photos:[],frames:[],errors:[],external:[]};report.cases.push(row);
 const ctx=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',deviceScaleFactor:1,acceptDownloads:true,...options});
 await ctx.addInitScript(()=>{
  const data=new WeakMap();window.__e01=data;
  const proto=CanvasRenderingContext2D.prototype;
  const get=c=>{if(!data.has(c.canvas))data.set(c.canvas,{text:[],points:[],segments:[]});return data.get(c.canvas)};
  const transform=(c,x,y)=>{const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,(m.b*x+m.d*y+m.f)*r.height/c.canvas.height]};
  const full=(c,x,y,w,h)=>{const m=c.getTransform();return x===0&&y===0&&w*m.a>=c.canvas.width-2&&h*m.d>=c.canvas.height-2};
  for(const key of ['clearRect','fillRect']){const f=proto[key];proto[key]=function(...a){if(full(this,...a))data.set(this.canvas,{text:[],points:[],segments:[]});return f.apply(this,a)}}
  const fill=proto.fillText,arc=proto.arc,move=proto.moveTo,line=proto.lineTo,stroke=proto.stroke,begin=proto.beginPath;
  const paths=new WeakMap();
  proto.beginPath=function(...a){paths.set(this,[]);return begin.apply(this,a)};
  proto.moveTo=function(x,y){paths.get(this)?.push({move:transform(this,x,y)});return move.call(this,x,y)};
  proto.lineTo=function(x,y){paths.get(this)?.push({line:transform(this,x,y)});return line.call(this,x,y)};
  proto.stroke=function(...a){const v=get(this),ps=paths.get(this);if(ps?.length&&v.segments.length<16000)v.segments.push({path:ps.slice(),color:this.strokeStyle,dash:this.getLineDash(),width:this.lineWidth});return stroke.apply(this,a)};
  proto.arc=function(x,y,r,...a){get(this).points.push({p:transform(this,x,y),r:transform(this,x+r,y)[0]-transform(this,x,y)[0],color:this.fillStyle});return arc.call(this,x,y,r,...a)};
  proto.fillText=function(t,x,y,...a){const m=this.measureText(String(t)),p=transform(this,x,y),right=transform(this,x+m.width,y),bottom=transform(this,x,y+m.actualBoundingBoxDescent+m.actualBoundingBoxAscent);get(this).text.push({text:String(t),p,w:right[0]-p[0],h:bottom[1]-p[1],font:this.font,align:this.textAlign,baseline:this.textBaseline});return fill.call(this,t,x,y,...a)};
 });
 const p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.external.push(r.url())});
 const snap=async label=>{await settle(p);const file=name+'-'+label+'.png',b=await p.screenshot({path:path.join(out,file)}),ink=await canvasInk(p);const geometry=await cv(p).evaluate(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height,chrome:[...document.querySelectorAll('[data-testid="right-control-panel"],[data-testid="floating-scope-dock"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>{const b=n.getBoundingClientRect();return {id:n.dataset.testid,box:[b.left-r.left,b.top-r.top,b.right-r.left,b.bottom-r.top]}})}});const shot={file,sha256:hash(b),state:await state(p),text:ink.text,points:ink.points,geometry};row.photos.push(shot);return shot};
 try{await fn(p,row,snap);assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);row.status='PASS'}catch(e){row.status='HOLD';row.error=String(e.stack||e);report.holds.push(name);try{await p.screenshot({path:path.join(out,name+'-hold.png')})}catch{}}finally{await ctx.close()}
}
async function open(p,id){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
 await p.getByTestId('preset-select').waitFor();await selectPreset(p,id,true);await settle(p);
}
function oracle(spec,v){
 if(spec.phi){
  const [a,b,c]=spec.phi,ex=(.2*(b-a)-2*(c-a))/5.48,ey=(1.6*(c-a)-2.9*(b-a))/5.48; // determinant form, independent of production solver
  // dx1=1.6,dy1=2,dx2=2.9,dy2=.2; E=-grad(phi)
  near(v.Ex,ex);near(v.Ey,ey);
  near(v.px,-1.2+v.t+.15*ex*v.t*v.t);near(v.py,.5+.15*ey*v.t*v.t);
  near(v.vx,1+.3*ex*v.t);near(v.vy,.3*ey*v.t);
  near(v.phi,a-ex*(v.px+1.4)-ey*(v.py+.9));
  const zero=a===b&&b===c;assert.equal(v.constructionDefined,zero?0:1);
  if(!zero){near(ex*(v.constructionEndX-v.constructionStartX)+ey*(v.constructionEndY-v.constructionStartY),0);near(v.constructionFraction,1/3)}
 }else{
  const {eta,U1,U2,hit}=spec,speed=Math.sqrt(2*Math.abs(eta)*U1),ay=eta*U2/2;
  if(!speed){near(v.px,-1.4);near(v.py,0);near(v.vx,0);near(v.vy,0);assert.equal(v.tubePhase,0)}
  else{
   const entry=.4/speed,exit=2.4/speed,contact=hit?entry+Math.sqrt(2/Math.abs(ay)):Infinity;
   const tt=Math.min(v.t,contact),d=Math.min(Math.max(tt-entry,0),2/speed),after=Math.max(tt-exit,0);
   near(v.px,-1.4+speed*tt,1e-6);near(v.py,.5*ay*d*d+ay*d*after,1e-6);near(v.vx,speed,1e-6);near(v.vy,ay*d,1e-6);
   if(v.tubePhase===2){near(v.yExit,Math.sign(eta)*U2/(2*U1));near(v.Ey,0)}
   if(v.tubePhase===3){near(v.t,contact,1e-6);near(Math.abs(v.py),1);assert.equal(v.yExit,undefined)}
  }
 }
 near(v.energyResidual,0,1e-5)
}
async function captureMotion(p,row,spec,snap){
 const transport=p.getByTestId('topbar-transport'),play=transport.getByTestId('btn-play-pause');
 const cdp=await p.context().newCDPSession(p);let count=0;
 cdp.on('Page.screencastFrame',async({sessionId,data,metadata})=>{await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});const file=row.name+'-frame-'+String(++count).padStart(3,'0')+'.jpg',b=Buffer.from(data,'base64');fs.writeFileSync(path.join(out,file),b);row.frames.push({file,sha256:hash(b),time:metadata.timestamp})});
 const end=spec.phi?1.2:spec.eta===0?.8:spec.hit?.65:.65;
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:88,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 await play.click();
 try{
 row.samples=await p.evaluate(({end,hit})=>new Promise((ok,no)=>{const rows=[],limit=performance.now()+5000;function tick(now){const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electroRendered||'null');if(v&&(!rows.length||v.t>rows.at(-1).t))rows.push(v);if(v&&(v.t>=end||(hit&&v.terminal===1)))ok(rows);else if(now>limit)no(Error('motion timed out'));else requestAnimationFrame(tick)}requestAnimationFrame(tick)}),{end,hit:!!spec.hit});
 }finally{await cdp.send('Page.stopScreencast').catch(()=>{});await cdp.detach()}
 if(!spec.hit)await play.click();
 assert.ok(row.samples.length>=8&&new Set(row.frames.map(x=>x.sha256)).size>=8,'actual animation capture');
 for(const v of row.samples)oracle(spec,v);
 if(spec.hit){assert.equal(row.samples.at(-1).terminal,1);const t=(await state(p)).t;await settle(p);near((await state(p)).t,t)}
 else if(!spec.phi&&spec.eta!==0){assert.ok(row.samples.some(v=>v.tubePhase===1)&&row.samples.some(v=>v.tubePhase===2),'real entry/exit phase');}
 await snap('motion-end');
 await transport.getByTestId('btn-reset').click();await waitState(p,'t',0);oracle(spec,await state(p));await snap('reset');
}
try{
 browser=await launchBrowser();const site=await startDistServer();origin=site.origin;server=site.server;report.browser=browser.version();
 await phase('equal-controls',{viewport:{width:1280,height:720}},async(p,row,snap)=>{
  await open(p,'equal-same-sign-charges');const initial=await snap('initial');
  const canvas=cv(p),tr=p.getByTestId('topbar-transport'),speed=tr.getByRole('combobox',{name:'播放倍速'});
  const speeds=[];
  for(const k of [.5,2]){
   await tr.getByTestId('btn-reset').click();await waitState(p,'t',0);await speed.selectOption(String(k));
   const start=Date.now();await tr.getByTestId('btn-play-pause').click();
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.electroRendered).t>=.35);
   await tr.getByTestId('btn-play-pause').click();speeds.push({speed:k,t:(await state(p)).t,ms:Date.now()-start});
  }
  assert.ok(speeds[0].ms>speeds[1].ms*1.5,'speed actually changes physical progress');row.speeds=speeds;
  await speed.selectOption('1');await tr.getByTestId('btn-reset').click();await waitState(p,'t',0);
  const badge=p.getByTestId('viewport-zoom-badge'),zoom=await badge.textContent();const bounds=await canvas.boundingBox();
  await p.mouse.move(bounds.x+bounds.width*.4,bounds.y+bounds.height*.45);await p.mouse.wheel(0,-120);await p.waitForFunction(z=>document.querySelector('[data-testid="viewport-zoom-badge"]').textContent!==z,zoom);
  const enlarged=await snap('zoom');near(enlarged.state.t,0);
  await p.getByTestId('btn-reset-view').click();await p.waitForFunction(z=>document.querySelector('[data-testid="viewport-zoom-badge"]').textContent===z,zoom);await snap('view-restored');
  await p.getByTestId('btn-tool-ruler').click();const ruler=p.getByTestId('ruler-measurement');await ruler.waitFor();const measurement=await ruler.textContent();assert.ok(/\d/.test(measurement));await snap('ruler');await p.getByTestId('btn-tool-ruler').click();await ruler.waitFor({state:'hidden'});
  const protractor=p.getByTestId('btn-tool-protractor');await protractor.click();await p.getByTestId('protractor-measurement').waitFor();await snap('protractor');await protractor.click();
  const panel=p.getByTestId('right-control-panel'),detail=panel.locator('details').filter({hasText:'图层'});const labels=['等势线（虚线）','电场线及电场方向','试探粒子及轨迹','电势剖面（坐标见图）'];
  if(!await panel.getByRole('checkbox',{name:labels[0],exact:true}).isVisible()&&await detail.count()===1)await detail.locator('summary').click();
  row.layers=[];
  for(const label of labels){const box=panel.getByRole('checkbox',{name:label,exact:true});assert.ok(await box.isChecked());await p.mouse.move(10,10);await settle(p);const before=await canvas.evaluate(e=>e.toDataURL());await box.uncheck();await settle(p);const off=await canvas.evaluate(e=>e.toDataURL());await box.check();await p.mouse.move(10,10);await settle(p);const restored=await canvas.evaluate(e=>e.toDataURL());assert.notEqual(off,before,label+' actually changes native ink');assert.equal(restored,before,label+' restores pixels');row.layers.push(label);}
  await p.getByTestId('btn-fullscreen-speech').click();await snap('fullscreen');await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('topbar-transport').waitFor({state:'visible'});const last=await snap('returned');near(last.state.t,initial.state.t);near(last.state.px,initial.state.px);
 });
 for(const spec of presets){
  await phase(spec.id+'-native',{viewport:{width:1280,height:720}},async(p,row,snap)=>{
   await open(p,spec.id);const init=await snap('initial');oracle(spec,init.state);
   if(spec.phi){for(const [i,letter] of ['A','B','C'].entries())assert.ok(init.text.some(x=>x.text===letter+'('+spec.phi[i]+'V)'),'actual '+letter+' label');assert.equal(init.text.some(x=>x.text.includes('全平面等势')),spec.phi.every(x=>x===spec.phi[0]));}
   else assert.ok(init.text.some(x=>x.text.includes('极板')),'actual plate labels');
   await captureMotion(p,row,spec,snap);
   await p.getByTestId('btn-fullscreen-speech').click();await snap('direct');await p.getByTestId('btn-exit-fullscreen-speech').click();
   const btn=p.getByTestId('btn-export-studio');if(!await btn.isVisible()){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-export-studio-menu').click()}else await btn.click();
   const preview=p.getByTestId('svg-preview-box');await preview.waitFor();const [download]=await Promise.all([p.waitForEvent('download'),p.getByTestId('btn-download-svg').click()]);
   const file=row.name+'.svg';await download.saveAs(path.join(out,file));const svg=fs.readFileSync(path.join(out,file),'utf8');assert.ok(svg.includes('<svg')&&!/NaN|Infinity/.test(svg));row.svg={file,sha256:hash(svg),bytes:Buffer.byteLength(svg)};
   const pf=row.name+'-svg.png',b=await preview.screenshot({path:path.join(out,pf)});row.preview={file:pf,sha256:hash(b)};
  });
  for(const [width,height] of [[1024,576],[3840,2160]])await phase(spec.id+'-'+width,{viewport:{width,height}},async(p,row,snap)=>{
   await open(p,spec.id);oracle(spec,(await snap('workbench')).state);await p.getByTestId('btn-fullscreen-speech').click();await snap('direct');
  });
 }
}finally{
 report.status=report.holds.length?'HOLD':'SCOPED_NATIVE_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({source:report.source,status:report.status,holds:report.holds,cases:report.cases.map(r=>({name:r.name,status:r.status,error:r.error,photos:r.photos.length,frames:r.frames.length,samples:r.samples?.length,first:r.samples?.[0],last:r.samples?.at(-1),layers:r.layers,speeds:r.speeds,svg:r.svg}))}));
 await browser?.close();if(server)await new Promise(r=>server.close(r));
}
if(report.holds.length)process.exitCode=1;
