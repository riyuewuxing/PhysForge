import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';
const mode=process.argv[2],theme=process.argv[3],root='apps/web/dist',out='artifacts/chat01-x02-controls-final-'+mode+'-'+theme;
const sizes={phone:{width:390,height:844},compact:{width:1024,height:571},mid:{width:1280,height:720},desktop:{width:1920,height:1080},large:{width:2560,height:1440},uhd:{width:3840,height:2160}};
const cfg=sizes[mode];assert.ok(cfg&&['chalkboard','projector'].includes(theme));
const hash=b=>createHash('sha256').update(b).digest('hex'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));assert.equal(build.source,process.env.PRODUCT_SHA);assert.ok(execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat01/')||p.startsWith('.github/workflows/')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);
const model='exp-electrical-error-lab',ids=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
const modes=['emf-inner-outer','half-bias-rg','bulb-iv-curve','caliper-micrometer'];
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),JSON.stringify({a,b}));
function verify(q){
 assert.ok(q&&modes.includes(q.mode));
 const outer=q.emfWiring==='voltmeter-across-source';
 near(q.emf.eFittedV,outer?q.E*q.rV/(q.rV+q.r):q.E);
 near(q.emf.rFittedOhm,outer?q.r*q.rV/(q.rV+q.r):q.r+q.rA);
 for(const p of q.emf.uiCurve)near(p.voltageV,outer?q.E-q.r*(p.currentA+p.voltageV/q.rV):q.E-(q.r+q.rA)*p.currentA);
 const h=q.half,Rg=h.rgTrueOhm,R1=h.rSeriesR1Ohm,R2=h.rgMeasuredOhm;
 near(R2,R1*Rg/(R1+Rg));const Rp=Rg*R2/(Rg+R2);near(q.halfSupply*Rp/(R1+Rp)/Rg,.5*q.halfSupply/(R1+Rg));
 for(const p of [...q.bulbCurve,q.bulb]){
  const U=p.voltageV,I=p.currentA,f=p.tap;near(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(f===1)near(U,q.E);else if(f===0&&q.bulbWiring==='voltage-divider')near(U,0);else if(q.bulbWiring==='voltage-divider')near((q.E-U)/((1-f)*q.R)-U/(f*q.R),I,1e-6);else near(q.E-U,I*(1-f)*q.R,1e-6);
 }
 const d=q.instrument,v=Math.round(q.targetV*q.N),m=Math.round(q.targetM*100);
 near(d.vernierReadoutMm,v/q.N);near(d.microReadoutMm,m/100);
 assert.equal(d.vernierMainMm,Math.floor(v/q.N));assert.equal(d.vernierCoincidentIndex,v%q.N);
 assert.equal(d.microFixedHalfMmCount,Math.floor(m/50));assert.equal(d.microThimbleDiv,m%50);
 near(d.vernierQuantErrorMm,Math.abs(v/q.N-q.targetV));near(d.microQuantErrorMm,Math.abs(m/100-q.targetM));
}
function paintHook(){
 const P=CanvasRenderingContext2D.prototype,frames=new WeakMap(),active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(n,f)=>{const o=P[n];P[n]=function(...a){if(active(this))f(this,a);return Reflect.apply(o,this,a);};};
 const map=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
 for(const n of ['clearRect','fillRect'])wrap(n,(c,[x,y,w,h])=>{const t=c.getTransform();if(Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3)frames.set(c.canvas,[]);});
 wrap('fillText',(c,[text,x,y])=>{const a=frames.get(c.canvas);if(a){const m=c.measureText(text);a.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent),font:c.font});}});
 window.__x02Ink=()=>frames.get(document.querySelector('[data-testid=simulation-canvas]'))||[];
}
fs.mkdirSync(out,{recursive:true});const site=await startDistServer(),browser=await launchBrowser(),report={source,build,mode,theme,rows:[],errors:[],external:[],status:'RUNNING'};
const context=await browser.newContext({viewport:cfg,deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});await context.addInitScript(paintHook);
const page=await context.newPage();page.setDefaultTimeout(16000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
const cv=page.getByTestId('simulation-canvas'),menu=page.getByTestId('preset-select'),panel=page.getByTestId('right-control-panel');
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=()=>cv.evaluate(n=>JSON.parse(n.dataset.electricalErrorRendered||'null'));
const shot=async(row,tag,loc=page)=>{const file=row.id+'-'+tag+'.png';row.images.push({file,sha256:hash(await loc.screenshot({path:out+'/'+file,animations:'disabled'}))});};
const ensure=async()=>{if(!await menu.isVisible())await page.getByTestId('rail-btn-parameters').click();await menu.waitFor();};
const hide=async()=>{if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();await settle();};
const choose=async(id)=>{await ensure();await selectPreset(page,id,true);await page.waitForFunction(m=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.electricalErrorRendered||'null')?.mode===m,modes[ids.indexOf(id)]);await settle();const s=await read();assert.equal(s.t,0);verify(s);return s;};
const themeSet=async()=>{if(await page.locator('html').getAttribute('data-theme')!==theme){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}};
const physics=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!['caliperHandle','microHandle','pxPerCaliperMm','pxPerMicroMm'].includes(k)));
async function capture(row,tag){
 await settle();const s=await read();verify(s);
 const g=await cv.evaluate(n=>({rect:n.getBoundingClientRect().toJSON(),ink:window.__x02Ink(),masks:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock','stage-tool-dock'].flatMap(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return[];const r=e.getBoundingClientRect(),st=getComputedStyle(e);return r.width>0&&r.height>0&&st.visibility!=='hidden'?[{id,...r.toJSON()}]:[];})}));
 const issues=[],important=g.ink.filter(t=>!(/^[\d.−-]+$/.test(t.text)));
 for(const t of important){const l=g.rect.left+t.a.x,r=g.rect.left+t.b.x,top=g.rect.top+t.a.y,b=g.rect.top+t.b.y;
  if(t.a.x<-.5||t.b.x>g.rect.width+.5||t.a.y<-.5||t.b.y>g.rect.height+.5)issues.push({kind:'text-clip',text:t.text,a:t.a,b:t.b});
  if(g.masks.some(m=>l<m.right-1&&r>m.left+1&&top<m.bottom-1&&b>m.top+1))issues.push({kind:'text-mask',text:t.text});}
 assert.ok(important.length>=5,'missing actual electrical diagram ink');
 row.checks.push({tag,state:s,geom:g,issues});await shot(row,tag);return s;
}
async function open(){await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await themeSet();}
async function change(key,value){await ensure();const input=page.locator('#param-'+key);if(!await input.isVisible()){const d=panel.locator('details').filter({has:input});if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();}if(typeof value==='number')await input.fill(String(value));else await input.selectOption(value);await settle();const q=await read();verify(q);return q;}

try{
for(const id of ids){const row={id,status:'HOLD',images:[],checks:[],errors:[]};report.rows.push(row);
try{await open();const init=physics(await choose(id));const detail=panel.locator('details').filter({hasText:'图层'}),box=panel.getByRole('checkbox',{name:'MNA 误差曲线 / 刻度尺视图',exact:true});
const reopen=async()=>{await ensure();if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();await box.scrollIntoViewIfNeeded();};
const sample=async()=>{await hide();await page.mouse.move(5,5);await page.waitForTimeout(220);await settle();return cv.evaluate(c=>c.toDataURL());};
await reopen();assert.ok(await box.isChecked());const before=await sample();await reopen();await box.uncheck();const hidden=await sample();await reopen();await box.check();const restored=await sample();assert.notEqual(hash(before),hash(hidden));assert.equal(hash(restored),hash(before));assert.deepEqual(physics(await read()),init);row.layer={before:hash(before),hidden:hash(hidden),restored:hash(restored)};
if(id===ids[3]){
 const base=await read(),r=await cv.boundingBox();let point;
 for(const [fx,fy] of [[.15,.12],[.75,.15],[.15,.45],[.6,.25],[.25,.6],[.7,.55]]){const x=r.x+r.width*fx,y=r.y+r.height*fy;if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='simulation-canvas',{x,y}))continue;await page.mouse.move(x,y);await settle();if(await cv.evaluate(c=>c.style.cursor)==='grab'){point={x,y};break;}}
 assert.ok(point);await page.mouse.down();await page.mouse.move(point.x+20,point.y+14,{steps:5});await page.mouse.up();await settle();const pan=await read();near(pan.caliperHandle.x-base.caliperHandle.x,20,.05);near(pan.caliperHandle.y-base.caliperHandle.y,14,.08);assert.deepEqual(physics(pan),init);
 await page.mouse.wheel(0,-100);await settle();const zoom=await read();assert.ok(zoom.pxPerCaliperMm>pan.pxPerCaliperMm*1.05);assert.deepEqual(physics(zoom),init);await shot(row,'camera');
 await page.getByTestId('btn-reset-view').click();await settle();const reset=await read();near(reset.pxPerCaliperMm,base.pxPerCaliperMm);near(reset.caliperHandle.x,base.caliperHandle.x,.005);near(reset.caliperHandle.y,base.caliperHandle.y,.005);assert.deepEqual(physics(reset),init);row.camera={base,pan,zoom,reset};
 row.drags=[];for(const [h,k,scale] of [['caliperHandle','vernierReadoutMm','pxPerCaliperMm'],['microHandle','microReadoutMm','pxPerMicroMm']]){
 const q=await read(),rect=await cv.boundingBox(),x=rect.x+q[h].x,y=rect.y+q[h].y;assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),{x,y}),'simulation-canvas');
 await page.mouse.move(x,y);await settle();await page.mouse.down();await page.mouse.move(x+q[scale]*2,y,{steps:8});await page.mouse.up();await page.mouse.move(5,5);await settle();const z=await read();verify(z);near(z.instrument[k],q.instrument[k]+2,1e-5);row.drags.push({handle:h,before:q,after:z});await shot(row,h);
 }
}
await shot(row,'restored');row.status='PASS_SCOPED';
}catch(e){row.errors.push(String(e.stack||e));await shot(row,'HOLD').catch(()=>{});}
}
assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),JSON.stringify(report.rows.filter(r=>r.status!=='PASS_SCOPED')));report.status='PASS_SCOPED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();await new Promise(r=>site.server.close(r));}
