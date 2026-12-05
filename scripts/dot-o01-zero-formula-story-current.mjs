import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='895e805a30f39a2a6ea114a738f6b27a2fa54320';

const model='optics-wave-interference',preset='wedge-zero-angle',out=process.env.PHYSFORGE_O01_RAIL_OUT||'artifacts/o01-zero-formula-story-current';
const target={mode:'thin-film-wedge',wedgeAngleDeg:0,defectMode:'flat',wavelengthNm:589,halfWaveLoss:true};
const phaseLabel='两反射束相对相移 π';
const r={base,model,preset,status:'NOT_RUN',images:[],phases:{},failures:[],errors:[],consoleErrors:[],external:[],control:{},formula:{},svg:{}};
const d=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
function verify(){
 const root='apps/web/dist';
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
  const f=dir+'/'+e.name;return e.isDirectory()?walk(f):[[f.slice(root.length+1),d(fs.readFileSync(f))]];
 });
 r.source=git('rev-parse','HEAD');
 if(process.env.GITHUB_SHA)assert.equal(r.source,process.env.GITHUB_SHA);
 r.indexSha256=d(fs.readFileSync(root+'/index.html'));r.distSha256=d(JSON.stringify(walk(root)));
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
  async function nativeMath(p,phase,intensity){
    const card=p.getByTestId('fullscreen-formula');
    const symbolic=card.locator('[data-formula-id="wave-optics-eq"] annotation');
    const numbers=card.locator('[data-readout-id="wave-optics-eq"] annotation');
    await symbolic.waitFor({state:'attached'});
    await numbers.waitFor({state:'attached'});
    assert.equal(await card.getByTestId('live-formula-wedge-fringe').count(),0);
    const math=await symbolic.textContent(), row=await numbers.textContent();
    assert.equal(math,'h(x)\\equiv0,\\quad I/I_0=\\cos^2(\\delta/2)');
    assert.ok(row.includes('\\delta='+phase)&&row.includes('I/I_0='+intensity)&&row.includes('无有限条纹间距'),row);
    return {math,row};
  }
  await run('flatDarkBright',1024,576,async p=>{
    await full(p,true);
    const dark=await nativeMath(p,'\\pi','0.00');
    const d0=await readAfter(p);assert.equal(d0.state.centerIntensity,0);
    r.formula.dark={...dark,read:d0.state,file:await picture(p,'zero-dark-native-compact-formula')};
    await full(p,false);
    await p.getByLabel(phaseLabel,{exact:true}).uncheck();
    const bright={...target,halfWaveLoss:false};
    await state(p,bright);
    await full(p,true);
    const amp=await nativeMath(p,'0','1.00');
    const b0=await readAfter(p,bright);assert.equal(b0.state.centerIntensity,1);
    assert.notEqual(b0.rasterSha,d0.rasterSha);
    r.formula.bright={...amp,read:b0.state,file:await picture(p,'zero-bright-native-compact-formula')};
  });
  await run('positivePointerBoundary',1280,720,async p=>{
    await pick(p).selectOption('air-wedge-flat-fringes');
    const positive={...target,wedgeAngleDeg:.012};
    await state(p,positive);await full(p,true);
    const card=p.getByTestId('fullscreen-formula');
    const pos=card.getByTestId('live-formula-wedge-fringe');await pos.waitFor();
    const alpha=pos.locator('[data-param="wedgeAngleDeg"]'),b=await alpha.boundingBox();
    assert.ok(b&&b.width>0);
    assert.equal(await pos.locator('[data-param]').count(),3);
    const actual=await readAfter(p,positive);assert.ok(actual.state.wedgeFringeSpacingMm>0);
    r.formula.positive={read:actual.state,tex:await pos.locator('annotation').textContent()};
    await p.evaluate(()=>{
      window.__trueFormulaPointers=[];
      for(const type of ['pointerdown','pointerup','gotpointercapture','lostpointercapture','pointermove'])
        document.addEventListener(type,e=>{const k=e.target.closest?.('[data-param]')?.getAttribute('data-param')||
          e.target.closest?.('.pf-live-var')?.querySelector('[data-param]')?.getAttribute('data-param');
        if(k==='wedgeAngleDeg'||type==='pointerup')window.__trueFormulaPointers.push({type,k,trust:e.isTrusted});},true);
    });
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await p.mouse.down();try{await p.mouse.move(Math.max(20,b.x-195),b.y+b.height/2,{steps:9});
      await state(p,target);
    }finally{await p.mouse.up();}
    r.formula.pointer=await p.evaluate(()=>window.__trueFormulaPointers);
    assert.ok(r.formula.pointer.some(e=>e.type==='pointerdown'&&e.trust&&e.k==='wedgeAngleDeg')&&r.formula.pointer.some(e=>e.type==='pointerup'&&e.trust),JSON.stringify(r.formula.pointer));
    r.formula.crossed=await nativeMath(p,'\\pi','0.00');
    assert.equal(await p.getByTestId('live-formula-hud').count(),0);
    await full(p,false);
    await pick(p).selectOption('air-wedge-flat-fringes');await state(p,positive);
    await full(p,true);await pos.waitFor();
    assert.equal(await pos.locator('[data-param]').count(),3);
    r.formula.positiveRestored=true;
    await full(p,false);
    await pick(p).selectOption('newton-dense-outer-rings');await full(p,true);
    await card.getByTestId('live-formula-newton-ring-spacing').waitFor();
    assert.equal(await card.getByTestId('live-formula-wedge-fringe').count(),0);
    await full(p,false);await pick(p).selectOption('grating-missing-order-3');await full(p,true);
    const grat=card.locator('[data-readout-id="wave-optics-eq"] annotation');
    await grat.waitFor({state:'attached'});assert.ok((await grat.textContent()).includes('d/a=3.000'));
    assert.equal(await card.getByTestId('live-formula-wedge-fringe').count(),0);
    r.formula.otherModesIndependent=true;
  });
  await run('generatedStory',1280,720,async p=>{
    await full(p,true);await p.getByTestId('btn-toggle-story').click();
    const hud=p.getByTestId('story-hud');await hud.waitFor({state:'visible'});
    const b=hud.getByRole('button',{name:/第 5 镜：零夹角 · 无周期条纹/});await b.click();
    const f=await readAfter(p);assert.equal(await b.getAttribute('aria-current'),'step');
    assert.equal(await p.getByTestId('story-progress').innerText(),'5/11');
    assert.equal(await p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').isDisabled(),true);
    r.control.generatedStory={caption:await p.getByTestId('story-caption').innerText(),frame:f,file:await picture(p,'zero-angle-generated-story-actual-beat')};
    const axis=f.labels.find(q=>q.text==='x / mm'||q.text==='x/mm'||/^x\s*\/\s*mm$/u.test(q.text));
    const rail=f.rail;assert.ok(axis&&rail,'actual x/mm ink and amber line');
    const row=f.labels.filter(q=>Math.abs(q.anchor.y-385)<20&&/^−?-?\d+\.\d$/u.test(q.text));
    const expected=['0.0','5.0','10.0','15.0','20.0'];
    const actual=expected.map(t=>row.find(q=>q.text===t));
    assert.ok(actual.every(Boolean),'all five true zero-contact ticks');
    const railGap=rail.a.y-axis.ink.bottom,tickGap=axis.ink.top-Math.max(...actual.map(q=>q.ink.bottom));
    r.control.generatedStory.clearance={axis,rail,railGap,tickGap,ticks:actual};
    assert.ok(railGap>9&&tickGap>4,JSON.stringify(r.control.generatedStory.clearance));
    await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'detached'});
    await full(p,false);assert.deepEqual((await readAfter(p)).state,f.state);
    r.control.generatedStory.exactReturn=true;
  });
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
  r.status=r.failures.length?'HOLD_RETAINED':'PASS_NATIVE_ZERO_STORY_AND_FORMULA_DOMAIN_SCOPED';
  assert.equal(r.failures.length,0,JSON.stringify(r.failures));
}catch(e){if(!r.failures.length){r.failures.push(['setup',String(e?.stack??e)]);r.status='HOLD_RETAINED';}throw e;}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
  console.log(JSON.stringify({status:r.status,source:r.source,phases:r.phases,failures:r.failures},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(y=>server.close(y));}
}

