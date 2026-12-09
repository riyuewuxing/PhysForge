// Diagnostic only: record actual 2D canvas draw text geometry; no product monkey patch.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA,entry=process.env.PF_SHELL_EXPECTED_ENTRY,product=process.env.PF_UI_PRODUCT;
assert.ok(source&&entry&&product);
const inventory=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json')).keys;
assert.equal(inventory.length,256);
const targets=['builder-custom-ode-lab','comp-chaos-normal-coriolis','stse-gravity-assist-rendezvous','modern-rutherford-bohr','exp-mechanics-error-lab','mech-projectile-coupling','builder-optics-ray','builder-circuit-mna'];
const cases=targets.map(model=>{const k=inventory.find(k=>k.model===model);assert.ok(k);return k;}).flatMap(k=>[[1024,571],[1733,864],[3840,2160]].map(([width,height])=>({...k,width,height})));
const out=path.resolve('artifacts/ui-s02-canvas-text-scale');fs.mkdirSync(out,{recursive:true});
const report={source,entry,product,scope:'DIAGNOSTIC_ACTUAL_2D_CANVAS_TEXT_DRAW_BOUNDS_NOT_VISUAL_SIGNOFF',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{for(const c of cases){
 const row={...c,issues:[],errors:[],external:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(()=>{
   const records=new Map();window.__pfTextRecords=records;
   const proto=CanvasRenderingContext2D.prototype;
   // Observational wrappers preserve all original draw arguments and return values.
   const capture=(method,orig)=>function(...args){
    if(this.canvas?.getAttribute?.('data-testid')==='simulation-canvas'&&document.querySelector('[data-testid=fullscreen-controls]')?.getBoundingClientRect().width>0){
     const [text,x,y,maxWidth]=args,s=String(text),m=this.measureText(s),t=this.getTransform(),rect=this.canvas.getBoundingClientRect(),sx=rect.width/this.canvas.width,sy=rect.height/this.canvas.height;
     const points=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:(t.a*a+t.c*b+t.e)*sx+rect.left,y:(t.b*a+t.d*b+t.f)*sy+rect.top}));
     const fontPx=Number(this.font.match(/([0-9.]+)px/)?.[1]??0);
     const record={text:s.slice(0,180),method,font:this.font,fontPx:fontPx*Math.hypot(t.c*sx,t.d*sy),anchor:[(t.a*x+t.c*y+t.e)*sx+rect.left,(t.b*x+t.d*y+t.f)*sy+rect.top],box:{left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))},maxWidth:maxWidth??null,align:this.textAlign,baseline:this.textBaseline};
     if(records.size<3000&&record.fontPx>0)records.set(JSON.stringify([method,s,record.anchor.map(Math.round),record.font]),record);
    }
    return orig.apply(this,args);
   };
   proto.fillText=capture('fillText',proto.fillText);proto.strokeText=capture('strokeText',proto.strokeText);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(18000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
  await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(c.model)+'&preset='+encodeURIComponent(c.preset),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,c.model);
  if(!await p.getByTestId('preset-select').isVisible()){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();}
  await selectPreset(p,c.preset,true);assert.equal(await p.getByTestId('preset-select').inputValue(),c.preset);
  const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));assert.equal(new URL(actual).pathname,entry);
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');}
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
  await p.evaluate(()=>window.__pfTextRecords.clear());
  await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
  await p.waitForFunction(()=>window.__pfTextRecords.size>0);
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  row.measurement=await p.evaluate(()=>{
   const canvas=document.querySelector('[data-testid=simulation-canvas]'),r=canvas.getBoundingClientRect();
   const texts=[...window.__pfTextRecords.values()].filter(t=>t.anchor[0]>=r.left&&t.anchor[0]<=r.right&&t.anchor[1]>=r.top&&t.anchor[1]<=r.bottom);
   return {canvas:{width:r.width,height:r.height,backingWidth:canvas.width,backingHeight:canvas.height},texts,distinctFontPx:[...new Set(texts.map(t=>Number(t.fontPx.toFixed(2))))].sort((a,b)=>a-b)};
  });
  assert.ok(row.measurement.texts.length,'no observed stage canvas text');
  const file=[c.model,c.preset,c.width+'x'+c.height].join('--')+'.png',png=await p.screenshot({path:path.join(out,file)});row.screenshot={file,sha256:sha(png)};
 }catch(e){row.errors.push(e.message);}finally{await ctx.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(c.model,c.width,row.measurement?.distinctFontPx,row.errors);
}}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==cases.length||report.rows.some(r=>r.errors.length||r.external.length||!r.measurement?.texts.length)?'FAIL':'OBSERVED_NOT_SIGNED';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
