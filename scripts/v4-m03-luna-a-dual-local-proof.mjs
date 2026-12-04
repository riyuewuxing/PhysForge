import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL='mech-constrained-velocity', PRESET='dual-rope-asymmetric', MODE='dual-rope-pull';
const OUT=path.resolve('artifacts/v4-m03-luna-a-dual-local'), DIST=path.resolve('apps/web/dist');
const HTML=path.join(OUT, MODEL+'-'+PRESET+'.html');
const instrumentsOnly=process.env.DUAL_ONLY==='instruments';
const hash=(data)=>createHash('sha256').update(data).digest('hex');
const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const f=path.join(dir,x.name); return x.isDirectory()?walk(f):[[path.relative(DIST,f),hash(fs.readFileSync(f))]];
});
const rad=(a)=>a*Math.PI/180;
const near=(x,y,e,tag)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,tag+': '+JSON.stringify({x,y,e}));
const read=(canvas)=>canvas.evaluate(c=>JSON.parse(c.dataset.constrainedRendered || 'null'));
const raster=(canvas)=>canvas.evaluate(c=>c.toDataURL('image/png'));
const settle=(page)=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
const expectState=(page,id,{t=0,u=1.5,r=0.6,a}={})=>page.waitForFunction(({id,t,u,r,a,mode})=>{
  const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.constrainedRendered || 'null');
  return d?.mode===mode&&Math.abs(d.t-t)<1e-9&&Math.abs(d.projection1-u)<1e-10&&Math.abs(d.projection2-u*r)<1e-10
    &&(a===undefined||Math.abs(d.angleDeg-a)<1e-9);
},{id,t,u,r,a,mode:MODE},{timeout:10000});

function expected(s,t,u=1.5,r=0.6,a=45){
  assert.equal(s.mode,MODE);
  const start=Math.hypot(1.5,1.5*Math.tan(rad(a))), l1=start-u*t,l2=start-u*r*t;
  const x=(9+l1*l1-l2*l2)/6, y=-Math.sqrt(l1*l1-x*x);
  for(const [value,want,label] of [
    [s.t,t,'physical time'],[s.xA,x,'two-circle x'],[s.yA,y,'below-pulley branch'],[s.xB,0,'left pulley x'],[s.yB,0,'left pulley y'],
    [s.vBx,0,'fixed pulley vx'],[s.vBy,0,'fixed pulley vy'],[s.ropeLength1M,l1,'true left length'],[s.ropeLength2M,l2,'true right length'],
    [Math.hypot(s.xA,s.yA),l1,'left anchor contact'],[Math.hypot(3-s.xA,s.yA),l2,'right anchor contact'],
    [(-s.xA*s.vAx-s.yA*s.vAy)/l1,u,'left rope velocity projection'],
    [((3-s.xA)*s.vAx-s.yA*s.vAy)/l2,u*r,'right rope velocity projection']
  ]) near(value,want,label==='physical time'?1e-9:1e-10,label);
}
fs.mkdirSync(OUT,{recursive:true});
const R={status:'NOT_RUN',model:MODEL,preset:PRESET,proofAndOfflineSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  sealedPagesSource:'7e3f7fdf270464434097f05a1184456452800dbd',sealedPagesRun:47395066947,sealedPagesArtifact:15872238610,
  sealedPagesZipSha:'28c512218391e95bd1ae408c59de62d9f432bbfd67b7fdcff299d761fe69e491',
  scope:instrumentsOnly?'instruments and actual SVG only; independently verified input and direct-file cases are reused from 47398790208/15876472888':'all local cases',
  distSha:hash(JSON.stringify(walk(DIST))),indexSha:hash(fs.readFileSync(path.join(DIST,'index.html'))),cases:{}};
let browser,server,origin;
const shot=async(page,c,name,preview=page)=>{
  c.photos[name]=hash(await preview.screenshot({path:path.join(OUT,name),timeout:12000}));
};
async function runCase(name,body,offline=false){
  const c=R.cases[name]={status:'NOT_RUN',photos:{},errors:[],outside:[]};
  const ctx=await browser.newContext({viewport:{width:1280,height:offline?800:720},deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',acceptDownloads:true});
  if(offline)await ctx.route(/^https?:/,r=>{c.outside.push(r.request().url());return r.abort();});
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>c.errors.push(e.message));
  if(!offline)p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))c.outside.push(r.url());});
  try{
    await body(p,c);
    assert.deepEqual(c.errors,[]);assert.deepEqual(c.outside,[]);
    c.status='ACTUAL_USER_PATH_VERIFIED';
  }catch(e){c.status='FAIL';c.failure=String(e.stack||e);try{await shot(p,c,name+'-failure.png');}catch{}}
  finally{await ctx.close();}
}
async function online(page){
  await page.goto(origin+'/PhysForge/?model='+MODEL);
  await page.waitForFunction((id)=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
  await page.getByTestId('preset-select').waitFor({state:'visible'});
  await selectPreset(page,PRESET,true);
  await expectState(page,'simulation-canvas',{a:45});
  await page.evaluate(()=>document.fonts.ready);
  const canvas=page.getByTestId('simulation-canvas');
  expected(await read(canvas),0);
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  return canvas;
}
async function transform(canvas){
  const b=await canvas.boundingBox(),v=JSON.parse(await canvas.getAttribute('data-constrained-viewport'));
  assert.ok(b);near(b.width,v.width,1,'actual CSS canvas width');near(b.height,v.height,1,'actual CSS canvas height');
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  return {b,v,map:(x,y)=>({x:b.x+.45*v.width+v.offsetX+ppm*x,y:b.y+.5*v.height+v.offsetY-ppm*y})};
}
function svgFacts(svg){
  return {
    viewBox:svg.getAttribute('viewBox'),
    text:[...svg.querySelectorAll('text')].map(n=>{const b=n.getBBox();return {label:n.textContent.trim(),
      anchor:n.getAttribute('text-anchor'),x:+n.getAttribute('x'),y:+n.getAttribute('y'),l:b.x,r:b.x+b.width,t:b.y,b:b.y+b.height};}),
    lines:[...svg.querySelectorAll('line')].filter(e=>!e.closest('defs')).map(e=>({p:['x1','y1','x2','y2'].map(k=>+e.getAttribute(k)),
      marker:e.getAttribute('marker-end'),dash:e.hasAttribute('stroke-dasharray')})),
    circles:[...svg.querySelectorAll('circle')].map(e=>[+e.getAttribute('cx'),+e.getAttribute('cy')])
  };
}

try{
  assert.equal(R.distSha,'1bfd24c82ecf3ce3fed71620fce82428da8930de0f605bfb74c3f1049aa3902a');
  assert.equal(R.indexSha,'6ec21b50ea9806375cc8df74eaecfafac6af155bc797a199eed50bb23cec4731');
  const web=await startDistServer();server=web.server;origin=web.origin;
  browser=await launchBrowser();R.browser=browser.version();
  await runCase('instruments-and-svg',async(page,c)=>{
    const cv=await online(page);
    for(let step=1;step<=3;step++){
      await page.getByTestId('btn-step').click();
      await expectState(page,'simulation-canvas',{t:step/60});
    }
    const s=await read(cv);expected(s,.05);c.actualPhysicalState=s;
    let mapping=await transform(cv);
    const toolPoint=async(handle)=>{
      const bounds=await handle.boundingBox();assert.ok(bounds);
      return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
    };
    const drag=async(loc,target)=>{
      const before=await toolPoint(loc);
      assert.ok(before.x>=mapping.b.x&&before.x<=mapping.b.x+mapping.b.width,'must start from a visible ruler/protractor handle');
      await page.mouse.move(before.x,before.y);await page.mouse.down();
      await page.mouse.move(target.x,target.y,{steps:6});await page.mouse.up();
      const after=await toolPoint(loc);
      near(after.x,target.x,.55,'actual tool handle x');near(after.y,target.y,.55,'actual tool handle y');
    };
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-menu-tool-ruler').click();
    await page.getByTestId('ruler-toolbox-overlay').waitFor({state:'visible'});
    const first=page.getByTestId('ruler-handle-0');
    const before=await toolPoint(first);
    c.defaultRuler={handle0:before,canvasLeft:mapping.b.x,handleClipped:before.x<mapping.b.x};
    if(before.x<mapping.b.x){
      await shot(page,c,'dual-default-ruler-clipped.png');
      // The actual dual Ground fit puts x=-1 off stage. Move the real canvas
      // instead of attempting an impossible pointer drag on the clipped dot.
      const anchor={x:mapping.b.x+70,y:mapping.b.y+130}, pan=90;
      await page.mouse.move(anchor.x,anchor.y);await page.mouse.down();
      await page.mouse.move(anchor.x+pan,anchor.y,{steps:8});await page.mouse.up();
      await settle(page);
      const recovered=await transform(cv);
      near(recovered.v.offsetX-mapping.v.offsetX,pan,.75,'trusted view pan to expose initial tool handle');
      const after=await toolPoint(first);
      assert.ok(after.x>recovered.b.x+20,'pan exposes the actual handle inside canvas');
      c.defaultRuler.realPan={deltaX:pan,handleAfter:after,viewBefore:mapping.v,viewAfter:recovered.v};
      mapping=recovered;
    }
    c.measurementViewport=mapping.v;
    const A=mapping.map(s.xA,s.yA),B=mapping.map(0,0),C=mapping.map(3,0);
    await drag(first,A);
    c.ruler={};
    for(const [side,point,m] of [['left',B,s.ropeLength1M],['right',C,s.ropeLength2M]]){
      await drag(page.getByTestId('ruler-handle-1'),point);
      const text=(await page.getByTestId('ruler-measurement').textContent())?.trim()||'';
      const measured=Number(text.match(/L=([0-9.]+) m/)?.[1]); c.ruler[side]={text,measured,expected:m};
      near(measured,m,.00051,'actual measured '+side+' rope length');
      await shot(page,c,'dual-ruler-'+side+'.png');
    }
    assert.ok(c.ruler.right.measured-c.ruler.left.measured>.02);
    await page.getByTestId('btn-menu-tool-protractor').click();
    await page.getByTestId('protractor-measurement').waitFor({state:'visible'});
    const handles=page.getByTestId('ruler-toolbox-overlay').locator('circle');assert.equal(await handles.count(),4);
    c.angles={};
    for(const [side,center,ground,length] of [['left',B,mapping.map(1,0),s.xA],['right',C,mapping.map(2,0),3-s.xA]]){
      await drag(handles.nth(2),center);await drag(handles.nth(1),ground);await drag(handles.nth(3),A);
      const text=(await page.getByTestId('protractor-measurement').textContent())?.trim()||'';
      const expected=Math.atan2(-s.yA,length)*180/Math.PI;
      near(Number(text.match(/([0-9.]+)°/)?.[1]),expected,.11,'actual '+side+' rope angle');
      c.angles[side]={text,expected};await shot(page,c,'dual-angle-'+side+'.png');
    }
    assert.deepEqual(await read(cv),s);
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-export-studio').click();
    const preview=page.getByTestId('svg-preview-box').locator('svg');await preview.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const d=await preview.evaluate(svgFacts);c.svg=d;
    assert.equal(d.viewBox,'0 0 900 560');
    for(const label of ['左滑轮','右滑轮','v物','速度空间 · 同帧统一比例','左绳投影（左收绳速率）','右绳投影（右收绳速率）','v∥=1.50 m/s','v∥=0.90 m/s',
      'l₁='+s.ropeLength1M.toFixed(2)+' m','l₂='+s.ropeLength2M.toFixed(2)+' m'])
      assert.ok(d.text.some(t=>t.label===label),'missing physical SVG caption: '+label);
    assert.ok(!d.text.some(t=>/张力|合力|^vₙ|^vₜ/.test(t.label)));
    assert.equal(d.circles.length,3);
    const [left,right,object]=d.circles,ppm=(right[0]-left[0])/3;
    const eq=(x,y)=>x[0]===y[0]&&x[1]===y[1];
    assert.equal(left[1],right[1]);assert.ok(left[0]<object[0]&&object[0]<right[0]&&object[1]>left[1]);
    for(const [e,target] of [[left,s.ropeLength1M],[right,s.ropeLength2M]]){
      assert.ok(d.lines.some(x=>!x.marker&&!x.dash&&eq(x.p.slice(0,2),e)&&eq(x.p.slice(2),object)));
      near(Math.hypot(e[0]-object[0],e[1]-object[1])/ppm,target,2e-5,'native printed rope length');
    }
    const arrow=d.lines.find(x=>x.marker&&eq(x.p.slice(0,2),object));
    assert.ok(arrow&&arrow.p[2]<object[0]&&arrow.p[3]<object[1],'payload velocity begins at object, up and left');
    const tags=d.text.filter(x=>['v','v∥','v⊥'].includes(x.label));
    assert.deepEqual(tags.map(x=>x.label),['v','v∥','v⊥','v','v∥','v⊥']);
    c.actualLabelOverlaps=[];
    for(let i=0;i<tags.length;i++)for(let j=i+1;j<tags.length;j++){
      const a=tags[i],b=tags[j],g=Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
      if(g<0)c.actualLabelOverlaps.push({indexes:[i,j],labels:[a.label,b.label],overlap:-g,anchors:[[a.x,a.y,a.anchor],[b.x,b.y,b.anchor]]});
    }
    await shot(page,c,'dual-svg-preview.png',preview);
    const event=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();
    const download=await event;assert.equal(download.suggestedFilename(),MODEL+'-diagram.svg');
    const f=path.join(OUT,'dual-user-export.svg');await download.saveAs(f);const bytes=fs.readFileSync(f);
    const equal=await preview.evaluate((el,value)=>{
      const xml=new DOMParser().parseFromString(value,'image/svg+xml').documentElement;
      const take=(v)=>[...v.querySelectorAll('line,circle,text')].map(n=>[n.localName,[...n.attributes].map(a=>[a.name,a.value]).sort(),n.textContent]);
      return xml.localName==='svg'&&JSON.stringify(take(el))===JSON.stringify(take(xml));
    },bytes.toString('utf8'));
    assert.ok(equal);c.download={bytes:bytes.length,sha256:hash(bytes),matchesPreview:equal};
    assert.deepEqual(await read(cv),s);
  });
  if(!instrumentsOnly){
  await runCase('model-input-and-layer',async(page,c)=>{
    const cv=await online(page);
    const drive=page.getByTestId('param-slider-driveSpeed');
    assert.equal(await drive.inputValue(),'1.5');await drive.focus();await drive.press('ArrowRight');
    await expectState(page,'simulation-canvas',{u:2});
    const panel=page.getByTestId('right-control-panel'),details=panel.locator('summary').filter({hasText:'更多参数与图层'});
    const ratio=page.getByTestId('param-slider-secondarySpeedRatio');
    if(!(await ratio.isVisible()))await details.click();
    assert.equal(await ratio.inputValue(),'0.6');await ratio.focus();await ratio.press('ArrowRight');
    await expectState(page,'simulation-canvas',{u:2,r:.7});
    assert.equal(await ratio.inputValue(),'0.7');expected(await read(cv),0,2,.7);c.actualDriveAndRatio=await read(cv);
    const {b,map}=await transform(cv),start=map(1.5,-1.5),finish=map(1.5,-1.5*Math.tan(rad(40)));
    await page.mouse.move(start.x,start.y);
    await settle(page);await shot(page,c,'dual-object-angle-handle.png');
    await page.mouse.down();await page.mouse.move(finish.x,finish.y,{steps:7});await page.mouse.up();
    await expectState(page,'simulation-canvas',{u:2,r:.7,a:40});
    assert.equal(await page.getByTestId('param-slider-initialAngleDeg').inputValue(),'40');
    expected(await read(cv),0,2,.7,40);c.angle={from:45,to:40,actualState:await read(cv)};
    await page.mouse.move(b.x+b.width-4,b.y+b.height-4);await settle(page);await shot(page,c,'dual-angle-adjusted.png');
    const geom=panel.locator('label').filter({hasText:'真实约束几何'}).locator('input[type="checkbox"]');
    if(!(await geom.isVisible()))await details.click();
    assert.ok(await geom.isChecked());await settle(page);
    const before=await raster(cv), state=await read(cv);await geom.uncheck();await settle(page);
    const after=await raster(cv);assert.notEqual(after,before);await shot(page,c,'dual-geometry-layer-off.png');
    await geom.check();await settle(page);const restored=await raster(cv);
    assert.equal(restored,before);assert.deepEqual(await read(cv),state);
    c.backingCanvas={before:hash(before),off:hash(after),restored:hash(restored)};
  });
  await runCase('direct-file',async(page,c)=>{
    const bytes=fs.readFileSync(HTML);c.bundle={name:path.basename(HTML),bytes:bytes.length,sha256:hash(bytes)};
    assert.ok(bytes.toString('utf8').includes('离线课堂单文件切片'));
    await page.goto(pathToFileURL(HTML).href,{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).protocol,'file:');
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
    await expectState(page,'sf-canvas',{a:45});await page.evaluate(()=>document.fonts.ready);
    const cv=page.getByTestId('sf-canvas'), toggle=page.getByTestId('sf-toggle-parameters');
    if((await toggle.getAttribute('aria-expanded'))!=='true')await toggle.click();
    const ids=await page.getByTestId('sf-preset-list').locator('button[data-preset-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.presetId));
    assert.deepEqual(ids,['boat-dock-winch','ladder-sliding-wall','wedge-vertical-rod','dual-rope-asymmetric']);c.sameModelPresets=ids;
    const ratio=page.getByTestId('sf-param-secondarySpeedRatio');await ratio.waitFor({state:'visible'});
    assert.equal(await ratio.inputValue(),'0.6');expected(await read(cv),0);
    await settle(page);const before=await raster(cv);assert.ok(before.length>1000);await shot(page,c,'dual-file-initial.png');
    await page.getByRole('button',{name:'单步',exact:true}).click();
    await expectState(page,'sf-canvas',{t:1/60});
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)-1/60)<1e-9);
    const stepped=await read(cv);expected(stepped,1/60);await settle(page);
    const after=await raster(cv);assert.notEqual(after,before);await shot(page,c,'dual-file-step.png');
    assert.deepEqual(await read(cv),stepped);
    await ratio.focus();assert.equal(await ratio.evaluate(n=>document.activeElement===n),true);
    await ratio.press('ArrowRight');await expectState(page,'sf-canvas',{r:.7,a:45});
    assert.equal(await ratio.inputValue(),'0.7');
    assert.equal(Number(await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time')),0);
    const reset=await read(cv);expected(reset,0,1.5,.7);
    c.replay={stepped,reset,action:'focused right/left ratio ArrowRight',ratioBefore:.6,ratioAfter:.7,rasterBefore:hash(before),rasterAfter:hash(after)};
    await shot(page,c,'dual-file-ratio.png');
  },true);
  }
  const failed=Object.entries(R.cases).filter(([,r])=>r.status!=='ACTUAL_USER_PATH_VERIFIED');
  if(failed.length){R.status='PARTIAL_FAILURE_RETAINED';throw Error(failed.map(([n,r])=>n+': '+r.failure).join('\n'));}
  R.status=R.cases['instruments-and-svg'].actualLabelOverlaps.length?'LOCAL_ACTUAL_PATHS_VERIFIED_WITH_OBSERVED_SVG_OVERLAP_NOT_STRICT':'LOCAL_ACTUAL_PATHS_VERIFIED_PENDING_VISUAL_NOT_STRICT';
}catch(e){R.failure=String(e.stack||e);throw e;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(R,null,2)+'\n');await browser?.close();if(server)await new Promise(done=>server.close(done));}
