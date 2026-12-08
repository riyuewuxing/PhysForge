#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// R277-only retry: prove that the visible nested live-readout scrollport can be
// reached by a trusted wheel after the outer formula panel has reached bottom.
// No product edits, model edits, solver steps, or replay of prior W02 gates.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'apps/web/dist'),OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-formula-inner-scroll-retry');
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-double-slit-fast';
const UI_REF='dd6746e33a7df65e32de6d417ab247fe8ad5aac7';
const PRIOR={runId:'48105677777',artifactId:'16189000228',finding:'outer formula scroll reached 419/max; nested stage-formula-values stayed 0/371. Prior wheel targets did not hit the nested region.'};
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim(),SHA=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.w02-formula-inner-scroll-retry.v1',scope:'W02 Web only, 1920x1080 double-slit stock; actual outer wheel to bottom then hit-tested nested live-readout wheel; no prior geometry/mode/big-screen gates',sourceCommit:SOURCE,productSource:PRODUCT,uiSourceReference:UI_REF,prior:PRIOR,build:null,sourceContract:null,browser:null,stock:null,presentation:null,before:null,afterOuter:null,innerHitTests:[],innerWheels:[],afterInner:null,screenshots:[],errors:[],status:'HOLD'};
fs.mkdirSync(OUT,{recursive:true});
const SHAfile=b=>SHA(b),by=(p,id)=>p.getByTestId(id);
const fileSha=rel=>({path:rel,bytes:fs.statSync(path.join(ROOT,rel)).size,sha256:SHAfile(fs.readFileSync(path.join(ROOT,rel)))});
function verifyBuild(){
  const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
  if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const prov=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHAfile(fs.readFileSync(i));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),r=path.relative(DIST,f);
    return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHAfile(fs.readFileSync(f))]];
  });
  const distSha=SHAfile(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:prov.source===PRODUCT&&prov.indexSha256===indexSha&&prov.distSha256===distSha?'VERIFIED':'MISMATCH',provenance:prov,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
async function sync(p){await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});}
async function snap(p,label){
  const bytes=await p.screenshot({animations:'disabled'}),file=label+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  const row={file,bytes:bytes.length,sha256:SHAfile(bytes),viewport:p.viewportSize()};
  report.screenshots.push(row);return row;
}
async function state(p){
  return p.evaluate(()=>{
    const card=document.querySelector('[data-testid="fullscreen-formula"]'),values=card?.querySelector('[data-testid="stage-formula-values"]');
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const d=JSON.parse(canvas?.dataset.rippleRendered||'null');
    const metrics=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {rect:r.toJSON(),overflowY:s.overflowY,clientTop:e.clientTop,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,
        scrollTop:e.scrollTop,maxScrollTop:Math.max(0,e.scrollHeight-e.clientHeight)};};
    const rows=card?[...card.querySelectorAll('.pf-katex-row')]:[];
    const visualRows=rows.map((row,index)=>{
      const html=[...row.querySelectorAll('.katex-html')].filter(e=>{
        const s=getComputedStyle(e),r=e.getBoundingClientRect();
        return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)!==0&&r.width>0&&r.height>0;
      });
      return {index,text:html.map(e=>(e.innerText||e.textContent||'').trim()).join(' ').slice(0,360),
        html:html.map(e=>{const r=e.getBoundingClientRect();const range=document.createRange();range.selectNodeContents(e);
          return {rect:r.toJSON(),fontSize:getComputedStyle(e).fontSize,fragments:[...range.getClientRects()].filter(x=>x.width>0&&x.height>0)
            .map(x=>({left:x.left,top:x.top,right:x.right,bottom:x.bottom,width:x.width,height:x.height}))};}),
        hiddenMathmlExcluded:row.querySelectorAll('.katex-mathml').length};
    });
    const last=visualRows.filter(x=>x.html.length).at(-1)||null;
    const clips=[];
    if(last){
      const row=rows[last.index];
      for(let n=row;n&&card.contains(n);n=n.parentElement){
        const s=getComputedStyle(n),r=n.getBoundingClientRect();
        if(['auto','scroll','hidden','clip'].includes(s.overflowY)){
          const top=r.top+n.clientTop,bottom=top+n.clientHeight;
          clips.push({testId:n.getAttribute('data-testid'),className:String(n.className||'').slice(0,100),
            overflowY:s.overflowY,top,bottom,scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight});
        }
        if(n===card)break;
      }
    }
    const visibleFragments=last?.html.flatMap(x=>x.fragments)||[];
    clips.push({testId:'__viewport__',overflowY:'viewport',top:0,bottom:innerHeight});
    const allVisible=visibleFragments.length>0&&visibleFragments.every(f=>clips.every(c=>f.top>=c.top-0.5&&f.bottom<=c.bottom+0.5));
    return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},state:d,
      outer:metrics(card),nested:metrics(values),rowCount:rows.length,visualRows,lastVisualRow:last,lastTextFragments:visibleFragments,
      scrollportClips:clips,lastVisibleInsideAllClips:allVisible};
  });
}
async function pointInside(p,selector,forbidSelector=null,visibleKatexTextOnly=false){
  return p.evaluate(({selector,forbidSelector,visibleKatexTextOnly})=>{
    const target=document.querySelector(selector),forbid=forbidSelector?document.querySelector(forbidSelector):null;
    if(!target)return {found:false,selector};
    const r=target.getBoundingClientRect(),tries=[];
    const points=[];
    if(visibleKatexTextOnly){
      for(const html of target.querySelectorAll('.katex-html')){
        const style=getComputedStyle(html),box=html.getBoundingClientRect();
        if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0||box.width<=0||box.height<=0)continue;
        const range=document.createRange();range.selectNodeContents(html);
        for(const frag of range.getClientRects()){
          if(frag.width<=0||frag.height<=0)continue;
          const x=frag.left+frag.width/2,y=frag.top+frag.height/2;
          if(x<r.left||x>r.right||y<r.top||y>r.bottom||x<0||y<0||x>=innerWidth||y>=innerHeight)continue;
          points.push({x,y,fragmentRect:{left:frag.left,top:frag.top,right:frag.right,bottom:frag.bottom}});
        }
      }
    }else{
      const xs=[.02,.04,.08,.18,.35,.5,.65,.82,.92,.96,.98],ys=[.04,.12,.25,.4,.5,.6,.75,.88,.96];
      for(const fx of xs)for(const fy of ys){
        const x=r.left+r.width*fx,y=r.top+r.height*fy;
        if(x<0||y<0||x>=innerWidth||y>=innerHeight)continue;
        points.push({x,y,fragmentRect:null});
      }
    }
    for(const point of points){
      const hit=document.elementFromPoint(point.x,point.y),closest=hit?.closest?.(selector);
      const banned=forbid&&hit?.closest?.(forbidSelector),mathml=hit?.closest?.('.katex-mathml');
      const visualHtml=hit?.closest?.('.katex-html');
      const row={...point,hitTag:hit?.tagName||null,hitClass:String(hit?.className||'').slice(0,100),
        closestTestId:closest?.getAttribute('data-testid')||null,insideTarget:closest===target,
        isDescendant:hit!==target&&target.contains(hit),visibleKatexHtml:Boolean(visualHtml),mathmlHit:Boolean(mathml),
        forbiddenHit:Boolean(banned),targetRect:r.toJSON()};
      tries.push(row);
      if(closest===target&&!banned&&!mathml&&(!visibleKatexTextOnly||row.isDescendant&&row.visibleKatexHtml))
        return {found:true,point:{x:point.x,y:point.y},hit:row,method:visibleKatexTextOnly?'visible .katex-html text fragment + elementFromPoint':'measured elementFromPoint grid'};
    }
    return {found:false,selector,targetRect:r.toJSON(),tries};
  },{selector,forbidSelector,visibleKatexTextOnly});
}
async function trustedWheel(p,point,deltaY,label){
  await p.mouse.move(point.x,point.y);
  const before=await state(p);
  await p.mouse.wheel(0,deltaY);
  await p.waitForTimeout(140);
  const after=await state(p);
  const events=await p.evaluate(()=>window.__w02InnerScrollEvents||[]);
  const hitEvents=events.filter(e=>e.kind==='wheel').slice(-1);
  return {label,point,deltaY,before:{outer:before.outer?.scrollTop,nested:before.nested?.scrollTop},
    after:{outer:after.outer?.scrollTop,nested:after.nested?.scrollTop},event:hitEvents.at(-1)||null,afterState:after};
}
async function main(){
  for(const rel of ['apps/web/src/App.tsx','apps/web/src/components/KatexFormulaCard.tsx']){
    const f=path.join(ROOT,rel),s=fs.readFileSync(f,'utf8');
    (report.sourceContract??={files:[]}).files.push(fileSha(rel));
    if(rel.endsWith('App.tsx'))assert.ok(s.includes('data-testid="fullscreen-formula"')&&s.includes('overflow-auto')&&s.includes('max-h-[65vh]'),'outer formula scroll source contract');
    else assert.ok(s.includes('data-testid="stage-formula-values"')&&s.includes('overflow-y-auto')&&s.includes('katex.renderToString'),'inner scroll and generated KaTeX source contract');
  }
  report.sourceContract.result='Outer fullscreen formula card and nested live-value region are authored vertical scrollers; evidence measures visible .katex-html only and excludes .katex-mathml.';
  report.build=verifyBuild();assert.equal(report.build.status,'VERIFIED','exact Web build provenance');
  const app=fs.readFileSync(path.join(ROOT,'apps/web/src/App.tsx'),'utf8');
  assert.ok(app.includes('data-testid="btn-fullscreen-speech"'),'actual in-app presentation control');
  const started=await startDistServer();let server=started.server,origin=started.origin,browser=null,context=null;
  try{
    browser=await launchBrowser();report.browser=browser.version();
    context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    const p=await context.newPage();p.setDefaultTimeout(18000);
    p.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
    p.on('console',m=>{if(m.type()==='error')report.errors.push('console: '+m.text());});
    p.on('request',r=>{if(/^https?:\/\//.test(r.url())&&new URL(r.url()).origin!==origin)report.errors.push('external request '+r.url());});
    p.on('response',r=>{if(r.status()>=400)report.errors.push('HTTP '+r.status()+' '+r.url());});
    await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
    await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
    await by(p,'preset-select').selectOption(PRESET);
    await p.waitForFunction(()=>{
      const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null');
      return d?.mode==='double-slit'&&d.fieldTime===0&&d.stepsRun===0;
    },undefined,{timeout:16000});
    report.stock=await by(p,'simulation-canvas').evaluate(el=>JSON.parse(el.dataset.rippleRendered||'null'));
    assert.equal(report.stock.mode,'double-slit');assert.equal(report.stock.fieldTime,0);assert.equal(report.stock.stepsRun,0);
    await p.evaluate(()=>{
      window.__w02InnerScrollEvents=[];
      document.addEventListener('wheel',e=>{
        const path=e.composedPath(),card=path.find(n=>n instanceof HTMLElement&&n.dataset?.testid==='fullscreen-formula'),
          values=path.find(n=>n instanceof HTMLElement&&n.dataset?.testid==='stage-formula-values');
        window.__w02InnerScrollEvents.push({kind:'wheel',isTrusted:e.isTrusted,deltaY:e.deltaY,
          cardInPath:Boolean(card),valuesInPath:Boolean(values),targetTag:e.target?.tagName||null,
          targetClass:String(e.target?.className||'').slice(0,100),targetTestId:e.target instanceof HTMLElement?e.target.dataset.testid||null:null});
      },true);
      document.addEventListener('scroll',e=>{
        const t=e.target;
        if(t instanceof HTMLElement&&(t.dataset.testid==='fullscreen-formula'||t.dataset.testid==='stage-formula-values'))
          window.__w02InnerScrollEvents.push({kind:'scroll',isTrusted:e.isTrusted,testId:t.dataset.testid,scrollTop:t.scrollTop,scrollHeight:t.scrollHeight,clientHeight:t.clientHeight});
      },true);
      document.addEventListener('click',e=>{
        const b=e.target instanceof Element?e.target.closest('button'):null;
        if(b?.dataset.testid==='btn-fullscreen-speech')window.__w02InnerScrollEvents.push({kind:'presentation-click',isTrusted:e.isTrusted});
      },true);
    });
    await by(p,'btn-fullscreen-speech').click();
    await p.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-formula"]')&&
      document.querySelector('[data-testid="fullscreen-title"]')&&getComputedStyle(document.querySelector('[data-testid="topbar"]')).display==='none',undefined,{timeout:12000});
    await sync(p);
    report.presentation=await p.evaluate(()=>({topbarVisible:getComputedStyle(document.querySelector('[data-testid="topbar"]')).display!=='none',
      clicks:window.__w02InnerScrollEvents.filter(e=>e.kind==='presentation-click')}));
    assert.equal(report.presentation.topbarVisible,false,'actual app presentation mode');
    assert.ok(report.presentation.clicks.some(e=>e.isTrusted),'trusted app presentation control');
    report.before=await state(p);
    assert.ok(report.before.outer&&report.before.nested&&report.before.lastVisualRow,'actual formula plus nested readout scroller exists');
    assert.ok(report.before.visualRows.some(r=>r.html.length),'visible rendered KaTeX HTML exists; hidden MathML is excluded');
    report.screenshots.push(await snap(p,'w02-inner-scroll-before'));
    // Setup only: use a hit-tested point on the outer card, outside the nested
    // readout region, until the outer scrollport reaches its measured maximum.
    for(let i=0;i<12&&report.before.outer.scrollTop<report.before.outer.maxScrollTop-1;i++){
      const hit=await pointInside(p,'[data-testid="fullscreen-formula"]','[data-testid="stage-formula-values"]');
      if(!hit.found){report.outerHitFailure=hit;break;}
      const action=await trustedWheel(p,hit.point,480,'outer-setup-'+i);
      report.before=action.afterState;
      report.outerSetup??=[];
      report.outerSetup.push({point:hit.point,hit:hit.hit,before:action.before,after:action.after,event:action.event});
      if(action.after.outer===action.before.outer)break;
    }
    report.afterOuter=await state(p);
    report.afterOuterScreenshot=await snap(p,'w02-inner-scroll-after-outer');
    assert.ok(report.afterOuter.outer.scrollTop>=report.afterOuter.outer.maxScrollTop-1,'outer formula scroller must reach its measured maximum before nested retry');
    assert.ok(report.afterOuter.nested.maxScrollTop>1,'nested live-values actually has vertical overflow');
    const nestedPoint=await pointInside(p,'[data-testid="stage-formula-values"]',null,true);
    report.innerHitTests.push(nestedPoint);
    assert.ok(nestedPoint.found&&nestedPoint.hit.isDescendant&&nestedPoint.hit.visibleKatexHtml&&!nestedPoint.hit.mathmlHit,'elementFromPoint must hit visible KaTeX HTML text inside the actual nested scrollport, never hidden MathML');
    let current=report.afterOuter;
    for(let i=0;i<14&&current.nested.scrollTop<current.nested.maxScrollTop-1;i++){
      const target=await pointInside(p,'[data-testid="stage-formula-values"]',null,true);
      report.innerHitTests.push(target);
      assert.ok(target.found&&target.hit.isDescendant&&target.hit.visibleKatexHtml&&!target.hit.mathmlHit,'fresh measured elementFromPoint must hit visible KaTeX HTML inside the nested readout before every wheel');
      const action=await trustedWheel(p,target.point,420,'inner-wheel-'+i);
      report.innerWheels.push({point:target.point,hit:target.hit,before:action.before,after:action.after,event:action.event,
        visibleLastRow:action.afterState.lastVisibleInsideAllClips,lastVisualRow:action.afterState.lastVisualRow});
      current=action.afterState;
      if(action.after.nested===action.before.nested)break;
    }
    report.afterInner=await state(p);
    report.afterInnerScreenshot=await snap(p,'w02-inner-scroll-final');
    const ev=await p.evaluate(()=>window.__w02InnerScrollEvents||[]);
    report.trustedWheels=ev.filter(e=>e.kind==='wheel'&&e.isTrusted&&e.valuesInPath);
    report.actualScrollEvents=ev.filter(e=>e.kind==='scroll'&&e.isTrusted);
    assert.ok(report.trustedWheels.length>0,'at least one trusted wheel event must pass through actual nested scrollport');
    assert.ok(report.afterInner.nested.scrollTop>=report.afterInner.nested.maxScrollTop-1,'nested scroller reached measured maximum');
    assert.ok(report.afterInner.outer.scrollTop>=report.afterInner.outer.maxScrollTop-1,'outer scroller remains at measured maximum');
    assert.ok(report.afterInner.lastVisibleInsideAllClips,'last visible .katex-html text fragments fit all scrollport clips after both are maximally scrolled');
    assert.ok(report.afterInner.lastVisualRow?.html?.length,'last visible KaTeX HTML line exists; no .katex-mathml fragment is used for visibility');
    const final=await by(p,'simulation-canvas').evaluate(el=>JSON.parse(el.dataset.rippleRendered||'null'));
    assert.equal(final.mode,report.stock.mode);assert.equal(final.fieldTime,report.stock.fieldTime);assert.equal(final.stepsRun,report.stock.stepsRun);
    assert.deepEqual(report.errors,[]);
    report.status='PASS_SCOPED_TRUSTED_INNER_SCROLL_LAST_VISUAL_ROW_REACHABLE';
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
  const f=path.join(OUT,'report.json');fs.writeFileSync(f,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHAfile(fs.readFileSync(f))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source:SOURCE,product:PRODUCT,prior:PRIOR,
    afterOuter:report.afterOuter,innerHitTests:report.innerHitTests,innerWheels:report.innerWheels,
    afterInner:report.afterInner,trustedWheels:report.trustedWheels,actualScrollEvents:report.actualScrollEvents,
    screenshots:report.screenshots,failure:report.failure,report:f},null,2));
}
if(report.status==='HOLD')process.exitCode=1;
