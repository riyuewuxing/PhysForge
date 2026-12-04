import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const base='f759497ca56bb4075488dce503bc79a4d7318bc3';
const model='mech-kinematics-chase',stock='both-braking-lock',extent=62.4,meet=4.5-Math.sqrt(1/6);
const md='simulations/'+model+'/',dir=path.resolve('artifacts/v4-m01-both-braking-lock-native'),dist=path.resolve('apps/web/dist');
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
     c:rect(el),boxes,formulas,ink:window.__lockInk?.get(el)??[],viewport:[innerWidth,innerHeight,devicePixelRatio]};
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
   const cp=CanvasRenderingContext2D.prototype,byCanvas=new WeakMap();window.__lockInk=byCanvas;
   for(const k of ['clearRect','fillRect']){const prev=cp[k];cp[k]=function(x,y,w,h){
    const tr=this.getTransform();if(this.canvas.dataset.testid==='simulation-canvas'&&x===0&&y===0&&w*tr.a>=this.canvas.width-2&&h*tr.d>=this.canvas.height-2)byCanvas.set(this.canvas,[]);
    return prev.apply(this,arguments);
   };}
   const fill=cp.fillText;cp.fillText=function(text,x,y){
    if(this.canvas.dataset.testid==='simulation-canvas'&&/^(?:x=|[AB]停|共速|相遇)/.test(String(text))){
     const m=this.measureText(text),d=this.getTransform(),q=byCanvas.get(this.canvas)??[];
     q.push({text,left:(x-m.actualBoundingBoxLeft)*d.a+d.e,right:(x+m.actualBoundingBoxRight)*d.a+d.e,top:(y-m.actualBoundingBoxAscent)*d.d+d.f,bottom:(y+m.actualBoundingBoxDescent)*d.d+d.f});byCanvas.set(this.canvas,q);
    }return fill.apply(this,arguments);
   };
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
function jpgSize(b){
 for(let o=2;o+9<b.length;){
  assert.equal(b[o++],255);while(b[o]===255)o++;
  const k=b[o++];if(k>=192&&k<=207&&![196,200,204].includes(k))return [b.readUInt16BE(o+5),b.readUInt16BE(o+3)];
  const n=b.readUInt16BE(o);if(n<2)break;o+=n;
 }throw Error('No native JPEG dimensions');
}
async function recordingWindow(p,cdp,r){
 const c=await browser.newBrowserCDPSession();
 try{const t=await cdp.send('Target.getTargetInfo');const b=await c.send('Browser.getWindowForTarget',{targetId:t.targetInfo.targetId});
  await c.send('Browser.setWindowBounds',{windowId:b.windowId,bounds:{windowState:'normal',width:1440,height:900}});
  r.window=await c.send('Browser.getWindowBounds',{windowId:b.windowId});
 }finally{await c.detach();}
 await p.setViewportSize({width:1280,height:720});await p.bringToFront();
}
async function trueTail(p,ctx,r,play){
 const c=await ctx.newCDPSession(p);await recordingWindow(p,c,r);
 const dirName='genuine-stop-lock-native-frames';fs.mkdirSync(f(dirName),{recursive:true});
 const results=[],pending=new Set();
 c.on('Page.screencastFrame',e=>{
  const ack=c.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>null);pending.add(ack);ack.finally(()=>pending.delete(ack));
  const b=Buffer.from(e.data,'base64'),name=dirName+'/'+String(results.length).padStart(3,'0')+'.jpg';
  fs.writeFileSync(f(name),b);results.push({...summary(b,name),at:e.metadata.timestamp,size:jpgSize(b)});
 });
 let states=[];
 try{
  await play.click();await ready(p,{min:3.56,stops:'01'});
  await c.send('Page.startScreencast',{format:'jpeg',quality:74,maxWidth:1280,maxHeight:720,everyNthFrame:2});
  states=await p.evaluate(()=>new Promise((ok,fail)=>{
   const out=[];let last=0;const deadline=performance.now()+7300;
   function loop(ms){
    const el=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(el?.dataset.chaseRendered??'null'),v=JSON.parse(el?.dataset.chaseViewport??'null');
    if(s&&v&&s.t>last){const b=el.getBoundingClientRect();out.push({s,v,c:{left:b.left,top:b.top},wall:performance.timeOrigin+ms});last=s.t;}
    if(last>=6.05)ok(out);else if(ms>deadline)fail(Error('did not reach actual late held-zero scene, t='+last));else requestAnimationFrame(loop);
   }requestAnimationFrame(loop);
  }));
 }finally{
   await c.send('Page.stopScreencast').catch(()=>null);await Promise.allSettled([...pending]);await c.detach();
   jd('genuine-stop-lock-raster-index.json',results);jd('genuine-stop-lock-raf.json',states);
 }
 await play.click();await settle(p);
 const held=states.filter(a=>a.s.t>=4.5);
 const smaller=states.findLast(a=>a.s.t<4.5)?.s,larger=held[0]?.s;
 r.clip={t:[states[0]?.s.t,states.at(-1)?.s.t],frames:results.length,unique:new Set(results.map(a=>a.sha)).size,raf:states.length,
   sizes:[...new Set(results.map(a=>a.size.join('x')))],wallMaxGap:Math.max(0,...results.slice(1).map((a,i)=>a.at-results[i].at)),
   aStop:[smaller,larger],heldN:held.length,residual:Math.max(...states.map(a=>check(a.s)))};
 save();
 assert.ok(r.clip.frames>=25&&r.clip.unique>=25&&r.clip.raf>=52&&r.clip.t[0]<meet&&r.clip.t[1]>6.04&&held.length>30);
 assert.deepEqual(r.clip.sizes,['1280x720']);assert.ok(r.clip.wallMaxGap<.13);
 assert.ok(held.every(({s})=>s.xA===60&&s.xB===59.5&&s.vA===0&&s.vB===0&&s.aA===0&&s.aB===0&&s.meetCount===1&&s.coVelocityCount===1));
 const specimens=results.map(a=>{
   const nearest=states.toSorted((x,y)=>Math.abs(x.wall-a.at*1000)-Math.abs(y.wall-a.at*1000)).slice(0,3);
   return {name:a.name,img:fs.readFileSync(f(a.name)).toString('base64'),nearest:nearest.map(z=>({t:z.s.t,dt:Math.abs(z.wall-a.at*1000),parts:body(z.v,z.c,z.s)}))};
 });
 r.nativeBodies=await p.evaluate(async list=>{
  const cell=new OffscreenCanvas(1280,720).getContext('2d',{willReadFrequently:true}),out=[];
  for(const a of list){
   const img=new Image();img.src='data:image/jpeg;base64,'+a.img;await img.decode();cell.drawImage(img,0,0);
   const hits=a.nearest.map(x=>({...x,ink:x.parts.map(o=>{
    const v=Math.ceil(o.w*.38)+4,x=Math.round(o.x-v),y=Math.round(o.y-v),w=2*v+1;
    if(x<0||y<0||x+w>1280||y+w>720)return 0;
    let ink=0;const p=cell.getImageData(x,y,w,w).data;
    for(let i=0;i<p.length;i+=4){const [R,G,B]=[p[i],p[i+1],p[i+2]];if(o.id==='A'?(B>130&&G>125&&G>R+37&&B>R+45):(R>145&&B>115&&R>G+35&&B>G+17))ink++;}
    return ink;
   })})).sort((x,y)=>Math.min(...y.ink)-Math.min(...x.ink))[0];
   out.push({name:a.name,t:hits.t,dt:hits.dt,ink:hits.ink,pos:hits.parts.map(({x,y})=>[x,y])});
  }
  return out;
 },specimens);
 jd('genuine-native-body-ink.json',r.nativeBodies);save();
 assert.ok(r.nativeBodies.every(a=>a.ink[0]>=55&&a.ink[1]>=55),'both real-color bodies in every whole screenshot');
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
 r.initialSvg=await exportStock(p,r,'01-initial-actual-worksheet.svg',true);save();
 const show=tid(p,'btn-expand-oscilloscope');if(await show.isVisible())await show.click();
 await setChannel(p,'a','vA');await setChannel(p,'b','vB');
 const top=tid(p,'topbar-transport');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 const play=top.getByTestId('btn-play-pause');
 await trueTail(p,ctx,r,play);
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
 r.heldSvg=await exportStock(p,r,'09-locked-actual-worksheet.svg');save();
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
async function story(p,r){
 await stockPage(p);
 await tid(p,'topbar-transport').getByLabel('播放倍速',{exact:true}).selectOption('2');
 if(!(await tid(p,'btn-fullscreen-speech').isVisible()))await tid(p,'btn-tools-menu').click();
 await tid(p,'btn-fullscreen-speech').click();await tid(p,'btn-toggle-story').click();
 const hud=tid(p,'story-hud');
 await hud.getByRole('button',{name:/第 3 镜.*同向双车紧急刹车/}).click();
 await ready(p,{t:0,stops:'00'});await settle(p);
 assert.equal((await tid(p,'story-progress').innerText()).trim(),'3/3');
 r.title=await hud.getByRole('button',{name:/第 3 镜.*同向双车紧急刹车/}).getAttribute('aria-label');
 r.frames=[];
 const add=async n=>{const q=await view(p);check(q.s);q.image=await shot(p,n);r.frames.push(q);save();return q;};
 await add('11-compact-generated-story3-initial.png');
 const play=tid(p,'fullscreen-controls').getByTestId('btn-play-pause');
 await play.click();await ready(p,{min:4.78,stops:'11'});await play.click();await settle(p);
 const held=await add('12-compact-generated-story3-locked.png');
 const cars=held.ink.filter(x=>x.text.startsWith('x=')),caps=held.ink.filter(x=>!/^(x=)/.test(x.text));
 assert.equal(cars.length,2);assert.ok(caps.some(x=>x.text.startsWith('B停')));
 r.captionClearance=caps.flatMap(a=>cars.map(b=>({caption:a.text,car:b.text,clearance:Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom)})));
 assert.ok(r.captionClearance.every(x=>x.clearance>=8),JSON.stringify(r.captionClearance));
 r.strictBlock=r.frames.some(a=>a.bodies?.some(b=>!b.fit||b.formulaOverlap||b.hudOverlap))?'ACTUAL_COMPACT_STORY_BODY_INTERSECTION':null;
 await tid(p,'btn-toggle-story').click();await hud.waitFor({state:'detached'});
 await tid(p,'btn-exit-fullscreen-speech').click();await settle(p);
 r.returned={held:await current(p),stock:await expectPreset(p)};
 assert.deepEqual(r.returned.held,held.s);
 if(r.returned.stock!==stock)r.returnUnqualified='lost named selection, not a PASS';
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
async function sealedFile(p,r){
 const input=f('actual-both-braking-scene.json'),name=f('m01-both-braking-lock-actual.html');
 assert.ok(fs.existsSync(input),'actual UI serialized scene is missing');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',input,'--out',name],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const raw=fs.readFileSync(name);r.file={...summary(raw,path.basename(name)),inputSha:sha(fs.readFileSync(input))};save();
 await p.goto(pathToFileURL(name).href,{waitUntil:'load'});await ready(p,{t:0,stops:'00'},'sf-canvas');await settle(p);
 r.initial=await current(p,'sf-canvas');check(r.initial);r.initialShot=await shot(p,'13-native-file-origin-initial.png');
 await p.getByRole('button',{name:'单步',exact:true}).click();await ready(p,{t:1/60,stops:'00'},'sf-canvas');await settle(p);
 r.step=await current(p,'sf-canvas');check(r.step);
 await p.getByLabel('播放倍速',{exact:true}).selectOption('2');
 await tid(p,'sf-play-pause').click();await ready(p,{min:5.60,stops:'11'},'sf-canvas');await tid(p,'sf-play-pause').click();await settle(p);
 r.held=await current(p,'sf-canvas');check(r.held);
 r.readouts=await lines(p,'sf-chase-');assert.deepEqual(Object.values(r.readouts),['-0.500 m','0.500 m','0.000 m','4.500 s','4.092 s']);
 r.heldShot=await shot(p,'14-native-file-origin-zero-lock.png');save();
 await p.getByRole('button',{name:'复位',exact:true}).click();await ready(p,{t:0,stops:'00'},'sf-canvas');assert.deepEqual(await current(p,'sf-canvas'),r.initial);
}
try{
 assert.equal(git('diff','--name-only','3ce581ed0f5660477b5b657fb25fe1006509bd6b','HEAD','--','apps','packages',md),['apps/web/src/components/SimulationStage.tsx','simulations/mech-kinematics-chase/plugin.ts','simulations/mech-kinematics-chase/stockBothBrakingWorksheet.test.ts','simulations/mech-kinematics-chase/stockBrakeWorksheet.test.ts','simulations/mech-kinematics-chase/stockCatchupWorksheet.test.ts'].join('\n'),'scoped Stage and M01 model only');
 report.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');report.plugin=git('rev-parse','HEAD:'+md+'plugin.ts');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(a=>{const n=path.join(d,a.name);return a.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];});
 const l=walk(dist);report.dist={files:l.length,sha:sha(JSON.stringify(l)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;
 browser=await launchBrowser();report.browser=browser.version();
 await phase('1024-generated-stock-story3',[1024,576],story);
}catch(e){report.failure.push({name:'setup',error:String(e.stack??e)});}
finally{
 report.status=report.failure.length?'REAL_PARTIAL_OR_HOLD':'RAW_WITNESSES_PENDING_INDEPENDENT_VISUAL';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(a=>({name:a.name,status:a.actionStatus,error:a.error,strictBlock:a.strictBlock,returnUnqualified:a.returnUnqualified}))));
 if(report.failure.length)process.exitCode=1;
}