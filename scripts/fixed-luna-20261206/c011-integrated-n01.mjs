import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../scripts/visual-audit.mjs';

const taskId='P03-N01';
const baseSha='453365a4279b215a0aac2802737f8b9ba1d49522';
const phase=process.env.PHASE;
assert.ok(phase==='base'||phase==='product','PHASE must be base or product');
const sourceSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const branch=process.env.GITHUB_REF_NAME||execFileSync('git',['branch','--show-current'],{encoding:'utf8'}).trim();
assert.equal(branch,'cloud/v4-c011-t02-electrical-integration');
const dist=path.resolve('apps/web/dist');
const out=path.resolve('artifacts/ui-audit/p03-n01');
fs.mkdirSync(out,{recursive:true});
const sha256=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);
  return e.isDirectory()?walk(f):[[path.relative(dist,f).replaceAll(path.sep,'/'),sha256(fs.readFileSync(f))]];
});
let baseBuild=null;
if(phase==='base'){
  const p=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
  assert.equal(p.source,baseSha);
  assert.equal(p.visibleRepo,'riyuewuxing/PhysForge');
  assert.equal(p.runId,'47538721018');
  assert.equal(p.distSha256,sha256(Buffer.from(JSON.stringify(walk(dist).filter(([name])=>name!=='t02-build-provenance.json')))));
  assert.equal(p.indexSha256,sha256(fs.readFileSync(path.join(dist,'index.html'))));
  baseBuild=p;
}
const presets=[
  'photoelectric-sodium-violet','photoelectric-red-below-cutoff','compton-molybdenum-90deg',
  'photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped',
  'compton-forward-zero','compton-backscatter','compton-short-xray'
];
const plan=[
  ...presets.map(preset=>({preset,w:1920,h:1080,dpr:1,kind:'desktop'})),
  ...['photoelectric-high-energy-stopped','photoelectric-same-frequency-bright','compton-backscatter'].map(preset=>({preset,w:3840,h:2160,dpr:1,kind:'uhd'})),
  ...['photoelectric-high-energy-stopped','compton-backscatter'].flatMap(preset=>[
    {preset,w:1024,h:571,dpr:1,kind:'compact'},
    {preset,w:390,h:844,dpr:2,kind:'phone'}
  ])
];
const initInstrumentation='(()=>{const proto=CanvasRenderingContext2D.prototype;const fill=proto.fillText,stroke=proto.stroke;const box=(ctx,text,x,y)=>{const c=ctx.canvas;if(!c||c.getAttribute("data-testid")!=="simulation-canvas")return;const r=c.getBoundingClientRect(),t=ctx.getTransform(),m=ctx.measureText(String(text));if(!c.width||!c.height)return;const sx=t.a*r.width/c.width,sy=t.d*r.height/c.height;const px=r.x+(t.a*x+t.c*y+t.e)*r.width/c.width;const py=r.y+(t.b*x+t.d*y+t.f)*r.height/c.height;const left=px-(m.actualBoundingBoxLeft||0)*sx;const right=px+(m.actualBoundingBoxRight||m.width||0)*sx;const top=py-(m.actualBoundingBoxAscent||0)*sy;const bottom=py+(m.actualBoundingBoxDescent||0)*sy;const row={text:String(text),font:ctx.font,fontPx:Number((ctx.font.match(/([0-9]+(?:\\.[0-9]+)?)px/)||[])[1]||0),x:Number(px.toFixed(3)),y:Number(py.toFixed(3)),left:Number(left.toFixed(3)),right:Number(right.toFixed(3)),top:Number(top.toFixed(3)),bottom:Number(bottom.toFixed(3)),align:ctx.textAlign,color:String(ctx.fillStyle)};const key=[row.text,row.font,row.x,row.y,row.color].join("|");const rows=window.__p03N01Ink||(window.__p03N01Ink=[]);if(!rows.some(q=>q.key===key))rows.push({...row,key});};proto.fillText=function(text,x,y,...rest){box(this,text,x,y);return fill.call(this,text,x,y,...rest);};proto.stroke=function(...args){const c=this.canvas;if(c&&c.getAttribute("data-testid")==="simulation-canvas"){const rows=window.__p03N01Stroke||(window.__p03N01Stroke=[]);const value=Number(this.lineWidth);if(Number.isFinite(value)&&!rows.includes(value))rows.push(value);}return stroke.apply(this,args);};})();';
const labelsOf=r=>r.labels.map(v=>[v.text,v.x,v.y].join('\u0000')).sort();
const checkSemantics=(preset,labels)=>{
  const all=labels.map(x=>x.text).join('\n');
  if(preset.startsWith('photoelectric-')){
    for(const need of ['I–U','10¹⁴ Hz','h/e','W₀','hν'])assert.ok(all.includes(need),preset+': missing photoelectric teaching label '+need);
    assert.ok(/mA\s*\/\s*V/.test(all),preset+': missing photoelectric current/voltage units');
  }else{
    for(const need of ['pγ','p′γ','Eγ','Δλ'])assert.ok(all.includes(need),preset+': missing Compton teaching label '+need);
    assert.ok(all.includes('θ =')||all.includes('θ='),preset+': missing Compton teaching angle');
  }
  if(preset==='photoelectric-high-energy-stopped')assert.ok(all.includes('-7.00 V')&&all.includes('遏止电压幅值 5.199 V'),'high-energy-stopped actual values were not rendered');
  if(preset==='photoelectric-same-frequency-bright')assert.ok(all.includes('同材料')&&all.includes('遏止电压'),'same-frequency/brightness semantics missing');
  if(preset==='compton-backscatter')assert.ok(all.includes('θ = 180°')||all.includes('θ=180°'),'backscatter angle not visible');
};
function overlapPairs(labels){
  const out=[];
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
    const a=labels[i],b=labels[j];
    if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1.2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1.2)
      out.push([a.text,b.text]);
  }
  return out;
}
function summarizeInk(raw,rect){
  const labels=raw.map(({key,...v})=>v).filter(v=>v.text.trim().length&&v.fontPx>0);
  const outside=labels.filter(v=>v.left<rect.x-1||v.top<rect.y-1||v.right>rect.x+rect.w+1||v.bottom>rect.y+rect.h+1);
  const overlaps=overlapPairs(labels);
  const fontPx=labels.map(v=>v.fontPx).sort((a,b)=>a-b);
  return {labels,outside,overlaps,fontPx:fontPx.length?{min:fontPx[0],median:fontPx[Math.floor(fontPx.length/2)],max:fontPx.at(-1)}:null,
    textCount:labels.length,strokeWidths:[]};
}
async function settle(page){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await page.waitForTimeout(100);
}
async function forceCanvasRedraw(page,item){
  // The model is static-analytic and correctly does not repaint on every RAF.
  // A one-CSS-pixel viewport excursion and exact restoration invokes the real
  // ResizeObserver/render path without changing the stock parameters or final
  // viewport used for screenshots.
  await page.setViewportSize({width:item.w+1,height:item.h});
  await settle(page);
  // Retain only the final exact-size render, not the transient +1px frame.
  await page.evaluate(()=>{window.__p03N01Ink=[];window.__p03N01Stroke=[];});
  await page.setViewportSize({width:item.w,height:item.h});
  await settle(page);
  const dimensions=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
  assert.deepEqual(dimensions,{width:item.w,height:item.h},'browser viewport did not return to the requested exact CSS dimensions');
  const count=await page.evaluate(()=>window.__p03N01Ink?.length??0);
  assert.ok(count>0,'exact-size viewport redraw produced no instrumented canvas labels');
}
async function actualControlRoundTrip(page,preset){
  const spec=preset==='photoelectric-high-energy-stopped'?{id:'param-slider-anodeVoltageV',direction:'ArrowRight'}:
    preset==='photoelectric-same-frequency-bright'?{id:'param-slider-intensityRel',direction:'ArrowLeft'}:
    preset==='compton-backscatter'?{id:'param-slider-scatterAngleDeg',direction:'ArrowLeft'}:null;
  if(!spec)return null;
  const slider=page.getByTestId(spec.id);
  await slider.waitFor({state:'visible'});
  const before=await slider.inputValue();
  const beforeTexts=await page.evaluate(()=>[...new Set((window.__p03N01Ink||[]).map(x=>x.text))].sort());
  await page.evaluate(()=>{window.__p03N01Ink=[];});
  await slider.press(spec.direction);
  await page.waitForTimeout(180);
  await settle(page);
  const changed=await slider.inputValue();
  const changedTexts=await page.evaluate(()=>[...new Set((window.__p03N01Ink||[]).map(x=>x.text))].sort());
  assert.notEqual(changed,before,preset+': real slider keyboard input did not change the parameter');
  assert.notDeepEqual(changedTexts,beforeTexts,preset+': real slider change did not update Canvas readouts');
  await page.evaluate(()=>{window.__p03N01Ink=[];});
  await slider.press(spec.direction==='ArrowLeft'?'ArrowRight':'ArrowLeft');
  await page.waitForTimeout(180);
  await settle(page);
  const restored=await slider.inputValue();
  const restoredTexts=await page.evaluate(()=>[...new Set((window.__p03N01Ink||[]).map(x=>x.text))].sort());
  assert.equal(restored,before,preset+': slider restore did not return to the stock input');
  assert.deepEqual(restoredTexts,beforeTexts,preset+': Canvas numbers/labels did not restore after input roundtrip');
  return {testId:spec.id,before,changed,restored,changedTextSha256:sha256(JSON.stringify(changedTexts)),
    restoredTextSha256:sha256(JSON.stringify(restoredTexts)),realKeyboardInteraction:true,restored:true};
}
async function run(){
  const served=await startDistServer();let browser;
  const rows=[];
  try{
    browser=await launchBrowser();
    for(const item of plan){
      const row={...item,sourceSha:phase==='base'?baseSha:sourceSha,checkedOutSourceSha:sourceSha,views:[],errors:[],external:[],controlRoundTrip:null};
      rows.push(row);
      const context=await browser.newContext({viewport:{width:item.w,height:item.h},deviceScaleFactor:item.dpr,
        serviceWorkers:'block',locale:'zh-CN'});
      const page=await context.newPage();page.setDefaultTimeout(15000);
      page.on('pageerror',e=>row.errors.push(e.message));
      page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(served.origin+'/'))row.external.push(req.url());});
      try{
        const url=new URL('/PhysForge/',served.origin);url.searchParams.set('model','modern-photoelectric-compton');
        await page.addInitScript(initInstrumentation);
        await page.goto(url.href,{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')==='modern-photoelectric-compton');
        let openedMobileInspector=false;
        const presetSelect=page.locator('[data-testid="preset-select"]');
        if(await presetSelect.count()===0){
          // Portrait workbench keeps the right inspector unmounted until the
          // user opens it from the tools menu. Use that real UI path to choose
          // the stock case, then close the inspector before measuring the
          // full-width phone canvas.
          await page.getByTestId('btn-tools-menu').click();
          await page.getByTestId('btn-tools-parameter-panel').click();
          await presetSelect.waitFor({state:'attached'});
          openedMobileInspector=true;
        }else await presetSelect.waitFor({state:'attached'});
        // Discard first-route paint from the application's prior/default scene.
        // selectPreset + an exact-size viewport round-trip then records only this
        // stock preset at the requested CSS viewport.
        await page.evaluate(()=>{window.__p03N01Ink=[];window.__p03N01Stroke=[];});
        await selectPreset(page,item.preset,true);
        assert.equal(await page.getByTestId('preset-select').inputValue(),item.preset);
        if(openedMobileInspector){
          await page.getByTestId('btn-close-parameter-panel').click();
          await page.waitForFunction(()=>!document.querySelector('[data-testid="right-control-panel"]'));
        }
        await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');return !!c&&c.width>0&&c.height>0&&c.getBoundingClientRect().width>0;});
        await settle(page);
        // Reset and redraw the real target scene before reading its canvas
        // glyphs. Static-analytic models intentionally do not repaint each RAF.
        await page.evaluate(()=>{window.__p03N01Ink=[];window.__p03N01Stroke=[];});
        await forceCanvasRedraw(page,item);
        row.controlRoundTrip=(item.kind==='desktop'||item.kind==='uhd')?await actualControlRoundTrip(page,item.preset):null;
        for(const mode of ['workbench','speech']){
          if(mode==='speech'){
            await page.evaluate(()=>{window.__p03N01Ink=[];window.__p03N01Stroke=[];});
            await page.getByTestId('btn-fullscreen-speech').click();
            await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
          }else{
            await page.evaluate(()=>{window.__p03N01Ink=[];window.__p03N01Stroke=[];});
          }
          await forceCanvasRedraw(page,item);
          const data=await page.evaluate(()=>{
            const c=document.querySelector('[data-testid="simulation-canvas"]');
            const r=c.getBoundingClientRect();
            const rect={x:r.x,y:r.y,w:r.width,h:r.height};
            const labels=window.__p03N01Ink||[];
            const strokeWidths=window.__p03N01Stroke||[];
            const formulas=[...document.querySelectorAll('[data-testid="formula-card"]')].filter(e=>{
              const q=e.getBoundingClientRect(),s=getComputedStyle(e);return q.width>0&&q.height>0&&s.visibility!=='hidden'&&s.display!=='none';
            }).map(e=>e.innerText.trim());
            const coverRects=['right-control-panel','stage-tool-dock','fullscreen-controls','fullscreen-title','fullscreen-formula'].flatMap(id=>{
              const e=document.querySelector('[data-testid="'+id+'"]');
              if(!e)return [];
              const q=e.getBoundingClientRect();
              return q.width>0&&q.height>0?[{id,x:q.x,y:q.y,w:q.width,h:q.height}]:[];
            });
            const dataset={...c.dataset};
            return {canvas:{width:c.width,height:c.height,dpr:devicePixelRatio,rect},labels,strokeWidths,formulas,
              dataKeys:Object.keys(dataset).filter(k=>/n01|photo|compton|quantum/i.test(k)),coverRects};
          });
          const ink=summarizeInk(data.labels,data.canvas.rect);
          ink.coveredByUi=ink.labels.flatMap(v=>data.coverRects.filter(r=>Math.min(v.right,r.x+r.w)-Math.max(v.left,r.x)>1.2&&Math.min(v.bottom,r.y+r.h)-Math.max(v.top,r.y)>1.2).map(r=>({text:v.text,control:r.id})));
          ink.strokeWidths=[...new Set(data.strokeWidths.map(x=>Number(x.toFixed(4))))].sort((a,b)=>a-b);
          checkSemantics(item.preset,ink.labels);
          const imagePath=path.join(out,[phase,item.preset,item.w+'x'+item.h,'dpr'+item.dpr,mode+'.png'].join('-'));
          const bytes=await page.screenshot({path:imagePath,animations:'disabled',timeout:20000});
          const view={mode,image:path.relative(process.cwd(),imagePath).replaceAll(path.sep,'/'),imageSha256:sha256(bytes),
            canvas:data.canvas,ink,formulas:data.formulas,dataKeys:data.dataKeys,coverRects:data.coverRects};
          row.views.push(view);
          if(mode==='speech')await page.getByTestId('btn-exit-fullscreen-speech').click();
          await settle(page);
        }
      }catch(e){row.errors.push(e instanceof Error?e.stack||e.message:String(e));}
      finally{await context.close();}
      if(row.errors.length)console.error('P03_N01_ROW_FAIL',JSON.stringify({preset:item.preset,w:item.w,h:item.h,errors:row.errors}));
      else console.log('P03_N01_ROW',JSON.stringify({preset:item.preset,w:item.w,h:item.h,
        fonts:row.views.map(v=>({mode:v.mode,font:v.ink.fontPx,labels:v.ink.textCount,outside:v.ink.outside.length,overlaps:v.ink.overlaps.length})),
        errors:row.errors.length,external:row.external.length}));
    }
  }finally{
    if(browser)await browser.close();
    await new Promise((resolve,reject)=>served.server.close(e=>e?reject(e):resolve()));
  }
  const report={schema_version:1,task_id:taskId,phase,branch,actualSourceSha:phase==='base'?baseSha:sourceSha,checkedOutSourceSha:sourceSha,expectedBaseSha:baseSha,
    priorDistBuild:baseBuild,runner:{os:process.env.RUNNER_OS??'unknown',runId:process.env.GITHUB_RUN_ID??null,cjkFontMatch:process.env.CJK_FONT_MATCH??null},
    browserVersion:browser?.version?.()??null,planCount:plan.length,rows};
  if(phase==='base'){
    fs.writeFileSync(path.join(out,'base-report.json'),JSON.stringify(report,null,2));
    return;
  }
  const basePath=path.join(out,'base-report.json');
  assert.ok(fs.existsSync(basePath),'baseline report absent');
  const base=JSON.parse(fs.readFileSync(basePath,'utf8'));
  assert.equal(base.actualSourceSha,baseSha);
  assert.equal(sourceSha,process.env.GITHUB_SHA,'product browser audit is not on exact pushed source SHA');
  const baseMap=new Map(base.rows.map(r=>[[r.preset,r.w+'x'+r.h,'dpr'+r.dpr].join('/'),r]));
  const comparisons=[];
  for(const current of rows){
    const previous=baseMap.get([current.preset,current.w+'x'+current.h,'dpr'+current.dpr].join('/'));
    assert.ok(previous,'missing base case for '+current.preset+'/'+current.w+'x'+current.h);
    assert.equal(current.errors.length,0,current.preset+' browser errors: '+current.errors.join('; '));
    assert.equal(current.external.length,0,current.preset+' external network requests: '+current.external.join('; '));
    assert.equal(current.views.length,2,current.preset+' workbench/speech views missing');
    if(current.kind==='desktop'||current.kind==='uhd')assert.deepEqual(current.controlRoundTrip,previous.controlRoundTrip,
      current.preset+': actual control interaction differs from exact-base behavior');
    for(let i=0;i<current.views.length;i++){
      const view=current.views[i],prior=previous.views[i];
      assert.equal(view.mode,prior.mode);
      assert.deepEqual(labelsOf(view.ink),labelsOf(prior.ink),
        current.preset+'/'+current.kind+'/'+view.mode+': physical labels or screen anchors changed');
      assert.deepEqual(view.formulas,prior.formulas,current.preset+'/'+view.mode+': formula panel changed');
      assert.ok(Math.abs(view.canvas.rect.w-prior.canvas.rect.w)<0.5&&Math.abs(view.canvas.rect.h-prior.canvas.rect.h)<0.5,
        current.preset+'/'+view.mode+': usable canvas CSS dimensions changed');
      assert.ok(view.ink.outside.length<=prior.ink.outside.length,
        current.preset+'/'+view.mode+': new screen-boundary text overflow');
      assert.ok(view.ink.overlaps.length<=prior.ink.overlaps.length,
        current.preset+'/'+view.mode+': text collision regression');
      assert.ok(view.ink.coveredByUi.length<=prior.ink.coveredByUi.length,
        current.preset+'/'+view.mode+': text newly covered by UI overlay');
      if(current.kind==='uhd'){
        assert.ok((view.ink.fontPx?.min??0)>=(prior.ink.fontPx?.min??0)+2,
          current.preset+'/'+view.mode+': UHD canvas labels did not materially grow');
        const priorMax=Math.max(...prior.ink.strokeWidths),nextMax=Math.max(...view.ink.strokeWidths);
        assert.ok(nextMax>priorMax*1.1,current.preset+'/'+view.mode+': marker/arrow stroke weight did not materially grow ('+priorMax+' -> '+nextMax+')');
        assert.equal(view.ink.outside.length,0,current.preset+'/'+view.mode+': UHD label outside actual canvas');
        assert.equal(view.ink.overlaps.length,0,current.preset+'/'+view.mode+': UHD label collision');
        assert.equal(view.ink.coveredByUi.length,0,current.preset+'/'+view.mode+': UHD label covered by UI overlay');
      }
      if(current.kind==='compact'||current.kind==='phone'){
        assert.deepEqual(view.ink.fontPx,prior.ink.fontPx,
          current.preset+'/'+current.kind+'/'+view.mode+': compact/phone font changed');
      }
      if(current.kind==='phone')assert.ok(view.canvas.dpr===2&&view.canvas.rect.w<500,
        current.preset+': phone case was not a real 390 CSS-pixel DPR2 canvas');
      if(current.kind==='compact')assert.ok(view.canvas.rect.w<=1024&&view.canvas.rect.h<=571,
        current.preset+': compact case exceeds the required real 1024x571 viewport');
      comparisons.push({key:[current.preset,current.w+'x'+current.h,'dpr'+current.dpr,view.mode].join('/'),
        baselineFontPx:prior.ink.fontPx,productFontPx:view.ink.fontPx,
        baselineMaxStroke:Math.max(...prior.ink.strokeWidths),productMaxStroke:Math.max(...view.ink.strokeWidths),
        oldOutside:prior.ink.outside.length,newOutside:view.ink.outside.length,
        oldOverlap:prior.ink.overlaps.length,newOverlap:view.ink.overlaps.length,
        oldCoveredByUi:prior.ink.coveredByUi.length,newCoveredByUi:view.ink.coveredByUi.length,
        baselineImageSha256:prior.imageSha256,productImageSha256:view.imageSha256});
    }
  }
  const result={schema_version:1,task_id:taskId,baseSha,productSha:sourceSha,
    exactBaseArtifact:{runId:'47538721018',artifactId:'15940551496',sha256:'75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24'},
    comparedCases:comparisons.length,comparisons,conclusion:'SCREENED_PASS; strict acceptance is not claimed'};
  fs.writeFileSync(path.join(out,'product-report.json'),JSON.stringify(report,null,2));
  fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(result,null,2));
  const files=fs.readdirSync(out).filter(n=>n.endsWith('.png')||n.endsWith('.json')).filter(n=>n!=='evidence-manifest.json').sort();
  const manifest={schema_version:1,task_id:taskId,sourceSha,files:files.map(name=>({name,sha256:sha256(fs.readFileSync(path.join(out,name))),bytes:fs.statSync(path.join(out,name)).size}))};
  fs.writeFileSync(path.join(out,'evidence-manifest.json'),JSON.stringify(manifest,null,2));
}
await run();
