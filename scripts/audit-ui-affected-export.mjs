// Native export preview and download UI gate, not physics or all-preset export signoff.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,entry=process.env.PF_SHELL_EXPECTED_ENTRY,product=process.env.PF_UI_PRODUCT;
const shard=Number(process.env.PF_UI_EXPORT_SHARD??0);
assert.ok(source&&entry&&product&&[0,1,2].includes(shard));
const keys=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys;
const reps=[...new Set(keys.map(k=>k.model))].map(model=>keys.find(k=>k.model===model));
assert.equal(reps.length,42);assert.ok(!reps.some(k=>k.model==='stse-em-launch-regen-brake'));
const affected=['builder-custom-ode-lab','modern-rutherford-bohr','comp-chaos-normal-coriolis','stse-gravity-assist-rendezvous','exp-mechanics-error-lab'];
const all=keys.filter(k=>affected.includes(k.model));
assert.equal(all.length,17);
const chosen=all.filter((_,i)=>i%3===shard);
const flags=new Set(affected);
const cases=chosen.flatMap(k=>[[1024,571,'chalkboard'],[1733,864,'projector'],[3840,2160,'chalkboard'],[390,844,'projector']].map(([width,height,theme])=>({...k,width,height,theme})));
const out=path.resolve('artifacts/ui-affected-export-'+shard);fs.mkdirSync(out,{recursive:true});
const report={source,entry,product,shard,scope:'ALL_17_AFFECTED_PRESET_NATIVE_EXPORT_PREVIEW_AND_DOWNLOAD',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const c of cases){
  const row={...c,issues:[],errors:[],external:[],files:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(20000);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
   await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
   const gate=(ok,msg)=>{if(!ok)row.issues.push(msg);};
   const base=[c.model,c.preset,c.width+'x'+c.height,c.theme].join('--');
   await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(c.model)+'&preset='+encodeURIComponent(c.preset),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
   if(!await p.getByTestId('preset-select').isVisible()){
    await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-tools-parameter-panel').click();
   }
   await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,c.preset,true);
   assert.equal(await p.getByTestId('preset-select').inputValue(),c.preset);
   if(await p.locator('html').getAttribute('data-theme')!==c.theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,c.theme);}
   if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   assert.equal(new URL(actual).pathname,entry);
   if(!await p.getByTestId('btn-export-studio').isVisible())await p.getByTestId('btn-tools-menu').click();
   await p.getByTestId('btn-export-studio').click();const drawer=p.getByTestId('export-studio-drawer');
   const preview=drawer.getByTestId('svg-preview-box'),svg=preview.locator('svg').first();
   await svg.waitFor({state:'visible'});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   await preview.scrollIntoViewIfNeeded();
   row.preview=await svg.evaluate(e=>{
    const rect=n=>{const q=n.getBoundingClientRect();return {x:q.x,y:q.y,w:q.width,h:q.height};};
    const intrinsic={width:parseFloat(e.getAttribute('width')),height:parseFloat(e.getAttribute('height')),viewBox:e.getAttribute('viewBox')};
    const primitives=e.querySelectorAll('path,line,circle,ellipse,rect,polyline,polygon,text').length;
    return {root:rect(e),parent:rect(e.parentElement),box:rect(e.closest('[data-testid=svg-preview-box]')),intrinsic,primitives};
   });
   const g=row.preview,r=g.root,b=g.box,i=g.intrinsic;
   gate(r.w>20&&r.h>20&&g.primitives>0,'empty preview');
   gate(r.x>=b.x-1&&r.y>=b.y-1&&r.x+r.w<=b.x+b.w+1&&r.y+r.h<=b.y+b.h+1,'preview clipped by its own box');
   gate(i.width>0&&i.height>0&&Math.abs((r.w/r.h)/(i.width/i.height)-1)<.015,'preview distorted relative to native SVG');
   const ss=base+'--preview.png';const img=await p.screenshot({path:path.join(out,ss)});row.screenshot={file:ss,sha256:sha(img)};
   async function download(id,suffix){
    const d=p.waitForEvent('download',{timeout:40000});await drawer.getByTestId(id).click();const f=await d;
    const file=base+suffix;await f.saveAs(path.join(out,file));const bytes=fs.readFileSync(path.join(out,file));row.files.push({file,sha256:sha(bytes),bytes:bytes.length,nativeName:f.suggestedFilename()});return bytes;
   }
   const bytes=await download('btn-download-svg','.svg');
   row.native=await p.evaluate(t=>{const doc=new DOMParser().parseFromString(t,'image/svg+xml'),e=doc.documentElement;return {error:!!doc.querySelector('parsererror'),root:e.localName,width:parseFloat(e.getAttribute('width')),height:parseFloat(e.getAttribute('height')),viewBox:e.getAttribute('viewBox'),primitives:e.querySelectorAll('path,line,circle,ellipse,rect,polyline,polygon,text').length};},bytes.toString('utf8'));
   gate(!row.native.error&&row.native.root==='svg'&&row.native.primitives===g.primitives,'invalid native SVG or preview content differs');
   gate(row.native.width===i.width&&row.native.height===i.height&&row.native.viewBox===i.viewBox,'native dimensions or viewBox changed');
   if(flags.has(c.model)&&c.width===1024&&c.preset===all.find(k=>k.model===c.model).preset){
    const png=await download('btn-download-png-600','--print.png');
    const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
    row.print={width:w,height:h};
    gate(png.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&w>0&&h>0,'invalid native PNG');
    gate(Math.abs(w/h/(i.width/i.height)-1)<.015&&w>=i.width&&h>=i.height,'native PNG distorted or smaller than intrinsic drawing');
   }
   await drawer.getByRole('button',{name:'关闭导出工坊',exact:true}).click();await drawer.waitFor({state:'hidden'});
  }catch(e){row.errors.push(String(e));}finally{await ctx.close();}
  console.log(c.model,c.width,c.theme,row.issues,row.errors);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }
}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.issues.length||r.errors.length||r.external.length||!r.native)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
