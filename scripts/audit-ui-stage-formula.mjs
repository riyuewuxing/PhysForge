// Stage formula reachability: actual native scroll and disclosure; no physics signoff.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,entry=process.env.PF_SHELL_EXPECTED_ENTRY,product=process.env.PF_UI_PRODUCT;
const mode=process.env.PF_STAGE_FORMULA_MODE??'pilot',shard=Number(process.env.PF_STAGE_FORMULA_SHARD??0);
assert.ok(source&&entry&&product);
const inventory=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys;
assert.equal(inventory.length,256);assert.ok(!inventory.some(k=>k.model==='stse-em-launch-regen-brake'));
const models=['builder-optics-ray','builder-circuit-mna','em-induction-double-rod','em-3d-magnetic-fields','builder-mechanics-lab','wave-2d-ripple-fdtd','thermo-cycles-kinetic-md','comp-relativity-quantum-tunneling'];
const reps=models.map(model=>inventory.find(k=>k.model===model));assert.ok(reps.every(Boolean));
const themes=['chalkboard','projector'];
const representatives=[...new Set(inventory.map(k=>k.model))].map(m=>inventory.find(k=>k.model===m));
assert.equal(representatives.length,42);
const liveTargets=[
 ['wave-2d-ripple-fdtd','fdtd-refraction-snell','rippleRendered'],
 ['thermo-cycles-kinetic-md','kinetic-md-300-maxwell','thermalRendered'],
 ['comp-relativity-quantum-tunneling','tdse-sub-barrier-tunneling','relativityQuantumRendered'],
].map(([model,preset,marker])=>{const k=inventory.find(k=>k.model===model&&k.preset===preset);assert.ok(k);return {...k,marker};});
const variants=(keys,dimensions)=>keys.flatMap(k=>dimensions.flatMap(([width,height])=>themes.map(theme=>({...k,width,height,theme}))));
assert.ok(['pilot','full','wide','live'].includes(mode));
const cases=mode==='pilot'?reps.flatMap(k=>[[1024,571],[1733,864],[390,844],[3840,2160]].map(([width,height])=>({...k,width,height,theme:height>width?'projector':'chalkboard'}))):mode==='wide'?variants(representatives.filter((_,i)=>i%3===shard),[[1733,864],[3840,2160]]):mode==='live'?variants(liveTargets,[[1024,571],[1733,864]]):inventory.filter((_,i)=>i%8===shard).flatMap(k=>themes.map(theme=>({...k,width:1024,height:571,theme})));
const out=path.resolve('artifacts/ui-t04-stage-formula-'+mode+'-'+shard);fs.mkdirSync(out,{recursive:true});
const report={source,entry,product,mode,shard,scope:'ACTUAL_STAGE_FORMULA_DISCLOSURE_AND_SCROLL_REACHABILITY',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{for(const c of cases){
 const row={...c,issues:[],errors:[],external:[],screenshots:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',hasTouch:c.width<500,isMobile:c.width<500});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(18000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
  const gate=(ok,msg)=>{if(!ok)row.issues.push(msg);};
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const capture=async label=>{const file=[c.model,c.preset,c.width+'x'+c.height,c.theme,label].join('--')+'.png',png=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,sha256:sha(png)});};
  await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(c.model)+'&preset='+encodeURIComponent(c.preset),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
  if(!await p.getByTestId('preset-select').isVisible()){
   await p.getByTestId('btn-tools-menu').click();
   await p.getByTestId('btn-tools-parameter-panel').click();
  }
  await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,c.preset,true);
  assert.equal(await p.getByTestId('preset-select').inputValue(),c.preset);
  if(await p.locator('html').getAttribute('data-theme')!==c.theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,c.theme);}
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
  assert.equal(new URL(actual).pathname,entry);
  if(c.width<500&&await p.getByTestId('right-control-panel').isVisible()){
   await p.getByTestId('btn-tools-menu').click();
   await p.getByTestId('btn-tools-parameter-panel').click();
  }
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});await settle();
  const panel=p.getByTestId('fullscreen-formula');
  // A formula-less stage is legitimate only if the source studio has no formula item.
  if(!await panel.isVisible()){
   await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('right-control-panel').waitFor({state:'visible'});
   row.formulaLess=await p.locator('[data-testid=right-control-panel] [data-formula-id]').count()===0;gate(row.formulaLess,'missing stage formula despite studio items');
   continue;
  }
  await panel.locator('.katex').first().waitFor({state:'visible'});await settle();
  if(mode==='pilot')await capture('initial');
  const detail=panel.getByTestId('e10-formula-detail');
  if(await detail.count()){const summary=detail.locator('summary');await summary.click();gate(await detail.getAttribute('open')!==null,'E10 disclosure did not open');row.disclosure=true;await settle();}
  const readouts=panel.getByTestId('btn-stage-readouts');
  if(await readouts.count()){if(await readouts.getAttribute('aria-expanded')==='false')await readouts.click();gate(await readouts.getAttribute('aria-expanded')==='true','readout disclosure not expanded');}
  await settle();
  const measure=()=>panel.evaluate(el=>{
   const visible=e=>e.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true})&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
   const scrolls=[el,...el.querySelectorAll('*')].filter(e=>visible(e)&&e instanceof HTMLElement&&(e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)&&/auto|scroll/.test(getComputedStyle(e).overflowX+' '+getComputedStyle(e).overflowY));
   const original=scrolls.map(e=>[e,e.scrollLeft,e.scrollTop]);scrolls.forEach(e=>{e.scrollLeft=0;e.scrollTop=0;});
   const items=[...el.querySelectorAll('.katex-html')].filter(visible);
   const inkRows=items.map(html=>{
    const m=html.closest('.katex');const rr=document.createRange();rr.selectNodeContents(html);const ink=rr.getBoundingClientRect();
    let b={left:ink.left,right:ink.right,top:ink.top,bottom:ink.bottom};
    const defects=[],ancestors=[];
    for(let a=html.parentElement;a;a=a.parentElement){
     const s=getComputedStyle(a),r=a.getBoundingClientRect(),x=r.left+a.clientLeft,y=r.top+a.clientTop;
     if(a.clientWidth>0&&/auto|scroll|hidden|clip/.test(s.overflowX)){
      const allowed=/auto|scroll/.test(s.overflowX)?a.scrollWidth:a.clientWidth;
      if(b.left<x-2||b.right>x+allowed+2)defects.push({axis:'x',kind:'unreachable-ink',ancestor:a.className.toString().slice(0,120),overBefore:x-b.left,overAfter:b.right-x-allowed});
      if(/auto|scroll/.test(s.overflowX)){b.left=Math.max(x,b.left);b.right=Math.min(x+a.clientWidth,b.right);}
     }
     if(a.clientHeight>0&&/auto|scroll|hidden|clip/.test(s.overflowY)){
      const allowed=/auto|scroll/.test(s.overflowY)?a.scrollHeight:a.clientHeight;
      if(b.top<y-2||b.bottom>y+allowed+2)defects.push({axis:'y',kind:'unreachable-ink',ancestor:a.className.toString().slice(0,120),overBefore:y-b.top,overAfter:b.bottom-y-allowed});
      if(/auto|scroll/.test(s.overflowY)){b.top=Math.max(y,b.top);b.bottom=Math.min(y+a.clientHeight,b.bottom);}
     }
     if(a===el)break;
    }
    return {text:html.textContent?.slice(0,180),font:parseFloat(getComputedStyle(m).fontSize),width:ink.width,height:ink.height,defects};
   });
   const scrolling=scrolls.map(e=>{
    const expectedX=Math.max(0,e.scrollWidth-e.clientWidth),expectedY=Math.max(0,e.scrollHeight-e.clientHeight);
    e.scrollLeft=e.scrollWidth;e.scrollTop=e.scrollHeight;
    const actualX=e.scrollLeft,actualY=e.scrollTop;
    const s=getComputedStyle(e);return {id:e.dataset.testid??e.className.toString().slice(0,120),expectedX,expectedY,actualX,actualY,overflowX:s.overflowX,overflowY:s.overflowY};
   });
   original.forEach(([e,x,y])=>{e.scrollLeft=x;e.scrollTop=y;});
   return {layout:el.dataset.layout,inkRows,scrolling,parseErrors:el.querySelectorAll('.katex-error').length};
  });
  const verifyMetrics=(metrics,label)=>{
   gate(metrics.inkRows.length>0,label+' no visible math after disclosure');gate(metrics.parseErrors===0,label+' KaTeX parse errors');
   for(const a of metrics.inkRows){gate(a.font>0&&a.width>0&&a.height>0,label+' empty math ink');for(const d of a.defects)gate(false,label+' '+a.text+' '+JSON.stringify(d));}
   for(const s of metrics.scrolling){if(/auto|scroll/.test(s.overflowX))gate(Math.abs(s.actualX-s.expectedX)<=2,label+' horizontal scroll cannot reach end: '+s.id);if(/auto|scroll/.test(s.overflowY))gate(Math.abs(s.actualY-s.expectedY)<=2,label+' vertical scroll cannot reach end: '+s.id);}
  };
  row.metrics=await measure();verifyMetrics(row.metrics,'initial');
  if(mode==='wide'&&c.width===3840&&c.theme==='chalkboard')await capture('wide-4k');
  if(mode==='live'){
   const clock=()=>p.evaluate(marker=>{const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[marker]??'{}');return q.outerTime??q.t??null;},c.marker);
   await p.waitForFunction(marker=>{const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[marker]??'{}');return Number.isFinite(q.outerTime??q.t);},c.marker);
   const before=await clock(),play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   assert.ok(Number.isFinite(before)&&await play.isVisible()&&await play.isEnabled(),'actual live stage clock or transport missing');
   await play.click();
   await p.waitForFunction(({marker,before})=>{const q=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[marker]??'{}');return (q.outerTime??q.t)>before+.01;},{marker:c.marker,before});
   await settle();const running=await clock(),runningMetrics=await measure();
   verifyMetrics(runningMetrics,'running');await capture('running');
   await play.click();await settle();const paused=await clock(),pausedMetrics=await measure();
   verifyMetrics(pausedMetrics,'paused');await capture('paused');
   row.live={before,running,paused,runningMetrics,pausedMetrics};gate(running>before+.01&&paused>=running,'live clock did not advance monotonically');
  }
  if(mode==='pilot'||row.issues.length){
   // Use the browser's native wheel on the outer panel and record movement,
   // separate from scroll extent measurements; never replace the UI markup.
   const r=await panel.boundingBox();if(r){await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.wheel(0,Math.max(r.height*3,300));await settle();}
   row.afterWheel=await panel.evaluate(e=>({top:e.scrollTop,height:e.scrollHeight,client:e.clientHeight,readoutTop:e.querySelector('[data-testid=stage-formula-values]')?.scrollTop??null}));
   await capture('scroll');
  }
  if(row.disclosure){await detail.locator('summary').click();gate(await detail.getAttribute('open')===null,'E10 disclosure did not close');}
  await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
 }catch(e){row.errors.push(String(e));}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.model,c.preset,c.width,c.theme,row.metrics?.inkRows.length,row.issues.length,row.errors);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.issues.length||r.errors.length||r.external.length||(!r.formulaLess&&!r.metrics)||(mode==='live'&&!r.live))?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
