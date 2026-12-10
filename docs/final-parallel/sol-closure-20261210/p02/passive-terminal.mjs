// Exact P02 authorized host and model-local visual proof. No edits, mode changes or playback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),out=path.resolve('artifacts/p02-closure-passive');
fs.mkdirSync(out,{recursive:true});
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(product,process.env.PF_PRODUCT_SHA);
const allow=[
  ['M10','astro-orbital-mechanics','binary-lagrange-roche','m10Rendered'],
  ['S04','stse-gravity-assist-rendezvous','rendezvous-prograde-paradox','orbitCompareRendered'],
  ['N02A','modern-rutherford-bohr','bohr-balmer-ensemble-vs-single','atomicRendered'],
  ['N02B','modern-rutherford-bohr','bohr-photon-vs-electron-excitation','atomicRendered'],
  ['N03','modern-nuclear-recoil-decay','half-life-mc-ensemble','nuclearRendered'],
  ['C03','comp-relativity-quantum-tunneling','minkowski-lorentz-twins','relativityQuantumRendered']
].map(([id,model,preset,key])=>({id,model,preset,key}));
const target=process.env.PF_TARGET, fixture=allow.find(x=>x.id===target); assert.ok(fixture);
const near=(a,b,e=1e-9)=>{assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,JSON.stringify([a,b,e]));};
const {id,model,preset,key}=fixture, html=path.join(out,preset+'.html');
const w=execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8'});
assert.ok(fs.statSync(html).size<=2500000); const htmlHash=sha(fs.readFileSync(html));
const report={product,driver:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,fixture,
  html:{file:path.basename(html),bytes:fs.statSync(html).size,sha256:htmlHash},
  dist:sha(fs.readFileSync(path.join(out,'dist.sha256'))),scope:'safe fixed paused classrooms; no parameter edits, trajectory, playback, or other stock',rows:[]};
const smallProfiles=[[390,640,'chalkboard'],[390,844,'projector'],[1024,768,'chalkboard'],[1920,1080,'projector']];
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.equal(entry,'/PhysForge/assets/index-DWV17n8T.js');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
async function quiet(p){await p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});}
async function shot(p,row,suffix){
  const file=[row.id,row.host,row.width,row.height,row.theme,suffix].join('-')+'.png';
  const b=await p.screenshot({animations:'disabled'});fs.writeFileSync(path.join(out,file),b);
  row.images.push({file,bytes:b.length,sha256:sha(b)});
}
async function paint(cv){
 return cv.evaluate(c=>{
  const r=c.getBoundingClientRect(),ctx=c.getContext('2d');if(!ctx)return null;
  const d=ctx.getImageData(0,0,c.width,c.height).data, cs=new Set();let nonzero=0;
  for(let i=0;i<d.length;i+=4*17)if(d[i+3]>=32){cs.add(((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4));nonzero++;}
  return {width:r.width,height:r.height,backing:[c.width,c.height],colors:cs.size,nonzero};
 });
}
async function state(cv,p,file){
 const q=await cv.evaluate((c,k)=>JSON.parse(c.dataset[k]??'null'),key);
 if(id==='M10'&&file&&!q){
  const clock=p.getByTestId('sf-summary-clock');
  const owner=p.getByTestId('direct-scalar-binary-system-inputs');
  assert.equal(Number(await clock.getAttribute('data-sample-time')),0);
  assert.match((await owner.textContent()).trim(),/双星初始参数/u);
  return {observable:'file clock and native static classroom owner; no solver telemetry',t:0};
 }
 assert.ok(q, 'missing rendered state '+key);
 if(id==='M10'){
  assert.equal(q.mode,'binary-lagrange');assert.equal(q.tNorm,0);assert.equal(q.tSim,0);assert.equal(q.historyCount,1);
  return {mode:q.mode,t:q.tNorm,count:q.historyCount};
 }
 if(id==='S04'){
  assert.equal(q.mode,'rendezvous');assert.equal(q.outerTime,0);
  return {mode:q.mode,t:q.outerTime};
 }
 if(id.startsWith('N02')){
  assert.equal(q.mode,'bohr');assert.equal(q.outerTime,0);assert.equal(q.t,0);
  const denom=13.6*(1/4-1/9);near(q.hAlphaNm,1239.841984/denom,.00001);
  assert.equal(q.bohrLinesCount,id==='N02A'?15:3);
  return {mode:q.mode,t:q.t,lines:q.bohrLinesCount,alpha:q.hAlphaNm};
 }
 if(id==='N03'){
  assert.equal(q.mode,'half-life-mc');assert.equal(q.outerTime,0);assert.equal(q.t,0);
  assert.equal(q.remainingCount,1600);assert.equal(q.expectedRemainingCount,1600);
  return {mode:q.mode,t:q.t,remaining:q.remainingCount,expected:q.expectedRemainingCount};
 }
 assert.equal(q.mode,'minkowski-relativity');assert.equal(q.t,0);
 const x=q.params.eventX,ct=q.params.eventCt,b=q.params.lorentzBeta,g=1/Math.sqrt(1-b*b);
 assert.equal(x,3);assert.equal(ct,5);assert.equal(b,.6);near(q.obs.intervalS2,ct**2-x*x);
 near(q.obs.eventXPrime,g*(x-b*ct));near(q.obs.eventCtPrime,g*(ct-b*x));
 return {mode:q.mode,t:q.t,x,ct,b,s2:q.obs.intervalS2};
}
async function geometry(p,file){
 return p.evaluate(file=>{
  const get=(t)=>document.querySelector('[data-testid="'+t+'"]'),rect=e=>{
   if(!e||!e.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;
   const q=e.getBoundingClientRect(); if(!q.width||!q.height)return null;
   const n=document.elementFromPoint(q.x+q.width*.5,q.y+q.height*.5);
   return {x:q.x,y:q.y,w:q.width,h:q.height,fit:q.x>=-2&&q.y>=-2&&q.right<=innerWidth+2&&q.bottom<=innerHeight+2,hit:!!n&&e.contains(n)};
  };
  const ids=file?['singlefile-shell','sf-canvas','sf-play-pause','sf-summary-clock']:['simulation-canvas','btn-tools-menu','topbar-transport','right-control-panel','fullscreen-title','fullscreen-formula','btn-exit-fullscreen-speech'];
  return {entities:Object.fromEntries(ids.map(i=>[i,rect(get(i))])),parseErrors:document.querySelectorAll('.katex-error').length,theme:document.documentElement.dataset.theme,overflow:document.documentElement.scrollWidth-innerWidth};
 },file);
}
async function run(host,width,height,theme){
 const file=host==='file',row={id,host,width,height,theme,images:[],errors:[],externals:[],status:'NOT_VERIFIED'};
 report.rows.push(row);const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
 let p;
 try{
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==origin)){row.externals.push(u.origin);return r.abort();}return r.continue();});
  p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));
  await p.addInitScript(()=>{window.__pfClosureTrusted=[];document.addEventListener('click',e=>{
   if(e.isTrusted)window.__pfClosureTrusted.push({id:e.target?.closest?.('[data-testid]')?.getAttribute('data-testid')??null,text:e.target?.closest?.('button')?.innerText??''});
  },true);});
  const url=file?pathToFileURL(html).href:origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(preset);
  await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
  const cv=p.getByTestId(file?'sf-canvas':'simulation-canvas');await cv.waitFor({state:'visible'});await quiet(p);
  if(file){
   assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
   const sel=id.startsWith('N02')?'sf-f04-presets':id==='S04'?'sf-f07-presets':id==='N03'?'sf-f05-presets':null;
   if(sel){const l=p.getByTestId(sel);if(await l.count())assert.equal(await l.inputValue(),preset);}
   else{
    const l=p.getByTestId('sf-preset-list').locator('button[aria-pressed=true]');if(await l.count())assert.equal(await l.getAttribute('data-preset-id'),preset);
   }
  }else{
   assert.equal(await p.getByTestId('app-shell').getAttribute('data-model-id'),model);
   const sel=p.getByTestId('preset-select');
   if(await sel.count())assert.equal(await sel.inputValue(),preset);
   assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname))).includes(entry));
  }
  if(theme==='projector'){
   if(file)await p.getByRole('button',{name:'黑板深蓝'}).click();
   else{const tools=p.getByTestId('btn-tools-menu');await tools.click();await p.getByTestId('btn-theme').click();
        if(await p.getByTestId('tools-menu').isVisible())await tools.click();}
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  }
  await quiet(p);row.state=await state(cv,p,file);row.paint=await paint(cv);row.geometry=await geometry(p,file);
  assert.ok(row.paint&&row.paint.width>=290&&row.paint.height>=130&&row.paint.colors>=9&&row.paint.nonzero>=100);
  assert.equal(row.geometry.parseErrors,0);assert.equal(row.geometry.theme,theme);
  const g=row.geometry.entities,fileKey=file?'sf-canvas':'simulation-canvas';assert.ok(g[fileKey]?.fit);
  await shot(p,row,'workbench');
  if(!file&&width>=1024){
    await p.getByTestId('btn-fullscreen-speech').click();
    await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});await quiet(p);
    row.fullscreen=await geometry(p,false);row.fullscreenPaint=await paint(cv);
    assert.equal(row.fullscreen.parseErrors,0);
    assert.ok(row.fullscreen.entities['simulation-canvas']?.fit&&row.fullscreen.entities['btn-exit-fullscreen-speech']?.hit);
    assert.ok(row.fullscreenPaint?.colors>=9);
    assert.deepEqual(await state(cv,p,file),row.state);
    await shot(p,row,'fullscreen');await p.getByTestId('btn-exit-fullscreen-speech').click();await quiet(p);
  }
  assert.deepEqual(await state(cv,p,file),row.state);
  row.trustedUi=await p.evaluate(()=>window.__pfClosureTrusted);
  assert.deepEqual(row.trustedUi.filter(e=>/play|step|preset|scalar/.test(e.id??'')),[]);
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.externals,[]);
  row.status='PASS_SCOPED_STATIC_VISUAL_NATIVE_SHELL';
 }catch(e){row.issue=String(e.stack??e);if(p)await shot(p,row,'failure').catch(()=>{});}
 finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
}
try{
 for(const [width,height,theme] of smallProfiles)for(const host of ['web','file'])await run(host,width,height,theme);
 assert.equal(report.rows.length,8);
 for(const r of report.rows)console.log('P02 VISUAL',r.host,r.width,r.height,r.theme,r.status,r.issue??'');
 assert.ok(report.rows.every(r=>r.status.startsWith('PASS')),'one or more visual/shell rows are still open');
}finally{await browser.close();await new Promise(r=>server.close(r));}
