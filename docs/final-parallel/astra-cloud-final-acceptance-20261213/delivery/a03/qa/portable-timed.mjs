// MIT. Browser files from the shipping ZIP; no http fallback or application imports.
// This is a secondary portability pass, not the independent numerical or signed gate.
import { firefox,webkit,chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const {PF_BROWSER:engine,PF_UI_PRODUCT:product,PF_ART_SOURCE:source,GITHUB_SHA:runner,PF_LANE:lane}=process.env;
const sha=b=>createHash('sha256').update(b).digest('hex');
const expected=JSON.parse(fs.readFileSync(new URL('./shards.json',import.meta.url)));
assert.match(lane,/^native-[0-3]$/);
const root='bound/',bundle=root+'native/',manifest=JSON.parse(fs.readFileSync(bundle+'native.json'));
assert.equal(manifest.source,source);assert.equal(manifest.product,product);
assert.deepEqual(manifest.rows.map(x=>x.model+'/'+x.preset).sort(),expected[lane].sort());
const page=fs.readFileSync('finder/evidence/START.html');
assert.equal(sha(page),'34e920c7a5075d6ee73ac962d232093671332837d55d8bfa97c05d237fdc5313');
fs.writeFileSync(root+'START.html',page,{flag:'wx'});
const index=pathToFileURL(path.resolve(root+'START.html')).href;
const hot=['em-induction-double-rod/single-rod-battery-drive','builder-circuit-mna/divider-lamp-measurement','builder-optics-ray/tir-water-air','em-3d-magnetic-fields/finite-solenoid-3d','builder-mechanics-lab/newtons-cradle-chain','em-induction-double-rod/single-rod-capacitor'];
const browser=await ({firefox,webkit,chromium})[engine].launch(engine==='chromium'?{headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{headless:true});
const size=engine==='webkit'?{viewport:{width:1024,height:768},hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1366,height:768},deviceScaleFactor:1};
const report={source,product,runner,lane,engine,version:browser.version(),size,offline:true,guide:sha(page),rows:[]};
const save=()=>fs.writeFileSync('evidence/portable.json',JSON.stringify(report,null,2)+'\n');
const seen=new Set();
try{
 for(const row of [...manifest.rows.slice(0,1),...manifest.rows.slice(0,1),...manifest.rows]){
   const id=row.model+'/'+row.preset;assert.equal(row.file,id+'.html');assert.match(id,/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/);
   const raw=fs.readFileSync(bundle+row.file);assert.equal(sha(raw),row.sha256);
   const r={id,bytes:raw.length,sha256:sha(raw),errors:[],external:[],ok:false};report.rows.push(r);
   const ctx=await browser.newContext({...size,locale:'zh-CN',serviceWorkers:'block',offline:true});
   const p=await ctx.newPage();p.setDefaultTimeout(6200);p.setDefaultNavigationTimeout(16100);
   p.on('request',req=>{if(/^https?:|^wss?:/.test(req.url()))r.external.push('unexpected remote request')});
   p.on('pageerror',e=>r.errors.push(e.message.slice(0,180)));
   const photo=async n=>{let file=String(report.rows.length).padStart(2,'0')+'-'+n+'.png';let b=await p.screenshot({path:'evidence/'+file,timeout:9000});(r.images??=[]).push([file,sha(b)])};
   const settle=()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(()=>f(true))))));
   try{
    await p.goto(index);assert.equal(await p.locator('a[href^="native/"]').count(),225);
    if(id===hot[0])await p.locator('#search').fill('单杆 反电动势');
    const entry=p.locator('a[href="native/'+row.file+'"]');await entry.scrollIntoViewIfNeeded();
    const start=Date.now();if(engine==='webkit')await entry.tap();else await entry.click();r.inputMs=Date.now()-start;
    const shell=p.getByTestId('singlefile-shell');await shell.waitFor();r.untilVisibleMs=Date.now()-start;r.shellWaitMs=r.untilVisibleMs-r.inputMs;
    assert.equal(p.url(),pathToFileURL(path.resolve(bundle+row.file)).href);
    assert.equal(await shell.getAttribute('data-model-id'),row.model);
    await p.waitForFunction(k=>document.querySelector('[data-testid="singlefile-shell"]')?.dataset.activePreset===k,row.preset);
    await p.getByTestId('sf-canvas').waitFor();await settle();r.sceneMs=Date.now()-start;
    r.view=await p.evaluate(()=>{
      const c=document.querySelector('[data-testid="sf-canvas"]'),d=c.getBoundingClientRect(),ctx=c.getContext('2d');
      const s=document.createElement('canvas');s.width=96;s.height=54;
      const g=s.getContext('2d');g.drawImage(c,0,0,s.width,s.height);
      const pixels=new Uint32Array(g.getImageData(0,0,s.width,s.height).data.buffer);
      return {bounds:[d.x,d.y,d.width,d.height],colors:new Set(pixels).size,protocol:location.protocol,online:navigator.onLine,wide:document.documentElement.scrollWidth-innerWidth,ink:c.toDataURL().length};
    });
    assert.equal(r.view.protocol,'file:');
    if(row.model==='builder-circuit-mna'){
      assert.ok(!raw.includes(Buffer.from('꜀')));
      if(row.preset==='rc-charging-curve'||row.preset==='rc-discharging-curve'){
        const section=p.getByTestId('sf-b2-rc-readouts');await section.scrollIntoViewIfNeeded();
        r.labels=await section.innerText();assert.ok(r.labels.includes('电容电压 U_C')&&r.labels.includes('电容电流 I_C'));
        await photo('rc');
      }
    }assert.ok(!r.view.online,'specific browser offline signal unavailable');
    assert.ok(r.view.bounds[2]>230&&r.view.bounds[3]>140&&r.view.colors>3&&r.view.ink>5000&&r.view.wide<=1);
    if(hot.includes(id)||!seen.has(row.model))await photo('ready');seen.add(row.model);
    if(hot.includes(id)){
      const presenter=p.getByTestId('sf-presentation');
      if(id===hot[0]){
       const clock=p.getByTestId('sf-summary-clock');
       r.t0=Number(await clock.getAttribute('data-sample-time'));assert.equal(r.t0,0);
       const step=p.getByRole('button',{name:'单步',exact:true});
       if(engine==='webkit')await step.tap();else await step.click();await settle();
       r.t1=Number(await clock.getAttribute('data-sample-time'));assert.ok(r.t1>0);
       await p.getByRole('button',{name:'复位',exact:true}).click();await settle();assert.equal(Number(await clock.getAttribute('data-sample-time')),0);
      }
      await presenter.click();await settle();await photo('show');await presenter.click();await settle();
      await p.reload();await shell.waitFor();await p.getByTestId('sf-canvas').waitFor();assert.equal(await shell.getAttribute('data-active-preset'),row.preset);
      r.reload=true;
    }
    assert.deepEqual(r.external,[]);assert.deepEqual(r.errors,[]);r.ok=true;
   } catch(e){r.detail=String(e.stack||e).slice(0,840);await photo('failure').catch(()=>{});}
   finally{save();await ctx.close();console.log(JSON.stringify([id,r.ok,r.detail?.slice(0,155),r.errors,r.view]));}
   if(report.rows.length===3&&report.rows.every(x=>!x.ok))throw Error('same startup gate failed three times');
 }
}finally{save();await browser.close()}
assert.equal(report.rows.length,expected[lane].length+2);assert.equal(report.rows.filter(r=>r.id===hot[1]).length,3);assert.ok(report.rows.every(r=>r.ok));
