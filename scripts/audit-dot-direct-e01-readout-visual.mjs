// E01 compact q/m owner vs. actually painted field readout, isolated public runner.
// This measures the composed diagram; it never changes field/charge controls or advances time.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const model='em-electrostatic-field',preset='uniform-three-point-trisection';
const out='artifacts/e01-readout-visual',fixture='artifacts/e01-readout-fixture/e01-uniform.html';
const source=process.env.GITHUB_SHA, phase=process.env.PF_E01_VISUAL_PHASE??'baseline';
assert.match(source??'',/^[a-f0-9]{40}$/);assert.ok(['baseline','candidate'].includes(phase));
const sha=b=>createHash('sha256').update(b).digest('hex');
const file=fs.readFileSync(fixture);
const report={source,phase,run:process.env.GITHUB_RUN_ID,preset,
  fixture:{bytes:file.length,sha256:sha(file)},rows:[],images:{},failures:[]};
fs.mkdirSync(out,{recursive:true});
const srv=await startDistServer(),browser=await launchBrowser();
report.browser=browser.version();
const settle=async page=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.waitForTimeout(120);};
function equalState(a,b){assert.deepEqual(a,b,'visible-only control changed real E01 state');}
async function pane(r,open){
 if(r.file){
  const t=r.page.getByTestId('sf-toggle-parameters');if((await t.getAttribute('aria-expanded')==='true')!==open)await t.click();
  assert.equal(await t.getAttribute('aria-expanded'),open?'true':'false');return;
 }
 const current=r.page.getByTestId('right-control-panel');
 if(open){
  if(!await current.isVisible()){await r.page.getByTestId('btn-tools-menu').click();await r.page.getByTestId('btn-tools-parameter-panel').click();}
  const d=current.locator('details').filter({hasText:'更多参数与图层'}).first();
  if(await d.count()&&!(await d.evaluate(n=>n.open)))await d.locator('summary').click();
 }else if(await current.isVisible())await r.page.getByTestId('btn-close-parameter-panel').click();
}
async function configureShort(r){
 await pane(r,true);
 for(const [k,expected,key,n] of [['v0x',.8,'ArrowLeft',1],['v0y',.4,'ArrowRight',2]]){
  const l=r.page.getByTestId((r.file?'sf-param-':'param-slider-')+k);
  await l.scrollIntoViewIfNeeded();await l.focus();for(let i=0;i<n;i++)await l.press(key);
  assert.ok(Math.abs(Number(await l.inputValue())-expected)<1e-9,k+' readback did not reach the prior scoped example');
 }
 await pane(r,false);await r.canvas.scrollIntoViewIfNeeded();
}
async function instrument(context,id){
 await context.addInitScript(canvasId=>{
   const proto=CanvasRenderingContext2D.prototype,original=proto.fillText,erase=proto.clearRect;
   const captures=new WeakMap();
   window.e01ReadoutSample=c=>captures.get(c)??[];
   proto.clearRect=function(...args){
     const r=erase.apply(this,args);
     if(this.canvas.dataset.testid===canvasId)captures.set(this.canvas,[]);
     return r;
   };
   proto.fillText=function(text,x,y,...args){
     if(this.canvas.dataset.testid!==canvasId)return original.call(this,text,x,y,...args);
     const metrics=this.measureText(text),t=this.getTransform(),
       left=x-metrics.actualBoundingBoxLeft,right=x+metrics.actualBoundingBoxRight,
       top=y-metrics.actualBoundingBoxAscent,bottom=y+metrics.actualBoundingBoxDescent;
     const corners=[new DOMPoint(left,top),new DOMPoint(right,top),new DOMPoint(left,bottom),new DOMPoint(right,bottom)]
       .map(p=>t.transformPoint(p));
     const row={text,font:this.font,fill:this.fillStyle,box:{
       left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
       top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))}};
     const b=row.box,l=Math.max(0,Math.floor(b.left)-2),topPx=Math.max(0,Math.floor(b.top)-2);
     const w=Math.max(0,Math.min(this.canvas.width,Math.ceil(b.right)+2)-l);
     const h=Math.max(0,Math.min(this.canvas.height,Math.ceil(b.bottom)+2)-topPx);
     const field=/^E = .* V\/m$/.test(text)&&this.fillStyle==='#38bdf8'&&w>0&&h>0;
     const before=field?this.getImageData(l,topPx,w,h).data:null;
     const r=original.call(this,text,x,y,...args);
     if(before){
       const after=this.getImageData(l,topPx,w,h).data,mask=[];
       for(let i=0;i<after.length;i+=4){
         if(Math.max(...[0,1,2,3].map(k=>Math.abs(after[i+k]-before[i+k])))>=12)mask.push([l+(i/4)%w,topPx+Math.floor(i/4/w)]);
       }
       row.mask=mask;
     }
     const calls=captures.get(this.canvas)??[];
     if(calls.length>64)calls.splice(0,calls.length-64);
     calls.push(row);
     captures.set(this.canvas,calls);return r;
   };
 },id);
}
async function sample(r){
 await settle(r.page);
 const s=await r.canvas.evaluate(canvas=>{
  const ctx=canvas.getContext('2d'),width=canvas.width,height=canvas.height,rect=canvas.getBoundingClientRect(),
    rx=rect.width/width,ry=rect.height/height;
  const box=(el)=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
  const screen=b=>({left:rect.left+b.left*rx,right:rect.left+b.right*rx,top:rect.top+b.top*ry,bottom:rect.top+b.bottom*ry});
  const visible=el=>el&&el.getClientRects().length&&el.getBoundingClientRect().width>0&&getComputedStyle(el).visibility!=='hidden';
  const scalar=[...document.querySelectorAll('[data-scalar-group] > button[data-testid^="direct-scalar-"]')].filter(visible);
  const protect=scalar.flatMap(el=>{
    const owner={kind:el.dataset.testid,box:box(el)};
    const editor=el.getAttribute('aria-expanded')==='true'?document.getElementById(el.getAttribute('aria-controls')):null;
    return visible(editor)?[owner,{kind:el.dataset.testid+'-editor',box:box(editor),scrollHeight:editor.scrollHeight,clientHeight:editor.clientHeight}]:[owner];
  });
  for(const el of document.querySelectorAll('[data-testid="topbar-actions"],[data-testid="topbar-transport"],[data-testid="stage-tool-dock"],[data-testid="floating-scope-dock"],[data-testid="right-control-panel"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"]')){
    if(visible(el))protect.push({kind:el.dataset.testid,box:box(el)});
  }
  const all=window.e01ReadoutSample(canvas);
  const match=g=>/^E = .* V\/m$/.test(g.text)&&g.fill==='#38bdf8';
  const idx=all.findLastIndex(match),prev=idx<0?-1:all.slice(0,idx).findLastIndex(match);
  const glyphs=all.slice(prev+1).filter((g,j,a)=>a.findLastIndex(h=>h.text===g.text)===j)
    .map(({mask,...g})=>({...g,screen:screen(g.box)}));
  const label=glyphs.find(match);
  const b=label?.box;
  const pixels=ctx.getImageData(0,0,width,height).data;
  const within=(x,y,b)=>x>b.left&&x<b.right&&y>b.top&&y<b.bottom;
  const inside=(a,b)=>a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
  const pad=(b,m)=>({left:b.left-m,right:b.right+m,top:b.top-m,bottom:b.bottom+m});
  const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  const clip={left:Math.max(0,rect.left),right:Math.min(innerWidth,rect.right),
      top:Math.max(0,rect.top),bottom:Math.min(innerHeight,rect.bottom)};
  const mask=all[idx]?.mask??[];
  const ink=mask.length,coverInk=mask.filter(([x,y])=>protect.some(o=>within(rect.left+(x+.5)*rx,rect.top+(y+.5)*ry,o.box))).length;
  // One fixed upper-CSS rail derived from the actual viewport, checked against real page boxes
  // and the raw same-frame canvas. Test it without altering the renderer.
  const center={x:rect.left+rect.width/2,y:rect.top+Math.max(31,Math.min(80,rect.height*.12))};
  const rail=b?{left:center.x-(label.screen.right-label.screen.left)/2,right:center.x+(label.screen.right-label.screen.left)/2,
    top:center.y-(label.screen.bottom-label.screen.top)/2,bottom:center.y+(label.screen.bottom-label.screen.top)/2}:null;
  let railStrongPaint=0;
  if(rail){for(let y=Math.max(0,Math.floor((rail.top-rect.top-5)/ry));y<Math.min(height,Math.ceil((rail.bottom-rect.top+5)/ry));y++)
    for(let x=Math.max(0,Math.floor((rail.left-rect.left-5)/rx));x<Math.min(width,Math.ceil((rail.right-rect.left+5)/rx));x++){
      const i=4*(y*width+x),R=pixels[i],G=pixels[i+1],B=pixels[i+2];
      if(pixels[i+3]>=100&&Math.max(R,G,B)>85)railStrongPaint++;
    }}
  const ob=label?protect.map(o=>({kind:o.kind,overlapPx2:overlap(label.screen,o.box)})).filter(o=>o.overlapPx2>0):[];
  return {frame:JSON.parse(canvas.dataset.electroRendered),camera:JSON.parse(canvas.dataset.electroView),rect:box(canvas),clip,
    label,glyphs:glyphs.filter(g=>g.text!==label?.text),safe:!!label&&inside(label.screen,clip),ink,coverInk,obstacles:protect,overlap:ob,
    rail:rail&&{box:rail,inside:inside(pad(rail,5),clip),strongPixels:railStrongPaint,
      hostBoxes:protect.filter(o=>overlap(pad(rail,5),o.box)>0).map(o=>o.kind),
      otherLabels:glyphs.filter(g=>g!==label&&overlap(pad(rail,5),g.screen)>0).map(g=>g.text)}};
 });
 assert.equal(s.frame.mode,'uniform-three-point');assert.equal(s.frame.t,0);
 assert.ok(s.label,'No real blue field label painted');
 assert.equal(s.label.text,'E = '+s.frame.eMag.toFixed(2)+' V/m');
 assert.ok(s.ink>=40,'Rendered field label contains insufficient changed glyph pixels: '+s.ink+' '+JSON.stringify(s.label));
 return s;
}
async function picture(r,name){
 const f=r.host+'-'+name+'.png';
 const b=await r.page.screenshot({path:path.join(out,f),animations:'disabled'});
 report.images[f]={sha256:sha(b),bytes:b.length};
 return f;
}
async function assess(r,row,name,expected){
 const measured=await sample(r);equalState(measured.frame,expected);
 row.steps.push({name,...measured,image:await picture(r,row.id+'-'+name)});
}
async function closeOwner(r){
 const btn=r.page.getByTestId('direct-scalar-test-charge-ratio');
 const editor=r.page.getByTestId('direct-scalar-value-testChargeRatio');
 await editor.press('Escape');await editor.waitFor({state:'detached'});
 assert.equal(await btn.getAttribute('aria-expanded'),'false');
}
try{
 const cases=[
  {host:'web',id:'compact-short',width:390,height:844,short:true},
  {host:'web',id:'compact-stock',width:390,height:844,short:false},
  {host:'web',id:'desktop',width:1440,height:900,short:false},
  {host:'file',id:'compact-short',width:390,height:844,short:true},
  {host:'file',id:'compact-stock',width:390,height:844,short:false},
 ];
 for(const c of cases){
  const fileOrigin=c.host==='file',canvasId=fileOrigin?'sf-canvas':'simulation-canvas';
  const row={...c,steps:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},deviceScaleFactor:1,locale:'zh-CN',
    offline:fileOrigin,serviceWorkers:'block'});
  try{
   await instrument(ctx,canvasId);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   const r={host:c.host,page,file:fileOrigin,canvas:page.getByTestId(canvasId)};
   page.on('pageerror',e=>row.errors.push(e.message));
   page.on('request',q=>{if(/^https?:/.test(q.url())&&(fileOrigin||!q.url().startsWith(srv.origin+'/')))row.errors.push(q.url());});
   await page.goto(fileOrigin?pathToFileURL(path.resolve(fixture)).href:srv.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   if(fileOrigin)await page.waitForFunction(id=>document.querySelector('[data-preset-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',preset);
   else assert.equal(new URL(page.url()).searchParams.get('preset'),preset);
   await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const x=JSON.parse(c?.dataset.electroRendered??'null');return x?.mode==='uniform-three-point'&&x.t===0&&x.vx===1&&x.vy===0;},canvasId);
   await pane(r,false);
   if(c.short)await configureShort(r);
   await r.canvas.scrollIntoViewIfNeeded();
   const state=(await sample(r)).frame;
   if(c.short){assert.equal(state.vx,.8);assert.equal(state.vy,.4);}
   row.ua=await page.evaluate(()=>navigator.userAgent);
   const btn=page.getByTestId('direct-scalar-test-charge-ratio');
   await btn.waitFor({state:'visible'});
   await assess(r,row,'closed',state);
   await btn.click();
   const val=page.getByTestId('direct-scalar-value-testChargeRatio');
   await val.waitFor({state:'visible'});
   assert.equal(Number(await val.inputValue()),state.testChargeRatio);
   assert.equal(await btn.getAttribute('aria-expanded'),'true');
   await assess(r,row,'open',state);
   if(c.id==='compact-short'){
    await page.setViewportSize({width:375,height:812});
    await r.canvas.scrollIntoViewIfNeeded();
    await val.waitFor({state:'visible'});
    await assess(r,row,'resize-open',state);
    await closeOwner(r);
    await assess(r,row,'resize-closed',state);
    await page.setViewportSize({width:c.width,height:c.height});
    await r.canvas.scrollIntoViewIfNeeded();
   }else await closeOwner(r);
   await assess(r,row,'restored',state);
   const reset=fileOrigin?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
   await reset.click();await assess(r,row,'reset',state);
   assert.deepEqual(row.errors,[]);
   row.status='MEASURED';
  }catch(e){row.error=String(e.stack??e);row.status='HOLD';report.failures.push(c.host+'/'+c.id+': '+String(e.message??e));}
  finally{await ctx.close();}
 }
} finally {await browser.close();await new Promise(r=>srv.server.close(r));}
const compact=report.rows.filter(r=>r.host==='web'&&r.id.startsWith('compact'));
if(phase==='candidate'){
 const pin='docs/final-parallel/direct-manipulation-dot/e01-readout-visual/0dda32bcff75f06d7749693c90bf0855ea400035/report.json';
 const bytes=fs.readFileSync(pin);
 assert.equal(sha(bytes),'ac2457e86f97408d461f0ed12d3cf0163b359f046b0870bdfbc68405fb6e2b0f');
 const baseline=JSON.parse(bytes);
 assert.equal(baseline.source,'0dda32bcff75f06d7749693c90bf0855ea400035');
 report.legacyComparison=[];
 for(const row of report.rows){
   const old=baseline.rows.find(q=>q.host===row.host&&q.id===row.id);
   if(!old||old.steps.length!==row.steps.length||row.ua!==old.ua){report.failures.push(row.host+'/'+row.id+' missing actions or user-agent changed');continue;}
   for(const step of row.steps){
     const prior=old.steps.find(q=>q.name===step.name),name=row.host+'/'+row.id+'/'+step.name;
     try{
       assert.ok(prior);
       assert.deepEqual(step.frame,prior.frame);
       assert.deepEqual(step.camera,prior.camera);
       assert.deepEqual(step.obstacles,prior.obstacles);
       assert.equal(step.label.text,prior.label.text);
       assert.equal(step.label.font,prior.label.font);
       assert.equal(step.label.fill,prior.label.fill);
       const sameScientificLabels=a=>a.glyphs.filter(x=>/^[ABC]\(|^D \(|^v₀/.test(x.text));
       assert.deepEqual(sameScientificLabels(step),sameScientificLabels(prior));
       if(row.host==='file'||row.id==='desktop'){
         assert.deepEqual(step.label,prior.label);
         assert.equal(step.ink,prior.ink);
         assert.equal(step.coverInk,prior.coverInk);
         report.legacyComparison.push({name,canvasReadbackIdentical:true,originalPngByteIdentical:report.images[step.image].sha256===baseline.images[prior.image].sha256});
       }else{
         assert.equal(step.coverInk,0);
         assert.deepEqual(step.overlap,[]);
         assert.ok(step.safe);
         assert.ok(prior.rail?.inside&&prior.rail?.strongPixels===0&&prior.rail?.hostBoxes.length===0);
         const dist=Math.hypot((step.label.screen.left+step.label.screen.right-prior.rail.box.left-prior.rail.box.right)/2,
           (step.label.screen.top+step.label.screen.bottom-prior.rail.box.top-prior.rail.box.bottom)/2);
         assert.ok(dist<2.5,'measured free slot was not used');
       }
     }catch(e){report.failures.push(name+': '+String(e.message??e));}
   }
 }
}
report.status=report.failures.length?'HOLD':'MEASURED';
const text=JSON.stringify(report,null,2)+'\n';
fs.writeFileSync(path.join(out,'report.json'),text);
console.log('E01_VIS_REPORT_SHA256 '+sha(text));
// Deliver an identical machine report through chunked normal GitHub log reads as well.
const parts=Buffer.from(text).toString('base64').match(/.{1,3000}/g);
parts.forEach((b,i)=>console.log('E01_VIS_REPORT '+i+' '+parts.length+' '+b));
for(const name of ['web-compact-short-closed.png','web-compact-short-open.png']){
 if(!report.images[name])continue;
 const group=fs.readFileSync(path.join(out,name)).toString('base64').match(/.{1,3000}/g);
 group.forEach((b,i)=>console.log('E01_VIS_ORIGINAL '+name+' '+i+' '+group.length+' '+b));
}
if(report.failures.length)process.exitCode=1;
