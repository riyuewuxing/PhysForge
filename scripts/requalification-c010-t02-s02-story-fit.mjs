import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product=process.env.PHYSFORGE_PRODUCT_SHA,root='apps/web/dist',git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD'),hash=b=>createHash('sha256').update(b).digest('hex');
assert.ok(product);assert.equal(product,source);assert.equal(git('merge-base',product,source),product);assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>p.startsWith('docs/')||p==='CHAT_SESSION_HANDOFF.md'||p==='apps/singlefile-exporter/src/SingleFileApp.tsx'||p.startsWith('scripts/requalification-c010-t01-s02-')||p.startsWith('.github/workflows/v4-c010-t01-s02-')));
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});assert.equal(build.source,product);assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const cfgs={compact:{width:1024,height:571,dpr:1},desktop:{width:1920,height:1080,dpr:1},uhd:{width:3840,height:2160,dpr:1},phone:{width:390,height:844,dpr:2},projector:{width:1920,height:1080,dpr:1,projector:true}};
const key=process.argv[2],cfg=cfgs[key];assert.ok(cfg);const out=path.resolve('artifacts/c010-t02-s02-story-fit',key);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,environment:key,cfg,rows:[],errors:[],external:[],scope:'Actual authored S02 Story beat navigation, painted-state physics, 2D/3D lifecycle and layout diagnostics; not strict signoff'};let browser,server,context;
const deckCases={
's02-particle-devices':[
 {device:'velocity-selector',label:'正交电磁场选速',flat:true,check:s=>near(s.selectedSpeed,2e5)},
 {device:'mass-spectrometer',label:'质谱仪：同速不同荷质比',flat:true,check:s=>near(s.spectrometerRadiusM,1.67262192369e-27*2e5/(1.602176634e-19*.5))},
 {device:'mass-spectrometer',label:'改变粒子质量',flat:true,check:s=>near(s.spectrometerRadiusM,3.34524384738e-27*2e5/(1.602176634e-19*.5))},
 {device:'cyclotron',label:'回旋加速器的能量上限',flat:false,check:s=>{assert.ok(Number(s.cyclotronGaps)>0);near(Number(s.cyclotronEnergy),Number(s.cyclotronGaps)*1.602176634e-19*25000)}},
 {device:'cyclotron',label:'相对论失谐对照',flat:true,check:s=>{assert.ok(s.cyclotronEnergyJ>0);near(s.cyclotronMaxEnergyJ/1.602176634e-13,3.86433944,1e-5)}}
],
's02-field-sensors':[
 {device:'hall-sensor',label:'霍尔电压的符号',flat:true,check:s=>near(s.hallVoltageMv,-3*.8*1000/(2e24*1.602176634e-19*.0005))},
 {device:'hall-sensor',label:'电子与空穴对照',flat:true,check:s=>near(s.hallVoltageMv,3*.8*1000/(2e24*1.602176634e-19*.0005))},
 {device:'mhd-generator',label:'磁流体发电与外负载',flat:true,check:s=>{near(s.mhdOutputWatt,256000);near(s.mhdTerminalVoltageV,320);near(s.mhdLoadCurrentA,800)}},
 {device:'mhd-generator',label:'负载匹配',flat:true,check:s=>{near(s.mhdOutputWatt,288000);near(s.mhdTerminalVoltageV,480);near(s.mhdLoadCurrentA,600)}},
 {device:'em-flowmeter',label:'电磁流量计',flat:true,check:s=>{near(s.flowVoltageMv,20000);near(s.flowRateM3ps,Math.PI)}}
]};
function near(a,b,tol=1e-7){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(Math.abs(b),1e-30)*tol,JSON.stringify({a,b,tol}))}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
async function save(page,row,name){await settle(page);const file=name+'.png';row.file=file;row.sha256=hash(await page.screenshot({path:path.join(out,file),animations:'disabled'}))}
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();server=site.server;const origin=site.origin;
 context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},deviceScaleFactor:cfg.dpr,locale:'zh-CN',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.external.push(q.url())});
 await page.goto(origin+'/PhysForge/?model=stse-em-devices-suite&preset=velocity-selector-spectrometer',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='stse-em-devices-suite');
 if(cfg.projector&&await page.locator('html').getAttribute('data-theme')!=='projector'){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click()}
 await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();
 const sel=page.getByTestId('story-deck-select'),hud=page.getByTestId('story-hud');await hud.waitFor();const opts=await sel.locator('option').evaluateAll(es=>es.map(e=>e.value));assert.deepEqual(opts,Object.keys(deckCases));
 for(const [deck,cases] of Object.entries(deckCases)){
  await sel.selectOption(deck);await page.waitForFunction(d=>document.querySelector('[data-testid=story-deck-select]')?.value===d,deck);
  const buttons=hud.getByRole('button',{name:/第 \d+ 镜：/});await buttons.nth(cases.length-1).waitFor({state:'visible',timeout:15000});assert.equal(await buttons.count(),cases.length);
  for(let i=0;i<cases.length;i++){
   const c=cases[i],row={deck,beat:i+1,device:c.device,expectedFlat:c.flat,status:'OPEN'};report.rows.push(row);
   try{
    const btn=buttons.nth(i);assert.ok((await btn.getAttribute('aria-label')).includes(c.label));await btn.click();
    await page.waitForFunction(({i,n})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n,{i,n:cases.length});
    if(c.flat){await page.getByTestId('three-stage-container').waitFor({state:'detached',timeout:15000});await page.waitForFunction(d=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.deviceRendered??'null')?.device===d,c.device)}
    else {await page.getByTestId('three-stage-container').waitFor({state:'visible',timeout:15000});await page.waitForFunction(()=>{const s=document.querySelector('[data-testid=three-stage-container]');return Number(s?.dataset.morphT)===0&&Number(s?.dataset.cyclotronGaps)>0})}
    const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');if(await play.getAttribute('aria-label')==='暂停')await play.click();
    await page.waitForFunction(flat=>{const el=document.querySelector(flat?'[data-testid=simulation-canvas]':'[data-testid=three-stage-container]');const f=JSON.parse(el?.dataset[flat?'deviceFraming':'s02SpatialBounds']??'null');return f?.automatic&&(!f.animating)&&(!flat||(f.lane&&f.lane.right-f.lane.left>=150&&f.lane.bottom-f.lane.top>=110&&f.bounds.left>=f.lane.left-1&&f.bounds.right<=f.lane.right+1&&f.bounds.top>=f.lane.top-1&&f.bounds.bottom<=f.lane.bottom+1))},c.flat,{timeout:10000});
    await settle(page);const state=await (c.flat?page.getByTestId('simulation-canvas').evaluate(el=>JSON.parse(el.dataset.deviceRendered)):page.getByTestId('three-stage-container').evaluate(el=>({...el.dataset})));c.check(state);row.state=state;
    const getState=()=>c.flat?page.getByTestId('simulation-canvas').evaluate(el=>JSON.parse(el.dataset.deviceRendered)):page.getByTestId('three-stage-container').evaluate(el=>({...el.dataset}));
    await page.waitForTimeout(150);const after=await getState();if(c.flat)assert.deepEqual(after,state,'actual painted state advanced after pause');else assert.equal(after.cyclotronTime,state.cyclotronTime);
    row.caption=await page.getByTestId('story-caption').textContent();assert.ok(row.caption?.trim());row.layout=await page.evaluate(()=>{
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
      const masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','s02-spatial-readout'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');return e?[{id,...rect(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight}]:[]});
      const c=document.querySelector('[data-testid=simulation-canvas]'),f=JSON.parse(c?.dataset.deviceFraming??'null'),b=c?.getBoundingClientRect();let body=null;
      if(f&&b)body={left:b.left+f.bounds.left*b.width/f.width,right:b.left+f.bounds.right*b.width/f.width,top:b.top+f.bounds.top*b.height/f.height,bottom:b.top+f.bounds.bottom*b.height/f.height};
      const spatial=document.querySelector('[data-testid=three-stage-container]'),sf=JSON.parse(spatial?.dataset.s02SpatialBounds??'null'),sr=spatial?.getBoundingClientRect();
      if(!body&&sf&&sr){const q=sf.bounds;body={left:sr.left+q.left*sr.width/sf.width,right:sr.left+q.right*sr.width/sf.width,top:sr.top+q.top*sr.height/sf.height,bottom:sr.top+q.bottom*sr.height/sf.height}}
      const disjoint=(a,b)=>a.right<=b.left+1||a.left>=b.right-1||a.bottom<=b.top+1||a.top>=b.bottom-1;
      const labels=[...document.querySelectorAll('[data-device-label]')].map(e=>({text:e.dataset.deviceLabel,...rect(e)})).filter(x=>x.width>0&&x.height>0);
      return {width:innerWidth,height:innerHeight,masks,framing:f,spatial:sf,body,bodyMaskIntersections:body?masks.filter(m=>!disjoint(body,m)).map(m=>m.id):[],labels,labelMaskIntersections:labels.flatMap(l=>masks.filter(m=>!disjoint(l,m)).map(m=>[l.text,m.id]))};
    });
    await save(page,row,deck+'-'+(i+1));
    assert.ok(row.layout.masks.some(m=>m.id==='fullscreen-formula'));assert.ok(row.layout.body,'missing actual projected apparatus');
    assert.ok(c.flat?row.layout.framing?.automatic:row.layout.spatial?.automatic&&row.layout.spatial.bounds.visible,'missing automatic camera evidence');
    const q=row.layout.body;assert.ok(q.left>=-1&&q.top>=-1&&q.right<=cfg.width+1&&q.bottom<=cfg.height+1,'apparatus clipped '+JSON.stringify(q));
    assert.deepEqual(row.layout.bodyMaskIntersections,[],'apparatus intersects actual UI');assert.deepEqual(row.layout.labelMaskIntersections,[],'spatial label intersects UI');
    if(c.flat){
      const f=row.layout.framing,l=f.lane,q=f.bounds;
      assert.ok(l.right-l.left>=150&&l.bottom-l.top>=110,'invalid measured lane '+JSON.stringify(l));
      assert.ok(q.left>=l.left-1&&q.right<=l.right+1&&q.top>=l.top-1&&q.bottom<=l.bottom+1,'device outside measured lane');
      assert.ok(f.readout&&f.readout.right-f.readout.left>=150,'numerical readout has no real horizontal lane');
    }
    const formula=page.getByTestId('fullscreen-formula');
    const scroll=await formula.evaluate(e=>({height:e.clientHeight,content:e.scrollHeight,top:e.scrollTop,width:e.clientWidth,scrollWidth:e.scrollWidth}));
    assert.ok(scroll.scrollWidth<=scroll.width+1,'horizontal formula overflow');
    if(scroll.content>scroll.height+1){
      await formula.hover();await page.mouse.wheel(0,Math.ceil(scroll.content));
      await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=fullscreen-formula]');return e&&e.scrollTop>=e.scrollHeight-e.clientHeight-3},null,{timeout:5000});
      const tail=deck+'-'+(i+1)+'-formula-tail.png';row.formulaScroll={...scroll,tail,tailSha256:hash(await page.screenshot({path:path.join(out,tail),animations:'disabled'})),actualTop:await formula.evaluate(e=>e.scrollTop)};
      const afterScroll=await getState();if(c.flat)assert.deepEqual(afterScroll,state,'formula scroll changed physical state');else assert.equal(afterScroll.cyclotronTime,state.cyclotronTime);
      await page.mouse.wheel(0,-Math.ceil(scroll.content));await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-formula]')?.scrollTop<=1);
    }
    row.status='SCOPED_PASS';
   }catch(e){row.status='FAIL';row.error=e.stack??String(e);try{await save(page,row,deck+'-'+(i+1)+'-failure')}catch{}}
   fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
  }
  await page.getByTestId('btn-story-prev').click();await page.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='4/5');await page.getByTestId('btn-story-next').click();await page.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='5/5');
 }
 await page.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'detached'});await page.getByTestId('btn-exit-fullscreen-speech').click();report.navigation=true;
 report.status=report.rows.length===10&&report.rows.every(x=>x.status==='SCOPED_PASS')&&!report.errors.length&&!report.external.length?'SCOPED_PASS_NOT_STRICT':'HOLD';
}catch(e){report.status='HOLD';report.errors.push(e.stack??String(e))}
finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,errors:report.errors,rows:report.rows.map(r=>({deck:r.deck,beat:r.beat,status:r.status,error:r.error,bodyMaskIntersections:r.layout?.bodyMaskIntersections,labelMaskIntersections:r.layout?.labelMaskIntersections}))}));if(report.status!=='SCOPED_PASS_NOT_STRICT')process.exitCode=1}
