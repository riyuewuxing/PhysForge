import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/chat02-session02-n02-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const product='56037d63b0362f2b55cbd8b2a153ba0c0892d1c4';
assert.equal(build.source,product);assert.equal(build.distSha256,'3c394adfcd2490d1059a6383eba0e034de7789ef207bc85cc512beefb28d3dae');
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/final-parallel/chat02/')||p.startsWith('.github/workflows/v4-final-chat02-')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const [width,height]=sizes[mode];fs.mkdirSync(out,{recursive:true});
const groups={
 'modern-photoelectric-compton':['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'],
 'modern-rutherford-bohr':['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'],
 'stse-tokamak-magnetic-mirror':['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']
};
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),arcs=new WeakMap();
 const fill=proto.fillRect,text=proto.fillText,arc=proto.arc;
 proto.arc=function(x,y,r,...a){const c=this.canvas,p=arcs.get(c),m=this.getTransform();if(p&&this.strokeStyle==='#ffffff'&&['#92400e','#fbbf24'].includes(this.fillStyle)){const b=c.getBoundingClientRect();p.push({x:(m.a*x+m.c*y+m.e)*b.width/c.width,y:(m.b*x+m.d*y+m.f)*b.height/c.height,r:(r+this.lineWidth/2)*Math.abs(m.a)*b.width/c.width});}return arc.call(this,x,y,r,...a)};
 proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,t=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*t.a-c.width)<3&&Math.abs(h*t.d-c.height)<3){frames.set(c,[]);arcs.set(c,[]);}return fill.call(this,x,y,w,h,...a)};
 proto.fillText=function(t,x,y,...a){const c=this.canvas,p=frames.get(c),m=this.getTransform();if(p){const b=c.getBoundingClientRect(),q=this.measureText(t),shrink=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,map=(x,y)=>[(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];const l=map(x-q.actualBoundingBoxLeft*shrink,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*shrink,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,left:l[0],top:l[1],right:r[0],bottom:r[1]})}return text.call(this,t,x,y,...a)};
 window.__chat02Read=()=>{
   const stage=document.querySelector('[data-testid=three-stage-container]'),cv=document.querySelector('[data-testid=simulation-canvas]'),e=stage?.getClientRects().length?stage:cv;
   if(!e)return null;const r=e.getBoundingClientRect();
   const raw=e.dataset.quantumRendered||e.dataset.atomicRendered||e.dataset.s01Rendered||e.getAttribute('data-s01-rendered');
   const view=e.dataset.quantumView||e.dataset.atomicView;
   const bounds=e.getAttribute('data-s01-screen-bounds');
   const masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock','mirror-loss-cone','s01-torus-status'].flatMap(id=>{const x=document.querySelector('[data-testid='+id+']');if(!x||!x.getClientRects().length||getComputedStyle(x).visibility==='hidden')return [];const q=x.getBoundingClientRect();return q.width&&q.height?[{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}]:[]});
   return raw?{state:JSON.parse(raw),view:view?JSON.parse(view):null,bounds:bounds?JSON.parse(bounds):null,canvas:{width:r.width,height:r.height},texts:e===cv?(frames.get(cv)||[]):[],sampleArcs:e===cv?(arcs.get(cv)||[]):[],masks,stage:e.dataset.testid}:null;
 };
}
const report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'};
const site=await startDistServer(),browser=await launchBrowser();
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=p=>p.evaluate(()=>window.__chat02Read());
const overlap=(a,b,pad=1)=>a.left<b.right-pad&&a.right>b.left+pad&&a.top<b.bottom-pad&&a.bottom>b.top+pad;
const clock=s=>s?.outerTime??s?.t;
const ready=p=>p.waitForFunction(()=>{const f=window.__chat02Read?.();return f?.state&&Number.isFinite(f.state.outerTime??f.state.t)&&f.canvas.width>0&&f.canvas.height>0;},{},{timeout:15000});
const theme=async(p,t)=>{if(await p.locator('html').getAttribute('data-theme')===t)return;await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,t);if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();};
async function photo(p,row,tag,expected){
 await ready(p);await settle(p);const f=await read(p),file=row.model+'--'+row.preset+'--'+tag+'.png';
 const rec={tag,file,sha256:hash(await p.screenshot({path:out+'/'+file,animations:'disabled'})),issues:[],frame:f};row.captures.push(rec);
 if(!f){rec.issues.push('no same-frame model state');return;}
 if(expected&&JSON.stringify(f.state)!==JSON.stringify(expected))rec.issues.push('physical state changed during layout/theme transition');
 const texts=f.texts.filter(t=>t.right-t.left>1&&t.bottom-t.top>1);
 if(f.stage==='simulation-canvas'&&row.model!=='stse-tokamak-magnetic-mirror'&&texts.length<10)rec.issues.push('missing actual glyph probe');
 for(const t of texts){
  if(t.left< -1||t.right>f.canvas.width+1||t.top< -1||t.bottom>f.canvas.height+1)rec.issues.push({type:'glyph-clip',text:t.text});
  for(const m of f.masks)if(overlap(t,m))rec.issues.push({type:'glyph-mask',text:t.text,mask:m.id});
 }
 for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++)if(overlap(texts[i],texts[j]))rec.issues.push({type:'glyph-pair',a:texts[i].text,b:texts[j].text});
 if(row.model==='modern-photoelectric-compton'&&f.state.mode==='photoelectric'){
  const samples=f.sampleArcs; if(samples.length!==1)rec.issues.push({type:'sample-marker-probe',count:samples.length});
  for(const a of samples)for(const t of texts.filter(t=>['-7','-3','0','3','6'].includes(t.text))){
    const dx=Math.max(t.left-a.x,0,a.x-t.right),dy=Math.max(t.top-a.y,0,a.y-t.bottom);
    if(Math.hypot(dx,dy)<a.r)rec.issues.push({type:'sample-tick-overlap',label:t.text,arc:a,box:t});
  }
 }
 if(row.model==='modern-rutherford-bohr'&&f.state.mode==='rutherford'&&f.canvas.width<=500&&f.canvas.height>=300&&f.canvas.height>=f.canvas.width*.85){
  const match=(prefix)=>texts.find(t=>t.text.startsWith(prefix)),center=t=>(t.left+t.right)/2;
  const left=['K =','b =','解析 θ','远区数值 θ','解析 r','数值最近点'].map(match);
  const right=['核尺度经过','当前 r','库仑力','相对能量漂移','演示 '].map(match);
  for(const list of [left,right]){
    if(list.some(t=>!t))rec.issues.push('missing ordered ledger value');
    else for(let i=1;i<list.length;i++)if(list[i].top<=list[i-1].bottom+1||Math.abs(center(list[i])-center(list[0]))>6)rec.issues.push({type:'ledger-order',a:list[i-1],b:list[i]});
  }
 }
 if(f.bounds){const b=f.bounds;if(!b.visible||b.left< -1||b.top< -1||b.right>f.canvas.width+1||b.bottom>f.canvas.height+1)rec.issues.push({type:'primary-clip',b});for(const m of f.masks)if(overlap(b,m,2))rec.issues.push({type:'primary-mask-bbox-review',mask:m.id});}
}
async function open(p,model,preset){
 await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(!await p.getByTestId('preset-select').count())await p.getByTestId('rail-btn-parameters').click();
 await selectPreset(p,preset,true);
 await p.waitForFunction(()=>{const s=window.__chat02Read?.()?.state;return s&&(s.outerTime??s.t)===0;});
 await settle(p);
}
async function hide(p){if(await p.getByTestId('btn-close-parameter-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();await settle(p);}
async function classroom(p){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();}
async function exit(p){await p.getByTestId('btn-exit-fullscreen-speech').click();await settle(p);}
function context(){return browser.newContext({viewport:{width,height},deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block'});}
async function run(model,preset,task){
 const row={model,preset,captures:[],errors:[],status:'HOLD'};report.rows.push(row);
 const ctx=await context();await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push({model,preset,message:e.message}));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
 try{await task(p,row);if(row.captures.length&&row.captures.every(x=>!x.issues.length))row.status='PASS_SCOPED';}
 catch(e){row.errors.push(String(e.stack??e));await photo(p,row,'HOLD').catch(()=>{});}
 finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report));}
}
function checkF04(s){
 const must=(ok,msg)=>{if(!ok)throw Error('F04 '+msg+' '+JSON.stringify(s));};
 const near=(a,b,tol=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b));
 must(near(s.t,s.outerTime,1e-10),'displayed frame time mismatch');
 if(s.mode==='rutherford'){
  const k=8.9875517923e9,e=1.602176634e-19,m=6.6446573357e-27,b=s.impactParamFm,a=k*2*s.targetZ*e*e/(2*s.alphaEnergyMev*1e6*e)/1e-15;
  const rmin=a+Math.hypot(a,b),theta=2*Math.atan2(a,Math.abs(b)),R=Math.max(180,2*rmin,1.8*Math.abs(b)),ecc=Math.hypot(a,b)/a;
  const u=Math.acosh((R/a-1)/ecc),speed=Math.sqrt(2*s.alphaEnergyMev*1e6*e/m)/1e7,flight=2*a*(ecc*Math.sinh(u)+u)/speed;
  const rr=Math.hypot(s.sampleXfm,s.sampleYfm),f=k*2*s.targetZ*e*e/(rr*1e-15)**2;
  must(near(s.analyticalAngleDeg,theta*180/Math.PI,1e-10)&&Math.abs(s.rutherfordAngleDeg*Math.PI/180-theta)<1e-4,'scattering angle');
  must(near(s.minDistanceFm,rmin,1e-10)&&Math.abs(s.numericalClosestFm-rmin)<1e-5,'closest approach');
  must(s.energyDriftRel<1e-6&&s.angularMomentumDriftRel<1e-8&&s.maxPositionErrorFm<1e-5,'independent RK45 invariants');
  must(near(s.timeOfFlight22,flight,1e-10)&&near(s.sampleTime22,s.t/3*flight,1e-9),'physical/demo time mapping');
  must(near(s.currentDistanceFm,rr)&&near(s.forceN,f)&&near(s.speedMps*s.speedMps*m/2/(s.alphaEnergyMev*1e6*e)+2*a/rr,1,1e-5),'actual radius force and instantaneous energy');
  if(b===0)must(s.sampleXfm<=-rmin+1e-5&&Math.abs(s.sampleYfm)<1e-7,'head-on crossed nucleus');
  must(!('bohrLinesCount'in s),'mixed Bohr readings');
 }else{
  const n=s.excitedLevelN,E=s.probeEnergyEv;
  must(s.t===0&&s.outerTime===0,'fake Bohr clock');
  must(s.totalCombinationLines===n*(n-1)/2&&s.maxSingleAtomLines===n-1&&s.bohrLinesCount===(s.populationMode==='ensemble'?n*(n-1)/2:n-1),'population spectrum');
  must(!('minDistanceFm'in s)&&!('rutherfordAngleDeg'in s),'mixed scattering readings');
  if(E>=13.6){
    must(s.ionized===1&&s.excitationAccepted===1&&!('reachedLevel'in s)&&near(s.ionizationExcessEv,E-13.6),'ionization budget');
    if(s.probeKind==='electron')must(!('residualElectronEv'in s),'invented electron energy partition');
    else must(near(s.residualElectronEv,E-13.6),'photoelectron excess');
  }else{
   const needs=Array.from({length:7},(_,i)=>({n:i+2,e:13.6*(1-1/(i+2)**2)}));
   const candidates=needs.filter(q=>s.probeKind==='photon'?Math.abs(q.e-E)<=.005+1e-12:q.e<=E);
   const q=s.probeKind==='photon'?candidates.sort((a,b)=>Math.abs(a.e-E)-Math.abs(b.e-E))[0]:candidates.at(-1);
   must(s.ionized===0&&s.excitationAccepted===Number(!!q)&&s.reachedLevel===(q?.n??1),'probe excitation');
   if(s.probeKind==='electron')must(near(s.residualElectronEv,E-(q?.e??0)),'electron residual');
   else if(q)must(near(s.absorbedEnergyEv,q.e)&&near(s.resonanceMismatchEv,E-q.e),'photon input rounding');
   else must(near(s.transmittedPhotonEv,E)&&!('residualElectronEv'in s),'unabsorbed photon');
  }
 }
 return s;
}
async function syncF04(page,offline,expected){
 const canvasId=offline?'sf-canvas':'simulation-canvas',canvas=page.getByTestId(canvasId);
 await page.waitForFunction(({canvasId,expected})=>{const s=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset.atomicRendered||'null');return s&&Object.entries(expected).every(([k,v])=>s[k]===v);},{canvasId,expected},{timeout:10000});
 const s=checkF04(JSON.parse(await canvas.getAttribute('data-atomic-rendered')));
 const input=key=>page.getByTestId((offline?'sf-param-':'param-slider-')+key);
 const play=offline?page.getByTestId('sf-play-pause'):page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
 const panel=page.getByTestId(offline?'sf-f04-readouts':'ode-readouts');
 await panel.waitFor({state:'visible'});
 const read=async(key,label,value)=>{
   const row=offline?page.getByTestId('sf-f04-'+key):panel.getByText(label,{exact:true}).locator('..').locator('span').last();
   await row.waitFor({state:'visible'});
   // DOM rounds to three decimals. Require actual content to match frame,
   // including the distinct physical nuclear time, not stale sampled values.
   const want=value.toFixed(3);
   await page.waitForFunction(({offline,key,label,want})=>{
     const node=offline?document.querySelector('[data-testid="sf-f04-'+key+'"]'):
       [...document.querySelectorAll('[data-testid="ode-readouts"] span')].find(e=>e.textContent===label)?.parentElement?.lastElementChild;
     return node?.textContent?.trim().startsWith(want);
   },{offline,key,label,want},{timeout:5000});
 };
 if(s.mode==='bohr'){
   if(!await play.isDisabled()||await input('impactParamFm').count())throw Error('F04 static controls not isolated');
   if(offline?await page.getByTestId('sf-uplot').isVisible():(await page.getByTestId('floating-scope-dock').count()||await page.getByTestId('btn-expand-oscilloscope').count()))throw Error('F04 irrelevant scope');
   await read('bohrLinesCount','实际选中谱线',s.bohrLinesCount);
   if(s.ionized===1)await read('ionizationExcessEv','电离总余能',s.ionizationExcessEv);
   if('residualElectronEv'in s)await read('residualElectronEv','电子剩余动能',s.residualElectronEv);
   if('reachedLevel'in s)await read('reachedLevel','探针终态 n',s.reachedLevel);
   else if(offline?await page.getByTestId('sf-f04-reachedLevel').count():await panel.getByText('探针终态 n',{exact:true}).count())throw Error('F04 false ionized terminal level');
 }else{
   if(await play.isDisabled()||await input('probeEnergyEv').count())throw Error('F04 scatter controls not isolated');
   await read('minDistanceFm','解析最近距离',s.minDistanceFm);
   await read('currentDistanceFm','当前核距 r',s.currentDistanceFm);
   await read('sampleTime22','实际经过核尺度时间',s.sampleTime22);
 }
 return s;
}

try{
 const model='modern-rutherford-bohr',ids=groups[model];
 if(mode==='phone'){
  // Latest product only changes Rutherford portrait camera, not Bohr.
  await run(model,ids[0],async(p,row)=>{
   await open(p,model,ids[0]);const initial=await syncF04(p,false,{mode:'rutherford',t:0});await hide(p);
   for(const th of ['chalkboard','projector']){
    await theme(p,th);await photo(p,row,th+'-workbench',initial);await classroom(p);await photo(p,row,th+'-classroom',initial);
    await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});await beats.first().waitFor();await beats.first().click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/3'&&window.__chat02Read?.()?.state?.t===0);
    await photo(p,row,th+'-rutherford-stock',initial);
    await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await exit(p);
   }
  });
 }else{
  // Boundary controls specific to each Bohr row; actual frame/readouts and physical oracle.
  const cases={
   'bohr-balmer-ensemble-vs-single':[{populationMode:'single-atom'},{excitedLevelN:8},{populationMode:'ensemble'},{probeEnergyEv:10.2},{probeEnergyEv:10.22}],
   'bohr-photon-vs-electron-excitation':[{probeKind:'photon'},{probeEnergyEv:10.2},{probeEnergyEv:14.6},{probeKind:'electron'},{probeEnergyEv:8},{probeEnergyEv:12.5}]
  };
  for(const [id,steps] of Object.entries(cases))await run(model,id,async(p,row)=>{
   await open(p,model,id);
   const initial=await syncF04(p,false,{mode:'bohr'});row.initial=initial;row.transitions=[];
   const show=async()=>{if(!await p.getByTestId('right-control-panel').isVisible())await p.getByTestId('rail-btn-parameters').click();};
   const set=async(k,v)=>{await show();const details=p.locator('details').filter({hasText:'更多参数与图层'});const e=typeof v==='string'?p.locator('#param-'+k):p.getByTestId('param-slider-'+k);if(!await e.isVisible()&&await details.count()&&!await details.first().evaluate(d=>d.open))await details.first().locator('summary').click();if(typeof v==='string')await e.selectOption(v);else await e.fill(String(v));};
   await hide(p);await photo(p,row,'initial',initial);
   for(const [idx,step] of steps.entries()){
    for(const [k,v] of Object.entries(step))await set(k,v);
    const s=await syncF04(p,false,step);row.transitions.push({step,state:s});await hide(p);await photo(p,row,'boundary-'+(idx+1),s);
   }
   const keys=[...new Set(steps.flatMap(Object.keys))];for(const k of keys)await set(k,initial[k]);
   const restored=await syncF04(p,false,Object.fromEntries(keys.map(k=>[k,initial[k]])));assert.deepEqual(restored,initial);
   await hide(p);await photo(p,row,'restored',initial);row.restored=true;
  });
 }
 report.status=report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.errors.length&&!report.external.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.rows.length,mode==='phone'?1:2);assert.equal(report.status,'PASS_SCOPED');
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report));}
