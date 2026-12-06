import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out=path.resolve('artifacts/chat-e01-profile'),model='em-electrostatic-field';
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],holds:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
let browser,server,origin;
async function phase(name,options,task){
 const row={name,photos:[],errors:[],external:[]};report.cases.push(row);
 const ctx=await browser.newContext({locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true,...options});
 // Observe the actual Canvas ink without replacing the drawing implementation.
 await ctx.addInitScript(()=>{
  const data=new WeakMap(),geom=new WeakMap();window.__e01Ink=data;window.__e01Geom=geom;
  const proto=CanvasRenderingContext2D.prototype;
  const tx=(c,x,y)=>{const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,(m.b*x+m.d*y+m.f)*r.height/c.canvas.height]};
  const get=c=>{if(!geom.has(c.canvas))geom.set(c.canvas,{sources:[]});return geom.get(c.canvas)};
  const clear=proto.clearRect,bg=proto.fillRect,fill=proto.fillText,arc=proto.arc,rr=proto.roundRect;
  const reset=c=>{data.set(c.canvas,[]);geom.set(c.canvas,{sources:[]})};
  const whole=(c,x,y,w,h)=>{const m=c.getTransform();return x===0&&y===0&&w*m.a>=c.canvas.width-2&&h*m.d>=c.canvas.height-2};
  proto.clearRect=function(...a){if(whole(this,...a))reset(this);return clear.apply(this,a)};
  proto.fillRect=function(...a){if(whole(this,...a))reset(this);return bg.apply(this,a)};
  proto.arc=function(x,y,r,...a){const color=this.fillStyle,p=tx(this,x,y),radius=tx(this,x+r,y)[0]-p[0];
   if(['#4ade80','#166534'].includes(color))get(this).trial={p,r:radius};
   if(['#fb7185','#be123c','#38bdf8','#0369a1'].includes(color))get(this).sources.push({p,r:radius,color});
   return arc.call(this,x,y,r,...a);
  };
  proto.roundRect=function(x,y,w,h,...a){if(w===200&&h===114)get(this).profile=[...tx(this,x,y),...tx(this,x+w,y+h)];return rr.call(this,x,y,w,h,...a)};
  CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...a){
   const list=data.get(this.canvas)||[],m=this.measureText(String(t)),z=this.getTransform();
   list.push({text:String(t),x,y,transform:[z.a,z.b,z.c,z.d,z.e,z.f],width:m.width,height:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent});
   if(list.length>1500)list.splice(0,list.length-1500);data.set(this.canvas,list);
   return fill.call(this,t,x,y,...a);
  };
 });
 const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>row.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(!origin||options.offline||!r.url().startsWith(origin+'/')))row.external.push(r.url())});
 const snap=async(file,title,axis,id='simulation-canvas')=>{
   await p.waitForFunction(({id,title,axis})=>{
    const e=document.querySelector('[data-testid="'+id+'"]'),a=window.__e01Ink?.get(e)||[];
    return a.some(z=>z.text===title)&&a.some(z=>z.text==='2.8 '+axis+'/m');
   },{id,title,axis});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   const ink=await p.getByTestId(id).evaluate(e=>(window.__e01Ink.get(e)||[]).filter(z=>/φ\* 中垂线|φ\* 剖面|2.8 [xy]\/m/.test(z.text)).slice(-4));
   const b=await p.screenshot({path:path.join(out,file+'.png')});
   const geometry=await p.getByTestId(id).evaluate(e=>{const v=window.__e01Geom.get(e),r=e.getBoundingClientRect();const chrome=e.dataset.testid==='simulation-canvas'?Array.from(document.querySelectorAll('[data-testid="right-control-panel"],[data-testid="floating-scope-dock"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]')).filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>{const b=e.getBoundingClientRect();return {id:e.dataset.testid,rect:[b.left-r.left,b.top-r.top,b.right-r.left,b.bottom-r.top]}}):[];return {...v,chrome,stage:[r.width,r.height],signs:(window.__e01Ink.get(e)||[]).filter(z=>z.text==='+'||/^q[₁₂](=|$)/.test(z.text))}});
   row.photos.push({file:file+'.png',sha256:hash(b),ink,geometry});
   if(axis==='y'){
    const {profile,trial,stage,signs}=geometry;assert.ok(profile&&trial,'native inset and trial are actually painted');
    const [l,t,r,bottom]=profile,[x,y]=trial.p;
    assert.ok(l>=0&&t>=0&&r<=stage[0]+.01&&bottom<=stage[1]+.01,'whole inset within actual Canvas '+JSON.stringify(geometry));
    assert.ok(!geometry.chrome.some(({rect:[a,b,c,d]})=>l<c&&r>a&&t<d&&bottom>b),'inset must not sit behind host chrome '+JSON.stringify(geometry.chrome));
    assert.ok(Math.hypot(Math.max(l-x,x-r,0),Math.max(t-y,y-bottom,0))-trial.r>=3,'inset must not cover trial particle '+JSON.stringify(geometry));
    assert.ok(signs.filter(z=>z.text==='+').length===2&&signs.some(z=>z.text==='q₁=+3 μC')&&signs.some(z=>z.text==='q₂=+3 μC'),'both native source signs and values');
    const src=signs.filter(z=>z.text==='+').sort((a,b)=>a.x-b.x),sep=Math.abs(src[1].x-src[0].x);
    for(const [i,key] of ['q₁','q₂'].entries()){
      const at=src[i],other=src[1-i],dist=z=>Math.hypot(z.x-at.x,z.y-at.y),full=signs.find(z=>z.text===key+'=+3 μC');
      assert.ok(Math.abs(full.x-at.x)<=Math.abs(full.x-other.x),'full caption on source side');
      if(dist(full)>.65*sep){
        const tag=signs.find(z=>z.text===key);
        assert.ok(tag&&dist(tag)<=.55*sep,'distant numeric caption requires nearby source ID '+key+' '+JSON.stringify({src,signs}));
      }
    }
   }
 };
 try{await task(p,snap);assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);row.status='NATIVE_SCOPED_PASS'}
 catch(e){row.status='HOLD';row.error=String(e.stack||e);report.holds.push(name);try{await p.screenshot({path:path.join(out,name+'-hold.png')})}catch{}}
 finally{await ctx.close()}
}
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();origin=site.origin;server=site.server;
 for(const [width,height] of [[1024,576],[1280,720],[1920,1080],[2560,1440],[3840,2160]])await phase('web-'+width,{viewport:{width,height}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();
  await selectPreset(p,'equal-same-sign-charges',true);
  await snap('equal-workbench-'+width,'φ* 中垂线 · x=0.00 m','y');
  await p.getByTestId('btn-fullscreen-speech').click();
  await snap('equal-direct-'+width,'φ* 中垂线 · x=0.00 m','y');
  await p.getByTestId('btn-toggle-story').click();
  const hud=p.getByTestId('story-hud');await hud.getByTestId('story-progress').waitFor({state:'visible'});
  const beat=hud.getByRole('button',{name:/第 2 镜/});await beat.waitFor();assert.equal(await beat.count(),1);
  await beat.click();assert.equal(await beat.getAttribute('aria-current'),'step');
  await snap('equal-story-'+width,'φ* 中垂线 · x=0.00 m','y');
 });
 await phase('equal-live',{viewport:{width:1280,height:720}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();await selectPreset(p,'equal-same-sign-charges',true);
  const scope=p.getByTestId('btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
  const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');
  const cdp=await p.context().newCDPSession(p),frames=[];
  cdp.on('Page.screencastFrame',async({sessionId,data,metadata})=>{await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});const b=Buffer.from(data,'base64'),file='live-'+String(frames.length+1).padStart(3,'0')+'.jpg';fs.writeFileSync(path.join(out,file),b);frames.push({file,sha256:hash(b),timestamp:metadata.timestamp})});
  await snap('equal-live-before','φ* 中垂线 · x=0.00 m','y');
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:1});await play.click();
  const rows=await p.evaluate(()=>new Promise((ok,no)=>{
   const rows=[],end=performance.now()+7000;
   const read=k=>document.querySelector('[data-testid="'+k+'"]');
   function tick(ms){
    const cv=read('simulation-canvas'),g=window.__e01Geom.get(cv),v=JSON.parse(cv?.dataset.electroRendered||'null');
    if(v&&g?.trial&&g?.profile&&(!rows.length||v.t>rows.at(-1).v.t)){
     const [l,t,r,b]=g.profile,[x,y]=g.trial.p;
     const captions=(window.__e01Ink.get(cv)||[]).filter(z=>/^q[₁₂](=|$)/.test(z.text));
     const captionGap=Math.min(...captions.map(z=>Math.hypot(Math.max(Math.abs(z.x-x)-z.width/2,0),Math.max(Math.abs(z.y-y)-Math.max(12,z.height)/2,0))-g.trial.r));
     rows.push({v,captionGap,gap:Math.hypot(Math.max(l-x,x-r,0),Math.max(t-y,y-b,0))-g.trial.r,profile:g.profile,dom:Number(read('electro-readouts')?.dataset.sampleTime),plot:Number(read('uplot-container')?.dataset.lastSampleT)});
    }
    if(rows.length>=90&&rows.at(-1).v.t>=2.5)ok(rows);else if(ms>end)no(new Error('complete representative field crossing was not observed'));else requestAnimationFrame(tick);
   }requestAnimationFrame(tick);
  }));
  await play.click();await cdp.send('Page.stopScreencast');await cdp.detach();
  report.live={rows,frames};fs.writeFileSync(path.join(out,'live-raw.json'),JSON.stringify(report.live));
  await snap('equal-live-after','φ* 中垂线 · x=0.00 m','y');
  assert.ok(new Set(frames.map(f=>f.sha256)).size>=80,'actual native frames spanning the field crossing');
  assert.ok(rows[0].v.px< -1.2&&rows.some(r=>Math.abs(r.v.px)<.08)&&rows.at(-1).v.px>2.9,'left-source approach, midplane crossing and exit through right field region');
  assert.ok(rows.every(r=>r.v.energyResidual<1e-5),'conservative energy tolerance');
  assert.ok(rows.every(r=>r.gap>=3&&JSON.stringify(r.profile)===JSON.stringify(rows[0].profile)),'stable inset and moving trial gap');
  assert.ok(rows.every(r=>Number.isFinite(r.captionGap)&&r.captionGap>=3),'moving particle must not cross source text');
  assert.ok(rows.every(r=>Number.isFinite(r.dom)&&Number.isFinite(r.plot)&&Math.abs(r.v.t-r.dom)<1e-8&&Math.abs(r.v.t-r.plot)<1e-8),'all three clocks must agree');
  const transport=p.getByTestId('topbar-transport');
  const sample=()=>p.getByTestId('simulation-canvas').evaluate(e=>JSON.parse(e.dataset.electroRendered));
  const paused=await sample();
  await p.evaluate(()=>new Promise(r=>setTimeout(r,150)));
  assert.equal((await sample()).t,paused.t,'pause freezes physics');
  await transport.getByTestId('btn-step').click();
  await p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.electroRendered).t>t,paused.t);
  assert.ok((await sample()).t-paused.t<.03,'single step rather than uncontrolled playback');
  await transport.getByTestId('btn-reset').click();
  await p.waitForFunction(()=>{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.electroRendered);return v.t===0&&Math.abs(v.px+2.2)<1e-8});
  await snap('equal-live-reset','φ* 中垂线 · x=0.00 m','y');
  report.live.pauseStepReset=true;
  for(const {v} of rows){const x=v.px,y=v.py;assert.ok(Number.isFinite(x)&&Number.isFinite(y));let phi=0,ex=0,ey=0;for(const a of [-1.2,1.2]){const dx=x-a,d=Math.sqrt(dx*dx+y*y+.0001);phi+=3/d;ex+=3*dx/d**3;ey+=3*y/d**3}assert.ok(Math.abs(v.phi-phi)<1e-8&&Math.abs(v.Ex-ex)<1e-8&&Math.abs(v.Ey-ey)<1e-8,'independent softened field oracle')}
 });
 await phase('equal-controls-and-print',{viewport:{width:1280,height:720}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();await selectPreset(p,'equal-same-sign-charges',true);
  await snap('equal-controls-initial','φ* 中垂线 · x=0.00 m','y');
  const canvas=p.getByTestId('simulation-canvas');
  const coordinates=await canvas.evaluate(e=>{
    const v=window.__e01Geom.get(e),r=e.getBoundingClientRect();
    const red=v.sources.filter(x=>['#fb7185','#be123c'].includes(x.color));
    const distinct=[...new Map(red.map(x=>[x.p.join(','),x])).values()].sort((a,b)=>a.p[0]-b.p[0]);
    return {rect:{x:r.x,y:r.y},sources:distinct};
  });
  assert.equal(coordinates.sources.length,2,'actual two signed native source circles');
  const [a,b]=coordinates.sources,ppm=(b.p[0]-a.p[0])/2.4;
  const x=coordinates.rect.x+a.p[0],y=coordinates.rect.y+a.p[1];
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-.3*ppm,y,{steps:8});await p.mouse.up();await p.mouse.move(10,10);
  await snap('equal-source-dragged','φ* 中垂线 · x=-0.15 m','y');
  const param=p.locator('#param-x1');
  if(!await param.isVisible()){const detail=p.locator('details').filter({has:param});if(await detail.count()===1&&!await detail.evaluate(e=>e.open))await detail.locator('summary').click()}
  assert.ok(Math.abs(Number(await param.inputValue())+1.5)<1e-8,'real drag updated the actual parameter');
  await param.fill('-1.2');await p.mouse.move(10,10);await snap('equal-source-restored','φ* 中垂线 · x=0.00 m','y');
  const detail=p.locator('[data-testid=right-control-panel] details').filter({hasText:'图层'});
  const box=p.getByRole('checkbox',{name:'电势剖面（坐标见图）',exact:true});
  if(!await box.isVisible()&&await detail.count()===1)await detail.locator('summary').click();
  const initial=await canvas.evaluate(e=>e.toDataURL());
  await box.uncheck();await p.waitForFunction(()=>!(window.__e01Geom.get(document.querySelector('[data-testid=simulation-canvas]'))||{}).profile);
  const off=await canvas.evaluate(e=>e.toDataURL());assert.notEqual(off,initial,'real layer pixels must change');
  await box.check();await snap('equal-layer-restored','φ* 中垂线 · x=0.00 m','y');
  assert.equal(await canvas.evaluate(e=>e.toDataURL()),initial,'reversible pixel-exact layer restore');
  await p.getByTestId('btn-export-studio').click();const preview=p.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
  const dl=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
  const file=path.join(out,'equal-field.svg');await (await dl).saveAs(file);
  const svg=fs.readFileSync(file,'utf8');assert.ok(svg.includes('<svg')&&!/NaN|Infinity/.test(svg),'actual finite vector document');
  const previewPng=await preview.screenshot({path:path.join(out,'equal-field-preview.png')});
  report.controls={draggedX1:-1.5,restoredX1:-1.2,layerPixelsRestored:true,svgSha256:hash(svg),svgBytes:Buffer.byteLength(svg),previewSha256:hash(previewPng)};
  await p.getByTestId('btn-close-export-studio').click();
 });
 await phase('equal-projector-dpr2',{viewport:{width:1280,height:720},deviceScaleFactor:2},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();await selectPreset(p,'equal-same-sign-charges',true);
  const theme=p.getByTestId('btn-theme');if(!await theme.isVisible())await p.getByTestId('btn-tools-menu').click();await theme.click();
  await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(e=>e.dataset.testid==='btn-theme'&&e.textContent.includes('投影白底')));
  const menu=p.getByTestId('btn-tools-menu');if(await menu.getAttribute('aria-expanded')==='true')await menu.click();
  await snap('equal-projector-dpr2','φ* 中垂线 · x=0.00 m','y');
  await p.getByTestId('btn-fullscreen-speech').click();
  await snap('equal-projector-direct-dpr2','φ* 中垂线 · x=0.00 m','y');
 });
 await phase('teaching-pack-deferred',{viewport:{width:1280,height:720}},async(p)=>{
  const requests=[];p.on('request',r=>{if(/TeachingPackDrawer-[^/]+\.js/.test(r.url()))requests.push(r.url())});
  await p.goto(origin+'/PhysForge/?model=em-induction-double-rod',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-induction-double-rod');
  await p.getByTestId('preset-select').waitFor();assert.equal(requests.length,0,'teaching pack must not be eagerly requested');
  const b=p.getByTestId('btn-teaching-pack-menu');if(!await b.isVisible())await p.getByTestId('btn-tools-menu').click();await b.click();
  const drawer=p.getByTestId('teaching-pack-drawer');await drawer.waitFor();assert.ok(requests.length>=1,'actual lazy chunk requested on opening');
  const exportButton=drawer.getByTestId('btn-export-handout-md');await exportButton.waitFor();
  const [dl]=await Promise.all([p.waitForEvent('download'),exportButton.click()]);const file=path.join(out,'teaching-pack.md');await dl.saveAs(file);
  const raw=fs.readFileSync(file,'utf8');assert.ok(raw.includes('学习目标')&&raw.includes('POE'));
  const screenshot=await p.screenshot({path:path.join(out,'teaching-pack-lazy.png')});report.teachingPack={requests,bytes:Buffer.byteLength(raw),sha256:hash(raw),screenshotSha256:hash(screenshot)};
  const worker=fs.readFileSync(path.join('apps/web/dist','sw.js'),'utf8');assert.ok(requests.every(u=>worker.includes(new URL(u).pathname.split('/').at(-1))),'PWA worker precaches lazy asset');
 });
 await phase('opposite-regression',{viewport:{width:1280,height:720}},async(p,snap)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  await p.getByTestId('preset-select').waitFor();await selectPreset(p,'dipole-opposite-charges',true);
  await snap('opposite-workbench','φ* 剖面 · y=0.25 m','x');
 });
 for(const width of [1024,1280])await phase('offline-'+width,{viewport:{width,height:800},offline:true},async(p,snap)=>{
  const file=path.join(out,'e01-profile.html');await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  await snap('equal-offline-'+width,'φ* 中垂线 · x=0.00 m','y','sf-canvas');
  const before=await p.getByTestId('sf-canvas').evaluate(e=>window.__e01Geom.get(e).trial.p);
  await p.getByRole('button',{name:'单步',exact:true}).click();
  await p.waitForFunction(before=>{const g=window.__e01Geom.get(document.querySelector('[data-testid=sf-canvas]'));return g?.trial&&g.trial.p.join(',')!==before.join(',')},before);
  await snap('equal-offline-step-'+width,'φ* 中垂线 · x=0.00 m','y','sf-canvas');
 });
}finally{report.status=report.holds.length?'HOLD':'NATIVE_PROFILE_PASS_NOT_STRICT';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({source:report.source,status:report.status,holds:report.holds,cases:report.cases.map(c=>({name:c.name,status:c.status,error:c.error,photos:c.photos.length,errors:c.errors,external:c.external})),controls:report.controls,teachingPack:report.teachingPack,live:report.live&&{pauseStepReset:report.live.pauseStepReset,samples:report.live.rows.length,frames:report.live.frames.length,minGap:Math.min(...report.live.rows.map(r=>r.gap)),minCaptionGap:Math.min(...report.live.rows.map(r=>r.captionGap)),maxClockError:Math.max(...report.live.rows.map(r=>Math.max(Math.abs(r.v.t-r.dom),Math.abs(r.v.t-r.plot))))}}));await browser?.close();if(server)await new Promise(r=>server.close(r))}
if(report.holds.length)process.exitCode=1;
