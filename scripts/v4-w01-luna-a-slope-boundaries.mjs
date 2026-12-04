import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL='wave-vibration-coupling', STOCK='transverse-slope-rule', H=1/60;
const BASE='aff1452364a4086ba0d9824152bf50d2089d6517', BUILD='a988f65beceeb2c06c6774156362c580ffe7ac6a', DIST=path.resolve('apps/web/dist');
const OUT=path.resolve('artifacts/v4-w01-luna-a-slope-boundaries');
const JSON_FILE=path.join(OUT,'w01-user-export-preset.json'), HTML_FILE=path.join(OUT,'w01-slope-user-json.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,id,tol=2e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,id+': '+JSON.stringify({actual:a,expected:b,tol}));
const deps=[["apps/web/src/components/ExportStudioDrawer.tsx","ba24dc7b11c8422f774dc0c99d9d95d42e5b620b"],["apps/web/src/components/RightControlPanel.tsx","8f7a2b7c48933eeb0c85de0e4e9f0f3c5fc96f93"],["apps/web/src/components/KatexFormulaCard.tsx","975dc69f6fff714695b116ce0f154febaf6493f2"],["apps/web/src/App.tsx","28c8bfbd83c666f8a2f1b2a8af508bc42daff139"],["apps/web/src/components/SimulationStage.tsx","629f3fcdadb9d2245fa759aac06e4a4f8d461ac2"],["apps/web/src/stage/w01SlopeLineage.ts","c5cbda64d6ad5c573e79017fbcfb6905c56bd38b"],["apps/singlefile-exporter/export.mjs","95ebdc93b3b0e132f4d81fb29feed30c2842331a"],["apps/singlefile-exporter/src/SingleFileApp.tsx","3a8df5f895209e2e7da85d040cbf241dbacaa0a3"],["packages/export-studio/src/svgRenderer.ts","d3b6115240e8019d0ccc101fe49027a8eeb483ce"],["packages/sim-sdk/src/visualKit.ts","fd2964fd757e77b2473f167a4df79a81a3540832"],["packages/sim-sdk/src/storyRunner.ts","50f31e2043320ce321b9c5bc0aae4f59b1a6e684"],["simulations/wave-vibration-coupling/plugin.ts","96be2d7595e652ed2a87797978d36b07b7f5046c"],["simulations/wave-vibration-coupling/engine.ts","537f61863b659607af66596db356bd36d2f29bea"],["simulations/wave-vibration-coupling/diagram.ts","2483c56660104af2004e4e9102bc8e501e444492"],["pnpm-lock.yaml","6dddf59a57557fb66e040ae4a11099a5794f7b9b"]];
const report={source:git('rev-parse','HEAD'),base:BASE,exactDistArtifact:[47413324333,15882696665],deps,cases:{},screen:{},category:'W01 stock transverse slope only; previously scored animation and direct fullscreen not replayed'};
const write=()=>fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const rootIds=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock'];
const ids={web:{canvas:'simulation-canvas',chart:'uplot-container',readout:'wave-readouts',prefix:''},file:{canvas:'sf-canvas',chart:'sf-uplot',readout:'sf-wave-readouts',prefix:'sf-'}};
const marks=['空间波形 y(x,t)','探针 P(x=','固定质点 P：实际采样 yP(t)','传播 +x','x / m','t/s'];
const pinned=['waveform','slopeGhost','probeParticle','vibrationGraph'];
const STOCK_PARAMS={mode:'transverse',amplitude:.6,frequency:.8,wavelength:2.4,direction:'right',causalFront:false,probeX:1.5};

fs.mkdirSync(OUT,{recursive:true});
let browser,server,origin,failed=false;
const dbl=(a,b)=>Math.abs(a-b)<1e-10;
const expected=(s,t=s.t)=>{
  const c=s.frequency*s.wavelength,w=2*Math.PI*s.frequency,k=2*Math.PI/s.wavelength;
  const phase=w*t-k*s.probeX,y=s.amplitude*Math.sin(phase),v=s.amplitude*w*Math.cos(phase);
  return {waveSpeed:c,probeY:y,probeVy:v,probeAy:-w*w*y,spatialSlope:-s.amplitude*k*Math.cos(phase),analyticalAmplitude:s.amplitude};
};
function stock(s,t,f=.8){
  assert.equal(s.mode,'transverse');assert.equal(s.direction,'right');assert.equal(s.causalFront,false);
  near(s.t,t,'actual Canvas clock');near(s.amplitude,.6,'stock A');near(s.frequency,f,'actual frequency');near(s.wavelength,2.4,'stock λ');near(s.probeX,1.5,'fixed material point xP');
  assert.equal(s.probeSampleDefined,1);assert.ok(!('arrivalTime' in s),'steady infinite wave has no startup/arrival event');
  for(const [k,v] of Object.entries(expected(s)))near(s[k],v,k);
  near(s.historyLast?.x,t,'lower history endpoint time');near(s.historyLast?.y,s.probeY,'lower history endpoint displacement');
  near(s.probeVy,-s.waveSpeed*s.spatialSlope,'v_y = -c dy/dx, not wave speed c');
}
const parse=(p,id)=>p.getByTestId(id.canvas).evaluate(e=>JSON.parse(e.dataset.waveRendered||'null'));
async function at(p,id,t,f=.8){
  await p.waitForFunction(({id,t,f})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id.canvas+'"]')?.dataset.waveRendered||'null');return d?.mode==='transverse'&&Math.abs(d.t-t)<1e-10&&Math.abs(d.frequency-f)<1e-10;},{id,t,f});
  await settle(p);const s=await parse(p,id);stock(s,t,f);return s;
}
async function shot(p,n,loc){
  const q=await (loc||p).screenshot({path:path.join(OUT,n),timeout:12000});
  report.screen[n]={sha:sha(q),size:[q.readUInt32BE(16),q.readUInt32BE(20)]};return q;
}
function actualPlot(el){
  const root=el.querySelector('.uplot'),key=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
  for(let f=el[key],i=0;f&&i<55;f=f.return,i++)for(const a of [f,f.alternate])for(let h=a?.memoizedState,j=0;h&&j<420;h=h.next,j++){
    const plot=h.memoizedState?.current;
    if(root&&plot?.root===root&&typeof plot.setData==='function')return {
      rows:plot.data.map(c=>Array.from(c)),keys:[el.dataset.plotChannelA,el.dataset.plotChannelB],clock:plot.scales.x.time,
      axes:plot.axes.map(a=>({scale:a.scale,side:a.side})),series:plot.series.slice(1).map(a=>({label:a.label,scale:a.scale,stroke:typeof a.stroke==='function'?a.stroke(plot,0):a.stroke})),
      dataCount:Number(el.dataset.sampleCount),dataTail:Number(el.dataset.lastSampleT),actualVisible:getComputedStyle(el).visibility
    };
  }
  return null;
}
const units={probeY:'m',probeVy:'m/s',probeAy:'m/s²',spatialSlope:'',analyticalAmplitude:'m'};
async function graph(p,id,s,keys){
  await p.waitForFunction(({id,t,keys})=>{const d=document.querySelector('[data-testid="'+id.chart+'"]')?.dataset;return d&&Math.abs(Number(d.lastSampleT)-t)<1e-10&&(id.chart!=='uplot-container'||d.plotChannelA===keys[0]&&d.plotChannelB===keys[1]);},{id,t:s.t,keys});
  const q=await p.getByTestId(id.chart).evaluate(actualPlot);assert.ok(q,'read true attached uPlot');
  assert.equal(q.clock,false);near(q.dataTail,s.t,'published uPlot tail');near(q.rows[0].at(-1),s.t,'actual chart final sample clock');
  assert.equal(q.dataCount,q.rows[0].length);
  assert.ok(q.rows[0].every((n,i)=>i===0||n>q.rows[0][i-1]),'ordered physical seconds');
  for(const [i,ch] of keys.entries()){
    if(id.chart==='sf-uplot'){
      const n=p.getByTestId('sf-scope-channel-'+(i===0?'a':'b'));
      assert.equal(await n.inputValue(),ch);
      const label=await n.locator('option:checked').textContent();
      assert.ok(label?.includes('('+units[ch]+')'),label);
    }else assert.ok(q.series[i].label.includes('('+units[ch]+')'),q.series[i].label);
    assert.equal(q.rows[i+1].length,q.rows[0].length);
    for(const [j,t] of q.rows[0].entries())near(q.rows[i+1][j],expected(s,t)[ch],'actual plotted '+ch+' @'+t);
  }
  const split=units[keys[0]]!==units[keys[1]];
  assert.equal(q.series[0].scale,'y');assert.equal(q.series[1].scale,split?'y2':'y');
  assert.equal(q.axes.some(a=>a.scale==='y2'&&a.side===1),split);
  if(s.t>0)assert.equal(q.actualVisible,'visible');return q;
}
async function numerics(p,id,s,enableWeb=false){
  const readout=p.getByTestId(id.readout);
  await p.waitForFunction(({id,t})=>Math.abs(Number(document.querySelector('[data-testid="'+id.readout+'"]')?.dataset.sampleTime)-t)<1e-10,{id,t:s.t});
  assert.equal((await p.getByTestId(id.prefix+'wave-status').textContent()).trim(),'行波 · 固定质点');
  const ler={};
  for(const [k,u] of Object.entries({...units,waveSpeed:'m/s'})){
    const text=(await p.getByTestId(id.prefix+'wave-'+k).textContent()).trim();
    assert.equal(text,s[k].toFixed(3)+(u?' '+u:''),'visible '+k);ler[k]=text;
  }
  if(enableWeb){
    const e=p.getByTestId('btn-toggle-formula-values');
    if(await e.getAttribute('aria-pressed')!=='true')await e.click();
  }
  const ann=p.locator('[data-formula-id="slope-velocity"] annotation[encoding="application/x-tex"]');
  const math=await ann.allTextContents();
  assert.ok(math.some(x=>x.includes(String.raw`-\operatorname{sgn}(v_x)c\frac{\partial y}{\partial x}`)),'independent symbolic sign formula');
  assert.ok(math.some(x=>x.includes(s.spatialSlope.toFixed(3))&&x.includes(s.probeVy.toFixed(3))),'same-sample substituted formula');
  return {ler,math};
}
async function attach(p,id){
  await p.addInitScript(({id,marks})=>{
    window._w01={marks:{},events:[]};
    const f=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(v,x,y,...args){
      const q=String(v);
      if(this.canvas.dataset.testid===id.canvas&&(marks.some(m=>q.startsWith(m))||/^[−+\-]?[0-9](?:\.[0-9]+)?$/.test(q))){
        const M=this.getTransform(),pos=M.transformPoint({x,y}),s=this.measureText(q),m=Math.hypot(M.a,M.b);
        window._w01.marks[q]={x:pos.x,y:pos.y,l:pos.x-s.actualBoundingBoxLeft*m,r:pos.x+s.actualBoundingBoxRight*m,
          t:pos.y-s.actualBoundingBoxAscent*m,b:pos.y+s.actualBoundingBoxDescent*m,font:this.font,fill:this.fillStyle};
      }
      return f.call(this,v,x,y,...args);
    };
    for(const kind of ['click','keydown','input','change'])document.addEventListener(kind,e=>{
      const v=e.target.closest?.('button,input,select')||e.target;
      if(v?.tagName)window._w01.events.push({kind,trusted:e.isTrusted,id:v.dataset?.testid,aria:v.getAttribute?.('aria-label'),text:v.textContent?.trim().slice(0,80),key:e.key,value:v.value});
    },true);
  },{id,marks});
}
async function stageLayout(p,id){
 return p.getByTestId(id.canvas).evaluate((c,rootIds)=>{
  const v=JSON.parse(c.dataset.waveView),s=JSON.parse(c.dataset.waveRendered),CB=c.getBoundingClientRect();
  const sx=CB.width/c.width,sy=CB.height/c.height,ppm=.24*Math.min(v.width,v.height)*v.scale;
  const point=(x,y)=>[CB.left+v.width*.45+v.offsetX+x*ppm,CB.top+v.height*.5+v.offsetY-y*ppm];
  const rects=Object.fromEntries(rootIds.map(id=>{const n=document.querySelector('[data-testid="'+id+'"]'),r=n?.getBoundingClientRect();return [id,r?.width&&r.height?[r.left,r.top,r.right,r.bottom]:null];}));
  const a=Math.max(.45,s.amplitude),spatial=[...point(-4,a),...point(4,-a)],time=[...point(-3.7,-a-.68),...point(3.7,-a-1.78)];
  const mk=Object.fromEntries(Object.entries(window._w01.marks).map(([k,q])=>[k,{...q,l:CB.left+q.l*sx,r:CB.left+q.r*sx,t:CB.top+q.t*sy,b:CB.top+q.b*sy}]));
  return {v,canvas:[CB.left,CB.top,CB.right,CB.bottom],rects,spatial,time,marks:mk};
 },rootIds);
}
async function openWeb(p,id){
  await p.goto(origin+'/PhysForge/?model='+MODEL);
  const ui=p.getByTestId('preset-select');
  await p.waitForFunction(({m,s})=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]')?.value===s,{m:MODEL,s:STOCK});
  assert.equal(await ui.inputValue(),STOCK);return at(p,id,0);
}
async function selectScope(p,a,b){
  for(const [id,n] of [['scope-channel-a',a],['scope-channel-b',b]]){
    const k=p.getByTestId(id);
    for(let j=0;(await k.getAttribute('data-channel-key'))!==n&&j<5;j++)await k.click();
    assert.equal(await k.getAttribute('data-channel-key'),n);
  }
}
async function download(p,id,name){
  const job=p.waitForEvent('download');await p.getByTestId(id).click();const d=await job;
  assert.equal(d.suggestedFilename(),name);return d;
}
function svgFacts(e){
  const pt=p=>p.split(' ').map(q=>q.split(',').map(Number));
  const B=n=>{const b=n.getBBox();return [b.x,b.y,b.x+b.width,b.y+b.height];};
  return {box:e.getAttribute('viewBox'),title:e.querySelector('title')?.textContent??null,
    polys:[...e.querySelectorAll('polyline')].map(p=>({points:pt(p.getAttribute('points')),dash:p.getAttribute('stroke-dasharray')})),
    text:[...e.querySelectorAll('text')].map(x=>[x.textContent,B(x)]),
    arrows:[...e.querySelectorAll('line[marker-end]')].map(x=>['x1','y1','x2','y2'].map(k=>Number(x.getAttribute(k))))};
}
function assertSvgGeometry(d,s){
  const bounds={minX:-4.55,maxX:4.55,minY:-2.7,maxY:2.05},pixel=Math.min(944/(bounds.maxX-bounds.minX),584/(bounds.maxY-bounds.minY));
  const cx=(x)=>500+pixel*x,cy=y=>320+pixel*((bounds.minY+bounds.maxY)/2-y);
  const W=(x,t)=>.6*Math.sin(2*Math.PI*(.8*t-x/2.4));
  const byCount=n=>d.polys.find(p=>p.points.length===n);
  assert.equal(d.box,'0 0 1000 640');assert.equal(d.polys.length,3);
  const solid=byCount(401),ghost=byCount(321);
  assert.equal(solid.dash,null);assert.equal(ghost.dash,'5,4');
  for(const [q,dt] of [[solid,0],[ghost,.1]])for(const [i,[x,y]] of q.points.entries()){
    const p=-4+8*i/(q.points.length-1);near(x,cx(p),'printed x',.00051);near(y,cy(W(p,s.t+dt)),'printed y(x,t)',.00051);
  }
  const history=d.polys.find(p=>p!==solid&&p!==ghost),n=history.points.length;
  assert.ok(n>2,'print retains real sampled time history');
  for(const [i,[x,y]] of history.points.entries()){
    const t=i/240;
    near(x,cx(-3.7+7.4*t/4),'printed elapsed-time history x',.00051);
    near(y,cy(-1.83+W(1.5,t)/.6*1.1*.42),'printed physical sample history y',.00051);
  }
  near((n-1)/240,s.t,'SVG state date');
  const signed=d.arrows.find(q=>dbl(q[0],q[2])&&Math.abs(q[0]-cx(1.5))<.001);
  assert.ok(signed&&Math.sign(signed[1]-signed[3])===Math.sign(s.probeVy),'actual print arrow sign at fixed probe');
  assert.ok(d.arrows.some(q=>q[2]>q[0]&&q[1]===q[3]&&Math.abs(q[0]-cx(-3.8))<.001),'actual +x propagation arrow distinct from v_y');
  assert.ok(d.text.some(([x])=>x==='空间波形 y(x,t) · t='+s.t.toFixed(2)+' s'));
  assert.ok(d.text.some(([x])=>x==='固定质点 P：实际采样 yP(t)'));
  return {solid:solid.points.length,ghost:ghost.points.length,history:n,physicalScale:pixel,signed};
}
function svgOverlap(d){
  const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
  const crossing=(a,b,rect)=>{
    let lo=0,hi=1;for(const [i,min,max] of [[0,rect[0],rect[2]],[1,rect[1],rect[3]]]){
      const delta=b[i]-a[i];if(Math.abs(delta)<1e-12){if(a[i]<min||a[i]>max)return false;continue;}
      const t0=(min-a[i])/delta,t1=(max-a[i])/delta;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));if(lo>hi)return false;
    }return true;
  };
  const candidates=[];
  for(const [i,[name,rect]] of d.text.entries()){
    for(let j=i+1;j<d.text.length;j++)if(overlap(rect,d.text[j][1]))candidates.push({text:[name,d.text[j][0]],boxes:[rect,d.text[j][1]]});
    for(const {points,dash} of d.polys.filter(p=>p.points.length>=321)){
      if(points.slice(1).some((pt,j)=>crossing(points[j],pt,rect)))candidates.push({text:name,box:rect,curve:dash?'t + Δt':'t'});
    }
  }return candidates;
}
async function one(name,kind,fn){
  const id=ids[kind],c=report.cases[name]={phase:'open',status:'PENDING',errors:[],unexpectedNetwork:[]};
  const host=await browser.newContext({viewport:kind==='file'?{width:1280,height:800}:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block',offline:kind==='file'});
  const p=await host.newPage();p.setDefaultTimeout(11000);
  await attach(p,id);
  p.on('pageerror',e=>c.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(kind==='file'||!r.url().startsWith(origin+'/')))c.unexpectedNetwork.push(r.url());});
  if(kind==='file')await p.route(/^https?:/,x=>x.abort());
  try{await fn(p,id,c);assert.deepEqual(c.errors,[]);assert.deepEqual(c.unexpectedNetwork,[]);c.status='CAPTURED_AND_ASSERTED';}
  catch(e){c.status='HOLD';c.error=String(e.stack||e);failed=true;try{await shot(p,name+'-first-unexpected.png');}catch{}}
  finally{try{c.nativeInputs=(await p.evaluate(()=>window._w01.events)).filter(x=>x.trusted);}catch{}await host.close();write();}
}
try{
  for(const [p,sha] of deps)assert.equal(git('rev-parse','HEAD:'+p),sha,p);
  assert.ok(git('diff','--name-only',BUILD,BASE).split('\n').filter(Boolean).every(p=>/^(docs\/|\.github\/workflows\/|scripts\/)/.test(p)||p.includes('/test/')), 'review every intervening path before reuse');
  const inventory=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name);return e.isDirectory()?inventory(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(DIST,f),sha(fs.readFileSync(f))]];
  });
  report.webBuild=JSON.parse(fs.readFileSync(path.join(DIST,'t02-build-provenance.json'),'utf8'));
  assert.equal(report.webBuild.source,BUILD);assert.equal(String(report.webBuild.run),'47413324333');
  assert.equal(report.webBuild.indexSha256,sha(fs.readFileSync(path.join(DIST,'index.html'))));
  assert.equal(report.webBuild.distSha256,sha(JSON.stringify(inventory(DIST))));
  const svc=await startDistServer();server=svc.server;origin=svc.origin;
  browser=await launchBrowser();report.browser=browser.version();
  await one('online-controls-and-transport','web',async(p,id,c)=>{
    c.initial=await openWeb(p,id);
    const chart=p.getByTestId(id.chart);
    if(!await chart.isVisible()&&await p.getByTestId('btn-expand-oscilloscope').isVisible())await p.getByTestId('btn-expand-oscilloscope').click();
    c.initialPlot=await graph(p,id,c.initial,['probeY','probeVy']);
    assert.equal(c.initialPlot.dataCount,1);assert.ok(await p.getByTestId('wave-scope-empty').isVisible());
    c.phase='three true paused Steps and chart/formula alignment';
    const step=p.getByTestId('btn-step');c.steps=[];
    for(let i=1;i<=3;i++){await step.click();c.steps.push(await at(p,id,i*H));}
    const s=c.steps.at(-1);
    c.mainPlot=await graph(p,id,s,['probeY','probeVy']);
    assert.equal(c.mainPlot.dataCount,4);
    c.numerics=await numerics(p,id,s,true);
    await shot(p,'online-step-scope-formula.png');
    c.phase='actual selectable slope/velocity and displacement/amplitude scopes without resetting';
    await selectScope(p,'spatialSlope','probeVy');c.slopePlot=await graph(p,id,s,['spatialSlope','probeVy']);
    await selectScope(p,'probeY','analyticalAmplitude');c.amplitudePlot=await graph(p,id,s,['probeY','analyticalAmplitude']);
    for(const q of [c.slopePlot,c.amplitudePlot])assert.deepEqual(q.rows[0],c.mainPlot.rows[0]);
    await selectScope(p,'probeY','probeVy');assert.deepEqual(await graph(p,id,s,['probeY','probeVy']),c.mainPlot);
    assert.deepEqual(await parse(p,id),s);
    c.phase='actual workbench layer toggle keeps state and plot';
    const layer=p.getByRole('checkbox',{name:'微平移法下一瞬虚线波形',exact:true}),canvas=p.getByTestId(id.canvas);
    const backing=()=>canvas.evaluate(e=>e.toDataURL('image/png'));
    const raw=await backing();assert.ok(await layer.isChecked());
    await layer.uncheck();await settle(p);assert.notEqual(await backing(),raw);assert.deepEqual(await parse(p,id),s);
    await layer.check();await settle(p);assert.equal(await backing(),raw);assert.deepEqual(await graph(p,id,s,['probeY','probeVy']),c.mainPlot);
    c.phase='trusted reset returns pristine history and clock';
    await p.getByTestId('btn-reset').click();assert.deepEqual(await at(p,id,0),c.initial);
    const reset=await graph(p,id,c.initial,['probeY','probeVy']);assert.equal(reset.dataCount,1);
  });
  await one('native-user-export','web',async(p,id,c)=>{
    await openWeb(p,id);
    for(let i=1;i<=3;i++){await p.getByTestId('btn-step').click();await at(p,id,i*H);}
    const s=await parse(p,id);c.exactPhysical=s;
    c.phase='actual SVG, matching plot histories, and real preset JSON download';
    if(await p.getByTestId('btn-export-studio').isVisible())await p.getByTestId('btn-export-studio').click();
    else {await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-export-studio-menu').click();}
    const preview=p.getByTestId('svg-preview-box').locator('svg');
    await preview.waitFor();await settle(p);
    await shot(p,'online-print-native-preview.png',preview);
    const dg=await preview.evaluate(svgFacts);
    const file=path.join(OUT,'w01-user-export.svg');
    await (await download(p,'btn-download-svg',MODEL+'-diagram.svg')).saveAs(file);
    const bytes=fs.readFileSync(file);c.svg={sha:sha(bytes),size:bytes.length};
    const serialized=await p.evaluate(text=>new XMLSerializer().serializeToString(new DOMParser().parseFromString(text,'image/svg+xml').documentElement),bytes.toString());
    const pv=await preview.evaluate(x=>new XMLSerializer().serializeToString(x));
    assert.equal(serialized,pv,'actual downloaded SVG is same graphic');
    c.svg.inkCandidates=svgOverlap(dg);
    await p.getByTestId('tab-export-media').click();
    await (await download(p,'btn-export-preset-json',MODEL+'-preset.json')).saveAs(JSON_FILE);
    const jb=fs.readFileSync(JSON_FILE), doc=JSON.parse(jb);
    assert.equal(doc.schemaVersion,'2.0');assert.equal(doc.modelId,MODEL);
    for(const [k,v] of Object.entries(STOCK_PARAMS))assert.equal(doc.params[k],v);
    assert.deepEqual(doc.visibleLayers,pinned);
    c.preset={sha:sha(jb),bytes:jb.length,doc};
    await p.getByTestId('btn-close-export-studio').click();assert.deepEqual(await parse(p,id),s);
    c.svg.geometry=assertSvgGeometry(dg,s);
  });
  await one('stock-story-layout','web',async(p,id,c)=>{
    const s=await openWeb(p,id);await p.getByTestId('btn-fullscreen-speech').click();
    const toggle=p.getByTestId('btn-toggle-story');
    await toggle.waitFor();c.before=await stageLayout(p,id);assert.deepEqual(await at(p,id,0),s);
    c.phase='native generated Story beat 1';
    await toggle.click();await p.getByTestId('story-hud').waitFor();await settle(p);
    await shot(p,'story-stock-beat1-1280.png');
    const caption=(await p.getByTestId('story-caption').textContent()).trim(),progress=(await p.getByTestId('story-progress').textContent()).trim();
    c.layout=await stageLayout(p,id);c.story={caption,progress,mode:await p.getByTestId('app-shell').getAttribute('data-app-mode')};
    assert.equal(c.story.mode,'story');assert.match(caption,/波形传播.*上下坡法/);assert.match(progress,/^1\/\d+$/);
    assert.ok(await p.getByTestId('btn-story-prev').isDisabled());
    assert.ok(!await p.getByTestId('btn-story-next').isDisabled());
    assert.deepEqual(await at(p,id,0),s);
    c.phase='return to direct then ordinary workbench';
    await toggle.click();await p.getByTestId('story-hud').waitFor({state:'detached'});assert.deepEqual(await at(p,id,0),s);
    await p.getByTestId('btn-exit-fullscreen-speech').click();assert.deepEqual(await at(p,id,0),s);
    assert.equal(await p.getByTestId('preset-select').inputValue(),STOCK);
  });
  await one('json-to-file','file',async(p,id,c)=>{
    c.phase='single-model real user JSON to exact compiled HTML';
    assert.ok(fs.existsSync(JSON_FILE),'requires actual UI-exported JSON, no synthetic fallback');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',STOCK,'--preset-file',JSON_FILE,'--out',HTML_FILE],{stdio:'inherit',timeout:120000});
    const b=fs.readFileSync(HTML_FILE);
    c.html={size:b.length,sha:sha(b),inputJsonSha:sha(fs.readFileSync(JSON_FILE))};
    await p.goto(pathToFileURL(HTML_FILE).href,{waitUntil:'domcontentloaded'});
    assert.equal(new URL(p.url()).protocol,'file:');assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
    c.initial=await at(p,id,0);await shot(p,'file-origin-stock-1280x800.png');
    const badges=await p.getByTestId('sf-wave-layers').locator('input:checked').evaluateAll(nodes=>nodes.map(x=>x.dataset.testid.replace('sf-layer-','')));
    assert.deepEqual(badges,pinned);
    assert.equal((await graph(p,id,c.initial,['probeY','probeVy'])).dataCount,1);
    c.phase='offline Step, readout, signed formula and immutable paused layer';
    await p.getByRole('button',{name:'单步',exact:true}).click();
    c.step=await at(p,id,H);
    assert.equal((await graph(p,id,c.step,['probeY','probeVy'])).dataCount,2);
    c.numerics=await numerics(p,id,c.step);
    near(Number(await p.getByTestId('sf-summary-clock').getAttribute('data-sample-time')),H,'file title clock');
    const backing=()=>p.getByTestId(id.canvas).evaluate(e=>e.toDataURL('image/png'));
    const before=await backing();const ghost=p.getByTestId('sf-layer-slopeGhost');assert.ok(await ghost.isChecked());
    await ghost.uncheck();await settle(p);assert.notEqual(await backing(),before);assert.deepEqual(await at(p,id,H),c.step);
    await ghost.check();await settle(p);assert.equal(await backing(),before);assert.deepEqual(await at(p,id,H),c.step);
    c.phase='real frequency slider arrow key, named restore and Reset';
    const f=p.getByTestId('sf-param-frequency');
    assert.equal(await f.inputValue(),'0.8');assert.equal(await f.getAttribute('step'),'0.1');
    await f.focus();await f.press('ArrowRight');assert.equal(await f.inputValue(),'0.9');c.custom=await at(p,id,0,.9);
    assert.equal((await graph(p,id,c.custom,['probeY','probeVy'])).dataCount,1);
    await p.getByTestId('sf-preset-list').locator('button[data-preset-id="'+STOCK+'"]').click();assert.deepEqual(await at(p,id,0),c.initial);
    await p.getByRole('button',{name:'单步',exact:true}).click();await at(p,id,H);
    await p.getByRole('button',{name:'复位',exact:true}).click();assert.deepEqual(await at(p,id,0),c.initial);
    assert.equal((await graph(p,id,c.initial,['probeY','probeVy'])).dataCount,1);
  });
}catch(e){report.firstFatal=String(e.stack||e);failed=true;}
finally{write();await browser?.close();if(server)await new Promise(r=>server.close(r));}
if(failed){console.error(JSON.stringify({cases:Object.fromEntries(Object.entries(report.cases).map(([k,v])=>[k,[v.phase,v.status,v.error]])),firstFatal:report.firstFatal}));process.exitCode=1;}
