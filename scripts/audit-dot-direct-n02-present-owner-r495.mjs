import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='modern-rutherford-bohr',preset='bohr-balmer-ensemble-vs-single';
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-n02-bohr-present-owner'),html=path.join(out,preset+'.html');
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source,model,preset,scope:'Static Bohr teaching spectrum only. Same input physics under real presentation changes, plus actual probe-geometry visibility and native active touch cancellation. No Rutherford, trajectory/radiation source or real apparatus.',status:'HOLD',rows:[]};
const ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-1800));
const raw=fs.readFileSync(html);report.html={file:path.basename(html),bytes:raw.length,sha256:sha(raw)};
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const [width,height] of [[1024,768],[1280,720],[1920,1080],[3840,2160],[1440,900]])for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',gate=width===1440?'owner-active-cancel':'presentation';
  const row={host,width,height,gate,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const cv=p.getByTestId(id),viewKey=offline?'atomicDirectViewport':'atomicView',
   read=()=>cv.evaluate((e,v)=>({s:JSON.parse(e.dataset.atomicRendered||'null'),v:JSON.parse(e.dataset[v]||'null'),r:e.getBoundingClientRect().toJSON()}),viewKey);
  const point=({r,v,s})=>{const ppm=Math.min(v.width,v.height)*.24*v.scale,x=.43+(s.probeEnergyEv-5)/10*1.72;
    return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY+3.55*ppm)*r.height/v.height};};
  const snap=async tag=>{const file=host+'-'+width+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});};
  const wait=()=>p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  const probeReach=async (pt,expected=true)=>{
   assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt),id,'true probe locus stays on visible, unobscured canvas');
   await p.mouse.move(pt.x,pt.y);await p.waitForFunction(({id,expected})=>(getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer')===expected,{id,expected},{timeout:4500});
  };
  try{
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
   await p.waitForFunction(({id,view})=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.atomicRendered||'null');return s?.mode==='bohr'&&s?.populationMode==='ensemble'&&s.outerTime===0&&!!c.dataset[view];},{id,view:viewKey});
   const start=await read();
   const state=s=>Object.fromEntries(['mode','outerTime','probeEnergyEv','excitedLevelN','populationMode','probeKind','bohrLinesCount','totalCombinationLines'].map(k=>[k,s[k]]));
   if(gate==='presentation'){
    const big=offline?p.getByRole('button',{name:'大屏模式',exact:true}):p.getByTestId('btn-fullscreen-speech');await big.click();
    if(offline)await p.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    else await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
    await wait();
    const live=await read();assert.deepEqual(state(live.s),state(start.s));
    const pt=point(live);await probeReach(pt);row.geometry={point:pt,viewport:live.v};
    for(const group of ['n02-bohr-emission','n02-bohr-probe-kind']){
     const trigger='direct-scalar-'+group,c=p.getByTestId(trigger);await c.waitFor({state:'visible'});const r=await c.boundingBox();
     assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1);
     assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:r.x+r.width/2,y:r.y+r.height/2}),trigger);
    }
    await snap('actual-presentation-inputs');
    if(offline){await big.click();await p.waitForFunction(()=>!document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));}
    else {await p.getByTestId('btn-exit-fullscreen-speech').click();await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');}
    assert.deepEqual(state((await read()).s),state(start.s));
   }else{
    if(!offline&&!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
     await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();
    }
    const toggle=offline?p.getByTestId('sf-layer-main'):p.getByRole('checkbox',{name:'真实轨迹 / 能级与光谱',exact:true});
    if(!await toggle.isVisible().catch(()=>false)){
     if(offline)await p.getByTestId('sf-toggle-parameters').click();
     else await p.getByText('更多参数与图层',{exact:false}).first().click();
    }
    const fresh=await read();assert.deepEqual(state(fresh.s),state(start.s));
    await probeReach(point(fresh));
    await toggle.uncheck();await wait();const masked=await read();
    await probeReach(point(masked),false);assert.deepEqual(state(masked.s),state(start.s));await snap('actual-layer-off');
    await toggle.check();await wait();const at=point(await read());await probeReach(at);
    await p.evaluate(()=>{window.__n02Active=[];for(const type of ['pointerdown','gotpointercapture','pointercancel','lostpointercapture'])document.addEventListener(type,e=>window.__n02Active.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),pid:e.pointerId,kind:e.pointerType}),true);});
    const dev=await ctx.newCDPSession(p);await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:1}]});
    await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:at.x,y:at.y+4,id:1}]});
    await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    row.events=await p.evaluate(()=>window.__n02Active);const down=row.events.find(e=>e.type==='pointerdown'&&e.trust&&e.id===id&&e.kind==='touch');assert.ok(down);
    for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(row.events.some(e=>e.type===type&&e.trust&&e.pid===down.pid),type+' confirms actual active probe');
    assert.deepEqual(state((await read()).s),state(start.s));await snap('native-probe-cancel');
   }
   assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===10&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report.rows.map(a=>[a.host,a.gate,a.width,a.status,a.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
