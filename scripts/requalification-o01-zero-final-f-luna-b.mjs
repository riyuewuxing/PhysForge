import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='895e805a30f39a2a6ea114a738f6b27a2fa54320';
const retainedProduct='3b71bb1bb27bbb8efbf09b8f197f606a8da0e4de';
const model='optics-wave-interference',preset='wedge-zero-angle',out='artifacts/o01-zero-final-f';
const target={mode:'thin-film-wedge',wedgeAngleDeg:0,defectMode:'flat',wavelengthNm:589,halfWaveLoss:true};
const phaseLabel='两反射束相对相移 π',formulaId='wave-optics-eq';
const r={base,model,preset,status:'NOT_RUN',images:[],phases:{},failures:[],errors:[],consoleErrors:[],external:[],control:{},formula:{},svg:{}};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
function verify(){
  const source=git('rev-parse','HEAD');assert.equal(source,process.env.GITHUB_SHA);
  assert.deepEqual(git('diff','--name-only',base,source).split('\n').sort(),[
    '.github/workflows/v4-dot-o01-zero-final-f-luna-b.yml',
    'docs/v4-luna-b-o01-zero-final-f-receipt.md',
    'scripts/requalification-o01-zero-final-f-luna-b.mjs',
    'simulations/optics-wave-interference/flatContactFormula.test.ts',
    'simulations/optics-wave-interference/plugin.ts'
  ]);
  const root='apps/web/dist',stamp='t02-build-provenance.json',s=JSON.parse(fs.readFileSync(root+'/'+stamp));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=dir+'/'+e.name;return e.isDirectory()?walk(f):e.name===stamp?[]:[[f.slice(root.length+1),d(fs.readFileSync(f))]];
  });
  assert.equal(s.source,retainedProduct);assert.equal(String(s.run),'47413826216');
  assert.equal(s.distSha256,'5a464fc8ad69f51550c986d84b5e1d19ac36761cdf0c67c5becfd5bf6d8a6b44');
  assert.deepEqual(git('diff','--name-only',retainedProduct,source).split('\n').sort(),[
    '.github/workflows/v4-dot-o01-zero-final-f-luna-b.yml',
    'docs/v4-luna-b-o01-zero-final-f-receipt.md',
    'scripts/requalification-o01-zero-final-f-luna-b.mjs'
  ]);
  assert.equal(s.indexSha256,d(fs.readFileSync(root+'/index.html')));assert.equal(s.distSha256,d(JSON.stringify(walk(root))));
  r.source=source;r.build=s;r.closure={};
  for(const p of ['apps/web/src/components/SimulationStage.tsx','apps/web/src/App.tsx','apps/singlefile-exporter/export.mjs',
    ...['engine.ts','presets.ts','sceneGeometry.ts','flatContactCaptions.ts','gratingClassroomLayout.ts','plugin.ts'].map(x=>'simulations/optics-wave-interference/'+x)]){
    const a=git('rev-parse',base+':'+p),b=git('rev-parse',source+':'+p);
    assert.equal(a===b,!p.endsWith('/plugin.ts'),p);r.closure[p]=[a,b];
  }
}
function instrument(){
  const id='simulation-canvas',root=()=>document.querySelector('[data-testid="simulation-canvas"]'),f=new WeakMap(),p=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText,beginPath,moveTo,lineTo,stroke,arc,drawImage}=p,events=[];
  const pt=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{const a=pt(m,x,y),b=pt(m,x+w,y+h);return {left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};};
  p.fillRect=function(x,y,w,h){if(this.canvas?.dataset?.testid===id&&x===0&&y===0){const m=this.getTransform();if(Math.abs(w*m.a-this.canvas.width)<2&&Math.abs(h*m.d-this.canvas.height)<2)f.set(this.canvas,{labels:[],arcs:[],raster:null,rail:null,n:0});}return fillRect.apply(this,arguments);};
  p.fillText=function(t,x,y){const g=f.get(this.canvas);if(g){const m=this.getTransform(),k=this.measureText(t);
    g.labels.push({text:String(t),anchor:pt(m,x,y),ink:box(m,x-k.actualBoundingBoxLeft,y-k.actualBoundingBoxAscent,k.actualBoundingBoxLeft+k.actualBoundingBoxRight,k.actualBoundingBoxAscent+k.actualBoundingBoxDescent)});}
    return fillText.apply(this,arguments);};
  p.beginPath=function(){const g=f.get(this.canvas);if(g){g.n=0;g.start=null;g.end=null;}return beginPath.apply(this,arguments);};
  p.moveTo=function(x,y){const g=f.get(this.canvas);if(g){g.start=[x,y];g.n++;}return moveTo.apply(this,arguments);};
  p.lineTo=function(x,y){const g=f.get(this.canvas);if(g){g.end=[x,y];g.n++;}return lineTo.apply(this,arguments);};
  p.stroke=function(){
    const g=f.get(this.canvas);if(g?.n===2&&g.start&&g.end&&Math.abs(this.lineWidth-2)<.001&&['#fbbf24','#92400e'].includes(this.strokeStyle)&&
      Math.abs(g.start[1]-g.end[1])<.001&&Math.abs(g.end[0]-g.start[0])>40){const m=this.getTransform();g.rail={a:pt(m,...g.start),b:pt(m,...g.end)};}
    return stroke.apply(this,arguments);
  };
  p.arc=function(x,y,rad,a,b){const g=f.get(this.canvas);if(g&&rad>=5&&rad<=15&&a===0&&b>6.2)g.arcs.push({...pt(this.getTransform(),x,y),rad});return arc.apply(this,arguments);};
  p.drawImage=function(s,...a){const g=f.get(this.canvas);if(g&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32)g.raster={source:s,coords:box(this.getTransform(),...a)};return drawImage.call(this,s,...a);};
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','wheel'])
    document.addEventListener(type,e=>{if(e.target?.dataset?.testid!==id||(type==='pointermove'&&!(e.buttons&1)))return;
      events.push({type,x:e.clientX,y:e.clientY,buttons:e.buttons,trust:e.isTrusted,capture:'pointerId'in e&&e.target.hasPointerCapture(e.pointerId)});},true);
  window.__zeroF={events,async read(){
    const c=root(),g=c&&f.get(c);if(!g)return null;
    const v=c.getBoundingClientRect(),sx=v.width/c.width,sy=v.height/c.height,pt=q=>({x:q.x*sx,y:q.y*sy});
    const box=q=>({left:q.left*sx,right:q.right*sx,top:q.top*sy,bottom:q.bottom*sy});
    const hex=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),s=>s.toString(16).padStart(2,'0')).join('');
    const st=JSON.parse(c.dataset.waveOpticsRendered||'null');
    const raw=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const raster=g.raster?.source;const input=raster?.getContext('2d').getImageData(0,0,raster.width,raster.height).data;
    const [canvasSha,rasterSha]=await Promise.all([hex(raw),input?hex(input):null]);
    const chrome={};
    for(const key of ['fullscreen-title','story-hud','fullscreen-controls']){
      const e=document.querySelector('[data-testid="'+key+'"]');if(!e?.getClientRects().length)continue;
      chrome[key]=[...e.children].map(v=>{const q=v.getBoundingClientRect();return {left:q.left-v0().left,right:q.right-v0().left,top:q.top-v0().top,bottom:q.bottom-v0().top};});
    }
    function v0(){return v;}
    return {state:st,canvasSha,rasterSha,viewport:{x:v.left,y:v.top,w:v.width,h:v.height,backing:[c.width,c.height]},chrome,
      raster:g.raster?box(g.raster.coords):null,rail:g.rail?{a:pt(g.rail.a),b:pt(g.rail.b)}:null,arcs:g.arcs.map(pt),
      labels:g.labels.map(l=>({text:l.text,anchor:pt(l.anchor),ink:box(l.ink)}))};
  }};
}
const read=p=>p.evaluate(()=>window.__zeroF.read());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const away=p=>p.mouse.move(2,2);
const pick=p=>p.getByTestId('preset-select');
async function state(p,e=target){
  await p.waitForFunction(expected=>{const f=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.waveOpticsRendered||'null');
    return f?.t===0&&f?.outerTime===0&&Object.entries(expected).every(([k,v])=>f[k]===v);},e,{timeout:9000});
}
async function readAfter(p,e=target){await state(p,e);await settle(p);return read(p);}
async function picture(p,n,locator){
  const file=n+'.png',o={path:path.join(out,file)},q=locator?await locator.screenshot(o):await p.screenshot(o);
  r.images.push({file,bytes:q.length,sha256:d(q),source:locator?'native locator crop':'native viewport original'});return file;
}
async function hold(p,x,y){assert.ok(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.testid==='simulation-canvas',[x,y]),'gesture must target real canvas');}
async function full(p,on){
  await p.getByTestId(on?'btn-fullscreen-speech':'btn-exit-fullscreen-speech').click();
  await p.getByTestId(on?'btn-exit-fullscreen-speech':'btn-fullscreen-speech').waitFor({state:'visible'});await settle(p);
}
async function control(p){
  await away(p);
  const before=await readAfter(p);assert.ok(before.rail&&before.arcs.length);
  const range=before.rail,right=Math.max(range.a.x,range.b.x),left=Math.min(range.a.x,range.b.x);
  const point=nm=>({x:before.viewport.x+left+(right-left)*(nm-400)/300,y:before.viewport.y+range.a.y});
  const from=point(589),to=point(530);
  assert.ok(before.arcs.some(b=>Math.hypot(b.x+before.viewport.x-from.x,b.y+before.viewport.y-from.y)<2),'actual native wavelength handle');
  await hold(p,from.x,from.y);await p.evaluate(()=>window.__zeroF.events.length=0);
  await p.mouse.move(from.x,from.y);await p.mouse.down();try{await p.mouse.move(to.x,to.y,{steps:6});}finally{await p.mouse.up();}
  const next=await readAfter(p,{...target,wavelengthNm:530}), events=await p.evaluate(()=>window.__zeroF.events);
  assert.ok(events.length>=3&&events.every(e=>e.trust)&&events.some(e=>e.type==='pointermove'&&e.capture));
  assert.equal(await p.getByTestId('param-slider-wavelengthNm').inputValue(),'530');
  assert.equal(next.state.centerIntensity,before.state.centerIntensity);
  assert.ok(!('wedgeFringeSpacingMm'in next.state));
  assert.equal(next.rasterSha,before.rasterSha,'dark patch remains exactly dark under only wavelength edit');
  r.control.drag={from,to,events,before:before.state,after:next.state,nativeCanvasChanged:before.canvasSha!==next.canvasSha};
  assert.ok(r.control.drag.nativeCanvasChanged);
  await pick(p).selectOption(preset);await away(p);
  const start=await readAfter(p);
  assert.equal(start.canvasSha,before.canvasSha,'return to exact stock before remaining controls');
  const detail=p.locator('[data-testid=right-control-panel] details');if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
  r.control.layers=[];
  for(const label of ['装置剖面 / 开口几何（薄膜厚度夸大）','中心截面归一化光强 I/I₀']){
    const check=p.getByLabel(label,{exact:true});assert.ok(await check.isChecked());
    await away(p);const last=await readAfter(p);
    await check.uncheck();await away(p);const off=await readAfter(p);
    await check.check();await away(p);const back=await readAfter(p);
    r.control.layers.push({label,changed:off.canvasSha!==last.canvasSha,restore:back.canvasSha===last.canvasSha,hashes:[last.canvasSha,off.canvasSha,back.canvasSha]});
    assert.notEqual(off.canvasSha,last.canvasSha);assert.equal(back.canvasSha,last.canvasSha);
    assert.deepEqual(last.state,off.state);assert.deepEqual(last.state,back.state);
  }
  await p.getByTestId('btn-reset-view').click();await away(p);
  const current=await readAfter(p);
  const zoom=p.locator('[data-viewport-zoom-percent]'),old=Number(await zoom.getAttribute('data-viewport-zoom-percent'));
  const x=current.viewport.x+current.viewport.w*.25,y=current.viewport.y+current.viewport.h*.51;
  await hold(p,x,y);await p.mouse.move(x,y);await p.mouse.wheel(0,-120);
  await p.waitForFunction(v=>Number(document.querySelector('[data-viewport-zoom-percent]')?.getAttribute('data-viewport-zoom-percent'))>v,old);
  const zoomed=await readAfter(p),percent=Number(await zoom.getAttribute('data-viewport-zoom-percent'));
  await hold(p,x,y);await p.mouse.down();
  try{await p.mouse.move(x+33,y-17,{steps:4});}finally{await p.mouse.up();}
  const panned=await readAfter(p);await p.getByTestId('btn-reset-view').click();await away(p);
  const back=await readAfter(p);
  assert.ok(zoomed.canvasSha!==current.canvasSha&&panned.canvasSha!==zoomed.canvasSha);
  assert.ok(Math.abs(panned.raster.left-zoomed.raster.left)>20);
  assert.equal(back.canvasSha,current.canvasSha);
  r.control.camera={old,percent,pxPan:panned.raster.left-zoomed.raster.left,restore:true};
}
async function formula(p,key,value,delta,e){
  await full(p,true);await state(p,e);await settle(p);
  const card=p.getByTestId('fullscreen-formula'),line=card.locator('[data-readout-id="'+formulaId+'"]');
  await card.getByText('劈尖等厚干涉（近法线，α>0）',{exact:true}).waitFor({state:'visible'});
  const tex=await line.locator('annotation[encoding="application/x-tex"]').textContent();
  assert.ok(tex?.includes('\\alpha=0')&&tex?.includes('\\delta='+delta)&&tex?.includes('I/I_0='+value.toFixed(2))&&tex?.includes('无有限条纹间距'),tex);
  assert.equal(await card.locator('.katex-error').count(),0);
  const metrics=await line.locator('.katex-html').evaluate(el=>{
    const s=el.getBoundingClientRect(),p=el.closest('[data-readout-id]'),a=p.getBoundingClientRect();
    return {panelWidth:a.width,visibleMathWidth:s.width,scrollWidth:p.scrollWidth,clientWidth:p.clientWidth,top:s.top,bottom:s.bottom};});
  assert.ok(metrics.scrollWidth<=metrics.clientWidth+1,'formula readout must fit compact native pane');
  const file=await picture(p,'compact-formula-'+key,card),f=await read(p);
  assert.equal(f.state.centerIntensity,value);assert.ok(!('wedgeFringeSpacingMm'in f.state));
  r.formula[key]={file,tex,metrics,state:f.state,visibleText:await line.locator('.katex-html').innerText()};
  if(key==='dark'){
    const button=card.getByTestId('btn-stage-readouts');
    await button.click();assert.equal(await button.getAttribute('aria-expanded'),'false');assert.equal(await line.count(),0);
    await button.click();assert.equal(await button.getAttribute('aria-expanded'),'true');
    assert.equal(await line.locator('annotation[encoding="application/x-tex"]').textContent(),tex);
    r.formula.collapsedReopenedExact=true;
  }
  await full(p,false);await state(p,e);
}
async function print(p,key,e,level){
  await state(p,e);
  await p.getByTestId('btn-export-studio').click();
  const dlg=p.getByTestId('export-studio-drawer'),preview=p.getByTestId('svg-preview-box');
  await preview.locator('svg').waitFor({state:'visible'});
  const [download]=await Promise.all([p.waitForEvent('download',{timeout:10000}),p.getByTestId('btn-download-svg').click()]);
  assert.equal(await download.failure(),null);
  const file='zero-'+key+'-direct-worksheet.svg',dst=path.join(out,file);await download.saveAs(dst);
  const b=fs.readFileSync(dst);
  const svg=await p.evaluate(s=>{
    const e=new DOMParser().parseFromString(s,'image/svg+xml').documentElement;
    const lines=[...e.children].filter(el=>el.localName==='line').map(el=>Object.fromEntries(['x1','y1','x2','y2'].map(k=>[k,Number(el.getAttribute(k))])));
    const p=[...e.children].find(el=>el.localName==='polyline');
    const points=p?.getAttribute('points')?.trim().split(/\s+/).map(q=>q.split(',').map(Number))??[];
    const y=points.map(v=>v[1]);const x0=points[0]?.[0];
    const axis=lines.find(q=>Math.abs(q.x1-q.x2)<.003&&Math.abs(q.x1-x0)<.003&&Math.abs(q.y1-q.y2)>80);
    return {type:e.localName,viewBox:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(t=>t.textContent),
      axis,start:points[0],end:points.at(-1),count:points.length,yMin:Math.min(...y),yMax:Math.max(...y)};
  },b.toString('utf8'));
  assert.equal(svg.type,'svg');
  assert.ok(svg.labels.includes('I/I₀')&&svg.labels.includes('x / mm')&&svg.labels.includes('无有限周期间距')&&
    svg.labels.includes('理想平行接触 · h(x) ≡ 0'),'actual print optics/coordinate disclosures');
  assert.ok(svg.count>=1200&&svg.axis&&Math.abs(svg.yMax-svg.yMin)<.002);
  const y=level?svg.axis.y2:svg.axis.y1;assert.ok(Math.abs(svg.yMin-y)<.004,'exported native static graph level');
  r.svg[key]={file,sha256:d(b),bytes:b.length,level,svg};
  if(key==='bright')r.svg[key].preview=await picture(p,'zero-bright-actual-worksheet-preview',preview);
  await p.getByTestId('btn-close-export-studio').click();await dlg.waitFor({state:'detached'});
}
let browser,server,page;
try{
  verify();const local=await startDistServer();server=local.server;browser=await launchBrowser();r.browser=browser.version();
  const run=async(name,w,h,f)=>{
    page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
    page.setDefaultTimeout(17000);
    page.on('pageerror',e=>r.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')r.consoleErrors.push(m.text());});
    page.on('request',x=>{if(/^https?:/.test(x.url())&&!x.url().startsWith(local.origin+'/'))r.external.push(x.url());});
    try{
      await page.addInitScript(instrument);await page.goto(local.origin+'/PhysForge/?model='+model);
      await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===model,model,{timeout:12000});
      await pick(page).selectOption(preset);await state(page);await settle(page);
      await f(page);r.phases[name]='ASSERTED';
    }catch(e){r.failures.push([name,String(e?.stack??e)]);r.phases[name]='HOLD_OR_HARNESS';
      try{await picture(page,'stopped-'+name);}catch{}
    }finally{await page.close();page=null;}
  };
  await run('formulaAndWorksheet',1024,576,async p=>{
    await formula(p,'dark',0,'\\pi',target);
    await print(p,'dark',target,0);
    const bright={...target,halfWaveLoss:false};
    await p.getByLabel(phaseLabel,{exact:true}).uncheck();await state(p,bright);
    await formula(p,'bright',1,'0',bright);
    await print(p,'bright',bright,1);
  });
  await run('generatedStory',1280,720,async p=>{
    await full(p,true);await p.getByTestId('btn-toggle-story').click();
    const hud=p.getByTestId('story-hud');await hud.waitFor({state:'visible'});
    const b=hud.getByRole('button',{name:/第 5 镜：零夹角 · 无周期条纹/});await b.click();
    const f=await readAfter(p);assert.equal(await b.getAttribute('aria-current'),'step');
    assert.equal(await p.getByTestId('story-progress').innerText(),'5/11');
    assert.equal(await p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').isDisabled(),true);
    r.control.generatedStory={caption:await p.getByTestId('story-caption').innerText(),frame:f,file:await picture(p,'zero-angle-generated-story-actual-beat')};
    await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'detached'});
    await full(p,false);assert.deepEqual((await readAfter(p)).state,f.state);
    r.control.generatedStory.exactReturn=true;
  });
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
  r.status=r.failures.length?'HOLD_RETAINED':'PASS_SCOPED_FORMULA_AND_NATIVE_F_PENDING_ORIGINAL_REVIEW';
  assert.equal(r.failures.length,0,JSON.stringify(r.failures));
}catch(e){if(!r.failures.length){r.failures.push(['setup',String(e?.stack??e)]);r.status='HOLD_RETAINED';}throw e;}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
  console.log(JSON.stringify({status:r.status,source:r.source,phases:r.phases,failures:r.failures},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(y=>server.close(y));}
}
