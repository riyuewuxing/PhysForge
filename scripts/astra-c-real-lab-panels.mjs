import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
// Verify true aligned endpoint labels for the under-compensated tiny plot.
const out='artifacts/x01-narrow-next',html=path.resolve(out,'x01.html'),model='exp-mechanics-error-lab',preset='af-under-compensated-f-intercept';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,preset,viewport:'390x640 plus 1024x768 negative control',status:'HOLD',rows:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
function instrument(){
 const p=CanvasRenderingContext2D.prototype,fill=p.fillText,clear=p.clearRect,rect=p.fillRect,arc=p.arc,paint=p.fill,rows=new WeakMap(),arcs=new WeakMap(),pending=new WeakMap();
 p.clearRect=function(x,y,w,h){if(this.canvas&&w>=this.canvas.width*.9&&h>=this.canvas.height*.9){rows.set(this.canvas,[]);arcs.set(this.canvas,[])}return clear.apply(this,arguments)};
 p.fillRect=function(x,y,w,h){const t=this.getTransform();if(this.canvas&&x===0&&y===0&&Math.abs(w*t.a)>=this.canvas.width*.9&&Math.abs(h*t.d)>=this.canvas.height*.9){rows.set(this.canvas,[]);arcs.set(this.canvas,[])}return rect.apply(this,arguments)};
 p.arc=function(x,y,r,...rest){if(['simulation-canvas','sf-canvas'].includes(this.canvas?.dataset?.testid)){let t=this.getTransform();pending.set(this,{x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f,r})}return arc.call(this,x,y,r,...rest)};
 p.fill=function(...args){if(['simulation-canvas','sf-canvas'].includes(this.canvas?.dataset?.testid)&&pending.has(this)){
  let a=arcs.get(this.canvas);if(!a)arcs.set(this.canvas,a=[]);a.push({...pending.get(this),color:String(this.fillStyle)});pending.delete(this);
 }return paint.apply(this,args)};
 p.fillText=function(text,x,y){if(['simulation-canvas','sf-canvas'].includes(this.canvas?.dataset?.testid)){
   let a=rows.get(this.canvas);if(!a)rows.set(this.canvas,a=[]);let m=this.measureText(String(text)),t=this.getTransform();
   let b={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
   a.push({text:String(text),font:this.font,box:{left:t.a*b.left+t.c*b.top+t.e,right:t.a*b.right+t.c*b.bottom+t.e,top:t.b*b.left+t.d*b.top+t.f,bottom:t.b*b.right+t.d*b.bottom+t.f}});
   if(a.length>1000)a.splice(0,a.length-500);
  }return fill.apply(this,arguments)};
 window.__x01Read=()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');if(!c)return null;
  let q=c.getBoundingClientRect(),sx=q.width/c.width,sy=q.height/c.height;
  const compact=JSON.parse(c.dataset.x01CompactLabels||'[]').map(x=>({...x,left:q.left+x.left*sx,right:q.left+x.right*sx,top:q.top+x.top*sy,bottom:q.top+x.bottom*sy}));
  const circles=(arcs.get(c)||[]).map(x=>({...x,x:q.left+x.x*sx,y:q.top+x.y*sy}));
  return {canvas:q.toJSON(),compact,circles,frame:JSON.parse(c.dataset.mechanicsErrorRendered||'null'),labels:(rows.get(c)||[]).map(x=>({...x,box:{left:q.left+x.box.left*sx,right:q.left+x.box.right*sx,top:q.top+x.box.top*sy,bottom:q.top+x.box.bottom*sy}})),
   title:(()=>{let e=document.querySelector('[data-testid="fullscreen-title"]');return e?.getClientRects().length?e.getBoundingClientRect().toJSON():null})()};
 };
}
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let [width,height] of [[390,640]])for(let host of ['web']){let row={host,width,height,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.addInitScript(instrument);await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model)}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor()}
   await page.waitForFunction(()=>{let c=document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]');let f=JSON.parse(c?.dataset.mechanicsErrorRendered||'null');return f?.scenario==='under-compensated'&&f?.t===0},{timeout:20000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
   const checkPanel=async(stage,reading)=>{
      const obs=await page.evaluate(ids=>ids.flatMap(id=>[...document.querySelectorAll('[data-testid="'+id+'"]')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({id,box:e.getBoundingClientRect().toJSON(),scroll:[e.clientHeight,e.scrollHeight],kind:getComputedStyle(e).overflowY}))),stage?['fullscreen-title','fullscreen-controls','fullscreen-formula','story-hud']:['right-control-panel','floating-scope-dock','btn-expand-oscilloscope','stage-floating-tools']);
      const lab=[...new Map(reading.labels.map(q=>[q.text,q])).values()];assert.ok(lab.length>=12,'at least twelve genuinely painted scientific labels: '+lab.length);assert.ok(lab.some(z=>/OLS|拟合/.test(z.text))&&lab.some(z=>/逐差/.test(z.text)),'real experimental OLS and tape teaching labels');
      const overlaps=obs.map(o=>({...o,covered:lab.map(z=>({text:z.text,area:Math.max(0,Math.min(z.box.right,o.box.right)-Math.max(z.box.left,o.box.left))*Math.max(0,Math.min(z.box.bottom,o.box.bottom)-Math.max(z.box.top,o.box.top))})).filter(z=>z.area>=1)}));
      let ownPanel=null;if(stage){const panel=page.getByTestId('fullscreen-formula');assert.ok(await panel.isVisible());ownPanel=await panel.evaluate(e=>{const b=e.getBoundingClientRect(),rr=q=>q.getBoundingClientRect(),blocked=[...e.querySelectorAll('*')].filter(q=>q.children.length===0&&q.textContent.trim()&&rr(q).height>0&&(rr(q).bottom>b.bottom||rr(q).top<b.top)).map(q=>q.textContent.trim()).slice(-12);return{client:e.clientHeight,offered:e.scrollHeight,overflow:getComputedStyle(e).overflowY,clippedOwn:blocked}})}
      console.log('C_LAB_COMPOSED '+JSON.stringify({width,height,stage,scientificTextCount:lab.length,overlaps,ownPanel}));return {lab:lab.length,overlaps,ownPanel};
    };
   row.initial=await page.evaluate(()=>window.__x01Read());row.ordinaryPanel=await checkPanel(false,row.initial);
    const collapse=page.getByRole('button',{name:'收起示波器',exact:true});await collapse.click();await page.getByTestId('btn-expand-oscilloscope').waitFor();await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
    const center=await page.evaluate(()=>window.__x01Read());const same=v=>({t:v.t,raw:v.rawDots,measured:v.measured,curve:v.curve,ols:v.fitF,theory:v.analyticF});
    assert.deepEqual(same(center.frame),same(row.initial.frame),'collapsing a native host dock cannot alter the experiment');row.collapsedPanel=await checkPanel(false,center);assert.ok(!row.collapsedPanel.overlaps.some(o=>o.id==='floating-scope-dock'),'ordinary dock actually collapsed');console.log('C_LAB_COLLAPSED '+JSON.stringify({covered:row.collapsedPanel.overlaps.map(o=>[o.id,o.covered.map(z=>z.text)]),t:center.frame.t,ols:center.frame.fitF,theory:center.frame.analyticF}));
    await page.getByTestId('btn-expand-oscilloscope').click();await collapse.waitFor();let f=row.initial.frame;
   assert.equal(f.scenario,'under-compensated');assert.equal(f.t,0);assert.equal(f.rawDots.length,7);assert.equal(f.curve.length,6);assert.equal(f.measured.length,6);
   assert.ok(Math.abs(f.analyticF-.06)<1e-9);assert.ok(Number.isFinite(f.fitF)&&f.fitF>0&&f.fitF!==f.analyticF);
   row.tickLabels=row.initial.compact.filter(x=>x.id.startsWith('graph-tick-'));
   if(host==='file'&&width===390&&process.env.GUARD_BASE!=='1'){
    assert.equal(row.tickLabels.length,4,'tiny file must show both true axis endpoints');
    row.measuredCircles=row.initial.circles.filter(x=>x.color==='#fbbf24'&&x.r===2);assert.equal(row.measuredCircles.length,6,'six actual measured dots must be drawn');
    row.tapeSamples=row.initial.circles.filter(x=>x.color==='#0f172a'&&Math.abs(x.r-1.2)<1e-6);assert.equal(row.tapeSamples.length,7,'seven actual paper-tape dots must remain');
    const handle=row.initial.circles.filter(x=>x.color==='#fbbf24'&&x.r===7);assert.equal(handle.length,1,'actual visible zero control');
    row.handle=handle[0];const h=row.handle, hb={left:h.x-h.r,right:h.x+h.r,top:h.y-h.r,bottom:h.y+h.r};
    for(let i=0;i<row.tapeSamples.length;i++){
      const a=row.tapeSamples[i];assert.ok(Math.hypot(a.x-h.x,a.y-h.y)>=a.r+h.r+2,'zero handle must not obscure sample '+i);
      for(let j=i+1;j<row.tapeSamples.length;j++){const b=row.tapeSamples[j];assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r+1,'tape dots must be distinct');}
    }
    row.rulerLabels=row.initial.compact.filter(x=>x.id.startsWith('ruler-tick-'));
    assert.ok(!row.rulerLabels.some(x=>x.id==='ruler-tick-0'),'remove only overlapping redundant ruler zero label');
    for(const a of row.rulerLabels)assert.ok(gap(a,hb)>=3,'ruler label must clear orange handle');
    const note=row.initial.compact.find(x=>x.id==='tape-note');assert.ok(note&&note.text.includes('黄柄=尺零（非测点）'));
    assert.ok(note.left>=row.initial.canvas.left&&note.right<=row.initial.canvas.right,'tape note must fit');assert.ok(gap(note,hb)>=2,'note and control must not overlap');
    for(const a of row.rulerLabels)assert.ok(gap(a,note)>=4,'ruler labels and note must remain separated');
    for(let i=0;i<row.tickLabels.length;i++)for(let j=i+1;j<row.tickLabels.length;j++){
      let a=row.tickLabels[i],b=row.tickLabels[j];assert.ok(gap(a,b)>=4,'tiny numeric labels need >=4px gap: '+JSON.stringify([a,b]));
    }
    for(const a of row.tickLabels)assert.ok(a.left>=row.initial.canvas.left&&a.right<=row.initial.canvas.right&&a.top>=row.initial.canvas.top&&a.bottom<=row.initial.canvas.bottom,'numeric label clipped');
    for(const a of row.tickLabels)for(const b of row.initial.compact.filter(x=>x.id==='axis-x'||x.id==='axis-y'))assert.ok(gap(a,b)>=4,'axis unit and number collide');
   }
   if(host==='web'&&width===390)assert.ok(row.tickLabels.length>4,'wide enough Web plot must retain all existing labels');
   row.semantic={tapeReadings:f.rawDots.length,forceMeasurements:f.curve.length,plottedMeasurements:f.measured.length,theoryF:f.analyticF,olsExtrapolatedF:f.fitF};
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+width+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   // The screenshot contains the post-compositing pixels, not the draw-call list.
   async function pixelTruth(name, samples){
     const b=fs.readFileSync(path.join(out,host+'-'+width+'-'+name+'.png'));
     return page.evaluate(async({url,pts})=>{
       const im=await createImageBitmap(await (await fetch(url)).blob());
       const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
       const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
       const {data:d}=g.getImageData(0,0,c.width,c.height);const used=new Set();
       return pts.map(({x,y})=>{let min=Infinity,xy=null,rgb=null;
         for(let i=Math.floor(x)-2;i<=Math.floor(x)+2;i++)for(let j=Math.floor(y)-2;j<=Math.floor(y)+2;j++){
           if(Math.hypot(i+.5-x,j+.5-y)>1.35)continue;
           const k=4*(j*c.width+i),v=[d[k],d[k+1],d[k+2]],dist=Math.hypot(v[0]-15,v[1]-23,v[2]-42);
           if(dist<min){min=dist;xy=[i,j];rgb=v}
         }const unique=xy!==null&&!used.has(String(xy));used.add(String(xy));
         return {x,y,min,xy,rgb,unique};});
     },{url:'data:image/png;base64,'+b.toString('base64'),pts:samples});
   }
   await shot('initial');
   if(host==='file'&&width===390&&process.env.GUARD_BASE!=='1'){
     row.initialPixelMarks=await pixelTruth('initial',row.tapeSamples);
     assert.equal(row.initialPixelMarks.length,7);
     for(const [i,q] of row.initialPixelMarks.entries())assert.ok(q.unique&&q.min<=60,'initial final ink missing at '+i+' '+JSON.stringify(q));
   }
   if(host==='file'&&width===390&&process.env.GUARD_BASE!=='1'){
    let h=row.handle;
    assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),h),'sf-canvas','actual shifted handle lies on input canvas');
    await page.mouse.move(h.x,h.y);await page.mouse.down();await page.mouse.move(h.x+10,h.y,{steps:5});await page.mouse.up();
    await page.waitForFunction(()=>{let d=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.mechanicsErrorRendered||'null');return d&&Math.abs(d.offset)>0.01},{timeout:5000});
    row.afterDrag=await page.evaluate(()=>window.__x01Read());
    const movedDots=row.afterDrag.circles.filter(x=>x.color==='#0f172a'&&Math.abs(x.r-1.2)<1e-6);
    assert.equal(movedDots.length,7);assert.deepEqual(movedDots,row.tapeSamples,'ruler move must not move physical sample dots');
    const movedHandle=row.afterDrag.circles.filter(x=>x.color==='#fbbf24'&&x.r===7);
    assert.equal(movedHandle.length,1);assert.ok(movedHandle[0].x>row.handle.x+8,'real handle tracks drag');
    for(const a of movedDots)assert.ok(Math.hypot(a.x-movedHandle[0].x,a.y-movedHandle[0].y)>=a.r+movedHandle[0].r+2,'dragged zero handle must not obscure dots');
    assert.deepEqual(row.afterDrag.frame.curve,row.initial.frame.curve);assert.deepEqual(row.afterDrag.frame.rawDots,row.initial.frame.rawDots);
    assert.equal(row.afterDrag.frame.fitF,row.initial.frame.fitF);assert.equal(row.afterDrag.frame.t,0);await shot('handle-drag');
    row.dragPixelMarks=await pixelTruth('handle-drag',movedDots);
    assert.equal(row.dragPixelMarks.length,7);
    for(const [i,q] of row.dragPixelMarks.entries())assert.ok(q.unique&&q.min<=60,'dragged final ink missing at '+i+' '+JSON.stringify(q));
    const raw=row.initial.frame.rawDots,dt=.1;
    const d2=raw.slice(2).map((p,i)=>(p.posCm-2*raw[i+1].posCm+raw[i].posCm)*.01/(dt*dt));
    assert.ok(d2.every(v=>Math.abs(v-row.initial.frame.aTrue)<1e-7),'independent paper-tape second differences');
    const pairs=row.initial.frame.curve;assert.equal(pairs.length,6);
    row.independent={paperSecondDifferences:d2,distinctFinalMarks:[row.initialPixelMarks.length,row.dragPixelMarks.length]};
   }
   let texts=row.initial.labels.filter(x=>/理论|OLS|拟合|逐差|加速度/.test(x.text));
   row.scientificInk=texts.map(x=>({...x,insideCanvas:x.box.left>=row.initial.canvas.left&&x.box.right<=row.initial.canvas.right&&x.box.top>=row.initial.canvas.top&&x.box.bottom<=row.initial.canvas.bottom}));
   assert.ok(texts.length>0,'no science text captured');assert.deepEqual(row.errors,[]);
   if(host==='web'){
    await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
    await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
    row.stage=await page.evaluate(()=>window.__x01Read());row.fullscreenPanel=await checkPanel(true,row.stage);await shot('stage');const formulaPanel=page.getByTestId('fullscreen-formula');await formulaPanel.hover();await page.mouse.wheel(0,500);await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="fullscreen-formula"]');return p&&p.scrollTop>0});const pan=await formulaPanel.evaluate(e=>({top:e.scrollTop,height:e.clientHeight,scroll:e.scrollHeight,bottomReach:e.scrollTop+e.clientHeight>=e.scrollHeight-1}));assert.ok(pan.bottomReach);assert.deepEqual(same((await page.evaluate(()=>window.__x01Read())).frame),same(row.stage.frame));row.formulaAtBottom=pan;await shot('formula-readout-scroll');console.log('C_LAB_SCROLL '+JSON.stringify(pan));
    const overlays=await page.evaluate(()=>['fullscreen-title','fullscreen-controls','fullscreen-formula','story-hud','live-formula-hud'].flatMap(id=>[...document.querySelectorAll('[data-testid="'+id+'"]')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({id,box:e.getBoundingClientRect().toJSON(),text:e.innerText.slice(0,100)}))));
    const labels=[...new Map(row.stage.labels.map(q=>[q.text,q])).values()];const hits=overlays.map(o=>({id:o.id,box:o.box,text:o.text,occluded:labels.map(z=>({text:z.text,gap:gap(z.box,o.box),px:Math.max(0,Math.min(z.box.right,o.box.right)-Math.max(z.box.left,o.box.left))*Math.max(0,Math.min(z.box.bottom,o.box.bottom)-Math.max(z.box.top,o.box.top))})).filter(z=>z.px>=1)}));
    assert.ok(overlays.some(x=>x.id==='fullscreen-title'));assert.ok(overlays.some(x=>x.id==='fullscreen-formula'));row.hostOverlay=hits;console.log('C_X01_HOST '+JSON.stringify({width,height,hits}));
    const physics=x=>{let {screenBounds,...v}=x;return v};assert.deepEqual(physics(row.stage.frame),physics(row.initial.frame));
    row.stageText=row.stage.labels.filter(x=>/理论|OLS|拟合|逐差|加速度/.test(x.text)).map(x=>({...x,titleGap:row.stage.title?gap(x.box,row.stage.title):null}));
   }
   row.status='OBSERVED_NO_VISUAL_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-'+width+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===1&&report.rows.every(x=>x.status==='OBSERVED_NO_VISUAL_PASS')?'OBSERVED_NO_VISUAL_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');if(report.status==='HOLD')console.error(report.rows.map(z=>[z.width,z.error]));if(report.status==='HOLD')process.exitCode=1;
}
