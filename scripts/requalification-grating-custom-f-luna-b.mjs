import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';

const productBase='68c2f93195fcb504e609f2e543abb6595b34a585';
const olderProduct='65477b8121dbd20c53f926c6daf8438962d33a2d';
const model='optics-wave-interference',preset='grating-missing-order-3';
const out='artifacts/grating-custom-f-luna-b';
const name='grating-missing-order-3.html',file=path.resolve(out,name);
const retained='artifacts/grating-custom-before',retainedHtml=path.resolve(retained,name);
const report={productBase,olderProduct,model,preset,status:'NOT_RUN',errors:[],consoleErrors:[],external:[],otherFiles:[],
  ready:null,after:[],negatives:[],images:[]};
const dig=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const initial={mode:'single-slit-grating',wavelengthNm:633,slitWidthMicron:4,gratingPitchMicron:12,slitCountN:6};
const controls=['missingOrderRatio','gratingMaxOrder','missingOrderCount','firstMissingOrder','centerIntensity'];
const def={missingOrderRatio:'3.00000',gratingMaxOrder:'18',missingOrderCount:'6',firstMissingOrder:'3',centerIntensity:'1.00000'};
const sceneOnly='simulations/optics-wave-interference/';
function seal(){
  const src=git('rev-parse','HEAD');report.source=src;assert.equal(src,process.env.GITHUB_SHA);
  const files=['.github/workflows/v4-dot-grating-custom-f-luna-b.yml','docs/v4-luna-b-grating-custom-f-receipt.md',
    'scripts/requalification-grating-custom-f-luna-b.mjs',...['gratingClassroomLayout.test.ts','gratingClassroomLayout.ts','plugin.ts'].map(x=>sceneOnly+x)];
  assert.deepEqual(git('diff','--name-only',productBase,src).split('\n').sort(),files.sort(),'no shared/host/physics/export delta');
  const closure=[...['engine.ts','sceneGeometry.ts','presets.ts','flatContactCaptions.ts','gratingClassroomLayout.ts','plugin.ts'].map(x=>sceneOnly+x),
    'apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx','apps/singlefile-exporter/export.mjs',
    'simulations/mech-conical-turntable/scopeStyle.ts',
    'apps/singlefile-exporter/src/index.css','packages/sim-sdk/src/visualKit.ts','pnpm-lock.yaml'];
  report.closure=Object.fromEntries(closure.map(f=>[f,[git('rev-parse',productBase+':'+f),git('rev-parse',src+':'+f)]]));
  const affected=new Set([sceneOnly+'gratingClassroomLayout.ts',sceneOnly+'plugin.ts']);
  for(const [f,[a,b]] of Object.entries(report.closure))assert.equal(a!==b,affected.has(f),f);
  // The old exact HTML may provide readback/negative controls only because O01 did not change
  // from its product to our baseline. The sole host change was guarded M07 scope paint.
  const diffs=git('diff','--name-only',olderProduct,productBase,'--','simulations/optics-wave-interference',
    'apps/singlefile-exporter','packages/sim-sdk','pnpm-lock.yaml').split('\n');
  assert.deepEqual(diffs,['apps/singlefile-exporter/src/SingleFileApp.tsx']);
  assert.equal(git('rev-parse',olderProduct+':apps/singlefile-exporter/src/SingleFileApp.tsx'),'1b9f5c11ffc577c31988890e084d7f470f07a321');
  assert.equal(report.closure['apps/singlefile-exporter/src/SingleFileApp.tsx'][0],'3a8df5f895209e2e7da85d040cbf241dbacaa0a3');
  assert.equal(report.closure['simulations/mech-conical-turntable/scopeStyle.ts'][0],'9ffc83278369f700dda94cb4120c581ad269f523');
  report.retainedRelevantDelta='Canonical M07 guarded scope styling is the only standalone host difference from the older O01 file. The official isolation guard is unchanged and O01 has no timed scope. Matching raw negatives also scored live.';
  const old=fs.readFileSync(retainedHtml),j=fs.readFileSync(path.join(retained,'report.json')),fresh=fs.readFileSync(file);
  assert.equal(old.length,2163438);assert.equal(dig(old),'04837dbeba7dbebdddfa2d5d89cdc2b0adf788eeef2cd3bbb6b8364f260d23c8');
  assert.equal(dig(j),'7c27c9c5de04aa762ab33064eb1883653ff06949d2e80db6530936d6efef20b3');
  const prior=JSON.parse(j);
  assert.equal(prior.product,olderProduct);assert.equal(prior.source,'da2aff00240b7b63d55728a41c70d9a71fb6d04e');
  assert.equal(prior.rows.length,4);
  for(const row of prior.rows)assert.equal(dig(fs.readFileSync(path.join(retained,row.file))),row.sha256);
  assert.ok(fresh.length>0&&fresh.length<3*1024*1024);
  assert.equal(fresh.includes('mech-conical-turntable'),false,'final ordinary O01 file must not contain the unrelated M07 model ID');
  report.files={before:{file:name,sha256:dig(old),bytes:old.length,run:47410004405,artifact:15880443136},
    current:{file:name,sha256:dig(fresh),bytes:fresh.length,unrelatedM07:false,stockArguments:['--model='+model,'--preset='+preset]}};
  return prior;
}

function observe(){
  const root='sf-canvas',test='[data-testid="sf-canvas"]',ctx=CanvasRenderingContext2D.prototype;
  const {fillRect,fillText,beginPath,moveTo,lineTo,stroke,drawImage}=ctx;
  const frames=new WeakMap();let seq=0;
  const events=[];
  const xy=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{const a=xy(m,x,y),b=xy(m,x+w,y+h);return {
    left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)};};
  ctx.fillRect=function(x,y,w,h){
    if(this.canvas?.dataset?.testid===root&&x===0&&y===0){
      const m=this.getTransform();if(Math.abs(w*m.a-this.canvas.width)<2&&Math.abs(h*m.d-this.canvas.height)<2)
        frames.set(this.canvas,{seq:++seq,labels:[],raster:null,rail:null,start:null,end:null,points:0,missingLines:[]});
    }
    return fillRect.apply(this,arguments);
  };
  ctx.fillText=function(text,x,y){
    const f=frames.get(this.canvas);
    if(f){
      const m=this.getTransform(),k=this.measureText(text);
      f.labels.push({text:String(text),font:this.font,
        anchor:xy(m,x,y),ink:box(m,x-k.actualBoundingBoxLeft,y-k.actualBoundingBoxAscent,
          k.actualBoundingBoxLeft+k.actualBoundingBoxRight,k.actualBoundingBoxAscent+k.actualBoundingBoxDescent)});
    }
    return fillText.apply(this,arguments);
  };
  ctx.beginPath=function(){
    const f=frames.get(this.canvas);if(f){f.start=null;f.end=null;f.points=0;}
    return beginPath.apply(this,arguments);
  };
  ctx.moveTo=function(x,y){const f=frames.get(this.canvas);if(f){f.start=[x,y];f.points++;}return moveTo.apply(this,arguments);};
  ctx.lineTo=function(x,y){const f=frames.get(this.canvas);if(f){f.end=[x,y];f.points++;}return lineTo.apply(this,arguments);};
  ctx.stroke=function(){
    const f=frames.get(this.canvas);
    if(f?.points===2&&f.start&&f.end&&Math.abs(this.lineWidth-2)<.001&&
      ['#fbbf24','#92400e'].includes(this.strokeStyle)&&Math.abs(f.start[1]-f.end[1])<.001&&Math.abs(f.end[0]-f.start[0])>40){
      const m=this.getTransform();f.rail={a:xy(m,...f.start),b:xy(m,...f.end)};
    }

    if(f?.points===2&&f.start&&f.end&&Math.abs(this.lineWidth-1)<.001&&
      ['#fbbf24','#b45309'].includes(this.strokeStyle)&&Math.abs(f.start[0]-f.end[0])<.001&&
      this.getLineDash().length===2&&Math.abs(f.end[1]-f.start[1])>10){
      const m=this.getTransform();f.missingLines.push({a:xy(m,...f.start),b:xy(m,...f.end)});
    }
    return stroke.apply(this,arguments);
  };
  ctx.drawImage=function(s,...a){
    const f=frames.get(this.canvas);
    if(f&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32)
      f.raster={s,source:[s.width,s.height],box:box(this.getTransform(),...a)};
    return drawImage.call(this,s,...a);
  };
  for(const type of ['keydown','input','change'])
    document.addEventListener(type,e=>{
      if(e.target instanceof HTMLInputElement&&e.target.dataset?.testid?.startsWith('sf-param-'))
        events.push({type,key:e.key??null,control:e.target.dataset.testid,value:e.target.value,trusted:e.isTrusted});
    },true);
  const resolve=()=>{const c=document.querySelector(test),f=c&&frames.get(c);return {c,f};};
  window.__gratingFile={
    events,
    async read(){
      const {c,f}=resolve();if(!f?.raster)return null;
      const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
      const v=k=>({x:k.x*sx,y:k.y*sy});
      const b=k=>({left:k.left*sx,top:k.top*sy,right:k.right*sx,bottom:k.bottom*sy});
      const raster=f.raster.s,bytes=raster.getContext('2d').getImageData(0,0,raster.width,raster.height).data;
      const whole=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const hash=async q=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',q)),p=>p.toString(16).padStart(2,'0')).join('');
      const rawState=JSON.parse(c.dataset.waveOpticsRendered||'null');
      const [sourceSha,canvasSha]=await Promise.all([hash(bytes),hash(whole)]);
      return {seq:f.seq,state:rawState,raster:{source:f.raster.source,box:b(f.raster.box),sourceSha},canvasSha,
        labels:f.labels.map(l=>({...l,anchor:v(l.anchor),ink:b(l.ink)})),missingLines:f.missingLines.map(e=>({a:v(e.a),b:v(e.b)})),rail:f.rail?{a:v(f.rail.a),b:v(f.rail.b)}:null,
        canvas:{x:rect.left,y:rect.top,w:rect.width,h:rect.height,backing:[c.width,c.height],dpr:devicePixelRatio}};
    }
  };
}

const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function wait(page,expected){
  await page.waitForFunction(e=>{
    const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.waveOpticsRendered||'null');
    return s?.t===0&&s?.outerTime===0&&Object.entries(e).every(([k,v])=>s[k]===v);
  },expected,{timeout:8200});
}
const field=(tab,k)=>tab.getByTestId('sf-param-'+k),picker=tab=>tab.getByTestId('sf-o01-presets');
const read=tab=>tab.evaluate(()=>window.__gratingFile.read());
async function stockPage(browser,html){
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
  const tab=await context.newPage(),url=pathToFileURL(html).href;tab.setDefaultTimeout(13000);
  tab.on('pageerror',e=>report.errors.push(e.message));
  tab.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  tab.on('request',req=>{const u=req.url();if(/^https?:/.test(u))report.external.push(u);
    if(/^file:/.test(u)&&u!==url)report.otherFiles.push(u.split('/').at(-1));});
  await tab.addInitScript(observe);await tab.goto(url);await wait(tab,initial);
  if(!await picker(tab).isVisible())await tab.getByTestId('sf-toggle-parameters').click();
  await picker(tab).waitFor({state:'visible'});await settle(tab);
  assert.equal(await picker(tab).inputValue(),preset);assert.equal(await tab.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
  assert.deepEqual(await tab.evaluate(()=>[location.protocol,navigator.onLine]),['file:',false]);
  return {tab,context};
}
async function readouts(tab,expected,status){
  const value={};
  for(const k of controls){const q=tab.getByTestId('sf-o01-'+k);
    if(expected[k]===undefined)assert.equal(await q.count(),0,'leave the inapplicable number absent: '+k);
    else{value[k]=(await q.innerText()).trim();assert.equal(value[k],expected[k],k);}
  }
  value.status=(await tab.getByTestId('sf-o01-status').innerText()).trim();
  assert.equal(value.status,status);
  value.angularDisclosure=(await tab.getByTestId('sf-o01-readouts').innerText()).includes('横坐标 sin θ，非屏距');
  assert.ok(value.angularDisclosure);
  return value;
}
const tickRows=n=>n.labels.filter(l=>/^-?\d+\.\d{2,4}$/.test(l.text));
function layout(n){
  const ticks=tickRows(n);
  const note=n.labels.find(l=>l.text==='远场图样 · sin θ · 非屏上距离');
  const q=n.labels.find(l=>l.text==='sin θ');
  return {qLabels:ticks.map(l=>[l.text,l.anchor.x,l.anchor.y]),qSpread:Math.max(...ticks.map(l=>l.anchor.y))-Math.min(...ticks.map(l=>l.anchor.y)),
    noteGap:note?n.raster.box.top-note.ink.bottom:null,axisToRail:q&&n.rail?n.rail.a.y-q.ink.bottom:null};
}
async function changed(tab,file,expected,fields,status,before,missingText,missingLines){
  await wait(tab,expected);await settle(tab);
  const n=await read(tab),values=await readouts(tab,fields,status);
  const raw=await tab.screenshot({path:path.join(out,file)});
  const row={file,sha256:dig(raw),native:n,values,layout:layout(n),priorOriginal:before.file,priorLayout:before.layout};
  report.after.push(row);report.images.push({file,sha256:dig(raw),bytes:raw.length});
  assert.equal(await picker(tab).inputValue(),'','still actual edits of the stock preset, not another preset');
  assert.deepEqual(n.state,before.native.state);
  assert.deepEqual(n.raster,before.native.raster,'physical source fringe bitmap and destination unchanged from prior exact file');
  assert.deepEqual(n.canvas,before.native.canvas);
  assert.deepEqual(n.rail,before.native.rail,'wavelength rail geometry unchanged');
  assert.deepEqual(row.layout.qLabels.map(t=>t.slice(0,2)),before.layout.qLabels.map(t=>t.slice(0,2)),'q ticks retain values and physical positions');
  assert.ok(n.labels.some(l=>l.text===missingText),'the actual canvas still teaches the correct missing-order semantics');
  assert.ok(n.labels.some(l=>l.text==='I/I₀ · 中心截面'));
  assert.equal(n.missingLines.length,missingLines);
  assert.equal(row.layout.qLabels.length,5);
  assert.ok(row.layout.qSpread<=.7&&row.layout.noteGap>=2.5&&row.layout.axisToRail>=4,JSON.stringify(row.layout));
  assert.notEqual(n.canvasSha,before.native.canvasSha,'corrected caption layout changes actual native composition');
  return row;
}
async function negatives(browser,html,which){
  const q=await stockPage(browser,html);
  try{
    await picker(q.tab).selectOption(which.id);await wait(q.tab,which.expected);await settle(q.tab);
    const f=await read(q.tab);assert.equal(await picker(q.tab).inputValue(),which.id);
    return f;
  }finally{await q.context.close();}
}
let browser,current;
try{
  const prior=seal();browser=await launchBrowser();report.browser=browser.version();
  assert.equal(report.browser,prior.browser);
  current=await stockPage(browser,file);const p=current.tab;
  const a=await read(p),ready=await readouts(p,def,'多缝远场 · 归一化光强');
  assert.deepEqual(a.state,prior.rows[0].native.state);
  assert.equal(a.canvasSha,prior.rows[0].native.canvasSha);
  assert.deepEqual(a.raster,prior.rows[0].native.raster);
  report.ready={values:ready,canvasSha:a.canvasSha,layout:layout(a),state:a.state};

  const d=field(p,'gratingPitchMicron');
  await d.press('ArrowLeft');await wait(p,{...initial,gratingPitchMicron:11});
  await d.press('ArrowLeft');await wait(p,{...initial,gratingPitchMicron:10});
  await changed(p,'after-d10-N6-file-original.png',{...initial,gratingPitchMicron:10},
    {missingOrderRatio:'2.50000',gratingMaxOrder:'15',missingOrderCount:'3',firstMissingOrder:'5',centerIntensity:'1.00000'},
    '多缝远场 · 归一化光强',prior.rows[1],'缺级 |k|：5、10、15',2);
  const n=field(p,'slitCountN');
  for(let k=5;k>=1;k--){await n.press('ArrowLeft');await wait(p,{...initial,gratingPitchMicron:10,slitCountN:k});}
  assert.equal(await d.count(),0,'single slit has no pitch control');
  await changed(p,'after-N1-file-original.png',{...initial,gratingPitchMicron:10,slitCountN:1},
    {centerIntensity:'1.00000'},'单缝远场 · 无光栅级次',prior.rows[2],'单缝 · 无光栅级次',0);
  report.events=await p.evaluate(()=>window.__gratingFile.events.filter(e=>e.type==='keydown'));
  assert.equal(report.events.length,7);
  assert.ok(report.events.every(e=>e.trusted&&e.key==='ArrowLeft'));
  await current.context.close();current=null;

  for(const which of [{id:'wedge-zero-angle',expected:{mode:'thin-film-wedge',wedgeAngleDeg:0,halfWaveLoss:true}},
    {id:'newton-dense-outer-rings',expected:{mode:'newtons-rings',wavelengthNm:400}}]){
    const before=await negatives(browser,retainedHtml,which),after=await negatives(browser,file,which);
    const keys=['state','canvas','canvasSha','raster','labels','rail','missingLines'];
    for(const k of keys)assert.deepEqual(before[k],after[k],which.id+': exact '+k+' negative');
    report.negatives.push({id:which.id,canvas:before.canvas,rawRgbaSha256:before.canvasSha,sourceRaster:before.raster});
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.consoleErrors,[]);assert.deepEqual(report.external,[]);assert.deepEqual(report.otherFiles,[]);
  report.status='PASS_TWO_MODEL_LOCAL_FILE_VISUALS_PENDING_DIRECT_VISUAL_REVIEW';
}catch(e){
  report.status='HOLD_OR_HARNESS_FAILURE';report.failure=String(e?.stack??e);
  if(current?.tab&&!current.tab.isClosed())try{
    const x=await current.tab.screenshot({path:path.join(out,'stopped-original.png')});
    report.images.push({file:'stopped-original.png',sha256:dig(x),bytes:x.length});
  }catch{}
  throw e;
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,after:report.after.map(q=>({file:q.file,values:q.values,layout:q.layout})),
    negatives:report.negatives,failure:report.failure,errors:report.errors},null,2));
  try{await current?.context.close();}finally{await browser?.close();}
}
