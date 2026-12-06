import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(source,process.env.GITHUB_SHA);
const out='artifacts/chat01-f02-offline',hash=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const html=path.resolve(out,'thermo-cycles-kinetic-md.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','thermo-cycles-kinetic-md','--out',html],{stdio:'inherit',timeout:180000});


const ids=['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'];
const modes=['kinetic-md-box','cycle-carnot','cycle-rect-pv','kinetic-md-box','kinetic-md-box','cycle-carnot','cycle-rect-pv'];
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const R=8.31446261815324;
const relative=(a,b,r=1e-9)=>close(a,b,r*Math.max(1,Math.abs(b)));
function checkCycle(s) {
 assert.equal(s.outerTime,0);assert.equal(s.t,0);
 const C=s.cycle;
 if(s.mode==='cycle-carnot'&&s.tHotK<=s.tColdK){
  assert.equal(s.cycleValid,0);assert.equal(C.valid,false);assert.equal(C.segments.length,0);
  assert.ok(!('efficiencyPct'in s)&&!('sumWJ'in s));
  return {valid:false,tHotK:s.tHotK,tColdK:s.tColdK};
 }
 assert.equal(C.segments.length,4);assert.equal(C.valid,true);
 const w=[],q=[],entropy=[];
 for(const [i,k] of C.segments.entries()){
  const n=C.segments[(i+1)%4].points[0],a=k.points[0],b=k.points.at(-1);
  relative(b.vL,n.vL);relative(b.pKPa,n.pKPa);
  assert.ok(k.points.every(p=>p.pKPa>0&&p.vL>0));
  let trap=0;
  const isCarnot=s.mode==='cycle-carnot';
  const exp=isCarnot?(i%2===0?1:5/3):null;
  for(const [j,p] of k.points.entries()){
   if(exp!==null)relative(p.pKPa*p.vL**exp,a.pKPa*a.vL**exp);
   else if(i%2===0)relative(p.vL,a.vL);else relative(p.pKPa,a.pKPa);
   if(j)trap+=(p.pKPa+k.points[j-1].pKPa)*(p.vL-k.points[j-1].vL)/2;
  }
  const Ta=a.pKPa*a.vL/(s.molesN*R),Tb=b.pKPa*b.vL/(s.molesN*R);
  const dU=1.5*s.molesN*R*(Tb-Ta);
  const work=exp===null?trap:exp===1?a.pKPa*a.vL*Math.log(b.vL/a.vL):((b.pKPa*b.vL)-(a.pKPa*a.vL))/(1-exp);
  const heat=dU+work;
  relative(k.wJ,work);relative(k.duJ,dU);relative(k.qJ,heat);
  relative(trap,work,0.0015);w.push(work);q.push(heat);
  entropy.push(s.molesN*R*(1.5*Math.log(Tb/Ta)+Math.log(b.vL/a.vL)));
  if(isCarnot&&i%2===1)close(entropy.at(-1),0,1e-9);
 }
 const W=w.reduce((a,b)=>a+b,0),Q=q.reduce((a,b)=>a+b,0),Qin=q.reduce((a,b)=>a+Math.max(b,0),0);
 relative(W,Q);relative(C.sumWJ,W);relative(C.efficiency,W/Qin);
 close(entropy.reduce((a,b)=>a+b,0),0,1e-9);
 if(s.mode==='cycle-carnot')relative(W/Qin,1-s.tColdK/s.tHotK);
 else assert.ok(W>0&&W/Qin<C.carnotEfficiency);
 return {valid:true,W,Q,Qin,eta:W/Qin,entropy,tHotK:s.tHotK,tColdK:s.tColdK,volumeRatio:s.compressionRatioV2OverV1,pressureRatio:s.rectPressureRatio,points:C.segments.map(k=>k.points.length)};
}
function sample(s,base) {
 const N=s.particleCountN;
 assert.equal(s.gasSpeeds.length,N);assert.equal(s.pollenCount,Number(s.brownianPollen));
 assert.ok(s.wallGap>=-1e-10&&s.gasSpeeds.every(x=>Number.isFinite(x)&&x>=0));
 close(s.t,s.outerTime,1e-9);relative(s.kineticEnergy,base.kineticEnergy,1e-8);
 const gasE=s.gasSpeeds.reduce((sum,x)=>sum+x*x/2,0);
 assert.ok(gasE<=s.kineticEnergy+1e-8);
 if(!s.brownianPollen)relative(gasE,s.kineticEnergy);
 if(s.t>0)relative(s.wallPressure,s.wallImpulseTotal/(4*s.boxSize*s.t));
 else assert.ok(!('wallPressure'in s));
 const a=[...s.gasSpeeds].sort((x,y)=>x-y);
 return {t:s.t,n:N,gasE,totalE:s.kineticEnergy,minimumGap:s.wallGap,impulse:s.wallImpulseTotal,pressure:s.wallPressure,collisions:s.collisions,trail:s.trailCount,median:a[Math.floor(N/2)],p90:a[Math.floor(.9*N)]};
}

function verify(s){assert.ok(s&&modes.includes(s.mode));if(s.mode==='kinetic-md-box')return sample(s,{kineticEnergy:s.initialKineticEnergy});return checkCycle(s);}
const report={source,htmlSha256:hash(fs.readFileSync(html)),rows:[],errors:[],external:[],status:'RUNNING'};
function offlineInkHook(){
 const P=CanvasRenderingContext2D.prototype,frames=new WeakMap(),active=c=>c.canvas.dataset.testid==='sf-canvas';
 const wrap=(n,f)=>{const original=P[n];P[n]=function(...args){if(active(this))f(this,args);return Reflect.apply(original,this,args);};};
 const map=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
 for(const n of ['clearRect','fillRect'])wrap(n,(c,[x,y,w,h])=>{const t=c.getTransform();if(Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3)frames.set(c.canvas,[]);});
 wrap('fillText',(c,[text,x,y,maxWidth])=>{const a=frames.get(c.canvas);if(a){const m=c.measureText(text),scale=Number.isFinite(maxWidth)&&m.width>0?Math.min(1,maxWidth/m.width):1;a.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft*scale,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight*scale,y+m.actualBoundingBoxDescent)});}});
 window.__f02OfflineInk=()=>frames.get(document.querySelector('[data-testid=sf-canvas]'))||[];
}
const browser=await launchBrowser(),sizes=[{width:390,height:844},{width:1024,height:571},{width:1280,height:720}];
const physical=q=>q;
try{
 for(const viewport of sizes){const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 await context.addInitScript(offlineInkHook);
 const page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
 const cv=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters'),panel=page.getByTestId('sf-parameter-panel');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.thermalRendered||'null'));
 const checkInk=async(row,tag)=>{
 const ink=await cv.evaluate(c=>({width:c.getBoundingClientRect().width,height:c.getBoundingClientRect().height,labels:window.__f02OfflineInk()}));
 const issues=[];for(const t of ink.labels)if(t.a.x<-.5||t.b.x>ink.width+.5||t.a.y<-.5||t.b.y>ink.height+.5)issues.push({kind:'clip',text:t.text,a:t.a,b:t.b});
 for(let i=0;i<ink.labels.length;i++)for(let j=i+1;j<ink.labels.length;j++){const a=ink.labels[i],b=ink.labels[j],w=Math.min(a.b.x,b.b.x)-Math.max(a.a.x,b.a.x),h=Math.min(a.b.y,b.b.y)-Math.max(a.a.y,b.a.y);if(w>.5&&h>.5)issues.push({kind:'overlap',a:a.text,b:b.text,w,h});}
 row.checks.push({tag,ink,issues});assert.ok(ink.labels.length>=5,'missing real offline ink');
 assert.deepEqual(issues,[],JSON.stringify({id:row.id,tag,issues}));
 };
 const shot=async(row,tag)=>{const file=viewport.width+'-'+row.theme+'-'+row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await page.screenshot({path:out+'/'+file,animations:'disabled'}))});};
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});assert.equal(await page.evaluate(()=>navigator.onLine),false);
 for(const theme of ['chalkboard','projector']){
 if(theme==='projector'){await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 for(const id of ids){const row={id,theme,viewport,status:'HOLD',images:[],errors:[],checks:[]};report.rows.push(row);
 try{
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();const btn=page.getByTestId('sf-f02-presets');await btn.selectOption(id);await settle();assert.equal(await btn.inputValue(),id);
 if(viewport.width===390)await toggle.click();await cv.scrollIntoViewIfNeeded();await settle();const s=await read();verify(s);assert.equal(s.mode,modes[ids.indexOf(id)]);assert.equal(s.t,0);row.initial=s;
 const rect=await cv.boundingBox();assert.ok(rect.y>=-1&&rect.y+rect.height<=viewport.height+1,'canvas inaccessible');await shot(row,'initial');await checkInk(row,'initial');
 let step=s;
 const play=page.getByTestId('sf-play-pause'),one=page.getByRole('button',{name:'单步',exact:true});
 if(s.mode==='kinetic-md-box'){await one.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.thermalRendered).t>0);await settle();step=await read();verify(step);await play.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.thermalRendered).t>.5);await play.click();await settle();step=await read();verify(step);await cv.scrollIntoViewIfNeeded();await shot(row,'paused');await checkInk(row,'paused');}
 else{assert.ok(await play.isDisabled()&&await one.isDisabled());assert.deepEqual(await read(),s);}
 row.step=step;

 if(s.mode==='kinetic-md-box'||s.cycle.valid){
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 row.layers=[];for(const lid of ['mainView','histogramOrTrail']){
 const box=page.getByTestId('sf-layer-'+lid);await box.scrollIntoViewIfNeeded();await settle();assert.ok(await box.isChecked());
 const before=await cv.evaluate(c=>c.toDataURL());await box.uncheck();await settle();const hidden=await cv.evaluate(c=>c.toDataURL());assert.notEqual(hidden,before);await box.check();await settle();assert.equal(await cv.evaluate(c=>c.toDataURL()),before);assert.deepEqual(await read(),step);row.layers.push({lid,before:hash(before),hidden:hash(hidden)});
 }
 }else row.layerApplicability='invalid cycle no PV/ledger layer to hide';
 if(s.mode==='kinetic-md-box')await page.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.deepEqual(physical(await read()),physical(s));
 row.status='PASS_SCOPED';
 }catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
 }}
 }finally{await context.close();}}
 assert.equal(report.rows.length,42);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED').map(r=>({id:r.id,theme:r.theme,viewport:r.viewport,errors:r.errors}))));report.status='PASS_SCOPED';
}finally{await browser.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));fs.writeFileSync(out+'/SHA256SUMS',fs.readdirSync(out).filter(n=>n!=='SHA256SUMS').sort().map(n=>hash(fs.readFileSync(out+'/'+n))+'  '+n).join('\n')+'\n');}
