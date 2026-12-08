#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02-only diagnostic: does the real fullscreen formula card reveal its final
// rendered formula row through trusted wheel input? No product edits or physics.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'apps/web/dist');
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-double-slit-fast';
const UI_REF='dd6746e33a7df65e32de6d417ab247fe8ad5aac7';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-formula-scroll');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.w02-formula-scroll.v1',scope:'single Web W02 authored double-slit preset, 1920x1080, app fullscreen-presentation only; no physics stepping or parameter edits',sourceCommit:SOURCE,productSource:PRODUCT,uiSourceReference:UI_REF,build:null,sourceContract:null,stock:null,fullscreenAction:null,before:null,wheel:[],after:null,screenshots:[],errors:[],status:'HOLD'};
fs.mkdirSync(OUT,{recursive:true});
const by=(p,id)=>p.getByTestId(id);
function verifyBuild(){
  const prov=path.join(DIST,'t02-build-provenance.json'),index=path.join(DIST,'index.html');
  if(!fs.existsSync(prov)||!fs.existsSync(index))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const p=JSON.parse(fs.readFileSync(prov,'utf8')),indexSha=SHA(fs.readFileSync(index));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),r=path.relative(DIST,f);
    return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
  });
  const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:p.source===PRODUCT&&p.indexSha256===indexSha&&p.distSha256===distSha?'VERIFIED':'MISMATCH',provenance:p,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
async function sync(page){await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});}
async function capture(page,label){
  const b=await page.screenshot({animations:'disabled'});
  const file=label+'.png';fs.writeFileSync(path.join(OUT,file),b);
  const item={file,bytes:b.length,sha256:SHA(b),viewport:page.viewportSize()};
  report.screenshots.push(item);return item;
}
async function panelState(page){
  return page.evaluate(()=>{
    const card=document.querySelector('[data-testid="fullscreen-formula"]');
    if(!card)return {found:false};
    const rect=e=>e.getBoundingClientRect().toJSON();
    const cs=e=>getComputedStyle(e);
    const rows=[...card.querySelectorAll('.pf-katex-row')];
    const last=rows.at(-1)||null;
    const textRects=e=>{
      if(!e)return [];
      const range=document.createRange();range.selectNodeContents(e);
      return [...range.getClientRects()].map(r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}));
    };
    const ancestors=[];
    for(let n=last;n&&card.contains(n);n=n.parentElement){
      const s=cs(n),r=n.getBoundingClientRect();
      if(['auto','scroll','hidden','clip'].includes(s.overflowY)){
        const clipTop=r.top+n.clientTop,clipBottom=clipTop+n.clientHeight;
        ancestors.push({tag:n.tagName,testId:n.getAttribute('data-testid'),className:String(n.className||'').slice(0,100),
          overflowY:s.overflowY,rect:rect(n),clientTop:n.clientTop,clientHeight:n.clientHeight,scrollHeight:n.scrollHeight,
          scrollTop:n.scrollTop,maxScrollTop:Math.max(0,n.scrollHeight-n.clientHeight),
          clip:{top:clipTop,bottom:clipBottom},containsLastRow:n===last||n.contains(last)});
      }
      if(n===card)break;
    }
    const fragments=textRects(last);
    const clips=ancestors.map(a=>({testId:a.testId,clip:a.clip}));
    const fullyVisible=fragments.length>0&&fragments.every(f=>clips.every(c=>f.top>=c.clip.top-0.5&&f.bottom<=c.clip.bottom+0.5));
    return {
      found:true,card:{rect:rect(card),overflowY:cs(card).overflowY,maxHeight:cs(card).maxHeight,
        clientHeight:card.clientHeight,scrollHeight:card.scrollHeight,scrollTop:card.scrollTop,
        maxScrollTop:Math.max(0,card.scrollHeight-card.clientHeight),dataLayout:card.getAttribute('data-layout')},
      stageValues:(()=>{const e=card.querySelector('[data-testid="stage-formula-values"]');return e?{rect:rect(e),overflowY:cs(e).overflowY,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,scrollTop:e.scrollTop,maxScrollTop:Math.max(0,e.scrollHeight-e.clientHeight)}:null;})(),
      rowCount:rows.length,lastRow:last?{text:(last.innerText||last.textContent||'').trim().slice(0,500),rect:rect(last),fragments,ancestorScrollports:ancestors,fullyVisible}:null,
      title:(()=>{const e=document.querySelector('[data-testid="fullscreen-title"]');return e?{text:(e.innerText||'').trim(),rect:rect(e)}:null;})(),
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}
    };
  });
}
async function main(){
  for(const rel of ['apps/web/src/App.tsx','apps/web/src/components/KatexFormulaCard.tsx']){
    const b=fs.readFileSync(path.join(ROOT,rel));
    report.sourceContract??={files:[]};report.sourceContract.files.push({path:rel,bytes:b.length,sha256:SHA(b)});
    const s=b.toString('utf8');
    if(rel.endsWith('App.tsx')){
      assert.ok(s.includes('data-testid="fullscreen-formula"')&&s.includes('overflow-auto')&&s.includes('max-h-[65vh]'),
        'App source must retain the authored vertical scroll container and overlay height cap');
    }else{
      assert.ok(s.includes('className="pf-katex-row overflow-x-auto')&&s.includes('data-testid="stage-formula-values"')&&s.includes('overflow-y-auto'),
        'Formula source must retain identifiable formula rows and nested live-readout scroller');
    }
  }
  report.sourceContract.result='R266 App.tsx/KatexFormulaCard.tsx source confirms outer overflow-auto card and optional nested live-readout overflow-y-auto.';
  report.build=verifyBuild();assert.equal(report.build.status,'VERIFIED','exact Web build provenance must match product source SHA');
  const app=fs.readFileSync(path.join(ROOT,'apps/web/src/App.tsx'),'utf8');
  assert.ok(app.includes('data-testid="btn-fullscreen-speech"'),'actual in-app presentation control must exist');
  let server=null,browser=null,context=null,origin=null;
  try{
    const started=await startDistServer();server=started.server;origin=started.origin;
    browser=await launchBrowser();
    report.browser=browser.version();
    context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(18000);
    page.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
    page.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
    page.on('request',r=>{if(/^https?:\/\//.test(r.url())&&new URL(r.url()).origin!==origin)report.errors.push('external request: '+r.url());});
    page.on('response',r=>{if(r.status()>=400)report.errors.push('HTTP '+r.status()+' '+r.url());});
    await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
    await by(page,'preset-select').selectOption(PRESET);
    await page.waitForFunction(()=>{
      const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null');
      return d?.mode==='double-slit'&&d.fieldTime===0&&d.stepsRun===0;
    },undefined,{timeout:16000});
    report.stock=await by(page,'simulation-canvas').evaluate(el=>JSON.parse(el.dataset.rippleRendered||'null'));
    assert.equal(report.stock.mode,'double-slit','authored double-slit preset');
    assert.equal(report.stock.fieldTime,0,'no physical solver steps');
    assert.equal(report.stock.stepsRun,0,'no physical solver steps');
    await page.evaluate(()=>{
      window.__w02FormulaWheel=[];
      document.addEventListener('wheel',e=>{
        const path=e.composedPath(),card=path.find(n=>n instanceof HTMLElement&&n.dataset?.testid==='fullscreen-formula');
        const scroller=path.find(n=>n instanceof HTMLElement&&
          (n.dataset?.testid==='fullscreen-formula'||n.dataset?.testid==='stage-formula-values'));
        window.__w02FormulaWheel.push({isTrusted:e.isTrusted,deltaX:e.deltaX,deltaY:e.deltaY,
          cardInPath:Boolean(card),scroller:scroller?.dataset?.testid||null,targetTestId:e.target instanceof HTMLElement?e.target.dataset.testid||null:null});
      },true);
      document.addEventListener('scroll',e=>{
        const t=e.target;
        if(t instanceof HTMLElement&&(t.dataset.testid==='fullscreen-formula'||t.dataset.testid==='stage-formula-values'))
          window.__w02FormulaWheel.push({type:'scroll',isTrusted:e.isTrusted,testId:t.dataset.testid,scrollTop:t.scrollTop,scrollHeight:t.scrollHeight,clientHeight:t.clientHeight});
      },true);
      document.addEventListener('click',e=>{
        const b=e.target instanceof Element?e.target.closest('button'):null;
        if(b?.dataset.testid==='btn-fullscreen-speech')window.__w02FormulaWheel.push({type:'presentation-click',isTrusted:e.isTrusted,testId:b.dataset.testid});
      },true);
    });
    const toggle=by(page,'btn-fullscreen-speech');
    await toggle.waitFor({state:'visible'});await toggle.click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-formula"]')&&
      document.querySelector('[data-testid="fullscreen-title"]')&&getComputedStyle(document.querySelector('[data-testid="topbar"]')).display==='none',undefined,{timeout:12000});
    await sync(page);
    report.fullscreenAction=await page.evaluate(()=>({events:window.__w02FormulaWheel||[],topbarVisible:getComputedStyle(document.querySelector('[data-testid="topbar"]')).display!=='none'}));
    assert.ok(report.fullscreenAction.events.some(x=>x.type==='presentation-click'&&x.isTrusted),'actual trusted in-app fullscreen control click');
    assert.equal(report.fullscreenAction.topbarVisible,false,'product presentation mode is active');
    report.before=await panelState(page);
    assert.equal(report.before.found,true,'actual fullscreen formula panel exists');
    assert.ok(report.before.rowCount>0&&report.before.lastRow,'actual rendered formula rows exist');
    report.beforeScreenshot=await capture(page,'w02-formula-scroll-before');
    let current=report.before;
    const wheelBudget=14,delta=420;
    const scrollTargets=[];
    const seen=new Set();
    for(const a of current.lastRow.ancestorScrollports){
      const key=a.testId||a.className;
      if(['auto','scroll'].includes(a.overflowY)&&a.maxScrollTop>1&&!seen.has(key)){seen.add(key);scrollTargets.push(a);}
    }
    for(const target of scrollTargets){
      if(current.lastRow.fullyVisible)break;
      const isCard=target.testId==='fullscreen-formula';
      const r=target.rect;
      const point=isCard?{x:r.left+4,y:r.top+Math.min(target.clientHeight/2,Math.max(12,target.clientHeight-12))}
        :{x:r.left+Math.max(8,Math.min(r.width-8,r.width/2)),y:r.top+Math.max(8,Math.min(r.height-8,r.height/2))};
      await page.mouse.move(point.x,point.y);
      for(let step=0;step<wheelBudget&&!current.lastRow.fullyVisible;step++){
        const before=await panelState(page);
        const liveTarget=before.lastRow.ancestorScrollports.find(a=>a.testId===target.testId&&a.className===target.className);
        if(!liveTarget||liveTarget.scrollTop>=liveTarget.maxScrollTop-1)break;
        await page.mouse.wheel(0,delta);
        await page.waitForTimeout(120);
        const after=await panelState(page);
        const wheelEvents=await page.evaluate(()=>window.__w02FormulaWheel||[]);
        report.wheel.push({target:target.testId||target.className,point,step,requestedDeltaY:delta,
          before:{cardScrollTop:before.card.scrollTop,stageValuesScrollTop:before.stageValues?.scrollTop??null},
          after:{cardScrollTop:after.card.scrollTop,stageValuesScrollTop:after.stageValues?.scrollTop??null},
          latestEvent:wheelEvents.filter(x=>x.isTrusted).at(-1)||null,lastLineFullyVisible:after.lastRow?.fullyVisible??false});
        current=after;
        if(after.card.scrollTop===before.card.scrollTop&&after.stageValues?.scrollTop===before.stageValues?.scrollTop)break;
      }
    }
    report.after=current;
    report.afterScreenshot=await capture(page,'w02-formula-scroll-after');
    const events=await page.evaluate(()=>window.__w02FormulaWheel||[]);
    report.trustedWheelEvents=events.filter(x=>x.isTrusted&&x.type!=='scroll');
    report.scrollEvents=events.filter(x=>x.type==='scroll');
    assert.ok(report.after.lastRow?.fullyVisible,'last actual rendered formula row must be fully inside every vertical scrollport after wheel');
    if(!report.before.lastRow.fullyVisible){
      assert.ok(report.trustedWheelEvents.length>0,'inaccessible initial last line must receive a real trusted wheel event');
      assert.ok(report.scrollEvents.length>0,'trusted wheel must move a real formula scrollport');
    }
    const finalState=await by(page,'simulation-canvas').evaluate(el=>JSON.parse(el.dataset.rippleRendered||'null'));
    assert.equal(finalState.mode,report.stock.mode,'wheel only preserves W02 mode');
    assert.equal(finalState.fieldTime,report.stock.fieldTime,'wheel does not advance physical simulation');
    assert.equal(finalState.stepsRun,report.stock.stepsRun,'wheel does not step the physical solver');
    assert.deepEqual(report.errors,[],'no browser, console, network or HTTP errors');
    report.status=report.before.lastRow.fullyVisible?'PASS_SCOPED_LAST_ROW_ALREADY_VISIBLE':'PASS_SCOPED_TRUSTED_WHEEL_REVEALS_LAST_ROW';
  }finally{
    if(context)await context.close().catch(()=>{});
    if(browser)await browser.close().catch(()=>{});
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
try{await main();}
catch(e){report.status='HOLD';report.failure=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const p=path.join(OUT,'report.json');fs.writeFileSync(p,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(p))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source:SOURCE,product:PRODUCT,build:report.build,
    before:report.before,after:report.after,wheel:report.wheel,trustedWheelEvents:report.trustedWheelEvents,
    scrollEvents:report.scrollEvents,screenshots:report.screenshots,failure:report.failure,report:p},null,2));
}
if(report.status==='HOLD')process.exitCode=1;
