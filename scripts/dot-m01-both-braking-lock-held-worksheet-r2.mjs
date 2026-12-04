import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='f759497ca56bb4075488dce503bc79a4d7318bc3';
const model='mech-kinematics-chase',stock='both-braking-lock',extent=62.4,meet=4.5-Math.sqrt(1/6);
const md='simulations/'+model+'/',dir=path.resolve('artifacts/v4-m01-both-braking-lock-held-worksheet-r2'),dist=path.resolve('apps/web/dist');
const params={scenario:'two-stage-overtake',vA0:24,aA:-6,reactionTime:0.5,xB0:35,vB0:14,aB:-4};
fs.mkdirSync(dir,{recursive:true});
const f=n=>path.join(dir,n),sha=b=>createHash('sha256').update(b).digest('hex');
const jd=(n,x)=>fs.writeFileSync(f(n),JSON.stringify(x,null,2)+'\n');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={head:git('rev-parse','HEAD'),base,run:process.env.GITHUB_RUN_ID,stock,model,params,phases:[],failure:[],
 physics:{tReaction:.5,tB:3.5,tMeet:meet,tA:4.5,xAStop:60,xBStop:59.5},scope:'Ideal classroom 1D traces, not road rules or a collision/impulse model.'};
const save=()=>jd('report.json',report);
const tid=(p,k)=>p.getByTestId(k);
const near=(a,b,d=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<d,a+' vs '+b);
const summary=(b,n)=>({name:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>summary(await p.screenshot({path:f(n)}),n);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const current=(p,k='simulation-canvas')=>tid(p,k).evaluate(a=>JSON.parse(a.dataset.chaseRendered??'null'));
const ready=(p,condition,k='simulation-canvas')=>p.waitForFunction(({k,c})=>{
 const a=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.chaseRendered??'null');
 return a&&(c.t===undefined||Math.abs(c.t-a.t)<1e-9)&&(c.min===undefined||a.t>=c.min)&&
  (c.stops===undefined||[a.aStopped,a.bStopped].join('')===c.stops);
},{k,c:condition});
function check(s){
 const t=s.t,u=Math.max(0,Math.min(4,t-.5)),w=Math.min(3.5,t);
 const xA=24*Math.min(.5,t)+24*u-3*u*u,xB=35+14*w-2*w*w,vA=24-6*u,vB=14-4*w,d=xB-xA;
 const ex={xA,xB,vA,vB,deltaX:d,deltaV:vA-vB,gap:Math.abs(d),minGap:t<meet?Math.abs(d):0,aA:t<.5||t>=4.5?0:-6,aB:t<3.5?-4:0,
   meetCount:+(t>=meet),coVelocityCount:+(t>=4.5),aStopped:+(t>=4.5),bStopped:+(t>=3.5)};
 let r=0;
 for(const k in ex){near(s[k],ex[k]);r=Math.max(r,Math.abs(s[k]-ex[k]));}
 if(t>=meet)near(s.firstMeetTime,meet,1e-12);
 if(t>=4.5)near(s.firstCoVelocityTime,4.5,1e-12);
 return r;
}
function body(v,c,s){
 const ppm=.24*Math.min(v.width,v.height)*v.scale,lane=extent*.085,mark=Math.max(1,Math.min(3,v.width/1280,v.height/720));
 const w=Math.max(24*mark,Math.min(44*mark,extent*.065*ppm));
 const x0=c.left+.45*v.width+v.offsetX,y0=c.top+.5*v.height+v.offsetY;
 return [{id:'A',x:x0+s.xA*ppm,y:y0-lane*ppm,w},{id:'B',x:x0+s.xB*ppm,y:y0+lane*ppm,w}];
}
async function view(p,k='simulation-canvas'){
 const x=await tid(p,k).evaluate(el=>{
   const rect=b=>{const q=b?.getBoundingClientRect();return q&&q.width&&q.height?{left:q.left,top:q.top,right:q.right,bottom:q.bottom,width:q.width,height:q.height}:null;};
   const q=n=>document.querySelector('[data-testid="'+n+'"]');
   const boxes=Object.fromEntries(['fullscreen-formula','fullscreen-controls','fullscreen-title','story-hud','floating-scope-dock','right-control-panel'].map(n=>[n,rect(q(n))]));
   const formulas=[...(q('fullscreen-formula')??q('formula-card'))?.querySelectorAll('annotation[encoding="application/x-tex"]')??[]].map(a=>a.textContent);
   return {s:JSON.parse(el.dataset.chaseRendered??'null'),v:JSON.parse(el.dataset.chaseViewport??'null'),auto:el.dataset.chaseAutoFit,
     c:rect(el),boxes,formulas,viewport:[innerWidth,innerHeight,devicePixelRatio]};
 });
 if(x.v)x.bodies=body(x.v,x.c,x.s).map(o=>{
   const isect=(r)=>r?Math.max(0,Math.min(o.x+o.w*.5,r.right)-Math.max(o.x-o.w*.5,r.left))*Math.max(0,Math.min(o.y+o.w*.22,r.bottom)-Math.max(o.y-o.w*.28,r.top)):0;
   return {...o,fit:o.x-o.w*.5>=x.c.left&&o.x+o.w*.5<=x.c.right&&o.y-o.w*.28>=x.c.top&&o.y+o.w*.22<=x.c.bottom,
      formulaOverlap:isect(x.boxes['fullscreen-formula']),hudOverlap:isect(x.boxes['story-hud'])};
 });
 return x;
}
const expectPreset=p=>tid(p,'preset-select').inputValue();
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
 const row=tid(p,'preset-select');await row.focus();await p.keyboard.press('End');
 await ready(p,{t:0,stops:'00'});await settle(p);
 assert.equal(await expectPreset(p),stock,'trusted native select keyboard End really picked factory third row');
 const s=await current(p);assert.equal(s.xB,35);assert.equal(s.vA,24);check(s);
}
let browser,server,origin;
async function phase(name,size,fn,offline=false){
 const r={name,size,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport:{width:size[0],height:size[1]},screen:{width:size[0],height:size[1]},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(14000);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
   window.__stockInput=[];
   for(const k of ['pointerdown','click','change','keydown'])document.addEventListener(k,e=>{
     const el=e.target.closest('[data-testid],button,select,input,summary');
     if(el&&window.__stockInput.length<190)window.__stockInput.push({k,id:el.getAttribute('data-testid')??el.getAttribute('aria-label')??el.closest('label')?.innerText??el.innerText,
       trusted:e.isTrusted,key:e.key,value:el.value,checked:el.type==='checkbox'?el.checked:undefined});
   },true);
 });
 try{
   await fn(p,r,ctx);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.actionStatus='RAW_RECORDED_PENDING_ORIGINAL_REVIEW';
 }catch(e){
   r.actionStatus='RED_OR_PARTIAL';r.error=String(e.stack??e);report.failure.push({name,error:r.error});
   r.firstFail=await shot(p,name+'-first-stop.png').catch(()=>null);
 }finally{r.input=await p.evaluate(()=>window.__stockInput).catch(()=>[]);save();await ctx.close();}
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,id,n){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);
 await d.saveAs(f(n));return summary(fs.readFileSync(f(n)),n);
}
async function exportStock(p,r,n,source=false){
 await openExport(p);
 if(source){
  await tid(p,'tab-export-media').click();
  r.scene=await download(p,'btn-export-preset-json','actual-both-braking-scene.json');
  const q=JSON.parse(fs.readFileSync(f(r.scene.name),'utf8'));
  assert.equal(q.modelId,model);for(const k in params)assert.equal(q.params[k],params[k]);r.sceneDoc=q;save();
 }
 await tid(p,'tab-export-svg').click();
 await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const s=await download(p,'btn-download-svg',n);
 await tid(p,'btn-close-export-studio').click();await settle(p);return s;
}
const plot=p=>tid(p,'uplot-container').evaluate(el=>{
 const d=el.closest('[data-testid="floating-scope-dock"]');
 return {a:el.dataset.plotChannelA,b:el.dataset.plotChannelB,n:+el.dataset.sampleCount,t:+el.dataset.lastSampleT,units:d.dataset.scopeUnits,
   title:['a','b'].map(k=>d.querySelector('[data-testid="scope-channel-'+k+'"]')?.title),ink:!!el.querySelector('.uplot canvas')};
});
const lines=async(p,k='chase-')=>{
 const keys=['deltaX','gap','minGap','firstCoVelocityTime','firstMeetTime'];
 return Object.fromEntries(await Promise.all(keys.map(async n=>[n,await tid(p,k+n).innerText()])));
};
async function setChannel(p,k,val){
 const a=tid(p,'scope-channel-'+k);assert.equal(await a.evaluate(el=>el.tagName),'BUTTON');
 for(let n=0;n<11&&await a.getAttribute('data-channel-key')!==val;n++){await a.click();await settle(p);}
 assert.equal(await a.getAttribute('data-channel-key'),val);
}
async function backing(p,n){
 const s=await tid(p,'simulation-canvas').evaluate(el=>({state:JSON.parse(el.dataset.chaseRendered),viewport:el.dataset.chaseViewport,src:el.toDataURL('image/png').split(',')[1]}));
 const b=Buffer.from(s.src,'base64');fs.writeFileSync(f(n),b);const {state,viewport}=s;return {state,viewport,...summary(b,n)};
}
async function layerActions(p,r,held){
 const ctl=tid(p,'right-control-panel');const detail=ctl.locator('details').filter({hasText:'A/B 质点示意'});
 assert.equal(await detail.count(),1,'actual M01 layer group');
 if(!await detail.evaluate(q=>q.open))await detail.locator('summary').click();
 await p.mouse.move(3,5);await settle(p);
 const baseline=await backing(p,'06-held-layers-original-backing.png');assert.deepEqual(baseline.state,held);
 r.layers=[];
 for(const [k,name] of [['cars','A/B 质点示意'],['eventPins','精确临界事件']]){
  const cb=detail.getByRole('checkbox',{name,exact:true});assert.ok(await cb.isChecked());
  await cb.click();assert.ok(!await cb.isChecked());await p.mouse.move(3,5);await settle(p);
  const off=await backing(p,'07-held-'+k+'-off-backing.png');assert.deepEqual(off.state,held);assert.equal(off.viewport,baseline.viewport);assert.notEqual(off.sha,baseline.sha);
  await cb.click();assert.ok(await cb.isChecked());await p.mouse.move(3,5);await settle(p);
  const on=await backing(p,'08-held-'+k+'-restore-backing.png');assert.deepEqual(on.state,held);assert.equal(on.viewport,baseline.viewport);assert.equal(on.sha,baseline.sha);
  r.layers.push({k,baseline,off,on});save();
 }
}
async function workbench(p,r,ctx){
 await stockPage(p);r.initial=await current(p);
 // Download XML in-place; no small SVG tab ever shares the Chrome recorder.
 r.initialSvg=await exportStock(p,r,'01-initial-actual-worksheet.svg',false);
 const old=fs.readFileSync('prior-dual-brake/01-initial-actual-worksheet.svg');assert.equal(sha(old),'65ecdfc6351d0bd97de3264290d6a9baa7c99a61e7cb65dc7ffdc043c8b0aa2c');
 fs.writeFileSync(f('00-prior-initial-native-worksheet.svg'),old);
 const expected=old.toString().replaceAll('|\\Delta x|=','d=').replaceAll('x_A=','x(A)=').replaceAll('x_B=','x(B)=').replaceAll('>v_A<','>v(A)<').replaceAll('>v_B<','>v(B)<');
 r.onlyLabelBytes=fs.readFileSync(f(r.initialSvg.name),'utf8')===expected;save();
 assert.ok(r.onlyLabelBytes,'actual native SVG initial after re-labeling exact geometric ink')
 ;
 const show=tid(p,'btn-expand-oscilloscope');if(await show.isVisible())await show.click();
 await setChannel(p,'a','vA');await setChannel(p,'b','vB');
 const top=tid(p,'topbar-transport');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 const play=top.getByTestId('btn-play-pause');
 // Only advance actual UI to a held state; do not recapture the retained real CDP clip.
 await play.click();await ready(p,{min:6.05,stops:'11'});await play.click();await settle(p);
 r.heldSvg=await exportStock(p,r,'09-locked-actual-worksheet.svg');save();
 const held=await view(p);check(held.s);assert.ok(held.s.t>=6.05);
 held.image=await shot(p,'02-held-true-workbench.png');r.held=held;
 r.readouts={...await lines(p),t:+await tid(p,'chase-readouts').getAttribute('data-sample-time')};
 near(r.readouts.t,held.s.t);assert.deepEqual([r.readouts.deltaX,r.readouts.gap,r.readouts.minGap,r.readouts.firstCoVelocityTime,r.readouts.firstMeetTime],
   ['-0.500 m','0.500 m','0.000 m','4.500 s','4.092 s']);save();
 const basePlot=await plot(p);near(basePlot.t,held.s.t);assert.ok(basePlot.n>200);
 const series=[];
 const take=async(a,b,units,n)=>{
  const q=await plot(p);near(q.t,held.s.t);assert.deepEqual([q.a,q.b,q.units,q.n,q.ink],[a,b,units,basePlot.n,true]);
  assert.deepEqual(await current(p),held.s);series.push({...q,...(n?{image:await shot(p,n)}:{})});r.scope=series;save();
 };
 await take('vA','vB','shared','03-held-zero-velocity-actual-traces.png');
 await setChannel(p,'b','xB');await take('vA','xB','separate','04-held-zero-velocity-and-position.png');
 await setChannel(p,'a','xA');await take('xA','xB','shared','05-held-true-position-traces.png');
 await setChannel(p,'b','vB');await take('xA','vB','separate',null);
 await setChannel(p,'a','vA');await take('vA','vB','shared',null);
 await layerActions(p,r,held.s);
 assert.deepEqual(await plot(p),basePlot,'real layer OFF/ON keeps plot');
 await top.getByTestId('btn-step').click();await ready(p,{t:held.s.t+1/60,stops:'11'});await settle(p);
 const q=await current(p),v=await plot(p);check(q);assert.deepEqual({...q,t:held.s.t},held.s);near(v.t,q.t);assert.equal(v.n,basePlot.n+1);
 r.step={s:q,plot:v};save();
 await top.getByTestId('btn-reset').click();await ready(p,{t:0,stops:'00'});await settle(p);
 const back=await current(p),rz=await plot(p);
 assert.deepEqual(back,r.initial);near(rz.t,0);assert.ok(rz.n<=1);
 r.reset={s:back,plot:rz,image:await shot(p,'10-real-workbench-reset.png')};
}
async function negative(p,r){
 await stockPage(p);
 const slider=tid(p,'param-slider-xB0');
 if(!await slider.isVisible()){
  const pane=tid(p,'right-control-panel').locator('details').filter({hasText:'A/B 质点示意'});
  await pane.locator('summary').click();
 }
 assert.equal(await slider.inputValue(),'35');await slider.focus();await p.keyboard.press('ArrowRight');
 await p.waitForFunction(()=>{
  const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null');return q?.t===0&&q.xB===36;
 });
 r.custom={s:await current(p),stock:await expectPreset(p),file:await exportStock(p,r,'15-actual-custom-clearance-negative.svg')};save();
 const actual=fs.readFileSync(f(r.custom.file.name),'utf8');
 assert.ok(actual.includes('|\\Delta x|=36.00 m')&&actual.includes('x_B=36.00 m')&&!actual.includes('d=36.00 m'));
 await tid(p,'preset-select').focus();await p.keyboard.press('Home');
 // Home can land on the current custom placeholder. ArrowDown then picks the first real stock row.
 if(await expectPreset(p)!=='brake-safe-margin')await p.keyboard.press('ArrowDown');
 await p.waitForFunction(()=>{
  const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null');return q?.t===0&&q.xB===42&&q.vA===20;
 });
 assert.equal(await expectPreset(p),'brake-safe-margin');
 const brake=await exportStock(p,r,'16-signed-brake-actual-byte-negative.svg');
 const prior=fs.readFileSync(md+'v4-brake-safe-margin-evidence/after-stock-brake-initial-worksheet.svg');
 assert.equal(sha(prior),'a1768fe4344e4967ad4f436b5c4d1be23c968ad4e82d2c8172cf33c98ad50abe');
 r.signedBrake={file:brake,byteExact:fs.readFileSync(f(brake.name)).equals(prior)};save();assert.ok(r.signedBrake.byteExact);
}

async function nativePrint(p,r){
 r.actual=[];
 for(const n of ['01-initial-actual-worksheet.svg','09-locked-actual-worksheet.svg']){
  if(!fs.existsSync(f(n))){r.actual.push({n,hold:'download step unavailable'});continue;}
  await p.goto(pathToFileURL(f(n)).href,{waitUntil:'load'});await settle(p);
  const labels=await p.evaluate(()=>[...document.querySelectorAll('svg > text')].map(el=>{
   const rect=el.getBBox();return {text:el.textContent,rect:[rect.x,rect.y,rect.width,rect.height]};
  }));
  const photo=await shot(p,n.replace('.svg','-900x440.png'));r.actual.push({n,text:labels,photo});
  assert.ok(labels.some(a=>a.text==='A')&&labels.some(a=>a.text==='B'));
  if(n.startsWith('09')){assert.ok(labels.some(a=>/0\.50 m$/.test(a.text)));assert.ok(labels.some(a=>/60\.00 m$/.test(a.text))&&labels.some(a=>/59\.50 m$/.test(a.text)));assert.ok(!labels.some(a=>/^v/.test(a.text)));}
  save();
 }
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',md+'engine.ts',md+'presets.ts',md+'PHYSICS_SPEC.md'),'','no product shared or physical changes');
 const old=git('show',base+':'+md+'plugin.ts'),now=git('show','HEAD:'+md+'plugin.ts');
 assert.equal(old.slice(old.indexOf('  formatFormulas:')),now.slice(now.indexOf('  formatFormulas:')),'all live formula and Canvas source unchanged');
 report.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');report.plugin=git('rev-parse','HEAD:'+md+'plugin.ts');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(a=>{const n=path.join(d,a.name);return a.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];});
 const l=walk(dist);report.dist={files:l.length,sha:sha(JSON.stringify(l)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;
 browser=await launchBrowser();report.browser=browser.version();
 await phase('1280-true-held-controls-and-stock-worksheets',[1280,720],workbench);
 await phase('true-custom-and-signed-brake-negative-worksheets',[1280,720],negative);
 await phase('native-original-svg-file-draw',[900,440],nativePrint,true);
}catch(e){report.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 report.status=report.failure.length?'REAL_PARTIAL_OR_HOLD':'RAW_WITNESSES_PENDING_INDEPENDENT_VISUAL';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(a=>({name:a.name,status:a.actionStatus,error:a.error,strictBlock:a.strictBlock,returnUnqualified:a.returnUnqualified}))));
 if(report.failure.length)process.exitCode=1;
}