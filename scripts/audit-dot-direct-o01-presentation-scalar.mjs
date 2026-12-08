import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const MODEL='optics-wave-interference',PRESET='grating-rational-missing',OUT='artifacts/dot-direct-o01-presentation-scalar';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.direct.o01.presentation-scalar.v1',source,scope:'One O01 static grating, actual in-app Web presentation and directly reachable native scalar at representative compact and large CSS sizes. No new optics edits, no hardware.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});const {origin,server}=await startDistServer(),browser=await launchBrowser();
for(const v of [{width:1280,height:720},{width:1920,height:1080},{width:3840,height:2160}]){
 let p,ctx;const row={viewport:v,status:'HOLD',shots:[],errors:[]};report.rows.push(row);
 try{
  ctx=await browser.newContext({viewport:v,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await ctx.route('**/*',q=>{const u=new URL(q.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin){row.errors.push(u.href);return q.abort();}return q.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));
  const u=new URL(origin);u.searchParams.set('model',MODEL);await p.goto(u.href,{waitUntil:'networkidle'});
  const shell=p.getByTestId('app-shell');
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);await selectPreset(p,PRESET,true);
  const canvas=p.getByTestId('simulation-canvas');
  const read=()=>canvas.evaluate(el=>JSON.parse(el.dataset.waveOpticsRendered||'null'));
  const before=await read();assert.equal(before.mode,'single-slit-grating');assert.equal(before.outerTime,0);
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
  assert.equal(await shell.getAttribute('data-app-mode'),'stage');assert.deepEqual(await read(),before);
  const group=p.getByTestId('direct-scalar-o01-grating-inputs');await group.waitFor({state:'visible'});
  const hit=await group.evaluate(el=>{
   const q=el.getBoundingClientRect();const top=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
   const chrome=['fullscreen-title','fullscreen-controls','fullscreen-formula'].map(id=>{const n=document.querySelector('[data-testid='+id+']');return n?{id,...n.getBoundingClientRect().toJSON()}:null;}).filter(Boolean);
   return {rect:q.toJSON(),reachable:top===el||el.contains(top),top:top?.getAttribute('data-testid')||null,chrome,
    frame:[innerWidth,innerHeight],dpr:devicePixelRatio};
  });
  row.hit=hit;assert.deepEqual(hit.frame,[v.width,v.height]);assert.ok(hit.reachable,'actual point is obscured');
  assert.ok(hit.rect.width>=60&&hit.rect.height>=24&&hit.rect.left>=0&&hit.rect.top>=0&&hit.rect.right<=v.width&&hit.rect.bottom<=v.height);
  for(const k of ['fullscreen-title','fullscreen-controls']){const q=hit.chrome.find(y=>y.id===k);assert.ok(q&&q.left>=0&&q.top>=0&&q.right<=v.width&&q.bottom<=v.height,k+' must remain visible');}
  const shot=async k=>{const file=path.join(OUT,v.width+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(buf)});};
  await shot('real-stage');
  await group.click();const editor=p.getByTestId('direct-scalar-value-wavelengthNm');await editor.waitFor({state:'visible'});
  assert.equal(Number(await editor.inputValue()),500,'actual local editor stock wavelength');
  const editorRect=await editor.boundingBox();assert.ok(editorRect&&editorRect.width>0&&editorRect.height>0&&editorRect.x>=0&&editorRect.y>=0&&editorRect.x+editorRect.width<=v.width&&editorRect.y+editorRect.height<=v.height,'actual numeric field must stay usable in stage');
  row.editorRect=editorRect;await shot('actual-editor');await group.click();
  await p.getByTestId('btn-exit-fullscreen-speech').click();await p.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
  assert.equal(await shell.getAttribute('data-app-mode'),'studio');assert.deepEqual(await read(),before);assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_O01_PRESENTATION_SCALAR';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,v.width+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(buf)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));report.status=report.rows.length===3&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_O01_PRESENTATION_SCALAR':'HOLD';
const raw=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),raw);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);if(report.status==='HOLD')process.exitCode=1;
