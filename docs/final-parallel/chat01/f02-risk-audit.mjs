import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-f02-risk-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,process.env.PRODUCT_SHA);assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||p.startsWith('.github/workflows/')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);

const model='thermo-cycles-kinetic-md',ids=['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'];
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

function verify(s){
assert.ok(s&&modes.includes(s.mode));if(s.mode==='kinetic-md-box'){const q=sample(s,{kineticEnergy:s.initialKineticEnergy});const mean=s.gasSpeeds.reduce((a,b)=>a+b,0)/s.gasSpeeds.length,ms=s.gasSpeeds.reduce((a,b)=>a+b*b,0)/s.gasSpeeds.length;relative(s.meanSpeed,mean);relative(s.rmsSpeed,Math.sqrt(ms));relative(s.temperatureProxy,ms/2);const speeds=[...s.gasSpeeds].sort((a,b)=>a-b),n=speeds.length;let d=0;for(let i=0;i<n;i++){const f=1-Math.exp(-(speeds[i]**2)/ms);d=Math.max(d,Math.abs(i/n-f),Math.abs((i+1)/n-f));}relative(s.maxwellKs,d);return q;}return checkCycle(s);
}
function paintHook(){
 const P=CanvasRenderingContext2D.prototype,frames=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(n,f)=>{const o=P[n];P[n]=function(...a){if(active(this))f(this,a);return Reflect.apply(o,this,a);};};
 const map=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
 for(const n of ['clearRect','fillRect'])wrap(n,(c,[x,y,w,h])=>{const t=c.getTransform();if(Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3)frames.set(c.canvas,[]);});
 wrap('fillText',(c,[text,x,y,maxWidth])=>{const a=frames.get(c.canvas);if(a){const m=c.measureText(text),scale=Number.isFinite(maxWidth)&&m.width>0?Math.min(1,maxWidth/m.width):1;a.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft*scale,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight*scale,y+m.actualBoundingBoxDescent),font:c.font,maxWidth});}});
 window.__f02Ink=()=>frames.get(document.querySelector('[data-testid=simulation-canvas]'))||[];
}
fs.mkdirSync(out,{recursive:true});const site=await startDistServer(),browser=await launchBrowser(),report={source,build,mode,theme,rows:[],errors:[],external:[],status:'RUNNING'};
const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});await context.addInitScript(paintHook);
const page=await context.newPage();page.setDefaultTimeout(16000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
const cv=page.getByTestId('simulation-canvas'),menu=page.getByTestId('preset-select'),panel=page.getByTestId('right-control-panel');
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.thermalRendered||'null'));
const shot=async(row,tag,loc=page)=>{const file=row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await loc.screenshot({path:out+'/'+file,animations:'disabled'}))});};
const ensure=async()=>{if(!await menu.isVisible())await page.getByTestId('rail-btn-parameters').click();await menu.waitFor();};
const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
const choose=async(id)=>{await ensure();await selectPreset(page,id,true);await page.waitForFunction(m=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null')?.mode===m,modes[ids.indexOf(id)]);await settle();const s=await read();assert.equal(s.t,0);verify(s);return s;};
const themeSet=async()=>{if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}};
const physics=s=>s;
async function capture(row,tag){
 await settle();const s=await read();verify(s);
 const g=await cv.evaluate(n=>({rect:n.getBoundingClientRect().toJSON(),ink:window.__f02Ink(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return[];const r=e.getBoundingClientRect(),st=getComputedStyle(e);return r.width>0&&r.height>0&&st.visibility!=='hidden'?[{id,...r.toJSON()}]:[];})}));
 const issues=[],important=g.ink;
 for(const t of important){const l=g.rect.left+t.a.x,r=g.rect.left+t.b.x,top=g.rect.top+t.a.y,b=g.rect.top+t.b.y;
  if(t.a.x<-.5||t.b.x>g.rect.width+.5||t.a.y<-.5||t.b.y>g.rect.height+.5)issues.push({kind:'text-clip',text:t.text,a:t.a,b:t.b});
  if(g.masks.some(m=>l<m.right-1&&r>m.left+1&&top<m.bottom-1&&b>m.top+1))issues.push({kind:'text-mask',text:t.text});}
 // Inspect all measured text, including numeric ticks. Subpixel contact is not an ink intersection.
 for(let i=0;i<important.length;i++)for(let j=i+1;j<important.length;j++){const a=important[i],b=important[j],w=Math.min(a.b.x,b.b.x)-Math.max(a.a.x,b.a.x),h=Math.min(a.b.y,b.b.y)-Math.max(a.a.y,b.a.y);if(w>.5&&h>.5)issues.push({kind:'text-overlap',a:a.text,b:b.text,w,h});}
 assert.ok(important.length>=5,'missing actual thermal diagram ink');
 row.checks.push({tag,state:s,geom:g,issues});await shot(row,tag);return s;
}
async function open(){await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await themeSet();}
async function change(key,value){await ensure();const input=page.locator('#param-'+key);if(!await input.isVisible()){const d=panel.locator('details').filter({has:input});if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();}if(typeof value==='number')await input.fill(String(value));else await input.selectOption(value);await settle();const q=await read();verify(q);return q;}

async function exportNative(row,tag){
 const state=await read();await page.getByTestId('btn-export-studio').click();const preview=page.getByTestId('svg-preview-box');await preview.waitFor();await settle();await shot(row,'native-'+tag,preview);
 const dp=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();const dl=await dp,file=row.id+'-native-'+tag+'.svg';await dl.saveAs(out+'/'+file);const xml=fs.readFileSync(out+'/'+file,'utf8');assert.ok(xml.includes('<svg')&&xml.includes('<text')&&!/NaN|Infinity|<script\b/.test(xml));const native={file,sha256:hash(xml),state,tag};
 const svg=await preview.locator('svg').evaluate(e=>{const v=e.viewBox.baseVal;return {v:{x:v.x,y:v.y,w:v.width,h:v.height},texts:[...e.querySelectorAll('text')].map(t=>{const b=t.getBBox();return {text:t.textContent,x:b.x,y:b.y,w:b.width,h:b.height,size:Number(t.getAttribute('font-size'))};}),circleCount:e.querySelectorAll('circle').length};});native.svg=svg;assert.ok(svg.texts.length>4);assert.ok(svg.texts.every(t=>t.size>=14)&&svg.texts.some(t=>t.size>=18),'print hierarchy missing');for(let i=0;i<svg.texts.length;i++)for(let j=i+1;j<svg.texts.length;j++){const a=svg.texts[i],b=svg.texts[j];assert.ok(a.x+a.w<=b.x+1||b.x+b.w<=a.x+1||a.y+a.h<=b.y+1||b.y+b.h<=a.y+1,'native label overlap '+JSON.stringify({a,b}));}assert.deepEqual(svg.texts.filter(t=>t.x<svg.v.x-1||t.y<svg.v.y-1||t.x+t.w>svg.v.x+svg.v.w+1||t.y+t.h>svg.v.y+svg.v.h+1),[],'native label clipping');
 await page.getByTestId('btn-close-export-studio').click();assert.deepEqual(await read(),state,'native export changed state');row.native.push(native);
}
try{
for(const id of ids){const row={id,status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(row);
try{await open();const init=await choose(id);if(mode==='desktop'&&theme==='chalkboard'){row.native=[];await exportNative(row,'initial');}await hide();await capture(row,'workbench');await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await capture(row,'classroom'),init);
const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
if(init.mode==='kinetic-md-box'&&((mode==='phone')||(mode==='desktop'&&theme==='chalkboard'))){
 await play.click();const trace=await page.evaluate(async()=>{const a=[],deadline=performance.now()+26000;while(performance.now()<deadline){const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null');if(s&&(!a.length||s.t>a.at(-1).t+1e-8)){a.push(s);if(s.t>=1.2)break;}await new Promise(r=>setTimeout(r,45));}return a;});if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle();assert.ok(trace.length>=4&&trace.at(-1).t>=1.2);for(const s of trace)verify(s);row.trace=trace;await capture(row,'dynamic');
}else if(init.mode!=='kinetic-md-box')assert.ok(await play.isDisabled());
await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
if(mode==='desktop'&&theme==='chalkboard'&&init.mode==='kinetic-md-box'){await exportNative(row,'late');}
row.status=row.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';
}catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
const row={id:'stock-story',status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(row);
try{await open();await ensure();const options=await menu.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value));assert.deepEqual([...options].sort(),[...ids].sort());await hide();await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();const hud=page.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await hud.waitFor();await beats.first().waitFor();assert.equal(await beats.count(),7);
for(const [i,id] of options.entries()){await beats.nth(i).click();await page.waitForFunction(({i,m})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/7'&&JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null')?.mode===m,{i,m:modes[ids.indexOf(id)]});const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');if(await play.getAttribute('aria-label')==='暂停')await play.click();await settle();await capture(row,'beat-'+id);}
await page.getByTestId('btn-story-prev').click();await page.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='6/7');await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();row.status=row.checks.some(c=>c.issues.length)?'HOLD_VISUAL':'PASS_SCOPED';
}catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
assert.equal(report.rows.length,8);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.map(r=>({id:r.id,status:r.status,errors:r.errors,issues:r.checks.map(c=>({tag:c.tag,issues:c.issues}))}))));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
